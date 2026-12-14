import React, { useState, useRef, useEffect } from 'react';
import { Search, Bell, X, CheckCheck } from 'lucide-react';
import { UserProfile, NotificationItem } from '../types';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onSearchSubmit?: (q: string) => void;
  onOpenSearch: () => void;
  onOpenSubscribe?: () => void;
  onOpenSettings?: () => void;
  onOpenDeveloper?: () => void;
  onOpenRequestModal?: () => void;
  onReplayIntro?: () => void;
  user: UserProfile;
  watchlistCount?: number;
  notifications?: NotificationItem[];
}

function getInitials(name?: string): string {
  if (!name || !name.trim()) return 'AM';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  searchQuery = '',
  onSearchChange,
  onSearchSubmit,
  onOpenSettings,
  user,
  notifications = [],
}) => {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const notifRef = useRef<HTMLDivElement | null>(null);

  const initials = getInitials(user.name);
  const unreadCount = notifications.filter((n) => !n.isRead && !readIds.has(n.id)).length;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    if (isNotifOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isNotifOpen]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit(searchQuery);
    }
  };

  const markAllRead = () => {
    setReadIds(new Set(notifications.map((n) => n.id)));
  };

  return (
    <header className="sticky top-0 z-40 w-full pl-0 md:pl-[72px] bg-[#090d18]/85 backdrop-blur-xl border-b border-white/[0.05] select-none">
      <div className="max-w-[1440px] mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        {/* Left spacer on desktop so search bar sits cleanly centered */}
        <div className="hidden lg:flex items-center w-24 shrink-0">
          <button
            onClick={() => setActiveTab('home')}
            className="text-xs font-semibold tracking-wider text-slate-400 hover:text-white transition-colors cursor-pointer uppercase"
          >
            {activeTab === 'home' ? '' : '← Home'}
          </button>
        </div>

        {/* Centered Dark-Glass Search Input */}
        <form onSubmit={handleFormSubmit} className="flex-1 max-w-xl mx-auto">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Search movies, live matches, TVs..."
              aria-label="Search movies, live matches, TVs"
              className="w-full h-10 pl-10 pr-9 rounded-xl bg-[#141a2b]/90 border border-white/10 focus:border-[#7c94ff]/60 focus:ring-2 focus:ring-[#7c94ff]/20 text-sm text-slate-100 placeholder-slate-400 outline-none transition-all shadow-inner"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange?.('')}
                className="absolute right-2.5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </form>

        {/* Right Actions: Circular Initials Avatar + Notification Bell */}
        <div className="flex items-center justify-end gap-3 sm:gap-3.5 shrink-0 lg:w-24">
          <button
            onClick={() => (onOpenSettings ? onOpenSettings() : setActiveTab('account'))}
            className="relative w-9 h-9 rounded-full bg-[#1a2238] hover:bg-[#232d48] border border-white/15 flex items-center justify-center text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
            title={user.name || 'Account & Settings'}
            aria-label="Account & Settings"
          >
            <span>{initials}</span>
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#60a5fa] border-2 border-[#090d18]" />
          </button>

          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setIsNotifOpen((prev) => !prev)}
              className="relative w-9 h-9 rounded-full hover:bg-white/5 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell className="w-[19px] h-[19px]" strokeWidth={1.8} />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#090d18]" />
              )}
            </button>

            {isNotifOpen && (
              <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-[#121728] border border-white/10 shadow-2xl p-3 z-50 space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="text-xs font-semibold text-white">Notifications</span>
                  {notifications.length > 0 && (
                    <button
                      onClick={markAllRead}
                      className="text-[11px] text-[#7c94ff] hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark read
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No notifications right now.</p>
                ) : (
                  <div className="max-h-64 overflow-y-auto space-y-2">
                    {notifications.slice(0, 6).map((n) => {
                      const isUnread = !n.isRead && !readIds.has(n.id);
                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            setReadIds((prev) => new Set(prev).add(n.id));
                            setIsNotifOpen(false);
                          }}
                          className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                            isUnread
                              ? 'bg-[#1a2238] border-[#7c94ff]/30'
                              : 'bg-[#0e1322] border-white/5 hover:border-white/15'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-100 truncate">{n.title}</span>
                            {isUnread && <span className="w-1.5 h-1.5 rounded-full bg-[#7c94ff] shrink-0" />}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
