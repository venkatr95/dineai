import { categoryLabel, categoryTone } from "@dineai/config";

/** Place-type tag. It is not a control; the card around it is the link. */
export function CategoryBadge({ category }: { category: string }) {
  const tone = categoryTone(category);
  return (
    <span
      className="category-badge"
      style={
        {
          "--badge-bg": tone.lightBg,
          "--badge-fg": tone.lightText,
          "--badge-bg-dark": tone.darkBg,
          "--badge-fg-dark": tone.darkText,
        } as React.CSSProperties
      }
    >
      {categoryLabel(category)}
    </span>
  );
}
