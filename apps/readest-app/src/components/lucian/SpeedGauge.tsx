// Lucian UX/UI Prompt #277 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#277
import React, { useEffect, useId, useRef } from 'react';
import './lucian.css';
import './lucian-277.css';

const CX = 130;
const CY = 130;
const R = 100;
const VALUES = [0, 1, 2, 3, 4, 6, 8, 12];
const STEPS = VALUES.length - 1;

const point = (fraction: number, radius: number) => {
  const angle = ((-120 + 240 * fraction) * Math.PI) / 180;
  return [CX + radius * Math.sin(angle), CY - radius * Math.cos(angle)].map((n) => n.toFixed(1));
};

// Each section of the scale is as long as the next, whatever it spans.
const fractionOf = (value: number) => {
  for (let i = 0; i < STEPS; i++) {
    const [from, to] = [VALUES[i]!, VALUES[i + 1]!];
    if (value < to) return (i + Math.max(0, value - from) / (to - from)) / STEPS;
  }
  return 1;
};

const ARC = `M${point(0, R).join(' ')} A${R} ${R} 0 1 1 ${point(1, R).join(' ')}`;
const TILE_COLORS = ['#FACC15', '#22D3EE', '#EC4899', '#A78BFA', '#34D399'];

export interface SpeedGaugeTile {
  label: string;
  // Null until measured.
  value: string | null;
  active: boolean;
}

interface SpeedGaugeProps {
  state: 'idle' | 'run' | 'done';
  // Where the needle points.
  value: number;
  readout: string;
  caption: string;
  button: string;
  buttonLabel: string;
  tiles: SpeedGaugeTile[];
  onStart: () => void;
}

const SpeedGauge: React.FC<SpeedGaugeProps> = ({
  state,
  value,
  readout,
  caption,
  button,
  buttonLabel,
  tiles,
  onStart,
}) => {
  const gradient = useId();
  const needleRef = useRef<SVGGElement>(null);
  const arcRef = useRef<SVGPathElement>(null);
  const shownRef = useRef(0);

  useEffect(() => {
    const target = fractionOf(value);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const passed = Math.min(0.033, Math.max(0, (now - last) / 1000));
      last = now;
      const rest = target - shownRef.current;
      shownRef.current = calm ? target : shownRef.current + rest * Math.min(1, passed * 12);
      const shown = shownRef.current;
      needleRef.current?.setAttribute(
        'transform',
        `translate(${CX} ${CY}) rotate(${(-120 + 240 * shown).toFixed(2)})`,
      );
      arcRef.current?.setAttribute('stroke-dashoffset', (100 - shown * 100).toFixed(2));
      arcRef.current?.setAttribute('stroke-opacity', shown > 0.004 ? '1' : '0');
      if (Math.abs(target - shown) > 0.0005) frame = requestAnimationFrame(draw);
    };
    draw(last);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <div className={`ux u277 is-${state}${tiles.length > 3 ? ' has-rows' : ''}`}>
      <svg className='u277-sv' viewBox='0 0 260 210' aria-hidden='true'>
        <defs>
          <linearGradient id={gradient} x1='0' y1='0' x2='1' y2='0'>
            <stop offset='0' stopColor='#22D3EE' />
            <stop offset='1' stopColor='#6366F1' />
          </linearGradient>
        </defs>
        <path
          d={ARC}
          fill='none'
          stroke='rgba(255,255,255,.09)'
          strokeWidth='14'
          strokeLinecap='round'
        />
        <path
          ref={arcRef}
          d={ARC}
          fill='none'
          stroke={`url(#${gradient})`}
          strokeWidth='14'
          strokeLinecap='round'
          pathLength={100}
          strokeDasharray='100 200'
        />
        {VALUES.map((mark, i) => {
          const [x, y] = point(i / STEPS, 76);
          const [x1, y1] = point(i / STEPS, 88);
          const [x2, y2] = point(i / STEPS, 93);
          return (
            <g key={mark}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke='rgba(255,255,255,.3)'
                strokeWidth='1.5'
              />
              <text className='u277-tl' x={x} y={Number(y) + 3}>
                {mark}
              </text>
            </g>
          );
        })}
        <g className='u277-nd'>
          <g ref={needleRef}>
            <path d='M-3.4 0 L0 -88 L3.4 0 Z' fill='#fff' />
            <circle r='9' fill='#fff' />
            <circle r='4' fill='#1E2450' />
          </g>
        </g>
      </svg>
      <div className='u277-ro' aria-live='polite'>
        <div className='u277-num'>{readout}</div>
        <div className='u277-ph'>{caption}</div>
      </div>
      <button type='button' className='u277-go' aria-label={buttonLabel} onClick={onStart}>
        {button}
      </button>
      <div className='u277-ts'>
        {tiles.map((tile, i) => (
          <div
            key={tile.label}
            className={tile.active ? 'u277-t is-act' : 'u277-t'}
            style={{ '--c': TILE_COLORS[i % TILE_COLORS.length] } as React.CSSProperties}
          >
            <span>
              <i />
              {tile.label}
            </span>
            <b>{tile.value ?? '–'}</b>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SpeedGauge;
