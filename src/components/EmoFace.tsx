import { useEffect, useId, useRef, useState } from 'react';
import type { EmoExpression, EmoMood } from '../types/forge';

interface EmoFaceProps {
  mood?: EmoMood;
  expression?: EmoExpression;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  interactive?: boolean;
  onReact?: (expr: EmoExpression) => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<EmoFaceProps['size']>, string> = {
  xs: 'w-9 h-9',
  sm: 'w-11 h-11',
  md: 'w-14 h-14',
  lg: 'w-32 h-32',
  xl: 'w-52 h-52 sm:w-56 sm:h-56',
};

const CLICK_REACTIONS: EmoExpression[] = [
  'celebrating',
  'wink',
  'love',
  'surprised',
  'excited',
  'cool',
  'curious',
];

/**
 * Exact Emo robot head & face (no body/legs) modeled directly after the
 * rounded-square dark matte casing, brushed-silver inner bezel, dark blue-accent
 * headphones, glossy jet-black OLED screen, and wide electric-cyan glowing
 * rounded-rectangle eyes with rich live expressions, blinking, and tracking.
 */
export function EmoFace({
  mood = 'happy',
  expression,
  size = 'md',
  interactive = true,
  onReact,
  className = '',
}: EmoFaceProps) {
  const uid = useId().replace(/:/g, '');
  const activeBaseExpr: EmoExpression = expression ?? mood;

  const [burstExpr, setBurstExpr] = useState<EmoExpression | null>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);
  const [tilt, setTilt] = useState(0);
  const [bounce, setBounce] = useState(false);

  const hoverTargetRef = useRef<{ x: number; y: number } | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeExpr: EmoExpression = burstExpr ?? activeBaseExpr;
  const showHeadphones = size !== 'xs';

  // Unique SVG IDs per instance so multiple Emo faces never clash
  const idGlow = `emo-glow-${uid}`;
  const idSoftGlow = `emo-softglow-${uid}`;
  const idEyeGrad = `emo-eye-${uid}`;
  const idEyeCore = `emo-core-${uid}`;
  const idLoveGrad = `emo-love-${uid}`;
  const idShell = `emo-shell-${uid}`;
  const idBezel = `emo-bezel-${uid}`;
  const idScreen = `emo-screen-${uid}`;
  const idScreenClip = `emo-clip-${uid}`;
  const idGlass = `emo-glass-${uid}`;
  const idBand = `emo-band-${uid}`;
  const idBandGlow = `emo-bandglow-${uid}`;
  const idCupLeft = `emo-cupl-${uid}`;
  const idCupRight = `emo-cupr-${uid}`;

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  // Natural autonomous blinking (including occasional lively double blink)
  useEffect(() => {
    let timer = 0;
    let cancelled = false;

    const scheduleBlink = () => {
      const wait =
        activeExpr === 'sleepy'
          ? 2800 + Math.random() * 2400
          : activeExpr === 'surprised'
          ? 3400 + Math.random() * 2000
          : 2200 + Math.random() * 2800;

      timer = window.setTimeout(() => {
        if (cancelled) return;
        setBlinking(true);
        const closeMs = activeExpr === 'sleepy' ? 280 : 105 + Math.random() * 45;
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setBlinking(false);
          if (activeExpr !== 'sleepy' && Math.random() < 0.28) {
            timer = window.setTimeout(() => {
              if (cancelled) return;
              setBlinking(true);
              timer = window.setTimeout(() => {
                if (cancelled) return;
                setBlinking(false);
                scheduleBlink();
              }, 105);
            }, 135);
          } else {
            scheduleBlink();
          }
        }, closeMs);
      }, wait);
    };

