import { useCallback, useEffect, useState } from "react";
import {
  deleteDiaryEntry,
  loadDiaryEntries,
  type DiaryEntry,
} from "@/lib/services";

export function useDiaryEntries() {
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setEntries(await loadDiaryEntries());
    } catch {
      // Keep the entries already on screen.
    } finally {
      setIsLoading(false);
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    const updated = await deleteDiaryEntry(id);
    setEntries(updated);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { entries, isLoading, refresh, remove };
}
