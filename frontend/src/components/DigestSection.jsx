import { useCallback, useEffect, useState } from 'react';
import { Newspaper, RefreshCw, Sparkles, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client';

export default function DigestSection({ onNotify, onOpenEmail, gmailConnected }) {
  const [digests, setDigests] = useState([]);
  const [selected, setSelected] = useState(null);
  const [sendEmail, setSendEmail] = useState(false);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const loadDigests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getDigests();
      const list = res.digests || [];
      setDigests(list);
      setSelected((prev) => prev || list[0] || null);
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadDigests();
  }, [loadDigests]);

  async function handleGenerate(regenerate = false) {
    setGenerating(true);
    try {
      const res = await api.generateDigest({ regenerate, sendEmail });
      setSelected(res.digest);
      await loadDigests();
      onNotify?.({ type: 'success', message: res.message });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            End-of-Day Digest
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Consolidated daily report of routine activity, urgent items, AI drafts, and review
            highlights.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {gmailConnected && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 accent-indigo-500"
              />
              Email digest to Gmail
            </label>
          )}
          <button
            type="button"
            disabled={generating}
            onClick={() => handleGenerate(Boolean(selected))}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
            {generating
              ? 'Generating...'
              : selected
              ? "Regenerate Today's Digest"
              : "Generate Today's Digest"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading daily digests...
        </div>
      ) : !selected ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-12 text-center">
          <Newspaper className="h-9 w-9 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
          <div className="text-sm font-medium text-slate-800 dark:text-slate-300">
            No daily digest generated yet
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Click &quot;Generate Today&apos;s Digest&quot; above or wait for your scheduled digest
            time.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-indigo-600 dark:text-indigo-300 font-semibold uppercase tracking-wider">
                  InboxPilot Daily Digest
                </div>
                <h4 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {selected.dateKey}
                </h4>
              </div>
              {selected.emailedToGmail && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Emailed to Gmail
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: 'Total Emails', value: selected.totalEmails },
                { label: 'Routine', value: selected.routineEmails },
                { label: 'Urgent', value: selected.urgentEmails },
                { label: 'AI Drafts', value: selected.aiDraftsCount },
                { label: 'Needs Review', value: selected.needsReviewCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-center"
                >
                  <div className="text-lg font-bold text-slate-900 dark:text-white">
                    {stat.value}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{stat.label}</div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                AI Summary
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {selected.summary}
              </p>
            </div>

            {selected.highlights?.length > 0 && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Important Things to Remember
                </div>
                <ul className="space-y-1.5 text-sm text-slate-800 dark:text-slate-200 list-disc pl-5">
                  {selected.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            )}

            {selected.importantEmails?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Flagged &amp; Important
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden">
                  {selected.importantEmails.map((em) => (
                    <button
                      key={em._id}
                      type="button"
                      onClick={() => onOpenEmail(em._id)}
                      className="w-full text-left px-4 py-3 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {em.subject}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {em.senderName || em.sender} • {em.category}
                        </div>
                      </div>
                      <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 shrink-0">
                        {em.urgency}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-3 h-fit shadow-xs">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-wider">
              Digest History
            </div>
            <div className="space-y-2">
              {digests.map((d) => (
                <button
                  key={d._id}
                  type="button"
                  onClick={() => setSelected(d)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs transition cursor-pointer ${
                    selected?._id === d._id
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-800 dark:bg-indigo-600/20 dark:border-indigo-500/40 dark:text-indigo-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="font-semibold">{d.dateKey}</div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    {d.totalEmails} emails • {d.urgentEmails} urgent
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
