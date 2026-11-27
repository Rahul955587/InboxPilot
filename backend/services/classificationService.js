const { z } = require('zod');
const Email = require('../models/Email');
const { createOpenAIClient, getOpenAIModel } = require('../config/openai');

const CATEGORIES = [
  'Work',
  'Personal',
  'Education',
  'Finance',
  'Promotions',
  'Meetings',
  'Support',
  'Other',
];

const URGENCIES = ['Low', 'Medium', 'High', 'Critical'];
const SENTIMENTS = ['Positive', 'Neutral', 'Negative'];

const classificationSchema = z.object({
  category: z.enum(CATEGORIES).catch('Other'),
  intent: z.string().trim().min(1).max(200).catch('General correspondence'),
  urgency: z.enum(URGENCIES).catch('Low'),
  sentiment: z.enum(SENTIMENTS).catch('Neutral'),
  requiresAction: z.boolean().catch(false),
  requiresHuman: z.boolean().catch(false),
  reviewReason: z.string().trim().max(300).catch(''),
  suggestedAction: z.string().trim().max(300).catch(''),
  summary: z.string().trim().min(1).max(500),
  confidence: z.number().min(0).max(1).catch(0.85),
});

const SENSITIVE_RULES = [
  {
    pattern: /\b(interview|shortlisted|recruiter|offer letter|job offer|hiring team)\b/i,
    reason: 'Job interview or recruitment correspondence detected',
    suggestedAction: 'Review schedule and respond personally to the recruiter.',
  },
  {
    pattern: /\b(chargeback|payment dispute|unauthorized|fraud|refund demand|overdue invoice)\b/i,
    reason: 'Payment dispute or billing anomaly detected',
    suggestedAction: 'Verify transaction records before replying.',
  },
  {
    pattern: /\b(legal notice|subpoena|lawsuit|cease and desist|attorney|compliance violation)\b/i,
    reason: 'Legal or compliance notice detected',
    suggestedAction: 'Escalate for human/legal review immediately.',
  },
  {
    pattern: /\b(complaint|unacceptable|furious|escalate|terrible service|cancel my account)\b/i,
    reason: 'Customer complaint or negative escalation detected',
    suggestedAction: 'Craft a careful personalized response addressing the issue.',
  },
  {
    pattern: /\b(confidential|medical|ssn|social security|bank account|wire transfer)\b/i,
    reason: 'Sensitive personal or financial information detected',
    suggestedAction: 'Verify sender authenticity before taking action.',
  },
];

/**
 * Deterministic safety escalation check for sensitive emails that must never be auto-handled.
 */
function detectSensitiveEscalation(email) {
  const combined = `${email.subject || ''}\n${email.body || email.snippet || ''}`;
  for (const rule of SENSITIVE_RULES) {
    if (rule.pattern.test(combined)) {
      return rule;
    }
  }
  return null;
}

/**
 * Parse and validate structured JSON returned by OpenAI.
 */
function parseClassificationJson(rawContent) {
  let parsedJson;
  try {
    parsedJson = JSON.parse(rawContent);
  } catch {
    const err = new Error('AI returned malformed JSON during email classification.');
    err.statusCode = 502;
    throw err;
  }

  const validated = classificationSchema.safeParse(parsedJson);
  if (!validated.success) {
    const err = new Error('AI classification JSON failed schema validation.');
    err.statusCode = 502;
    throw err;
  }

  return validated.data;
}

/**
 * Classify a single stored email using OpenAI structured JSON output and safety rules.
 */
