import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAddFromGithub } from "@/components/add-github";
import { isGithubLink, pastedLink } from "@/lib/links";
import { m } from "@/paraglide/messages.js";

/** The search field; typing leads to the category and search screen, keeping the chosen category */
export function SearchBox({ value = "", category }: { value?: string; category?: string }) {
  const navigate = useNavigate();
  const addFromGithub = useAddFromGithub();
  const [text, setText] = useState(value);
  const open = (link: string) => {
    addFromGithub(link.trim());
    setText(value);
  };
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value || isGithubLink(text)) return;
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
        onChange={(event) => {
          const next = event.target.value;
          // A pasted GitHub link opens "Add from GitHub" right away (PLAN.md, "Part 4: Interface"); one typed key
          // by key would open it at its first letter of the repository, so that one waits for Enter
          if (pastedLink(text, next)) open(next);
          else setText(next);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && isGithubLink(text)) open(text);
        }}
        placeholder={m.search_placeholder()}
        className="h-11 min-w-0 flex-[1_1_320px] rounded-full border border-border bg-card px-4 text-foreground placeholder:text-muted-foreground"
      />
    </div>
  );
}
