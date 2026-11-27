import { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw,
  Search,
  Paperclip,
  Link2,
  CheckCircle2,
  AlertCircle,
  Mail,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  BarChart3,
} from 'lucide-react';
import { api } from '../api/client';
import Sidebar from './Sidebar';
import ThemeToggle from './ThemeToggle';
import EmailDetailModal from './EmailDetailModal';
import NeedsReviewSection from './NeedsReviewSection';
import DraftsSection from './DraftsSection';
import DigestSection from './DigestSection';
import SettingsSection from './SettingsSection';

const ALL_CATEGORIES = [
  'Work',
  'Personal',
  'Education',
  'Finance',
  'Promotions',
  'Meetings',
  'Support',
  'Other',
];

const URGENCY_BADGE = {
  Critical:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  High: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  Medium:
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  Low: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export default function Dashboard({ user, setUser, onLogout }) {
  const [activeSection, setActiveSection] = useState('overview');
  const [emails, setEmails] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [urgencyFilter, setUrgencyFilter] = useState('All');
  const [loadingEmails, setLoadingEmails] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [classifyingBatch, setClassifyingBatch] = useState(false);
  const [connectingGmail, setConnectingGmail] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [banner, setBanner] = useState(null);
  const [dashboardStats, setDashboardStats] = useState({
    stats: {
      totalEmails: 0,
      processedEmails: 0,
      urgentEmails: 0,
      needsReviewEmails: 0,
      aiDraftsCount: 0,
      categorizedEmails: 0,
    },
    charts: { byCategory: {}, byUrgency: { Low: 0, Medium: 0, High: 0, Critical: 0 } },
  });

  const loadStats = useCallback(async () => {
    try {
      const data = await api.getDashboardStats();
      setDashboardStats(data);
    } catch {
      // ignore non-critical stats refresh error
    }
  }, []);

  const loadEmails = useCallback(
    async (page = 1, searchQuery = '') => {
      setLoadingEmails(true);
      try {
        const params = { page, limit: 15, search: searchQuery };
        if (activeSection === 'important') {
          params.importantOnly = 'true';
        } else if (activeSection === 'categories' && categoryFilter !== 'All') {
          params.category = categoryFilter;
        }
        if (urgencyFilter !== 'All') {
          params.urgency = urgencyFilter;
        }

        const data = await api.getEmails(params);
        setEmails(data.emails || []);
        setPagination(data.pagination || { page: 1, limit: 15, total: 0, totalPages: 1 });
      } catch (err) {
        setBanner({ type: 'error', message: err.message });
      } finally {
        setLoadingEmails(false);
      }
    },
    [activeSection, categoryFilter, urgencyFilter]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gmailStatus = params.get('gmail');
    const reason = params.get('reason');

    if (gmailStatus === 'connected') {
      setBanner({
        type: 'success',
        message: 'Gmail connected successfully! Click "Sync Inbox" to fetch your emails.',
      });
      api.getMe().then((res) => setUser(res.user)).catch(() => {});
      window.history.replaceState({}, '', window.location.pathname);
    } else if (gmailStatus === 'error') {
      setBanner({
        type: 'error',
        message: `Gmail connection failed${reason ? `: ${reason}` : '.'}`,
      });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [setUser]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    if (['overview', 'emails', 'important', 'categories'].includes(activeSection)) {
      loadEmails(1, search);
    }
  }, [activeSection, loadEmails, search]);

  async function handleConnectGmail() {
    setConnectingGmail(true);
    setBanner(null);
    try {
      const { url } = await api.getGoogleAuthUrl();
      window.location.assign(url);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
      setConnectingGmail(false);
    }
  }

  async function handleSyncInbox() {
    setSyncing(true);
    setBanner(null);
    try {
      const res = await api.syncEmails({ maxResults: 25 });
      const extra =
        res.classifiedCount > 0 ? `, classified ${res.classifiedCount} with AI` : '';
      setBanner({
        type: 'success',
        message: `${res.message} (${res.skippedDuplicates} already synced${extra})`,
      });
      const me = await api.getMe();
      setUser(me.user);
      await Promise.all([loadEmails(1, search), loadStats()]);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSyncing(false);
    }
  }

  async function handleClassifyUnprocessed() {
    setClassifyingBatch(true);
    setBanner(null);
    try {
      const res = await api.classifyBatch(10);
      setBanner({
        type: res.errorCount > 0 && res.classifiedCount === 0 ? 'error' : 'success',
        message: res.message,
      });
      await Promise.all([loadEmails(pagination.page, search), loadStats()]);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setClassifyingBatch(false);
    }
  }

  async function handleOpenEmail(emailId) {
    try {
      const res = await api.getEmailById(emailId);
      setSelectedEmail(res.email);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  }

  async function handleDisconnectGmail() {
    try {
      const res = await api.disconnectGmail();
      setUser(res.user);
      setBanner({ type: 'success', message: 'Gmail account disconnected.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  }

  async function handleDeleteStoredEmails() {
    try {
      const res = await api.deleteStoredEmails();
      setBanner({
        type: 'success',
        message: `Deleted ${res.deletedCount} stored email(s) from InboxPilot.`,
      });
      await Promise.all([loadEmails(1, ''), loadStats()]);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  }

  const { stats, charts } = dashboardStats;
  const maxCatCount = Math.max(1, ...Object.values(charts.byCategory || {}), 1);
  const maxUrgCount = Math.max(1, ...Object.values(charts.byUrgency || {}), 1);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex transition-colors">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        user={user}
        onLogout={onLogout}
        needsReviewCount={stats.needsReviewEmails}
      />

      <main className="flex-1 min-w-0 flex flex-col">
        <header className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/40 backdrop-blur-xs flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white capitalize">
              {activeSection === 'emails'
                ? 'All Synced Emails'
                : activeSection === 'review'
                ? 'Needs Human Attention'
                : activeSection === 'drafts'
                ? 'AI Drafts'
                : activeSection}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user.gmailConnected
                ? `Connected to ${user.gmailEmail || 'Gmail'}`
                : 'Connect your Gmail account to synchronize your inbox'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ThemeToggle />

            {stats.totalEmails > stats.processedEmails && (
              <button
                type="button"
                onClick={handleClassifyUnprocessed}
                disabled={classifyingBatch}
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-600/20 dark:hover:bg-indigo-600/30 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold dark:text-indigo-200 transition cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {classifyingBatch
                  ? 'Analyzing...'
                  : `Analyze Unprocessed (${stats.totalEmails - stats.processedEmails})`}
              </button>
            )}

            {!user.gmailConnected ? (
              <button
                type="button"
                onClick={handleConnectGmail}
                disabled={connectingGmail}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
              >
                <Link2 className="h-4 w-4" />
                {connectingGmail ? 'Redirecting...' : 'Connect Gmail'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSyncInbox}
                disabled={syncing}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync Inbox'}
              </button>
            )}
          </div>
        </header>

        <div className="p-6 space-y-6 flex-1">
          {banner && (
            <div
              className={`rounded-xl px-4 py-3 text-sm flex items-center justify-between border ${
                banner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300'
                  : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-300'
              }`}
            >
              <span className="flex items-center gap-2">
                {banner.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                {banner.message}
              </span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeSection === 'review' ? (
            <NeedsReviewSection
              onOpenEmail={handleOpenEmail}
              onNotify={setBanner}
              onStatsChanged={loadStats}
              gmailConnected={user.gmailConnected}
            />
          ) : activeSection === 'drafts' ? (
            <DraftsSection
              onNotify={setBanner}
              onStatsChanged={loadStats}
              gmailConnected={user.gmailConnected}
            />
          ) : activeSection === 'digest' ? (
            <DigestSection
              onNotify={setBanner}
              onOpenEmail={handleOpenEmail}
              gmailConnected={user.gmailConnected}
            />
          ) : activeSection === 'settings' ? (
            <SettingsSection
              user={user}
              setUser={setUser}
              onConnectGmail={handleConnectGmail}
              onDisconnectGmail={handleDisconnectGmail}
              onDeleteStoredEmails={handleDeleteStoredEmails}
              onNotify={setBanner}
            />
          ) : (
            <>
              {activeSection === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                    {[
                      { label: 'Total Received', value: stats.totalEmails },
                      { label: 'AI Processed', value: stats.processedEmails },
                      { label: 'Urgent Emails', value: stats.urgentEmails },
                      { label: 'Needs Review', value: stats.needsReviewEmails },
                      { label: 'AI Drafts', value: stats.aiDraftsCount },
                      { label: 'Categorized', value: stats.categorizedEmails },
                    ].map((card) => (
                      <div
                        key={card.label}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 shadow-xs"
                      >
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {card.label}
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                          {card.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-4 shadow-xs">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        Email Volume by Category
                      </div>
                      <div className="space-y-2.5">
                        {ALL_CATEGORIES.map((cat) => {
                          const count = charts.byCategory?.[cat] || 0;
                          const widthPct = Math.round((count / maxCatCount) * 100);
                          return (
                            <div key={cat} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="text-slate-700 dark:text-slate-300">{cat}</span>
                                <span className="text-slate-500 dark:text-slate-400">{count}</span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-950 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-indigo-500 transition-all"
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-4 shadow-xs">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <BarChart3 className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                        Email Volume by Urgency
                      </div>
                      <div className="space-y-3">
                        {[
                          { key: 'Critical', color: 'bg-rose-500' },
                          { key: 'High', color: 'bg-amber-500' },
                          { key: 'Medium', color: 'bg-sky-500' },
                          { key: 'Low', color: 'bg-slate-400 dark:bg-slate-500' },
                        ].map((u) => {
                          const count = charts.byUrgency?.[u.key] || 0;
                          const widthPct = Math.round((count / maxUrgCount) * 100);
                          return (
                            <div key={u.key} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="text-slate-700 dark:text-slate-300">{u.key}</span>
                                <span className="text-slate-500 dark:text-slate-400">{count}</span>
                              </div>
                              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-950 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${u.color} transition-all`}
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeSection === 'categories' && (
                <div className="flex flex-wrap gap-2">
                  {['All', ...ALL_CATEGORIES].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                        categoryFilter === cat
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {cat}
                      {cat !== 'All' && charts.byCategory?.[cat] ? ` (${charts.byCategory[cat]})` : ''}
                    </button>
                  ))}
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden shadow-xs">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                    <div className="relative w-full sm:w-72">
                      <Search className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-2.5" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search sender, subject, snippet..."
                        className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <select
                      value={urgencyFilter}
                      onChange={(e) => setUrgencyFilter(e.target.value)}
                      className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="All">All Urgencies</option>
                      <option value="Critical">Critical</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Showing {emails.length} of {pagination.total} email(s)
                  </div>
                </div>

                {loadingEmails ? (
                  <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    Loading emails...
                  </div>
                ) : emails.length === 0 ? (
                  <div className="p-12 text-center">
                    <Mail className="h-9 w-9 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-300">
                      No emails matched
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {user.gmailConnected
                        ? 'Try syncing your inbox or clearing your active filter.'
                        : 'Connect your Gmail account first to synchronize your inbox.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
                    {emails.map((item) => (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => handleOpenEmail(item._id)}
                        className="w-full text-left px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition flex items-start justify-between gap-4 cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {item.senderName || item.sender}
                            </span>
                            {item.hasAttachments && (
                              <Paperclip className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            )}
                            {item.processed && (
                              <>
                                <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 dark:bg-indigo-500/15 dark:border-indigo-500/30 dark:text-indigo-300">
                                  {item.category}
                                </span>
                                <span
                                  className={`text-[11px] px-2 py-0.5 rounded border ${
                                    URGENCY_BADGE[item.urgency] || URGENCY_BADGE.Low
                                  }`}
                                >
                                  {item.urgency}
                                </span>
                              </>
                            )}
                            {item.requiresHuman && (
                              <span className="text-[11px] px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300">
                                Needs Review
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-slate-800 dark:text-slate-200 truncate mt-0.5">
                            {item.subject}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-1">
                            {item.summary || item.snippet || item.body}
                          </div>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                          {new Date(item.receivedAt).toLocaleDateString()}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {pagination.totalPages > 1 && (
                  <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      Page {pagination.page} of {pagination.totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={pagination.page <= 1}
                        onClick={() => loadEmails(pagination.page - 1, search)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={pagination.page >= pagination.totalPages}
                        onClick={() => loadEmails(pagination.page + 1, search)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>

      <EmailDetailModal
        email={selectedEmail}
        onClose={() => setSelectedEmail(null)}
        gmailConnected={user.gmailConnected}
        onNotify={setBanner}
        onEmailUpdated={(updated) => {
          setSelectedEmail(updated);
          loadEmails(pagination.page, search);
          loadStats();
        }}
      />
    </div>
  );
}
