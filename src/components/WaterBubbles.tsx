import type { CSSProperties } from 'react';

interface WaterBubblesProps {
  enabled?: boolean;
  density?: 'ambient' | 'dense';
}

const BUBBLES = [
  { left: '4%', size: 42, duration: '15s', delay: '0s', drift: '28px', opacity: 0.46 },
  { left: '12%', size: 18, duration: '11s', delay: '2s', drift: '-18px', opacity: 0.5 },
  { left: '21%', size: 64, duration: '19s', delay: '4s', drift: '32px', opacity: 0.3 },
  { left: '30%', size: 24, duration: '13s', delay: '1s', drift: '-22px', opacity: 0.44 },
  { left: '40%', size: 36, duration: '16s', delay: '6s', drift: '26px', opacity: 0.36 },
  { left: '52%', size: 20, duration: '12s', delay: '3s', drift: '-16px', opacity: 0.48 },
  { left: '61%', size: 54, duration: '18s', delay: '5s', drift: '30px', opacity: 0.28 },
  { left: '72%', size: 28, duration: '14s', delay: '0.5s', drift: '-26px', opacity: 0.42 },
  { left: '81%', size: 46, duration: '17s', delay: '7s', drift: '20px', opacity: 0.34 },
  { left: '90%', size: 22, duration: '11.5s', delay: '2.5s', drift: '-20px', opacity: 0.48 },
  { left: '95%', size: 58, duration: '21s', delay: '4.5s', drift: '-28px', opacity: 0.24 },
];

const EXTRA_BUBBLES = [
  { left: '8%', size: 30, duration: '9s', delay: '0.4s', drift: '18px', opacity: 0.6 },
  { left: '26%', size: 48, duration: '10s', delay: '1.2s', drift: '-24px', opacity: 0.55 },
  { left: '47%', size: 26, duration: '8.5s', delay: '0.2s', drift: '22px', opacity: 0.62 },
  { left: '66%', size: 40, duration: '9.5s', delay: '1.6s', drift: '-18px', opacity: 0.56 },
  { left: '85%', size: 34, duration: '8.8s', delay: '0.8s', drift: '24px', opacity: 0.58 },
];

export function WaterBubbles({ enabled = true, density = 'ambient' }: WaterBubblesProps) {
  if (!enabled) return null;
  const items = density === 'dense' ? [...BUBBLES, ...EXTRA_BUBBLES] : BUBBLES;

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      aria-hidden="true"
    >
      {items.map((b, idx) => {
        const style: CSSProperties = {
          left: b.left,
          bottom: '-80px',
          width: `${b.size}px`,
          height: `${b.size}px`,
          '--bubble-duration': b.duration,
          '--bubble-delay': b.delay,
          '--bubble-drift': b.drift,
          '--bubble-opacity': b.opacity,
        } as CSSProperties;
        return <span key={idx} className="water-bubble" style={style} />;
      })}
    </div>
  );
}
