import type { Item } from "../types";

// Safety net behind extraction rule 12 (lib/llm/prompts.ts): personal belongings, decoration and props are not
// furnishings the landlord provides. The model is told this; if it lists one anyway under "other", drop it here.
// Only category "other" is checked: a real tv, lamp or rug has its own category and stays.

const BELONGINGS =
  /\b(laptop|notebook|macbook|computer|pc|rechner|monitor|bildschirm|tablet|ipad|phone|handy|smartphone|keyboard|tastatur|maus|mouse|spielkonsolen?|game ?consoles?|playstation|xbox|nintendo|kamera|camera|headphone|kopfh[öo]rer|kabel|cable|charger|ladeger[äa]t|b[üu]cher?|books?|zeitschrift\w*|magazines?|\w*pflanzen?|plants?|blumen?|flowers?|vase\w*|kerzen?|candles?|bilderrahmen|picture frames?|photo frames?|poster|bild(er)?|wall art|wandbild\w*|deko\w*|decor\w*|ornaments?|figur\w*|statue|kleidung|clothes|clothing|schuhe?|shoes?|taschen?|bags?|rucksack|backpack|toys?|spielzeug|food|essen|lebensmittel|getr[äa]nke?|drinks?|flaschen?|bottles?|toiletr\w*|kosmetik\w*|sport\w*|gym|hantel\w*|gitarre|guitar|keyboard instrument|instrument\w*|decke|blanket|kissen|cushions?|pillows?)\b/i;

export const isPersonalBelonging = (item: Pick<Item, "category" | "label">): boolean =>
  item.category === "other" && BELONGINGS.test(item.label);

export function dropPersonalBelongings<T extends Pick<Item, "category" | "label">>(items: T[]): { items: T[]; dropped: number } {
  const kept = items.filter((i) => !isPersonalBelonging(i));
  return { items: kept, dropped: items.length - kept.length };
}
