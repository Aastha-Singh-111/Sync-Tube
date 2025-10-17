# AI Features Documentation - Sync-Tube

This document describes all the AI-powered features integrated into Sync-Tube.

## Table of Contents
1. [Setup](#setup)
2. [Feature 1: Chat Moderation](#1-chat-moderation)
3. [Feature 2: Room Mood Analysis](#2-room-mood-analysis)
4. [Feature 3: Video Summarization](#3-video-summarization)
5. [Feature 4: Smart Video Recommendations](#4-smart-video-recommendations)
6. [Feature 5: Auto-Generated Subtitles](#5-auto-generated-subtitles)
7. [API Reference](#api-reference)

---

## Setup

### 1. Install Dependencies
Already installed:
```bash
npm install openai axios
```

### 2. Configure Environment Variables
Add your OpenAI API key to `.env`:
```env
OPENAI_API_KEY=your_openai_api_key_here
```

Get your API key from: https://platform.openai.com/api-keys

### 3. Start the Server
```bash
npm start
```

---

## 1. Chat Moderation

**Location:** `services/chatModeration.js`
**Integration:** `routes/custom.js:53-83`

### What It Does
- Automatically filters toxic, hateful, or inappropriate messages
- Uses OpenAI Moderation API to analyze chat content
- Blocks flagged messages and warns users
- Categories detected: hate, harassment, self-harm, sexual content, violence

### How It Works
1. User sends a message via Socket.io `createmsg` event
2. Message is analyzed by OpenAI Moderation API
3. If flagged, user receives a warning (`msgBlocked` event)
4. If safe, message is broadcast to all room users

### Socket Events
- **Send:** `createmsg` with `{ from, text }`
- **Receive:** `newMsg` (safe message) or `msgBlocked` (flagged message)

### Example Frontend Code
```javascript
// Listen for blocked messages
socket.on('msgBlocked', (data) => {
  alert(data.warning);
  console.log('Blocked:', data.originalMessage);
});
```

---

## 2. Room Mood Analysis

**Location:** `services/sentimentAnalysis.js`
**Integration:** `routes/custom.js:94-102`

### What It Does
- Analyzes the emotional tone of chat messages
- Tracks room sentiment over time
- Provides mood indicators: happy, sad, excited, angry, neutral, tense, funny
- Updates automatically every 5 messages

### How It Works
1. Each message is stored in memory (up to 50 per room)
2. Every 5 messages, sentiment is analyzed using GPT-3.5
3. Results include mood, confidence score, emoji, and description
4. Emitted to all room users via `roomMood` event

### API Endpoints

#### Get Current Room Sentiment
```http
GET /api/sentiment/:roomid
```

**Response:**
```json
{
  "sentiment": {
    "mood": "excited",
    "confidence": 0.85,
    "emoji": "🎉",
    "description": "Users are celebrating something",
    "messageCount": 42,
    "analyzedCount": 20
  },
  "stats": {
    "totalMessages": 42,
    "uniqueUsers": 5,
    "avgMessageLength": 47
  }
}
```

### Socket Events
- **Receive:** `roomMood` (sent every 5 messages)

### Example Frontend Code
```javascript
// Display mood indicator
socket.on('roomMood', (mood) => {
  document.getElementById('room-mood').innerHTML = `
    <span class="emoji">${mood.emoji}</span>
    <span class="mood">${mood.mood}</span>
    <span class="description">${mood.description}</span>
  `;
});
```

---

## 3. Video Summarization

**Location:** `services/videoSummarization.js`
**Integration:** `routes/custom.js:40-82`

### What It Does
- Creates AI-generated summaries of video content
- Extracts key points and topics
- Generates chapter markers
- Uses OpenAI Whisper for transcription + GPT for summarization

### How It Works
1. Video is downloaded temporarily
2. Whisper transcribes audio to text
3. GPT-3.5 generates summary and chapters
4. Results are cached and files cleaned up

### API Endpoints

#### Generate Video Summary
```http
POST /api/video/summarize
Content-Type: application/json

{
  "videoUrl": "https://cloudinary.com/video.mp4",
  "videoId": "60f7b3b3b3b3b3b3b3b3b3b3"
}
```

**Response:**
```json
{
  "message": "Summarization started",
  "videoId": "60f7b3b3b3b3b3b3b3b3b3b3"
}
```

#### Get Cached Summary
```http
GET /api/video/summary/:videoId
```

**Response:**
```json
{
  "videoId": "60f7b3b3b3b3b3b3b3b3b3b3",
  "transcript": "Full transcript text...",
  "summary": {
    "title": "Generated Video Title",
    "summary": "Brief description of video content...",
    "keyPoints": [
      "First main point",
      "Second main point",
      "Third main point"
    ],
    "topics": ["topic1", "topic2"],
    "duration_estimate": "10 minutes"
  },
  "chapters": [
    {
      "title": "Introduction",
      "description": "Opening remarks",
      "estimatedStart": "0:00"
    },
    {
      "title": "Main Content",
      "description": "Core discussion",
      "estimatedStart": "2:30"
    }
  ],
  "generatedAt": "2025-10-15T21:00:00.000Z"
}
```

### Socket Events
- **Receive:** `videoSummaryReady` (when processing complete)
- **Receive:** `videoSummaryError` (if processing fails)

### Example Frontend Code
```javascript
// Request summary
fetch('/api/video/summarize', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    videoUrl: currentVideoUrl,
    videoId: currentVideoId
  })
});

// Listen for completion
socket.on('videoSummaryReady', ({ videoId, summary }) => {
  displaySummary(summary);
});
```

---

## 4. Smart Video Recommendations

**Location:** `services/videoRecommendations.js`
**Models:** `models/WatchHistory.js`, `models/VideoMetadata.js`
**Integration:** `routes/custom.js:89-123`

### What It Does
- Provides personalized video recommendations
- Uses multiple strategies:
  - **Content-based:** Similar genres/tags to watched videos
  - **Collaborative filtering:** "Users who watched X also watched Y"
  - **AI-powered:** Semantic understanding via GPT
  - **Popular:** Trending videos
- Tracks watch history and ratings

### How It Works
1. Watch events are tracked (duration, completion, rating)
2. Video metadata is stored (genres, tags, views, ratings)
3. Multiple recommendation algorithms run in parallel
4. Results are combined and returned

### API Endpoints

#### Get Recommendations
```http
GET /api/recommendations/:roomid/:userid
```

**Response:**
```json
{
  "contentBased": [
    {
      "videoId": "...",
      "title": "Similar Video 1",
      "averageRating": 4.5
    }
  ],
  "collaborative": [
    {
      "_id": "...",
      "originalname": "Popular with Similar Users"
    }
  ],
  "ai": [
    {
      "videoId": "...",
      "reason": "Based on your interest in comedy",
      "video": { ... }
    }
  ],
  "popular": [
    {
      "videoId": "...",
      "totalViews": 1500,
      "averageRating": 4.7
    }
  ],
  "timestamp": "2025-10-15T21:00:00.000Z"
}
```

#### Track Watch Event
```http
POST /api/video/track
Content-Type: application/json

{
  "userId": "user123",
  "videoId": "60f7b3b3b3b3b3b3b3b3b3b3",
  "roomId": "60f7b3b3b3b3b3b3b3b3b3b4",
  "watchDuration": 450,
  "completed": true
}
```

#### Rate Video
```http
POST /api/video/rate
Content-Type: application/json

{
  "userId": "user123",
  "videoId": "60f7b3b3b3b3b3b3b3b3b3b3",
  "rating": 5
}
```

### Example Frontend Code
```javascript
// Get recommendations
async function getRecommendations(roomId, userId) {
  const response = await fetch(`/api/recommendations/${roomId}/${userId}`);
  const data = await response.json();

  // Display AI recommendations with reasons
  data.ai.forEach(rec => {
    console.log(`Recommended: ${rec.video.originalname}`);
    console.log(`Reason: ${rec.reason}`);
  });
}

// Track video watch
function trackVideoProgress() {
  const duration = videoPlayer.currentTime;
  const completed = videoPlayer.currentTime / videoPlayer.duration > 0.9;

  fetch('/api/video/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: currentUser,
      videoId: currentVideoId,
      roomId: currentRoomId,
      watchDuration: duration,
      completed: completed
    })
  });
}
```

---

## 5. Auto-Generated Subtitles

**Location:** `services/subtitleGeneration.js`
**Integration:** `routes/custom.js:130-174`

### What It Does
- Automatically generates subtitles for uploaded videos
- Supports SRT and VTT formats
- Uses OpenAI Whisper for accurate transcription
- Provides downloadable subtitle files
- Optional: Translate subtitles to other languages

### How It Works
1. Video is downloaded temporarily
2. Whisper transcribes with timestamps
3. Subtitle files are generated (SRT/VTT format)
4. Files saved to `/public/subtitles/`
5. URLs returned for video player integration

### API Endpoints

#### Generate Subtitles
```http
POST /api/video/subtitles
Content-Type: application/json

{
  "videoUrl": "https://cloudinary.com/video.mp4",
  "videoId": "60f7b3b3b3b3b3b3b3b3b3b3",
  "format": "both"
}
```

**Formats:** `srt`, `vtt`, or `both`

**Response:**
```json
{
  "message": "Subtitle generation started",
  "videoId": "60f7b3b3b3b3b3b3b3b3b3b3"
}
```

#### Get Subtitle URL
```http
GET /api/video/subtitles/:videoId?format=vtt
```

**Response:**
```json
{
  "url": "/subtitles/60f7b3b3b3b3b3b3b3b3b3b3.vtt",
  "format": "vtt"
}
```

### Socket Events
- **Receive:** `subtitlesReady` (when processing complete)
- **Receive:** `subtitlesError` (if processing fails)

### Example Frontend Code
```javascript
// Generate subtitles
fetch('/api/video/subtitles', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    videoUrl: videoUrl,
    videoId: videoId,
    format: 'both'
  })
});

// Listen for completion
socket.on('subtitlesReady', ({ videoId, subtitles }) => {
  // Add subtitles to video player
  const video = document.querySelector('video');
  const track = document.createElement('track');
  track.kind = 'subtitles';
  track.label = 'English';
  track.srclang = 'en';
  track.src = subtitles.subtitles.vtt.path;
  track.default = true;
  video.appendChild(track);
});
```

### Integrating with HTML5 Video Player
```html
<video controls>
  <source src="video.mp4" type="video/mp4">
  <track kind="subtitles" src="/subtitles/videoId.vtt" srclang="en" label="English" default>
</video>
```

---

## API Reference

### Base URL
```
http://localhost:3000
```

### Authentication
Currently no authentication required. Add JWT or session-based auth as needed.

### All Endpoints Summary

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/sentiment/:roomid` | Get room mood analysis |
| POST | `/api/video/summarize` | Generate video summary |
| GET | `/api/video/summary/:videoId` | Get cached summary |
| GET | `/api/recommendations/:roomid/:userid` | Get video recommendations |
| POST | `/api/video/track` | Track video watch event |
| POST | `/api/video/rate` | Rate a video (1-5 stars) |
| POST | `/api/video/subtitles` | Generate subtitles |
| GET | `/api/video/subtitles/:videoId` | Get subtitle file URL |

### Socket.io Events

| Event | Direction | Description |
|-------|-----------|-------------|
| `createmsg` | Client → Server | Send chat message |
| `newMsg` | Server → Client | Broadcast chat message |
| `msgBlocked` | Server → Client | Message was blocked |
| `roomMood` | Server → Client | Room sentiment update |
| `videoSummaryReady` | Server → Client | Summary processing done |
| `subtitlesReady` | Server → Client | Subtitles processing done |

---

## Cost Considerations

### OpenAI API Pricing (as of 2025)

1. **Moderation API:** Free
2. **GPT-3.5-turbo:** ~$0.0015 per 1K tokens
3. **Whisper (transcription):** ~$0.006 per minute

### Estimated Costs Per Feature

- **Chat Moderation:** Free (unlimited)
- **Sentiment Analysis:** ~$0.01 per 100 messages
- **Video Summarization:** ~$0.10-0.30 per 10-min video
- **Recommendations (AI):** ~$0.02 per request
- **Subtitles:** ~$0.06 per 10-min video

### Optimization Tips

1. **Use caching:** All services cache results
2. **Batch requests:** Sentiment analyzes every 5 messages
3. **Fail gracefully:** Moderation allows messages if API fails
4. **Rate limiting:** Add rate limits to prevent abuse

---

## Troubleshooting

### Issue: "OpenAI API key not found"
**Solution:** Add `OPENAI_API_KEY` to your `.env` file

### Issue: Subtitle generation fails
**Possible causes:**
- Video file too large (>25MB for Whisper)
- Invalid video format
- Network timeout

**Solution:**
- Compress videos before upload
- Increase timeout in axios config
- Check Cloudinary video URL is public

### Issue: Recommendations return empty arrays
**Cause:** No watch history data yet

**Solution:**
- Track watch events via `/api/video/track`
- Add video metadata manually
- Use "popular" recommendations for new users

---

## Future Enhancements

1. **Multi-language Support:** Translate summaries and subtitles
2. **Voice Chat Moderation:** Extend to audio/video calls
3. **Live Captions:** Real-time subtitles during playback
4. **Smart Clipping:** Auto-generate highlight reels
5. **Emotion Detection:** Detect emotions in video content
6. **Content Tags:** Auto-tag videos with topics

---

## Support

For issues or questions:
1. Check this documentation
2. Review OpenAI API docs: https://platform.openai.com/docs
3. Check logs in console for detailed errors

---

**Built with ❤️ using OpenAI APIs**
