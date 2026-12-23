import React from 'react';
import {
  Home,
  Clapperboard,
  Tv,
  Radio,
  Settings,
  Crown,
} from 'lucide-react';

interface SideDockProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenSearch?: () => void;
  onOpenChat?: () => void;
  onOpenSettings?: () => void;
  onOpenSubscribe?: () => void;
  onOpen3DStage?: () => void;
}

const SoccerBallIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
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

export const SideDock: React.FC<SideDockProps> = ({
  activeTab,
  setActiveTab,
  onOpenSettings,
  onOpenSubscribe,
}) => {
  const isFootballMode = activeTab === 'matches';

  const navItems = [
    { id: 'home', label: 'Home', icon: Home, active: activeTab === 'home', accent: 'blue' as const },
    {
      id: 'movies',
      label: 'Movies',
      icon: Clapperboard,
      active: activeTab === 'movies',
      accent: 'purple' as const,
    },
    { id: 'channels', label: 'TV', icon: Tv, active: activeTab === 'channels', accent: 'blue' as const },
    { id: 'radio', label: 'Radios', icon: Radio, active: activeTab === 'radio', accent: 'purple' as const },
    {
      id: 'matches',
      label: 'Football',
      icon: SoccerBallIcon,
      active: isFootballMode,
      accent: isFootballMode ? ('emerald' as const) : ('blue' as const),
    },
  ];

  return (
    <aside
      aria-label="Primary Sidebar Navigation"
      className="hidden md:flex fixed left-3 top-[82px] bottom-3 z-40 w-[86px] flex-col items-center justify-between py-2.5 px-2 rounded-[26px] bg-gradient-to-b from-[#0b1640]/95 via-[#070f2e]/97 to-[#050a20]/98 border border-blue-500/55 shadow-[0_0_28px_rgba(37,99,235,0.32),inset_0_1px_0_rgba(96,165,250,0.35)] backdrop-blur-xl select-none overflow-hidden"
    >
      {/* Top 5 core sections: Home, Movies, TV, Radios, Football */}
      <nav className="flex flex-col items-center w-full gap-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const activeClass =
            item.accent === 'emerald'
              ? 'bg-gradient-to-b from-emerald-500/35 to-teal-700/45 text-emerald-100 border border-emerald-400 shadow-[0_0_22px_rgba(16,185,129,0.55)]'
              : item.accent === 'purple'
              ? 'bg-gradient-to-b from-violet-500/40 to-indigo-800/55 text-white border border-violet-400 shadow-[0_0_22px_rgba(139,92,246,0.55)]'
              : 'bg-gradient-to-b from-sky-500/35 to-blue-700/55 text-white border border-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.55)]';

          const idleIconColor =
            item.accent === 'purple'
              ? 'text-violet-300 group-hover:text-violet-100'
              : 'text-sky-300 group-hover:text-white';

          const idleClass =
            'text-slate-200/90 border border-transparent hover:text-white hover:bg-blue-500/18 hover:border-blue-400/45';

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              aria-current={item.active ? 'page' : undefined}
              className={`group w-full py-2 px-1 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                item.active ? activeClass : idleClass
              }`}
            >
              <Icon
                className={`w-[21px] h-[21px] shrink-0 transition-colors ${
                  item.active ? 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.45)]' : idleIconColor
                }`}
              />
              <span className="text-[10.5px] font-bold tracking-tight leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Bottom 2 items: Premium & Settings — all 7 fit with zero scrolling */}
      <div className="flex flex-col items-center w-full gap-1.5 pt-2 border-t border-blue-500/25">
        <button
          onClick={() => (onOpenSubscribe ? onOpenSubscribe() : setActiveTab('account'))}
          className="w-full py-2.5 px-1 rounded-2xl bg-gradient-to-b from-fuchsia-600/45 via-violet-700/55 to-indigo-950/75 hover:from-fuchsia-500/60 hover:to-indigo-900/80 border border-violet-400/80 shadow-[0_0_24px_rgba(168,85,247,0.48),inset_0_1px_0_rgba(240,171,252,0.45)] flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer"
        >
          <Crown className="w-[20px] h-[20px] text-amber-300 fill-amber-400/35 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]" />
          <span className="text-[10.5px] font-extrabold text-amber-200 leading-none">
            Premium
          </span>
        </button>

        <button
          onClick={() => (onOpenSettings ? onOpenSettings() : setActiveTab('account'))}
          className="group w-full py-2 px-1 rounded-2xl flex flex-col items-center justify-center gap-1 text-slate-200/90 border border-transparent hover:text-white hover:bg-blue-500/18 hover:border-blue-400/45 transition-all cursor-pointer"
        >
          <Settings className="w-[20px] h-[20px] text-blue-300 group-hover:text-white transition-colors" />
          <span className="text-[10.5px] font-bold tracking-tight leading-none">Settings</span>
        </button>
      </div>
    </aside>
  );
};
