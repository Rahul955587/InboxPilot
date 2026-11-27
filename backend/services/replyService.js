const Email = require('../models/Email');
const Draft = require('../models/Draft');
const { createOpenAIClient, getOpenAIModel } = require('../config/openai');
const { createGmailDraft } = require('./gmailService');

const TONE_INSTRUCTIONS = {
  professional: 'Write a polite, clear, and professional business reply.',
  friendly: 'Write a warm, approachable, and helpful reply while staying clear.',
  concise: 'Write a very short, direct, and concise reply (2-4 sentences maximum).',
};

/**
 * Generate a context-aware reply for an email and store it as a Draft in MongoDB.
 * Never sends emails automatically.
 */
async function generateReplyForEmail(userId, { emailId, tone = 'professional' }, deps = {}) {
  const email = await Email.findOne({ _id: emailId, userId });
  if (!email) {
    const err = new Error('Email not found.');
    err.statusCode = 404;
    throw err;
  }

  const normalizedTone = TONE_INSTRUCTIONS[tone] ? tone : 'professional';
  const client = deps.openaiClient || createOpenAIClient();
  const bodySnippet = String(email.body || email.snippet || '').slice(0, 4000);

  const systemPrompt = [
    'You are InboxPilot AI, an email reply drafting assistant.',
    TONE_INSTRUCTIONS[normalizedTone],
    'Rules:',
    '- Reply ONLY with the email body text (no Subject line, no markdown code fences).',
    '- Do not fabricate commitments, numbers, or attachments not supported by the thread.',
    '- Keep placeholders like [Your Name] only if a signature is needed.',
  ].join('\n');

  const userPrompt = [
    `From: ${email.sender}`,
    `Subject: ${email.subject}`,
    email.summary ? `Summary: ${email.summary}` : '',
    `Email Body:\n${bodySnippet}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  let generatedReply = '';
  try {
    const completion = await client.chat.completions.create({
      model: getOpenAIModel(),
      temperature: 0.4,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });
    generatedReply = (completion?.choices?.[0]?.message?.content || '').trim();
  } catch (apiErr) {
    const err = new Error(
      `OpenAI reply generation failed: ${apiErr.message || 'upstream error'}`
    );
    err.statusCode = 502;
    throw err;
  }

  if (!generatedReply) {
    const err = new Error('AI returned an empty reply.');
    err.statusCode = 502;
    throw err;
  }

  const draft = await Draft.create({
    userId,
    emailId: email._id,
    generatedReply,
    tone: normalizedTone,
    status: 'generated',
  });

  await draft.populate('emailId', 'sender senderName senderEmail subject receivedAt category urgency');
  return draft;
}

/**
 * Save a reviewed/edited reply as an actual Gmail draft and update Draft record in MongoDB.
 */
async function saveReplyAsGmailDraft(
  userId,
  { emailId, draftId, replyText },
  deps = {}
) {
  const email = await Email.findOne({ _id: emailId, userId });
  if (!email) {
    const err = new Error('Email not found.');
    err.statusCode = 404;
    throw err;
  }

  const cleanText = String(replyText || '').trim();
  if (!cleanText) {
    const err = new Error('Reply text cannot be empty.');
    err.statusCode = 400;
    throw err;
  }

  const recipient = email.senderEmail || email.sender;
  if (!recipient || !recipient.includes('@')) {
    const err = new Error('Original email does not have a valid sender email address.');
    err.statusCode = 400;
    throw err;
  }

  const subject = /^re:/i.test(email.subject || '')
    ? email.subject
    : `Re: ${email.subject || '(No Subject)'}`;

  const draftCreator = deps.createGmailDraft || createGmailDraft;
  const { gmailDraftId } = await draftCreator(userId, {
    to: recipient,
    subject,
    body: cleanText,
    threadId: email.threadId || undefined,
  });

  let draft = null;
  if (draftId) {
    draft = await Draft.findOne({ _id: draftId, userId, emailId: email._id });
  }

  if (draft) {
    draft.generatedReply = cleanText;
    draft.status = 'saved_to_gmail';
    draft.gmailDraftId = gmailDraftId;
    draft.savedAt = new Date();
    await draft.save();
  } else {
    draft = await Draft.create({
      userId,
      emailId: email._id,
      generatedReply: cleanText,
      tone: 'professional',
      status: 'saved_to_gmail',
      gmailDraftId,
      savedAt: new Date(),
    });
  }

  await draft.populate('emailId', 'sender senderName senderEmail subject receivedAt category urgency');
  return draft;
}

module.exports = {
  TONE_INSTRUCTIONS,
  generateReplyForEmail,
  saveReplyAsGmailDraft,
};
