import { useState } from "react";
import { cn } from "@/lib/utils";

/** Tile colours for apps without an icon, taken from the mockup */
const TINTS = [
  "#fbbf24",
  "#f472b6",
  "#a78bfa",
  "#60a5fa",
  "#38bdf8",
  "#c084fc",
  "#fb923c",
  "#4ade80",
  "#f87171",
];

export const tintOf = (id: string) =>
  TINTS[[...id].reduce((sum, char) => (sum * 31 + (char.codePointAt(0) ?? 0)) >>> 0, 7) % TINTS.length];

const SIZES = {
  sm: "size-14 rounded-[14px] text-2xl",
  md: "size-[72px] rounded-2xl text-[32px]",
  lg: "size-28 rounded-3xl text-5xl",
} as const;

/** The app's icon, or a tile with its first letter when the catalog has none or it does not load */
export function AppIcon({
  id,
  name,
  icon,
  size = "sm",
}: {
  id: string;
  name: string;
  icon: string;
  size?: keyof typeof SIZES;
}) {
  const [failed, setFailed] = useState(false);
  if (icon !== "" && !failed) {
    return (
      <img
        src={icon}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn(SIZES[size], "flex-none object-contain")}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      style={{ background: tintOf(id) }}
      className={cn(SIZES[size], "flex flex-none items-center justify-center font-bold text-[#09090b]")}
    >
      {[...name][0]?.toUpperCase()}
    </div>
  );
}
