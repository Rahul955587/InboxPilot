const cron = require('node-cron');
const User = require('../models/User');
const { syncUserInbox } = require('../services/emailSyncService');

/**
 * Periodically synchronize connected Gmail accounts every 15 minutes.
 */
function startEmailSyncJob() {
  const task = cron.schedule('*/15 * * * *', async () => {
    try {
      const users = await User.find({ gmailConnected: true }).select('_id').lean();
      for (const user of users) {
        try {
          await syncUserInbox(user._id, { maxResults: 15 });
        } catch {
          // Isolate per-user sync failures
        }
      }
    } catch {
      // Avoid crashing cron scheduler
    }
  });

  return task;
}

module.exports = { startEmailSyncJob };
