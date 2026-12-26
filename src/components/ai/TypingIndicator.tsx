import React from 'react';
import { Bot, Search } from 'lucide-react';
import { AssistantLanguage } from '../../services/aiAssistantService';

interface TypingIndicatorProps {
  stage: 'thinking' | 'searching';
  tools?: string[];
  language?: AssistantLanguage;
}

export const TypingIndicator: React.FC<TypingIndicatorProps> = ({
  stage,
  tools = [],
  language = 'auto',
}) => {
  const isRw = language === 'rw';
  const label =
    stage === 'searching'
      ? isRw
        ? 'PLAYBOX AI irimo gushakisha amakuru nyayo...'
        : 'PLAYBOX AI is checking live PLAYBOX catalog...'
      : isRw
      ? 'PLAYBOX AI irimo gutekereza...'
      : 'PLAYBOX AI is thinking...';

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-2.5 max-w-[92%]"
    >
      <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0 mt-0.5">
        {stage === 'searching' ? (
          <Search className="w-4 h-4 text-cyan-300 animate-pulse" />
        ) : (
          <Bot className="w-4 h-4 text-cyan-300" />
        )}
      </div>

      <div className="rounded-2xl rounded-tl-md bg-[#0b162f]/95 border border-cyan-500/25 px-3.5 py-2.5 space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-200">{label}</span>
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:0ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:140ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:280ms]" />
          </span>
        </div>
        {stage === 'searching' && tools.length > 0 && (
          <p className="text-[11px] font-mono text-cyan-300/80">
            {tools.slice(0, 3).join(' · ')}
          </p>
        )}
      </div>
    </div>
  );
};
