import clsx from 'clsx';
import React from 'react';
import './pm.css';

// Small parts shared by readestPM's screens.

export const Switch: React.FC<{
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <button
    type='button'
    role='switch'
    className='pm-switch'
    aria-label={label}
    aria-checked={checked}
    onClick={() => onChange(!checked)}
  >
    <i />
  </button>
);

export const SwitchRow: React.FC<{
  label: string;
  detail?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}> = ({ label, detail, checked, onChange }) => (
  <div className='pm-row py-2'>
    <div className='min-w-0 flex-1'>
      <span className='block font-semibold'>{label}</span>
      {detail && <small className='block'>{detail}</small>}
    </div>
    <Switch label={label} checked={checked} onChange={onChange} />
  </div>
);

export const Chip: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({
  on,
  onClick,
  children,
}) => (
  <button type='button' className='pm-chip' aria-pressed={on} onClick={onClick}>
    {children}
  </button>
);

export const Choices = <T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) => (
  <div role='group' aria-label={label}>
    <b>{label}</b>
    <div className='pm-choices'>
      {options.map((option) => (
        <Chip key={option.value} on={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </Chip>
      ))}
    </div>
  </div>
);

export const CheckMark = () => (
  <span className='pm-check' aria-hidden='true'>
    <svg width='26' height='26' viewBox='0 0 26 26'>
      <path d='M7.5 13.5l3.8 3.8 7.4-8' />
    </svg>
  </span>
);

const STROKES = {
  back: 'M14.5 5.5L8 12l6.5 6.5',
  next: 'M9.5 5.5L16 12l-6.5 6.5',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
};

export const StrokeIcon: React.FC<{ name: keyof typeof STROKES; size?: number }> = ({
  name,
  size = 20,
}) => (
  <svg
    width={size}
    height={size}
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='2.4'
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
  >
    <path d={STROKES[name]} />
  </svg>
);

export const HeartButton: React.FC<{ label: string; on: boolean; onClick: () => void }> = ({
  label,
  on,
  onClick,
}) => (
  <button type='button' className='pm-heart' aria-label={label} aria-pressed={on} onClick={onClick}>
    <svg width='22' height='22' viewBox='0 0 24 24' aria-hidden='true'>
      <path d='M12 20.3C6.5 16 3.5 13 3.5 9.3A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.5 2.4c0 3.7-3 6.7-8.5 11z' />
    </svg>
  </button>
);

// A wide button that fills up while its work runs.
export const BigButton: React.FC<{
  label: string;
  detail?: string;
  // 0..1 while running.
  progress?: number | null;
  small?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({ label, detail, progress = null, small, disabled, onClick }) => (
  <button
    type='button'
    disabled={disabled}
    className={clsx('pm-big', small && 'is-small', progress !== null && 'is-running')}
    style={{ '--p': progress ?? 0 } as React.CSSProperties}
    onClick={onClick}
  >
    <span>{label}</span>
    {detail && <small>{detail}</small>}
  </button>
);

// A page of a tab, with a way back.
export const SubPage: React.FC<{
  title: string;
  backLabel: string;
  onBack: () => void;
  children: React.ReactNode;
}> = ({ title, backLabel, onBack, children }) => (
  <>
    <div className='flex items-center gap-2.5'>
      <button
        type='button'
        className='pm-round'
        style={{ background: 'var(--control)' }}
        aria-label={backLabel}
        onClick={onBack}
      >
        <span className='rtl:-scale-x-100'>
          <StrokeIcon name='back' />
        </span>
      </button>
      <h1>{title}</h1>
    </div>
    {children}
  </>
);
