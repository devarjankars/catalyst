"use client";

import { useEffect, useState } from "react";
import type { EmailComponent } from "@/types/email-builder";
import { DEFAULT_RESULTS, RESULT_COLORS, type ResultItem } from "@/lib/elzonris-results";
import { formatRuns, shiftRuns, type TextFormat } from "@/lib/text-runs";
import { ImageUpload } from "./image-upload";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

type Selection = { field: number; start: number; end: number };

// Count hard breaks as one character, just like the corresponding textarea.
function offset(cell: Element, node: Node, end: number) {
  const range = document.createRange();
  range.selectNodeContents(cell);
  range.setEnd(node, end);
  const fragment = range.cloneContents();
  return (fragment.textContent?.length ?? 0) + fragment.querySelectorAll("br").length;
}

export function ResultsControls({ component, onUpdate }: {
  component: EmailComponent;
  onUpdate: (changes: Partial<EmailComponent>) => void;
}) {
  const [index, setIndex] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  const results = component.results ?? DEFAULT_RESULTS;
  const item = results[index];
  const edit = (patch: Partial<ResultItem>) => onUpdate({
    results: results.map((entry, i) => i === index ? { ...entry, ...patch } : entry),
  });

  useEffect(() => {
    function readSelection() {
      const selected = window.getSelection();
      if (!selected?.rangeCount) return;
      const range = selected.getRangeAt(0);
      const node = range.startContainer;
      const cell = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-result-field]");
      if (!cell || cell.closest<HTMLElement>("[data-results-id]")?.dataset.resultsId !== component.id) return;
      const [chart, field] = cell.dataset.resultField!.split(":").map(Number);
      setIndex(chart);
      setSelection(range.collapsed || !cell.contains(range.endContainer) ? null : {
        field, start: offset(cell, node, range.startOffset), end: offset(cell, range.endContainer, range.endOffset),
      });
    }
    readSelection();
    document.addEventListener("mouseup", readSelection);
    document.addEventListener("touchend", readSelection);
    return () => {
      document.removeEventListener("mouseup", readSelection);
      document.removeEventListener("touchend", readSelection);
    };
  }, [component.id]);

  function inputProps(field: number, value: string) {
    return {
      value,
      onSelect: (e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { selectionStart: start, selectionEnd: end } = e.currentTarget;
        setSelection(start !== null && end !== null && start < end ? { field, start, end } : null);
      },
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const next = e.target.value;
        setSelection(null);
        const formats = { ...item.formats, [field]: shiftRuns(item.formats?.[field] ?? [], value, next) };
        if (!field) edit({ title: next, formats });
        else edit({ bullets: item.bullets.map((old, i) => i + 1 === field ? next : old), formats });
      },
    };
  }
  function removeBullet(index: number) {
    const formats: ResultItem["formats"] = {};
    for (const [key, runs] of Object.entries(item.formats ?? {})) {
      const field = Number(key);
      if (field !== index + 1) formats[field > index + 1 ? field - 1 : field] = runs;
    }
    setSelection(null);
    edit({ bullets: item.bullets.filter((_, i) => i !== index), formats });
  }
  function apply(change: TextFormat | null) {
    if (!selection) return;
    const { field, start, end } = selection;
    const runs = formatRuns(item.formats?.[field] ?? [], start, end, change);
    edit({ formats: { ...item.formats, [field]: runs } });
  }
  const heading = selection?.field === 0;
  const selected = selection && (heading ? item.title : item.bullets[selection.field - 1])?.slice(selection.start, selection.end);
  const active = selection && item.formats?.[selection.field]?.find(run => run.start <= selection.start && selection.start < run.end);
  const bold = active?.bold ?? heading;
  const ink = heading ? component.resultHeadingColor || RESULT_COLORS.resultHeadingColor : component.color || RESULT_COLORS.color;
  const button = "h-8 min-w-8 rounded border bg-white px-2 aria-pressed:bg-blue-100 hover:border-blue-500";

  return <div className="space-y-3 text-sm">
    <div className="flex gap-1">
      {results.map((_, i) => <Button key={i} size="sm" variant={index === i ? "default" : "outline"}
        aria-pressed={index === i} onClick={() => { setIndex(i); setSelection(null); }}>Chart {i + 1}</Button>)}
    </div>
    <div className="rounded-md bg-slate-50 p-2">
      <label className="flex items-center gap-2 text-xs">Image width
        <input className="min-w-0 flex-1" type="range" min="24" max="160" value={item.imageWidth ?? 70}
          onChange={e => edit({ imageWidth: Number(e.target.value) })} />
        <span>{item.imageWidth ? item.imageWidth + "px" : "Auto"}</span>
      </label>
      <details className="mt-2" key={index}>
        <summary className="cursor-pointer text-xs">Replace image or edit description</summary>
        <ImageUpload currentImage={item.src} onImageUpload={src => edit({ src, alt: "" })} />
        <label>Image description<Input value={item.alt} onChange={e => edit({ alt: e.target.value })} /></label>
        <button className={button} onClick={() => edit({ imageWidth: 0 })}>Auto width</button>
      </details>
    </div>
    {selected ? <div className="sticky top-0 z-10 space-y-2 rounded-md border bg-white p-2 text-xs">
      <div className="truncate" title={selected}>Selected “{selected}”</div>
      <div className="flex flex-wrap items-center gap-1">
        <button className={button} aria-label="Bold" aria-pressed={bold} onClick={() => apply({ bold: !bold })}><b>B</b></button>
        <button className={button} aria-label="Italic" aria-pressed={!!active?.italic} onClick={() => apply({ italic: !active?.italic })}><i>I</i></button>
        {(["super", "sub"] as const).map(script => <button key={script} className={button}
          aria-label={script === "super" ? "Superscript" : "Subscript"} aria-pressed={active?.script === script}
          onClick={() => apply({ script: active?.script === script ? "normal" : script })}>
          {script === "super" ? "x²" : "x₂"}</button>)}
        <input type="color" aria-label="Selected text color" className="h-8 w-8" value={active?.ink ?? ink}
          onChange={e => apply({ ink: e.target.value })} />
        <select aria-label="Selected font size" className={button} value={active?.size ?? 0}
          onChange={e => apply({ size: Number(e.target.value) })}>
          <option value={0}>Default size</option>
          {Array.from({ length: 41 }, (_, i) => <option key={i} value={8 + i}>{8 + i}px</option>)}
        </select>
        <button className={button} onClick={() => apply(null)}>Reset</button>
        <button className={button} onClick={() => setSelection(null)}>Done</button>
      </div>
    </div> : <p className="text-xs text-slate-600">Select words on the canvas or in the fields below to format them.</p>}
    <label className="block">Heading<Input {...inputProps(0, item.title)} /></label>
    <div>Bullets</div>
    {item.bullets.map((text, i) => <div className="flex gap-1" key={i}>
      <textarea className="min-w-0 flex-1 rounded border p-2 text-sm" aria-label={`Bullet ${i + 1}`} {...inputProps(i + 1, text)} />
      <Button size="icon" variant="ghost" aria-label={`Remove bullet ${i + 1}`} onClick={() => removeBullet(i)}>×</Button>
    </div>)}
    <Button size="sm" variant="outline" onClick={() => edit({ bullets: [...item.bullets, ""] })}>+ Add bullet</Button>
  </div>;
}
