import { describe, expect, it } from 'vitest';
import { filesPlace } from '@/pm/filesPlace';

describe('filesPlace', () => {
  it('names the Music folder on Android', () => {
    expect(filesPlace('readestPM/Sách', 'android')).toBe('Music/readestPM/Sách');
  });

  it('names the Files app on iPhone, where the app folder is readestPM', () => {
    expect(filesPlace('readestPM/Sách nói/Book', 'ios')).toBe(
      'Files › readestPM › Sách nói › Book',
    );
    expect(filesPlace('readestPM', 'ios')).toBe('Files › readestPM');
  });
});
