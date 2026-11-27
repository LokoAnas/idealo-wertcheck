import type { Item, ItemCategory } from "../types";

// Deterministic German query builder (SPEC §6.6 step 1). No LLM involved.

const NOUN: Record<ItemCategory, string> = {
  sofa: "Sofa",
  armchair: "Sessel",
  bed_frame: "Bettgestell",
  mattress: "Matratze",
  wardrobe: "Kleiderschrank",
  dresser: "Kommode",
  nightstand: "Nachttisch",
  dining_table: "Esstisch",
  chair: "Stuhl",
  desk: "Schreibtisch",
  office_chair: "Bürostuhl",
  shelf: "Regal",
  tv_stand: "TV-Board",
  coffee_table: "Couchtisch",
  rug: "Teppich",
  lamp: "Stehlampe", // refined below (Tischlampe)
  curtains: "Vorhang",
  mirror: "Spiegel",
  fridge: "Kühlschrank", // refined below (Kühl-Gefrierkombination)
  freezer: "Gefrierschrank",
  washing_machine: "Waschmaschine",
  dryer: "Wäschetrockner",
  dishwasher: "Geschirrspüler",
  microwave: "Mikrowelle",
  coffee_machine: "Kaffeemaschine",
  tv: "Fernseher",
  kitchenware_set: "Topfset",
  bedding_set: "Bettwäsche Set",
  built_in_wardrobe: "Kleiderschrank",
  bathroom_cabinet: "Badschrank",
  fitted_kitchen: "Küche",
  other: "", // taken from the item label
};

const COLORS: Record<string, string> = {
  grey: "grau", gray: "grau", white: "weiß", black: "schwarz", brown: "braun",
  beige: "beige", blue: "blau", green: "grün", red: "rot", yellow: "gelb",
  anthracite: "anthrazit", cream: "creme", pink: "rosa", orange: "orange",
  natural: "natur", silver: "silber", gold: "gold",
};

const MATERIALS: Record<string, string> = {
  fabric: "Stoff", textile: "Stoff", leather: "Leder", "faux leather": "Kunstleder",
  wood: "Holz", wooden: "Holz", oak: "Eiche", pine: "Kiefer", metal: "Metall",
  glass: "Glas", velvet: "Samt", rattan: "Rattan", plastic: "Kunststoff",
};

// Colour and material only narrow furniture searches, not appliances.
const APPLIANCES = new Set<ItemCategory>([
  "fridge", "freezer", "washing_machine", "dryer", "dishwasher", "microwave",
  "coffee_machine", "tv", "kitchenware_set", "bedding_set",
]);

function german(map: Record<string, string>, value: string | undefined): string | undefined {
  if (!value) return undefined;
  const key = value.trim().toLowerCase();
  if (!key) return undefined;
  return map[key] ?? key; // unknown words (already German, e.g. "grau") pass through
}

const text = (item: Pick<Item, "label" | "attributes">) =>
  `${item.attributes.size ?? ""} ${item.label}`.toLowerCase();

function seats(item: Pick<Item, "label" | "attributes">): string | undefined {
  const m = text(item).match(/(\d)[\s-]?(seater|seat|sitzer|sitz)/);
  return m ? `${m[1]}-Sitzer` : undefined;
}

function doors(item: Pick<Item, "label" | "attributes">): string | undefined {
  const m = text(item).match(/(\d)[\s-]?(door|doors|türig|tür)/);
  return m ? `${m[1]}-türig` : undefined;
}

function bedSize(item: Pick<Item, "label" | "attributes">): string | undefined {
  const m = text(item).match(/(\d{2,3})\s?[x×]\s?(\d{2,3})/);
  return m ? `${m[1]}x${m[2]}` : undefined;
}

function inches(item: Pick<Item, "label" | "attributes">): string | undefined {
  const m = text(item).match(/(\d{2,3})\s?(inch|zoll|"|″|in\b)/);
  return m ? `${m[1]} Zoll` : undefined;
}

function noun(item: Item): string {
  const t = text(item);
  switch (item.category) {
    case "lamp":
      return /table|desk|tisch|bedside/.test(t) ? "Tischlampe" : "Stehlampe";
    case "fridge":
      return /freezer|combi|gefrier|kombi/.test(t) ? "Kühl-Gefrierkombination" : "Kühlschrank";
    case "other":
      return item.label.trim();
    default:
      return NOUN[item.category];
  }
}

function specific(item: Item): string {
  const parts: (string | undefined)[] = [noun(item)];
  switch (item.category) {
    case "sofa":
      parts.push(seats(item));
      break;
    case "bed_frame":
    case "mattress":
      parts.push(bedSize(item));
      break;
    case "wardrobe":
    case "built_in_wardrobe":
      parts.push(doors(item));
      break;
    case "tv":
      parts.push(inches(item));
      break;
  }
  if (!APPLIANCES.has(item.category) && item.category !== "other") {
    parts.push(german(MATERIALS, item.attributes.material), german(COLORS, item.attributes.color));
  }
  return parts.filter(Boolean).join(" ");
}

export type QueryPlan = {
  /** First query to try */
  primary: string;
  /** One retry if nothing suitable came back; undefined when identical to primary */
  retry?: string;
};

/**
 * Brand + model first when clearly visible (confidence ≥ 0.8), then the specific query.
 * Otherwise specific first, then the bare category noun (drops colour/material/size).
 */
export function buildQueryPlan(item: Item): QueryPlan {
  const spec = specific(item);
  const broad = noun(item);
  const { brand, model } = item.attributes;

  if (brand && model && item.confidence >= 0.8) {
    return { primary: `${brand} ${model}`.trim(), retry: spec };
  }
  return { primary: spec, retry: spec === broad ? undefined : broad };
}
