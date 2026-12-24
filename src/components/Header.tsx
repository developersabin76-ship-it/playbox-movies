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
  ChevronDown,
  Film,
  Megaphone,
} from 'lucide-react';
import { UserProfile, NotificationItem } from '../types';
import { useAuth } from '../context/AuthContext';
import { PlayBoxLogo } from './PlayBoxLogo';
import { HeaderAdBanner } from './HeaderAdBanner';
import { HeaderAd, HeaderAdButton } from '../services/headerAdsService';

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
  onAdAction?: (btn: HeaderAdButton, ad: HeaderAd) => void;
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
  onAdAction,
  user,
  watchlistCount = 0,
  notifications = [],
}) => {
  const { firebaseUser, profile, openAuthModal } = useAuth();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isDesktopSearchOpen, setIsDesktopSearchOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const notifRef = useRef<HTMLDivElement | null>(null);
  const desktopSearchRef = useRef<HTMLDivElement | null>(null);
  const desktopInputRef = useRef<HTMLInputElement | null>(null);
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
      if (desktopSearchRef.current && !desktopSearchRef.current.contains(e.target as Node)) {
        setIsDesktopSearchOpen(false);
      }
    };
    if (isNotifOpen || isDesktopSearchOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isNotifOpen, isDesktopSearchOpen]);

  useEffect(() => {
    if (isDesktopSearchOpen) {
      window.setTimeout(() => desktopInputRef.current?.focus(), 60);
    }
  }, [isDesktopSearchOpen]);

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
      id: 'advertise',
      label: 'Advertise With Us',
      desc: 'Launch campaigns & view live ad analytics',
      icon: Megaphone,
      accent: 'text-cyan-300',
      action: () => setActiveTab('advertise'),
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
      <header className="sticky top-0 z-50 w-full bg-[#030712]/96 backdrop-blur-2xl border-b border-cyan-500/25 pt-safe select-none shadow-[0_6px_28px_rgba(0,0,0,0.6),0_1px_18px_rgba(6,182,212,0.16)]">
        {/* Subtle bottom neon sweep line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] bg-gradient-to-r from-blue-600/20 via-cyan-400/75 to-emerald-400/65"
        />

        <div className="max-w-[1680px] mx-auto h-12 sm:h-[68px] px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-3 lg:gap-5">
          {/* Zone 1: Brand Lockup (left) */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center shrink-0 min-h-[40px] cursor-pointer group text-left"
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

          {/* Subtle vertical divider between logo & header video banner on desktop */}
          <span aria-hidden="true" className="hidden md:block w-px h-8 bg-white/15 shrink-0" />

          {/* Zone 2: Centered Animated Full HD Header Ad Banner (desktop/tablet) */}
          <div className="hidden md:flex flex-1 min-w-0 max-w-[760px] mx-auto">
            <HeaderAdBanner variant="desktop" onAdAction={onAdAction} />
          </div>

          {/* Zone 3: Compact Search + Notifications + Green Premium Button + Avatar Profile */}
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0 justify-end">
            {/* Desktop/Tablet Compact Search Toggle & Popover */}
            <div className="relative hidden sm:block" ref={desktopSearchRef}>
              <button
                type="button"
                onClick={() => setIsDesktopSearchOpen((v) => !v)}
                aria-label="Search movies, channels, or live matches"
                aria-expanded={isDesktopSearchOpen}
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                  isDesktopSearchOpen
                    ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                    : 'bg-[#0b132a]/90 border-white/10 text-slate-300 hover:text-white hover:border-cyan-400/40'
                }`}
                title="Search"
              >
                {isDesktopSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>

              {isDesktopSearchOpen && (
                <form
                  onSubmit={(e) => {
                    handleFormSubmit(e);
                    setIsDesktopSearchOpen(false);
                  }}
                  className="absolute right-0 mt-2 w-80 rounded-2xl bg-[#070f24]/98 border border-cyan-400/35 p-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.75)] z-50"
                >
                  <div className="relative flex items-center">
                    <Search className="w-4 h-4 text-cyan-400 absolute left-3 pointer-events-none" />
                    <input
                      ref={desktopInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => onSearchChange?.(e.target.value)}
                      placeholder="Search movies, series, TV..."
                      aria-label="Search movies, channels, or live matches"
                      className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#0c1632] border border-blue-400/25 focus:border-cyan-400/75 text-sm text-slate-100 placeholder-slate-400 outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => onSearchChange?.('')}
                        className="absolute right-2 p-1 rounded-full text-slate-400 hover:text-white cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>

            {/* Mobile Expandable Search Button */}
            <button
              type="button"
              onClick={() => setIsMobileSearchOpen((v) => !v)}
              aria-label={isMobileSearchOpen ? 'Close search' : 'Open search'}
              aria-expanded={isMobileSearchOpen}
              className={`sm:hidden w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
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
                className="relative w-10 h-10 sm:w-9 sm:h-9 rounded-full sm:bg-[#0b132a]/90 hover:bg-white/10 sm:hover:bg-[#131f42] sm:border sm:border-white/10 flex items-center justify-center text-slate-200 sm:text-slate-300 hover:text-white transition-colors cursor-pointer"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5 sm:w-4 sm:h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 sm:-top-1 sm:-right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none shadow-[0_0_8px_rgba(244,63,94,0.65)]">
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

            {/* Advertise With Us Link (wide desktop) */}
            <button
              type="button"
              onClick={() => setActiveTab('advertise')}
              className={`hidden xl:inline-flex items-center gap-1.5 px-3 h-9 rounded-full border text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                activeTab === 'advertise'
                  ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                  : 'bg-[#0b132a]/90 border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/15 hover:text-white'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>Advertise With Us</span>
            </button>

            {/* Green Glowing Premium Button (desktop/tablet, matching reference) */}
            <button
              type="button"
              onClick={() => (onOpenSubscribe ? onOpenSubscribe() : setActiveTab('membership'))}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 lg:px-4 h-9 rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 border border-emerald-300/60 text-white text-xs font-bold shadow-[0_0_20px_rgba(16,185,129,0.45)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300 fill-amber-300/60" />
              <span>Premium</span>
            </button>

            {/* User Avatar & Profile Button (desktop/tablet) */}
            <button
              type="button"
              onClick={() => (isSignedIn ? setActiveTab('account') : openAuthModal('login'))}
              className="hidden sm:inline-flex items-center gap-1.5 pl-0.5 pr-2 h-9 rounded-full bg-[#0b132a]/85 hover:bg-[#131f42] border border-white/15 hover:border-emerald-400/40 transition-colors cursor-pointer shrink-0"
              title={isSignedIn ? effectiveName || 'Account' : 'Login / Sign Up'}
              aria-label={isSignedIn ? effectiveName || 'Account' : 'Login / Sign Up'}
            >
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-xs font-bold text-white overflow-hidden shrink-0">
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
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            </button>

            {/* Mobile More Menu Trigger */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="More pages and settings"
              className="md:hidden w-10 h-10 rounded-full flex items-center justify-center text-slate-200 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mobile Compact Animated Header Ad Strip */}
        <div className="md:hidden px-2.5 pb-1.5">
          <HeaderAdBanner variant="mobile" onAdAction={onAdAction} />
        </div>

        {/* Expandable Mobile Search Bar */}
        {isMobileSearchOpen && (
          <form
            onSubmit={(e) => {
              handleFormSubmit(e);
              setIsMobileSearchOpen(false);
            }}
            className="sm:hidden px-3 pb-2.5 pt-0.5 bg-[#050a18]/98 border-t border-white/5"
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
                className="w-full h-10 pl-10 pr-10 rounded-xl bg-[#0c142c] border border-cyan-500/35 focus:border-cyan-400 text-base text-white placeholder-slate-400 outline-none"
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

        {/* Mobile Sticky Horizontal Navigation Strip Above Content */}
        <nav
          aria-label="Mobile Horizontal Navigation"
          className="md:hidden border-t border-blue-500/15 bg-[#040814]/96 px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          {[
            { id: 'home', label: 'Home', icon: Home, tone: 'blue' },
            { id: 'movies', label: 'Movies', icon: Clapperboard, tone: 'blue' },
            { id: 'series', label: 'Series', icon: Layers, tone: 'purple' },
            { id: 'channels', label: 'Live TV', icon: Tv, tone: 'blue' },
            { id: 'radio', label: 'Radio', icon: Radio, tone: 'purple' },
            { id: 'matches', label: 'Football', icon: MiniSoccerIcon, tone: 'emerald' },
            { id: 'membership', label: 'Membership', icon: Crown, tone: 'purple' },
            { id: 'account', label: isSignedIn ? 'Profile' : 'Sign In', icon: UserIcon, tone: 'blue' },
          ].map((mTab) => {
            const Icon = mTab.icon;
            const isActive =
              mTab.id === 'movies'
                ? activeTab === 'movies' || activeTab === 'categories'
                : mTab.id === 'matches'
                ? activeTab === 'matches' || activeTab === 'news'
                : mTab.id === 'account'
                ? activeTab === 'account' || activeTab === 'watchlist'
                : activeTab === mTab.id;

            const activeCls =
              mTab.tone === 'emerald'
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/70'
                : mTab.tone === 'purple'
                ? 'bg-violet-600/30 text-violet-100 border-violet-400/70'
                : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-sky-400/70 shadow-[0_0_12px_rgba(59,130,246,0.35)]';

            return (
              <button
                key={mTab.id}
                type="button"
                onClick={() => setActiveTab(mTab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? activeCls
                    : 'bg-[#0b132a]/80 text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{mTab.label}</span>
              </button>
            );
          })}
        </nav>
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

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  if (onOpenSubscribe) onOpenSubscribe();
                  else setActiveTab('membership');
                }}
                className="w-full min-h-[56px] mt-2 px-4 py-3 rounded-2xl bg-gradient-to-r from-violet-600/40 to-blue-600/40 border border-violet-400/50 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Crown className="w-5 h-5 text-cyan-300 shrink-0" />
                  <span>
                    <span className="block text-sm font-bold text-white">PLAYBOX Membership</span>
                    <span className="block text-xs text-cyan-200">PLAYBOX FREE &amp; PLAYBOX PLUS</span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-cyan-300 shrink-0" />
              </button>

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
