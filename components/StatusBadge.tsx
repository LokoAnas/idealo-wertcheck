import { useI18n } from "./i18n";
import type { StatusState } from "./types";

export function StatusBadge({ state = "live", label, title }: { state?: StatusState; label?: string; title?: string }) {
  const { t } = useI18n();
  return (
    <span className="wc-status" data-state={state} role="status" title={title}>
      <span className="wc-dot" aria-hidden="true" />
      {label ?? t(`status.${state}`)}
    </span>
  );
}
