const openai = require('./openaiConfig');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Store subtitle cache
const subtitleCache = new Map();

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
 * Transcribe video with timestamps using OpenAI Whisper
 * @param {string} videoPath - Path to video file
 * @returns {Promise<Object>} - Transcription with timestamps
 */
async function transcribeVideoWithTimestamps(videoPath) {
  try {
    const transcription = await openai.audio.transcriptions.create({
      file: fs.createReadStream(videoPath),
      model: 'whisper-1',
      response_format: 'verbose_json',
      timestamp_granularities: ['segment'],
    });

    return transcription;
  } catch (error) {
    throw new Error(`Transcription failed: ${error.message}`);
  }
}

/**
 * Convert seconds to SRT timestamp format (HH:MM:SS,mmm)
 * @param {number} seconds - Time in seconds
 * @returns {string} - Formatted timestamp
 */
function secondsToSRTTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 1000);

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(milliseconds).padStart(3, '0')}`;
}

/**
 * Convert seconds to VTT timestamp format (HH:MM:SS.mmm)
 * @param {number} seconds - Time in seconds
 * @returns {string} - Formatted timestamp
 */
function secondsToVTTTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 1000);

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
}

/**
 * Generate SRT subtitle file
 * @param {Object} transcription - Transcription with segments
 * @returns {string} - SRT formatted subtitle content
 */
function generateSRT(transcription) {
  let srtContent = '';
  let index = 1;

  if (!transcription.segments || transcription.segments.length === 0) {
    throw new Error('No segments found in transcription');
  }

  transcription.segments.forEach((segment) => {
    const startTime = secondsToSRTTime(segment.start);
    const endTime = secondsToSRTTime(segment.end);
    const text = segment.text.trim();

    srtContent += `${index}\n`;
    srtContent += `${startTime} --> ${endTime}\n`;
    srtContent += `${text}\n\n`;

    index++;
  });

  return srtContent;
}

/**
 * Generate VTT subtitle file
 * @param {Object} transcription - Transcription with segments
 * @returns {string} - VTT formatted subtitle content
 */
function generateVTT(transcription) {
  let vttContent = 'WEBVTT\n\n';

  if (!transcription.segments || transcription.segments.length === 0) {
    throw new Error('No segments found in transcription');
  }

  transcription.segments.forEach((segment, index) => {
    const startTime = secondsToVTTTime(segment.start);
    const endTime = secondsToVTTTime(segment.end);
    const text = segment.text.trim();

    vttContent += `${index + 1}\n`;
    vttContent += `${startTime} --> ${endTime}\n`;
    vttContent += `${text}\n\n`;
  });

  return vttContent;
}

/**
 * Save subtitle file to disk
 * @param {string} content - Subtitle content
 * @param {string} videoId - Video identifier
 * @param {string} format - Subtitle format (srt or vtt)
 * @returns {string} - Path to saved subtitle file
 */
function saveSubtitleFile(content, videoId, format) {
  const subtitlesDir = path.join(__dirname, '../public/subtitles');
  if (!fs.existsSync(subtitlesDir)) {
    fs.mkdirSync(subtitlesDir, { recursive: true });
  }

  const fileName = `${videoId}.${format}`;
  const filePath = path.join(subtitlesDir, fileName);

  fs.writeFileSync(filePath, content, 'utf8');

  return `/subtitles/${fileName}`;
}

/**
 * Complete subtitle generation pipeline
 * @param {string} videoUrl - URL of the video
 * @param {string} videoId - Unique video identifier
 * @param {string} format - Subtitle format (srt, vtt, or both)
 * @returns {Promise<Object>} - Generated subtitle files
 */
async function generateSubtitles(videoUrl, videoId, format = 'both') {
  try {
    // Check cache first
    if (subtitleCache.has(videoId)) {
      console.log('Returning cached subtitles for:', videoId);
      return subtitleCache.get(videoId);
    }

    console.log('Starting subtitle generation for:', videoId);

    // Download video
    const videoPath = await downloadVideo(videoUrl);
    console.log('Video downloaded to:', videoPath);

    // Transcribe with timestamps
    const transcription = await transcribeVideoWithTimestamps(videoPath);
    console.log('Transcription complete, segments:', transcription.segments?.length);

    const result = {
      videoId,
      language: transcription.language,
      duration: transcription.duration,
      text: transcription.text,
      segments: transcription.segments,
      subtitles: {},
    };

    // Generate SRT
    if (format === 'srt' || format === 'both') {
      const srtContent = generateSRT(transcription);
      const srtPath = saveSubtitleFile(srtContent, videoId, 'srt');
      result.subtitles.srt = {
        path: srtPath,
        content: srtContent,
      };
      console.log('SRT subtitle saved:', srtPath);
    }

    // Generate VTT
    if (format === 'vtt' || format === 'both') {
      const vttContent = generateVTT(transcription);
      const vttPath = saveSubtitleFile(vttContent, videoId, 'vtt');
      result.subtitles.vtt = {
        path: vttPath,
        content: vttContent,
      };
      console.log('VTT subtitle saved:', vttPath);
    }

    result.generatedAt = new Date();

    // Cache the result
    subtitleCache.set(videoId, result);

    // Clean up downloaded file
    fs.unlinkSync(videoPath);
    console.log('Video file cleaned up');

    return result;
  } catch (error) {
    console.error('Subtitle generation error:', error.message);
    throw error;
  }
}

/**
 * Get cached subtitles if available
 * @param {string} videoId - Video identifier
 * @returns {Object|null} - Cached subtitles or null
 */
function getCachedSubtitles(videoId) {
  return subtitleCache.get(videoId) || null;
}

/**
 * Translate subtitles to another language
 * @param {Array} segments - Subtitle segments
 * @param {string} targetLanguage - Target language code
 * @returns {Promise<Array>} - Translated segments
 */
async function translateSubtitles(segments, targetLanguage) {
  try {
    const texts = segments.map((s) => s.text).join('\n');

    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content: `Translate the following subtitles to ${targetLanguage}. Keep each line on a separate line. Preserve timing and meaning.`,
        },
        {
          role: 'user',
          content: texts,
        },
      ],
      temperature: 0.3,
      max_tokens: 2000,
    });

    const translatedTexts = response.choices[0].message.content.split('\n');

    // Create new segments with translated text
    const translatedSegments = segments.map((segment, index) => ({
      ...segment,
      text: translatedTexts[index] || segment.text,
    }));

    return translatedSegments;
  } catch (error) {
    console.error('Translation error:', error.message);
    throw error;
  }
}

/**
 * Get subtitle file URL
 * @param {string} videoId - Video identifier
 * @param {string} format - Subtitle format
 * @returns {string|null} - Subtitle file URL or null
 */
function getSubtitleUrl(videoId, format = 'vtt') {
  const subtitlePath = path.join(
    __dirname,
    '../public/subtitles',
    `${videoId}.${format}`
  );

  if (fs.existsSync(subtitlePath)) {
    return `/subtitles/${videoId}.${format}`;
  }

  return null;
}

module.exports = {
  generateSubtitles,
  getCachedSubtitles,
  translateSubtitles,
  getSubtitleUrl,
  generateSRT,
  generateVTT,
};
