import { useMutation } from "@tanstack/react-query";
import { type AppListExport, appListSchema, type ImportStarted } from "../../shared/app-list.ts";
import type { ApiError } from "../../shared/errors.ts";
import { answer, api } from "./api.ts";

const FILE = "imageladen-apps.json";

/** Hands the list to the browser as a file to save */
function save(list: AppListExport["list"]) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(list, null, 2)], { type: "application/json" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: FILE });
  link.click();
  // The browser reads the file after the click has returned
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const useExportApps = () =>
  useMutation({
    mutationFn: () => answer<AppListExport>(api["app-list"].$get()),
    onSuccess: (result) => {
      if (result.ok) save(result.data.list);
    },
  });

type Imported = { ok: true; data: ImportStarted } | { ok: false; error: ApiError | "no_list" };

/** Reads a list saved before and starts installing what is missing */
export const useImportApps = () =>
  useMutation({
    mutationFn: async (file: File): Promise<Imported> => {
      const list = appListSchema.safeParse(
        await file
          .text()
          .then(JSON.parse)
          .catch(() => undefined),
      );
      if (!list.success) return { ok: false, error: "no_list" };
      return answer<ImportStarted>(api["app-list"].$post({ json: list.data }));
    },
  });
