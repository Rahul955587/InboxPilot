import { useState } from 'react';
import { Link2, Unlink, Trash2, Save, Sun, Moon } from 'lucide-react';
import { api } from '../api/client';
import { useTheme } from '../context/ThemeContext';

const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
];

export default function SettingsSection({
  user,
  setUser,
  onConnectGmail,
  onDisconnectGmail,
  onDeleteStoredEmails,
  onNotify,
}) {
  const { theme, setTheme } = useTheme();
  const [digestTime, setDigestTime] = useState(user.digestTime || '20:00');
  const [timezone, setTimezone] = useState(user.timezone || 'UTC');
  const [aiProcessingEnabled, setAiProcessingEnabled] = useState(
    user.aiProcessingEnabled !== false
  );
  const [digestEmailEnabled, setDigestEmailEnabled] = useState(
    Boolean(user.digestEmailEnabled)
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    user.notificationsEnabled !== false
  );
  const [saving, setSaving] = useState(false);

  async function handleSavePreferences(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateSettings({
        digestTime,
        timezone,
        aiProcessingEnabled,
        digestEmailEnabled,
        notificationsEnabled,
      });
      setUser(res.user);
      onNotify?.({ type: 'success', message: 'Preferences saved.' });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-4 shadow-xs">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Appearance</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Switch between Light Mode and Dark Mode across InboxPilot.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition cursor-pointer ${
              theme === 'light'
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-600/20 dark:text-indigo-200'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Sun className="h-4 w-4 text-amber-500" />
            Light Mode
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition cursor-pointer ${
              theme === 'dark'
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-600/20 dark:text-indigo-200'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Moon className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            Dark Mode
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-4 shadow-xs">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Gmail Integration
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          InboxPilot requests minimum OAuth scopes (
          <code className="text-slate-800 dark:text-slate-200">gmail.readonly</code> and{' '}
          <code className="text-slate-800 dark:text-slate-200">gmail.compose</code>) and encrypts
          tokens at rest.
        </p>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              {user.gmailConnected ? 'Gmail Connected' : 'Not Connected'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {user.gmailEmail || 'No Gmail account linked yet'}
            </div>
          </div>
          {user.gmailConnected ? (
            <button
              type="button"
              onClick={onDisconnectGmail}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 px-3.5 py-2 text-xs font-semibold dark:text-rose-300 cursor-pointer"
            >
              <Unlink className="h-3.5 w-3.5" />
              Disconnect Gmail
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectGmail}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5" />
              Connect Gmail
            </button>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSavePreferences}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-4 shadow-xs"
      >
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          AI &amp; Digest Preferences
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Daily Digest Time
            </label>
            <input
              type="time"
              value={digestTime}
              onChange={(e) => setDigestTime(e.target.value)}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Timezone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <label className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-4 py-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Enable AI Processing
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Automatically classify newly synced emails with AI
              </div>
            </div>
            <input
              type="checkbox"
              checked={aiProcessingEnabled}
              onChange={(e) => setAiProcessingEnabled(e.target.checked)}
              className="h-4 w-4 accent-indigo-500"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-4 py-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Email Daily Digest to Gmail
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Send a consolidated summary to your connected Gmail inbox
              </div>
            </div>
            <input
              type="checkbox"
              checked={digestEmailEnabled}
              onChange={(e) => setDigestEmailEnabled(e.target.checked)}
              className="h-4 w-4 accent-indigo-500"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-4 py-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Dashboard Review Alerts
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Highlight urgent and human-review items in the dashboard
              </div>
            </div>
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
              className="h-4 w-4 accent-indigo-500"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-4 shadow-xs">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">Data Management</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Remove all synced email copies, AI drafts, and digests stored in InboxPilot&apos;s
          MongoDB database. Your Gmail inbox is never deleted.
        </p>
        <button
          type="button"
          onClick={onDeleteStoredEmails}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 px-4 py-2 text-sm font-medium dark:text-rose-300 cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
          Delete Stored Email Data
        </button>
      </div>
    </div>
  );
}
