import { useEffect, useRef, useState } from "react";
import { errorText } from "@/components/error-notice";
import { Button } from "@/components/ui/button";
import { useRemove } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";
import type { InstalledApp } from "../../shared/installed.ts";

type Size = "sm" | "md";

/** The question before an app is removed, in the place of the buttons it was asked from; Escape means no */
export function RemoveConfirm({
  app,
  size = "sm",
  onCancel,
}: {
  app: InstalledApp;
  size?: Size;
  onCancel: () => void;
}) {
  const remove = useRemove();
  const refused = remove.data && !remove.data.ok ? remove.data.error : undefined;
  const confirm = useRef<HTMLButtonElement>(null);
  // The button it was asked from is gone, so the keyboard goes on here
  useEffect(() => confirm.current?.focus(), []);
  return (
    <>
      <Button
        ref={confirm}
        variant="danger"
        size={size}
        disabled={remove.isPending}
        onClick={() => remove.mutate(app.id)}
        onKeyDown={(event) => event.key === "Escape" && onCancel()}
      >
        {m.remove_confirm({ name: app.name })}
      </Button>
      <Button variant="outline" size={size} onClick={onCancel}>
        {m.cancel()}
      </Button>
      {refused && (
        <span role="alert" className="text-[13px] text-danger">
          {errorText(refused)}
        </span>
      )}
    </>
  );
}

/** Remove, and once clicked the question in its place */
export function RemoveButton({ app, size = "sm" }: { app: InstalledApp; size?: Size }) {
  const [asking, setAsking] = useState(false);
  if (asking) return <RemoveConfirm app={app} size={size} onCancel={() => setAsking(false)} />;
  return (
    <Button variant="danger" size={size} onClick={() => setAsking(true)}>
      {m.remove()}
    </Button>
  );
}
