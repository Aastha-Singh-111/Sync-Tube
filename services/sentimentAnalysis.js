const openai = require('./openaiConfig');

// Store recent messages per room for analysis
const roomMessages = new Map();

// Maximum messages to keep per room
const MAX_MESSAGES_PER_ROOM = 50;

/**
 * Add message to room's message history
 * @param {string} roomId - Room identifier
 * @param {string} message - Message text
 * @param {string} from - Sender name
 */
function addMessageToRoom(roomId, message, from) {
  if (!roomMessages.has(roomId)) {
    roomMessages.set(roomId, []);
  }

  const messages = roomMessages.get(roomId);
  messages.push({
    text: message,
    from: from,
    timestamp: new Date(),
  });

  // Keep only recent messages
  if (messages.length > MAX_MESSAGES_PER_ROOM) {
    messages.shift();
  }
}

/**
 * Analyze sentiment of recent messages in a room
 * @param {string} roomId - Room identifier
 * @returns {Promise<Object>} - Sentiment analysis result
 */
async function analyzeRoomSentiment(roomId) {
  try {
    const messages = roomMessages.get(roomId) || [];

    if (messages.length === 0) {
      return {
        mood: 'neutral',
        confidence: 0,
        emoji: '😐',
        description: 'Not enough messages yet',
      };
    }

    // Get last 20 messages for analysis
    const recentMessages = messages.slice(-20);
    const messageText = recentMessages
      .map((m) => `${m.from}: ${m.text}`)
      .join('\n');

    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content: `You are a sentiment analyzer. Analyze the overall mood of these chat messages and respond ONLY with a JSON object in this exact format:
{
  "mood": "happy|excited|sad|angry|neutral|tense|funny",
  "confidence": 0.0-1.0,
  "emoji": "single emoji that represents the mood",
  "description": "brief 5-10 word description of the room vibe"
}`,
        },
        {
          role: 'user',
          content: `Analyze the sentiment of these messages:\n\n${messageText}`,
        },
      ],
      temperature: 0.3,
      max_tokens: 150,
    });

    const result = JSON.parse(response.choices[0].message.content);

    return {
      mood: result.mood || 'neutral',
      confidence: result.confidence || 0.5,
      emoji: result.emoji || '😐',
      description: result.description || 'General conversation',
      messageCount: messages.length,
      analyzedCount: recentMessages.length,
    };
  } catch (error) {
    console.error('Sentiment analysis error:', error.message);
    return {
      mood: 'neutral',
      confidence: 0,
      emoji: '😐',
      description: 'Analysis unavailable',
      error: error.message,
    };
  }
}

/**
 * Get mood timeline showing how sentiment changed over time
 * @param {string} roomId - Room identifier
 * @param {number} intervals - Number of time intervals to analyze
 * @returns {Array<Object>} - Array of mood snapshots
 */
function getMoodTimeline(roomId, intervals = 5) {
  const messages = roomMessages.get(roomId) || [];
  if (messages.length === 0) return [];

  const timeline = [];
  const messagesPerInterval = Math.ceil(messages.length / intervals);

  for (let i = 0; i < intervals; i++) {
    const start = i * messagesPerInterval;
    const end = Math.min((i + 1) * messagesPerInterval, messages.length);
    const intervalMessages = messages.slice(start, end);

    if (intervalMessages.length > 0) {
      timeline.push({
        intervalIndex: i,
        messageCount: intervalMessages.length,
        startTime: intervalMessages[0].timestamp,
        endTime: intervalMessages[intervalMessages.length - 1].timestamp,
        messages: intervalMessages.map((m) => m.text),
      });
    }
  }

  return timeline;
}

/**
 * Clear messages for a specific room
 * @param {string} roomId - Room identifier
 */
function clearRoomMessages(roomId) {
  roomMessages.delete(roomId);
}

/**
 * Get message statistics for a room
 * @param {string} roomId - Room identifier
 * @returns {Object} - Message statistics
 */
function getRoomStats(roomId) {
  const messages = roomMessages.get(roomId) || [];

  const users = new Set(messages.map((m) => m.from));
  const avgMessageLength =
    messages.reduce((sum, m) => sum + m.text.length, 0) / messages.length || 0;

  return {
    totalMessages: messages.length,
    uniqueUsers: users.size,
    avgMessageLength: Math.round(avgMessageLength),
    oldestMessage: messages[0]?.timestamp,
    newestMessage: messages[messages.length - 1]?.timestamp,
  };
}

module.exports = {
  addMessageToRoom,
  analyzeRoomSentiment,
  getMoodTimeline,
  clearRoomMessages,
  getRoomStats,
};
