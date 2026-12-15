// Lucian UX/UI Prompt #416 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#416
import React, { useLayoutEffect, useRef } from 'react';
import './lucian.css';
import './lucian-416.css';

interface SegmentedTabsProps<T extends string> {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

// The thumb stretches from its leading edge, then its trailing edge catches up.
const SegmentedTabs = <T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedTabsProps<T>) => {
  const listRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const shownRef = useRef(-1);
  const current = options.findIndex((option) => option.value === value);

  useLayoutEffect(() => {
    const list = listRef.current;
    const thumb = thumbRef.current;
    if (!list || !thumb) return;
    const place = () => {
      const tab = list.querySelectorAll<HTMLElement>('.u416-tab')[current];
      if (!tab) return;
      thumb.style.setProperty('--l', `${tab.offsetLeft}px`);
      thumb.style.setProperty('--r', `${list.clientWidth - tab.offsetLeft - tab.offsetWidth}px`);
    };
    const forward = current > shownRef.current;
    if (shownRef.current < 0) thumb.style.transition = 'none';
    thumb.style.setProperty('--tl', forward ? '.62s' : '.38s');
    thumb.style.setProperty('--tr', forward ? '.38s' : '.62s');
    place();
    if (shownRef.current < 0) {
      void thumb.offsetWidth;
      thumb.style.transition = '';
    }
    shownRef.current = current;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(place);
    observer.observe(list);
    return () => observer.disconnect();
  }, [current, options.length]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const count = options.length;
    const next = {
      ArrowRight: (current + 1) % count,
      ArrowLeft: (current + count - 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(options[next]!.value);
    listRef.current?.querySelectorAll<HTMLElement>('.u416-tab')[next]?.focus();
  };

  return (
    <div className='ux u416'>
      <div
        ref={listRef}
        className='u416-tl'
        role='radiogroup'
        aria-label={label}
        onKeyDown={handleKeyDown}
      >
        <span ref={thumbRef} className='u416-th' aria-hidden='true' />
        {options.map((option) => (
          <button
            key={option.value}
            className='u416-tab'
            type='button'
            role='radio'
            aria-checked={option.value === value}
            tabIndex={option.value === value ? 0 : -1}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
};

export default SegmentedTabs;
