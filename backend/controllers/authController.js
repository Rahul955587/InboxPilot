const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Email = require('../models/Email');
const Draft = require('../models/Draft');
const Digest = require('../models/Digest');
const {
  generateGmailAuthUrl,
  verifyOAuthState,
  exchangeCodeForTokens,
} = require('../services/gmailService');
const { encryptToken } = require('../utils/tokenEncryption');
const { extractBearerToken } = require('../middleware/authMiddleware');

/**
 * Sign an InboxPilot session JWT for a user.
 */
function signSessionToken(userId) {
  return jwt.sign({ userId: String(userId) }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

/**
 * Register a new InboxPilot user.
 * POST /api/auth/register
 */
async function register(req, res, next) {
  try {
    const { name, email, password, timezone, digestTime } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      ...(timezone ? { timezone } : {}),
      ...(digestTime ? { digestTime } : {}),
    });

    const token = signSessionToken(user._id);
    return res.status(201).json({
      token,
      user: user.toPublicProfile(),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Authenticate an existing InboxPilot user.
 * POST /api/auth/login
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = signSessionToken(user._id);
    return res.json({
      token,
      user: user.toPublicProfile(),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Return the currently authenticated user profile.
 * GET /api/auth/me
 */
async function getMe(req, res) {
  return res.json({ user: req.user.toPublicProfile() });
}

/**
 * Initiate Google OAuth 2.0 consent flow for Gmail access.
 * GET /auth/google
 */
async function startGoogleOAuth(req, res, next) {
  try {
    const token = extractBearerToken(req) || req.query.token;
    if (!token) {
      return res.status(401).json({ message: 'Authentication required to connect Gmail.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(String(token), process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ message: 'Invalid or expired authentication token.' });
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({ message: 'User account not found.' });
    }

    const url = generateGmailAuthUrl(user._id);

    if (req.query.format === 'json' || req.headers.accept?.includes('application/json')) {
      return res.json({ url });
    }

    return res.redirect(url);
  } catch (err) {
    return next(err);
  }
}

/**
 * Handle Google OAuth 2.0 callback, encrypt and persist Gmail tokens.
 * GET /auth/google/callback
 */
async function googleOAuthCallback(req, res, next) {
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');

  try {
    const { code, state, error } = req.query;

    if (error) {
      return res.redirect(
        `${frontendUrl}/?gmail=error&reason=${encodeURIComponent(String(error))}`
      );
    }

    if (!code) {
      return res.redirect(`${frontendUrl}/?gmail=error&reason=missing_code`);
    }

    const userId = verifyOAuthState(String(state || ''));
    const user = await User.findById(userId).select('+encryptedRefreshToken');
    if (!user) {
      return res.redirect(`${frontendUrl}/?gmail=error&reason=user_not_found`);
    }

    const { tokens, googleId, gmailEmail } = await exchangeCodeForTokens(String(code));

    user.googleId = googleId || user.googleId;
    user.gmailEmail = gmailEmail || user.gmailEmail;
    user.gmailConnected = true;

    if (tokens.access_token) {
      user.encryptedAccessToken = encryptToken(tokens.access_token);
    }
    if (tokens.refresh_token) {
      user.encryptedRefreshToken = encryptToken(tokens.refresh_token);
    }
    if (tokens.expiry_date) {
      user.tokenExpiryDate = new Date(tokens.expiry_date);
    }

    await user.save();

    return res.redirect(`${frontendUrl}/?gmail=connected`);
  } catch (err) {
    if (err.statusCode === 400) {
      return res.redirect(
        `${frontendUrl}/?gmail=error&reason=${encodeURIComponent(err.message)}`
      );
    }
    return next(err);
  }
}

/**
 * Disconnect Gmail from the authenticated user's account.
 * POST /api/auth/disconnect-gmail
 */
async function disconnectGmail(req, res, next) {
  try {
    req.user.googleId = null;
    req.user.gmailEmail = null;
    req.user.gmailConnected = false;
    req.user.encryptedAccessToken = null;
    req.user.encryptedRefreshToken = null;
    req.user.tokenExpiryDate = null;
    await req.user.save();

    return res.json({
      message: 'Gmail account disconnected.',
      user: req.user.toPublicProfile(),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Update user preferences (digest time, timezone, AI processing, notifications).
 * PATCH /api/auth/settings
 */
async function updateSettings(req, res, next) {
  try {
    const allowedFields = [
      'digestTime',
      'timezone',
      'aiProcessingEnabled',
      'digestEmailEnabled',
      'notificationsEnabled',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        req.user[field] = req.body[field];
      }
    }

    await req.user.save();
    return res.json({
      message: 'Settings updated.',
      user: req.user.toPublicProfile(),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Delete stored emails, drafts, and digests for the authenticated user.
 * DELETE /api/auth/emails
 */
async function deleteStoredEmails(req, res, next) {
  try {
    const [emailResult] = await Promise.all([
      Email.deleteMany({ userId: req.user._id }),
      Draft.deleteMany({ userId: req.user._id }),
      Digest.deleteMany({ userId: req.user._id }),
    ]);

    return res.json({
      message: 'Stored email data deleted.',
      deletedCount: emailResult.deletedCount || 0,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  getMe,
  startGoogleOAuth,
  googleOAuthCallback,
  disconnectGmail,
  updateSettings,
  deleteStoredEmails,
};
