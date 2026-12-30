export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateKey(value: string): Date {
  const [year, month, day] = value.substring(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function isValidDate(value?: string): boolean {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isValidTime(value?: string): boolean {
  return !!value && /^\d{2}:\d{2}$/.test(value);
}

export function cleanString(value?: string): string | undefined {
  const clean = value?.trim();
  if (!clean) return undefined;

  const lowered = clean.toLowerCase();
  if (
    lowered === "missing" ||
    lowered === "unknown" ||
    lowered === "null" ||
    lowered === "undefined" ||
    lowered === "mongo-id"
  ) {
    return undefined;
  }

  return clean;
}

export function normalizeRepeat(
  repeat?: Partial<RepeatOptions>
): RepeatOptions {
  if (!repeat?.enabled) {
    return {
      enabled: false,
      frequency: "none",
      interval: 1,
      until: "",
    };
  }

  return {
    enabled: true,
    frequency:
      repeat.frequency && repeat.frequency !== "none"
        ? repeat.frequency
        : "daily",
    interval: Math.max(Number(repeat.interval) || 1, 1),
    until: repeat.until || "",
  };
}

export function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return formatDateKey(date);
}

export function addMonths(dateKey: string, months: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setMonth(date.getMonth() + months);
  return formatDateKey(date);
}

export function addYears(dateKey: string, years: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setFullYear(date.getFullYear() + years);
  return formatDateKey(date);
}

export function userMentionedExplicitDate(message: string): boolean {
  const text = message.toLowerCase();
  return (
    /\d{4}-\d{2}-\d{2}/.test(text) ||
    /\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/.test(text) ||
    /\b(today|tomorrow|yesterday)\b/.test(text) ||
    /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(text) ||
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/.test(text) ||
    /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(text)
  );
}

export interface RepeatOptions {
  enabled: boolean;
  frequency: "none" | "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  until: string;
}
