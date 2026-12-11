import AsyncStorage from "@react-native-async-storage/async-storage";

export interface DiaryEntry {
  id: string;
  /** Record date in YYYY-MM-DD. */
  date: string;
  body: string;
  createdAt: number;
  updatedAt: number;
}

export interface SaveDiaryEntryInput {
  id?: string;
  date: string;
  body: string;
}

interface DiaryEntryMeta {
  id: string;
  date: string;
  updatedAt: number;
}

const LEGACY_STORAGE_KEY = "@thermprint/diary_entries";
const INDEX_STORAGE_KEY = "@thermprint/diary_index";
const ENTRY_KEY_PREFIX = "@thermprint/diary_entry:";

const memoryStorage = new Map<string, string>();

const entryKey = (id: string) => `${ENTRY_KEY_PREFIX}${id}`;

async function getStoredItem(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return memoryStorage.get(key) ?? null;
  }
}

async function setStoredItem(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    memoryStorage.set(key, value);
  }
}

async function removeStoredItem(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    memoryStorage.delete(key);
  }
}

function createEntryId(now: number): string {
  return `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isDiaryEntry(value: unknown): value is DiaryEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<DiaryEntry>;
  return (
    typeof entry.id === "string" &&
    typeof entry.date === "string" &&
    typeof entry.body === "string"
  );
}

function isDiaryEntryMeta(value: unknown): value is DiaryEntryMeta {
  if (!value || typeof value !== "object") return false;
  const meta = value as Partial<DiaryEntryMeta>;
  return typeof meta.id === "string" && typeof meta.date === "string";
}

function normalizeEntry(value: unknown): DiaryEntry | null {
  if (!isDiaryEntry(value)) return null;
  return {
    ...value,
    createdAt: Number(value.createdAt) || 0,
    updatedAt: Number(value.updatedAt) || 0,
  };
}

function sortMetas(metas: DiaryEntryMeta[]): DiaryEntryMeta[] {
  return [...metas].sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt,
  );
}

function sortEntries(entries: DiaryEntry[]): DiaryEntry[] {
  return [...entries].sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt,
  );
}

function toMeta(entry: DiaryEntry): DiaryEntryMeta {
  return {
    id: entry.id,
    date: entry.date,
    updatedAt: entry.updatedAt,
  };
}

async function readEntry(id: string): Promise<DiaryEntry | null> {
  const raw = await getStoredItem(entryKey(id));
  if (!raw) return null;

  try {
    return normalizeEntry(JSON.parse(raw));
  } catch {
    return null;
  }
}

async function writeEntry(entry: DiaryEntry): Promise<void> {
  await setStoredItem(entryKey(entry.id), JSON.stringify(entry));
}

async function readIndex(): Promise<DiaryEntryMeta[] | null> {
  const raw = await getStoredItem(INDEX_STORAGE_KEY);
  if (raw === null) return null;

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isDiaryEntryMeta).map((meta) => ({
      id: meta.id,
      date: meta.date,
      updatedAt: Number(meta.updatedAt) || 0,
    }));
  } catch {
    return [];
  }
}

/**
 * Migrates the old single-key array (all entries in one JSON blob) to one
 * storage key per entry plus a small metadata index.
 */
async function migrateLegacyEntries(): Promise<DiaryEntryMeta[]> {
  const legacyRaw = await getStoredItem(LEGACY_STORAGE_KEY);
  if (!legacyRaw) {
    // Another caller may have finished migrating while we were reading.
    const rechecked = await readIndex();
    if (rechecked !== null) return rechecked;
    await setStoredItem(INDEX_STORAGE_KEY, "[]");
    return [];
  }

  let legacyEntries: DiaryEntry[] = [];
  try {
    const parsed = JSON.parse(legacyRaw);
    if (Array.isArray(parsed)) {
      legacyEntries = parsed
        .map(normalizeEntry)
        .filter((entry): entry is DiaryEntry => entry !== null);
    }
  } catch {
    // Ignore corrupt legacy data.
  }

  await Promise.all(legacyEntries.map(writeEntry));

  const metas = sortMetas(legacyEntries.map(toMeta));
  await setStoredItem(INDEX_STORAGE_KEY, JSON.stringify(metas));
  await removeStoredItem(LEGACY_STORAGE_KEY);
  return metas;
}

async function ensureIndex(): Promise<DiaryEntryMeta[]> {
  const existing = await readIndex();
  if (existing !== null) return existing;
  return migrateLegacyEntries();
}

export async function loadDiaryEntries(): Promise<DiaryEntry[]> {
  try {
    const index = await ensureIndex();
    const entries = await Promise.all(
      index.map((meta) => readEntry(meta.id)),
    );
    return sortEntries(
      entries.filter((entry): entry is DiaryEntry => entry !== null),
    );
  } catch {
    return [];
  }
}

export async function loadDiaryEntry(id: string): Promise<DiaryEntry | null> {
  try {
    const direct = await readEntry(id);
    if (direct) return direct;

    // The entry may still live in the legacy blob before migration.
    await ensureIndex();
    return readEntry(id);
  } catch {
    return null;
  }
}

export async function saveDiaryEntry(
  input: SaveDiaryEntryInput,
): Promise<DiaryEntry> {
  const now = Date.now();
  const index = await ensureIndex();
  const existing = input.id ? await readEntry(input.id) : null;

  const entry: DiaryEntry = existing
    ? {
        ...existing,
        date: input.date,
        body: input.body,
        updatedAt: now,
      }
    : {
        id: createEntryId(now),
        date: input.date,
        body: input.body,
        createdAt: now,
        updatedAt: now,
      };

  await writeEntry(entry);

  const metas = sortMetas([
    ...index.filter((meta) => meta.id !== entry.id),
    toMeta(entry),
  ]);
  await setStoredItem(INDEX_STORAGE_KEY, JSON.stringify(metas));

  return entry;
}

export async function deleteDiaryEntry(id: string): Promise<DiaryEntry[]> {
  const index = await ensureIndex();
  const metas = index.filter((meta) => meta.id !== id);

  await removeStoredItem(entryKey(id));
  await setStoredItem(INDEX_STORAGE_KEY, JSON.stringify(metas));

  const entries = await Promise.all(metas.map((meta) => readEntry(meta.id)));
  return sortEntries(
    entries.filter((entry): entry is DiaryEntry => entry !== null),
  );
}

export async function resetDiaryEntries(): Promise<void> {
  const index = await readIndex();
  if (index) {
    await Promise.all(index.map((meta) => removeStoredItem(entryKey(meta.id))));
  }

  await removeStoredItem(INDEX_STORAGE_KEY);
  await removeStoredItem(LEGACY_STORAGE_KEY);
}
