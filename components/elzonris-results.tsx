"use client";

import { memo, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DEFAULT_RESULTS, hasResultText, editResultCopy, removeResultBullet, removeResultHeading, renderResults, resultCopy } from "@/lib/elzonris-results";
import type { EmailComponent } from "@/types/email-builder";
import { ELZONRIS_TEXT_COLOR_PRESETS } from "@/lib/email-text-style";
import { RichTextEditor } from "./rich-text-editor";

// The layout contains empty editor slots. Keep their DOM nodes stable while typing.
const Layout = memo(function Layout({ html }: { html: string }) {
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
});

type Props = {
  component: EmailComponent;
  nested: boolean;
  isSelected: boolean;
  onUpdate?: (changes: Partial<EmailComponent>) => void;
};

export function ResultsCanvas({ component, nested, isSelected, onUpdate }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(false);
  const [slots, setSlots] = useState<HTMLElement[]>([]);
  const [active, setActive] = useState("");
  const pending = useRef("");
  const [draft, setDraft] = useState("");
  // A newly requested bullet is local until the user enters copy.
  const items = (component.results ?? DEFAULT_RESULTS).map((item, i) =>
    draft === `${i}:${item.bullets.length + 1}` ? { ...item, bullets: [...item.bullets, ""] } : item);
  useLayoutEffect(() => {
    if (!isSelected || !onUpdate) {
      pending.current = "";
      setDraft("");
      setActive("");
      return;
    }
    function add(event: Event) {
      const { id, key } = (event as CustomEvent).detail;
      if (id !== component.id) return;
      pending.current = key;
      setDraft(key);
      setActive(key);
    }
    window.addEventListener("results-add-field", add);
    return () => window.removeEventListener("results-add-field", add);
  }, [component.id, isSelected, !!onUpdate]);
  useLayoutEffect(() => {
    if (!pending.current) return;
    const slot = slots.find(node => node.dataset.resultField === pending.current);
    const input = slot?.querySelector<HTMLElement>("[contenteditable]");
    if (input?.isConnected) {
      pending.current = "";
      input.focus();
    }
  }, [slots, draft]);
  const html = renderResults({ ...component, results: items, displayType: "all" }, mobile ? "mobile" : "desktop", nested, { editing: !!onUpdate, activeField: draft });
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setMobile(entry.contentRect.width <= 480));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    setSlots(Array.from(host.current!.querySelectorAll<HTMLElement>("[data-result-field]")));
  }, [html]);

  return <div className="select-text" data-results-id={component.id} ref={host}>
    <Layout html={html} />
    {onUpdate && slots.map(slot => {
      const key = slot.dataset.resultField!;
      const [index, field] = key.split(":").map(Number);
      const item = items[index];
      if (!item || field > item.bullets.length) return null;
      const value = resultCopy(item, field);
      return createPortal(
        <div className="rich-text-editor-reset-block-spacing" onFocusCapture={() => { setActive(key); setDraft(key); }}
          onKeyDownCapture={event => {
            if (event.nativeEvent.isComposing || !(event.target instanceof HTMLElement) || !event.target.isContentEditable) return;
            if ((event.key === "Enter" && !event.shiftKey) || (event.key === "Escape" && !hasResultText(event.target.textContent ?? ""))) {
              event.preventDefault();
              event.stopPropagation();
              event.target.blur();
            }
          }}
          onBlur={event => {
            setDraft(current => current === key ? "" : current);
            const editor = event.currentTarget.querySelector("[contenteditable]");
            if (!editor || hasResultText(editor.textContent ?? "")) return;
            setActive(current => current === key ? "" : current);
            // Drop cleared rows on commit so the next addition goes at the end.
            const saved = component.results ?? DEFAULT_RESULTS;
            if (field > saved[index].bullets.length || (!field && !saved[index].title)) return;
            onUpdate({ results: saved.map((chart, i) => i !== index ? chart :
              field ? removeResultBullet(chart, field - 1) : removeResultHeading(chart)) });
          }}>
          <RichTextEditor value={value} isSelected={isSelected && active === key}
            selectionPresets={ELZONRIS_TEXT_COLOR_PRESETS} useBlockColorPresets preserveSelectionColor selectionColorComponentId={component.id}
            className={`!p-0 focus:ring-1 focus:ring-blue-400 empty:before:text-slate-400 ${field ? "empty:before:content-['Type_text']" : "empty:before:content-['Type_heading']"}`}
            style={{ minHeight: "1em", WebkitTextFillColor: "currentColor" }}
            onChange={next => {
              if (next === value || !hasResultText(next, true)) return;
              onUpdate({ results: items.map((chart, i) => i === index ? editResultCopy(chart, field, next) : chart) });
            }} />
        </div>, slot, key);
    })}
  </div>;
}
