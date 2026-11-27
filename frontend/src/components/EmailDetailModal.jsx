import { useEffect, useState } from 'react';
import {
  X,
  Paperclip,
  Clock,
  Mail,
  Sparkles,
  Send,
  ShieldAlert,
  CheckCircle2,
  BookmarkCheck,
} from 'lucide-react';
import { api } from '../api/client';

const URGENCY_COLORS = {
  Critical:
    'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/15 dark:border-rose-500/40 dark:text-rose-300',
  High: 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/40 dark:text-amber-300',
  Medium:
    'bg-sky-50 border-sky-200 text-sky-700 dark:bg-sky-500/15 dark:border-sky-500/40 dark:text-sky-300',
  Low: 'bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300',
};

export default function EmailDetailModal({
  email,
  onClose,
  onEmailUpdated,
  onNotify,
  gmailConnected,
}) {
  const [tone, setTone] = useState('professional');
  const [replyText, setReplyText] = useState('');
  const [draftId, setDraftId] = useState(null);
  const [savedToGmail, setSavedToGmail] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    setReplyText('');
    setDraftId(null);
    setSavedToGmail(false);
  }, [email?._id]);

  if (!email) return null;

  async function handleClassify() {
    setClassifying(true);
    try {
      const res = await api.classifyEmail(email._id);
      onEmailUpdated?.(res.email);
      onNotify?.({ type: 'success', message: 'Email classified with AI.' });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setClassifying(false);
    }
  }

  async function handleGenerateReply() {
    setGenerating(true);
    setSavedToGmail(false);
    try {
      const res = await api.generateReply({ emailId: email._id, tone });
      setReplyText(res.draft.generatedReply);
      setDraftId(res.draft._id);
      onEmailUpdated?.(email);
      onNotify?.({
        type: 'success',
        message: 'AI reply generated. Review or edit before saving to Gmail.',
      });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveDraft() {
    if (!replyText.trim()) return;
    setSavingDraft(true);
    try {
      const res = await api.saveDraftToGmail({
        emailId: email._id,
        draftId,
        replyText,
      });
      setDraftId(res.draft._id);
      setSavedToGmail(true);
      onEmailUpdated?.(email);
      onNotify?.({ type: 'success', message: 'Draft saved to your Gmail account.' });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleReviewAction(action) {
    setReviewing(true);
    try {
      const res = await api.patchReviewItem(email._id, action);
      onEmailUpdated?.(res.email);
      onNotify?.({ type: 'success', message: res.message });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setReviewing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 dark:bg-black/70 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white break-words">
              {email.subject}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 truncate">
              From: <span className="text-slate-800 dark:text-slate-200">{email.sender}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
              <Clock className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              {new Date(email.receivedAt).toLocaleString()}
            </span>
            {email.recipient && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
                <Mail className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                To: {email.recipient}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 dark:bg-indigo-500/15 dark:border-indigo-500/30 dark:text-indigo-300 font-medium">
              {email.category || 'Other'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg border font-medium ${
                URGENCY_COLORS[email.urgency] || URGENCY_COLORS.Low
              }`}
            >
              {email.urgency || 'Low'} Urgency
            </span>
            {email.processed && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300">
                {email.sentiment || 'Neutral'}
              </span>
            )}
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                AI Triage Analysis
              </div>
              <button
                type="button"
                onClick={handleClassify}
                disabled={classifying}
                className="text-xs px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 dark:bg-indigo-600/20 dark:hover:bg-indigo-600/30 dark:border-indigo-500/30 dark:text-indigo-300 font-medium disabled:opacity-50 cursor-pointer"
              >
                {classifying
                  ? 'Analyzing...'
                  : email.processed
                  ? 'Re-analyze with AI'
                  : 'Classify with AI'}
              </button>
            </div>

            {email.processed ? (
              <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Summary:</span>{' '}
                  {email.summary}
                </div>
                <div className="flex flex-wrap gap-4">
                  <span>
                    <span className="text-slate-500 dark:text-slate-400">Intent:</span>{' '}
                    {email.intent || 'N/A'}
                  </span>
                  <span>
                    <span className="text-slate-500 dark:text-slate-400">Action Required:</span>{' '}
                    {email.requiresAction ? 'Yes' : 'No'}
                  </span>
                </div>
                {email.requiresHuman && (
                  <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-200 p-3 space-y-2">
                    <div className="font-semibold flex items-center gap-1.5">
                      <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      Flagged for Human Review: {email.reviewReason}
                    </div>
                    {email.suggestedAction && (
                      <div className="text-amber-800 dark:text-amber-100/90">
                        Suggested action: {email.suggestedAction}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={reviewing}
                        onClick={() => handleReviewAction('reviewed')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark as Reviewed
                      </button>
                      <button
                        type="button"
                        disabled={reviewing}
                        onClick={() => handleReviewAction('archive')}
                        className="px-2.5 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 dark:bg-slate-800 dark:border-transparent dark:hover:bg-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Archive from InboxPilot
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Not yet analyzed. Click &quot;Classify with AI&quot; to detect category, urgency,
                intent, and human-review flags.
              </p>
            )}
          </div>

          {email.attachments?.length > 0 && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Attachments ({email.attachments.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {email.attachments.map((att, idx) => (
                  <span
                    key={`${att.filename}-${idx}`}
                    className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200"
                  >
                    {att.filename} ({Math.max(1, Math.round((att.size || 0) / 1024))} KB)
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5">
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800 dark:text-slate-200 break-words">
              {email.body || email.snippet || '(Empty email body)'}
            </pre>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                AI Reply Assistant (Draft Only — Never Auto-Sent)
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="professional">Professional</option>
                  <option value="friendly">Friendly</option>
                  <option value="concise">Short &amp; Concise</option>
                </select>
                <button
                  type="button"
                  onClick={handleGenerateReply}
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {generating ? 'Generating...' : 'Generate Reply'}
                </button>
              </div>
            </div>

            <textarea
              rows={5}
              value={replyText}
              onChange={(e) => {
                setReplyText(e.target.value);
                setSavedToGmail(false);
              }}
              placeholder="Generate an AI reply or write your own response here, review/edit it, then click Save Draft to Gmail..."
              className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />

            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {savedToGmail ? (
                  <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 font-medium">
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    Saved to Gmail Drafts
                  </span>
                ) : !gmailConnected ? (
                  'Connect Gmail to save drafts directly to your inbox.'
                ) : (
                  'Review and edit above before saving to Gmail.'
                )}
              </div>
              <button
                type="button"
                disabled={savingDraft || !replyText.trim() || !gmailConnected}
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {savingDraft ? 'Saving Draft...' : 'Save Draft to Gmail'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
