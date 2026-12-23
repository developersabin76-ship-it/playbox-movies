import React from 'react';

export interface PlayBoxSymbolProps {
  className?: string;
  idSuffix?: string;
}

/**
 * Original 3D PLAYBOX play symbol with cyan, blue, and purple gradient.
 * Clean and sharp with zero circular rings or particle effects.
 */
export const PlayBoxSymbol: React.FC<PlayBoxSymbolProps> = ({
  className = 'w-9 h-9',
  idSuffix = 'std',
}) => {
  const mainGradId = `playbox-grad-${idSuffix}`;
  const bevelGradId = `playbox-bevel-${idSuffix}`;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={mainGradId} x1="4" y1="6" x2="44" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="50%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
        <linearGradient id={bevelGradId} x1="12" y1="10" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#4c1d95" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      {/* Outer 3D faceted play body */}
      <path
        d="M10.5 7.2C10.5 4.1 13.9 2.2 16.5 3.8L40.4 19.6C42.9 21.2 42.9 24.8 40.4 26.4L16.5 42.2C13.9 43.8 10.5 41.9 10.5 38.8V7.2Z"
        fill={`url(#${mainGradId})`}
      />
      {/* Subtle 3D top specular plane */}
      <path
        d="M12.2 7.6C12.2 5.9 14.1 4.9 15.6 5.8L38.2 20.8C39.2 21.5 39.2 22.8 38.2 23.2L12.2 23.2V7.6Z"
        fill="#ffffff"
        fillOpacity="0.16"
      />
      {/* Recessed inner triangle giving crisp 3D depth */}
      <path
        d="M17.2 14.2L31.4 23L17.2 31.8V14.2Z"
        fill="#050a18"
        fillOpacity="0.42"
      />
      <path
        d="M17.2 14.2L31.4 23L17.2 23V14.2Z"
        fill={`url(#${bevelGradId})`}
        fillOpacity="0.28"
      />
    </svg>
  );
};

export interface PlayBoxLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'hero';
  layout?: 'row' | 'stacked';
  subtitle?: string;
  idSuffix?: string;
  className?: string;
}

const SIZE_MAP = {
  sm: { symbol: 'w-7 h-7', text: 'text-base', gap: 'gap-2', sub: 'text-[9px]' },
  md: { symbol: 'w-9 h-9 sm:w-10 sm:h-10', text: 'text-lg sm:text-xl', gap: 'gap-2.5', sub: 'text-[10px]' },
  lg: { symbol: 'w-12 h-12', text: 'text-2xl sm:text-3xl', gap: 'gap-3', sub: 'text-xs' },
  hero: { symbol: 'w-14 h-14 sm:w-16 sm:h-16', text: 'text-4xl sm:text-5xl', gap: 'gap-3.5', sub: 'text-xs sm:text-sm' },
};

/**
 * Unified PLAYBOX wordmark lockup: white "PLAY" + cyan-blue "BOX".
 */
export const PlayBoxLogo: React.FC<PlayBoxLogoProps> = ({
  size = 'md',
  layout = 'row',
  subtitle,
  idSuffix = 'logo',
  className = '',
}) => {
  const s = SIZE_MAP[size];
  const isStacked = layout === 'stacked';

  return (
    <span
      className={`inline-flex ${isStacked ? 'flex-col items-center text-center' : 'items-center text-left'} ${s.gap} shrink-0 select-none ${className}`}
    >
      <PlayBoxSymbol className={`${s.symbol} shrink-0`} idSuffix={idSuffix} />
      <span className="flex flex-col leading-none">
        <span className={`${s.text} font-black tracking-tight whitespace-nowrap font-display`}>
          <span className="text-white">PLAY</span>
          <span className="text-cyan-400">BOX</span>
        </span>
        {subtitle && (
          <span className={`${s.sub} font-medium text-slate-400 tracking-wide mt-0.5 whitespace-nowrap`}>
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
};