async function classifyEmailById(userId, emailId, deps = {}) {
  const email = await Email.findOne({ _id: emailId, userId });
  if (!email) {
    const err = new Error('Email not found.');
    err.statusCode = 404;
    throw err;
  }

  const client = deps.openaiClient || createOpenAIClient();
  const truncatedBody = String(email.body || email.snippet || '').slice(0, 4000);

  const systemPrompt = [
    'You are InboxPilot AI, an email triage classifier.',
    'Analyze the email and return ONLY a valid JSON object matching this exact schema:',
    '{',
    '  "category": "Work" | "Personal" | "Education" | "Finance" | "Promotions" | "Meetings" | "Support" | "Other",',
    '  "intent": string (short phrase describing what the sender wants),',
    '  "urgency": "Low" | "Medium" | "High" | "Critical",',
    '  "sentiment": "Positive" | "Neutral" | "Negative",',
    '  "requiresAction": boolean,',
    '  "requiresHuman": boolean (true for job interviews, payment disputes, legal notices, complaints, sensitive personal messages, important client requests, or uncertain classification),',
    '  "reviewReason": string (empty if requiresHuman is false, else short reason),',
    '  "suggestedAction": string (concise next step for the user),',
    '  "summary": string (1-2 sentence summary),',
    '  "confidence": number (0 to 1)',
    '}',
  ].join('\n');

  const userPrompt = [
    `From: ${email.sender}`,
    `Subject: ${email.subject}`,
    `Body:\n${truncatedBody}`,
  ].join('\n\n');

  let rawContent = '';
  let attempts = 0;
  let result = null;

  while (attempts < 2) {
    attempts += 1;
    let completion;
    try {
      completion = await client.chat.completions.create({
        model: getOpenAIModel(),
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
    } catch (apiErr) {
      const wrapped = new Error(
        `OpenAI classification request failed: ${apiErr.message || 'upstream error'}`
      );
      wrapped.statusCode = 502;
      throw wrapped;
    }

    rawContent = completion?.choices?.[0]?.message?.content || '';
    try {
      result = parseClassificationJson(rawContent);
      break;
    } catch (parseErr) {
      if (attempts >= 2) throw parseErr;
    }
  }

  // Deterministic escalation guardrails
  const sensitiveMatch = detectSensitiveEscalation(email);
  let requiresHuman = Boolean(result.requiresHuman);
  let reviewReason = result.reviewReason || '';
  let suggestedAction = result.suggestedAction || '';

  if (sensitiveMatch) {
    requiresHuman = true;
    if (!reviewReason) reviewReason = sensitiveMatch.reason;
    if (!suggestedAction) suggestedAction = sensitiveMatch.suggestedAction;
  } else if (result.confidence < 0.7) {
    requiresHuman = true;
    reviewReason = reviewReason || 'Uncertain AI classification (low confidence)';
    suggestedAction = suggestedAction || 'Verify email category and respond manually if needed.';
  } else if (requiresHuman && !reviewReason) {
    reviewReason = 'Flagged for human attention by AI triage';
  }

  email.category = result.category;
  email.intent = result.intent;
  email.urgency = result.urgency;
  email.sentiment = result.sentiment;
  email.summary = result.summary;
  email.requiresAction = result.requiresAction;
  email.requiresHuman = requiresHuman;
  email.reviewReason = reviewReason;
  email.suggestedAction = suggestedAction;
  email.confidence = result.confidence;
  email.reviewStatus = requiresHuman
    ? email.reviewStatus === 'reviewed' || email.reviewStatus === 'archived'
      ? email.reviewStatus
      : 'pending'
    : 'none';
  email.processed = true;
  email.classifiedAt = new Date();

  await email.save();
  return email;
}

/**
 * Classify up to `limit` unprocessed emails for a user.
 */
async function classifyUnprocessedEmails(userId, limit = 10, deps = {}) {
  const pending = await Email.find({ userId, processed: false })
    .sort({ receivedAt: -1 })
    .limit(limit)
    .select('_id')
    .lean();

  const classified = [];
  const errors = [];

  for (const item of pending) {
    try {
      const updated = await classifyEmailById(userId, item._id, deps);
      classified.push(updated);
    } catch (err) {
      errors.push({ emailId: String(item._id), message: err.message });
    }
  }

  return {
    attempted: pending.length,
    classifiedCount: classified.length,
    errorCount: errors.length,
    emails: classified,
    errors,
  };
}

module.exports = {
  CATEGORIES,
  URGENCIES,
  SENTIMENTS,
  detectSensitiveEscalation,
  parseClassificationJson,
  classifyEmailById,
  classifyUnprocessedEmails,
};
