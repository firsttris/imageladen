import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { m } from "@/paraglide/messages.js";

const style =
  "inline-flex w-fit items-center gap-1 rounded-full py-1 pr-3 pl-1.5 text-[13px] font-medium text-muted-foreground hover:bg-card hover:text-foreground";

/** Back to the page this one was opened from (a category, a search, Discover); to Discover when there is none */
export function BackLink() {
  const router = useRouter();
  const content = (
    <>
      <ChevronLeft aria-hidden="true" className="size-4" />
      {m.back()}
    </>
  );
  if (useCanGoBack())
    return (
      <button type="button" onClick={() => router.history.back()} className={style}>
        {content}
      </button>
    );
  return (
    <Link to="/" className={style}>
      {content}
    </Link>
  );
}
