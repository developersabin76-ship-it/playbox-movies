import React from 'react';
import { Home, Clapperboard, Tv, User as UserIcon } from 'lucide-react';
import { UserProfile } from '../types';

interface MobileFooterNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenSettings: () => void;
  onOpenSearch?: () => void;
  user?: UserProfile;
  watchlistCount?: number;
}

const SoccerTabIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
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

export const MobileFooterNav: React.FC<MobileFooterNavProps> = ({
  activeTab,
  setActiveTab,
  user,
  watchlistCount = 0,
}) => {
  const isProfileActive =
    activeTab === 'account' || activeTab === 'watchlist';

  const navItems = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      isActive: activeTab === 'home',
      accent: 'text-cyan-400',
    },
    {
      id: 'movies',
      label: 'Movies',
      icon: Clapperboard,
      isActive:
        activeTab === 'movies' ||
        activeTab === 'series' ||
        activeTab === 'search' ||
        activeTab === 'categories',
      accent: 'text-cyan-400',
    },
    {
      id: 'matches',
      label: 'Football',
      icon: SoccerTabIcon,
      isActive: activeTab === 'matches' || activeTab === 'news',
      accent: 'text-emerald-400',
    },
    {
      id: 'channels',
      label: 'Live TV',
      icon: Tv,
      isActive: activeTab === 'channels' || activeTab === 'radio',
      accent: 'text-violet-400',
    },
    {
      id: 'account',
      label: 'Profile',
      icon: UserIcon,
      isActive: isProfileActive,
      accent: 'text-cyan-400',
      badge: watchlistCount > 0 ? watchlistCount : undefined,
      avatar: user?.avatar,
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#050a18]/96 backdrop-blur-2xl border-t border-blue-500/25 pb-safe select-none"
    >
      <div className="grid grid-cols-5 items-stretch max-w-lg mx-auto px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={item.isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[56px] py-1.5 px-1 transition-colors cursor-pointer active:scale-95 ${
                item.isActive
                  ? item.accent
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {/* Active top hairline bar */}
              {item.isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-current"
                />
              )}

              <span className="relative flex items-center justify-center w-6 h-6">
                {item.id === 'account' && item.avatar && item.avatar.startsWith('http') ? (
                  <img
                    src={item.avatar}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`w-6 h-6 rounded-full object-cover ${
                      item.isActive ? 'ring-2 ring-cyan-400' : 'ring-1 ring-white/25'
                    }`}
                  />
                ) : (
                  <Icon className="w-[21px] h-[21px]" />
                )}
                {item.badge !== undefined && item.id === 'account' && (
                  <span className="sr-only">({item.badge} saved)</span>
                )}
              </span>

              <span className="text-[10.5px] font-semibold leading-none mt-1 tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
