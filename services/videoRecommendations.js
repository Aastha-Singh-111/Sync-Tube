const openai = require('./openaiConfig');
const WatchHistory = require('../models/WatchHistory');
const VideoMetadata = require('../models/VideoMetadata');
const Video = require('../models/Video');

/**
 * Track video watch event
 * @param {string} userId - User identifier
 * @param {string} videoId - Video ID
 * @param {string} roomId - Room ID
 * @param {number} watchDuration - Duration watched in seconds
 * @param {boolean} completed - Whether video was completed
 */
async function trackWatchEvent(
  userId,
  videoId,
  roomId,
  watchDuration,
  completed = false
) {
  try {
    const existingWatch = await WatchHistory.findOne({ userId, videoId });

    if (existingWatch) {
      // Update existing record
      existingWatch.watchDuration = Math.max(
        existingWatch.watchDuration,
        watchDuration
      );
      existingWatch.completed = completed || existingWatch.completed;
      existingWatch.watchedAt = new Date();
      await existingWatch.save();
    } else {
      // Create new record
      await WatchHistory.create({
        userId,
        videoId,
        roomId,
        watchDuration,
        completed,
      });
    }

    // Update video metadata views
    await VideoMetadata.findOneAndUpdate(
      { videoId },
      { $inc: { totalViews: 1 } },
      { upsert: true }
    );
  } catch (error) {
    console.error('Error tracking watch event:', error.message);
  }
}

/**
 * Get user's watch history
 * @param {string} userId - User identifier
 * @param {number} limit - Max number of results
 * @returns {Promise<Array>} - Watch history
 */
async function getUserWatchHistory(userId, limit = 20) {
  try {
    return await WatchHistory.find({ userId })
      .sort({ watchedAt: -1 })
      .limit(limit)
      .populate('videoId');
  } catch (error) {
    console.error('Error getting watch history:', error.message);
    return [];
  }
}

/**
 * Get room's watch history
 * @param {string} roomId - Room identifier
 * @param {number} limit - Max number of results
 * @returns {Promise<Array>} - Watch history
 */
async function getRoomWatchHistory(roomId, limit = 20) {
  try {
    return await WatchHistory.find({ roomId })
      .sort({ watchedAt: -1 })
      .limit(limit)
      .populate('videoId');
  } catch (error) {
    console.error('Error getting room watch history:', error.message);
    return [];
  }
}

/**
 * Get content-based recommendations using AI
 * @param {string} userId - User identifier
 * @param {number} limit - Number of recommendations
 * @returns {Promise<Array>} - Recommended videos
 */
async function getContentBasedRecommendations(userId, limit = 5) {
  try {
    // Get user's watch history
    const watchHistory = await getUserWatchHistory(userId, 10);

    if (watchHistory.length === 0) {
      // Return popular videos for new users
      return await getPopularVideos(limit);
    }

    // Get metadata for watched videos
    const watchedVideoIds = watchHistory.map((wh) => wh.videoId._id);
    const watchedMetadata = await VideoMetadata.find({
      videoId: { $in: watchedVideoIds },
    });

    // Extract tags and genres
    const allTags = new Set();
    const allGenres = new Set();

    watchedMetadata.forEach((meta) => {
      meta.tags?.forEach((tag) => allTags.add(tag));
      meta.genres?.forEach((genre) => allGenres.add(genre));
    });

    // Find videos with similar tags/genres that user hasn't watched
    const recommendations = await VideoMetadata.find({
      videoId: { $nin: watchedVideoIds },
      $or: [
        { tags: { $in: Array.from(allTags) } },
        { genres: { $in: Array.from(allGenres) } },
      ],
    })
      .sort({ averageRating: -1, totalViews: -1 })
      .limit(limit)
      .populate('videoId');

    return recommendations;
  } catch (error) {
    console.error('Error getting content-based recommendations:', error.message);
    return [];
  }
}

/**
 * Get collaborative filtering recommendations
 * @param {string} userId - User identifier
 * @param {number} limit - Number of recommendations
 * @returns {Promise<Array>} - Recommended videos
 */
async function getCollaborativeRecommendations(userId, limit = 5) {
  try {
    // Get user's watched videos
    const userWatches = await WatchHistory.find({ userId }).select('videoId');
    const userVideoIds = userWatches.map((w) => w.videoId);

    // Find users who watched similar videos
    const similarUsers = await WatchHistory.aggregate([
      { $match: { videoId: { $in: userVideoIds }, userId: { $ne: userId } } },
      { $group: { _id: '$userId', commonVideos: { $sum: 1 } } },
      { $sort: { commonVideos: -1 } },
      { $limit: 10 },
    ]);

    const similarUserIds = similarUsers.map((u) => u._id);

    // Get videos watched by similar users that current user hasn't watched
    const recommendations = await WatchHistory.aggregate([
      { $match: { userId: { $in: similarUserIds }, videoId: { $nin: userVideoIds } } },
      { $group: { _id: '$videoId', score: { $sum: 1 } } },
      { $sort: { score: -1 } },
      { $limit: limit },
    ]);

    // Populate video details
    const videoIds = recommendations.map((r) => r._id);
    const videos = await Video.find({ _id: { $in: videoIds } });

    return videos;
  } catch (error) {
    console.error('Error getting collaborative recommendations:', error.message);
    return [];
  }
}

