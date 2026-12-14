import React from 'react';
import { Home, Clapperboard, Tv, Radio, Settings } from 'lucide-react';

interface SideDockProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenSearch?: () => void;
  onOpenChat?: () => void;
  onOpenSettings?: () => void;
  onOpen3DStage?: () => void;
}

const SoccerBallIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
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

export const SideDock: React.FC<SideDockProps> = ({
  activeTab,
  setActiveTab,
  onOpenSettings,
}) => {
  const navItems = [
    {
      id: 'home',
      label: 'Home',
      isActive: activeTab === 'home',
      renderIcon: (active: boolean) => (
        <Home className={`w-[22px] h-[22px] ${active ? 'fill-[#7c94ff] text-[#7c94ff]' : ''}`} />
      ),
    },
    {
      id: 'movies',
      label: 'Movies & Series',
      isActive: activeTab === 'movies' || activeTab === 'series' || activeTab === 'categories' || activeTab === 'search' || activeTab === 'trending',
      renderIcon: () => <Clapperboard className="w-[22px] h-[22px]" strokeWidth={1.8} />,
    },
    {
      id: 'matches',
      label: 'Live Matches & Sports',
      isActive: activeTab === 'matches',
      renderIcon: () => <SoccerBallIcon className="w-[22px] h-[22px]" />,
    },
    {
      id: 'channels',
      label: 'Live TV',
      isActive: activeTab === 'channels',
      renderIcon: () => <Tv className="w-[22px] h-[22px]" strokeWidth={1.8} />,
    },
    {
      id: 'radio',
      label: 'Radio Stations',
      isActive: activeTab === 'radio',
      renderIcon: () => <Radio className="w-[22px] h-[22px]" strokeWidth={1.8} />,
    },
  ];

  return (
    <aside
      aria-label="Primary Sidebar Navigation"
      className="hidden md:flex fixed left-0 top-0 bottom-0 z-50 w-[72px] flex-col items-center justify-between py-4 bg-[#0b101e]/95 border-r border-white/[0.07] backdrop-blur-2xl select-none"
    >
      {/* Top Section: Glowing Play Triangle Logo + 5 Main Nav Icons */}
      <div className="flex flex-col items-center w-full gap-8">
        {/* Glowing Play Brand Icon */}
        <button
          onClick={() => setActiveTab('home')}
          className="w-11 h-11 rounded-2xl flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer group"
          title="Home"
          aria-label="Home"
        >
          <svg viewBox="0 0 40 40" className="w-9 h-9 drop-shadow-[0_0_16px_rgba(124,148,255,0.65)]">
            <defs>
              <linearGradient id="sidebarPlayGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#9cb0ff" />
                <stop offset="50%" stopColor="#6c85ff" />
                <stop offset="100%" stopColor="#4355db" />
              </linearGradient>
            </defs>
            <path
              d="M11 7.8C11 5.6 13.4 4.2 15.3 5.4L32.8 16.6C34.6 17.7 34.6 20.3 32.8 21.4L15.3 32.6C13.4 33.8 11 32.4 11 30.2V7.8Z"
              fill="url(#sidebarPlayGrad)"
            />
            <path
              d="M14.5 11.2L27.5 19L14.5 26.8V11.2Z"
              fill="#0a1024"
              fillOpacity="0.65"
            />
          </svg>
        </button>

        {/* 5 Clean Outline Nav Icons */}
        <nav className="flex flex-col items-center w-full gap-3">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`relative w-full h-11 flex items-center justify-center transition-colors group cursor-pointer ${
                item.isActive ? 'text-[#7c94ff]' : 'text-slate-400 hover:text-slate-100'
              }`}
              title={item.label}
              aria-label={item.label}
              aria-current={item.isActive ? 'page' : undefined}
            >
              {/* Active left vertical indigo bar */}
              {item.isActive && (
                <span className="absolute left-0 top-1.5 bottom-1.5 w-[3.5px] rounded-r-full bg-[#7c94ff] shadow-[0_0_12px_rgba(124,148,255,0.85)]" />
              )}

              <div className="transition-transform group-hover:scale-105">
                {item.renderIcon(item.isActive)}
              </div>

              {/* Clean Tooltip */}
              <span className="absolute left-[68px] px-2.5 py-1 rounded-lg bg-[#141a2b] border border-white/10 text-xs font-medium text-slate-100 opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap shadow-xl z-50">
                {item.label}
              </span>
            </button>
          ))}
        </nav>
      </div>

      {/* Discreet Bottom Settings Trigger */}
      {onOpenSettings && (
        <button
          onClick={onOpenSettings}
          className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors cursor-pointer group relative"
          title="Settings & Account"
          aria-label="Settings & Account"
        >
          <Settings className="w-[18px] h-[18px]" />
          <span className="absolute left-[60px] px-2.5 py-1 rounded-lg bg-[#141a2b] border border-white/10 text-xs font-medium text-slate-100 opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap shadow-xl z-50">
            Settings & Account
          </span>
        </button>
      )}
    </aside>
  );
};
