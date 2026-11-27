import { cx } from "./cx";
import type { IconName } from "./types";

// Stroke glyphs from the design export (1.75px, round caps, currentColor).
const ICONS: Record<IconName, string> = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  x: "M6 6l12 12M18 6L6 18",
  alert: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 8v5M12 16v.01",
  info: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 11v5M12 8v.01",
  help: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM9.7 9.6a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1.1.9-1.1 1.7M12 17v.01",
  okcircle: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8 12.3l2.8 2.8L16 9.5",
  arrow: "M7 17L17 7M9 7h8v8",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  chev: "M6 9l6 6 6-6",
  file: "M7 3h7l4 4v14H7zM14 3v4h4",
  camera: "M4 8h3l1.5-2h7L17 8h3v11H4zM12 16.5a3.3 3.3 0 1 0 0-6.6a3.3 3.3 0 0 0 0 6.6z",
  upload: "M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14",
  copy: "M9 9h10v11H9zM5 15V4h10",
  print: "M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z",
  sun: "M12 16.5a4.5 4.5 0 1 0 0-9a4.5 4.5 0 0 0 0 9zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  sofa: "M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v4H3zM6 17v2M18 17v2",
  bed: "M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5v.01",
  wardrobe: "M5 3h14v17H5zM12 3v17M10 12v2M14 12v2M7 20v1M17 20v1",
  table: "M3 8h18M5 8v11M19 8v11M9 8V5h6v3",
  fridge: "M7 3h10v18H7zM7 10h10M9.5 6v2M9.5 13v3",
  washer: "M5 3h14v18H5zM5 7h14M8 5v.01M12 17a4 4 0 1 0 0-8a4 4 0 0 0 0 8z",
  kitchen: "M3 10h18v10H3zM3 14h18M7 6h3M14 6h3",
};

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  const d = ICONS[name] ?? "";
  return (
    <svg
      className={cx("wc-icon", className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {d.split("M").filter(Boolean).map((s, i) => (
        <path key={i} d={"M" + s} />
      ))}
    </svg>
  );
}
