const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../app');
const User = require('../models/User');
const Email = require('../models/Email');
const { encryptToken } = require('../utils/tokenEncryption');
const { verifyOAuthState } = require('../services/gmailService');
const { syncUserInbox } = require('../services/emailSyncService');

function encodeBase64Url(str) {
  return Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

describe('Auth, OAuth, and Email API integration', () => {
  let mongoServer;
  let app;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test_jwt_secret_for_inboxpilot';
    process.env.TOKEN_ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
    process.env.GOOGLE_CALLBACK_URL = 'http://localhost:3001/auth/google/callback';
    process.env.FRONTEND_URL = 'http://localhost:5173';

    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    app = createApp();
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await Email.deleteMany({});
  });

  it('registers, hashes password, logs in, and returns public profile', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Rahul Sharma',
      email: 'rahul@example.com',
      password: 'Password123!',
    });

    assert.equal(regRes.status, 201);
    assert.ok(regRes.body.token);
    assert.equal(regRes.body.user.email, 'rahul@example.com');
    assert.equal(regRes.body.user.gmailConnected, false);
    assert.equal(regRes.body.user.password, undefined);

    const dbUser = await User.findOne({ email: 'rahul@example.com' }).select('+password');
    assert.notEqual(dbUser.password, 'Password123!');

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Rahul Duplicate',
      email: 'rahul@example.com',
      password: 'Password123!',
    });
    assert.equal(dupRes.status, 409);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'rahul@example.com',
      password: 'Password123!',
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.body.token);

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.token}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.email, 'rahul@example.com');
  });

  it('generates a Google OAuth URL with minimum scopes and signed state', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'OAuth User',
      email: 'oauth@example.com',
      password: 'Password123!',
    });

    const oauthRes = await request(app)
      .get('/auth/google?format=json')
      .set('Authorization', `Bearer ${regRes.body.token}`);

    assert.equal(oauthRes.status, 200);
    const parsedUrl = new URL(oauthRes.body.url);
    const scope = parsedUrl.searchParams.get('scope') || '';
    const state = parsedUrl.searchParams.get('state');

    assert.ok(scope.includes('gmail.readonly'));
    assert.ok(scope.includes('gmail.compose'));
    assert.equal(verifyOAuthState(state), regRes.body.user.id);
  });

  it('enforces strict user isolation on /api/emails and /api/emails/:id', async () => {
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

    const emailA = await Email.create({
      userId: userA.body.user.id,
      gmailMessageId: 'gmail-msg-a-1',
      sender: 'boss@company.com',
      subject: 'Confidential Report',
      body: 'Private content for User A',
    });

    const listB = await request(app)
      .get('/api/emails')
      .set('Authorization', `Bearer ${userB.body.token}`);
    assert.equal(listB.status, 200);
    assert.equal(listB.body.emails.length, 0);

    const detailB = await request(app)
      .get(`/api/emails/${emailA._id}`)
      .set('Authorization', `Bearer ${userB.body.token}`);
    assert.equal(detailB.status, 404);

    const detailA = await request(app)
      .get(`/api/emails/${emailA._id}`)
      .set('Authorization', `Bearer ${userA.body.token}`);
    assert.equal(detailA.status, 200);
    assert.equal(detailA.body.email.subject, 'Confidential Report');
  });

  it('syncs emails cleanly and deduplicates repeated syncs', async () => {
    const user = await User.create({
      name: 'Sync User',
      email: 'sync@example.com',
      password: 'Password123!',
      gmailConnected: true,
      gmailEmail: 'sync@gmail.com',
      encryptedAccessToken: encryptToken('fake-access-token'),
      encryptedRefreshToken: encryptToken('fake-refresh-token'),
    });

    const fakeMessages = {
      'm-1': {
        id: 'm-1',
        threadId: 't-1',
        snippet: 'Can you share progress?',
        payload: {
          mimeType: 'text/plain',
          headers: [
            { name: 'From', value: 'Lead <lead@example.com>' },
            { name: 'Subject', value: 'Project Progress' },
          ],
          body: { data: encodeBase64Url('Hi, can you share project progress?') },
        },
      },
      'm-2': {
        id: 'm-2',
        threadId: 't-2',
        snippet: 'HTML only notice',
        payload: {
          mimeType: 'text/html',
          headers: [
            { name: 'From', value: 'Bank <alerts@bank.com>' },
            { name: 'Subject', value: 'Monthly Statement' },
          ],
          body: { data: encodeBase64Url('<p>Your statement is ready.</p>') },
        },
      },
    };

    const deps = {
      getAuthorizedGmailClient: async () => ({ gmail: {} }),
      listInboxMessages: async () => [{ id: 'm-1' }, { id: 'm-2' }],
      fetchGmailMessageDetail: async (_gmail, id) => fakeMessages[id],
    };

    const firstSync = await syncUserInbox(user._id, {}, deps);
    assert.equal(firstSync.fetchedCount, 2);
    assert.equal(firstSync.insertedCount, 2);
    assert.equal(firstSync.skippedDuplicates, 0);

    const secondSync = await syncUserInbox(user._id, {}, deps);
    assert.equal(secondSync.fetchedCount, 2);
    assert.equal(secondSync.insertedCount, 0);
    assert.equal(secondSync.skippedDuplicates, 2);

    const total = await Email.countDocuments({ userId: user._id });
    assert.equal(total, 2);
  });

  it('disconnects Gmail and clears encrypted tokens', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Disconnect User',
      email: 'disconnect@example.com',
      password: 'Password123!',
    });

    await User.findByIdAndUpdate(regRes.body.user.id, {
      gmailConnected: true,
      gmailEmail: 'connected@gmail.com',
      encryptedAccessToken: encryptToken('access'),
      encryptedRefreshToken: encryptToken('refresh'),
    });

    const disconnectRes = await request(app)
      .post('/api/auth/disconnect-gmail')
      .set('Authorization', `Bearer ${regRes.body.token}`);

    assert.equal(disconnectRes.status, 200);
    assert.equal(disconnectRes.body.user.gmailConnected, false);
    assert.equal(disconnectRes.body.user.gmailEmail, null);

    const updated = await User.findById(regRes.body.user.id).select(
      '+encryptedAccessToken +encryptedRefreshToken'
    );
    assert.equal(updated.encryptedAccessToken, null);
    assert.equal(updated.encryptedRefreshToken, null);
  });
});
