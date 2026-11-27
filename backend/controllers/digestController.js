const Digest = require('../models/Digest');
const { generateDailyDigestForUser } = require('../services/digestService');

/**
 * List daily digests for the authenticated user (most recent first).
 * GET /api/digest
 */
async function getDigests(req, res, next) {
  try {
    const limit = Math.min(30, Number(req.query.limit || 10));
    const digests = await Digest.find({ userId: req.user._id })
      .populate('importantEmails', 'sender senderName subject urgency category summary receivedAt')
      .sort({ dateKey: -1 })
      .limit(limit)
      .lean();

    return res.json({
      digest: digests[0] || null,
      digests,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Generate a daily digest on demand (prevents duplicates unless regenerate=true).
 * POST /api/digest/generate
 */
async function generateDigest(req, res, next) {
  try {
    const { regenerate = false, sendEmail = false } = req.body || {};
    const result = await generateDailyDigestForUser(req.user._id, {
      date: new Date(),
      regenerate,
      sendEmail,
    });

    return res.status(result.alreadyExists ? 200 : 201).json({
      message: result.alreadyExists
        ? 'Daily digest already exists for today.'
        : 'Daily digest generated successfully.',
      alreadyExists: result.alreadyExists,
      digest: result.digest,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDigests,
  generateDigest,
};
