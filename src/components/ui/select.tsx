import * as Primitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type SelectOption<V extends string> = { value: V; label: string; hint?: string };

/**
 * The one dropdown of the interface (shadcn's Select on Radix): a trigger that looks like the outline buttons
 * beside it and a list in the card colours, operable with the keyboard. `label` names it for screen readers.
 */
export function Select<V extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
  className,
}: {
  value: V;
  options: SelectOption<V>[];
  onChange: (value: V) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Primitive.Root
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        const option = options.find((item) => item.value === next);
        if (option) onChange(option.value);
      }}
    >
      <Primitive.Trigger
        aria-label={label}
        className={cn(
          "inline-flex h-10 min-w-36 cursor-pointer items-center justify-between gap-2 rounded-lg border border-muted bg-transparent px-3.5 text-sm font-medium text-foreground hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:bg-card",
          className,
        )}
      >
        <Primitive.Value />
        <Primitive.Icon>
          <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" />
        </Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border border-border bg-card p-1 text-foreground shadow-xl"
        >
          <Primitive.Viewport>
            {options.map((option) => (
              <Primitive.Item
                key={option.value}
                value={option.value}
                className="relative flex cursor-pointer flex-col rounded-lg py-2 pr-9 pl-3 text-sm outline-none select-none data-highlighted:bg-muted"
              >
                <Primitive.ItemText>{option.label}</Primitive.ItemText>
                {option.hint && <span className="text-xs text-muted-foreground">{option.hint}</span>}
                <Primitive.ItemIndicator className="absolute top-2.5 right-3">
                  <Check aria-hidden="true" className="size-4 text-accent" />
                </Primitive.ItemIndicator>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
