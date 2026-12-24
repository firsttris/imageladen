import { useState } from "react";
import { errorText } from "@/components/error-notice";
import { Button } from "@/components/ui/button";
import { useRemove } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";
import type { InstalledApp } from "../../shared/installed.ts";

/** Removing asks once more in place: the first click arms the button, the second removes */
export function RemoveButton({ app, size = "sm" }: { app: InstalledApp; size?: "sm" | "md" }) {
  const [armed, setArmed] = useState(false);
  const remove = useRemove();
  const refused = remove.data && !remove.data.ok ? remove.data.error : undefined;
  return (
    <>
      <Button
        variant="danger"
        size={size}
        disabled={remove.isPending}
        onClick={() => (armed ? remove.mutate(app.id) : setArmed(true))}
        onBlur={() => setArmed(false)}
      >
        {armed ? m.remove_confirm({ name: app.name }) : m.remove()}
      </Button>
      {refused && (
        <span role="alert" className="text-[13px] text-danger">
          {errorText(refused)}
        </span>
      )}
    </>
  );
}
