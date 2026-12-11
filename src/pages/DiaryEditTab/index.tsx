import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Button, TextInput, useTheme } from "react-native-paper";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import dayjs from "dayjs";
import { SectionCard } from "@/components/SectionCard";
import { DatePickerModal } from "@/components/DatePickerModal";
import { Dialog } from "@/components/Dialog";
import { EmptyState } from "@/components/EmptyState";
import { Text } from "@/components/Text";
import { toastService, type RootStackParamList } from "@/lib/core";
import { deleteDiaryEntry, loadDiaryEntry, saveDiaryEntry } from "@/lib/services";

type Props = NativeStackScreenProps<RootStackParamList, "diary_edit">;

const today = () => dayjs().format("YYYY-MM-DD");

export function DiaryEditTab({ route, navigation }: Props) {
  const theme = useTheme();
  const entryId = route.params?.entryId;

  const [date, setDate] = useState(today);
  const [body, setBody] = useState("");
  const [isLoading, setIsLoading] = useState(Boolean(entryId));
  const [isNotFound, setIsNotFound] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  useEffect(() => {
    if (!entryId) return;

    let cancelled = false;
    loadDiaryEntry(entryId)
      .then((entry) => {
        if (cancelled) return;
        if (entry) {
          setDate(entry.date);
          setBody(entry.body);
        } else {
          setIsNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled) setIsNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [entryId]);

  async function handleSave() {
    if (body.trim().length === 0) {
      toastService.show("Write something before saving your note.");
      return;
    }

    setIsSaving(true);
    try {
      await saveDiaryEntry({ id: entryId, date, body });
      toastService.show(entryId ? "Diary note updated" : "Diary note saved");
      navigation.goBack();
    } catch {
      toastService.show("Could not save the diary note.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!entryId) return;

    setIsDeleteDialogOpen(false);
    try {
      await deleteDiaryEntry(entryId);
      toastService.show("Diary note deleted");
      navigation.goBack();
    } catch {
      toastService.show("Could not delete the diary note.");
    }
  }

  if (isLoading) {
    return (
      <ScrollView contentContainerClassName="p-4 pb-10">
        <SectionCard title="Diary Note">
          <EmptyState isLoading loadingText="Loading note…" />
        </SectionCard>
      </ScrollView>
    );
  }

  if (isNotFound) {
    return (
      <ScrollView contentContainerClassName="p-4 pb-10">
        <SectionCard title="Diary Note">
          <EmptyState
            icon="error-outline"
            title="Note not found"
            description="It may have been deleted from this device."
          >
            <Button
              mode="contained"
              onPress={() => navigation.goBack()}
              style={{ marginTop: 16 }}
            >
              Go Back
            </Button>
          </EmptyState>
        </SectionCard>
      </ScrollView>
    );
  }

  const displayDate = dayjs(date).isValid()
    ? dayjs(date).format("dddd, D MMMM YYYY")
    : date;

  return (
    <ScrollView
      contentContainerClassName="p-4 pb-10"
      keyboardShouldPersistTaps="handled"
    >
      <SectionCard
        title={entryId ? "Edit Note" : "New Note"}
        subtitle={
          entryId
            ? "Update the saved diary entry"
            : "Write a plain-text diary entry"
        }
        headerExtra={
          <Text variant="bodySmall" weight="medium" className="text-zinc-400">
            {`${body.length} chars`}
          </Text>
        }
      >
        <Pressable onPress={() => setIsDatePickerOpen(true)}>
          <View
            className="flex-row items-center gap-3 rounded-xl p-3 mb-3"
            style={{ backgroundColor: theme.colors.surfaceVariant }}
          >
            <MaterialIcons
              name="calendar-month"
              size={20}
              color={theme.colors.primary}
            />
            <Text variant="bodyMedium" weight="medium" className="flex-1">
              {displayDate}
            </Text>
            <MaterialIcons
              name="chevron-right"
              size={20}
              color={theme.colors.onSurfaceVariant}
            />
          </View>
        </Pressable>

        <TextInput
          mode="outlined"
          multiline
          value={body}
          onChangeText={setBody}
          placeholder="Write your note for the day…"
          numberOfLines={12}
          style={{
            minHeight: 260,
            backgroundColor: theme.colors.surfaceVariant,
            textAlignVertical: "top",
          }}
        />
        <Text variant="bodySmall" className="text-zinc-500 mt-1.5">
          Plain text only. Blank lines are kept when printing.
        </Text>

        <Button
          mode="contained"
          icon="content-save"
          onPress={handleSave}
          loading={isSaving}
          disabled={isSaving || body.trim().length === 0}
          style={{ marginTop: 16 }}
          contentStyle={{ paddingVertical: 4 }}
        >
          {entryId ? "Save Changes" : "Save Note"}
        </Button>

        {entryId ? (
          <Button
            mode="text"
            icon="trash-can-outline"
            textColor={theme.colors.error}
            onPress={() => setIsDeleteDialogOpen(true)}
            style={{ marginTop: 8 }}
          >
            Delete this note
          </Button>
        ) : null}
      </SectionCard>

      <DatePickerModal
        visible={isDatePickerOpen}
        onDismiss={() => setIsDatePickerOpen(false)}
        value={date}
        onConfirm={setDate}
        title="Note Date"
      />

      <Dialog
        visible={isDeleteDialogOpen}
        onDismiss={() => setIsDeleteDialogOpen(false)}
        title="Delete this note?"
        subtitle="This will permanently remove the saved note from this device."
        icon="delete-outline"
        iconColor={theme.colors.error}
        primaryAction={{
          label: "Delete",
          icon: "trash-can-outline",
          onPress: handleDelete,
        }}
        secondaryAction={{
          label: "Cancel",
          onPress: () => setIsDeleteDialogOpen(false),
        }}
      />
    </ScrollView>
  );
}
