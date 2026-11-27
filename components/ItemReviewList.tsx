import { AddItemRow } from "./AddItemRow";
import { ItemRow } from "./ItemRow";
import type { CategoryOption, ReviewItemView } from "./types";
import type { ItemCategory } from "@/lib/types";

export function ItemReviewList({
  items,
  categoryOptions,
  onToggle,
  onQty,
  onCategory,
  onAge,
  onRemove,
  onAdd,
}: {
  items: ReviewItemView[];
  categoryOptions: CategoryOption[];
  onToggle?: (id: string, included: boolean) => void;
  onQty?: (id: string, qty: number) => void;
  onCategory?: (id: string, c: ItemCategory) => void;
  onAge?: (id: string, years: number) => void;
  onRemove?: (id: string) => void;
  onAdd?: (label: string) => void;
}) {
  return (
    <div>
      <ul className="wc-rows">
        {items.map((it) => (
          <ItemRow
            key={it.id}
            item={it}
            categoryOptions={categoryOptions}
            onToggle={onToggle && ((b) => onToggle(it.id, b))}
            onQty={onQty && ((q) => onQty(it.id, q))}
            onCategory={onCategory && ((c) => onCategory(it.id, c))}
            onAge={onAge && ((y) => onAge(it.id, y))}
            onRemove={onRemove && (() => onRemove(it.id))}
          />
        ))}
      </ul>
      <AddItemRow onAdd={onAdd} />
    </div>
  );
}
