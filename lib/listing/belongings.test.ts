import { describe, expect, it } from "vitest";
import { dropPersonalBelongings, isPersonalBelonging } from "./belongings";

const item = (category: string, label: string) => ({ category, label }) as never;

describe("personal belongings are not furnishings", () => {
  it.each(["Laptop on shelf", "Notebook", "Bücher", "Zimmerpflanze", "Vase", "Bilderrahmen", "Spielkonsole", "Kerzen", "Handy"])(
    "drops %s listed as other",
    (label) => expect(isPersonalBelonging(item("other", label))).toBe(true),
  );

  it("keeps real furniture and appliances, also under other", () => {
    for (const label of ["Garderobe", "Kleiderständer", "Bücherregal", "Schuhschrank", "Wäscheständer", "Sideboard"]) {
      expect(isPersonalBelonging(item("other", label)), label).toBe(false);
    }
  });

  it("only looks at category other: a tv or lamp keeps its own category", () => {
    expect(isPersonalBelonging(item("tv", "Fernseher"))).toBe(false);
    expect(isPersonalBelonging(item("lamp", "Stehlampe"))).toBe(false);
  });

  it("counts what it dropped", () => {
    const r = dropPersonalBelongings([item("sofa", "Sofa"), item("other", "Laptop"), item("other", "Plant")]);
    expect(r.items).toHaveLength(1);
    expect(r.dropped).toBe(2);
  });
});
