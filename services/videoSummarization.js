const openai = require('./openaiConfig');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Store video summaries cache
const summaryCache = new Map();

/**
 * Download video file temporarily for processing
 * @param {string} videoUrl - URL of the video
 * @returns {Promise<string>} - Path to downloaded file
 */
async function downloadVideo(videoUrl) {
  try {
    const response = await axios({
      method: 'GET',
      url: videoUrl,
      responseType: 'stream',
    });

    const tempDir = path.join(__dirname, '../temp');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const fileName = `video_${Date.now()}.mp4`;
    const filePath = path.join(tempDir, fileName);
    const writer = fs.createWriteStream(filePath);

    response.data.pipe(writer);

    return new Promise((resolve, reject) => {
      writer.on('finish', () => resolve(filePath));
      writer.on('error', reject);
    });
  } catch (error) {
    throw new Error(`Failed to download video: ${error.message}`);
  }
}

/**
 * Transcribe video using OpenAI Whisper
 * @param {string} videoPath - Path to video file
 * @returns {Promise<string>} - Transcribed text
 */
async function transcribeVideo(videoPath) {
  try {
    const transcription = await openai.audio.transcriptions.create({
      file: fs.createReadStream(videoPath),
      model: 'whisper-1',
      response_format: 'text',
    });

    return transcription;
  } catch (error) {
    throw new Error(`Transcription failed: ${error.message}`);
  }
}

/**
 * Generate summary from transcript
 * @param {string} transcript - Video transcript
 * @param {number} maxLength - Max summary length in words
 * @returns {Promise<Object>} - Summary with key points
 */
async function generateSummary(transcript, maxLength = 200) {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content: `You are a video content summarizer. Create concise, informative summaries with key points and timestamps when possible.
Respond in JSON format:
{
  "title": "Generated title for the video",
  "summary": "Brief summary in ${maxLength} words or less",
  "keyPoints": ["point 1", "point 2", "point 3"],
  "topics": ["topic1", "topic2"],
  "duration_estimate": "estimated video length"
}`,
        },
        {
          role: 'user',
          content: `Summarize this video transcript:\n\n${transcript}`,
        },
      ],
      temperature: 0.5,
      max_tokens: 500,
    });

    return JSON.parse(response.choices[0].message.content);
  } catch (error) {
    throw new Error(`Summary generation failed: ${error.message}`);
  }
}

/**
 * Generate chapter markers from transcript
 * @param {string} transcript - Video transcript
 * @returns {Promise<Array>} - Array of chapters with timestamps
 */
async function generateChapters(transcript) {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content: `You are a video chapter generator. Analyze the transcript and create logical chapter breaks.
Respond ONLY with a JSON array of chapters:
[
  {
    "title": "Chapter title",
    "description": "Brief description",
    "estimatedStart": "time in minutes (e.g., '2:30')"
  }
]`,
        },
        {
          role: 'user',
          content: `Create chapters for this transcript:\n\n${transcript.substring(0, 3000)}`,
        },
      ],
      temperature: 0.3,
      max_tokens: 400,
    });

    return JSON.parse(response.choices[0].message.content);
  } catch (error) {
    console.error('Chapter generation failed:', error.message);
    return [];
  }
}

/**
 * Complete video summarization pipeline
 * @param {string} videoUrl - URL of the video
 * @param {string} videoId - Unique video identifier
 * @returns {Promise<Object>} - Complete summary with transcript and chapters
 */
async function summarizeVideo(videoUrl, videoId) {
  try {
    // Check cache first
    if (summaryCache.has(videoId)) {
      console.log('Returning cached summary for:', videoId);
      return summaryCache.get(videoId);
    }

    console.log('Starting video summarization for:', videoId);

    // Download video
    const videoPath = await downloadVideo(videoUrl);
    console.log('Video downloaded to:', videoPath);

    // Transcribe
    const transcript = await transcribeVideo(videoPath);
    console.log('Transcription complete, length:', transcript.length);

    // Generate summary and chapters in parallel
    const [summary, chapters] = await Promise.all([
      generateSummary(transcript),
      generateChapters(transcript),
    ]);

    const result = {
      videoId,
      transcript,
      summary,
      chapters,
      generatedAt: new Date(),
    };

    // Cache the result
    summaryCache.set(videoId, result);

    // Clean up downloaded file
    fs.unlinkSync(videoPath);
    console.log('Video file cleaned up');

    return result;
  } catch (error) {
    console.error('Video summarization error:', error.message);
    throw error;
  }
}

/**
 * Get cached summary if available
 * @param {string} videoId - Video identifier
 * @returns {Object|null} - Cached summary or null
 */
function getCachedSummary(videoId) {
  return summaryCache.get(videoId) || null;
}

/**
 * Generate a quick summary without full transcription (for previews)
 * @param {string} videoTitle - Video title
 * @param {string} videoDescription - Video description if available
 * @returns {Promise<string>} - Quick preview summary
 */
async function generateQuickSummary(videoTitle, videoDescription = '') {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content: 'Create a brief, engaging summary based on the video title and description. Keep it under 50 words.',
        },
        {
          role: 'user',
          content: `Title: ${videoTitle}\nDescription: ${videoDescription}`,
        },
      ],
      temperature: 0.7,
      max_tokens: 100,
    });

    return response.choices[0].message.content;
  } catch (error) {
    return 'Summary unavailable';
  }
}

module.exports = {
  summarizeVideo,
  getCachedSummary,
  generateQuickSummary,
  transcribeVideo,
  generateSummary,
  generateChapters,
};
