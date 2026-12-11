import { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  TextInput,
  View,
} from "react-native";
import {
  ActivityIndicator,
  Button,
  IconButton,
  useTheme,
} from "react-native-paper";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import dayjs from "dayjs";
import { Dialog } from "@/components/Dialog";
import { EmptyState } from "@/components/EmptyState";
import { Text } from "@/components/Text";
import { toastService, type RootStackParamList } from "@/lib/core";
import {
  deleteDiaryEntry,
  isDiaryEditable,
  loadDiaryEntry,
  saveDiaryEntry,
} from "@/lib/services";

type Props = NativeStackScreenProps<RootStackParamList, "diary_edit">;

type SaveState = "idle" | "saving" | "saved";

const AUTOSAVE_DELAY_MS = 600;

export function DiaryEditTab({ route, navigation }: Props) {
  const theme = useTheme();
  const entryId = route.params?.entryId;

  const [body, setBody] = useState("");
  const [isLoading, setIsLoading] = useState(Boolean(entryId));
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [isNotFound, setIsNotFound] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const todayKey = dayjs().format("YYYY-MM-DD");
  const todayLabel = dayjs().format("dddd, D MMMM YYYY");

  const entryIdRef = useRef<string | null>(entryId ?? null);
  const bodyRef = useRef(body);
  const lastSavedBodyRef = useRef("");
  const isHydratedRef = useRef(!entryId);
  const isSavingRef = useRef(false);
  const isDeletingRef = useRef(false);
  const queuedBodyRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  bodyRef.current = body;

  const persist = useCallback(async (value: string) => {
    if (isDeletingRef.current) return;
    if (!entryIdRef.current && value.trim().length === 0) return;

    if (isSavingRef.current) {
      queuedBodyRef.current = value;
      return;
    }

    isSavingRef.current = true;
    if (isMountedRef.current) setSaveState("saving");

    let current = value;
    try {
      while (true) {
        const result = await saveDiaryEntry({
          id: entryIdRef.current ?? undefined,
          date: dayjs().format("YYYY-MM-DD"),
          body: current,
        });
        entryIdRef.current = result.entry.id;
        lastSavedBodyRef.current = current;

        const queued = queuedBodyRef.current;
        queuedBodyRef.current = null;
        if (queued === null || queued === current) break;
        current = queued;
      }
      if (isMountedRef.current) setSaveState("saved");
    } catch {
      if (isMountedRef.current) {
        setSaveState("idle");
        toastService.show("Could not auto-save the diary note.");
      }
    } finally {
      isSavingRef.current = false;
    }
  }, []);

  const flush = useCallback(() => {
    if (isDeletingRef.current || !isHydratedRef.current) return;

    const value = bodyRef.current;
    if (value === lastSavedBodyRef.current) return;
    if (!entryIdRef.current && value.trim().length === 0) return;

    void persist(value);
  }, [persist]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydratedRef.current) return;
    if (body === lastSavedBodyRef.current) return;
    if (!entryIdRef.current && body.trim().length === 0) return;

    const timer = setTimeout(() => {
      void persist(body);
    }, AUTOSAVE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [body, persist]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", flush);
    return unsubscribe;
  }, [navigation, flush]);

  useEffect(() => {
    return () => flush();
  }, [flush]);

  useEffect(() => {
    if (!entryId) return;

    let cancelled = false;
    loadDiaryEntry(entryId)
      .then((entry) => {
        if (cancelled) return;
        if (!entry) {
          setIsNotFound(true);
          return;
        }
        if (!isDiaryEditable(entry.date)) {
          setIsReadOnly(true);
          return;
        }
        lastSavedBodyRef.current = entry.body;
        isHydratedRef.current = true;
        setBody(entry.body);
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

  async function handleDelete() {
    if (!entryIdRef.current) return;

    isDeletingRef.current = true;
    setIsDeleteDialogOpen(false);
    try {
      await deleteDiaryEntry(entryIdRef.current);
      toastService.show("Diary note deleted");
      navigation.goBack();
    } catch {
      isDeletingRef.current = false;
      toastService.show("Could not delete the diary note.");
    }
  }

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (isNotFound || isReadOnly) {
    return (
      <View className="flex-1 p-4 justify-center">
        <EmptyState
          icon={isReadOnly ? "lock-outline" : "error-outline"}
          title={isReadOnly ? "This note is read-only" : "Note not found"}
          description={
            isReadOnly
              ? "Diary entries can only be edited on the day they were written."
              : "It may have been deleted from this device."
          }
        >
          <View className="gap-2 mt-5 w-full">
            {isReadOnly && entryId ? (
              <Button
                mode="contained"
                icon="print"
                onPress={() =>
                  navigation.replace("diary_print", { entryId })
                }
              >
                Print Note
              </Button>
            ) : null}
            <Button mode="text" onPress={() => navigation.goBack()}>
              Go Back
            </Button>
          </View>
        </EmptyState>
      </View>
    );
  }

  const statusText =
    saveState === "saving"
      ? "Saving…"
      : saveState === "saved"
        ? "Saved"
        : "";

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View className="flex-1 px-4 pt-3 pb-4">
        <View
          className="flex-1 rounded-2xl overflow-hidden"
          style={{ backgroundColor: theme.colors.surface }}
        >
          <Text
            variant="labelSmall"
            weight="bold"
            className="text-zinc-500 px-5 pt-5 pb-3 tracking-widest"
          >
            {todayLabel.toUpperCase()}
          </Text>
          <TextInput
            multiline
            value={body}
            onChangeText={setBody}
            placeholder="Start writing…"
            placeholderTextColor="#71717A"
            autoFocus={!entryId}
            textAlignVertical="top"
            style={{
              flex: 1,
              paddingHorizontal: 20,
              paddingTop: 0,
              paddingBottom: 20,
              color: "#FAFAFA",
              fontSize: 17,
              lineHeight: 27,
              fontFamily: "DMSans_400Regular",
            }}
          />
        </View>

        <View className="flex-row items-center justify-between mt-2 min-h-[40px] pl-1">
          <Text variant="labelSmall" className="text-zinc-500">
            {statusText}
          </Text>
          {entryIdRef.current ? (
            <IconButton
              icon="trash-can-outline"
              size={22}
              iconColor={theme.colors.error}
              onPress={() => setIsDeleteDialogOpen(true)}
              style={{ margin: 0 }}
              accessibilityLabel="Delete note"
            />
          ) : null}
        </View>
      </View>

      <Dialog
        visible={isDeleteDialogOpen}
        onDismiss={() => setIsDeleteDialogOpen(false)}
        title="Delete this note?"
        subtitle="This will permanently remove today's saved note from this device."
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
    </KeyboardAvoidingView>
  );
}
