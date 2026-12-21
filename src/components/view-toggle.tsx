import { LayoutGrid, List } from "lucide-react";
import { useState } from "react";
import { storedView, type View, views } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

const KEY = "imageladen.view";

const read = (): View => {
  try {
    return storedView(localStorage.getItem(KEY));
  } catch {
    return "grid";
  }
};

/** Grid or list for search and categories, kept in the browser so every list opens the way it was left */
export function useView(): [View, (view: View) => void] {
  const [view, setView] = useState(read);
  const choose = (next: View) => {
    setView(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // A browser that keeps nothing still switches, for this page
    }
  };
  return [view, choose];
}

const icon = { grid: LayoutGrid, list: List } as const;
const label = { grid: m.view_grid, list: m.view_list } as const;

export function ViewToggle({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <fieldset aria-label={m.view_label()} className="m-0 flex rounded-full border-0 bg-card p-1">
      {views.map((item) => {
        const Icon = icon[item];
        return (
          <button
            key={item}
            type="button"
            aria-pressed={item === view}
            aria-label={label[item]()}
            title={label[item]()}
            onClick={() => onChange(item)}
            className={cn(
              "flex size-8 cursor-pointer items-center justify-center rounded-full",
              item === view ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
          </button>
        );
      })}
    </fieldset>
  );
}
