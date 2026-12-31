import { useEffect, useState, type CSSProperties } from 'react';
import { EmoFace } from './EmoFace';

interface SplashAndLoaderProps {
  onComplete: () => void;
}

const POPPER_BURST = [
  { px: '-150px', py: '-140px', rot: '-26deg', delay: '0.05s', size: '30px', emoji: '🎉' },
  { px: '155px', py: '-130px', rot: '22deg', delay: '0.1s', size: '32px', emoji: '🎉' },
  { px: '-210px', py: '-55px', rot: '-42deg', delay: '0.15s', size: '24px', emoji: '✨' },
  { px: '215px', py: '-45px', rot: '38deg', delay: '0.18s', size: '24px', emoji: '💧' },
  { px: '-95px', py: '-200px', rot: '14deg', delay: '0.2s', size: '26px', emoji: '🫧' },
  { px: '105px', py: '-190px', rot: '-18deg', delay: '0.22s', size: '26px', emoji: '🫧' },
  { px: '-140px', py: '95px', rot: '-30deg', delay: '0.12s', size: '22px', emoji: '🎉' },
  { px: '145px', py: '90px', rot: '34deg', delay: '0.14s', size: '22px', emoji: '🎉' },
];

const LOADING_STAGES = [
  'Diving into the coral reef…',
  'Waking up Emo’s eyes…',
  'Preparing your command panel…',
  'Connecting live verification & push…',
];

export function SplashAndLoader({ onComplete }: SplashAndLoaderProps) {
  const [phase, setPhase] = useState<'splash' | 'loading' | 'exit'>('splash');
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase('loading'), 1450);
    return () => window.clearTimeout(t1);
  }, []);

  useEffect(() => {
    if (phase !== 'loading') return;
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          window.clearInterval(interval);
          setPhase('exit');
          window.setTimeout(onComplete, 320);
          return 100;
        }
        return Math.min(100, prev + 8);
      });
    }, 95);
    return () => window.clearInterval(interval);
  }, [phase, onComplete]);

  const stageIndex = Math.min(
    LOADING_STAGES.length - 1,
    Math.floor((progress / 100) * LOADING_STAGES.length)
  );

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#02192C]/35 backdrop-blur-[2px] transition-opacity duration-300 ${
        phase === 'exit' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative z-10 flex flex-col items-center px-6 text-center max-w-md w-full">
        {phase === 'splash' ? (
          <div className="relative flex flex-col items-center justify-center">
            {POPPER_BURST.map((p, i) => {
              const style: CSSProperties = {
                '--px': p.px,
                '--py': p.py,
                '--prot': p.rot,
                '--pdelay': p.delay,
                fontSize: p.size,
              } as CSSProperties;
              return (
                <span key={i} className="popper-particle select-none" style={style}>
                  {p.emoji}
                </span>
              );
            })}

            <div className="animate-splash-popper text-7xl sm:text-8xl mb-5 select-none drop-shadow-lg">
              🎉
            </div>
            <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.5)]">
              forge
            </h1>
            <p className="mt-2 text-xs font-medium tracking-wide text-sky-100/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
              made by Akash Solutions
            </p>
            <p className="mt-2.5 text-base text-white/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
              Wireless command panels for Arduino &amp; ESP IoT projects.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center w-full animate-pop-in bg-[#041A2B]/55 backdrop-blur-md border border-white/25 rounded-3xl p-8 shadow-2xl">
            <div className="relative mb-6 animate-float-gentle">
              <EmoFace
                mood={progress > 75 ? 'celebrating' : 'happy'}
                size="lg"
              />
            </div>

            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              forge
            </h2>
            <p className="mt-1 text-xs font-medium text-sky-100/80">
              made by Akash Solutions
            </p>
            <p className="mt-2 text-sm text-sky-100 min-h-[20px]">
              {LOADING_STAGES[stageIndex]}
            </p>

            <div className="mt-6 w-full max-w-xs">
              <div className="h-2.5 w-full rounded-full bg-white/20 overflow-hidden border border-white/30">
                <div
                  className="h-full rounded-full transition-all duration-150 animate-shimmer"
                  style={{
                    width: `${progress}%`,
                    backgroundImage: 'linear-gradient(90deg, var(--accent-bright), var(--accent))',
                  }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-sky-100/90 tabular-nums">
                <span>Loading workspace</span>
                <span className="font-mono font-medium accent-bright-text">{progress}%</span>
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onComplete}
          className="mt-8 px-4 py-1.5 rounded-full bg-black/30 backdrop-blur-sm text-xs font-medium text-white/90 hover:text-white hover:bg-black/45 transition-colors cursor-pointer"
        >
          Skip intro
        </button>
      </div>
    </div>
  );
}
