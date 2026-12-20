import { m } from "@/paraglide/messages.js";
import type { Category } from "../../shared/catalog.ts";

/** The catalog stores category keys; their names are our own texts and are translated (PLAN.md "Localization") */
export const categoryName: Record<Category, () => string> = {
  utilities: m.category_utilities,
  development: m.category_development,
  games: m.category_games,
  multimedia: m.category_multimedia,
  office: m.category_office,
  internet: m.category_internet,
  graphics: m.category_graphics,
  ai: m.category_ai,
  "science-education": m.category_science_education,
  system: m.category_system,
  other: m.category_other,
};
