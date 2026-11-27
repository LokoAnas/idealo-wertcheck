"use client";
import { Icon } from "./Icon";
import { useI18n } from "./i18n";
import { useTheme } from "@/lib/client/theme";

/** One button for light / dark in the header. The choice applies to every page. */
export function ThemeToggle() {
  const { t } = useI18n();
  const [theme, toggle] = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className="wc-theme-btn"
      onClick={toggle}
      aria-pressed={dark}
      aria-label={t("theme.label")}
      title={dark ? t("theme.toLight") : t("theme.toDark")}
    >
      <Icon name={dark ? "sun" : "moon"} size={18} />
    </button>
  );
}
