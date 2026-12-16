import React, { useState } from 'react';

export interface ChapterFieldProps {
  label: string;
  value: number | null;
  max: number;
  // The field the keyboard's Next goes to; none ends the typing.
  next?: React.RefObject<HTMLInputElement | null>;
  onCommit(value: number): void;
}

/**
 * A chapter number typed in. It takes effect when the typing ends (the
 * keyboard's Next or Go, or leaving the field), so a number on its way, like
 * the 8 of 81, never moves the other end of the range.
 */
export const ChapterField = React.forwardRef<HTMLInputElement, ChapterFieldProps>(
  ({ label, value, max, next, onCommit }, ref) => {
    const [draft, setDraft] = useState<string | null>(null);
    const commit = () => {
      if (draft === null) return;
      setDraft(null);
      const number = Math.round(Number(draft));
      if (draft.trim() && number >= 1) onCommit(Math.min(number, max));
    };
    return (
      <label className='min-w-0 flex-1'>
        <small className='block ps-1'>{label}</small>
        <input
          ref={ref}
          type='number'
          inputMode='numeric'
          enterKeyHint={next ? 'next' : 'done'}
          className='pm-input'
          min={1}
          max={max}
          value={draft ?? value ?? ''}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            if (next?.current) next.current.focus();
            else event.currentTarget.blur();
          }}
        />
      </label>
    );
  },
);
ChapterField.displayName = 'ChapterField';
