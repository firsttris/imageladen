import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useAddFromGithub } from "@/components/add-github";
import { isGithubLink, pastedLink } from "@/lib/links";
import { m } from "@/paraglide/messages.js";
import { categorySchema } from "../../shared/catalog.ts";

/** The pages with the search field */
const SEARCH_PAGES = ["/", "/browse"];

/**
 * The search field of Discover and the category and search screen; typing leads to the latter, keeping the chosen
 * category. The layout shows it, not the pages: as one field that stays through the change of page, it keeps the
 * focus and the letters typed meanwhile.
 */
export function SearchBox({ onSearchKey }: { onSearchKey: () => void }) {
  useSearchKeys(onSearchKey);
  const page = useRouterState({ select: (state) => state.location.pathname });
  return SEARCH_PAGES.includes(page) ? <Field /> : null;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select, [role=combobox]"));

/** `/` and Ctrl+K lead to the search field from anywhere, as on GitHub; an open dialog keeps the keyboard */
function useSearchKeys(onSearchKey: () => void) {
  const before = useRef(onSearchKey);
  before.current = onSearchKey;
  const navigate = useNavigate();
  useEffect(() => {
    const focus = () => {
      const field = document.querySelector<HTMLInputElement>("#q");
      field?.focus();
      field?.select();
      return field !== null;
    };
    const onKey = (event: KeyboardEvent) => {
      const slash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey;
      const command =
        event.key.toLowerCase() === "k" &&
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey;
      if (!command && !(slash && !isTyping(event.target))) return;
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      before.current();
      if (!focus()) navigate({ to: "/browse" }).then(() => requestAnimationFrame(focus));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
}

const textOf = (value: unknown) => (typeof value === "string" ? value : "");

function Field() {
  const navigate = useNavigate();
  const addFromGithub = useAddFromGithub();
  // As texts, so the field renders again only when one of them changes
  const value = useRouterState({ select: ({ location }) => textOf(location.search.q) });
  const inAddress = useRouterState({ select: ({ location }) => textOf(location.search.category) });
  const category = categorySchema.safeParse(inAddress).data;
  const [text, setText] = useState(value);
  // The page and category: following a link to another one drops what was typed but not searched
  const place = `${useRouterState({ select: ({ location }) => location.pathname })} ${inAddress}`;
  // The text this field put into the address: its arrival there must not undo what was typed since
  const sent = useRef<string>(undefined);
  const open = (link: string) => {
    addFromGithub(link.trim());
    setText(value);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: a change of place counts as well
  useEffect(() => {
    if (sent.current !== value) setText(value);
    sent.current = undefined;
  }, [value, place]);
  useEffect(() => {
    if (text === value || isGithubLink(text)) return;
    const timer = setTimeout(() => {
      sent.current = text;
      navigate({
        to: "/browse",
        search: (previous) => ({ ...previous, q: text === "" ? undefined : text, category }),
        // One entry for the whole search: Back leads to the page or category it began on
        replace: value !== "",
      });
    }, 250);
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
        aria-keyshortcuts="/ Control+K"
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
