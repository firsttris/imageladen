import { errorText } from "@/components/error-notice";
import { Button } from "@/components/ui/button";
import { useOpen } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";

/**
 * Opens an installed app. Without FUSE (`libfuse2`) an AppImage does not mount; the button then says so and
 * offers to start it unpacked (`--appimage-extract-and-run`), which needs no FUSE (PLAN.md, "Settled in step 6").
 */
export function OpenButton({
  id,
  size = "md",
  variant = size === "sm" ? "outline" : "primary",
}: {
  id: string;
  size?: "sm" | "md";
  variant?: "primary" | "outline";
}) {
  const open = useOpen();
  const refused = open.data && !open.data.ok ? open.data.error : undefined;
  return (
    <>
      <Button variant={variant} size={size} disabled={open.isPending} onClick={() => open.mutate({ id })}>
        {m.open()}
      </Button>
      {refused && (
        <span role="alert" className="flex flex-wrap items-center gap-2 text-[13px] text-danger">
          {errorText(refused)}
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
        </span>
      )}
    </>
  );
}
