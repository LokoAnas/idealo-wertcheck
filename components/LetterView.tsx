import { cx } from "./cx";
import { useI18n } from "./i18n";
import { blocksFor, type Lang, type LetterFields, type LetterKind, type Segment } from "@/lib/letter/template";

function Placeholder({
  segment,
  value,
  readOnly,
  onChange,
}: {
  segment: Extract<Segment, object>;
  value: string;
  readOnly: boolean;
  onChange?: (v: string) => void;
}) {
  const { t } = useI18n();
  const len = Math.max(value.length, segment.placeholder.length) + 1;
  return (
    <input
      className={cx("wc-ph", readOnly && "wc-ph--ro")}
      value={value}
      readOnly={readOnly}
      placeholder={segment.placeholder}
      onChange={(e) => onChange?.(e.target.value)}
      aria-label={t(`letter.f.${segment.field}`)}
      style={{ width: len + "ch" }}
      tabIndex={readOnly ? -1 : 0}
    />
  );
}

/** Signature line: what the user types appears in a handwriting style above the line. */
function SignatureLine({
  placeholder,
  value,
  readOnly,
  onChange,
}: {
  placeholder: string;
  value: string;
  readOnly: boolean;
  onChange?: (v: string) => void;
}) {
  const { t } = useI18n();
  // longer names get a smaller pen so they stay on the line
  const size = value.length > 26 ? 28 : value.length > 18 ? 34 : 42;
  return (
    <div className="wc-sign">
      <span className="wc-sign-x" aria-hidden="true">
        ×
      </span>
      <input
        className="wc-sign-input"
        value={value}
        readOnly={readOnly}
        placeholder={placeholder}
        onChange={(e) => onChange?.(e.target.value)}
        aria-label={t("letter.f.signature")}
        style={{ fontSize: size }}
        tabIndex={readOnly ? -1 : 0}
        autoComplete="off"
        spellCheck={false}
      />
    </div>
  );
}

/** The letter sheet. Text comes from lib/letter/template so Copy and the sheet never drift. */
export function LetterView({
  lang = "de",
  kind = "letter",
  fields,
  onField,
}: {
  lang?: Lang;
  kind?: LetterKind;
  fields: LetterFields;
  onField?: (key: keyof LetterFields, value: string) => void;
}) {
  // Both tabs share the same values, so the blanks can be filled in either one. Without a handler (the print tab) they are plain text.
  const readOnly = !onField;
  const render = (segments: Segment[]) =>
    segments.map((s, i) =>
      typeof s === "string" ? (
        s
      ) : (
        <Placeholder key={i} segment={s} value={fields[s.field]} readOnly={readOnly} onChange={(v) => onField?.(s.field, v)} />
      ),
    );

  return (
    <article className="wc-sheet" lang={lang}>
      {blocksFor(kind, lang).map((b, i) => {
        if (b.kind === "subject") return <p key={i} className="wc-sheet-subject">{render(b.segments)}</p>;
        if (b.kind === "signature")
          return <SignatureLine key={i} placeholder={b.placeholder} value={fields.signature} readOnly={readOnly} onChange={(v) => onField?.("signature", v)} />;
        if (b.kind === "list")
          return (
            <ol key={i}>
              {b.items.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
          );
        return (
          <p key={i} style={b.tight ? { marginBottom: 4 } : b.last ? { marginBottom: 0 } : undefined}>
            {render(b.segments)}
          </p>
        );
      })}
    </article>
  );
}
