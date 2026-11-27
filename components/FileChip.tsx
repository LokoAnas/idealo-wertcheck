import { Icon } from "./Icon";
import { cx } from "./cx";
import { useI18n } from "./i18n";
import type { FileChipView } from "./types";

export function FileChip({ name, status = "ok", message, onRemove }: FileChipView & { onRemove?: () => void }) {
  const { t, dyn } = useI18n();
  return (
    <span className="wc-chip" data-status={status}>
      {status === "reading" ? (
        <span className="wc-pulse" aria-hidden="true" />
      ) : (
        <Icon name={status === "error" ? "alert" : "check"} size={16} />
      )}
      <span className="wc-chip-name">{name}</span>
      {message && <span className={cx("wc-chip-msg", status === "error" && "wc-chip-msg--err")}>{dyn(message)}</span>}
      {onRemove && (
        <button type="button" className="wc-chip-x" onClick={onRemove} aria-label={t("add.removeFile", { name })}>
          <Icon name="x" size={14} />
        </button>
      )}
    </span>
  );
}
