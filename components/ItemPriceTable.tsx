import { Icon } from "./Icon";
import { NumberField } from "./NumberField";
import { ageShort } from "./ageText";
import { useI18n } from "./i18n";
import type { ReportItemView, ReportTotals, Scenario } from "./types";
import type { ReactNode } from "react";

export type ItemEdit = { newPrice?: number; ageYears?: number };

export function ItemPriceTable({
  items,
  totals,
  scenario = "new",
  onEdit,
}: {
  items: ReportItemView[];
  totals: ReportTotals;
  scenario?: Scenario;
  onEdit?: (id: string, edit: ItemEdit) => void;
}) {
  const i18n = useI18n();
  const { t, dyn, eur } = i18n;
  const valueOf = (i: ReportItemView) => (scenario === "new" ? i.valueNew : i.valueBest);
  const priceNode = (i: ReportItemView): ReactNode =>
    i.newPrice == null ? (
      "—"
    ) : i.priceKind === "idealo" && i.url ? (
      <a className="wc-price-link" href={i.url} target="_blank" rel="noreferrer" aria-label={t("table.viewOn", { name: i.name, price: eur(i.newPrice) })}>
        {eur(i.newPrice)}
        <Icon name="arrow" size={16} />
      </a>
    ) : i.priceKind === "idealo" ? (
      eur(i.newPrice)
    ) : (
      <span className="wc-price-est">{eur(i.newPrice)}</span>
    );

  return (
    <div>
      <div className="wc-table" role="table" aria-label={t("table.label")}>
        <div className="wc-trow wc-trow--head" role="row">
          <span role="columnheader">{t("table.item")}</span>
          <span className="wc-tnum" role="columnheader">{t("table.qty")}</span>
          <span role="columnheader">{t("table.age")}</span>
          <span className="wc-tnum" role="columnheader">{t("table.newPrice")}</span>
          <span className="wc-tnum" role="columnheader">{scenario === "new" ? t("table.valueNew") : t("table.valueCurrent")}</span>
        </div>
        {items.map((i) => {
          if (!i.included) {
            return (
              <div className="wc-trow wc-trow--na" role="row" key={i.id}>
                <span className="wc-tname" style={{ gridColumn: "1 / -1", fontWeight: 400 }} role="cell">
                  {t("table.notCounted", { name: i.name })}
                  {i.notCountedReason ? ` (${t(`notCounted.${i.notCountedReason}`)})` : ""}
                </span>
              </div>
            );
          }
          const age = ageShort(i18n, i.ageYears, i.ageSource);
          return (
            <div className="wc-trow" role="row" key={i.id}>
              <span role="cell">
                <span className="wc-tname">{i.name}</span>
                {i.priceKind === "estimate" && <div className="wc-tsub">{t("table.estimate")}</div>}
                {i.note && <div className="wc-tsub">{dyn(i.note)}</div>}
                {i.edited && <div className="wc-tedited">{t("table.edited")}</div>}
                {i.priceKind === "idealo" && i.productName && (
                  <div className="wc-print-only wc-tsource">
                    {/* real anchors, so the printed PDF has clickable links (not just URL-shaped text) */}
                    {i.comparables === 1 ? t("snap.sourceOne", { name: "" }) : t("snap.source", { n: i.comparables, name: "" })}
                    {i.url ? (
                      <a className="wc-turl-name" href={i.url} target="_blank" rel="noreferrer">
                        {i.productName}
                      </a>
                    ) : (
                      i.productName
                    )}
                    {i.url && (
                      <a className="wc-turl" href={i.url} target="_blank" rel="noreferrer">
                        {i.url}
                      </a>
                    )}
                  </div>
                )}
                {onEdit && (
                  <details className="wc-tedit">
                    <summary>{t("table.edit")}</summary>
                    <div className="wc-tedit-body">
                      <div className="wc-field">
                        <label className="wc-label">{t("table.newPriceEuro")}</label>
                        <NumberField label={t("table.priceOf", { name: i.name })} value={i.newPrice ?? 0} onCommit={(n) => onEdit(i.id, { newPrice: n })} />
                      </div>
                      <div className="wc-field">
                        <label className="wc-label">{t("table.ageYears")}</label>
                        <NumberField label={t("item.ageOf", { label: i.name })} value={i.ageYears} onCommit={(n) => onEdit(i.id, { ageYears: n })} />
                      </div>
                    </div>
                  </details>
                )}
              </span>
              <span className="wc-tnum wc-c-qty" role="cell">{i.qty}</span>
              <span className="wc-c-age" role="cell">{age}</span>
              <span className="wc-tnum wc-c-new" role="cell">{priceNode(i)}</span>
              <span className="wc-tnum wc-c-val" role="cell">{eur(valueOf(i))}</span>
              <span className="wc-c-meta">
                <span>{t("table.qtyMeta", { n: i.qty })}</span>
                <span>{age}</span>
                <span>{t("table.newMeta")} {priceNode(i)}</span>
              </span>
            </div>
          );
        })}
        <div className="wc-trow wc-trow--total" role="row">
          <span className="wc-tname" role="cell">{t("table.total")}</span>
          <span className="wc-c-qty" />
          <span className="wc-c-age" />
          <span className="wc-tnum wc-c-new" role="cell">{eur(totals.newPrice)}</span>
          <span className="wc-tnum wc-c-val" role="cell">{eur(scenario === "new" ? totals.valueNew : totals.valueBest)}</span>
        </div>
        <div className="wc-trow wc-trow--guide" role="row">
          <span role="cell">{t("table.guide")}</span>
          <span className="wc-c-qty" />
          <span className="wc-c-age" />
          <span className="wc-c-new" />
          <span className="wc-tnum wc-c-val" style={{ fontWeight: 700 }} role="cell">
            {eur(scenario === "new" ? totals.fairNew : totals.fairBest)}
          </span>
        </div>
      </div>
      <p className="wc-tfoot">{t("table.foot")}</p>
    </div>
  );
}
