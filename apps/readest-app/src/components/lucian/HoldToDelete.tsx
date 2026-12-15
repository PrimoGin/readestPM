// Lucian UX/UI Prompt #003 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#003
import React, { useEffect, useRef, useState } from 'react';
import './lucian.css';
import './lucian-003.css';

const HOLD_MS = 1200;

interface HoldToDeleteProps {
  name: string;
  detail: string;
  label: string;
  onDelete: () => void;
}

// A file card and a button that has to be held down to delete the file.
const HoldToDelete: React.FC<HoldToDeleteProps> = ({ name, detail, label, onDelete }) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [gone, setGone] = useState(false);
  const onDeleteRef = useRef(onDelete);
  onDeleteRef.current = onDelete;

  useEffect(() => {
    const button = buttonRef.current;
    if (!button) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let filled = 0;
    let frame = 0;
    let last = 0;
    let holding = false;
    let finished = false;

    const fill = (value: number) => {
      filled = value;
      button.style.setProperty('--p', value.toFixed(4));
    };
    const tick = (now: number) => {
      const passed = now - (last || now);
      last = now;
      if (holding) fill(Math.min(1, filled + passed / HOLD_MS));
      else fill(Math.max(0, filled - passed / (HOLD_MS / 2.4)));
      button.style.setProperty('--shake', holding && filled > 0.55 && !calm ? 'running' : 'paused');
      if (filled >= 1 && holding) {
        finished = true;
        button.classList.remove('is-holding');
        setGone(true);
        onDeleteRef.current();
        return;
      }
      if (holding || filled > 0) frame = requestAnimationFrame(tick);
      else frame = last = 0;
    };
    const start = () => {
      if (finished) return;
      holding = true;
      button.classList.add('is-holding');
      if (!frame) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    };
    const stop = () => {
      holding = false;
      button.classList.remove('is-holding');
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      start();
    };
    const isPress = (event: KeyboardEvent) => event.key === ' ' || event.key === 'Enter';
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPress(event)) return;
      event.preventDefault();
      if (!event.repeat) start();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (isPress(event)) stop();
    };
    const prevent = (event: Event) => event.preventDefault();

    button.addEventListener('pointerdown', onPointerDown);
    button.addEventListener('pointerup', stop);
    button.addEventListener('pointercancel', stop);
    button.addEventListener('lostpointercapture', stop);
    button.addEventListener('contextmenu', prevent);
    button.addEventListener('keydown', onKeyDown);
    button.addEventListener('keyup', onKeyUp);
    button.addEventListener('blur', stop);
    button.addEventListener('click', prevent);
    // The listeners go with the button.
    return () => cancelAnimationFrame(frame);
  }, []);

  const trash = (
    <svg viewBox='0 0 24 24' aria-hidden='true'>
      <path d='M4.5 7h15M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7' />
    </svg>
  );

  return (
    <div className='ux u003'>
      <div className={gone ? 'u003-file is-gone' : 'u003-file'}>
        <span className='u003-ic' aria-hidden='true' />
        <span>
          <b>{name}</b>
          <small>{detail}</small>
        </span>
      </div>
      <div className='u003-row'>
        <button
          ref={buttonRef}
          className={gone ? 'u003-btn is-gone' : 'u003-btn'}
          type='button'
          aria-label={`${label}: ${name}`}
          tabIndex={gone ? -1 : undefined}
        >
          <span className='u003-lab'>
            {trash}
            {label}
          </span>
          <span className='u003-lab u003-fill' aria-hidden='true'>
            {trash}
            {label}
          </span>
        </button>
      </div>
    </div>
  );
};

export default HoldToDelete;
