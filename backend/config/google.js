const { google } = require('googleapis');

// Minimum required Gmail API scopes for Phase 1-3 (read + compose drafts only)
const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

/**
 * Validate required Google OAuth environment variables.
 */
function ensureGoogleConfig() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_CALLBACK_URL) {
    const err = new Error(
      'Google OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_CALLBACK_URL in .env.'
    );
    err.statusCode = 500;
    throw err;
  }
  return {
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    redirectUri: GOOGLE_CALLBACK_URL,
  };
}

/**
 * Create a fresh Google OAuth2 client instance.
 */
function createOAuth2Client() {
  const { clientId, clientSecret, redirectUri } = ensureGoogleConfig();
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

module.exports = {
  GMAIL_SCOPES,
  ensureGoogleConfig,
  createOAuth2Client,
};
