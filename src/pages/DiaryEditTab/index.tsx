import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, TextInput, View } from "react-native";
import { ActivityIndicator, Button, useTheme } from "react-native-paper";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import dayjs from "dayjs";
import { EmptyState } from "@/components/EmptyState";
import { Text } from "@/components/Text";
import { toastService, type RootStackParamList } from "@/lib/core";
import {
  isDiaryEditable,
  loadDiaryEntry,
  saveDiaryEntry,
} from "@/lib/services";

type Props = NativeStackScreenProps<RootStackParamList, "diary_edit">;

const AUTOSAVE_DELAY_MS = 600;

export function DiaryEditTab({ route, navigation }: Props) {
  const theme = useTheme();
  const entryId = route.params?.entryId;

  const [initialBody, setInitialBody] = useState<string | null>(
    entryId ? null : "",
  );
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [isNotFound, setIsNotFound] = useState(false);
  const [availableHeight, setAvailableHeight] = useState<number | null>(null);

  const containerRef = useRef<View>(null);
  const keyboardScreenYRef = useRef<number | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const todayKey = dayjs().format("YYYY-MM-DD");
  const todayLabel = dayjs().format("dddd, D MMMM YYYY");

  const entryIdRef = useRef<string | null>(entryId ?? null);
  const bodyRef = useRef("");
  const lastSavedBodyRef = useRef("");
  const isHydratedRef = useRef(!entryId);
  const isSavingRef = useRef(false);
  const queuedBodyRef = useRef<string | null>(null);

  const persist = useCallback(async (value: string) => {
    if (!entryIdRef.current && value.trim().length === 0) return;

    if (isSavingRef.current) {
      queuedBodyRef.current = value;
      return;
    }

    isSavingRef.current = true;

    let current = value;
    try {
      while (true) {
        const saved = await saveDiaryEntry({
          id: entryIdRef.current ?? undefined,
          date: dayjs().format("YYYY-MM-DD"),
          body: current,
        });
        entryIdRef.current = saved.id;
        lastSavedBodyRef.current = current;

        const queued = queuedBodyRef.current;
        queuedBodyRef.current = null;
        if (queued === null || queued === current) break;
        current = queued;
      }
    } catch {
      toastService.show("Could not auto-save the diary note.");
    } finally {
      isSavingRef.current = false;
    }
  }, []);

  const clearSaveTimer = useCallback(() => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const flush = useCallback(() => {
    clearSaveTimer();
    if (!isHydratedRef.current) return;

    const value = bodyRef.current;
    if (value === lastSavedBodyRef.current) return;
    if (!entryIdRef.current && value.trim().length === 0) return;

    void persist(value);
  }, [clearSaveTimer, persist]);

  const handleChangeText = useCallback(
    (text: string) => {
      bodyRef.current = text;
      clearSaveTimer();

      if (!entryIdRef.current && text.length === 0) return;

      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        void persist(text);
      }, AUTOSAVE_DELAY_MS);
    },
    [clearSaveTimer, persist],
  );

  const updateAvailableHeight = useCallback((screenY: number | null) => {
    if (screenY === null) {
      setAvailableHeight(null);
      return;
    }

    containerRef.current?.measureInWindow((_x, y) => {
      if (keyboardScreenYRef.current !== screenY) return;
      const height = screenY - y;
      setAvailableHeight(height > 0 ? height : null);
    });
  }, []);

  useEffect(() => {
    const showSubscription = Keyboard.addListener(
      "keyboardDidShow",
      (event) => {
        const { screenY } = event.endCoordinates;
        keyboardScreenYRef.current = screenY;
        updateAvailableHeight(screenY);
      },
    );
    const hideSubscription = Keyboard.addListener("keyboardDidHide", () => {
      keyboardScreenYRef.current = null;
      setAvailableHeight(null);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [updateAvailableHeight]);

  const handleContainerLayout = useCallback(() => {
    if (keyboardScreenYRef.current !== null) {
      updateAvailableHeight(keyboardScreenYRef.current);
    }
  }, [updateAvailableHeight]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", flush);
    return unsubscribe;
  }, [navigation, flush]);

  useEffect(() => () => flush(), [flush]);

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

        bodyRef.current = entry.body;
        lastSavedBodyRef.current = entry.body;
        isHydratedRef.current = true;
        setInitialBody(entry.body);
      })
      .catch(() => {
        if (!cancelled) setIsNotFound(true);
      });

    return () => {
      cancelled = true;
    };
  }, [entryId]);

  const isLoading = initialBody === null && !isReadOnly && !isNotFound;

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

  const isKeyboardOpen = availableHeight !== null;

  return (
    <View
      ref={containerRef}
      onLayout={handleContainerLayout}
      className={isKeyboardOpen ? "px-4 pt-3" : "flex-1 px-4 pt-3 pb-4"}
      style={isKeyboardOpen ? { height: availableHeight } : undefined}
    >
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
          defaultValue={initialBody ?? ""}
          onChangeText={handleChangeText}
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
            fontSize: 15,
            lineHeight: 23,
            fontFamily: "DMSans_400Regular",
          }}
        />
      </View>
    </View>
  );
}
