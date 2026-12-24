import { getLocale } from "@/paraglide/runtime.js";

/** Numbers and dates in the interface's language */
export const formatNumber = (value: number, locale = getLocale()) =>
  new Intl.NumberFormat(locale).format(value);

/** "312 MB", "1.4 GB": what a file or an app takes on disk */
export function formatSize(bytes: number, locale = getLocale()): string {
  const megabytes = bytes / 1024 / 1024;
  const [value, unit] =
    megabytes < 1000 ? [Math.ceil(megabytes), "megabyte"] : [megabytes / 1024, "gigabyte"];
  return new Intl.NumberFormat(locale, { style: "unit", unit, maximumFractionDigits: 1 }).format(value);
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** "3 days ago", "vor 3 Tagen"; a date that cannot be read stays as it is */
export function formatRelative(date: string, locale = getLocale(), now = Date.now()): string {
  const time = Date.parse(date);
  if (Number.isNaN(time)) return date;
  const seconds = (time - now) / 1000;
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const [unit, size] = UNITS.find(([, size]) => Math.abs(seconds) >= size) ?? ["minute", 60];
  return format.format(Math.round(seconds / size), unit);
}

export const formatDateTime = (date: string, locale = getLocale()) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));

/** A text of featured.json in the interface's language, English when it has none */
export const localized = (texts: Record<string, string>, locale = getLocale()) =>
  texts[locale] ?? texts.en ?? Object.values(texts)[0] ?? "";
