import { describe, it, expect, beforeEach } from "bun:test";
import {
  deleteDiaryEntry,
  loadDiaryEntries,
  loadDiaryEntry,
  resetDiaryEntries,
  saveDiaryEntry,
} from "../../storage/diaryStorage";

describe("Diary note persistence", () => {
  beforeEach(async () => {
    await resetDiaryEntries();
  });

  it("starts empty", async () => {
    expect(await loadDiaryEntries()).toEqual([]);
  });

  it("saves a new entry and reloads it", async () => {
    const entry = await saveDiaryEntry({
      date: "2026-12-11",
      body: "First note",
    });

    expect(entry.id).toBeTruthy();
    expect(entry.body).toBe("First note");
    expect(await loadDiaryEntries()).toHaveLength(1);

    const loaded = await loadDiaryEntries();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe(entry.id);
    expect(loaded[0].date).toBe("2026-12-11");
    expect(loaded[0].body).toBe("First note");
  });

  it("loads a single entry by id", async () => {
    const entry = await saveDiaryEntry({
      date: "2026-12-11",
      body: "Find me",
    });

    expect((await loadDiaryEntry(entry.id))?.body).toBe("Find me");
    expect(await loadDiaryEntry("missing")).toBeNull();
  });

  it("updates an existing entry instead of creating a new one", async () => {
    const entry = await saveDiaryEntry({
      date: "2026-12-11",
      body: "Draft",
    });

    const updated = await saveDiaryEntry({
      id: entry.id,
      date: "2026-12-12",
      body: "Final",
    });

    expect(updated.id).toBe(entry.id);
    expect(updated.createdAt).toBe(entry.createdAt);
    expect(updated.body).toBe("Final");

    const loaded = await loadDiaryEntries();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].date).toBe("2026-12-12");
  });

  it("sorts entries by date, newest first", async () => {
    await saveDiaryEntry({ date: "2026-01-01", body: "January" });
    await saveDiaryEntry({ date: "2026-12-11", body: "December" });
    await saveDiaryEntry({ date: "2026-06-15", body: "June" });

    const loaded = await loadDiaryEntries();
    expect(loaded.map((entry) => entry.body)).toEqual([
      "December",
      "June",
      "January",
    ]);
  });

  it("deletes an entry", async () => {
    const entry = await saveDiaryEntry({
      date: "2026-12-11",
      body: "Delete me",
    });

    const remaining = await deleteDiaryEntry(entry.id);
    expect(remaining).toEqual([]);
    expect(await loadDiaryEntries()).toEqual([]);
  });
});
