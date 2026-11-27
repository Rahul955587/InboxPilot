const Email = require('../models/Email');

/**
 * Retrieve emails needing human review for a specific user.
 */
async function getHumanReviewEmails(userId, status = 'pending') {
  const filter = { userId };

  if (status === 'pending') {
    filter.requiresHuman = true;
    filter.reviewStatus = { $in: ['pending', 'none'] };
  } else if (status === 'reviewed') {
    filter.reviewStatus = 'reviewed';
  } else if (status === 'archived') {
    filter.reviewStatus = 'archived';
  } else {
    filter.$or = [
      { requiresHuman: true },
      { reviewStatus: { $in: ['pending', 'reviewed', 'archived'] } },
    ];
  }

  return Email.find(filter)
    .select('-htmlBody')
    .sort({ receivedAt: -1 })
    .lean();
}

/**
 * Update human review status for a single user-owned email.
 */
async function updateHumanReviewStatus(userId, emailId, action) {
  const email = await Email.findOne({ _id: emailId, userId });
  if (!email) {
    const err = new Error('Email not found.');
    err.statusCode = 404;
    throw err;
  }

  if (action === 'reviewed') {
    email.reviewStatus = 'reviewed';
    email.requiresHuman = false;
    email.reviewedAt = new Date();
  } else if (action === 'archive') {
    email.reviewStatus = 'archived';
    email.requiresHuman = false;
    email.reviewedAt = new Date();
  } else if (action === 'reopen') {
    email.reviewStatus = 'pending';
    email.requiresHuman = true;
    email.reviewedAt = null;
  } else {
    const err = new Error('Invalid review action.');
    err.statusCode = 400;
    throw err;
  }

  await email.save();
  return email;
}

module.exports = {
  getHumanReviewEmails,
  updateHumanReviewStatus,
};
