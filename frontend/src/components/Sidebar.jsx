import {
  LayoutDashboard,
  Inbox,
  AlertTriangle,
  ShieldAlert,
  FileEdit,
  Tags,
  Newspaper,
  Settings,
  MailCheck,
  LogOut,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'emails', label: 'All Emails', icon: Inbox },
  { id: 'important', label: 'Important', icon: AlertTriangle },
  { id: 'review', label: 'Needs Review', icon: ShieldAlert },
  { id: 'drafts', label: 'AI Drafts', icon: FileEdit },
  { id: 'categories', label: 'Categories', icon: Tags },
  { id: 'digest', label: 'Digest', icon: Newspaper },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({
  activeSection,
  onSelectSection,
  user,
  onLogout,
  needsReviewCount = 0,
}) {
  return (
    <aside className="w-64 shrink-0 bg-white dark:bg-slate-900/70 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between min-h-screen transition-colors">
      <div>
        <div className="px-5 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-indigo-500/15 dark:bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <MailCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="font-bold text-slate-900 dark:text-white leading-tight">InboxPilot</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">AI Email Triage SaaS</div>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isSelected = activeSection === item.id;
            const showReviewBadge = item.id === 'review' && needsReviewCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-600/20 dark:text-indigo-300 dark:border-indigo-500/30'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {showReviewBadge && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30 font-semibold">
                    {needsReviewCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800">
        <div className="mb-3 px-1">
          <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
            {user?.name}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.email}</div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-slate-300 py-2 text-xs font-medium transition cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </aside>
  );
}