/**
 * Get AI-powered semantic recommendations
 * @param {string} userId - User identifier
 * @param {string} roomId - Room identifier
 * @param {number} limit - Number of recommendations
 * @returns {Promise<Array>} - Recommended videos with AI reasoning
 */
async function getAIRecommendations(userId, roomId, limit = 5) {
  try {
    // Get user watch history
    const userHistory = await getUserWatchHistory(userId, 5);
    const roomHistory = await getRoomWatchHistory(roomId, 10);

    // Get all available videos
    const allVideos = await Video.find().limit(50);

    // Create context for AI
    const userVideos = userHistory.map((h) => h.videoId.originalname).join(', ');
    const roomVideos = roomHistory.map((h) => h.videoId.originalname).join(', ');
    const availableVideos = allVideos
      .map((v, i) => `${i + 1}. ${v.originalname} (ID: ${v._id})`)
      .join('\n');

    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content: `You are a video recommendation engine. Analyze user preferences and suggest videos.
Respond with a JSON array of recommendations with this format:
[
  {
    "videoId": "the video ID from the list",
    "reason": "brief reason why this is recommended"
  }
]
Return at most ${limit} recommendations.`,
        },
        {
          role: 'user',
          content: `User watched: ${userVideos || 'Nothing yet'}
Room watched: ${roomVideos || 'Nothing yet'}

Available videos:
${availableVideos}

Recommend ${limit} videos and explain why.`,
        },
      ],
      temperature: 0.7,
      max_tokens: 500,
    });

    const recommendations = JSON.parse(response.choices[0].message.content);

    // Enrich with video details
    const enriched = await Promise.all(
      recommendations.map(async (rec) => {
        const video = await Video.findById(rec.videoId);
        return {
          ...rec,
          video,
        };
      })
    );

    return enriched.filter((r) => r.video); // Filter out any not found
  } catch (error) {
    console.error('Error getting AI recommendations:', error.message);
    return [];
  }
}

/**
 * Get popular videos
 * @param {number} limit - Number of videos to return
 * @returns {Promise<Array>} - Popular videos
 */
async function getPopularVideos(limit = 10) {
  try {
    const popular = await VideoMetadata.find()
      .sort({ totalViews: -1, averageRating: -1 })
      .limit(limit)
      .populate('videoId');

    return popular;
  } catch (error) {
    console.error('Error getting popular videos:', error.message);
    return [];
  }
}

/**
 * Get hybrid recommendations (combines multiple strategies)
 * @param {string} userId - User identifier
 * @param {string} roomId - Room identifier
 * @param {number} limit - Number of recommendations
 * @returns {Promise<Object>} - Recommendations from different strategies
 */
async function getHybridRecommendations(userId, roomId, limit = 5) {
  try {
    const [contentBased, collaborative, ai, popular] = await Promise.all([
      getContentBasedRecommendations(userId, limit),
      getCollaborativeRecommendations(userId, limit),
      getAIRecommendations(userId, roomId, limit),
      getPopularVideos(limit),
    ]);

    return {
      contentBased,
      collaborative,
      ai,
      popular,
      timestamp: new Date(),
    };
  } catch (error) {
    console.error('Error getting hybrid recommendations:', error.message);
    return {
      contentBased: [],
      collaborative: [],
      ai: [],
      popular: [],
    };
  }
}

/**
 * Rate a video
 * @param {string} userId - User identifier
 * @param {string} videoId - Video ID
 * @param {number} rating - Rating (1-5)
 */
async function rateVideo(userId, videoId, rating) {
  try {
    // Update watch history with rating
    await WatchHistory.findOneAndUpdate(
      { userId, videoId },
      { rating },
      { upsert: true }
    );

    // Update video metadata
    const metadata = await VideoMetadata.findOne({ videoId });
    if (metadata) {
      const newTotalRatings = metadata.totalRatings + 1;
      const newAverageRating =
        (metadata.averageRating * metadata.totalRatings + rating) /
        newTotalRatings;

      metadata.totalRatings = newTotalRatings;
      metadata.averageRating = newAverageRating;
      await metadata.save();
    }
  } catch (error) {
    console.error('Error rating video:', error.message);
  }
}

module.exports = {
  trackWatchEvent,
  getUserWatchHistory,
  getRoomWatchHistory,
  getContentBasedRecommendations,
  getCollaborativeRecommendations,
  getAIRecommendations,
  getHybridRecommendations,
  getPopularVideos,
  rateVideo,
};
