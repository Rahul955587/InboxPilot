const {
  classifyEmailById,
  classifyUnprocessedEmails,
} = require('../services/classificationService');
const { generateReplyForEmail } = require('../services/replyService');

/**
 * Classify a single email by ID using OpenAI structured output.
 * POST /api/ai/classify/:id
 */
async function classifyEmail(req, res, next) {
  try {
    const email = await classifyEmailById(req.user._id, req.params.id);
    return res.json({
      message: 'Email classified successfully.',
      email,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Classify a batch of unprocessed emails for the authenticated user.
 * POST /api/ai/classify-batch
 */
async function classifyBatch(req, res, next) {
  try {
    const limit = req.body?.limit || 10;
    const result = await classifyUnprocessedEmails(req.user._id, limit);
    const firstError = result.errors?.[0]?.message || '';
    const message =
      result.classifiedCount === 0 && firstError
        ? `Classified 0 of ${result.attempted} email(s): ${firstError}`
        : `Classified ${result.classifiedCount} of ${result.attempted} email(s).`;

    return res.json({
      message,
      firstError: firstError || null,
      ...result,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Generate a context-aware reply draft (never sends automatically).
 * POST /api/ai/generate-reply
 */
async function generateReply(req, res, next) {
  try {
    const { emailId, tone = 'professional' } = req.body;
    const draft = await generateReplyForEmail(req.user._id, { emailId, tone });
    return res.status(201).json({
      message: 'Reply draft generated. Review before saving to Gmail.',
      draft,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  classifyEmail,
  classifyBatch,
  generateReply,
};
