const Email = require('../models/Email');
const Draft = require('../models/Draft');
const { syncUserInbox } = require('../services/emailSyncService');
const {
  getHumanReviewEmails,
  updateHumanReviewStatus,
} = require('../services/humanReviewService');

/**
 * Escape special regex characters in user search input.
 */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Fetch paginated stored emails scoped strictly to the authenticated user.
 * GET /api/emails
 */
async function getEmails(req, res, next) {
  try {
    const {
      page = 1,
      limit = 20,
      search = '',
      category,
      urgency,
      requiresHuman,
      importantOnly,
      processed,
    } = req.query;

    const filter = { userId: req.user._id };

    if (category && category !== 'All') {
      filter.category = category;
    }
    if (urgency && urgency !== 'All') {
      filter.urgency = urgency;
    }
    if (requiresHuman === 'true') {
      filter.requiresHuman = true;
    }
    if (importantOnly === 'true') {
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { urgency: { $in: ['High', 'Critical'] } },
            { requiresAction: true },
          ],
        },
      ];
    }
    if (processed === 'true') filter.processed = true;
    if (processed === 'false') filter.processed = false;

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { subject: regex },
            { sender: regex },
            { senderName: regex },
            { senderEmail: regex },
            { snippet: regex },
          ],
        },
      ];
    }

    const skip = (page - 1) * limit;

    const [emails, total] = await Promise.all([
      Email.find(filter)
        .select('-htmlBody')
        .sort({ receivedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Email.countDocuments(filter),
    ]);

    return res.json({
      emails,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Fetch full email details by ID scoped to the authenticated user.
 * GET /api/emails/:id
 */
async function getEmailById(req, res, next) {
  try {
    const email = await Email.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!email) {
      return res.status(404).json({ message: 'Email not found.' });
    }

    return res.json({ email });
  } catch (err) {
    return next(err);
  }
}

/**
 * Trigger Gmail inbox synchronization for the authenticated user.
 * POST /api/emails/sync
 */
async function syncEmails(req, res, next) {
  try {
    const { maxResults = 25, q = '' } = req.body || {};
    const result = await syncUserInbox(req.user._id, { maxResults, q });

    return res.json({
      message: `Synchronized ${result.insertedCount} new email(s).`,
      fetchedCount: result.fetchedCount,
      insertedCount: result.insertedCount,
      skippedDuplicates: result.skippedDuplicates,
      classifiedCount: result.classifiedCount,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Retrieve human-review queue emails for the authenticated user.
 * GET /api/review
 */
async function getReviewQueue(req, res, next) {
  try {
    const status = req.query.status || 'pending';
    const emails = await getHumanReviewEmails(req.user._id, status);
    return res.json({ emails });
  } catch (err) {
    return next(err);
  }
}

/**
 * Update human review status for a single email.
 * PATCH /api/review/:id
 */
async function patchReviewItem(req, res, next) {
  try {
    const { action } = req.body;
    const email = await updateHumanReviewStatus(req.user._id, req.params.id, action);
    return res.json({
      message: `Email marked as ${email.reviewStatus}.`,
      email,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Return dashboard statistics and category/urgency distributions for the user.
 * GET /api/dashboard/stats
 */
async function getDashboardStats(req, res, next) {
  try {
    const userId = req.user._id;

    const [
      totalEmails,
      processedEmails,
      urgentEmails,
      needsReviewEmails,
      aiDraftsCount,
      savedGmailDraftsCount,
      categoryAgg,
      urgencyAgg,
    ] = await Promise.all([
      Email.countDocuments({ userId }),
      Email.countDocuments({ userId, processed: true }),
      Email.countDocuments({ userId, urgency: { $in: ['High', 'Critical'] } }),
      Email.countDocuments({
        userId,
        requiresHuman: true,
        reviewStatus: { $in: ['pending', 'none'] },
      }),
      Draft.countDocuments({ userId, status: { $ne: 'discarded' } }),
      Draft.countDocuments({ userId, status: 'saved_to_gmail' }),
      Email.aggregate([
        { $match: { userId } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
      Email.aggregate([
        { $match: { userId } },
        { $group: { _id: '$urgency', count: { $sum: 1 } } },
      ]),
    ]);

    const categoryBreakdown = {};
    for (const row of categoryAgg) {
      if (row._id) categoryBreakdown[row._id] = row.count;
    }

    const urgencyBreakdown = { Low: 0, Medium: 0, High: 0, Critical: 0 };
    for (const row of urgencyAgg) {
      if (row._id && urgencyBreakdown[row._id] !== undefined) {
        urgencyBreakdown[row._id] = row.count;
      }
    }

    return res.json({
      stats: {
        totalEmails,
        processedEmails,
        urgentEmails,
        needsReviewEmails,
        aiDraftsCount,
        savedGmailDraftsCount,
        categorizedEmails: processedEmails,
      },
      charts: {
        byCategory: categoryBreakdown,
        byUrgency: urgencyBreakdown,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getEmails,
  getEmailById,
  syncEmails,
  getReviewQueue,
  patchReviewItem,
  getDashboardStats,
};
