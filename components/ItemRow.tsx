import { Icon } from "./Icon";
import { NumberField } from "./NumberField";
import { ageLong } from "./ageText";
import { useI18n } from "./i18n";
import type { CategoryOption, ReviewItemView } from "./types";
import type { ItemCategory } from "@/lib/types";

export function ItemRow({
  item,
  categoryOptions,
  onToggle,
  onQty,
  onCategory,
  onAge,
  onRemove,
}: {
  item: ReviewItemView;
  categoryOptions: CategoryOption[];
  onToggle?: (included: boolean) => void;
  onQty?: (qty: number) => void;
  onCategory?: (c: ItemCategory) => void;
  onAge?: (years: number) => void;
  onRemove?: () => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  return (
    <li className="wc-row" data-off={!item.included}>
      <label className="wc-check">
        <input
          type="checkbox"
          checked={item.included}
          onChange={(e) => onToggle?.(e.target.checked)}
          aria-label={t("item.count", { label: item.label })}
        />
        <span>
          <Icon name="check" size={16} />
        </span>
      </label>
      <div className="wc-thumb" aria-hidden="true">
        <Icon name={item.icon} size={26} />
      </div>
      <div>
        <div>
          <span className="wc-row-name">{item.label}</span>
          {item.lowConfidence && (
            <span className="wc-row-flag">
              <Icon name="alert" size={14} />
              {t("item.flag")}
            </span>
          )}
        </div>
        <div className="wc-row-meta">
          {t(`condition.${item.condition}`)}, {ageLong(i18n, item.ageYears, item.ageSource)}
        </div>
        <details className="wc-row-edit">
          <summary>{t("item.edit")}</summary>
          <div className="wc-row-edit-body">
            <div className="wc-field">
              <label className="wc-label" htmlFor={`cat-${item.id}`}>
                {t("item.type")}
              </label>
              <select
                id={`cat-${item.id}`}
                className="wc-select"
                value={item.category}
                onChange={(e) => onCategory?.(e.target.value as ItemCategory)}
              >
                {categoryOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="wc-field">
              <label className="wc-label" htmlFor={`age-${item.id}`}>
                {t("item.age")}
              </label>
              <NumberField id={`age-${item.id}`} label={t("item.ageOf", { label: item.label })} value={item.ageYears} onCommit={(n) => onAge?.(n)} />
            </div>
            <button type="button" className="wc-link-btn" onClick={onRemove}>
              {t("item.remove")}
            </button>
          </div>
        </details>
      </div>
      <div className="wc-qty" role="group" aria-label={t("item.qty", { label: item.label })}>
        <button type="button" aria-label={t("item.fewer")} onClick={() => onQty?.(Math.max(1, item.qty - 1))}>
          <Icon name="minus" size={16} />
        </button>
        <output>{item.qty}</output>
        <button type="button" aria-label={t("item.more")} onClick={() => onQty?.(item.qty + 1)}>
          <Icon name="plus" size={16} />
        </button>
      </div>
    </li>
  );
}
