/**
 * Formatting Service
 * 
 * Converts raw AI responses into structured, formatted blocks for clean display.
 * Supports markdown-to-component mapping for headings, bold text, bullet points, etc.
 */

import {
  FormattedBlock,
  FormattedResponse,
  WeatherDataPoint,
  FormattedWeather,
  FormattedMovie,
} from "./types";

/**
 * Parses raw text into structured formatted blocks.
 * Handles markdown syntax: headings, bold, italic, bullet lists, numbered lists, etc.
 */
export function formatResponse(
  rawText: string
): FormattedResponse {
  const lines = rawText.split("\n");
  const blocks: FormattedBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip empty lines
    if (!trimmed) {
      i++;
      continue;
    }

    // Heading 1: # Text
    const h1Match = trimmed.match(/^#\s+(.+)$/);
    if (h1Match) {
      blocks.push({
        type: "heading-1",
        content: h1Match[1].trim(),
        level: 1,
      });
      i++;
      continue;
    }

    // Heading 2: ## Text
    const h2Match = trimmed.match(/^##\s+(.+)$/);
    if (h2Match) {
      blocks.push({
        type: "heading-2",
        content: h2Match[1].trim(),
        level: 2,
      });
      i++;
      continue;
    }

    // Heading 3: ### Text
    const h3Match = trimmed.match(/^###\s+(.+)$/);
    if (h3Match) {
      blocks.push({
        type: "heading-3",
        content: h3Match[1].trim(),
        level: 3,
      });
      i++;
      continue;
    }

    // Bullet list: - Text or * Text
    const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      const bulletItems: string[] = [];
      while (i < lines.length) {
        const bMatch = lines[i].trim().match(/^[-*]\s+(.+)$/);
        if (bMatch) {
          bulletItems.push(bMatch[1].trim());
          i++;
        } else {
          break;
        }
      }
      blocks.push({
        type: "bullet-list",
        content: bulletItems.join("\n"),
        children: bulletItems.map((item) => ({
          type: "paragraph",
          content: item,
        })),
      });
      continue;
    }

    // Numbered list: 1. Text
    const numberedMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (numberedMatch) {
      const numberedItems: string[] = [];
      while (i < lines.length) {
        const nMatch = lines[i].trim().match(/^\d+\.\s+(.+)$/);
        if (nMatch) {
          numberedItems.push(nMatch[1].trim());
          i++;
        } else {
          break;
        }
      }
      blocks.push({
        type: "numbered-list",
        content: numberedItems.join("\n"),
        children: numberedItems.map((item) => ({
          type: "paragraph",
          content: item,
        })),
      });
      continue;
    }

    // Blockquote: > Text
    const blockquoteMatch = trimmed.match(/^>\s+(.+)$/);
    if (blockquoteMatch) {
      blocks.push({
        type: "blockquote",
        content: blockquoteMatch[1].trim(),
      });
      i++;
      continue;
    }

    // Code block: ``` or ~~~
    const codeMatch = trimmed.match(/^```(\w*)$/);
    if (codeMatch) {
      const language = codeMatch[1] || "text";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // Skip closing ```
      blocks.push({
        type: "code-block",
        content: codeLines.join("\n"),
        metadata: { language },
      });
      continue;
    }

    // Horizontal rule: --- or ***
    if (trimmed.match(/^[-*]{3,}$/)) {
      blocks.push({
        type: "horizontal-rule",
        content: "",
      });
      i++;
      continue;
    }

    // Regular paragraph - collect consecutive non-empty lines
    const paragraphLines: string[] = [];
    while (i < lines.length) {
      const currentTrimmed = lines[i].trim();
      if (
        !currentTrimmed ||
        currentTrimmed.match(/^#\s/) ||
        currentTrimmed.match(/^##\s/) ||
        currentTrimmed.match(/^###\s/) ||
        currentTrimmed.match(/^[-*]\s/) ||
        currentTrimmed.match(/^\d+\.\s/) ||
        currentTrimmed.match(/^>\s/) ||
        currentTrimmed.match(/^```/) ||
        currentTrimmed.match(/^[-*]{3,}$/)
      ) {
        break;
      }
      paragraphLines.push(currentTrimmed);
      i++;
    }

    if (paragraphLines.length > 0) {
      blocks.push({
        type: "paragraph",
        content: paragraphLines.join(" "),
      });
    }
  }

  const hasBullets = blocks.some((b) => b.type === "bullet-list");
  const hasHeadings = blocks.some(
    (b) => b.type === "heading-1" || b.type === "heading-2" || b.type === "heading-3"
  );
  const hasBold = rawText.includes("**");
  const wordCount = rawText.split(/\s+/).filter((w) => w.length > 0).length;

  return {
    blocks,
    rawText,
    hasBullets,
    hasHeadings,
    hasBold,
    wordCount,
  };
}

/**
 * Formats weather data into structured blocks.
 */
export function formatWeatherData(
  city: string,
  forecasts: WeatherDataPoint[]
): FormattedWeather {
  const dataPoints: WeatherDataPoint[] = forecasts.map((f) => ({
    day: f.day,
    high: f.high,
    low: f.low,
    rain: f.rain,
    conditions: f.conditions,
  }));

  const summary = dataPoints
    .map(
      (dp) =>
        `${dp.day}: High ${dp.high}°C, Low ${dp.low}°C${
          dp.rain && dp.rain > 0 ? `, Rain ${dp.rain}mm` : ""
        }`
    )
    .join("; ");

  return {
    city,
    dataPoints,
    summary,
  };
}

/**
 * Formats movie data into structured blocks.
 */
export function formatMovieData(
  title: string,
  year: string,
  rating: number,
  overview: string,
  media_type: string
): FormattedMovie {
  const keyPoints: string[] = [
    `Title: ${title}`,
    `Year: ${year}`,
    `Rating: ${rating}/10`,
    `Type: ${media_type}`,
    `Overview: ${overview}`,
  ];

  return {
    title,
    year,
    rating,
    overview,
    media_type,
    keyPoints,
  };
}

/**
 * Escapes HTML special characters.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Converts bold markdown (**text**) to HTML <strong> tags.
 */
export function formatBold(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

/**
 * Converts italic markdown (*text*) to HTML <em> tags.
 */
export function formatItalic(text: string): string {
  return text.replace(/\*(.+?)\*/g, "<em>$1</em>");
}

/**
 * Converts markdown links [text](url) to HTML <a> tags.
 */
export function formatLinks(text: string): string {
  return text.replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
}
