import { useCallback, useEffect, useState } from 'react';
import { FileEdit, Send, Trash2, BookmarkCheck, Save } from 'lucide-react';
import { api } from '../api/client';

export default function DraftsSection({ onNotify, onStatsChanged, gmailConnected }) {
  const [drafts, setDrafts] = useState([]);
  const [edits, setEdits] = useState({});
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadDrafts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getDrafts();
      const list = res.drafts || [];
      setDrafts(list);
      const map = {};
      list.forEach((d) => {
        map[d._id] = d.generatedReply;
      });
      setEdits(map);
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadDrafts();
  }, [loadDrafts]);

  async function handleSaveEdit(draft) {
    setBusyId(draft._id);
    try {
      await api.updateDraft(draft._id, edits[draft._id] || draft.generatedReply);
      onNotify?.({ type: 'success', message: 'Draft edits saved.' });
      await loadDrafts();
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveToGmail(draft) {
    if (!draft.emailId?._id) return;
    setBusyId(draft._id);
    try {
      await api.saveDraftToGmail({
        emailId: draft.emailId._id,
        draftId: draft._id,
        replyText: edits[draft._id] || draft.generatedReply,
      });
      onNotify?.({ type: 'success', message: 'Draft saved to Gmail.' });
      await loadDrafts();
      onStatsChanged?.();
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(draftId) {
    setBusyId(draftId);
    try {
      await api.deleteDraft(draftId);
      onNotify?.({ type: 'success', message: 'Draft deleted.' });
      await loadDrafts();
      onStatsChanged?.();
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
        Loading AI drafts...
      </div>
    );
  }

  if (drafts.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-12 text-center">
        <FileEdit className="h-9 w-9 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
        <div className="text-sm font-medium text-slate-800 dark:text-slate-300">
          No AI drafts generated yet
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Open any email and click &quot;Generate Reply&quot; to create a context-aware draft.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {drafts.map((draft) => (
        <div
          key={draft._id}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-3 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Re: {draft.emailId?.subject || '(Original Email)'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                To: {draft.emailId?.senderName || draft.emailId?.sender || 'Unknown'} • Tone:{' '}
                <span className="capitalize text-slate-700 dark:text-slate-300">{draft.tone}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {draft.status === 'saved_to_gmail' ? (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300 font-medium">
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  Saved in Gmail
                </span>
              ) : (
                <span className="text-xs px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 dark:bg-indigo-500/15 dark:border-indigo-500/30 dark:text-indigo-300 font-medium">
                  Pending Approval
                </span>
              )}
            </div>
          </div>

          <textarea
            rows={4}
            value={edits[draft._id] ?? draft.generatedReply}
            onChange={(e) => setEdits((prev) => ({ ...prev, [draft._id]: e.target.value }))}
            className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
          />

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={busyId === draft._id}
              onClick={() => handleDelete(draft._id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 dark:text-rose-300 px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <button
              type="button"
              disabled={busyId === draft._id}
              onClick={() => handleSaveEdit(draft)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              Save Edit
            </button>
            <button
              type="button"
              disabled={busyId === draft._id || !gmailConnected}
              onClick={() => handleSaveToGmail(draft)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {draft.status === 'saved_to_gmail' ? 'Save New Copy to Gmail' : 'Save Draft to Gmail'}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
