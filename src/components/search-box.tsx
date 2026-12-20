import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { m } from "@/paraglide/messages.js";

/** The search field; typing leads to the category and search screen, keeping the chosen category */
export function SearchBox({ value = "", category }: { value?: string; category?: string }) {
  const navigate = useNavigate();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(
      () =>
        navigate({
          to: "/browse",
          search: (previous) => ({
            ...previous,
            q: text === "" ? undefined : text,
            category: category as never,
          }),
          replace: value !== "",
        }),
      250,
    );
    return () => clearTimeout(timer);
  }, [text, value, category, navigate]);
  return (
    <div className="flex">
      <label htmlFor="q" className="sr-only">
        {m.search_label()}
      </label>
      <input
        id="q"
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={m.search_placeholder()}
        className="h-11 min-w-0 flex-[1_1_320px] rounded-full border border-border bg-card px-4 text-foreground placeholder:text-muted-foreground"
      />
    </div>
  );
}
