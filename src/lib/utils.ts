import { type ClassValue, clsx } from "clsx";

/** Class names from strings and conditions; nothing here overrides a class given before, so they are only joined */
export const cn = (...inputs: ClassValue[]) => clsx(inputs);
