import React from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { useCustomFontStore } from '@/store/customFontStore';
import { useThemeStore } from '@/store/themeStore';
import { type Bird, BIRDS, shadesOf } from './birds';
import {
  type ExportLook,
  type InterfaceFont,
  type Night,
  type ShelfLook,
  useLookStore,
} from './lookStore';
import type { TextSize, VoicesLook } from './lookStore';
import { Choices, Switch } from './ui';
import { INTERFACE_FONTS } from './useInterfaceFont';
import { iconBirdOf } from './useLook';

const ICON_GROUNDS: Record<Bird, string> = {
  bunting: 'linear-gradient(#fff8ea, #f2e3c6)',
  kingfisher: 'linear-gradient(#ffddbb, #ffbf82)',
  swallow: 'linear-gradient(#fff7c4, #fbe27a)',
};

export const IconPreview: React.FC<{ bird: Bird; size: number }> = ({ bird, size }) => (
  <span
    className='grid shrink-0 place-items-center'
    style={{
      width: size,
      height: size,
      borderRadius: size * 0.26,
      background: ICON_GROUNDS[bird],
      boxShadow: '0 0 0 1px var(--line)',
    }}
  >
    <img src={`/pm/${bird}.png`} alt='' className='size-[66%] object-contain' />
  </span>
);

export const BirdPicker: React.FC = () => {
  const _ = useTranslation();
  const { look, change } = useLookStore();
  const names: Record<Bird, string> = {
    bunting: _('Bunting'),
    kingfisher: _('Kingfisher'),
    swallow: _('Swallow'),
  };
  return (
    <div className='pm-choices' role='group' aria-label={_('Color Set')}>
      {BIRDS.map((bird) => (
        <button
          key={bird}
          type='button'
          aria-pressed={look.bird === bird}
          className='rounded-2xl px-1 pb-2.5 pt-3 text-center'
          style={{
            background: 'var(--control)',
            boxShadow: look.bird === bird ? '0 0 0 3px var(--accent)' : undefined,
          }}
          onClick={() => change({ bird, accent: 0 })}
        >
          <img
            src={`/pm/${bird}.png`}
            alt=''
            className='mx-auto mb-1.5 block h-14 w-16 object-contain'
          />
          <b className='text-sm'>{names[bird]}</b>
        </button>
      ))}
    </div>
  );
};

const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

