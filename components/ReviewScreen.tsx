import { EligibilityQuestions } from "./EligibilityQuestions";
import { ErrorBanner } from "./ErrorBanner";
import { ItemReviewList } from "./ItemReviewList";
import { LeaseFactsForm } from "./LeaseFactsForm";
import { NotCountedGroup } from "./NotCountedGroup";
import type {
  CategoryOption,
  EligibilityValues,
  LeaseFormHints,
  LeaseFormValues,
  NotCountedView,
  ReviewItemView,
} from "./types";
import { useI18n } from "./i18n";
import type { EligibilityAnswer, EligibilityKey, ItemCategory } from "@/lib/types";

export type ReviewScreenProps = {
  items: ReviewItemView[];
  categoryOptions: CategoryOption[];
  notCounted: NotCountedView[];
  lease: LeaseFormValues;
  leaseHints?: LeaseFormHints;
  questions: EligibilityKey[];
  answers: EligibilityValues;
  /** hints from extraction ("Possible duplicates — check the list.") */
  notices?: string[];
  canPrice: boolean;
  onToggle?: (id: string, included: boolean) => void;
  onQty?: (id: string, qty: number) => void;
  onCategory?: (id: string, c: ItemCategory) => void;
  onAge?: (id: string, years: number) => void;
  onRemove?: (id: string) => void;
  onAdd?: (label: string) => void;
  onLease?: (patch: Partial<LeaseFormValues>) => void;
  onAnswer?: (key: EligibilityKey, value: EligibilityAnswer) => void;
  onBack?: () => void;
  onPrice?: () => void;
};

export function ReviewScreen(p: ReviewScreenProps) {
  const { t, dyn } = useI18n();
  return (
    <main className="wc-screen">
      <h1 className="wc-h1 wc-display">{t("review.h1")}</h1>
      {p.notices && p.notices.length > 0 && (
        <div style={{ marginTop: 16, display: "grid", gap: 8 }}>
          {p.notices.map((n) => (
            <ErrorBanner key={n} tone="info" message={dyn(n)} />
          ))}
        </div>
      )}
      <div className="wc-two">
        <div>
          <ItemReviewList
            items={p.items}
            categoryOptions={p.categoryOptions}
            onToggle={p.onToggle}
            onQty={p.onQty}
            onCategory={p.onCategory}
            onAge={p.onAge}
            onRemove={p.onRemove}
            onAdd={p.onAdd}
          />
          <NotCountedGroup items={p.notCounted} open />
          <div className="wc-actions-row" style={{ marginTop: 32 }}>
            <button type="button" className="wc-btn wc-btn--primary" disabled={!p.canPrice} onClick={p.onPrice}>
              {t("review.price")}
            </button>
            <button type="button" className="wc-link-btn" onClick={p.onBack}>
              {t("review.back")}
            </button>
            {!p.canPrice && <span className="wc-hint">{t("review.needItem")}</span>}
          </div>
        </div>
        <aside>
          <h2 className="wc-aside-title wc-display">{t("review.leaseTitle")}</h2>
          <LeaseFactsForm values={p.lease} hints={p.leaseHints} onChange={p.onLease} />
          <h2 className="wc-aside-title wc-display" style={{ marginTop: 40, marginBottom: 8 }}>
            {t("review.questionsTitle")}
          </h2>
          <EligibilityQuestions questions={p.questions} values={p.answers} onChange={p.onAnswer} />
        </aside>
      </div>
    </main>
  );
}
