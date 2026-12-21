import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import type { ApiError, Candidate } from "../../shared/errors.ts";

/** The files to choose from when an answer was `ambiguous_asset`, else none */
export const candidatesOf = (error?: ApiError): Candidate[] =>
  error?.code === "ambiguous_asset" ? (error.candidates ?? []) : [];

const megabytes = (bytes: number) => formatNumber(Math.round(bytes / 1024 / 1024));

/**
 * Asks which file to take where an update, an install or a switch was started, when the release has several
 * AppImages for this machine. It opens for each such answer until it is closed; the service remembers the
 * choice for later updates (PLAN.md, "Choosing among several files").
 */
export function AssetChoice({ error, onChoose }: { error?: ApiError; onChoose: (asset: string) => void }) {
  const [closed, setClosed] = useState<ApiError>();
  const candidates = candidatesOf(error);
  if (!error || candidates.length === 0 || closed === error) return null;
  return (
    <ChoiceDialog
      version={String(error.params?.version ?? "")}
      candidates={candidates}
      onClose={() => setClosed(error)}
      onChoose={(asset) => {
        setClosed(error);
        onChoose(asset);
      }}
    />
  );
}

function ChoiceDialog({
  version,
  candidates,
  onClose,
  onChoose,
}: {
  version: string;
  candidates: Candidate[];
  onClose: () => void;
  onChoose: (asset: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-32px)] max-w-[560px] rounded-2xl border border-border bg-card p-7 text-foreground backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-[18px]">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="m-0 text-xl font-semibold">
            {m.asset_choice_title()}
          </h2>
          <p className="m-0 text-[13px] leading-normal text-muted-foreground">
            {m.asset_choice_text({ version })}
          </p>
        </div>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {candidates.map((candidate) => (
            <li
              key={candidate.name}
              className="flex flex-wrap items-center gap-3 rounded-[10px] border border-border bg-background px-3.5 py-3"
            >
              <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
                <span className="break-all font-semibold">{candidate.name}</span>
                {candidate.size !== null && (
                  <span className="text-[13px] text-muted-foreground">
                    {m.size_mb({ size: megabytes(candidate.size) })}
                  </span>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                aria-label={`${m.asset_choice_take()} ${candidate.name}`}
                onClick={() => onChoose(candidate.name)}
              >
                {m.asset_choice_take()}
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => dialog.current?.close()}>
            {m.cancel()}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
