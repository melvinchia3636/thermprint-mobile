import { describe, it, expect } from "bun:test";
import { estimateTextWidth } from "../../core/textLayout";
import {
  extractYouTubeVideoId,
  formatYouTubeDuration,
  generateYouTubeSvg,
  truncateLines,
  wrapYouTubeTitle,
  youtubeService,
} from "../youtubeService";

describe("YouTube Video ID Parser", () => {
  it("should parse standard watch URLs", () => {
    expect(extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://youtube.com/watch?v=dQw4w9WgXcQ&t=10s")).toBe("dQw4w9WgXcQ");
  });

  it("should parse short youtu.be URLs", () => {
    expect(extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("http://youtu.be/dQw4w9WgXcQ?t=5")).toBe("dQw4w9WgXcQ");
  });

  it("should parse shorts URLs", () => {
    expect(extractYouTubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("should parse embed URLs", () => {
    expect(extractYouTubeVideoId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("should accept raw 11-character video ID", () => {
    expect(extractYouTubeVideoId("dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("should throw error on invalid URLs", () => {
    expect(() => extractYouTubeVideoId("https://google.com")).toThrow();
    expect(() => extractYouTubeVideoId("not-a-url")).toThrow();
  });
});

describe("YouTube Formatting & SVG Composition", () => {
  it("should format durations as minutes or hours", () => {
    expect(formatYouTubeDuration(0)).toBe("0:00");
    expect(formatYouTubeDuration(59)).toBe("0:59");
    expect(formatYouTubeDuration(185)).toBe("3:05");
    expect(formatYouTubeDuration(3725)).toBe("1:02:05");
  });

  it("should wrap titles to the available width", () => {
    const lines = wrapYouTubeTitle(
      "A Very Long YouTube Video Title That Should Wrap Across Lines",
      278,
      16,
    );
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(estimateTextWidth(line, 16)).toBeLessThanOrEqual(278);
    }
  });

  it("should break titles at any character to fill each line", () => {
    const word = "abcdefghij".repeat(10);
    const lines = wrapYouTubeTitle(word, 278, 16);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(estimateTextWidth(line, 16)).toBeLessThanOrEqual(278);
      expect(line).toBe(line.trimEnd());
      expect(line.length).toBeGreaterThan(0);
    }
    // Break-all wrapping must not drop or duplicate characters.
    expect(lines.join("")).toBe(word);
  });

  it("should treat CJK characters as full-width so they stay clear of the QR code", () => {
    const title = "这是一个非常长的中文视频标题用来测试自动换行效果";
    const maxWidth = 286;
    const lines = wrapYouTubeTitle(title, maxWidth, 16);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(estimateTextWidth(line, 16)).toBeLessThanOrEqual(maxWidth);
      expect(line.length).toBeGreaterThan(0);
    }
    expect(lines.join("")).toBe(title);
    // 17 full-width chars fit in 286px at 16px per char.
    expect(lines[0]).toHaveLength(17);
  });

  it("should break wide characters before they reach the QR code", () => {
    const lines = wrapYouTubeTitle("WWWWWWWWWWWWWWWWWWWW", 286, 16);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(estimateTextWidth(line, 16)).toBeLessThanOrEqual(286);
    }
  });

  it("should truncate excess title lines with an ellipsis", () => {
    const lines = truncateLines(["one", "two", "three", "four"], 3);
    expect(lines).toHaveLength(3);
    expect(lines[2].endsWith("..")).toBe(true);
  });

  it("keeps XML special characters literal in SVG text", () => {
    const { svgXml } = generateYouTubeSvg({
      width: 384,
      thumbnailHeight: 216,
      thumbnailDataUri: "data:image/jpeg;base64,AAAA",
      title: "Tom & Jerry <\"test\">",
      authorName: "It's a channel",
      duration: "1:23",
      url: "https://youtu.be/dQw4w9WgXcQ",
    });

    expect(svgXml).toContain(`<![CDATA[Tom & Jerry <"test">]]>`);
    expect(svgXml).toContain(`<![CDATA[It's a channel]]>`);
    expect(svgXml).not.toContain("&apos;");
    expect(svgXml).not.toContain("&amp;");
  });

  it("should build an SVG with a duration badge, title and author", () => {
    const thumbnailHeight = 216;
    const { svgXml, width, height } = generateYouTubeSvg({
      width: 384,
      thumbnailHeight,
      thumbnailDataUri: "data:image/jpeg;base64,AAAA",
      title: "A Very Long YouTube Video Title That Should Wrap Across Lines",
      authorName: "Some Channel",
      duration: "1:23",
      url: "https://youtu.be/dQw4w9WgXcQ",
    });

    expect(width).toBe(384);
    expect(height).toBeGreaterThan(thumbnailHeight);
    expect(svgXml).toContain('<image href="data:image/jpeg;base64,AAAA"');
    expect(svgXml).toContain("A Very Long YouTube");
    expect(svgXml).toContain("Some Channel");

    // Duration badge sits on the thumbnail with white text
    expect(svgXml).toMatch(/rx="4" fill="#000000"/);
    expect(svgXml).toMatch(/fill="#FFFFFF"><!\[CDATA\[1:23\]\]></);

    // QR modules start on the right-hand side of the info band, below the thumbnail
    const qrLeft = 384 - 76 - 6;
    const rects = svgXml.match(/<rect x="([\d.]+)" y="([\d.]+)"[^/]*fill="#000000" \/>/g) ?? [];
    const qrRects = rects.filter((r) => {
      const x = parseFloat(r.match(/x="([\d.]+)"/)![1]);
      const y = parseFloat(r.match(/y="([\d.]+)"/)![1]);
      return x >= qrLeft && y >= thumbnailHeight;
    });
    expect(qrRects.length).toBeGreaterThan(0);
  });

  it("should provide youtubeService singleton instance with service methods", () => {
    const { youtubeService } = require("../youtubeService");
    expect(youtubeService.extractVideoId("dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeService.defaultPrinterWidth).toBe(384);
  });
});
