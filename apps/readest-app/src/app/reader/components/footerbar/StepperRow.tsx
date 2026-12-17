import clsx from 'clsx';
import React, { useEffect, useState } from 'react';
import { TbMinus, TbPlus } from 'react-icons/tb';
import { useTranslation } from '@/hooks/useTranslation';

// readestPM: a setting changed one step per tap, its value shown between the
// two buttons, in place of the wide pill slider.
interface StepperRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

const StepperRow: React.FC<StepperRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  format = (shown) => `${shown}`,
  onChange,
}) => {
  const _ = useTranslation();
  const [current, setCurrent] = useState(() => roundTo(value, step));
  useEffect(() => setCurrent(roundTo(value, step)), [value, step]);

  const move = (by: number) => {
    // Rounded so steps of 0.1 never drift to 1.7000000000000002.
    const next = Number(Math.min(max, Math.max(min, current + by * step)).toFixed(4));
    if (next === current) return;
    setCurrent(next);
    onChange(next);
  };

  const button = (by: number) => {
    const atEnd = by < 0 ? current <= min : current >= max;
    return (
      <button
        type='button'
        className={clsx(
          'touch-target border-base-content/20 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border',
          atEnd && 'opacity-40',
        )}
        aria-label={by < 0 ? _('Decrease') : _('Increase')}
        onClick={() => move(by)}
      >
        {by < 0 ? <TbMinus size={18} /> : <TbPlus size={18} />}
      </button>
    );
  };

  return (
    <div className='flex w-full items-center justify-between gap-3 py-2.5'>
      <span className='min-w-0 flex-1 truncate text-sm'>{label}</span>
      <div className='flex items-center gap-2' role='group' aria-label={label}>
        {button(-1)}
        <output className='min-w-10 text-center text-base font-medium tabular-nums'>
          {format(current)}
        </output>
        {button(1)}
      </div>
    </div>
  );
};

export default StepperRow;
