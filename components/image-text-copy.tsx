import type { EmailComponent } from "@/types/email-builder";
import { imageTextMarker, imageTextRows } from "@/lib/orserdu-image-text";
import { applyTextParagraphSpacing, removeTextParagraphSpacing } from "@/lib/text-paragraph-spacing";
import { RichTextEditor } from "./rich-text-editor";

type Props = {
  component: EmailComponent;
  color: string;
  sidebar?: boolean;
  onEdit?: (updates: Partial<EmailComponent>) => void;
};

export function ImageTextCopy({ component, color, sidebar, onEdit }: Props) {
  const rows = imageTextRows(component);
  const spacing = component.paragraphSpacingPx ?? 0;
  const bullets = component.imageTextBullets;
  const save = (next: string[]) => onEdit?.({
    imageTextText1: next[0],
    ...(component.imageTextSections ? { imageTextSections: undefined } : {}),
    imageTextAdditionalItems: next.slice(1),
  });

  return (
    <div role={bullets ? "list" : undefined} style={{
      color, fontFamily: "Arial, sans-serif", fontSize: component.fontSize || "14px",
      lineHeight: component.lineHeight || "20px", textAlign: component.textAlign || "left",
      overflowWrap: "anywhere",
    }}>
      {rows.map((html, index) => (
        <div key={index} role={bullets ? "listitem" : undefined}
          style={{ display: "flex", paddingTop: index ? spacing : 0 }}>
          {bullets && <span aria-hidden style={{ flex: "0 0 16px", textAlign: "left", color: imageTextMarker(component) }}>•</span>}
          <div className="min-w-0 flex-1 rich-text-editor-reset-block-spacing [&_sup]:text-[60%] [&_sub]:text-[60%]">
            {onEdit ? (
              <RichTextEditor isSelected useBlockColorPresets preserveSelectionColor
                selectionColorComponentId={component.id}
                value={removeTextParagraphSpacing(html)}
                paragraphSpacingPx={spacing}
                className="!p-0"
                style={{ minHeight: sidebar ? "32px" : "1em" }}
                onChange={value => save(rows.map((row, i) => i === index ? value : row))}
              />
            ) : (
              <div dangerouslySetInnerHTML={{ __html: applyTextParagraphSpacing(html, spacing, false) }} />
            )}
          </div>
          {sidebar && rows.length > 1 && (
            <button type="button" className="self-start px-1 text-slate-500 hover:text-red-600"
              aria-label={`Remove item ${index + 1}`} onClick={() => save(rows.filter((_, i) => i !== index))}>×</button>
          )}
        </div>
      ))}
      {sidebar && bullets && (
        <button type="button" className="mt-2 rounded border px-2 py-1 text-xs text-slate-700"
          onClick={() => save([...rows, ""])}>+ Add bullet</button>
      )}
    </div>
  );
}
