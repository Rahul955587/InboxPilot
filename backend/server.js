require('dotenv').config();
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { startEmailSyncJob } = require('./jobs/emailSyncJob');
const { startDailyDigestJob } = require('./jobs/dailyDigestJob');

const PORT = Number(process.env.PORT || 3001);

async function startServer() {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required in .env');
  }
  if (!process.env.TOKEN_ENCRYPTION_KEY) {
    throw new Error('TOKEN_ENCRYPTION_KEY is required in .env');
  }

  await connectDB();
  console.log('Connected to MongoDB');

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`InboxPilot backend listening on http://localhost:${PORT}`);
  });

  if (process.env.NODE_ENV !== 'test') {
    startEmailSyncJob();
    startDailyDigestJob();
    console.log('Background schedulers started (email sync & daily digest)');
  }
}

startServer().catch((err) => {
  console.error('Failed to start InboxPilot server:', err.message);
  process.exit(1);
});
