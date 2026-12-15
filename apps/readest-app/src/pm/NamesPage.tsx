import React, { useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useVoicePreview } from '@/hooks/useVoicePreview';
import { parseVieneuVoiceId, VIENEU_VOICES } from '@/services/tts/providers/vieneu';
import type { TTSVoicesGroup } from '@/services/tts/types';
import { vieneuEngineId } from '@/services/tts/vieneu';
import { useProofreadStore } from '@/store/proofreadStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useVieneuStore } from '@/store/vieneuStore';
import { eventDispatcher } from '@/utils/event';
import { playableVoice, useBookVoices, voiceForBook } from './bookVoices';
import { StrokeIcon } from './ui';

// Words the voices should say another way, in every book: read aloud and in
// MP3 files. These are Readest's own replacement rules, limited to speech.
const NamesPage: React.FC = () => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  // Draws the list again after a change.
  useSettingsStore((state) => state.settings.globalViewSettings?.proofreadRules);
  const { getGlobalRules, addRule, removeRule } = useProofreadStore();
  const models = useVieneuStore((state) => state.models);
  const bookVoices = useBookVoices();
  const [written, setWritten] = useState('');
  const [spoken, setSpoken] = useState('');
  const [sample, setSample] = useState('');
  const preview = useVoicePreview(() => ({ text: sample, lang: 'vi' }));
  const rules = getGlobalRules().filter((rule) => rule.onlyForTTS);

  const voiceId = playableVoice(voiceForBook(bookVoices, null), models);
  const listen = () => {
    if (!voiceId) return;
    const { model } = parseVieneuVoiceId(voiceId);
    const voice = VIENEU_VOICES[model].find(({ id }) => id === voiceId)!;
    preview.toggle({ engine: vieneuEngineId(model) } as TTSVoicesGroup, voice);
  };

  const save = async () => {
    try {
      await addRule(envConfig, '', {
        scope: 'library',
        pattern: written.trim(),
        replacement: spoken.trim(),
        wholeWord: true,
        caseSensitive: false,
        onlyForTTS: true,
      });
      setWritten('');
      setSpoken('');
      setSample('');
    } catch (error) {
      eventDispatcher.dispatch('toast', { type: 'error', message: String(error) });
    }
  };

  return (
    <>
      <p className='pm-small'>
        {_('For names the voice says wrong. Used for reading aloud and for MP3 files.')}
      </p>
      <form
        className='pm-card flex flex-col gap-3 p-4'
        onSubmit={(event) => {
          event.preventDefault();
          if (written.trim() && spoken.trim()) void save();
        }}
      >
        <label>
          <small className='block ps-1'>{_('Written in the book')}</small>
          <input
            className='pm-input'
            value={written}
            autoCapitalize='off'
            placeholder='Gandalf'
            onChange={(event) => setWritten(event.target.value)}
          />
        </label>
        <label>
          <small className='block ps-1'>{_('Say it as')}</small>
          <input
            className='pm-input'
            value={spoken}
            autoCapitalize='off'
            placeholder='Gan đan phờ'
            onChange={(event) => {
              setSpoken(event.target.value);
              setSample(event.target.value);
            }}
          />
        </label>
        <div className='flex gap-2'>
          <button
            type='button'
            className='pm-button flex-1'
            disabled={!voiceId || !spoken.trim()}
            onClick={listen}
          >
            {_('Listen')}
          </button>
          <button
            type='submit'
            className='pm-button flex-1'
            style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
            disabled={!written.trim() || !spoken.trim()}
          >
            {_('Save')}
          </button>
        </div>
      </form>
      {rules.length > 0 && (
        <ul className='pm-card px-4 py-1'>
          {rules.map((rule) => (
            <li key={rule.id} className='pm-row'>
              <span className='min-w-0 flex-1 break-words'>
                <b>{rule.pattern}</b>
                <small className='block'>{rule.replacement}</small>
              </span>
              <button
                type='button'
                className='pm-round -me-3'
                aria-label={_('Delete {{name}}', { name: rule.pattern })}
                onClick={() => void removeRule(envConfig, '', rule.id)}
              >
                <StrokeIcon name='close' size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

export default NamesPage;
