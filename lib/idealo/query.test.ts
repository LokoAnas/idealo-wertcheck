import { describe, expect, it } from "vitest";
import { buildQueryPlan } from "./query";
import { makeItem } from "../calc/testHelpers";
import type { ItemCategory } from "../types";

const q = (over: Parameters<typeof makeItem>[0]) => buildQueryPlan(makeItem(over));

describe("German query builder", () => {
  it("sofa with seats, material and colour", () => {
    const p = q({ id: "a", category: "sofa", label: "3-seater fabric sofa, grey", attributes: { size: "3-seater", material: "fabric", color: "grey" } });
    expect(p.primary).toBe("Sofa 3-Sitzer Stoff grau");
    expect(p.retry).toBe("Sofa");
  });

  it("matches the probe query for a plain 3-seater", () => {
    expect(q({ id: "a", category: "sofa", attributes: { size: "3-seater" } }).primary).toBe("Sofa 3-Sitzer");
  });

  it("bed frame and mattress with size", () => {
    expect(q({ id: "a", category: "bed_frame", attributes: { size: "140x200" } }).primary).toBe("Bettgestell 140x200");
    expect(q({ id: "a", category: "mattress", label: "Mattress 140 × 200" }).primary).toBe("Matratze 140x200");
  });

  it("wardrobe doors and colour", () => {
    expect(q({ id: "a", category: "wardrobe", label: "2-door wardrobe, white", attributes: { color: "white" } }).primary).toBe("Kleiderschrank 2-türig weiß");
  });

  it("fridge variants", () => {
    expect(q({ id: "a", category: "fridge", label: "Fridge-freezer" }).primary).toBe("Kühl-Gefrierkombination");
    expect(q({ id: "a", category: "fridge", label: "Small fridge" }).primary).toBe("Kühlschrank");
  });

  it("lamp variants", () => {
    expect(q({ id: "a", category: "lamp", label: "Floor lamp" }).primary).toBe("Stehlampe");
    expect(q({ id: "a", category: "lamp", label: "Table lamp" }).primary).toBe("Tischlampe");
  });

  it("tv with inch size", () => {
    expect(q({ id: "a", category: "tv", attributes: { size: '55"' } }).primary).toBe("Fernseher 55 Zoll");
  });

  it("appliances ignore colour and material", () => {
    expect(q({ id: "a", category: "washing_machine", attributes: { color: "white" } }).primary).toBe("Waschmaschine");
  });

  it("brand + model first when confident, specific as retry", () => {
    const p = q({ id: "a", category: "sofa", confidence: 0.9, attributes: { brand: "IKEA", model: "Kivik", size: "3-seater" } });
    expect(p.primary).toBe("IKEA Kivik");
    expect(p.retry).toBe("Sofa 3-Sitzer");
  });

  it("ignores brand + model at low confidence", () => {
    expect(q({ id: "a", category: "sofa", confidence: 0.5, attributes: { brand: "IKEA", model: "Kivik" } }).primary).toBe("Sofa");
  });

  it("no retry when the specific query is already bare", () => {
    expect(q({ id: "a", category: "dresser" }).retry).toBeUndefined();
  });

  it("every category except fitted_kitchen/other yields a non-empty German query", () => {
    const cats: ItemCategory[] = ["sofa","armchair","bed_frame","mattress","wardrobe","dresser","nightstand","dining_table","chair","desk","office_chair","shelf","tv_stand","coffee_table","rug","lamp","curtains","mirror","fridge","freezer","washing_machine","dryer","dishwasher","microwave","coffee_machine","tv","kitchenware_set","bedding_set","built_in_wardrobe","bathroom_cabinet"];
    for (const category of cats) expect(q({ id: "a", category }).primary.length).toBeGreaterThan(2);
  });

  it("'other' uses the label", () => {
    expect(q({ id: "a", category: "other", label: "Bücherwagen" }).primary).toBe("Bücherwagen");
  });
});
