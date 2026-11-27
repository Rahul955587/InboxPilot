const Email = require('../models/Email');
const User = require('../models/User');
const { parseGmailMessage } = require('../utils/emailParser');
const { isOpenAIConfigured } = require('../config/openai');
const { classifyEmailById } = require('./classificationService');
const {
  getAuthorizedGmailClient,
  listInboxMessages,
  fetchGmailMessageDetail,
} = require('./gmailService');

/**
 * Synchronize recent Gmail inbox messages into MongoDB for a specific user.
 * Deduplicates existing messages via gmailMessageId and stores normalized bodies/attachments.
 */
async function syncUserInbox(userId, options = {}, deps = {}) {
  const { maxResults = 25, q = '', autoClassify = true } = options;
  const getClient = deps.getAuthorizedGmailClient || getAuthorizedGmailClient;
  const listMessages = deps.listInboxMessages || listInboxMessages;
  const fetchDetail = deps.fetchGmailMessageDetail || fetchGmailMessageDetail;
  const classifyFn = deps.classifyEmailById || classifyEmailById;

  const { gmail, user } = await getClient(userId);
  const refs = await listMessages(gmail, { maxResults, q });

  if (!refs.length) {
    await User.findByIdAndUpdate(userId, { lastSyncedAt: new Date() });
    return {
      fetchedCount: 0,
      insertedCount: 0,
      skippedDuplicates: 0,
      classifiedCount: 0,
      emails: [],
    };
  }

  const refIds = refs.map((m) => String(m.id)).filter(Boolean);
  const existingDocs = await Email.find(
    { userId, gmailMessageId: { $in: refIds } },
    { gmailMessageId: 1 }
  ).lean();
  const existingIds = new Set(existingDocs.map((doc) => doc.gmailMessageId));

  const newRefs = refs.filter((m) => m.id && !existingIds.has(String(m.id)));
  const skippedDuplicates = refIds.length - newRefs.length;

  const parsedEmails = [];
  for (const ref of newRefs) {
    const rawMessage = await fetchDetail(gmail, ref.id);
    if (!rawMessage?.id) continue;
    const normalized = parseGmailMessage(rawMessage);
    parsedEmails.push({
      userId,
      ...normalized,
    });
  }

  let insertedEmails = [];
  if (parsedEmails.length > 0) {
    try {
      insertedEmails = await Email.insertMany(parsedEmails, { ordered: false });
    } catch (err) {
      // Ignore duplicate key errors in case concurrent syncs race
      if (err?.code === 11000 && Array.isArray(err.insertedDocs)) {
        insertedEmails = err.insertedDocs;
      } else {
        throw err;
      }
    }
  }

  let classifiedCount = 0;
  const shouldClassify =
    autoClassify &&
    user?.aiProcessingEnabled !== false &&
    (deps.classifyEmailById || isOpenAIConfigured());

  if (shouldClassify && insertedEmails.length > 0) {
    for (const inserted of insertedEmails) {
      try {
        await classifyFn(userId, inserted._id);
        classifiedCount += 1;
      } catch {
        // Keep sync resilient even if AI classification fails for an email
      }
    }
  }

  await User.findByIdAndUpdate(userId, { lastSyncedAt: new Date() });

  return {
    fetchedCount: refIds.length,
    insertedCount: insertedEmails.length,
    skippedDuplicates,
    classifiedCount,
    emails: insertedEmails,
  };
}

module.exports = {
  syncUserInbox,
};
