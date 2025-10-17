const openai = require('./openaiConfig');

/**
 * Moderate chat messages using OpenAI Moderation API
 * @param {string} message - The message to moderate
 * @returns {Promise<Object>} - Moderation result with flagged status
 */
async function moderateMessage(message) {
  try {
    const moderation = await openai.moderations.create({
      input: message,
    });

    const results = moderation.results[0];

    return {
      flagged: results.flagged,
      categories: results.categories,
      categoryScores: results.category_scores,
      message: message,
    };
  } catch (error) {
    console.error('Moderation API error:', error.message);
    // If API fails, allow message but log error
    return {
      flagged: false,
      error: error.message,
      message: message,
    };
  }
}

/**
 * Check if message should be blocked based on moderation
 * @param {Object} moderationResult - Result from moderateMessage
 * @returns {boolean} - True if message should be blocked
 */
function shouldBlockMessage(moderationResult) {
  if (!moderationResult.flagged) return false;

  // Block if any category is flagged
  const { categories } = moderationResult;
  return (
    categories.hate ||
    categories.harassment ||
    categories['hate/threatening'] ||
    categories['harassment/threatening'] ||
    categories['self-harm'] ||
    categories.sexual ||
    categories['sexual/minors'] ||
    categories.violence ||
    categories['violence/graphic']
  );
}

/**
 * Get warning message for flagged content
 * @param {Object} moderationResult - Result from moderateMessage
 * @returns {string} - Warning message
 */
function getWarningMessage(moderationResult) {
  const { categories } = moderationResult;
  const flaggedCategories = Object.keys(categories).filter(
    (key) => categories[key]
  );

  return `Your message was flagged for: ${flaggedCategories.join(', ')}. Please be respectful.`;
}

module.exports = {
  moderateMessage,
  shouldBlockMessage,
  getWarningMessage,
};
