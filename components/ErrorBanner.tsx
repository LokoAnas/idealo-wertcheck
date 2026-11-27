import { Icon } from "./Icon";
import type { BannerTone } from "./types";

export function ErrorBanner({
  tone = "info",
  title,
  message,
  actionLabel,
  onAction,
}: {
  tone?: BannerTone;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="wc-banner" data-tone={tone} role={tone === "error" ? "alert" : "status"}>
      <Icon name={tone === "error" ? "alert" : "info"} size={22} />
      <div className="wc-banner-body">
        {title && <div className="wc-banner-title">{title}</div>}
        <div>{message}</div>
      </div>
      {actionLabel && (
        <button type="button" className="wc-btn wc-btn--secondary wc-btn--small" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
