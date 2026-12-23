import React from 'react';

export interface PlayBoxLoaderProps {
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

const DOT_COLORS = [
  '#22d3ee', // cyan
  '#38bdf8', // sky-cyan
  '#3b82f6', // blue
  '#6366f1', // indigo-violet
  '#8b5cf6', // violet
  '#a855f7', // purple
  '#22d3ee', // cyan loop
];

/**
 * Lightweight pure-CSS horizontal dot loader (7 dots in cyan, blue, violet, purple).
 * Replaces heavy circular spinners across page transitions and buffering states.
 */
export const PlayBoxLoader: React.FC<PlayBoxLoaderProps> = ({
  label,
  size = 'md',
  className = '',
}) => {
  const dotSize = size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2 sm:w-2.5 sm:h-2.5';
  const gap = size === 'sm' ? 'gap-1.5' : 'gap-2';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex flex-col items-center justify-center gap-2.5 select-none ${className}`}
    >
      <div className={`flex items-center justify-center ${gap}`}>
        {DOT_COLORS.map((color, idx) => (
          <span
            key={idx}
            className={`${dotSize} rounded-full playbox-dot`}
            style={{
              backgroundColor: color,
              animationDelay: `${idx * 100}ms`,
            }}
          />
        ))}
      </div>
      {label && (
        <span className="text-xs font-medium text-slate-300 tracking-wide">{label}</span>
      )}
    </div>
  );
};
