// Where an exported MP3 is written on Android: built up in the app cache,
// then handed to MediaStore, which puts it in the phone's Music folder
// without any storage permission.

import type { AppService } from '@/types/system';
import { saveAudioToMusic } from '@/utils/bridge';
import type { AudioExportSink } from './audioExport';
import { PACK_IO_CHUNK_BYTES } from './providers/bookCacheStore';

const EXPORT_DIR = 'tts-export';

export const openMusicFile = async (
  appService: AppService,
  fileName: string,
  // Folder under Music.
  folder: string,
): Promise<AudioExportSink> => {
  const { writeFile, remove, BaseDirectory } = await import('@tauri-apps/plugin-fs');
  const baseDir = BaseDirectory.AppCache;
  // One export runs at a time, so the next one replaces a leftover file.
  const path = `${EXPORT_DIR}/current.mp3`;
  await appService.createDir(EXPORT_DIR, 'Cache', true);
  await writeFile(path, new Uint8Array(), { baseDir });
  const discard = () => remove(path, { baseDir }).catch(() => {});
  return {
    async append(data) {
      for (let start = 0; start < data.length; start += PACK_IO_CHUNK_BYTES) {
        await writeFile(path, data.subarray(start, start + PACK_IO_CHUNK_BYTES), {
          append: true,
          create: false,
          baseDir,
        });
      }
    },
    async finish() {
      const srcPath = await appService.resolveFilePath(path, 'Cache');
      const saved = await saveAudioToMusic({ srcPath, fileName, folder });
      if (!saved.success) throw new Error(saved.error || 'Could not save the file');
      await discard();
    },
    discard,
  };
};
