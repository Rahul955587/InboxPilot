import { useCallback, useEffect, useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Archive,
  Eye,
  Sparkles,
  Send,
  RotateCcw,
} from 'lucide-react';
import { api } from '../api/client';

export default function NeedsReviewSection({
  onOpenEmail,
  onNotify,
  onStatsChanged,
  gmailConnected,
}) {
  const [statusFilter, setStatusFilter] = useState('pending');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [replyTargetId, setReplyTargetId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [draftId, setDraftId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getReviewQueue(statusFilter);
      setItems(res.emails || []);
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, onNotify]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  async function handleAction(emailId, action) {
    setBusyId(emailId);
    try {
      const res = await api.patchReviewItem(emailId, action);
      onNotify?.({ type: 'success', message: res.message });
      await loadQueue();
      onStatsChanged?.();
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function handleGenerateInlineReply(emailId) {
    setBusyId(emailId);
    try {
      const res = await api.generateReply({ emailId, tone: 'professional' });
      setReplyTargetId(emailId);
      setReplyText(res.draft.generatedReply);
      setDraftId(res.draft._id);
      onNotify?.({ type: 'success', message: 'Suggested reply generated for review.' });
      onStatsChanged?.();
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveInlineDraft(emailId) {
    if (!replyText.trim()) return;
    setBusyId(emailId);
    try {
      await api.saveDraftToGmail({ emailId, draftId, replyText });
      onNotify?.({ type: 'success', message: 'Reply saved as Gmail draft.' });
      setReplyTargetId(null);
      setReplyText('');
      setDraftId(null);
      onStatsChanged?.();
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Needs Human Attention
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sensitive, high-stakes, or uncertain emails flagged for manual review before any reply.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {['pending', 'reviewed', 'archived'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                statusFilter === tab
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading human review queue...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-12 text-center">
          <ShieldAlert className="h-9 w-9 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
          <div className="text-sm font-medium text-slate-800 dark:text-slate-300">
            No {statusFilter} emails in Human Review
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Job interviews, payment disputes, legal notices, complaints, and uncertain messages
            appear here automatically after AI classification.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div
              key={item._id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.senderName || item.sender}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300">
                      {item.urgency} Urgency
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300">
                      {item.category}
                    </span>
                  </div>
                  <div className="text-base font-medium text-slate-800 dark:text-slate-100 mt-1">
                    {item.subject}
                  </div>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {new Date(item.receivedAt).toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-slate-500 dark:text-slate-400 font-medium mb-1">
                    Email Summary
                  </div>
                  <div className="text-slate-800 dark:text-slate-200">
                    {item.summary || item.snippet}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-500/5 dark:border-amber-500/20 p-3 space-y-1.5">
                  <div>
                    <span className="text-amber-800 dark:text-amber-300 font-medium">
                      Reason for Review:{' '}
                    </span>
                    <span className="text-slate-800 dark:text-slate-200">
                      {item.reviewReason || 'Flagged for human verification'}
                    </span>
                  </div>
                  {item.suggestedAction && (
                    <div>
                      <span className="text-indigo-700 dark:text-indigo-300 font-medium">
                        Suggested Action:{' '}
                      </span>
                      <span className="text-slate-800 dark:text-slate-200">
                        {item.suggestedAction}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {statusFilter === 'pending' ? (
                  <>
                    <button
                      type="button"
                      disabled={busyId === item._id}
                      onClick={() => handleAction(item._id, 'reviewed')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark as Reviewed
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item._id}
                      onClick={() => handleGenerateInlineReply(item._id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Generate Reply
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item._id}
                      onClick={() => handleAction(item._id, 'archive')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 px-3 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Archive from InboxPilot
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === item._id}
                    onClick={() => handleAction(item._id, 'reopen')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reopen for Review
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenEmail(item._id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800 dark:text-slate-300 px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View Original Email
                </button>
              </div>

              {replyTargetId === item._id && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <textarea
                    rows={4}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReplyTargetId(null)}
                      className="px-3 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item._id || !gmailConnected}
                      onClick={() => handleSaveInlineDraft(item._id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Save Draft
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
