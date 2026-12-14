import React from 'react';
import { Home, Clapperboard, Tv, Radio, Trophy } from 'lucide-react';
import { UserProfile } from '../types';

interface MobileFooterNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenSettings: () => void;
  onOpenSearch?: () => void;
  user?: UserProfile;
  watchlistCount?: number;
}

export const MobileFooterNav: React.FC<MobileFooterNavProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const navItems = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      isActive: activeTab === 'home',
    },
    {
      id: 'movies',
      label: 'Movies',
      icon: Clapperboard,
      isActive: activeTab === 'movies' || activeTab === 'series' || activeTab === 'search',
    },
    {
      id: 'matches',
      label: 'Matches',
      icon: Trophy,
      isActive: activeTab === 'matches',
    },
    {
      id: 'channels',
      label: 'Live TV',
      icon: Tv,
      isActive: activeTab === 'channels',
    },
    {
      id: 'radio',
      label: 'Radio',
      icon: Radio,
      isActive: activeTab === 'radio',
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#0b101e]/95 backdrop-blur-2xl border-t border-white/10 px-2 py-1.5 select-none"
    >
      <div className="flex items-center justify-around max-w-md mx-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-colors cursor-pointer ${
                item.isActive ? 'text-[#7c94ff]' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-0.5">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
