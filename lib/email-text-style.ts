import type { BrandId } from "@/types/template";

export const DEFAULT_CUSTOM_TEXT_FONT_SIZE = "14px";
export const DEFAULT_CUSTOM_TEXT_LINE_HEIGHT = "16px";
export const DEFAULT_CUSTOM_TEXT_COLOR = "#ff66cc";

export function getReferenceLineHeight(type: string) {
  return type === "elzonris-references" || type === "elzonris-abbreviations" || type === "elzonris-ref-abbr"
    ? "12px" : "14px";
}

export function getBasicTextDefaults(brand: BrandId, type: string) {
  if (!["text", "custom-text", "bullet-list", "raw-html"].includes(type)) return;
  if (brand === "elzonris") return { fontSize: "12px", lineHeight: "14px" };
  if (brand === "orserdu") {
    return { fontSize: DEFAULT_CUSTOM_TEXT_FONT_SIZE, lineHeight: DEFAULT_CUSTOM_TEXT_LINE_HEIGHT };
  }
}

export const TEXT_COLOR_PRESETS = [
  { name: "Primary green", hex: "#006937" },
  { name: "Secondary teal", hex: "#6bcdb2" },
  { name: "Accent yellow", hex: "#ffd506" },
  { name: "Black", hex: "#000000" },
  { name: "Gray", hex: "#4d4d4f" },
  { name: "Dark teal", hex: "#61ae9a" },
  { name: "Magenta", hex: DEFAULT_CUSTOM_TEXT_COLOR },
  { name: "Blue", hex: "#183559" },
] as const;

export const ELZONRIS_TEXT_COLOR_PRESETS = [
  { name: "Primary Green", hex: "#009877" },
  { name: "Primary Orange", hex: "#f15623" },
  { name: "Primary Grey", hex: "#646464" },
  { name: "Secondary Grey", hex: "#787878" },
  { name: "Black", hex: "#000000" },
  { name: "Magenta", hex: DEFAULT_CUSTOM_TEXT_COLOR },
] as const;

export function getOrserduFooterLinkColor(color?: string): string {
  const normalized = color?.trim().toLowerCase();
  return !normalized || normalized === "#0463c1" || normalized === "#007bff"
    ? "#0563C1"
    : color ?? "#0563C1";
}
