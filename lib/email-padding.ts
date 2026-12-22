export function getEmailComponentPadding(
  value: unknown,
  fallback: string,
  isNested: boolean,
  edited = false,
): string {
  const padding = typeof value === "string" && value.trim()
    ? value.trim().replace(/\s+/g, " ")
    : fallback;
  // Keep legacy nested defaults until a user explicitly sets all four sides.
  if (edited) return padding;
  const normalizedPadding = padding === "15px 16px 15px 16px"
    ? "15px 20px 15px 20px"
    : padding;

  if (!isNested) return normalizedPadding;

  const values = normalizedPadding.split(" ");
  const top = values[0] || "0";
  const bottom = values.length === 3 ? values[2] : values[2] || top;
  return `${top} 0 ${bottom} 0`;
}

export const ORSERDU_HIGHLIGHT_PADDING = "0 20px 0 20px";

export function orserduHighlightSpacing(box: {
  padding?: string;
  outerPadding?: string;
  paddingEdited?: boolean;
  spacingAfterBox?: string;
}) {
  // Older blocks included a second 10px gap in their untouched outer padding.
  const legacyDefault = !box.paddingEdited && box.padding === "0 20px 10px 20px";
  const padding = box.outerPadding ?? (legacyDefault ? ORSERDU_HIGHLIGHT_PADDING : box.padding ?? ORSERDU_HIGHLIGHT_PADDING);
  const gap = Math.max(0, parseInt(box.spacingAfterBox ?? "20", 10) || 0);
  return { padding, gap };
}
