import { useCallback, useEffect, useState } from "react";
import { loadDiaryEntries, type DiaryEntry } from "@/lib/services";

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

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { entries, isLoading, refresh };
}
