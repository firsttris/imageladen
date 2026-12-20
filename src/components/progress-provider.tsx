import { createContext, type ReactNode, useContext } from "react";
import { useProgress } from "@/lib/installed";
import type { Progress } from "../../shared/installed.ts";

/** One connection to the service's events for the whole interface */
const ProgressContext = createContext<Record<string, Progress>>({});

export function ProgressProvider({ children }: { children: ReactNode }) {
  return <ProgressContext.Provider value={useProgress()}>{children}</ProgressContext.Provider>;
}

export const useAppProgress = (app: string): Progress | undefined => useContext(ProgressContext)[app];
