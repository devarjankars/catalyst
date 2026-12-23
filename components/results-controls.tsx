"use client";

import { useEffect, useState } from "react";
import type { EmailComponent } from "@/types/email-builder";
import { DEFAULT_RESULTS, removeResultBullet, type ResultItem } from "@/lib/elzonris-results";
import { ImageUpload } from "./image-upload";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function ResultsControls({ component, onUpdate }: {
  component: EmailComponent;
  onUpdate: (changes: Partial<EmailComponent>) => void;
}) {
  const results = component.results ?? DEFAULT_RESULTS;
  const [selected, setSelected] = useState(0);
  const [bullet, setBullet] = useState(-1);
  const index = Math.min(selected, results.length - 1);
  const item = results[index];

  useEffect(() => {
    function followEditor() {
      const cell = document.activeElement?.closest<HTMLElement>("[data-result-field]");
      if (!cell || cell.closest<HTMLElement>("[data-results-id]")?.dataset.resultsId !== component.id) return;
      const [chart, field] = cell.dataset.resultField!.split(":").map(Number);
      setSelected(chart);
      setBullet(field - 1);
    }
    followEditor();
    document.addEventListener("focusin", followEditor);
    return () => document.removeEventListener("focusin", followEditor);
  }, [component.id]);

  const select = (i: number) => { setSelected(i); setBullet(-1); };
  const edit = (patch: Partial<ResultItem>) => onUpdate({
    results: results.map((entry, i) => i === index ? { ...entry, ...patch } : entry),
  });
  function addChart() {
    onUpdate({ results: [...results, { src: "", alt: "", title: "", bullets: [""] }] });
    select(results.length);
  }
  function removeChart() {
    if (results.length < 2 || !window.confirm(`Remove chart ${index + 1} and its text?`)) return;
    onUpdate({ results: results.filter((_, i) => i !== index) });
    select(Math.min(index, results.length - 2));
  }
  return <div className="space-y-3 text-sm">
    <p className="text-xs text-slate-600">Click a heading or bullet on the canvas to edit it. Select words to format them.</p>
    <div className="flex flex-wrap items-center gap-1">
      <select className="h-8 rounded border bg-white px-2" aria-label="Active chart" value={index}
        onChange={e => select(Number(e.target.value))}>
        {results.map((_, i) => <option key={i} value={i}>Chart {i + 1}</option>)}
      </select>
      <Button size="sm" variant="outline" onClick={addChart}>+ Chart</Button>
      <Button size="sm" variant="ghost" disabled={results.length < 2} onClick={removeChart}>Remove chart</Button>
    </div>
    {item && <>
      <div className="flex items-center gap-2">
        <span>Bullet text</span>
        {(["left", "center"] as const).map(align => <Button key={align} size="sm"
          aria-pressed={(item.bulletAlign ?? "left") === align}
          variant={(item.bulletAlign ?? "left") === align ? "default" : "outline"}
          onClick={() => edit({ bulletAlign: align })}>{align === "left" ? "Left" : "Center"}</Button>)}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => {
          edit({ bullets: [...item.bullets, ""] });
          setBullet(item.bullets.length);
        }}>+ Bullet</Button>
        {bullet >= 0 && bullet < item.bullets.length && <Button size="sm" variant="ghost" onClick={() => {
          edit(removeResultBullet(item, bullet));
          setBullet(-1);
        }}>Remove bullet {bullet + 1}</Button>}
      </div>
      <div className="rounded-md bg-slate-50 p-2">
        <label className="flex items-center gap-2 text-xs">Image width
          <input className="min-w-0 flex-1" type="range" min="24" max="160" value={item.imageWidth ?? 70}
            onChange={e => edit({ imageWidth: Number(e.target.value) })} />
          <span>{item.imageWidth ? item.imageWidth + "px" : "Auto"}</span>
        </label>
        <details className="mt-2" key={index} open={!item.src || undefined}>
          <summary className="cursor-pointer text-xs">{item.src ? "Replace image or edit description" : "Add image"}</summary>
          <ImageUpload currentImage={item.src} onImageUpload={src => edit({ src, alt: "" })} />
          <label>Image description<Input value={item.alt} onChange={e => edit({ alt: e.target.value })} /></label>
          <button className="rounded border bg-white p-1" onClick={() => edit({ imageWidth: 0 })}>Auto width</button>
        </details>
      </div>
    </>}
  </div>;
}
