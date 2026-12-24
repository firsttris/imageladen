import { baseLocale, isLocale, type Locale, locales, overwriteGetLocale } from "@/paraglide/runtime.js";
import { type Settings, themeSchema } from "../../shared/settings.ts";

/**
 * Language and colours as chosen in the settings (PLAN.md, "Part 4: Interface" 8). The service stores the choice;
 * the browser keeps a copy, so the interface starts with it instead of changing once the settings have arrived.
 */
export type Appearance = Pick<Settings, "language" | "theme">;

const KEY = "imageladen.appearance";

const SYSTEM: Appearance = { language: "system", theme: "system" };

/** The copy as stored, whatever it holds: a value that does not fit counts as "system" */
export function storedAppearance(text: string | null): Appearance {
  try {
    const { language, theme } = JSON.parse(text ?? "{}") as Partial<Appearance>;
    return {
      language: isLocale(language) ? language : "system",
      theme: themeSchema.safeParse(theme).data ?? "system",
    };
  } catch {
    return SYSTEM;
  }
}

/** The language to show: the chosen one, else the browser's first that the interface speaks */
export const localeFor = (language: Appearance["language"], preferred: readonly string[]): Locale =>
  language !== "system"
    ? language
    : (preferred
        .map((tag) => tag.toLowerCase().split("-")[0])
        .flatMap((tag) => locales.filter((locale) => locale === tag))[0] ?? baseLocale);

/** Puts language and colours in place; the texts change with the next rendering */
function apply({ language, theme }: Appearance): void {
  const locale = localeFor(language, navigator.languages);
  overwriteGetLocale(() => locale);
  document.documentElement.lang = locale;
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

/** On start, before anything is drawn: the browser's copy */
export function applyStoredAppearance(): Appearance {
  const read = () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  };
  const appearance = storedAppearance(read());
  apply(appearance);
  return appearance;
}

/** What the settings say, once they are there or have changed */
export function applyAppearance({ language, theme }: Appearance): void {
  apply({ language, theme });
  try {
    localStorage.setItem(KEY, JSON.stringify({ language, theme }));
  } catch {
    // A browser that keeps nothing takes the settings a moment later on the next start
  }
}
