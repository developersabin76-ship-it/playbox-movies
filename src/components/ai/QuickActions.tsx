import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { AssistantLanguage } from '../../services/aiAssistantService';

interface QuickActionsProps {
  suggestions: string[];
  currentPage: string;
  language: AssistantLanguage;
  disabled?: boolean;
  onSelectPrompt: (prompt: string) => void;
}

const CONTEXT_SUGGESTIONS: Record<string, { en: string; rw: string }> = {
  movies: {
    en: 'Which Agasobanuye or trending movies should I watch now?',
    rw: 'Ni izihe filime z’Agasobanuye cyangwa zigezweho nareba ubu?',
  },
  series: {
    en: 'Find a series with seasons and episodes available on PLAYBOX',
    rw: 'Shaka serie ifite season n’ibice kuri PLAYBOX',
  },
  channels: {
    en: 'List Live TV channels currently available on PLAYBOX',
    rw: 'Nyereka amashene ya Live TV ari kuri PLAYBOX ubu',
  },
  radio: {
    en: 'Play or recommend a Rwandan FM radio station',
    rw: 'Ncurangira cyangwa unyereke radiyo za FM zo mu Rwanda',
  },
  matches: {
    en: 'Show today’s live football matches and standings',
    rw: 'Nyereka imikino y’umupira iri kuba uyu munsi n’urutonde',
  },
  news: {
    en: 'What is the latest football news on PLAYBOX?',
    rw: 'Ni ayahe makuru mashya y’umupira w’amaguru ari kuri PLAYBOX?',
  },
  membership: {
    en: 'Explain PLAYBOX FREE vs PLAYBOX PLUS launch mode',
    rw: 'Sobanura itandukaniro rya PLAYBOX FREE na PLAYBOX PLUS',
  },
};

export const QuickActions: React.FC<QuickActionsProps> = ({
  suggestions,
  currentPage,
  language,
  disabled = false,
  onSelectPrompt,
}) => {
  const contextual = CONTEXT_SUGGESTIONS[currentPage];
  const contextualPrompt = contextual
    ? language === 'rw'
      ? contextual.rw
      : contextual.en
    : null;

  const merged = Array.from(
    new Set([
      ...(contextualPrompt ? [contextualPrompt] : []),
      ...suggestions,
    ])
  ).slice(0, 6);

  if (merged.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
        {language === 'rw' ? 'Ibitekerezo byihuse' : 'Quick Prompts'}
      </p>
      <div className="grid grid-cols-1 gap-1.5">
        {merged.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={disabled}
            onClick={() => onSelectPrompt(prompt)}
            className="w-full min-h-[40px] text-left rounded-xl bg-[#0a162b]/90 hover:bg-[#10203d] border border-slate-800 hover:border-cyan-500/45 px-3 py-2 text-xs text-slate-200 flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="line-clamp-2 leading-snug">{prompt}</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
};
