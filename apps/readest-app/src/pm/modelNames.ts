import type { VieneuModel } from '@/services/tts/vieneu';

type Translate = (text: string, options?: Record<string, string | number>) => string;

// What a voice set is called on a button or a line: short, or as an action.
export const modelLabel = (_: Translate, model: VieneuModel, long = false): string => {
  switch (model) {
    case 'nano':
      return long ? _('Use the light one') : _('Light');
    case 'turbo':
      return long ? _('Use the heavy one') : _('Heavy');
    case 'zero':
      return long ? _('Use ZeroTTS') : 'ZeroTTS';
  }
};

// The class that colours a model's button.
export const modelClass = (model: VieneuModel) =>
  model === 'nano' ? 'pm-light' : model === 'zero' ? 'pm-zero' : 'pm-heavy';
