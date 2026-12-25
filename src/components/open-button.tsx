import { errorText } from "@/components/error-notice";
import { Button } from "@/components/ui/button";
import { useOpen, useSwitchVersion } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";
import { type InstalledApp, versionBefore } from "../../shared/installed.ts";
import { displayVersion } from "../../shared/tag.ts";

/**
 * Opens an installed app. Without FUSE (`libfuse2`) an AppImage does not mount; the button then says so and
 * offers to start it unpacked (`--appimage-extract-and-run`), which needs no FUSE (PLAN.md, "Settled in step 6").
 * When it does not start soon after an update, the version before is one click away; it is pinned, as the next
 * update would only bring the broken one back.
 */
export function OpenButton({
  app,
  size = "md",
  variant = size === "sm" ? "outline" : "primary",
}: {
  app: InstalledApp;
  size?: "sm" | "md";
  variant?: "primary" | "outline";
}) {
  const { id } = app;
  const open = useOpen();
  const goBack = useSwitchVersion();
  const before = versionBefore(app);
  const refused = open.data && !open.data.ok ? open.data.error : undefined;
  const notBack = goBack.data && !goBack.data.ok ? goBack.data.error : undefined;
  const back = (version: string) =>
    goBack.mutate({ id, version, pin: true }, { onSuccess: (answer) => answer.ok && open.reset() });
  const start = () => {
    goBack.reset();
    open.mutate({ id });
  };
  return (
    <>
      <Button variant={variant} size={size} disabled={open.isPending} onClick={start}>
        {m.open()}
      </Button>
      {refused && (
        <span role="alert" className="flex flex-wrap items-center gap-2 text-[13px] text-danger">
          {errorText(notBack ?? refused)}
          {refused.code === "fuse_missing" && (
            <Button
              variant="outline"
              size="sm"
              disabled={open.isPending}
              onClick={() => open.mutate({ id, extractAndRun: true })}
            >
              {m.open_unpacked()}
            </Button>
          )}
          {refused.code === "open_failed" && before && (
            <Button variant="outline" size="sm" disabled={goBack.isPending} onClick={() => back(before)}>
              {m.open_go_back({ version: displayVersion(before) })}
            </Button>
          )}
        </span>
      )}
    </>
  );
}
