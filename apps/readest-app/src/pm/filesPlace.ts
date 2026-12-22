import { getOSPlatform } from '@/utils/misc';

/**
 * Where the owner finds the app's audio files, for a folder such as
 * "readestPM/<book>": the Music folder on Android; on iPhone the Files app,
 * where the app's own folder is already called readestPM.
 */
export const filesPlace = (folder: string, os = getOSPlatform()): string => {
  if (os !== 'ios') return `Music/${folder}`;
  const parts = folder.split('/').filter(Boolean);
  if (parts[0] === 'readestPM') parts.shift();
  return ['Files', 'readestPM', ...parts].join(' › ');
};
