import { Icon } from "./Icon";
import { useI18n } from "./i18n";

export function StepIndicator({ current = 1 }: { current?: number }) {
  const { t } = useI18n();
  const steps = [1, 2, 3, 4, 5] as const;
  return (
    <nav aria-label={t("steps.aria")}>
      <ol className="wc-steps">
        {steps.map((n) => {
          const st = n < current ? "done" : n === current ? "current" : "todo";
          return (
            <li key={n} className="wc-step" data-state={st} aria-current={st === "current" ? "step" : undefined}>
              <span className="wc-step-n">{st === "done" ? <Icon name="check" size={16} /> : n}</span>
              {t(`steps.${n}`)}
            </li>
          );
        })}
      </ol>
      <p className="wc-steps-compact">
        {t("steps.compact", { n: current })} · <b>{t(`steps.${steps[current - 1]}`)}</b>
      </p>
    </nav>
  );
}
