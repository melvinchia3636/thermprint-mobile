import dayjs from "dayjs";
import { estimateTextWidth } from "../core/textLayout";
import {
  sendPrintJob,
  type PrintSettingsOptions,
} from "../core/printerService";

export const DEFAULT_DIARY_SETTINGS: PrintSettingsOptions = {
  quality: 49,
  speed: 20,
  energy: 2000,
  chunkRows: 20,
  chunkDelayMs: 0,
  feed: 100,
};

export const DIARY_WIDTH = 384;
export const DIARY_CONTENT_WIDTH = 352;

const PADDING_X = 16;
const DATE_FONT_SIZE = 19;
const DATE_BASELINE = 42;
const RULE_Y = 54;
const BODY_FONT_SIZE = 15;
const BODY_LINE_HEIGHT = 22;
const BODY_FIRST_BASELINE = 78;
const BOTTOM_PAD = 20;

const FONT_BOLD = "DMSans_700Bold, DM Sans, sans-serif";
const FONT_REGULAR = "DMSans_400Regular, DM Sans, sans-serif";

export interface DiaryNoteInput {
  date: string;
  body: string;
}

export interface DiaryPrintData {
  dateLabel: string;
  width: number;
  height: number;
  lines: string[];
  svgXml: string;
}

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function formatDiaryDate(
  date: string,
  format: string = "D MMMM YYYY",
): string {
  const parsed = dayjs(date);
  return parsed.isValid() ? parsed.format(format) : date;
}

/** Diary entries can only be edited on the day they were written. */
export function isDiaryEditable(
  date: string,
  today: string = dayjs().format("YYYY-MM-DD"),
): boolean {
  return date === today;
}

function breakLongWord(
  word: string,
  maxWidth: number,
  fontSize: number,
): string[] {
  const chunks: string[] = [];
  let current = "";

  for (const char of word) {
    const next = current + char;
    if (current.length > 0 && estimateTextWidth(next, fontSize) > maxWidth) {
      chunks.push(current);
      current = char;
    } else {
      current = next;
    }
  }

  if (current.length > 0) chunks.push(current);
  return chunks.length > 0 ? chunks : [""];
}

/**
 * Wrap a plain-text note to the printable width. Explicit newlines are kept
 * (blank lines included), words wrap at spaces, and words longer than a line
 * are broken character by character. Trailing blank lines are dropped.
 */
export function wrapDiaryText(
  text: string,
  maxWidth: number = DIARY_CONTENT_WIDTH,
  fontSize: number = BODY_FONT_SIZE,
): string[] {
  const normalized = text.replace(/\r\n?/g, "\n");
  const lines: string[] = [];

  for (const paragraph of normalized.split("\n")) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);

    if (words.length === 0) {
      lines.push("");
      continue;
    }

    let current = "";
    for (const word of words) {
      const candidate = current.length > 0 ? `${current} ${word}` : word;
      if (estimateTextWidth(candidate, fontSize) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current.length > 0) {
        lines.push(current);
        current = "";
      }

      if (estimateTextWidth(word, fontSize) <= maxWidth) {
        current = word;
        continue;
      }

      const chunks = breakLongWord(word, maxWidth, fontSize);
      lines.push(...chunks.slice(0, -1));
      current = chunks[chunks.length - 1];
    }

    if (current.length > 0) lines.push(current);
  }

  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  return lines;
}

export function generateDiaryNote({
  date,
  body,
}: DiaryNoteInput): DiaryPrintData {
  const dateLabel = formatDiaryDate(date);
  const lines = wrapDiaryText(body);
  const lastBaseline =
    lines.length > 0
      ? BODY_FIRST_BASELINE + (lines.length - 1) * BODY_LINE_HEIGHT
      : BODY_FIRST_BASELINE;
  const height = lastBaseline + BOTTOM_PAD;

  const bodyXml = lines
    .map((line, index) => {
      if (line.length === 0) return "";
      const y = BODY_FIRST_BASELINE + index * BODY_LINE_HEIGHT;
      return `<text x="${PADDING_X}" y="${y}" font-size="${BODY_FONT_SIZE}" font-family="${FONT_REGULAR}" fill="#000000">${escapeXmlText(line)}</text>`;
    })
    .filter(Boolean)
    .join("\n  ");

  const svgXml = `<svg width="${DIARY_WIDTH}" height="${height}" viewBox="0 0 ${DIARY_WIDTH} ${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${DIARY_WIDTH}" height="${height}" fill="#FFFFFF"/>
  <text x="${DIARY_WIDTH / 2}" y="${DATE_BASELINE}" font-size="${DATE_FONT_SIZE}" font-weight="bold" font-family="${FONT_BOLD}" text-anchor="middle" fill="#000000">${escapeXmlText(dateLabel)}</text>
  <line x1="${PADDING_X}" y1="${RULE_Y}" x2="${DIARY_WIDTH - PADDING_X}" y2="${RULE_Y}" stroke="#000000" stroke-width="1.5"/>
  ${bodyXml}
</svg>`;

  return {
    dateLabel,
    width: DIARY_WIDTH,
    height,
    lines,
    svgXml,
  };
}

export class DiaryService {
  readonly printerWidth: number = DIARY_WIDTH;
  readonly defaultSettings: PrintSettingsOptions = DEFAULT_DIARY_SETTINGS;

  generatePrintData(date: string, body: string): DiaryPrintData {
    return generateDiaryNote({ date, body });
  }

  async print(
    date: string,
    body: string,
    viewRef?: import("../core/viewRasterizer").ViewCaptureTarget,
    settings: Partial<PrintSettingsOptions> = {},
  ): Promise<DiaryPrintData> {
    if (!viewRef) {
      throw new Error("Diary preview is not ready. Please try again.");
    }

    const { rasterizeViewToNibbles } = await import("../core/viewRasterizer");
    const rasterized = await rasterizeViewToNibbles(viewRef, DIARY_WIDTH);
    const mergedSettings = { ...this.defaultSettings, ...settings };

    await sendPrintJob(rasterized.nibbleData, rasterized.width, mergedSettings);
    return this.generatePrintData(date, body);
  }
}

export const diaryService = new DiaryService();
