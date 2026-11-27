import type { CategoryOption, IconName } from "@/components/types";
import type { ItemCategory } from "../types";
import type { Key } from "../i18n/en";

export const CATEGORY_KEYS = [
  "sofa", "armchair", "bed_frame", "mattress", "wardrobe", "dresser", "nightstand", "dining_table", "chair", "desk",
  "office_chair", "shelf", "tv_stand", "coffee_table", "rug", "lamp", "curtains", "mirror", "fridge", "freezer",
  "washing_machine", "dryer", "dishwasher", "microwave", "coffee_machine", "tv", "kitchenware_set", "bedding_set",
  "fitted_kitchen", "built_in_wardrobe", "bathroom_cabinet", "other",
] as const satisfies readonly ItemCategory[];

/** Category dropdown options in the given language. */
export function categoryOptions(t: (key: Key) => string): CategoryOption[] {
  return CATEGORY_KEYS.map((value) => ({ value, label: t(`cat.${value}` as Key) }));
}

const ICONS: Partial<Record<ItemCategory, IconName>> = {
  sofa: "sofa", armchair: "sofa",
  bed_frame: "bed", mattress: "bed", bedding_set: "bed",
  wardrobe: "wardrobe", dresser: "wardrobe", nightstand: "wardrobe", built_in_wardrobe: "wardrobe", bathroom_cabinet: "wardrobe",
  fridge: "fridge", freezer: "fridge",
  washing_machine: "washer", dryer: "washer", dishwasher: "washer",
  fitted_kitchen: "kitchen", microwave: "kitchen", coffee_machine: "kitchen", kitchenware_set: "kitchen",
};
export const categoryIcon = (c: ItemCategory): IconName => ICONS[c] ?? "table";

// Typed item names → a sensible category (English and German). Falls back to "other".
const KEYWORDS: [RegExp, ItemCategory][] = [
  [/kühl|gefrierkombi|fridge|refrigerator/i, "fridge"],
  [/gefrier|freezer/i, "freezer"],
  [/waschmaschine|washing machine|washer/i, "washing_machine"],
  [/trockner|dryer/i, "dryer"],
  [/geschirrspüler|spülmaschine|dishwasher/i, "dishwasher"],
  [/mikrowelle|microwave/i, "microwave"],
  [/kaffeemaschine|coffee machine|coffee maker/i, "coffee_machine"],
  [/fernseher|\btv\b|television/i, "tv"],
  [/einbauschrank|built-?in wardrobe/i, "built_in_wardrobe"],
  [/nachttisch|bedside|nightstand/i, "nightstand"],
  [/kleiderschrank|wardrobe|closet/i, "wardrobe"],
  [/kommode|dresser|chest of drawers/i, "dresser"],
  [/matratze|mattress/i, "mattress"],
  [/bett|bed\b/i, "bed_frame"],
  [/sofa|couch/i, "sofa"],
  [/sessel|armchair/i, "armchair"],
  [/couchtisch|coffee table/i, "coffee_table"],
  [/esstisch|dining table/i, "dining_table"],
  [/bürostuhl|office chair/i, "office_chair"],
  [/schreibtisch|desk/i, "desk"],
  [/stuhl|chair/i, "chair"],
  [/regal|bookcase|shelf|shelves/i, "shelf"],
  [/tv-?board|tv stand|sideboard/i, "tv_stand"],
  [/teppich|rug|carpet/i, "rug"],
  [/lampe|lamp/i, "lamp"],
  [/vorhang|vorhänge|curtain/i, "curtains"],
  [/spiegel|mirror/i, "mirror"],
  [/topf|kitchenware|pots/i, "kitchenware_set"],
  [/bettwäsche|bedding/i, "bedding_set"],
  [/tisch|table/i, "dining_table"],
];

export function guessCategory(label: string): ItemCategory {
  return KEYWORDS.find(([re]) => re.test(label))?.[1] ?? "other";
}
