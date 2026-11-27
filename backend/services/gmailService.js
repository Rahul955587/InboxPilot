const { google } = require('googleapis');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { GMAIL_SCOPES, createOAuth2Client } = require('../config/google');
const { encryptToken, decryptToken } = require('../utils/tokenEncryption');

const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

/**
 * Create a signed OAuth state token bound to the InboxPilot user.
 */
function signOAuthState(userId) {
  return jwt.sign(
    { userId: String(userId), purpose: 'gmail_oauth' },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );
}

/**
 * Verify and decode the OAuth state token returned by Google.
 */
function verifyOAuthState(state) {
  if (!state) {
    const err = new Error('Missing OAuth state parameter.');
    err.statusCode = 400;
    throw err;
  }

  try {
    const decoded = jwt.verify(state, process.env.JWT_SECRET);
    if (decoded?.purpose !== 'gmail_oauth' || !decoded?.userId) {
      const err = new Error('Invalid OAuth state parameter.');
      err.statusCode = 400;
      throw err;
    }
    return decoded.userId;
  } catch (err) {
    if (err.statusCode) throw err;
    const wrapped = new Error('Expired or invalid OAuth state parameter.');
    wrapped.statusCode = 400;
    throw wrapped;
  }
}

/**
 * Generate the Google OAuth 2.0 consent URL for connecting Gmail.
 */
function generateGmailAuthUrl(userId) {
  const oauth2Client = createOAuth2Client();
  const state = signOAuthState(userId);

  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: GMAIL_SCOPES,
    state,
    include_granted_scopes: true,
  });
}

/**
 * Exchange OAuth authorization code for tokens and Google account metadata.
 */
async function exchangeCodeForTokens(code) {
  const oauth2Client = createOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  let googleId = null;
  let gmailEmail = null;

  try {
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data } = await oauth2.userinfo.get();
    googleId = data.id || null;
    gmailEmail = data.email || null;
  } catch {
    // Fallback to Gmail profile if userinfo is unavailable
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    const { data } = await gmail.users.getProfile({ userId: 'me' });
    gmailEmail = data.emailAddress || null;
  }

  return { tokens, googleId, gmailEmail };
}

/**
 * Persist updated OAuth tokens encrypted at rest for a user.
 */
async function persistUserTokens(userId, tokens) {
  const update = {};
  if (tokens.access_token) {
    update.encryptedAccessToken = encryptToken(tokens.access_token);
  }
  if (tokens.refresh_token) {
    update.encryptedRefreshToken = encryptToken(tokens.refresh_token);
  }
  if (tokens.expiry_date) {
    update.tokenExpiryDate = new Date(tokens.expiry_date);
  }
  if (Object.keys(update).length > 0) {
    await User.findByIdAndUpdate(userId, update);
  }
}

/**
 * Build an authorized Gmail API client for a user, handling token refresh automatically.
 */
async function getAuthorizedGmailClient(userId) {
  const user = await User.findById(userId).select(
    '+encryptedAccessToken +encryptedRefreshToken'
  );

  if (!user || !user.gmailConnected) {
    const err = new Error('Gmail account is not connected.');
    err.statusCode = 400;
    throw err;
  }

  const accessToken = decryptToken(user.encryptedAccessToken);
  const refreshToken = decryptToken(user.encryptedRefreshToken);

  if (!accessToken && !refreshToken) {
    const err = new Error('Gmail credentials are missing. Please reconnect Gmail.');
    err.statusCode = 401;
    throw err;
  }

  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials({
    access_token: accessToken || undefined,
    refresh_token: refreshToken || undefined,
    expiry_date: user.tokenExpiryDate ? user.tokenExpiryDate.getTime() : undefined,
  });

  oauth2Client.on('tokens', (newTokens) => {
    persistUserTokens(user._id, newTokens).catch(() => {
      // Avoid throwing inside event emitter or logging sensitive token payloads
    });
  });

  const isExpired =
    !user.tokenExpiryDate || user.tokenExpiryDate.getTime() <= Date.now() + 60_000;

  if (isExpired && refreshToken) {
    try {
      const { credentials } = await oauth2Client.refreshAccessToken();
      await persistUserTokens(user._id, credentials);
    } catch {
      const err = new Error('Gmail authorization expired. Please reconnect your Gmail account.');
      err.statusCode = 401;
      throw err;
    }
  }

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
  return { gmail, user, oauth2Client };
}

