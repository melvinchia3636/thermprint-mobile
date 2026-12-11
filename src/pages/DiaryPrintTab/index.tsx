import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SectionCard } from "@/components/SectionCard";
import { EmptyState } from "@/components/EmptyState";
import { DeviceSettings } from "@/components/DeviceSettings";
import { PreviewCard } from "@/components/PreviewCard";
import { PrintingProgressBar } from "@/components/PrintingProgressBar";
import { PrintButton } from "@/components/PrintButton";
import { Text } from "@/components/Text";
import type { RootStackParamList } from "@/lib/core";
import {
  diaryService,
  formatDiaryDate,
  loadDiaryEntry,
  useTabHardwareSettings,
  type DiaryEntry,
} from "@/lib/services";
import { usePrintAction } from "@/hooks";

type Props = NativeStackScreenProps<RootStackParamList, "diary_print">;

export function DiaryPrintTab({ route }: Props) {
  const { entryId } = route.params;
  const previewRef = useRef<View>(null);
  const [entry, setEntry] = useState<DiaryEntry | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const {
    settings: printerSettings,
    setSettings: setPrinterSettings,
    resetSettings: handleResetSettings,
  } = useTabHardwareSettings("diary");
  const { executePrint } = usePrintAction();

  useEffect(() => {
    let cancelled = false;

    loadDiaryEntry(entryId)
      .then((loaded) => {
        if (!cancelled) setEntry(loaded);
      })
      .catch(() => {
        // Leave entry null; the empty state explains the note is missing.
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [entryId]);

  const printData = useMemo(
    () =>
      entry ? diaryService.generatePrintData(entry.date, entry.body) : null,
    [entry],
  );

  return (
    <ScrollView contentContainerClassName="p-4 pb-10">
      {isLoading ? (
        <SectionCard title="Print Note">
          <EmptyState isLoading loadingText="Loading note…" />
        </SectionCard>
      ) : !entry ? (
        <SectionCard title="Print Note">
          <EmptyState
            icon="error-outline"
            title="Note not found"
            description="It may have been deleted from this device."
          />
        </SectionCard>
      ) : (
        <>
          <SectionCard
            title="Print Note"
            subtitle={formatDiaryDate(entry.date, "dddd, D MMMM YYYY")}
            headerExtra={
              <Text
                variant="bodySmall"
                weight="medium"
                className="text-zinc-400"
              >
                {`${entry.body.length} chars`}
              </Text>
            }
          >
            <Text
              variant="bodyMedium"
              className="text-zinc-400"
              numberOfLines={4}
            >
              {entry.body.replace(/\s+/g, " ").trim() || "(empty note)"}
            </Text>
          </SectionCard>

          <DeviceSettings
            settings={printerSettings}
            onSettingsChange={setPrinterSettings}
            onResetSettings={handleResetSettings}
          />

          <PreviewCard
            data={printData}
            canvasRef={previewRef}
            noticeText="Plain-text note printed at 384 px with a date header. Blank lines and word wrapping are preserved."
          />

          <PrintingProgressBar />
          <PrintButton
            onPress={() =>
              executePrint(() =>
                diaryService.print(
                  entry.date,
                  entry.body,
                  previewRef.current,
                  printerSettings,
                ),
              )
            }
          />
        </>
      )}
    </ScrollView>
  );
}