// Hour and minute as two of the app's own pickers: Android's clock dialog does
// not take the app's colors.
const TimeField: React.FC<{ label: string; value: string; onChange: (time: string) => void }> = ({
  label,
  value,
  onChange,
}) => {
  const _ = useTranslation();
  const [hour = '00', minute = '00'] = value.split(':');
  const minutes = MINUTES.includes(minute) ? MINUTES : [...MINUTES, minute].sort();
  return (
    <div className='min-w-0 flex-1'>
      <small className='block ps-1'>{label}</small>
      <div className='flex items-center gap-1'>
        <select
          className='pm-select min-w-0 flex-1'
          aria-label={_('{{label}}, hour', { label })}
          value={hour}
          onChange={(event) => onChange(`${event.target.value}:${minute}`)}
        >
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <b aria-hidden='true'>:</b>
        <select
          className='pm-select min-w-0 flex-1'
          aria-label={_('{{label}}, minute', { label })}
          value={minute}
          onChange={(event) => onChange(`${hour}:${event.target.value}`)}
        >
          {minutes.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};

const LookPage: React.FC = () => {
  const _ = useTranslation();
  const { look, change } = useLookStore();
  const isDarkMode = useThemeStore((state) => state.isDarkMode);
  const ownFonts = useCustomFontStore((state) => state.fonts);
  const fontNames = [
    ...new Set([
      ...ownFonts.filter((font) => !font.deletedAt).map(({ family, name }) => family || name),
      ...INTERFACE_FONTS,
      look.fontName,
    ]),
  ];
  const { accents } = shadesOf(look.bird, look.ground, isDarkMode);

  return (
    <div className='pm-card p-4'>
      <b>{_('Color Set')}</b>
      <BirdPicker />
      <div className='mb-4 flex items-center gap-3'>
        <IconPreview bird={iconBirdOf(look)} size={48} />
        <div className='min-w-0 flex-1'>
          <span className='block font-semibold'>{_('Icon follows the color set')}</span>
          <small>{_('It changes after you leave the app')}</small>
        </div>
        <Switch
          label={_('Icon follows the color set')}
          checked={look.iconFollows}
          onChange={(iconFollows) => change({ iconFollows })}
        />
      </div>
      <Choices<ShelfLook>
        label={_('Bookshelf Style')}
        value={look.shelf}
        options={[
          { value: 'bird', label: _('Bird') },
          { value: 'grid', label: _('Grid') },
          { value: 'wood', label: _('Wood') },
          { value: 'covers', label: _('Covers') },
          { value: 'list', label: _('List') },
        ]}
        onChange={(shelf) => change({ shelf })}
      />
      <Choices<VoicesLook>
        label={_('Voices Style')}
        value={look.voices}
        options={[
          { value: 'rows', label: _('Rows') },
          { value: 'grid', label: _('Grid') },
          { value: 'card', label: _('Large Card') },
        ]}
        onChange={(voices) => change({ voices })}
      />
      <Choices<ExportLook>
        label={_('Export Style')}
        value={look.export}
        options={[
          { value: 'list', label: _('List') },
          { value: 'ring', label: _('Ring') },
        ]}
        onChange={(next) => change({ export: next })}
      />
      <Choices<TextSize>
        label={_('Text Size')}
        value={look.textSize}
        options={[
          { value: 'small', label: _('Small') },
          { value: 'medium', label: _('Medium') },
          { value: 'large', label: _('Large') },
        ]}
        onChange={(textSize) => change({ textSize })}
      />
      <Choices<InterfaceFont>
        label={_('Interface Font')}
        value={look.font}
        options={[
          { value: 'reading', label: _('Like the Book') },
          { value: 'inter', label: 'Inter' },
          { value: 'system', label: _('Like the Phone') },
          { value: 'other', label: _('Another Font') },
        ]}
        onChange={(font) => change({ font })}
      />
      {look.font === 'other' && (
        <select
          className='pm-select -mt-2 mb-4 !max-w-none w-full'
          aria-label={_('Interface Font')}
          value={look.fontName}
          onChange={(event) => change({ fontName: event.target.value })}
        >
          {fontNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      )}
      <Choices<'color' | 'white'>
        label={_('Background')}
        value={look.ground}
        options={[
          { value: 'color', label: _('Colored') },
          { value: 'white', label: _('White') },
        ]}
        onChange={(ground) => change({ ground })}
      />
      <Choices<Night>
        label={_('Dark Background')}
        value={look.night}
        options={[
          { value: 'off', label: _('Off') },
          { value: 'on', label: _('On') },
          { value: 'system', label: _('Like the Phone') },
          { value: 'hours', label: _('By Hour') },
        ]}
        onChange={(night) => change({ night })}
      />
      {look.night === 'hours' && (
        <div className='-mt-2 mb-4 flex gap-2'>
          <TimeField
            label={_('Starting')}
            value={look.nightFrom}
            onChange={(nightFrom) => change({ nightFrom })}
          />
          <TimeField
            label={_('Until')}
            value={look.nightTo}
            onChange={(nightTo) => change({ nightTo })}
          />
        </div>
      )}
      <b>{_('Accent Color')}</b>
      <div className='mt-3 flex gap-4'>
        {accents.map((color, index) => (
          <button
            key={color}
            type='button'
            aria-label={_('Accent color {{number}}', { number: index + 1 })}
            aria-pressed={look.accent === index}
            className='size-11 rounded-full'
            style={{
              background: color,
              boxShadow: `0 0 0 3px var(--surface), 0 0 0 ${
                look.accent === index ? '6px var(--ink)' : '4px var(--line)'
              }`,
            }}
            onClick={() => change({ accent: index })}
          />
        ))}
      </div>
      <p className='pm-small mt-5'>
        {_('The reading screen keeps its own colors, set while reading.')}
      </p>
    </div>
  );
};

export default LookPage;
