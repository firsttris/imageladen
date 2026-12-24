import * as Primitive from "@radix-ui/react-dropdown-menu";
import { EllipsisVertical } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";

export type MenuItem = { label: string; icon: ReactNode; danger?: boolean; onSelect: () => void };

/**
 * A button with three dots that opens a menu, for what is rarely needed (shadcn's Dropdown Menu on Radix, looking
 * like the list of `Select`).
 */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Primitive.Root modal={false}>
      <Primitive.Trigger
        ref={trigger}
        aria-label={label}
        title={label}
        className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-muted bg-transparent text-foreground hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=open]:bg-card"
      >
        <EllipsisVertical aria-hidden="true" className="size-4" />
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          align="end"
          sideOffset={6}
          onCloseAutoFocus={(event) => {
            // What an item put in the button's place has the focus already; else it goes back to the button
            if (!trigger.current?.isConnected) event.preventDefault();
          }}
          className="z-50 min-w-48 rounded-xl border border-border bg-card p-1 text-foreground shadow-xl"
        >
          {items.map((item) => (
            <Primitive.Item
              key={item.label}
              onSelect={item.onSelect}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm outline-none select-none data-highlighted:bg-muted [&_svg]:size-4",
                item.danger && "text-danger",
              )}
            >
              {item.icon}
              {item.label}
            </Primitive.Item>
          ))}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
