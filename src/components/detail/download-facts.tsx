import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Fact } from "@/components/detail/fact";
import { errorText } from "@/components/error-notice";
import { downloadQuery } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { settingsQuery } from "@/lib/settings";
import { m } from "@/paraglide/messages.js";
import type { DownloadInfo } from "../../../shared/github.ts";

const megabytes = (bytes: number) => formatNumber(Math.max(1, Math.round(bytes / 1024 / 1024)));

/** "142 MB", or from the smallest to the largest of several files */
function sizeText({ files }: DownloadInfo): string {
  const sizes = files.flatMap((file) => file.size ?? []).toSorted((a, b) => a - b);
  const [smallest, largest] = [sizes[0], sizes.at(-1)];
  if (smallest === undefined || largest === undefined) return m.unknown();
  const [from, to] = [megabytes(smallest), megabytes(largest)];
  return m.size_mb({ size: from === to ? from : `${from}–${to}` });
}

/**
 * How large the download is and whether GitHub gives a checksum for it. That costs one of 60 requests an hour, so
 * without a token it is asked for on a click only (PLAN.md, "Handling the GitHub rate limit").
 */
export function DownloadFacts({ id }: { id: string }) {
  const settings = useQuery(settingsQuery).data;
  const [asked, setAsked] = useState(false);
  const token = settings?.ok && (settings.data.githubToken.set || settings.data.githubToken.fromEnvironment);
  const download = useQuery({ ...downloadQuery(id), enabled: asked || token === true });
  const answer = download.data;
  if (!answer)
    return (
      <Fact name={m.fact_download()}>
        {download.isFetching ? (
          m.loading()
        ) : (
          <button
            type="button"
            onClick={() => setAsked(true)}
            className="cursor-pointer border-0 bg-transparent p-0 text-accent underline underline-offset-2"
          >
            {m.fact_download_ask()}
          </button>
        )}
      </Fact>
    );
  if (!answer.ok) return <Fact name={m.fact_download()}>{errorText(answer.error)}</Fact>;
  const verified = answer.data.files.every((file) => file.checksum);
  return (
    <>
      <Fact name={m.fact_download()}>{sizeText(answer.data)}</Fact>
      <Fact name={m.fact_checksum()}>{verified ? m.fact_checksum_yes() : m.fact_checksum_no()}</Fact>
    </>
  );
}
