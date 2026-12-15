// Lucian UX/UI Prompt #004 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#004
import React from 'react';
import './lucian.css';
import './lucian-004.css';

interface DownloadButtonProps {
  // fold: the bar closes into a circle with a check; done: it opens as `doneLabel`.
  state: 'idle' | 'run' | 'fold' | 'done';
  // 0..1
  progress: number;
  label: string;
  size: string;
  // Beside the percentage while downloading.
  detail: string;
  doneLabel: string;
  ariaLabel: string;
  // Starts the download, or stops the one running.
  onClick: () => void;
}

const DownloadButton: React.FC<DownloadButtonProps> = ({
  state,
  progress,
  label,
  size,
  detail,
  doneLabel,
  ariaLabel,
  onClick,
}) => (
  <div className='ux u004' data-state={state}>
    <button
      className='u004-btn'
      type='button'
      aria-label={ariaLabel}
      onClick={() => (state === 'idle' || state === 'run') && onClick()}
      style={{ '--p': progress.toFixed(4) } as React.CSSProperties}
    >
      <span className='u004-track' aria-hidden='true'>
        <span className='u004-bar' />
      </span>
      <span className='u004-idle' aria-hidden='true'>
        <span className='u004-arw'>
          <svg viewBox='0 0 24 24'>
            <g className='u004-a'>
              <path d='M12 4.5v11M7 11l5 5 5-5' />
            </g>
            <path d='M5 19.5h14' />
          </svg>
        </span>
        <b>{label}</b>
        <small>{size}</small>
      </span>
      <span className='u004-run' aria-hidden='true'>
        <b className='u004-pct'>{`${Math.floor(progress * 100)}%`}</b>
        <small>{detail}</small>
      </span>
      <span className='u004-ok' aria-hidden='true'>
        <i>
          <svg viewBox='0 0 16 16'>
            <path d='M3.5 8.4l3 3 6-6.4' />
          </svg>
        </i>
        <span>{doneLabel}</span>
      </span>
    </button>
    <span className='u004-live' aria-live='polite'>
      {state === 'done' ? doneLabel : ''}
    </span>
  </div>
);

export default DownloadButton;
