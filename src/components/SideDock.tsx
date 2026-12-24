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
      accent: 'blue' as const,
    },
    { id: 'channels', label: 'TV', icon: Tv, active: activeTab === 'channels', accent: 'blue' as const },
    { id: 'radio', label: 'Radio', icon: Radio, active: activeTab === 'radio', accent: 'blue' as const },
    {
      id: 'matches',
      label: 'Football',
      icon: SoccerBallIcon,
      active: isFootballMode,
      accent: isFootballMode ? ('emerald' as const) : ('blue' as const),
    },
  ];

  const isMembershipMode = activeTab === 'membership';

  return (
    <aside
      aria-label="Primary Sidebar Navigation"
      className="hidden md:flex fixed left-2.5 top-[82px] max-h-[calc(100vh-96px)] z-40 w-[72px] flex-col items-center p-1.5 rounded-[22px] bg-gradient-to-b from-[#07112e]/96 via-[#050c24]/98 to-[#04091b]/99 border border-blue-500/45 shadow-[0_0_26px_rgba(29,78,216,0.28),inset_0_1px_0_rgba(125,211,252,0.22)] backdrop-blur-xl select-none overflow-y-auto no-scrollbar"
    >
      {/* Top 5 core sections: Home, Movies, TV, Radio, Football */}
      <nav className="flex flex-col items-center w-full gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const activeClass =
            item.accent === 'emerald'
              ? 'bg-gradient-to-b from-emerald-500/30 via-teal-600/35 to-emerald-950/60 text-white border border-emerald-400/85 shadow-[0_0_20px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(167,243,208,0.28)]'
              : 'bg-gradient-to-b from-sky-500/28 via-blue-600/35 to-blue-950/60 text-white border border-sky-400/85 shadow-[0_0_22px_rgba(14,165,233,0.48),inset_0_1px_0_rgba(125,211,252,0.32)]';

          const idleClass =
            'text-slate-100 border border-transparent hover:text-white hover:bg-sky-500/12 hover:border-sky-400/35';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={item.active ? 'page' : undefined}
              className={`group w-full py-2.5 px-1 rounded-[16px] flex flex-col items-center justify-center gap-1 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                item.active ? activeClass : idleClass
              }`}
            >
              <Icon
                className={`w-[20px] h-[20px] shrink-0 transition-colors ${
                  item.active
                    ? item.accent === 'emerald'
                      ? 'text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                      : 'text-[#00d8ff] drop-shadow-[0_0_8px_rgba(0,216,255,0.75)]'
                    : 'text-sky-300 group-hover:text-cyan-200'
                }`}
              />
              <span className="text-[11px] font-bold tracking-tight leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Subtle hairline separator */}
      <div aria-hidden="true" className="w-8 h-px bg-sky-400/20 my-1.5 shrink-0" />

      {/* Bottom 2 items: Premium & Settings */}
      <div className="flex flex-col items-center w-full gap-1 shrink-0">
        <button
          type="button"
          onClick={() => (onOpenSubscribe ? onOpenSubscribe() : setActiveTab('membership'))}
          aria-current={isMembershipMode ? 'page' : undefined}
          className={`w-full py-2.5 px-1 rounded-[16px] border flex flex-col items-center justify-center gap-1 text-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
            isMembershipMode
              ? 'bg-gradient-to-b from-violet-500/45 via-purple-700/55 to-indigo-950/80 border-violet-300 shadow-[0_0_20px_rgba(139,92,246,0.5)]'
              : 'bg-gradient-to-b from-violet-700/35 via-purple-900/50 to-indigo-950/75 hover:from-violet-600/45 hover:to-indigo-900/80 border-violet-500/55 shadow-[0_0_16px_rgba(124,58,237,0.28),inset_0_1px_0_rgba(196,181,253,0.18)]'
          }`}
        >
          <Crown className="w-[20px] h-[20px] text-amber-400 fill-amber-400/75 drop-shadow-[0_0_6px_rgba(251,191,36,0.45)]" />
          <span className="text-[11px] font-bold text-amber-200 leading-none whitespace-nowrap">
            Premium
          </span>
        </button>

        <button
          type="button"
          onClick={() => (onOpenSettings ? onOpenSettings() : setActiveTab('account'))}
          className="group w-full py-2.5 px-1 rounded-[16px] flex flex-col items-center justify-center gap-1 text-slate-100 border border-transparent hover:text-white hover:bg-sky-500/12 hover:border-sky-400/35 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <Settings className="w-[20px] h-[20px] text-sky-300 group-hover:text-cyan-200 transition-colors" />
          <span className="text-[11px] font-bold tracking-tight leading-none whitespace-nowrap">
            Settings
          </span>
        </button>
      </div>
    </aside>
  );
};
