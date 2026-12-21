import { queryOptions, useMutation } from "@tanstack/react-query";
import type { SelfStatus } from "../../shared/self.ts";
import { answer, api } from "./api.ts";

/** Imageladen itself: the running version, the installed one and a newer release (server/self/update.ts) */
export const selfQuery = queryOptions({
  queryKey: ["self"],
  queryFn: () => answer<SelfStatus>(api.self.$get()),
});

/** Starts the installed version and ends the running one; the new one opens its own window */
export const useRestart = () =>
  useMutation({ mutationFn: () => answer<{ restarting: true }>(api.self.restart.$post()) });
