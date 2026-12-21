import { componentTypes } from "@/data/component-types";
import type { EmailComponent } from "@/types/email-builder";
import type { EmailTemplate } from "@/types/template";
import { getBasicTextDefaults } from "./email-text-style";
import { STANDARD_SOURCE_ID_PREFIX } from "./standard-template-sources";

export function withElzonrisThirdParty(templates: EmailTemplate[]): EmailTemplate[] {
  const id = STANDARD_SOURCE_ID_PREFIX + "elzonris-third-party";
  if (templates.some(t => t.id === id || (t.brand === "elzonris" && t.category === "tpe" && !t.isUserCreated))) {
    return templates;
  }

  // Reuse the builder defaults without importing campaign-specific copy or job codes.
  const blocks = [
    "header-image", "elzonris-pi", "text", "elzonris-isi", "elzonris-brand-logo", "elzonris-footer-5-links",
  ] as const;
  const components = blocks.map((type): EmailComponent => {
    const block = componentTypes.find(item => item.type === type)!;
    return {
      ...structuredClone(block.defaultProps),
      id: id + "-" + type,
      type,
      category: type === "text" || type === "header-image" ? "basic" : "elzonris",
      ...(type === "text" ? { ...getBasicTextDefaults("elzonris", type), content: "" } : {}),
    } as unknown as EmailComponent;
  });
  return [...templates, {
    id, name: "ELZONRIS Third-Party Email", brand: "elzonris", category: "tpe",
    description: "Replace the header, add campaign copy, and review safety content and footer links before use.",
    components, optionMode: "single", isUserCreated: false, createdAt: null, updatedAt: null,
  }];
}
