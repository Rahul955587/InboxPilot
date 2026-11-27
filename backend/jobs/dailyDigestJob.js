const cron = require('node-cron');
const User = require('../models/User');
const {
  getCurrentHHMMInTimezone,
  generateDailyDigestForUser,
} = require('../services/digestService');

/**
 * Check every minute whether any user's configured digestTime matches the current
 * HH:MM in their timezone, generating their consolidated daily digest once per day.
 */
async function runDueDigests(now = new Date(), deps = {}) {
  const generateFn = deps.generateDailyDigestForUser || generateDailyDigestForUser;
  const users = await User.find({}).select('_id digestTime timezone').lean();

  const triggered = [];
  for (const user of users) {
    const targetHHMM = user.digestTime || '20:00';
    const currentHHMM = getCurrentHHMMInTimezone(now, user.timezone || 'UTC');

    if (currentHHMM === targetHHMM) {
      try {
        const res = await generateFn(user._id, { date: now, regenerate: false });
        if (!res.alreadyExists) {
          triggered.push(String(user._id));
        }
      } catch {
        // Isolate per-user digest failures
      }
    }
  }

  return triggered;
}

function startDailyDigestJob() {
  const task = cron.schedule('* * * * *', async () => {
    try {
      await runDueDigests(new Date());
    } catch {
      // Avoid crashing cron scheduler
    }
  });

  return task;
}

module.exports = {
  runDueDigests,
  startDailyDigestJob,
};
