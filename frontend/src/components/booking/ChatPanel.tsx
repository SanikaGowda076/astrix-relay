import React, { useEffect, useRef, useState } from 'react';
import { Bot, Languages, Send, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { MessageBubble, type ChatMessageItem } from './MessageBubble';

interface ChatPanelProps {
  messages: ChatMessageItem[];
  isConsentGiven: boolean;
  sending: boolean;
  lang: string;
  onChangeLang: (lang: string) => void;
  onConsent: () => void;
  onSendMessage: (text: string) => Promise<void> | void;
}

const EXAMPLE_PROMPTS = [
  'Dental cleaning tomorrow morning under Rs 600',
  'I have severe chest pain',
];

export const ChatPanel = React.memo(function ChatPanel({
  messages,
  isConsentGiven,
  sending,
  lang,
  onChangeLang,
  onConsent,
  onSendMessage,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, sending]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput('');
    await onSendMessage(trimmed);
  };

  return (
    <div className="rounded-[12px] border border-border bg-surface flex flex-col overflow-hidden lg:min-h-[520px]">
      <div className="px-4 py-3 border-b border-border bg-surface flex items-center justify-between gap-2">
        <h2 className="font-serif text-base font-semibold text-ink">Booking Assistant</h2>

        <div className="flex items-center gap-1 rounded-[6px] border border-border bg-canvas px-1.5 py-0.5 text-[11px]">
          <Languages className="w-3 h-3 text-ink-muted" />
          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => onChangeLang(e.target.value)}
            className="bg-transparent font-medium text-ink focus:outline-none"
          >
            <option value="en">EN</option>
            <option value="hi">HI</option>
            <option value="kn">KN</option>
          </select>
        </div>
      </div>

      {!isConsentGiven && (
        <div className="m-3 rounded-[8px] border border-accent-border bg-accent-soft p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2 text-xs text-ink">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <p className="text-ink-muted">
              Accept our scheduling and privacy terms to see available times.
            </p>
          </div>
          <Button
            size="sm"
            onClick={onConsent}
            loading={sending}
            className="shrink-0 w-full sm:w-auto"
          >
            Accept &amp; Continue
          </Button>
        </div>
      )}

      <div
        ref={scrollRef}
        className="flex-1 min-h-[240px] max-h-[420px] overflow-y-auto p-4 space-y-3 bg-canvas scrollbar-thin"
      >
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {sending && (
          <div className="flex gap-2.5 justify-start" aria-live="polite">
            <div className="h-7 w-7 rounded-[6px] border border-accent-border bg-accent-soft text-accent flex items-center justify-center shrink-0 mt-0.5">
              <Bot className="w-3.5 h-3.5" />
            </div>
            <div className="rounded-[8px] px-3.5 py-2.5 border border-border bg-surface text-xs text-ink-muted inline-flex items-center gap-2">
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 rounded-full bg-accent/70 animate-pulse" />
                <span className="h-1.5 w-1.5 rounded-full bg-accent/70 animate-pulse [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-accent/70 animate-pulse [animation-delay:300ms]" />
              </span>
              <span>Assistant is typing...</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-auto border-t border-border bg-surface p-3.5 space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={sending}
              onClick={() => onSendMessage(prompt)}
              className="rounded-[6px] border border-border bg-canvas px-2.5 py-1 text-[11px] leading-snug text-ink-muted hover:text-ink hover:border-border-strong disabled:opacity-45 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. Dentist Thursday evening, under Rs 600..."
            className="flex-1 h-10 rounded-[6px] border border-border-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
          />
          <Button
            type="submit"
            size="md"
            loading={sending}
            disabled={!input.trim()}
            className="h-10 shrink-0"
            iconLeft={<Send className="w-3.5 h-3.5" />}
          >
            Send
          </Button>
        </form>
      </div>
    </div>
  );
});
