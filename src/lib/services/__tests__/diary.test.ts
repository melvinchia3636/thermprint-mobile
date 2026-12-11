import { describe, it, expect } from "bun:test";
import {
  DIARY_CONTENT_WIDTH,
  DIARY_WIDTH,
  formatDiaryDate,
  generateDiaryNote,
  isDiaryEditable,
  wrapDiaryText,
  diaryService,
} from "../diaryService";
import { estimateTextWidth } from "../../core/textLayout";

describe("Diary note formatting", () => {
  it("formats the date header", () => {
    expect(formatDiaryDate("2026-12-11")).toBe("11 December 2026");
    expect(formatDiaryDate("not-a-date")).toBe("not-a-date");
  });

  it("only allows editing on the day the note was written", () => {
    expect(isDiaryEditable("2026-12-11", "2026-12-11")).toBe(true);
    expect(isDiaryEditable("2026-12-10", "2026-12-11")).toBe(false);
    expect(isDiaryEditable("2026-12-12", "2026-12-11")).toBe(false);
  });

  it("renders a date header and the note body", () => {
    const note = generateDiaryNote({
      date: "2026-12-11",
      body: "Bought milk and fed the calves.",
    });

    expect(note.dateLabel).toBe("11 December 2026");
    expect(note.width).toBe(DIARY_WIDTH);
    expect(note.height).toBeGreaterThan(0);
    expect(note.svgXml).toContain("11 December 2026");
    expect(note.svgXml).toContain("Bought milk and fed the calves.");
  });

  it("keeps apostrophes and special characters literal in the SVG text", () => {
    const note = generateDiaryNote({
      date: "2026-12-11",
      body: `5 < 6 & "quoted" 'text'`,
    });

    expect(note.svgXml).toContain(
      `<![CDATA[5 < 6 & "quoted" 'text']]>`,
    );
    expect(note.svgXml).not.toContain("&apos;");
    expect(note.svgXml).not.toContain("&amp;");
  });

  it("keeps blank lines between paragraphs", () => {
    expect(wrapDiaryText("first\n\nsecond")).toEqual([
      "first",
      "",
      "second",
    ]);
  });

  it("drops trailing blank lines", () => {
    expect(wrapDiaryText("first\n\n\n")).toEqual(["first"]);
  });

  it("wraps long lines within the printable width", () => {
    const text =
      "Today the herd was moved to the north paddock and the fence by the " +
      "water trough was checked before the afternoon milking session.";
    const lines = wrapDiaryText(text);

    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(estimateTextWidth(line, 15)).toBeLessThanOrEqual(
        DIARY_CONTENT_WIDTH,
      );
    }
    expect(lines.join(" ")).toBe(text);
  });

  it("breaks words that are longer than a line without losing characters", () => {
    const word = "abcdefghij".repeat(20);
    const lines = wrapDiaryText(word);

    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(estimateTextWidth(line, 15)).toBeLessThanOrEqual(
        DIARY_CONTENT_WIDTH,
      );
    }
    expect(lines.join("")).toBe(word);
  });

  it("treats CJK characters as full-width", () => {
    const text = "今天的牛奶产量比昨天高一些";
    const lines = wrapDiaryText(text, 100, 15);

    for (const line of lines) {
      expect(estimateTextWidth(line, 15)).toBeLessThanOrEqual(100);
    }
    expect(lines.join("")).toBe(text);
  });

  it("grows the print height with the number of lines", () => {
    const short = generateDiaryNote({ date: "2026-12-11", body: "One line" });
    const long = generateDiaryNote({
      date: "2026-12-11",
      body: "Line\n".repeat(10),
    });

    expect(long.height).toBeGreaterThan(short.height);
  });

  it("exposes a service instance", () => {
    expect(diaryService.printerWidth).toBe(DIARY_WIDTH);
    const data = diaryService.generatePrintData("2026-12-11", "Hello");
    expect(data.svgXml).toContain("Hello");
  });
});
