import { useState } from "react";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

const KEY = "imageladen.established";

const read = (): boolean => {
  try {
    return localStorage.getItem(KEY) === "true";
  } catch {
    return false;
  }
};

/** Whether lists leave out small, old and archived projects, kept in the browser like the view */
export function useEstablished(): [boolean, (active: boolean) => void] {
  const [active, setActive] = useState(read);
  const choose = (next: boolean) => {
    setActive(next);
    try {
      localStorage.setItem(KEY, String(next));
    } catch {
      // A browser that keeps nothing still switches, for this page
    }
  };
  return [active, choose];
}

export function EstablishedToggle({
  active,
  onChange,
}: {
  active: boolean;
  onChange: (active: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={m.established_hint()}
      onClick={() => onChange(!active)}
      className={cn(
        "cursor-pointer rounded-full border px-4 py-2 text-[13px] font-medium",
        active
          ? "border-accent bg-card text-foreground"
          : "border-border bg-transparent text-muted-foreground",
      )}
    >
      {m.established_only()}
    </button>
  );
}
