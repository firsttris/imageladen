import { useQuery } from "@tanstack/react-query";
import { AppIcon } from "@/components/app-icon";
import { appQuery } from "@/lib/api";
import type { InstalledApp } from "../../shared/installed.ts";

/** An installed app's icon from the catalog; the letter tile for an app that is not from it, or no longer in it */
export function InstalledIcon({ app }: { app: InstalledApp }) {
  const entry = useQuery({ ...appQuery(app.id), enabled: app.source === "catalog" });
  // Its space stays empty until the catalog answers, so no letter flashes up before the icon
  if (entry.isLoading) return <div aria-hidden="true" className="size-14 flex-none" />;
  return <AppIcon id={app.id} name={app.name} icon={entry.data?.ok ? entry.data.data.icon : ""} />;
}
