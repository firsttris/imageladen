import { createContext, type ReactNode, useContext } from "react";
import { useProgress } from "@/lib/installed";
import type { Progress } from "../../shared/installed.ts";

/** One connection to the service's events for the whole interface */
const ProgressContext = createContext<Record<string, Progress>>({});
const LostContext = createContext(false);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const { progress, lost } = useProgress();
  return (
    <LostContext.Provider value={lost}>
      <ProgressContext.Provider value={progress}>{children}</ProgressContext.Provider>
    </LostContext.Provider>
  );
}

export const useAppProgress = (app: string): Progress | undefined => useContext(ProgressContext)[app];

/** Whether the connection to the service has been gone for a while */
export const useServiceLost = (): boolean => useContext(LostContext);
