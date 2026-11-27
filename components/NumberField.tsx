"use client";
import { useEffect, useState } from "react";
import { cx } from "./cx";

/** Number input that keeps its own draft while typing, so clearing the field doesn't snap back. */
export function NumberField({
  value,
  onCommit,
  min = 0,
  step = "any",
  label,
  id,
  className,
}: {
  value: number;
  onCommit: (n: number) => void;
  min?: number;
  step?: string;
  label: string;
  id?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return (
    <input
      id={id}
      className={cx("wc-input wc-input--num", className)}
      type="number"
      inputMode="decimal"
      min={min}
      step={step}
      aria-label={label}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = parseFloat(e.target.value);
        if (Number.isFinite(n) && n >= min) onCommit(n);
      }}
      onBlur={() => setDraft(String(value))}
    />
  );
}
