# Quick Start Guide - AI Features

Get your AI-powered Sync-Tube up and running in 5 minutes!

## Step 1: Get Your OpenAI API Key

1. Go to https://platform.openai.com/api-keys
2. Sign up or log in
3. Click "Create new secret key"
4. Copy the key (it starts with `sk-`)

## Step 2: Configure Environment

Open `.env` file and add your API key:

```env
OPENAI_API_KEY=sk-your-key-here
```

## Step 3: Start the Server

```bash
npm start
```

You should see:
```
Server running
Connected successfully
```

## Step 4: Test the Features

### Test Chat Moderation
1. Open your Sync-Tube app
2. Join a room
3. Try sending: "This is a test message"
4. ✅ Message appears
5. Try sending offensive content
6. ❌ Message blocked, you'll see a warning

### Test Room Mood Analysis
1. Send 5+ messages in chat
2. Check console or call:
   ```bash
   curl http://localhost:3000/api/sentiment/YOUR_ROOM_ID
   ```
3. See mood analysis: `{ mood: "happy", emoji: "😊", ... }`

### Test Video Summarization
Use Postman or curl:
```bash
curl -X POST http://localhost:3000/api/video/summarize \
  -H "Content-Type: application/json" \
  -d '{
    "videoUrl": "YOUR_VIDEO_URL",
    "videoId": "YOUR_VIDEO_ID"
  }'
```

Listen for `videoSummaryReady` socket event in your frontend.

### Test Recommendations
```bash
curl http://localhost:3000/api/recommendations/ROOM_ID/USER_ID
```

### Test Subtitles
```bash
curl -X POST http://localhost:3000/api/video/subtitles \
  -H "Content-Type: application/json" \
  -d '{
    "videoUrl": "YOUR_VIDEO_URL",
    "videoId": "YOUR_VIDEO_ID",
    "format": "vtt"
  }'
```

## Step 5: Frontend Integration

### Add Socket Event Listeners

```javascript
// In your client-side JavaScript

// 1. Blocked Message Warning
socket.on('msgBlocked', (data) => {
  alert(`Message blocked: ${data.warning}`);
});

// 2. Room Mood Display
socket.on('roomMood', (mood) => {
  document.getElementById('mood-indicator').innerHTML = `
    ${mood.emoji} Room is ${mood.mood}
  `;
});

// 3. Video Summary Ready
socket.on('videoSummaryReady', ({ videoId, summary }) => {
  console.log('Summary:', summary.summary.summary);
  console.log('Key Points:', summary.summary.keyPoints);
});

// 4. Subtitles Ready
socket.on('subtitlesReady', ({ videoId, subtitles }) => {
  const video = document.querySelector('video');
  const track = document.createElement('track');
  track.src = subtitles.subtitles.vtt.path;
  track.kind = 'subtitles';
  track.label = 'English';
  track.default = true;
  video.appendChild(track);
});
```

## Common Issues

### "OpenAI API key not found"
- Check your `.env` file exists
- Make sure `OPENAI_API_KEY=sk-...` is set
- Restart the server

### Subtitles/Summarization taking too long
- These processes run in background
- Listen for socket events (`videoSummaryReady`, `subtitlesReady`)
- Check server console for progress logs

### No recommendations returned
- You need watch history first
- Call `/api/video/track` to track watch events
- Popular videos will show for new users

## Next Steps

1. Read full documentation: `AI_FEATURES.md`
2. Customize moderation rules in `services/chatModeration.js`
3. Adjust sentiment analysis frequency in `routes/custom.js:98`
4. Add frontend UI for mood display
5. Integrate recommendation carousel
6. Add subtitle toggle button

## API Quick Reference

| Feature | Endpoint | Method |
|---------|----------|--------|
| Sentiment | `/api/sentiment/:roomid` | GET |
| Summarize | `/api/video/summarize` | POST |
| Recommendations | `/api/recommendations/:roomid/:userid` | GET |
| Track Watch | `/api/video/track` | POST |
| Rate Video | `/api/video/rate` | POST |
| Subtitles | `/api/video/subtitles` | POST |

## File Structure

```
Sync-Tube/
├── services/
│   ├── openaiConfig.js          # OpenAI client
│   ├── chatModeration.js        # Feature 1
│   ├── sentimentAnalysis.js     # Feature 2
│   ├── videoSummarization.js    # Feature 3
│   ├── videoRecommendations.js  # Feature 4
│   └── subtitleGeneration.js    # Feature 5
├── models/
│   ├── WatchHistory.js          # Track user watches
│   └── VideoMetadata.js         # Video info & stats
├── routes/
│   └── custom.js                # All API endpoints
├── .env                         # API keys
└── AI_FEATURES.md              # Full documentation
```

## Cost Estimation

For a small app with ~100 users:
- **Chat Moderation:** Free
- **Sentiment:** ~$5/month
- **Summaries:** ~$10/month (50 videos)
- **Recommendations:** ~$5/month
- **Subtitles:** ~$10/month (50 videos)

**Total: ~$30/month**

## Support

Need help? Check:
1. Server console logs
2. Browser console (for socket events)
3. OpenAI API status: https://status.openai.com
4. Full docs: `AI_FEATURES.md`

Happy coding! 🚀
