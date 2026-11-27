const { z } = require('zod');
const Email = require('../models/Email');
const Draft = require('../models/Draft');
const Digest = require('../models/Digest');
const User = require('../models/User');
const { createOpenAIClient, isOpenAIConfigured, getOpenAIModel } = require('../config/openai');
const { sendGmailMessage } = require('./gmailService');

const digestAiSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  highlights: z.array(z.string().trim().min(1).max(250)).max(6).catch([]),
});

/**
 * Format a Date as YYYY-MM-DD in the user's configured IANA timezone (fallback UTC).
 */
function getDateKeyForTimezone(date = new Date(), timezone = 'UTC') {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);

    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Get current HH:MM in the user's configured timezone.
 */
function getCurrentHHMMInTimezone(date = new Date(), timezone = 'UTC') {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.hour}:${map.minute}`;
  } catch {
    return date.toISOString().slice(11, 16);
  }
}

/**
 * Build a deterministic summary when OpenAI is unavailable or fails.
 */
function buildFallbackSummary({
  totalEmails,
  routineEmails,
  urgentEmails,
  aiDraftsCount,
  needsReviewCount,
  importantEmailDocs,
}) {
  if (totalEmails === 0) {
    return {
      summary: 'No emails were received during this reporting window.',
      highlights: ['Inbox had zero new messages for this period.'],
    };
  }

  const summary = `Received ${totalEmails} email(s): ${routineEmails} routine, ${urgentEmails} urgent, ${needsReviewCount} requiring human review, and ${aiDraftsCount} AI draft(s) generated.`;
  const highlights = importantEmailDocs
    .slice(0, 4)
    .map((e) => `${e.subject} (from ${e.senderName || e.sender})`);

  return { summary, highlights };
}

/**
 * Generate (or retrieve existing) End-of-Day Digest for a user.
 * Prevents duplicate digest records per user per dateKey unless regenerate=true.
 */
async function generateDailyDigestForUser(
  userId,
  { date = new Date(), regenerate = false, sendEmail = false } = {},
  deps = {}
) {
  const user = await User.findById(userId);
  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }

  const targetDate = date instanceof Date ? date : new Date(date);
  const timezone = user.timezone || 'UTC';
  const dateKey = getDateKeyForTimezone(targetDate, timezone);

  const existing = await Digest.findOne({ userId, dateKey }).populate(
    'importantEmails',
    'sender senderName subject urgency category summary receivedAt'
  );

  if (existing && !regenerate) {
    return { digest: existing, alreadyExists: true };
  }

  // Query emails from the 24-hour window ending at targetDate (or matching the date)
  const windowEnd = new Date(targetDate);
  const windowStart = new Date(windowEnd.getTime() - 24 * 60 * 60 * 1000);

  let dayEmails = await Email.find({
    userId,
    receivedAt: { $gte: windowStart, $lte: windowEnd },
  })
    .select('-htmlBody')
    .sort({ receivedAt: -1 })
    .lean();

  // If no emails fell into the strict last-24h receivedAt window, fall back to recently synced emails
  if (dayEmails.length === 0) {
    dayEmails = await Email.find({
      userId,
      createdAt: { $gte: windowStart, $lte: windowEnd },
    })
      .select('-htmlBody')
      .sort({ receivedAt: -1 })
      .lean();
  }

  const emailIds = dayEmails.map((e) => e._id);
  const aiDraftsCount = emailIds.length
    ? await Draft.countDocuments({ userId, emailId: { $in: emailIds } })
    : 0;

  const categories = {};
  let urgentEmails = 0;
  let needsReviewCount = 0;
  const importantEmailDocs = [];

  for (const email of dayEmails) {
    const cat = email.category || 'Other';
    categories[cat] = (categories[cat] || 0) + 1;

    const isUrgent = email.urgency === 'High' || email.urgency === 'Critical';
    if (isUrgent) urgentEmails += 1;

    const needsReview = email.requiresHuman && email.reviewStatus !== 'reviewed' && email.reviewStatus !== 'archived';
    if (needsReview) needsReviewCount += 1;

    if (isUrgent || needsReview || email.requiresAction) {
      importantEmailDocs.push(email);
    }
  }

  const routineEmails = Math.max(0, dayEmails.length - urgentEmails - needsReviewCount);

  let aiNarrative = buildFallbackSummary({
    totalEmails: dayEmails.length,
    routineEmails,
    urgentEmails,
    aiDraftsCount,
    needsReviewCount,
    importantEmailDocs,
  });

  if (dayEmails.length > 0 && (deps.openaiClient || isOpenAIConfigured())) {
    try {
      const client = deps.openaiClient || createOpenAIClient();
      const digestInput = dayEmails.slice(0, 25).map((e) => ({
        sender: e.senderName || e.sender,
        subject: e.subject,
        category: e.category,
        urgency: e.urgency,
        requiresHuman: e.requiresHuman,
        summary: e.summary || e.snippet,
      }));

      const completion = await client.chat.completions.create({
        model: getOpenAIModel(),
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Create a consolidated end-of-day email digest. Return ONLY JSON: { "summary": string (2-3 crisp sentences), "highlights": string[] (up to 5 key reminders/actions) }.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              dateKey,
              totalEmails: dayEmails.length,
              routineEmails,
              urgentEmails,
              aiDraftsCount,
              needsReviewCount,
              emails: digestInput,
            }),
          },
        ],
      });

      const parsed = JSON.parse(completion?.choices?.[0]?.message?.content || '{}');
      const validated = digestAiSchema.safeParse(parsed);
      if (validated.success) {
        aiNarrative = validated.data;
      }
    } catch {
      // Keep deterministic fallback summary so digest generation remains resilient
    }
  }

  const digestPayload = {
    userId,
    date: targetDate,
    dateKey,
    timezone,
    totalEmails: dayEmails.length,
    routineEmails,
    urgentEmails,
    aiDraftsCount,
    needsReviewCount,
    categories,
    highlights: aiNarrative.highlights,
    summary: aiNarrative.summary,
    importantEmails: importantEmailDocs.slice(0, 10).map((e) => e._id),
  };

  const shouldEmail = Boolean(sendEmail || user.digestEmailEnabled);
  let emailedToGmail = existing?.emailedToGmail || false;

  if (shouldEmail && user.gmailConnected && (user.gmailEmail || user.email) && !emailedToGmail) {
    try {
      const senderFn = deps.sendGmailMessage || sendGmailMessage;
      const bodyLines = [
        `InboxPilot Daily Digest (${dateKey})`,
        '',
        `Total Emails: ${dayEmails.length}`,
        `Routine: ${routineEmails} | Urgent: ${urgentEmails} | Needs Review: ${needsReviewCount} | AI Drafts: ${aiDraftsCount}`,
        '',
        'AI Summary:',
        aiNarrative.summary,
        '',
        ...(aiNarrative.highlights.length
          ? ['Important Highlights:', ...aiNarrative.highlights.map((h) => `- ${h}`)]
          : []),
      ];

      await senderFn(userId, {
        to: user.gmailEmail || user.email,
        subject: `InboxPilot Daily Digest — ${dateKey}`,
        body: bodyLines.join('\n'),
      });
      emailedToGmail = true;
    } catch {
      // Do not fail digest persistence if email delivery fails
    }
  }

  digestPayload.emailedToGmail = emailedToGmail;

  const saved = await Digest.findOneAndUpdate(
    { userId, dateKey },
    { $set: digestPayload },
    { new: true, upsert: true }
  ).populate('importantEmails', 'sender senderName subject urgency category summary receivedAt');

  return { digest: saved, alreadyExists: false };
}

module.exports = {
  getDateKeyForTimezone,
  getCurrentHHMMInTimezone,
  generateDailyDigestForUser,
};
