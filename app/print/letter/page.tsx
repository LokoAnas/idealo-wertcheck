import { PrintLetter } from "@/containers/PrintLetter";

export const dynamic = "force-dynamic";

// The letter, printed from its own tab when the app runs framed inside the extension (lib/client/print.ts).
export default function PrintLetterPage() {
  return <PrintLetter />;
}