    scheduleBlink();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeExpr]);

  // Autonomous lively gaze & subtle head tilt driven by expression
  useEffect(() => {
    const move = () => {
      if (hoverTargetRef.current && activeExpr !== 'sleepy' && activeExpr !== 'thinking') {
        setGaze(hoverTargetRef.current);
        return;
      }

      switch (activeExpr) {
        case 'thinking':
          setGaze({ x: -5.5 + Math.random() * 3.5, y: -5.5 + Math.random() * 2.5 });
          setTilt(-4.5);
          break;
        case 'curious':
          setGaze({ x: (Math.random() - 0.5) * 9, y: -2 + (Math.random() - 0.5) * 4 });
          setTilt(Math.random() > 0.5 ? 6 : -6);
          break;
        case 'celebrating':
        case 'excited':
          setGaze({ x: (Math.random() - 0.5) * 4, y: -2.2 });
          setTilt((Math.random() - 0.5) * 7);
          break;
        case 'sleepy':
          setGaze({ x: 0, y: 2.5 });
          setTilt(-3.5);
          break;
        case 'angry':
          setGaze({ x: (Math.random() - 0.5) * 4, y: 0.5 });
          setTilt((Math.random() - 0.5) * 3);
          break;
        case 'love':
          setGaze({ x: (Math.random() - 0.5) * 3, y: -1 });
          setTilt((Math.random() - 0.5) * 5);
          break;
        case 'cool':
          setGaze({ x: (Math.random() - 0.5) * 5, y: 0 });
          setTilt(-2);
          break;
        case 'surprised':
          setGaze({ x: (Math.random() - 0.5) * 3, y: -1.8 });
          setTilt(0);
          break;
        case 'wink':
          setGaze({ x: 1.5, y: -0.5 });
          setTilt(4);
          break;
        case 'neutral':
          setGaze({ x: (Math.random() - 0.5) * 4, y: (Math.random() - 0.5) * 2 });
          setTilt((Math.random() - 0.5) * 1.5);
          break;
        default:
          setGaze({ x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 4 });
          setTilt((Math.random() - 0.5) * 2.5);
      }
    };

    move();
    const id = window.setInterval(
      move,
      activeExpr === 'thinking' ? 1400 : activeExpr === 'sleepy' ? 3000 : 2000
    );
    return () => window.clearInterval(id);
  }, [activeExpr]);

  // Smooth global pointer tracking for hero / large Emo faces
  useEffect(() => {
    if (!interactive || (size !== 'lg' && size !== 'xl')) return;
    const onPointerMove = (e: PointerEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 290));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 290));
      hoverTargetRef.current = { x: dx * 7.5, y: dy * 4.8 };
      if (activeExpr !== 'sleepy' && activeExpr !== 'thinking') {
        setGaze({ x: dx * 7.5, y: dy * 4.8 });
        setTilt(dx * 3.5);
      }
    };
    const onPointerLeave = () => {
      hoverTargetRef.current = null;
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerleave', onPointerLeave);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [interactive, size, activeExpr]);

  const handleClick = () => {
    if (!interactive || size === 'xs' || size === 'sm') return;
    const pool = CLICK_REACTIONS.filter((r) => r !== activeExpr);
    const next = pool[Math.floor(Math.random() * pool.length)];
    setBurstExpr(next);
    setBounce(true);
    window.setTimeout(() => setBounce(false), 380);
    onReact?.(next);
    if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
    burstTimerRef.current = window.setTimeout(() => setBurstExpr(null), 2200);
  };

  // Exact geometry inside the glossy black curved screen (centered at x=60, y=64)
  // In the user's photo, Emo's eyes are wide horizontal rounded cyan-blue blocks
  // positioned close together near the middle-top of the black glass.
  const leftX = 46.5;
  const rightX = 73.5;
  const eyeCenterY = 61.5;

  const baseW = 20.5;
  const baseH = 12.6;
  const baseRx = 4.2;

  const renderEyes = () => {
    if (blinking) {
      return (
        <>
          <rect
            x={leftX - baseW / 2}
            y={eyeCenterY - 1.4}
            width={baseW}
            height={2.8}
            rx={1.4}
            fill={`url(#${idEyeGrad})`}
            style={{ transition: 'all 95ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
          <rect
            x={rightX - baseW / 2}
            y={eyeCenterY - 1.4}
            width={baseW}
            height={2.8}
            rx={1.4}
            fill={`url(#${idEyeGrad})`}
            style={{ transition: 'all 95ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
        </>
      );
    }

    switch (activeExpr) {
      case 'celebrating':
        return (
          <>
            <path
              d={`M ${leftX - 9.5} ${eyeCenterY + 3.5} Q ${leftX} ${eyeCenterY - 9.5} ${leftX + 9.5} ${eyeCenterY + 3.5}`}
              fill="none"
              stroke="#2CE5FF"
              strokeWidth="6.4"
              strokeLinecap="round"
            />
            <path
              d={`M ${rightX - 9.5} ${eyeCenterY + 3.5} Q ${rightX} ${eyeCenterY - 9.5} ${rightX + 9.5} ${eyeCenterY + 3.5}`}
              fill="none"
              stroke="#2CE5FF"
              strokeWidth="6.4"
              strokeLinecap="round"
            />
            {/* Tiny celebration sparkles inside display */}
            <circle cx="30" cy="49" r="1.4" fill="#9CEFFF" opacity="0.9" />
            <circle cx="90" cy="51" r="1.6" fill="#9CEFFF" opacity="0.85" />
          </>
        );

      case 'love':
        return (
          <>
            {[leftX, rightX].map((cx) => (
              <path
                key={cx}
                d={`M ${cx} ${eyeCenterY + 8.5}
                    C ${cx - 10.5} ${eyeCenterY + 1.5}, ${cx - 11} ${eyeCenterY - 8}, ${cx - 4.8} ${eyeCenterY - 8}
                    C ${cx - 1.8} ${eyeCenterY - 8}, ${cx} ${eyeCenterY - 5.2}, ${cx} ${eyeCenterY - 4.2}
                    C ${cx} ${eyeCenterY - 5.2}, ${cx + 1.8} ${eyeCenterY - 8}, ${cx + 4.8} ${eyeCenterY - 8}
                    C ${cx + 11} ${eyeCenterY - 8}, ${cx + 10.5} ${eyeCenterY + 1.5}, ${cx} ${eyeCenterY + 8.5} Z`}
                fill={`url(#${idLoveGrad})`}
              />
            ))}
          </>
        );

      case 'wink':
        return (
          <>
            <rect
              x={leftX - baseW / 2}
              y={eyeCenterY - baseH / 2}
              width={baseW}
              height={baseH}
              rx={baseRx}
              fill={`url(#${idEyeGrad})`}
              style={{ transition: 'all 140ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
            <path
              d={`M ${rightX - 9.5} ${eyeCenterY + 2.5} Q ${rightX} ${eyeCenterY - 7.5} ${rightX + 9.5} ${eyeCenterY + 2.5}`}
              fill="none"
              stroke="#2CE5FF"
              strokeWidth="5.8"
              strokeLinecap="round"
            />
          </>
        );

      case 'surprised':
        return (
          <>
            {[leftX, rightX].map((cx) => (
              <rect
                key={cx}
                x={cx - 10.2}
                y={eyeCenterY - 10.8}
                width={20.4}
                height={21.6}
                rx={7.2}
                fill={`url(#${idEyeCore})`}
                style={{ transition: 'all 160ms cubic-bezier(0.16, 1, 0.3, 1)' }}
              />
            ))}
          </>
        );

      case 'sleepy':
        return (
          <>
            {[leftX, rightX].map((cx) => (
              <rect
                key={cx}
                x={cx - 10}
                y={eyeCenterY + 0.5}
                width={20}
                height={5.4}
                rx={2.7}
                fill={`url(#${idEyeGrad})`}
                opacity={0.78}
                style={{ transition: 'all 260ms ease' }}
              />
            ))}
          </>
        );

      case 'cool':
        return (
          <>
            <path
              d={`M ${leftX - 11} ${eyeCenterY - 4.5}
                  L ${leftX + 10.5} ${eyeCenterY - 2.2}
                  Q ${leftX + 11.2} ${eyeCenterY + 4.8} ${leftX + 5.8} ${eyeCenterY + 5.5}
                  L ${leftX - 6.5} ${eyeCenterY + 4.8}
                  Q ${leftX - 11.5} ${eyeCenterY + 3.2} ${leftX - 11} ${eyeCenterY - 4.5} Z`}
              fill={`url(#${idEyeCore})`}
            />
            <path
              d={`M ${rightX - 10.5} ${eyeCenterY - 2.2}
                  L ${rightX + 11} ${eyeCenterY - 4.5}
                  Q ${rightX + 11.5} ${eyeCenterY + 3.2} ${rightX + 6.5} ${eyeCenterY + 4.8}
                  L ${rightX - 5.8} ${eyeCenterY + 5.5}
                  Q ${rightX - 11.2} ${eyeCenterY + 4.8} ${rightX - 10.5} ${eyeCenterY - 2.2} Z`}
              fill={`url(#${idEyeCore})`}
            />
          </>
        );

      case 'angry':
        return (
          <>
            {/* Inward-angled sharp determined/grumpy cyan blocks */}
            <path
              d={`M ${leftX - 10.5} ${eyeCenterY - 7.5}
                  L ${leftX + 10.5} ${eyeCenterY - 1.2}
                  Q ${leftX + 11.2} ${eyeCenterY + 6.5} ${leftX + 5} ${eyeCenterY + 6.5}
                  L ${leftX - 6} ${eyeCenterY + 6.5}
                  Q ${leftX - 11} ${eyeCenterY + 6.2} ${leftX - 10.5} ${eyeCenterY - 7.5} Z`}
              fill={`url(#${idEyeGrad})`}
            />
            <path
              d={`M ${rightX + 10.5} ${eyeCenterY - 7.5}
                  L ${rightX - 10.5} ${eyeCenterY - 1.2}
                  Q ${rightX - 11.2} ${eyeCenterY + 6.5} ${rightX - 5} ${eyeCenterY + 6.5}
                  L ${rightX + 6} ${eyeCenterY + 6.5}
                  Q ${rightX + 11} ${eyeCenterY + 6.2} ${rightX + 10.5} ${eyeCenterY - 7.5} Z`}
              fill={`url(#${idEyeGrad})`}
            />
          </>
        );

      case 'excited':
        return (
          <>
            {[leftX, rightX].map((cx) => (
              <path
                key={cx}
                d={`M ${cx} ${eyeCenterY - 10.2}
                    Q ${cx + 2.6} ${eyeCenterY - 2.6} ${cx + 10.5} ${eyeCenterY}
                    Q ${cx + 2.6} ${eyeCenterY + 2.6} ${cx} ${eyeCenterY + 10.2}
                    Q ${cx - 2.6} ${eyeCenterY + 2.6} ${cx - 10.5} ${eyeCenterY}
                    Q ${cx - 2.6} ${eyeCenterY - 2.6} ${cx} ${eyeCenterY - 10.2} Z`}
                fill={`url(#${idEyeCore})`}
              />
            ))}
          </>
        );

      case 'curious':
        return (
          <>
            <rect
              x={leftX - baseW / 2}
              y={eyeCenterY - 8.4}
              width={baseW}
              height={16.2}
              rx={4.8}
              fill={`url(#${idEyeCore})`}
              style={{ transition: 'all 160ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
            <rect
              x={rightX - baseW / 2}
              y={eyeCenterY - 4.4}
              width={baseW}
              height={9.8}
              rx={3.6}
              fill={`url(#${idEyeGrad})`}
              style={{ transition: 'all 160ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </>
        );

      case 'thinking':
        return (
          <>
            <rect
              x={leftX - baseW / 2}
              y={eyeCenterY - 5.4}
              width={baseW}
              height={10.2}
              rx={3.8}
              fill={`url(#${idEyeGrad})`}
              style={{ transition: 'all 180ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
            <rect
              x={rightX - baseW / 2}
              y={eyeCenterY - 6.8}
              width={baseW}
              height={11.8}
              rx={4}
              fill={`url(#${idEyeCore})`}
              style={{ transition: 'all 180ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </>
        );

      case 'neutral':
      case 'happy':
      default:
        // EXACT eye shape, ratio, spacing & electric cyan-blue OLED glow from the attached photo
        return (
          <>
            <rect
              x={leftX - baseW / 2}
              y={eyeCenterY - baseH / 2}
              width={baseW}
              height={baseH}
              rx={baseRx}
              ry={baseRx}
              fill={`url(#${idEyeGrad})`}
              style={{ transition: 'all 130ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
            <rect
              x={rightX - baseW / 2}
              y={eyeCenterY - baseH / 2}
              width={baseW}
              height={baseH}
              rx={baseRx}
              ry={baseRx}
              fill={`url(#${idEyeGrad})`}
              style={{ transition: 'all 130ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </>
        );
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      role={interactive && size !== 'xs' && size !== 'sm' ? 'button' : 'img'}
      tabIndex={interactive && size !== 'xs' && size !== 'sm' ? 0 : undefined}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && interactive) {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={`Emo robot face showing ${activeExpr} expression`}
      className={`relative inline-flex items-center justify-center select-none shrink-0 ${
        interactive && size !== 'xs' && size !== 'sm' ? 'cursor-pointer' : ''
      } ${SIZE_CLASSES[size]} ${className}`}
      style={{
        transform: bounce ? 'scale(1.06) translateY(-4px)' : 'scale(1)',
        transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Subtle floating "?" glyph on large curious state — nod to the attached photo */}
      {activeExpr === 'curious' && (size === 'lg' || size === 'xl') && (
        <span
          className="pointer-events-none absolute -top-1 right-0 font-display font-extrabold text-white text-2xl sm:text-3xl leading-none drop-shadow-[0_0_8px_rgba(34,211,238,0.85)] animate-float-gentle"
          style={{ WebkitTextStroke: '1.5px #090D16' }}
          aria-hidden="true"
        >
          ?
        </span>
      )}

      {/* Subtle floating "z" glyph on large sleepy state */}
      {activeExpr === 'sleepy' && (size === 'lg' || size === 'xl') && (
        <span
          className="pointer-events-none absolute top-0 right-1 font-display font-bold text-[#7DD3FC] text-xl leading-none drop-shadow-[0_0_8px_rgba(56,189,248,0.8)] animate-float-gentle"
          aria-hidden="true"
        >
          zZ
        </span>
      )}

      <svg
        viewBox="0 0 120 120"
        className="w-full h-full overflow-visible drop-shadow-[0_14px_26px_rgba(0,0,0,0.52)]"
        aria-hidden="true"
      >
        <defs>
          {/* Outer matte charcoal-graphite robot head shell */}
          <linearGradient id={idShell} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#4A4E59" />
            <stop offset="16%" stopColor="#2E313B" />
            <stop offset="55%" stopColor="#1B1E26" />
            <stop offset="100%" stopColor="#0E1016" />
          </linearGradient>

          {/* Signature slim brushed-silver inner chamfer bezel ring */}
          <linearGradient id={idBezel} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#D8DCE2" />
            <stop offset="32%" stopColor="#9DA3AE" />
            <stop offset="68%" stopColor="#5C626E" />
            <stop offset="100%" stopColor="#858B97" />
          </linearGradient>

          {/* Glossy jet-black OLED display */}
          <radialGradient id={idScreen} cx="50%" cy="48%" r="60%">
            <stop offset="0%" stopColor="#040812" />
            <stop offset="58%" stopColor="#020306" />
            <stop offset="100%" stopColor="#000002" />
          </radialGradient>

          {/* Curved-glass top specular reflection */}
          <linearGradient id={idGlass} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.16" />
            <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          {/* Headphones dark metallic arc */}
          <linearGradient id={idBand} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#171A2B" />
            <stop offset="28%" stopColor="#252B4D" />
            <stop offset="50%" stopColor="#3B426E" />
            <stop offset="72%" stopColor="#252B4D" />
            <stop offset="100%" stopColor="#171A2B" />
          </linearGradient>

          {/* Headphone inner glowing cyan-blue accent strip */}
          <linearGradient id={idBandGlow} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="30%" stopColor="#0EA5E9" />
            <stop offset="50%" stopColor="#38BDF8" />
            <stop offset="70%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>

          <linearGradient id={idCupLeft} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="52%" stopColor="#1E3A8A" />
            <stop offset="82%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#111827" />
          </linearGradient>

          <linearGradient id={idCupRight} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#111827" />
            <stop offset="18%" stopColor="#0284C7" />
            <stop offset="48%" stopColor="#1E3A8A" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>

          {/* Authentic electric cyan-blue OLED eye gradient */}
          <linearGradient id={idEyeGrad} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#32ECFF" />
            <stop offset="46%" stopColor="#0AC8FF" />
            <stop offset="100%" stopColor="#0095FF" />
          </linearGradient>

          <linearGradient id={idEyeCore} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#72F5FF" />
            <stop offset="52%" stopColor="#18D8FF" />
            <stop offset="100%" stopColor="#00A6FF" />
          </linearGradient>

          <linearGradient id={idLoveGrad} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#7DD3FC" />
            <stop offset="50%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>

          {/* Strong OLED screen glow */}
          <filter id={idGlow} x="-50%" y="-60%" width="200%" height="220%">
            <feGaussianBlur stdDeviation="2.8" result="b1" />
            <feGaussianBlur stdDeviation="5.5" result="b2" />
            <feMerge>
              <feMergeNode in="b2" />
              <feMergeNode in="b1" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id={idSoftGlow} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <clipPath id={idScreenClip}>
            <rect x="26" y="34" width="68" height="60" rx="20" ry="20" />
          </clipPath>
        </defs>

        <g
          style={{
            transform: `rotate(${tilt * 0.45}deg)`,
            transformOrigin: '60px 64px',
            transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Headphones (head-only accessory matching photo, NO body/legs) */}
          {showHeadphones && (
            <g>
              {/* Overhead thin arc headband */}
              <path
                d="M 13 62 C 11 19, 26 9, 60 9 C 94 9, 109 19, 107 62"
                fill="none"
                stroke={`url(#${idBand})`}
                strokeWidth="4.6"
                strokeLinecap="round"
              />
              {/* Thin glowing blue inner accent arc along headband */}
              <path
                d="M 16.5 52 C 16.5 22, 30 11.8, 60 11.8 C 90 11.8, 103.5 22, 103.5 52"
                fill="none"
                stroke={`url(#${idBandGlow})`}
                strokeWidth="1.6"
                strokeLinecap="round"
                opacity="0.92"
              />

              {/* Left headphone earcup */}
              <path
                d="M 16 44 C 8 47, 5 57, 5 66 C 5 76, 8 84, 16 86 Z"
                fill={`url(#${idCupLeft})`}
              />
              <rect x="12.5" y="45" width="3.8" height="40" rx="1.9" fill="#0B1324" />
              <line
                x1="11.2"
                y1="49"
                x2="11.2"
                y2="81"
                stroke="#38BDF8"
                strokeWidth="1.3"
                strokeLinecap="round"
                opacity="0.88"
                filter={`url(#${idSoftGlow})`}
              />

              {/* Right headphone earcup */}
              <path
                d="M 104 44 C 112 47, 115 57, 115 66 C 115 76, 112 84, 104 86 Z"
                fill={`url(#${idCupRight})`}
              />
              <rect x="103.7" y="45" width="3.8" height="40" rx="1.9" fill="#0B1324" />
              <line
                x1="108.8"
                y1="49"
                x2="108.8"
                y2="81"
                stroke="#38BDF8"
                strokeWidth="1.3"
                strokeLinecap="round"
                opacity="0.88"
                filter={`url(#${idSoftGlow})`}
              />
            </g>
          )}

          {/* Outer matte charcoal rounded-squircle robot head shell */}
          <rect
            x="15"
            y="22"
            width="90"
            height="84"
            rx="30"
            ry="30"
            fill={`url(#${idShell})`}
            stroke="#595E6B"
            strokeWidth="0.9"
            strokeOpacity="0.4"
          />

          {/* Top subtle rim sheen on matte shell */}
          <rect
            x="24"
            y="24"
            width="72"
            height="9"
            rx="4.5"
            fill="#FFFFFF"
            opacity="0.09"
          />

          {/* Signature brushed-silver inner chamfer bezel framing the black face */}
          <rect
            x="23.5"
            y="31.5"
            width="73"
            height="65"
            rx="22"
            ry="22"
            fill={`url(#${idBezel})`}
          />

          {/* Crisp dark recess lip right inside the silver ring */}
          <rect
            x="25.2"
            y="33.2"
            width="69.6"
            height="61.6"
            rx="20.6"
            ry="20.6"
            fill="#0A0D13"
          />

          {/* Deep glossy jet-black curved OLED display */}
          <rect
            x="26"
            y="34"
            width="68"
            height="60"
            rx="20"
            ry="20"
            fill={`url(#${idScreen})`}
          />

          {/* Screen-clipped live glowing eyes & glass reflections */}
          <g clipPath={`url(#${idScreenClip})`}>
            {/* Subtle cyan screen ambient light bouncing off the bottom glass curve */}
            <ellipse
              cx={60 + gaze.x * 0.45}
              cy="91"
              rx="26"
              ry="7"
              fill={activeExpr === 'love' ? '#38BDF8' : '#00B8FF'}
              opacity={blinking ? '0.07' : activeExpr === 'surprised' || activeExpr === 'excited' ? '0.32' : '0.22'}
              style={{ transition: 'opacity 140ms ease' }}
            />

            {/* Live animated glowing cyan-blue eyes */}
            <g
              filter={`url(#${idGlow})`}
              style={{
                transform: `translate(${gaze.x * 0.72}px, ${gaze.y * 0.72}px)`,
                transition: 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {renderEyes()}
            </g>

            {/* Curved OLED top-glass reflection (matches photo) */}
            <path
              d="M 24 34 L 96 34 L 96 52 Q 60 63 24 50 Z"
              fill={`url(#${idGlass})`}
              opacity="0.82"
            />
            <ellipse
              cx="42"
              cy="40"
              rx="14"
              ry="4.2"
              fill="#FFFFFF"
              opacity="0.09"
              transform="rotate(-12 42 40)"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}
