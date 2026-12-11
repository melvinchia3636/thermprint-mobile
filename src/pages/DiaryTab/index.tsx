import { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Button, IconButton, useTheme } from "react-native-paper";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import dayjs from "dayjs";
import { SectionCard } from "@/components/SectionCard";
import { EmptyState } from "@/components/EmptyState";
import { Dialog } from "@/components/Dialog";
import { Text } from "@/components/Text";
import { toastService, type RootStackParamList } from "@/lib/core";
import { formatDiaryDate, type DiaryEntry } from "@/lib/services";
import { useDiaryEntries } from "@/hooks";

function snippet(body: string): string {
  return body.replace(/\s+/g, " ").trim() || "(empty note)";
}

export function DiaryTab() {
  const theme = useTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList, "diary">>();
  const { entries, isLoading, refresh, remove } = useDiaryEntries();
  const [pendingDelete, setPendingDelete] = useState<DiaryEntry | null>(null);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  async function handleDelete() {
    const entry = pendingDelete;
    setPendingDelete(null);
    if (!entry) return;

    try {
      await remove(entry.id);
      toastService.show("Diary note deleted");
    } catch {
      toastService.show("Could not delete the diary note.");
    }
  }

  return (
    <ScrollView contentContainerClassName="p-4 pb-10">
      <SectionCard
        title="Diary"
        subtitle="Plain-text notes saved on this device"
      >
        <Button
          mode="contained"
          icon="plus"
          onPress={() => navigation.navigate("diary_edit")}
          contentStyle={{ paddingVertical: 4 }}
        >
          New Note
        </Button>
      </SectionCard>

      <SectionCard
        title="Saved Notes"
        headerExtra={
          <Text variant="bodySmall" weight="medium" className="text-zinc-400">
            {entries.length === 1 ? "1 note" : `${entries.length} notes`}
          </Text>
        }
      >
        {isLoading ? (
          <EmptyState isLoading loadingText="Loading saved notes…" />
        ) : entries.length === 0 ? (
          <EmptyState
            icon="edit-note"
            title="No saved notes yet"
            description="Tap New Note to write your first diary entry."
          />
        ) : (
          <View className="gap-2">
            {entries.map((entry) => (
              <View
                key={entry.id}
                className="flex-row items-start rounded-xl p-3"
                style={{ backgroundColor: theme.colors.surfaceVariant }}
              >
                <Pressable
                  onPress={() =>
                    navigation.navigate("diary_edit", { entryId: entry.id })
                  }
                  style={{ flex: 1, paddingRight: 4 }}
                >
                  <Text variant="bodyMedium" weight="bold">
                    {formatDiaryDate(entry.date, "ddd, D MMM YYYY")}
                  </Text>
                  <Text
                    variant="bodySmall"
                    className="text-zinc-400 mt-0.5"
                    numberOfLines={2}
                  >
                    {snippet(entry.body)}
                  </Text>
                  <Text variant="labelSmall" className="text-zinc-500 mt-1.5">
                    {`Updated ${dayjs(entry.updatedAt).format("D MMM, HH:mm")}`}
                  </Text>
                </Pressable>

                <View className="flex-row items-center">
                  <IconButton
                    icon="printer"
                    size={20}
                    iconColor={theme.colors.primary}
                    onPress={() =>
                      navigation.navigate("diary_print", {
                        entryId: entry.id,
                      })
                    }
                    style={{ margin: 0 }}
                    accessibilityLabel="Print note"
                  />
                  <IconButton
                    icon="trash-can-outline"
                    size={20}
                    iconColor={theme.colors.onSurfaceVariant}
                    onPress={() => setPendingDelete(entry)}
                    style={{ margin: 0 }}
                    accessibilityLabel="Delete note"
                  />
                </View>
              </View>
            ))}
          </View>
        )}
      </SectionCard>

      <Dialog
        visible={pendingDelete !== null}
        onDismiss={() => setPendingDelete(null)}
        title="Delete this note?"
        subtitle={
          pendingDelete
            ? `The note from ${formatDiaryDate(
                pendingDelete.date,
                "D MMM YYYY",
              )} will be permanently removed from this device.`
            : undefined
        }
        icon="delete-outline"
        iconColor={theme.colors.error}
        primaryAction={{
          label: "Delete",
          icon: "trash-can-outline",
          onPress: handleDelete,
        }}
        secondaryAction={{
          label: "Cancel",
          onPress: () => setPendingDelete(null),
        }}
      />
    </ScrollView>
  );
}
