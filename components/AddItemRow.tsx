"use client";
import { useState } from "react";
import { Icon } from "./Icon";
import { useI18n } from "./i18n";

export function AddItemRow({ onAdd }: { onAdd?: (label: string) => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(""); // text being typed; committed through onAdd
  const submit = () => {
    if (draft.trim()) {
      onAdd?.(draft.trim());
      setDraft("");
    }
  };
  return (
    <div className="wc-add-row">
      <input
        className="wc-input"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        aria-label={t("item.addLabel")}
        placeholder={t("item.addPlaceholder")}
      />
      <button type="button" className="wc-btn wc-btn--secondary" onClick={submit}>
        <Icon name="plus" size={16} />
        {t("item.addButton")}
      </button>
    </div>
  );
}
