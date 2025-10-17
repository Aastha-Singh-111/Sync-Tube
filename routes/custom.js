module.exports = function (app, io, publicPath) {
  const router = require('express').Router();
  const Video = require('../models/Video');
  const {
    moderateMessage,
    shouldBlockMessage,
    getWarningMessage,
  } = require('../services/chatModeration');
  const {
    addMessageToRoom,
    analyzeRoomSentiment,
    getRoomStats,
  } = require('../services/sentimentAnalysis');
  const {
    summarizeVideo,
    getCachedSummary,
  } = require('../services/videoSummarization');
  const {
    trackWatchEvent,
    getHybridRecommendations,
    rateVideo,
  } = require('../services/videoRecommendations');
  const {
    generateSubtitles,
    getCachedSubtitles,
    getSubtitleUrl,
  } = require('../services/subtitleGeneration');

  app.get('/custom/:roomid', async (req, res) => {
    Video.find({ createdIn: req.params.roomid }, function (err, foundvideo) {
      if (err) return console.err(err);
      res.render('index', { foundvideo });
    });
  });

  // API endpoint to get room sentiment
  app.get('/api/sentiment/:roomid', async (req, res) => {
    try {
      const sentiment = await analyzeRoomSentiment(req.params.roomid);
      const stats = getRoomStats(req.params.roomid);
      res.json({
        sentiment,
        stats,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // API endpoint to summarize a video
  app.post('/api/video/summarize', async (req, res) => {
    try {
      const { videoUrl, videoId } = req.body;

      if (!videoUrl || !videoId) {
        return res.status(400).json({ error: 'videoUrl and videoId required' });
      }

      // Check cache first
      const cached = getCachedSummary(videoId);
      if (cached) {
        return res.json({ ...cached, fromCache: true });
      }

      // Start summarization (this may take a while)
      res.json({ message: 'Summarization started', videoId });

      // Process in background
      summarizeVideo(videoUrl, videoId)
        .then((summary) => {
          console.log('Summary ready for video:', videoId);
          // Emit via socket when ready
          io.emit('videoSummaryReady', { videoId, summary });
        })
        .catch((error) => {
          console.error('Summarization failed:', error);
          io.emit('videoSummaryError', { videoId, error: error.message });
        });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // API endpoint to get cached summary
  app.get('/api/video/summary/:videoId', (req, res) => {
    const summary = getCachedSummary(req.params.videoId);
    if (summary) {
      res.json(summary);
    } else {
      res.status(404).json({ error: 'Summary not found' });
    }
  });

  // API endpoint to get video recommendations
  app.get('/api/recommendations/:roomid/:userid', async (req, res) => {
    try {
      const { roomid, userid } = req.params;
      const recommendations = await getHybridRecommendations(userid, roomid, 5);
      res.json(recommendations);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // API endpoint to track video watch
  app.post('/api/video/track', async (req, res) => {
    try {
      const { userId, videoId, roomId, watchDuration, completed } = req.body;
      await trackWatchEvent(userId, videoId, roomId, watchDuration, completed);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // API endpoint to rate video
  app.post('/api/video/rate', async (req, res) => {
    try {
      const { userId, videoId, rating } = req.body;
      if (rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'Rating must be between 1 and 5' });
      }
      await rateVideo(userId, videoId, rating);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // API endpoint to generate subtitles
  app.post('/api/video/subtitles', async (req, res) => {
    try {
      const { videoUrl, videoId, format } = req.body;

      if (!videoUrl || !videoId) {
        return res.status(400).json({ error: 'videoUrl and videoId required' });
      }

      // Check cache first
      const cached = getCachedSubtitles(videoId);
      if (cached) {
        return res.json({ ...cached, fromCache: true });
      }

      // Start subtitle generation (this may take a while)
      res.json({ message: 'Subtitle generation started', videoId });

      // Process in background
      generateSubtitles(videoUrl, videoId, format || 'both')
        .then((subtitles) => {
          console.log('Subtitles ready for video:', videoId);
          // Emit via socket when ready
          io.emit('subtitlesReady', { videoId, subtitles });
        })
        .catch((error) => {
          console.error('Subtitle generation failed:', error);
          io.emit('subtitlesError', { videoId, error: error.message });
        });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // API endpoint to get subtitle file URL
  app.get('/api/video/subtitles/:videoId', (req, res) => {
    const format = req.query.format || 'vtt';
    const subtitleUrl = getSubtitleUrl(req.params.videoId, format);

    if (subtitleUrl) {
      res.json({ url: subtitleUrl, format });
    } else {
      res.status(404).json({ error: 'Subtitles not found' });
    }
  });

  io.on('connection', (socket) => {
    console.log('Connected successfully');
    socket.on('join room', (room) => {
      socket.join(room.roomId);

      socket.on('toggle', (classname) => {
        io.to(room.roomId).emit('change', {
          className: classname.nameofclass,
          user: classname.user,
        });
      });

      socket.on('videoChange', (url) => {
        io.to(room.roomId).emit('changeVideo', {
          fileurl: url.fileUrl,
        });
      });

      socket.on('yevent', (e) => {
        io.to(room.roomId).emit('change', {
          event: e,
        });
      });
      socket.on('sync', (time) => {
        io.to(room.roomId).emit('synctime', {
          syncTime: time.currTime,
        });
      });

      socket.on('newUser', (user) => {
        socket.broadcast.to(room.roomId).emit('newMsg', {
          from: 'Admin',
          text: user.user + ' joined',
        });
      });

      socket.on('createmsg', async (msg) => {
        try {
          // Moderate the message using AI
          const moderationResult = await moderateMessage(msg.text);

          if (shouldBlockMessage(moderationResult)) {
            // Send warning only to the sender
            socket.emit('msgBlocked', {
              warning: getWarningMessage(moderationResult),
              originalMessage: msg.text,
            });
            console.log(
              `Blocked message from ${msg.from}: ${msg.text.substring(0, 50)}...`
            );
          } else {
            // Message is safe, broadcast to room
            io.to(room.roomId).emit('newMsg', {
              from: msg.from,
              text: msg.text,
              moderated: moderationResult.flagged,
            });

            // Track message for sentiment analysis
            addMessageToRoom(room.roomId, msg.text, msg.from);

            // Analyze sentiment every 5 messages
            const stats = getRoomStats(room.roomId);
            if (stats.totalMessages % 5 === 0) {
              const sentiment = await analyzeRoomSentiment(room.roomId);
              io.to(room.roomId).emit('roomMood', sentiment);
            }
          }
        } catch (error) {
          console.error('Moderation error:', error);
          // If moderation fails, send message anyway (fail-open approach)
          io.to(room.roomId).emit('newMsg', {
            from: msg.from,
            text: msg.text,
          });
        }
      });
    });
  });
  return router;
};
