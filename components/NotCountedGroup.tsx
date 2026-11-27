import { Icon } from "./Icon";
import { useI18n } from "./i18n";
import type { NotCountedView } from "./types";

export function NotCountedGroup({ items, open }: { items: NotCountedView[]; open?: boolean }) {
  const { t } = useI18n();
  if (items.length === 0) return null;
  return (
    <details className="wc-notcounted" open={open}>
      <summary>
        <Icon name="chev" size={16} />
        {t("notCounted.title", { n: items.length })}
      </summary>
      <ul>
        {items.map((i) => (
          <li key={i.id}>
            {i.label}: {t(`notCounted.${i.reason}`)}
          </li>
        ))}
      </ul>
    </details>
  );
}
