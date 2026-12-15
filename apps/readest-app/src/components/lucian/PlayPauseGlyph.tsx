// Lucian UX/UI Prompt #474 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#474
import clsx from 'clsx';
import React from 'react';
import './lucian-474.css';

// The play triangle splits into the two bars of a pause sign, and back.
const PlayPauseGlyph: React.FC<{ playing: boolean; height: number }> = ({ playing, height }) => (
  <span className={clsx('u474', playing && 'is-play')} aria-hidden='true'>
    <span className='u474-ic block' style={{ height, width: height * 0.88 }}>
      <i />
      <i />
    </span>
  </span>
);

export default PlayPauseGlyph;
