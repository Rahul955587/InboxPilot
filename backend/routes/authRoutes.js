const express = require('express');
const { z } = require('zod');
const {
  register,
  login,
  getMe,
  startGoogleOAuth,
  googleOAuthCallback,
  disconnectGmail,
  updateSettings,
  deleteStoredEmails,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const authRouter = express.Router();
const googleOAuthRouter = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Valid email is required.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  timezone: z.string().trim().max(80).optional(),
  digestTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format.').optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required.'),
  password: z.string().min(1, 'Password is required.'),
});

const settingsSchema = z.object({
  digestTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format.').optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  aiProcessingEnabled: z.boolean().optional(),
  digestEmailEnabled: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
});

authRouter.post('/register', validate(registerSchema), register);
authRouter.post('/login', validate(loginSchema), login);
authRouter.get('/me', protect, getMe);
authRouter.patch('/settings', protect, validate(settingsSchema), updateSettings);
authRouter.post('/disconnect-gmail', protect, disconnectGmail);
authRouter.delete('/emails', protect, deleteStoredEmails);

googleOAuthRouter.get('/google', startGoogleOAuth);
googleOAuthRouter.get('/google/callback', googleOAuthCallback);

module.exports = {
  authRouter,
  googleOAuthRouter,
};
