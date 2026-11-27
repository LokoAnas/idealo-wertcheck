"use client";
import { useState } from "react";
import { Icon } from "./Icon";
import { useI18n } from "./i18n";

export function DropZone({
  onChoose,
  onCamera,
  onFiles,
}: {
  onChoose?: () => void;
  onCamera?: () => void;
  onFiles?: (files: FileList) => void;
}) {
  const { t } = useI18n();
  const [over, setOver] = useState(false); // purely visual drag state
  return (
    <div
      className="wc-drop"
      data-over={over}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFiles?.(e.dataTransfer.files);
      }}
    >
      <Icon name="upload" size={28} />
      <div className="wc-drop-title">{t("add.dropTitle")}</div>
      <div className="wc-hint">{t("add.dropHint")}</div>
      <div className="wc-drop-actions">
        <button type="button" className="wc-btn wc-btn--secondary" onClick={onChoose}>
          {t("add.choose")}
        </button>
        <button type="button" className="wc-btn wc-btn--secondary wc-mobile-only" onClick={onCamera}>
          <Icon name="camera" size={18} />
          {t("add.camera")}
        </button>
      </div>
    </div>
  );
}
