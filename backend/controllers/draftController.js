const Draft = require('../models/Draft');
const { saveReplyAsGmailDraft } = require('../services/replyService');

/**
 * List AI-generated and Gmail-saved drafts for the authenticated user.
 * GET /api/drafts
 */
async function listDrafts(req, res, next) {
  try {
    const status = req.query.status;
    const filter = { userId: req.user._id };

    if (status && status !== 'all') {
      filter.status = status;
    } else {
      filter.status = { $ne: 'discarded' };
    }

    const drafts = await Draft.find(filter)
      .populate('emailId', 'sender senderName senderEmail subject receivedAt category urgency')
      .sort({ updatedAt: -1 })
      .lean();

    return res.json({ drafts });
  } catch (err) {
    return next(err);
  }
}

/**
 * Save a reviewed reply as an actual Gmail draft.
 * POST /api/drafts  or  POST /api/emails/:id/save-draft
 */
async function saveDraftToGmail(req, res, next) {
  try {
    const emailId = req.params.id || req.body.emailId;
    const { draftId, replyText } = req.body;

    const draft = await saveReplyAsGmailDraft(req.user._id, {
      emailId,
      draftId,
      replyText,
    });

    return res.status(201).json({
      message: 'Reply saved as a draft in Gmail.',
      draft,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Update an existing draft's reply text inside InboxPilot before saving to Gmail.
 * PATCH /api/drafts/:id
 */
async function updateDraft(req, res, next) {
  try {
    const draft = await Draft.findOne({ _id: req.params.id, userId: req.user._id });
    if (!draft) {
      return res.status(404).json({ message: 'Draft not found.' });
    }

    draft.generatedReply = req.body.replyText.trim();
    await draft.save();
    await draft.populate(
      'emailId',
      'sender senderName senderEmail subject receivedAt category urgency'
    );

    return res.json({
      message: 'Draft updated.',
      draft,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Discard/delete a draft record from InboxPilot.
 * DELETE /api/drafts/:id
 */
async function deleteDraft(req, res, next) {
  try {
    const deleted = await Draft.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({ message: 'Draft not found.' });
    }

    return res.json({ message: 'Draft deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listDrafts,
  saveDraftToGmail,
  updateDraft,
  deleteDraft,
};
