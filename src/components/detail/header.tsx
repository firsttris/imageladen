import { AppIcon } from "@/components/app-icon";
import { categoryName } from "@/components/category";
import { InstallControl } from "@/components/install-control";
import { m } from "@/paraglide/messages.js";
import { type CatalogEntry, isUnofficial } from "../../../shared/catalog.ts";

const tag = "rounded-full border px-2.5 py-[3px]";

/** Icon, name, description and the tags; the repository tag opens the project on GitHub */
export function DetailHeader({ entry }: { entry: CatalogEntry }) {
  return (
    <div className="flex flex-wrap items-center gap-5">
      <AppIcon id={entry.id} name={entry.name} icon={entry.icon} size="md" />
      <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1.5">
        <h1 className="m-0 text-[28px] font-semibold">{entry.name}</h1>
        <p className="m-0 text-foreground/85">{entry.summary}</p>
        <div className="flex flex-wrap gap-2 text-xs">
          <a
            href={`https://github.com/${entry.repo}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`${tag} border-accent/40 text-accent hover:text-accent`}
          >
            {`github.com/${entry.repo}`} <span aria-hidden="true">↗</span>
            <span className="sr-only"> {m.opens_in_browser()}</span>
          </a>
          <span className={`${tag} border-border text-foreground/85`}>{categoryName[entry.category]()}</span>
          {isUnofficial(entry) && (
            <span title={m.unofficial_hint()} className={`${tag} border-warning/50 text-warning`}>
              {m.unofficial()}
            </span>
          )}
          {entry.archived && <span className={`${tag} border-warning/50 text-warning`}>{m.archived()}</span>}
        </div>
      </div>
      <InstallControl id={entry.id} />
    </div>
  );
}
