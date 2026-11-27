import { useI18n } from "./i18n";

export function CaveatsPanel({ warnings = [], caveats }: { warnings?: string[]; caveats: string[] }) {
  const { t, dyn } = useI18n();
  return (
    <section className="wc-caveats" aria-label={t("caveats.aria")}>
      <ul>
        {warnings.map((w, i) => (
          <li key={"w" + i} className="wc-warn">
            {dyn(w)}
          </li>
        ))}
        {caveats.map((c, i) => (
          <li key={i}>{dyn(c)}</li>
        ))}
      </ul>
    </section>
  );
}
