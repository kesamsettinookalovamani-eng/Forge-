import { useEffect, useRef, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { EmoFace } from './EmoFace';
import type { EmoExpression, EmoMessage, EmoMood } from '../types/forge';

interface EmoMascotStudioProps {
  messages: EmoMessage[];
  mood: EmoMood;
  loading: boolean;
  onSendMessage: (text: string) => void;
}

const STARTERS = [
  'Who is your creator?',
  'Explain how black holes work simply',
  'Write a quick Python script to sort a list',
  'Help me map button commands for a Bluetooth robot car',
];

const EXPRESSIONS: Array<{ id: EmoExpression; label: string }> = [
  { id: 'happy', label: 'Happy' },
  { id: 'curious', label: 'Curious' },
  { id: 'celebrating', label: 'Joy' },
  { id: 'thinking', label: 'Think' },
  { id: 'love', label: 'Love' },
  { id: 'wink', label: 'Wink' },
  { id: 'surprised', label: 'Wow' },
  { id: 'cool', label: 'Cool' },
  { id: 'excited', label: 'Starry' },
  { id: 'angry', label: 'Grumpy' },
  { id: 'sleepy', label: 'Sleepy' },
];

export function EmoMascotStudio({
  messages,
  mood,
  loading,
  onSendMessage,
}: EmoMascotStudioProps) {
  const [input, setInput] = useState('');
  const [selectedExpr, setSelectedExpr] = useState<EmoExpression | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const activeLabel = selectedExpr
    ? `Expression: ${EXPRESSIONS.find((e) => e.id === selectedExpr)?.label ?? selectedExpr}`
    : mood === 'celebrating'
    ? 'Celebrating with you'
    : mood === 'thinking'
    ? 'Thinking through ideas'
    : mood === 'curious'
    ? 'Curious & watching'
    : 'Happy & blinking';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-block rounded-2xl bg-black/32 backdrop-blur-sm border border-white/15 px-5 py-3.5 shadow-md">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]">
            Meet Emo
          </h2>
          <p className="mt-1 text-sm text-white/95 drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
            Ask Emo anything — science, math, coding, writing, everyday questions, or IoT builds.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Mascot Live Face Card */}
        <div className="lg:col-span-4 bg-white/92 backdrop-blur-md border border-white/60 rounded-2xl p-6 flex flex-col items-center text-center justify-between shadow-lg">
          <div className="w-full">
            <div className="mx-auto flex items-center justify-center py-2 animate-float-gentle">
              <EmoFace
                mood={mood}
                expression={selectedExpr ?? undefined}
                size="xl"
                interactive
                onReact={(expr) => setSelectedExpr(expr)}
              />
            </div>
            <h3 className="mt-2 font-display text-xl font-bold text-[#0F172A]">Emo</h3>
            <p className="mt-0.5 text-xs accent-text font-medium">{activeLabel}</p>
            <p className="mt-2 text-[11px] text-[#475569] leading-relaxed">
              Click Emo or pick an expression below—its glowing blue robot eyes follow you, blink, and react live.
            </p>

            {/* Interactive Expressions Grid */}
            <div className="mt-4 text-left">
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[11px] font-semibold text-[#0F172A]">Expressions</p>
                {selectedExpr && (
                  <button
                    type="button"
                    onClick={() => setSelectedExpr(null)}
                    className="text-[11px] font-medium accent-text hover:underline cursor-pointer"
                  >
                    Auto mood
                  </button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {EXPRESSIONS.map((item) => {
                  const isActive = (selectedExpr ?? mood) === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedExpr(item.id)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer truncate ${
                        isActive
                          ? 'accent-bg text-white shadow-xs'
                          : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="w-full pt-4 mt-4 border-t border-[#E2E8F0] space-y-2 text-left">
            <p className="text-xs font-semibold text-[#0F172A]">Try asking</p>
            {STARTERS.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onSendMessage(s)}
                disabled={loading}
                className="w-full text-left px-3 py-2 rounded-xl text-xs text-[#334155] bg-[#F1F5F9] hover:bg-[#E0F2FE] hover:text-[#0369A1] transition-colors cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Panel */}
        <div className="lg:col-span-8 bg-white/92 backdrop-blur-md border border-white/60 rounded-2xl flex flex-col h-[560px] shadow-lg">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex items-end gap-2.5 ${
                  m.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {m.role === 'emo' && (
                  <EmoFace mood={m.mood || 'happy'} size="xs" interactive={false} />
                )}
                <div
                  className={`max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'accent-bg-static text-white'
                      : 'bg-[#F1F5F9] text-[#0F172A]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2.5 text-xs text-[#475569]">
                <EmoFace mood="thinking" size="xs" interactive={false} />
                <span className="inline-flex items-center gap-1.5 bg-[#F1F5F9] px-3.5 py-2.5 rounded-2xl">
                  <Loader2 className="w-3.5 h-3.5 animate-spin accent-text" />
                  Emo is thinking…
                </span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-[#E2E8F0] flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Emo anything — science, math, coding, IoT, or ideas…"
              className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm text-[#0F172A] accent-focus focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl accent-bg text-white text-sm font-medium disabled:opacity-60 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
