const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../app');
const User = require('../models/User');
const Email = require('../models/Email');
const Draft = require('../models/Draft');
const Digest = require('../models/Digest');
const { classifyEmailById } = require('../services/classificationService');
const {
  generateReplyForEmail,
  saveReplyAsGmailDraft,
} = require('../services/replyService');
const { generateDailyDigestForUser } = require('../services/digestService');
const { runDueDigests } = require('../jobs/dailyDigestJob');
const {
  resolveAIConfig,
  GEMINI_OPENAI_BASE_URL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_MODEL,
} = require('../config/openai');

describe('Phases 3-7: Classification, Replies, Review, Digest, Stats & Isolation', () => {
  let mongoServer;
  let app;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test_jwt_secret_for_inboxpilot';
    process.env.TOKEN_ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    app = createApp();
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Email.deleteMany({}),
      Draft.deleteMany({}),
      Digest.deleteMany({}),
    ]);
  });

  function mockOpenAI(content) {
    return {
      chat: {
        completions: {
          create: async () => ({
            choices: [{ message: { content } }],
          }),
        },
      },
    };
  }

  it('classifies email with structured JSON and triggers safety escalation rules', async () => {
    const user = await User.create({
      name: 'Rahul',
      email: 'rahul@example.com',
      password: 'Password123!',
    });

    const deadlineEmail = await Email.create({
      userId: user._id,
      gmailMessageId: 'msg-edu-1',
      sender: 'Prof <prof@uni.edu>',
      senderEmail: 'prof@uni.edu',
      subject: 'Urgent - Project submission deadline',
      body: 'Hi Rahul, Please submit your project before tomorrow. Evaluation starts Monday.',
    });

    const classified = await classifyEmailById(user._id, deadlineEmail._id, {
      openaiClient: mockOpenAI(
        JSON.stringify({
          category: 'Education',
          intent: 'Deadline reminder',
          urgency: 'High',
          sentiment: 'Neutral',
          requiresAction: true,
          requiresHuman: false,
          reviewReason: '',
          suggestedAction: 'Submit project files today',
          summary: 'Project submission is due tomorrow.',
          confidence: 0.94,
        })
      ),
    });

    assert.equal(classified.category, 'Education');
    assert.equal(classified.urgency, 'High');
    assert.equal(classified.requiresAction, true);
    assert.equal(classified.requiresHuman, false);
    assert.equal(classified.processed, true);

    // Safety escalation overrides requiresHuman: false for interview invitations
    const interviewEmail = await Email.create({
      userId: user._id,
      gmailMessageId: 'msg-interview-1',
      sender: 'Talent Team <jobs@tech.com>',
      senderEmail: 'jobs@tech.com',
      subject: 'Interview Invitation - Backend Engineer',
      body: 'We would love to invite you to an interview next Tuesday.',
    });

    const escalated = await classifyEmailById(user._id, interviewEmail._id, {
      openaiClient: mockOpenAI(
        JSON.stringify({
          category: 'Work',
          intent: 'Schedule interview',
          urgency: 'High',
          sentiment: 'Positive',
          requiresAction: true,
          requiresHuman: false,
          reviewReason: '',
          suggestedAction: '',
          summary: 'Company invited user for a backend engineer interview.',
          confidence: 0.9,
        })
      ),
    });

    assert.equal(escalated.requiresHuman, true);
    assert.equal(escalated.reviewStatus, 'pending');
    assert.ok(escalated.reviewReason.includes('interview'));
  });

  it('handles malformed AI JSON and OpenAI API failures gracefully', async () => {
    const user = await User.create({
      name: 'Failure Test',
      email: 'fail@example.com',
      password: 'Password123!',
    });

    const email = await Email.create({
      userId: user._id,
      gmailMessageId: 'msg-bad-json',
      sender: 'a@b.com',
      subject: 'Hello',
      body: 'Test body',
    });

    await assert.rejects(
      () =>
        classifyEmailById(user._id, email._id, {
          openaiClient: mockOpenAI('NOT VALID JSON {{{'),
        }),
      (err) => err.statusCode === 502
    );

    await assert.rejects(
      () =>
        classifyEmailById(user._id, email._id, {
          openaiClient: {
            chat: {
              completions: {
                create: async () => {
                  throw new Error('Rate limit');
                },
              },
            },
          },
        }),
      (err) => err.statusCode === 502
    );
  });

  it('generates context-aware replies and saves them as Gmail drafts without sending', async () => {
    const user = await User.create({
      name: 'Reply User',
      email: 'reply@example.com',
      password: 'Password123!',
    });

    const email = await Email.create({
      userId: user._id,
      gmailMessageId: 'msg-reply-1',
      threadId: 'thr-reply-1',
      sender: 'Manager <manager@acme.com>',
      senderEmail: 'manager@acme.com',
      subject: 'Project Progress Update',
      body: 'Hi Rahul, Can you share your project progress by tomorrow?',
    });

    const draft = await generateReplyForEmail(
      user._id,
      { emailId: email._id, tone: 'concise' },
      {
        openaiClient: mockOpenAI('Hello, Sure, I will share the progress report by tomorrow. Thank you.'),
      }
    );

    assert.equal(draft.tone, 'concise');
    assert.equal(draft.status, 'generated');
    assert.equal(draft.gmailDraftId, null);

    let capturedDraftArgs = null;
    const saved = await saveReplyAsGmailDraft(
      user._id,
      {
        emailId: email._id,
        draftId: draft._id,
        replyText: 'Hello, I will share the latest project progress report by tomorrow morning.',
      },
      {
        createGmailDraft: async (_uid, args) => {
          capturedDraftArgs = args;
          return { gmailDraftId: 'gmail-draft-999' };
        },
      }
    );

    assert.equal(saved.status, 'saved_to_gmail');
    assert.equal(saved.gmailDraftId, 'gmail-draft-999');
    assert.equal(capturedDraftArgs.to, 'manager@acme.com');
    assert.equal(capturedDraftArgs.subject, 'Re: Project Progress Update');
    assert.equal(capturedDraftArgs.threadId, 'thr-reply-1');
  });

  it('supports human review queue actions, dashboard stats, settings, and user isolation', async () => {
    const userA = await request(app).post('/api/auth/register').send({
      name: 'User A',
      email: 'usera@example.com',
      password: 'Password123!',
    });
    const userB = await request(app).post('/api/auth/register').send({
      name: 'User B',
      email: 'userb@example.com',
      password: 'Password123!',
    });

    const reviewEmail = await Email.create({
      userId: userA.body.user.id,
      gmailMessageId: 'msg-rev-1',
      sender: 'Legal <legal@partner.com>',
      senderEmail: 'legal@partner.com',
      subject: 'Contract Amendment Notice',
      body: 'Please review the updated terms.',
      category: 'Work',
      urgency: 'Critical',
      requiresHuman: true,
      reviewReason: 'Legal notice detected',
      suggestedAction: 'Review with legal counsel',
      reviewStatus: 'pending',
      processed: true,
    });

    await Draft.create({
      userId: userA.body.user.id,
      emailId: reviewEmail._id,
      generatedReply: 'Draft reply text',
      status: 'saved_to_gmail',
      gmailDraftId: 'g-1',
    });

    // User A sees review item
    const revListA = await request(app)
      .get('/api/review?status=pending')
      .set('Authorization', `Bearer ${userA.body.token}`);
    assert.equal(revListA.status, 200);
    assert.equal(revListA.body.emails.length, 1);

    // User B cannot access User A's review item
    const revPatchB = await request(app)
      .patch(`/api/review/${reviewEmail._id}`)
      .set('Authorization', `Bearer ${userB.body.token}`)
      .send({ action: 'reviewed' });
    assert.equal(revPatchB.status, 404);

    // User A marks as reviewed
    const revPatchA = await request(app)
      .patch(`/api/review/${reviewEmail._id}`)
      .set('Authorization', `Bearer ${userA.body.token}`)
      .send({ action: 'reviewed' });
    assert.equal(revPatchA.status, 200);
    assert.equal(revPatchA.body.email.reviewStatus, 'reviewed');
    assert.equal(revPatchA.body.email.requiresHuman, false);

    // Dashboard stats reflect processed, critical, and draft counts
    const statsRes = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${userA.body.token}`);
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.stats.totalEmails, 1);
    assert.equal(statsRes.body.stats.urgentEmails, 1);
    assert.equal(statsRes.body.stats.aiDraftsCount, 1);
    assert.equal(statsRes.charts?.byCategory?.Work ?? statsRes.body.charts.byCategory.Work, 1);

    // Settings update
    const settingsRes = await request(app)
      .patch('/api/auth/settings')
      .set('Authorization', `Bearer ${userA.body.token}`)
      .send({
        digestTime: '21:30',
        timezone: 'Asia/Kolkata',
        aiProcessingEnabled: false,
      });
    assert.equal(settingsRes.status, 200);
    assert.equal(settingsRes.body.user.digestTime, '21:30');
    assert.equal(settingsRes.body.user.timezone, 'Asia/Kolkata');
    assert.equal(settingsRes.body.user.aiProcessingEnabled, false);
  });

  it('generates daily digest, prevents duplicates, and runs scheduled cron check', async () => {
    const user = await User.create({
      name: 'Digest User',
      email: 'digest@example.com',
      password: 'Password123!',
      digestTime: '20:00',
      timezone: 'UTC',
    });

    const now = new Date('2026-11-27T20:00:00Z');
    await Email.create([
      {
        userId: user._id,
        gmailMessageId: 'd-1',
        sender: 'Boss <boss@co.com>',
        subject: 'Urgent Q4 deck',
        category: 'Work',
        urgency: 'High',
        requiresAction: true,
        processed: true,
        receivedAt: new Date('2026-11-27T14:00:00Z'),
      },
      {
        userId: user._id,
        gmailMessageId: 'd-2',
        sender: 'Promo <news@shop.com>',
        subject: 'Weekend Sale',
        category: 'Promotions',
        urgency: 'Low',
        processed: true,
        receivedAt: new Date('2026-11-27T16:00:00Z'),
      },
    ]);

    const first = await generateDailyDigestForUser(
      user._id,
      { date: now },
      {
        openaiClient: mockOpenAI(
          JSON.stringify({
            summary: 'One urgent work email and one promotional email arrived today.',
            highlights: ['Review Urgent Q4 deck from Boss'],
          })
        ),
      }
    );

    assert.equal(first.alreadyExists, false);
    assert.equal(first.digest.totalEmails, 2);
    assert.equal(first.digest.urgentEmails, 1);
    assert.equal(first.digest.routineEmails, 1);

    // Duplicate digest prevention
    const second = await generateDailyDigestForUser(user._id, { date: now });
    assert.equal(second.alreadyExists, true);
    assert.equal(await Digest.countDocuments({ userId: user._id }), 1);

    // Scheduler triggers for matching HH:MM and skips when digest already exists
    const triggered = await runDueDigests(now);
    assert.equal(triggered.length, 0);
  });

  it('auto-detects Gemini API keys via GEMINI_API_KEY or AIza prefix', () => {
    const prevEnv = {
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      OPENAI_BASE_URL: process.env.OPENAI_BASE_URL,
      OPENAI_MODEL: process.env.OPENAI_MODEL,
    };

    try {
      delete process.env.OPENAI_BASE_URL;
      delete process.env.OPENAI_MODEL;
      process.env.GEMINI_API_KEY = 'AIzaSyExampleGeminiKey123';
      process.env.OPENAI_API_KEY = 'sk-old-openai-key';

      const geminiCfg = resolveAIConfig();
      assert.equal(geminiCfg.isGemini, true);
      assert.equal(geminiCfg.baseURL, GEMINI_OPENAI_BASE_URL);
      assert.equal(geminiCfg.model, DEFAULT_GEMINI_MODEL);

      delete process.env.GEMINI_API_KEY;
      process.env.OPENAI_API_KEY = 'AIzaSyPastedIntoOpenAiVar';
      const autoGeminiCfg = resolveAIConfig();
      assert.equal(autoGeminiCfg.isGemini, true);
      assert.equal(autoGeminiCfg.baseURL, GEMINI_OPENAI_BASE_URL);

      process.env.OPENAI_API_KEY = 'sk-proj-standard-openai';
      const openaiCfg = resolveAIConfig();
      assert.equal(openaiCfg.isGemini, false);
      assert.equal(openaiCfg.baseURL, undefined);
      assert.equal(openaiCfg.model, DEFAULT_OPENAI_MODEL);
    } finally {
      Object.entries(prevEnv).forEach(([k, v]) => {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      });
    }
  });
});
