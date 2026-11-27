import { LocaleToggle } from "./LocaleToggle";
import { ThemeToggle } from "./ThemeToggle";
import { StatusBadge } from "./StatusBadge";
import type { Locale, StatusState } from "./types";

// 663×202 source, shown 30 px high
const LOGO_H = 30;
const LOGO_W = Math.round((663 / 202) * LOGO_H);

export function AppHeader({
  status = "live",
  statusLabel,
  statusTitle,
  locale = "en",
  onLocale,
}: {
  status?: StatusState;
  statusLabel?: string;
  statusTitle?: string;
  locale?: Locale;
  onLocale?: (l: Locale) => void;
}) {
  return (
    <header className="wc-header">
      <div className="wc-header-brand">
        {/* idealo's own logo, supplied by the user; the product name below stays in plain type */}
        <img className="wc-logo" src="/idealo-logo.png" alt="idealo" width={LOGO_W} height={LOGO_H} />
        <span className="wc-wordmark">
          <span className="wc-display">Wertcheck</span>
        </span>
        <span className="wc-feature">Möbliert-Check</span>
      </div>
      <StatusBadge state={status} label={statusLabel} title={statusTitle} />
      <LocaleToggle value={locale} onChange={onLocale} />
      <ThemeToggle />
    </header>
  );
}
