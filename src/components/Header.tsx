import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Bell,
  X,
  CheckCheck,
  Home,
  Clapperboard,
  Layers,
  Tv,
  Radio,
  Newspaper,
  User as UserIcon,
  Menu,
  Bookmark,
  Settings,
  Crown,
  ChevronRight,
  Film,
} from 'lucide-react';
import { UserProfile, NotificationItem } from '../types';
import { useAuth } from '../context/AuthContext';
import { PlayBoxLogo } from './PlayBoxLogo';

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

const MiniSoccerIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" />
    <polygon points="12 7.5 16.2 10.6 14.6 15.5 9.4 15.5 7.8 10.6" />
    <line x1="12" y1="2.5" x2="12" y2="7.5" />
    <line x1="21" y1="9" x2="16.2" y2="10.6" />
    <line x1="17.6" y1="19.6" x2="14.6" y2="15.5" />
    <line x1="6.4" y1="19.6" x2="9.4" y2="15.5" />
    <line x1="3" y1="9" x2="7.8" y2="10.6" />
  </svg>
);

function getInitials(name?: string): string {
  if (!name || !name.trim()) return 'PB';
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
  onOpenSearch,
  onOpenSubscribe,
  onOpenSettings,
  user,
  watchlistCount = 0,
  notifications = [],
}) => {
  const { firebaseUser, profile, openAuthModal } = useAuth();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const notifRef = useRef<HTMLDivElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveName = profile?.displayName || firebaseUser?.displayName || user.name;
  const effectivePhoto = profile?.photoURL || firebaseUser?.photoURL || '';
  const initials = getInitials(effectiveName);
  const isSignedIn = Boolean(firebaseUser);
  const firstName = effectiveName ? effectiveName.trim().split(/\s+/)[0] : '';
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

  useEffect(() => {
    if (isMobileSearchOpen) {
      window.setTimeout(() => mobileInputRef.current?.focus(), 60);
    }
  }, [isMobileSearchOpen]);

  useEffect(() => {
    if (isMobileMenuOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [isMobileMenuOpen]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit(searchQuery);
    }
  };

  const markAllRead = () => {
    setReadIds(new Set(notifications.map((n) => n.id)));
  };

  const navButtons = [
    { id: 'home', label: 'Home', icon: Home, active: activeTab === 'home', tone: 'blue' },
    {
      id: 'movies',
      label: 'Movies',
      icon: Clapperboard,
      active: activeTab === 'movies' || activeTab === 'categories',
      tone: 'blue',
    },
    { id: 'series', label: 'Series', icon: Layers, active: activeTab === 'series', tone: 'blue' },
    { id: 'channels', label: 'Live TV', icon: Tv, active: activeTab === 'channels', tone: 'blue' },
    { id: 'radio', label: 'FM Radio', icon: Radio, active: activeTab === 'radio', tone: 'purple' },
    {
      id: 'matches',
      label: 'Live Football',
      icon: MiniSoccerIcon,
      active: activeTab === 'matches',
      tone: 'emerald',
    },
    { id: 'news', label: 'News', icon: Newspaper, active: activeTab === 'news', tone: 'purple' },
  ];

  const mobileSheetLinks = [
    {
      id: 'series',
      label: 'Series & Seasons',
      desc: 'Browse multi-season shows',
      icon: Layers,
      accent: 'text-violet-300',
      action: () => setActiveTab('series'),
    },
    {
      id: 'radio',
      label: 'FM Radio',
      desc: 'Live Rwandan & global radio',
      icon: Radio,
      accent: 'text-emerald-300',
      action: () => setActiveTab('radio'),
    },
    {
      id: 'search',
      label: 'Search Everything',
      desc: 'Movies, series, TV & matches',
      icon: Search,
      accent: 'text-cyan-300',
      action: () => onOpenSearch(),
    },
    {
      id: 'categories',
      label: 'Genres & Categories',
      desc: 'Filter movies & series by genre',
      icon: Film,
      accent: 'text-sky-300',
      action: () => setActiveTab('categories'),
    },
    {
      id: 'watchlist',
      label: watchlistCount > 0 ? `Watchlist (${watchlistCount})` : 'Watchlist',
      desc: 'Your saved movies & shows',
      icon: Bookmark,
      accent: 'text-cyan-300',
      action: () => setActiveTab('watchlist'),
    },
    {
      id: 'news',
      label: 'Football News',
      desc: 'Scores, updates & stories',
      icon: Newspaper,
      accent: 'text-emerald-300',
      action: () => setActiveTab('news'),
    },
    {
      id: 'settings',
      label: 'Settings',
      desc: 'Preferences, downloads & help',
      icon: Settings,
      accent: 'text-slate-200',
      action: () => (onOpenSettings ? onOpenSettings() : setActiveTab('account')),
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#050a18]/94 backdrop-blur-2xl border-b border-blue-500/15 pt-safe select-none">
        <div className="max-w-[1600px] mx-auto h-14 sm:h-[72px] px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 lg:gap-4">
          {/* Zone 1: Brand Lockup (compact on mobile) */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center shrink-0 min-h-[44px] cursor-pointer group text-left"
            aria-label="PLAYBOX Home"
          >
            <span className="sm:hidden">
              <PlayBoxLogo size="sm" idSuffix="header-m" />
            </span>
            <span className="hidden sm:inline-flex">
              <PlayBoxLogo
                size="md"
                subtitle="Watch · Listen · Enjoy"
                idSuffix="header"
                className="transition-opacity group-hover:opacity-90"
              />
            </span>
          </button>

          {/* Zone 2: Horizontal Navigation Pills (Desktop) */}
          <nav
            aria-label="Main Navigation"
            className="hidden xl:flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {navButtons.map((btn) => {
              const Icon = btn.icon;
              const activeClass =
                btn.tone === 'emerald'
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/70 shadow-[0_0_18px_rgba(16,185,129,0.35)]'
                  : btn.tone === 'purple'
                  ? 'bg-violet-600/25 text-violet-100 border-violet-400/70 shadow-[0_0_18px_rgba(139,92,246,0.35)]'
                  : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-sky-400/70 shadow-[0_0_18px_rgba(59,130,246,0.45)]';

              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setActiveTab(btn.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    btn.active
                      ? activeClass
                      : 'bg-[#0b132a]/85 text-slate-300 hover:text-white border-white/10 hover:border-blue-400/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Search + Notifications + Account + Mobile Menu */}
          <div className="flex items-center gap-1 sm:gap-2.5 flex-1 sm:flex-initial xl:flex-initial justify-end min-w-0">
            {/* Desktop/Tablet Inline Search */}
            <form
              onSubmit={handleFormSubmit}
              className="hidden sm:block flex-1 xl:w-64 2xl:w-72 max-w-sm min-w-0"
            >
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  placeholder="Search movies, channels..."
                  aria-label="Search movies, channels, or live matches"
                  className="w-full h-10 pl-9 pr-8 rounded-full bg-[#0c142c]/95 border border-blue-400/20 focus:border-sky-400/70 focus:ring-2 focus:ring-blue-500/20 text-sm text-slate-100 placeholder-slate-400 outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange?.('')}
                    className="absolute right-2.5 p-1 rounded-full text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </form>

            {/* Mobile Expandable Search Button */}
            <button
              type="button"
              onClick={() => setIsMobileSearchOpen((v) => !v)}
              aria-label={isMobileSearchOpen ? 'Close search' : 'Open search'}
              aria-expanded={isMobileSearchOpen}
              className={`sm:hidden w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isMobileSearchOpen
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              {isMobileSearchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>

            {/* Notifications */}
            <div className="relative shrink-0" ref={notifRef}>
              <button
                type="button"
                onClick={() => setIsNotifOpen((prev) => !prev)}
                className="relative w-11 h-11 sm:w-9 sm:h-9 rounded-full sm:bg-[#0c142c] hover:bg-white/10 sm:hover:bg-[#131f42] sm:border sm:border-white/10 flex items-center justify-center text-slate-200 sm:text-slate-300 hover:text-white transition-colors cursor-pointer"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5 sm:w-4 sm:h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 sm:-top-1 sm:-right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {unreadCount}
                  </span>
                )}
              </button>

              {isNotifOpen && (
                <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[62px] sm:top-auto sm:mt-2 sm:w-80 rounded-2xl ag-glass-blue p-3 z-50 space-y-2.5 shadow-2xl">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10">
                    <span className="text-xs font-semibold text-white">Notifications</span>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs text-sky-400 hover:text-white flex items-center gap-1 cursor-pointer"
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
                                ? 'bg-blue-950/60 border-sky-400/35'
                                : 'bg-[#070d20] border-white/5 hover:border-white/15'
                            }`}
                          >
                            <p className="text-xs font-semibold text-slate-100 truncate">{n.title}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mobile More Menu Trigger (Series, Radio, Search, Watchlist, Settings) */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="More pages and settings"
              className="md:hidden w-11 h-11 rounded-full flex items-center justify-center text-slate-200 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* User Avatar (Desktop/Tablet) */}
            <button
              type="button"
              onClick={() =>
                isSignedIn
                  ? setActiveTab('account')
                  : onOpenSettings
                  ? onOpenSettings()
                  : openAuthModal('login')
              }
              className="hidden sm:flex w-9 h-9 rounded-full bg-gradient-to-br from-blue-600/30 to-violet-600/40 hover:from-blue-500/40 hover:to-violet-500/50 border border-sky-400/40 items-center justify-center text-xs font-bold text-white shrink-0 transition-colors cursor-pointer overflow-hidden"
              title={effectiveName || 'Account'}
              aria-label="Account"
            >
              {effectivePhoto ? (
                <img
                  src={effectivePhoto}
                  alt={effectiveName || 'Profile'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </button>

            {/* Primary Account Button (Desktop/Tablet) */}
            <button
              type="button"
              onClick={() => (isSignedIn ? setActiveTab('account') : openAuthModal('login'))}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-bold shadow-[0_0_20px_rgba(99,102,241,0.4)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>
                {isSignedIn
                  ? firstName && firstName.length <= 12
                    ? firstName
                    : 'Account'
                  : 'Login / Sign Up'}
              </span>
            </button>
          </div>
        </div>

        {/* Expandable Mobile Search Bar */}
        {isMobileSearchOpen && (
          <form
            onSubmit={(e) => {
              handleFormSubmit(e);
              setIsMobileSearchOpen(false);
            }}
            className="sm:hidden px-3 pb-3 pt-0.5 bg-[#050a18]/98 border-t border-white/5"
          >
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-cyan-400 absolute left-3.5 pointer-events-none" />
              <input
                ref={mobileInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder="Search movies, series, TV, matches..."
                aria-label="Search movies, series, TV, or matches"
                className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#0c142c] border border-cyan-500/35 focus:border-cyan-400 text-base text-white placeholder-slate-400 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange?.('')}
                  aria-label="Clear search"
                  className="absolute right-1 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </form>
        )}
      </header>

      {/* Mobile Bottom Sheet Menu for Secondary Destinations */}
      {isMobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="PLAYBOX Menu"
          onClick={() => setIsMobileMenuOpen(false)}
          className="md:hidden fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85dvh] rounded-t-3xl bg-[#070d20] border-t border-blue-500/30 pb-safe playbox-sheet-up flex flex-col overflow-hidden"
          >
            <div className="pt-2.5 pb-1 flex justify-center">
              <span className="w-10 h-1 rounded-full bg-white/20" aria-hidden="true" />
            </div>

            <div className="px-5 py-3 flex items-center justify-between border-b border-white/10">
              <PlayBoxLogo size="sm" idSuffix="drawer-m" />
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close menu"
                className="w-11 h-11 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-3 py-2 space-y-1">
              {mobileSheetLinks.map((link) => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      link.action();
                    }}
                    className="w-full min-h-[56px] px-3 py-2.5 rounded-2xl flex items-center gap-3.5 text-left hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                      <Icon className={`w-5 h-5 ${link.accent}`} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-white truncate">
                        {link.label}
                      </span>
                      <span className="block text-xs text-slate-400 truncate">{link.desc}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                );
              })}

              {onOpenSubscribe && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenSubscribe();
                  }}
                  className="w-full min-h-[56px] mt-2 px-4 py-3 rounded-2xl bg-gradient-to-r from-violet-600/40 to-blue-600/40 border border-violet-400/50 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Crown className="w-5 h-5 text-amber-300 shrink-0" />
                    <span>
                      <span className="block text-sm font-bold text-white">PLAYBOX VIP Pass</span>
                      <span className="block text-xs text-violet-200">Full HD &amp; offline downloads</span>
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-amber-300 shrink-0" />
                </button>
              )}

              <div className="pt-2 pb-3 px-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    if (isSignedIn) setActiveTab('account');
                    else openAuthModal('login');
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserIcon className="w-4 h-4" />
                  <span>{isSignedIn ? `Account (${firstName || 'Profile'})` : 'Sign In / Create Account'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
