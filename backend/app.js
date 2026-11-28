const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { authRouter, googleOAuthRouter } = require('./routes/authRoutes');
const emailRoutes = require('./routes/emailRoutes');
const aiRoutes = require('./routes/aiRoutes');
const draftRoutes = require('./routes/draftRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const digestRoutes = require('./routes/digestRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

/**
 * Create and configure the Express application
 */
function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());

  const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.includes(normalized)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'inboxpilot-backend' });
  });

  app.use('/api/auth', authLimiter, authRouter);
  app.use('/auth', authLimiter, googleOAuthRouter);
  app.use('/api/emails', apiLimiter, emailRoutes);
  app.use('/api/ai', apiLimiter, aiRoutes);
  app.use('/api/drafts', apiLimiter, draftRoutes);
  app.use('/api/review', apiLimiter, reviewRoutes);
  app.use('/api/digest', apiLimiter, digestRoutes);
  app.use('/api/dashboard', apiLimiter, dashboardRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
