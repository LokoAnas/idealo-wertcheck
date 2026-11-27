"use client";
import { useEffect, useRef, type Dispatch } from "react";
import { useI18n } from "@/components/i18n";
import { LetterScreen } from "@/components/LetterScreen";
import type { Action, FlowState } from "@/lib/flow/state";
import { copyText } from "@/lib/client/clipboard";
import { printLetter } from "@/lib/client/print";
import { letterText } from "@/lib/letter/template";

export function LetterContainer({ state, dispatch }: { state: FlowState; dispatch: Dispatch<Action> }) {
  const { t, locale } = useI18n();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const flash = (message: "toast.copied" | "toast.copyFailed" | "toast.messageCopied") => {
    dispatch({ type: "letter_toast", message });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => dispatch({ type: "letter_toast" }), 2200);
  };

  const copy = async () => {
    const text = letterText(state.letter.tab, state.letter.fields, state.letter.kind);
    flash((await copyText(text)) ? (state.letter.kind === "message" ? "toast.messageCopied" : "toast.copied") : "toast.copyFailed");
  };

  return (
    <LetterScreen
      tab={state.letter.tab}
      kind={state.letter.kind}
      onKind={(kind) => dispatch({ type: "letter_kind", kind })}
      fields={state.letter.fields}
      toast={state.letter.toast ? t(state.letter.toast) : undefined}
      onTab={(tab) => dispatch({ type: "letter_tab", tab })}
      onField={(key, value) => dispatch({ type: "letter_field", key, value })}
      onCopy={() => void copy()}
      onPrint={() => printLetter({ locale, lang: state.letter.tab, kind: state.letter.kind, fields: state.letter.fields })}
      onBack={() => dispatch({ type: "goto", step: 4 })}
    />
  );
}