/**
 * Retry transient Gmail API calls (e.g. 429 rate limits or 5xx errors).
 */
async function withGmailRetry(fn, maxRetries = 2) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const status = err?.code || err?.response?.status;
      if (attempt >= maxRetries || !RETRYABLE_STATUS_CODES.has(Number(status))) {
        if (Number(status) === 401) {
          const authErr = new Error(
            'Gmail authorization expired or revoked. Please reconnect Gmail.'
          );
          authErr.statusCode = 401;
          throw authErr;
        }
        if (Number(status) === 429) {
          const rateErr = new Error('Gmail API rate limit exceeded. Please try again shortly.');
          rateErr.statusCode = 429;
          throw rateErr;
        }
        throw err;
      }
      const delayMs = 300 * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
    }
  }
}

/**
 * List message IDs from the user's Gmail inbox.
 */
async function listInboxMessages(gmail, { maxResults = 25, q = '' } = {}) {
  const response = await withGmailRetry(() =>
    gmail.users.messages.list({
      userId: 'me',
      labelIds: ['INBOX'],
      maxResults,
      ...(q ? { q } : {}),
    })
  );

  return response.data?.messages || [];
}

/**
 * Fetch a full Gmail message by ID.
 */
async function fetchGmailMessageDetail(gmail, messageId) {
  const response = await withGmailRetry(() =>
    gmail.users.messages.get({
      userId: 'me',
      id: messageId,
      format: 'full',
    })
  );

  return response.data;
}

/**
 * Encode an email header value safely using UTF-8 base64 MIME word encoding if non-ASCII.
 */
function encodeMimeHeader(value = '') {
  const clean = String(value).replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

/**
 * Build a base64url-encoded RFC 2822 raw message for Gmail drafts or sending.
 */
function buildRawMimeMessage({ to, subject, body }) {
  const cleanTo = String(to || '').replace(/[\r\n]+/g, ' ').trim();
  const cleanSubject = encodeMimeHeader(subject || '(No Subject)');
  const lines = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    String(body || ''),
  ];

  return Buffer.from(lines.join('\r\n'), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Save a reply as a draft in the user's Gmail account (never sends).
 */
async function createGmailDraft(userId, { to, subject, body, threadId }) {
  const { gmail } = await getAuthorizedGmailClient(userId);
  const raw = buildRawMimeMessage({ to, subject, body });

  const response = await withGmailRetry(() =>
    gmail.users.drafts.create({
      userId: 'me',
      requestBody: {
        message: {
          raw,
          ...(threadId ? { threadId } : {}),
        },
      },
    })
  );

  return {
    gmailDraftId: response.data?.id || null,
    gmailMessageId: response.data?.message?.id || null,
  };
}

/**
 * Send a consolidated digest email to the user's own connected Gmail address.
 */
async function sendGmailMessage(userId, { to, subject, body }) {
  const { gmail } = await getAuthorizedGmailClient(userId);
  const raw = buildRawMimeMessage({ to, subject, body });

  const response = await withGmailRetry(() =>
    gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw },
    })
  );

  return {
    gmailMessageId: response.data?.id || null,
  };
}

module.exports = {
  signOAuthState,
  verifyOAuthState,
  generateGmailAuthUrl,
  exchangeCodeForTokens,
  persistUserTokens,
  getAuthorizedGmailClient,
  listInboxMessages,
  fetchGmailMessageDetail,
  createGmailDraft,
  sendGmailMessage,
};
