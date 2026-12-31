import { clearSecureItem, getSecureItem, setSecureItem } from '@/utils/bridge';
import { DrivePlace, disconnectDrive } from './drive';
import { type NasAccount, NasPlace } from './nas';
import { type Place, type PlaceId, StoreError } from './place';
import { useBookStore } from './storeState';

// The places the reader connected, each signed in once.

const PASSWORD_KEY = 'pm_book_store_nas';

// The password when the phone's safe would not take it: until the app closes.
let password: string | null = null;
const open: Partial<Record<PlaceId, Place>> = {};

export const nasPassword = async (): Promise<string> => {
  if (password !== null) return password;
  const kept = await getSecureItem({ key: PASSWORD_KEY }).catch(() => null);
  password = kept?.value ?? null;
  return password ?? '';
};

/** False when the password lasts only until the app closes. */
export const saveNas = async ({ password: given, ...nas }: NasAccount): Promise<boolean> => {
  password = given;
  delete open.nas;
  const { choices, change } = useBookStore.getState();
  const before = choices.nas;
  // Another NAS or folder holds other books.
  if (before && (before.home !== nas.home || before.folder !== nas.folder)) startAfresh('nas');
  change({ nas });
  const kept = await setSecureItem({ key: PASSWORD_KEY, value: given, deviceBound: true }).catch(
    () => null,
  );
  return !!kept?.success;
};

// Another store, or none, holds other books.
const startAfresh = (id: PlaceId) => {
  const { choices, change, setIndex } = useBookStore.getState();
  setIndex(id, {});
  change({ keptOut: choices.keptOut.filter((key) => !key.startsWith(`${id}:`)) });
};

export const forgetPlace = async (id: PlaceId) => {
  delete open[id];
  const { change } = useBookStore.getState();
  change({ [id]: null });
  startAfresh(id);
  if (id === 'nas') {
    password = null;
    await clearSecureItem({ key: PASSWORD_KEY }).catch(() => {});
  } else {
    await disconnectDrive().catch(() => {});
  }
};

export const saveDrive = (account: string) => {
  delete open.drive;
  const { choices, change } = useBookStore.getState();
  if (choices.drive && choices.drive.account !== account) startAfresh('drive');
  change({ drive: { account } });
};

export const placeOf = async (id: PlaceId): Promise<Place> => {
  const known = open[id];
  if (known) return known;
  const { nas, drive } = useBookStore.getState().choices;
  if (id === 'drive') {
    if (!drive) throw new StoreError('auth', 'Google Drive is not connected');
    return (open.drive = new DrivePlace());
  }
  if (!nas) throw new StoreError('auth', 'The NAS is not connected');
  return (open.nas = new NasPlace({ ...nas, password: await nasPassword() }));
};
