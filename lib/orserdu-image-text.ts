import type { EmailComponent } from "@/types/email-builder";

export const DEFAULT_IMAGE_TEXT_OUTER_PADDING = "0 20px";

export function getOrserduImageTextContent(
  component: Pick<EmailComponent, "imageTextSections" | "imageTextText1">,
): string {
  if (Array.isArray(component.imageTextSections)) {
    return component.imageTextSections.map((section) =>
      `<div style="color:${section.color};font-size:${section.fontSize}px;font-weight:${section.fontWeight};">${section.content}</div>`
    ).join("");
  }

  return component.imageTextText1 || "";
}

// Keep the original rich copy as the first row for saved templates and legacy sections.
export function imageTextRows(component: EmailComponent): string[] {
  const first = component.type === "orserdu-image-text-block"
    ? getOrserduImageTextContent(component) : component.imageTextText1 || "";
  return [first, ...(component.imageTextAdditionalItems ?? [])];
}

export function imageTextMarker(component: EmailComponent): string {
  return component.markerColor || (component.type === "elzonris-image-text-block" ? "#009877" : "#002E6D");
}
