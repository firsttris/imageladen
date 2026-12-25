import { Link } from "@tanstack/react-router";
import type { InstalledApp } from "../../shared/installed.ts";

/** A catalog app links to its page, an app added from GitHub to its repository, an adopted one to nothing */
export function AppName({ app, className }: { app: InstalledApp; className?: string }) {
  if (app.source === "catalog")
    return (
      <Link to="/apps/$id" params={{ id: app.id }} className={className}>
        {app.name}
      </Link>
    );
  if (app.repo === "") return <span className={className}>{app.name}</span>;
  return (
    <a
      href={`https://github.com/${app.repo}`}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {app.name}
    </a>
  );
}
