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

const STORAGE_KEY = "@thermprint/diary_entries";
const memoryStorage = new Map<string, string>();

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

function sortEntries(entries: DiaryEntry[]): DiaryEntry[] {
  return [...entries].sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt,
  );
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

export async function loadDiaryEntries(): Promise<DiaryEntry[]> {  try {
    const raw = await getStoredItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return sortEntries(
      parsed.filter(isDiaryEntry).map((entry) => ({
        ...entry,
        createdAt: Number(entry.createdAt) || 0,
        updatedAt: Number(entry.updatedAt) || 0,
      })),
    );
  } catch {
    return [];
  }
}

export async function loadDiaryEntry(id: string): Promise<DiaryEntry | null> {
  const entries = await loadDiaryEntries();
  return entries.find((entry) => entry.id === id) ?? null;
}

export async function saveDiaryEntry(
  input: SaveDiaryEntryInput,
): Promise<{ entry: DiaryEntry; entries: DiaryEntry[] }> {
  const entries = await loadDiaryEntries();
  const now = Date.now();
  const existingIndex = input.id
    ? entries.findIndex((entry) => entry.id === input.id)
    : -1;

  let entry: DiaryEntry;
  if (existingIndex >= 0) {
    entry = {
      ...entries[existingIndex],
      date: input.date,
      body: input.body,
      updatedAt: now,
    };
    entries[existingIndex] = entry;
  } else {
    entry = {
      id: createEntryId(now),
      date: input.date,
      body: input.body,
      createdAt: now,
      updatedAt: now,
    };
    entries.push(entry);
  }

  const sorted = sortEntries(entries);
  await setStoredItem(STORAGE_KEY, JSON.stringify(sorted));
  return { entry, entries: sorted };
}

export async function deleteDiaryEntry(id: string): Promise<DiaryEntry[]> {
  const entries = (await loadDiaryEntries()).filter(
    (entry) => entry.id !== id,
  );
  await setStoredItem(STORAGE_KEY, JSON.stringify(entries));
  return entries;
}

export async function resetDiaryEntries(): Promise<void> {
  await removeStoredItem(STORAGE_KEY);
}
