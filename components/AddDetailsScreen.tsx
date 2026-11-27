import { DropZone } from "./DropZone";
import { ErrorBanner } from "./ErrorBanner";
import { ExtensionCard } from "./ExtensionCard";
import { FileChip } from "./FileChip";
import { LoadExampleButton } from "./LoadExampleButton";
import { PasteBox } from "./PasteBox";
import { useI18n } from "./i18n";
import type { FileChipView } from "./types";

export type AddDetailsScreenProps = {
  files: FileChipView[];
  text: string;
  /** extraction running: shows the staged text and skeleton rows */
  loading?: boolean;
  /** already-translated staged text, e.g. "Reading 6 photos…" */
  stage?: string;
  error?: { title?: string; message: string; actionLabel?: string };
  /** container decides: at least one usable file or some text */
  canSubmit: boolean;
  onChoose?: () => void;
  onCamera?: () => void;
  onFiles?: (files: FileList) => void;
  onRemoveFile?: (index: number) => void;
  onText?: (v: string) => void;
  onSubmit?: () => void;
  onExample?: () => void;
  onRetry?: () => void;
};

export function AddDetailsScreen(p: AddDetailsScreenProps) {
  const { t, dyn } = useI18n();
  const lede = (
    <div>
      <h1 className="wc-h1 wc-display">{t("add.h1")}</h1>
      <p className="wc-lede-p">{t("add.lede")}</p>
    </div>
  );

  if (p.loading) {
    return (
      <main className="wc-screen">
        {lede}
        <div style={{ marginTop: 32 }}>
          <div className="wc-stage" role="status">
            <span className="wc-pulse" aria-hidden="true" />
            {p.stage ?? t("add.reading")}
          </div>
        </div>
        <div className="wc-skel-rows" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div className="wc-skel-row" key={i}>
              <span className="wc-skel wc-skel-thumb" />
              <div style={{ display: "grid", gap: 8 }}>
                <span className="wc-skel" style={{ width: 62 - i * 7 + "%" }} />
                <span className="wc-skel" style={{ width: "34%", height: 12 }} />
              </div>
              <span className="wc-skel" style={{ height: 36 }} />
            </div>
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="wc-screen wc-add-layout">
      <div className="wc-add-main">
      {lede}
      <div className="wc-add-grid">
        {p.error && (
          <ErrorBanner
            tone="error"
            title={p.error.title}
            message={dyn(p.error.message)}
            actionLabel={p.error.actionLabel}
            onAction={p.onRetry}
          />
        )}
        <DropZone onChoose={p.onChoose} onCamera={p.onCamera} onFiles={p.onFiles} />
        {p.files.length > 0 && (
          <div className="wc-chips">
            {p.files.map((f, i) => (
              <FileChip key={i} {...f} onRemove={p.onRemoveFile ? () => p.onRemoveFile!(i) : undefined} />
            ))}
          </div>
        )}
        <PasteBox value={p.text} onChange={p.onText} />
        <div className="wc-actions-row">
          <button type="button" className="wc-btn wc-btn--primary" disabled={!p.canSubmit} onClick={p.onSubmit}>
            {t("add.submit")}
          </button>
          <LoadExampleButton onClick={p.onExample} />
          {!p.canSubmit && <span className="wc-hint">{t("add.hint")}</span>}
        </div>
      </div>
      </div>
      <aside className="wc-add-aside" aria-label={t("ext.title")}>
        <ExtensionCard />
      </aside>
    </main>
  );
}
