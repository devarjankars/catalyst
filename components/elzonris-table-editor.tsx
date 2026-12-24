"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import type { EmailComponent } from "@/types/email-builder";
import { DEFAULT_ELZONRIS_TABLE, editCells, formatRuns, shiftRuns, renderElzonrisTable, type Cell, type CellStyle } from "@/lib/elzonris-table";
import { BuilderToolbarContext } from "./builder-toolbar-context";

// Leave the cell DOM intact while moving the selection or editing a value.
const Grid = React.memo(function Grid({ html }: { html: string }) {
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
});

function address(target: EventTarget): Cell | null {
  const key = target instanceof Element && target.closest<HTMLElement>("[data-cell]")?.dataset.cell;
  if (!key) return null;
  const [r, c] = key.split("-").map(Number);
  return { r, c };
}

export function TableEditor({ component, isSelected, onSelect, onUpdate }: {
  component: EmailComponent;
  isSelected: boolean;
  onSelect: () => void;
  onUpdate: (updates: Partial<EmailComponent>) => void;
}) {
  const { formatting } = React.useContext(BuilderToolbarContext);
  const table = component.elzonrisTable ?? DEFAULT_ELZONRIS_TABLE;
  const root = React.useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = React.useState<Cell | null>(null);
  const [end, setEnd] = React.useState<Cell | null>(null);
  const [draft, setDraft] = React.useState<string | null>(null);
  const [selection, setSelection] = React.useState<{ start: number; end: number; source: string } | null>(null);
  const toolbar = React.useRef<HTMLDivElement>(null);
  const committingFormat = React.useRef(false);
  const toolbarPress = React.useRef(false);
  const html = React.useMemo(() => renderElzonrisTable(component, false, false, true), [component]);
  const { r, c } = end ?? { r: 0, c: 0 };
  const row = table.rows[r - 1];
  const value = (row?.cells ?? table.headers)[c];
  const style = (row ? row.styles : table.headerStyles)?.[c];
  const runs = selection && draft !== null && style?.runs
    ? shiftRuns(style.runs, value, selection.source) : style?.runs;
  const inline = selection && runs?.find(run => run.start <= selection.start && run.end > selection.start);
  const italic = inline?.italic ?? !!style?.italic;
  const bold = inline?.bold ?? style?.bold ?? (!r || (!c && !!row?.bold));
  const active = isSelected && anchor && end && value !== undefined &&
    anchor.c < table.headers.length && anchor.r <= table.rows.length;
  const cell = () => root.current?.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`);

  React.useLayoutEffect(() => {
    if (!active) {
      setSelection(null);
      setAnchor(null);
      setEnd(null);
      setDraft(null);
    }
    root.current?.querySelectorAll<HTMLElement>("[data-cell]").forEach(node => {
      const pos = address(node)!;
      const selected = active && anchor && pos.r >= Math.min(anchor.r, r) && pos.r <= Math.max(anchor.r, r)
        && pos.c >= Math.min(anchor.c, c) && pos.c <= Math.max(anchor.c, c);
      node.style.boxShadow = selected ? "inset 0 0 0 2px #2563eb" : "";
      node.style.position = "relative";
      node.style.cursor = "cell";
    });
  }, [active, anchor, r, c, html]);

  React.useLayoutEffect(() => {
    if (committingFormat.current) {
      committingFormat.current = false;
      root.current?.focus({ preventScroll: true });
    }
    const input = root.current?.querySelector("textarea");
    if (input && draft !== null) input.setSelectionRange(draft.length, draft.length);
  }, [draft]);

  function apply(change: CellStyle | string | null) {
    if (!active || !anchor || !end) return;
    if (selection && typeof change !== "string" && !change?.align) {
      const input = root.current?.querySelector("textarea");
      const base = input ? editCells(table, end, end, input.value) : table;
      const current = (r ? base.rows[r - 1].styles : base.headerStyles)?.[c];
      const runs = formatRuns(current?.runs ?? [], selection.start, selection.end, change);
      committingFormat.current = !!input;
      setDraft(null);
      onUpdate({ elzonrisTable: editCells(base, end, end, { runs }) });
      return;
    }
    onUpdate({ elzonrisTable: editCells(table, anchor, end, change) });
  }
  function move(next: Cell, extend = false) {
    setSelection(null);
    if (!extend) setAnchor(next);
    setEnd(next);
    root.current?.focus({ preventScroll: true });
  }
  function navigate(key: string, shift: boolean) {
    let x = c, y = r;
    if (key === "Tab") {
      x += shift ? -1 : 1;
      if (x === table.headers.length) { x = 0; y++; }
      if (x < 0) { x = table.headers.length - 1; y--; }
    } else {
      if (key === "ArrowUp") y--;
      if (key === "ArrowDown" || key === "Enter") y++;
      if (key === "ArrowLeft") x--;
      if (key === "ArrowRight") x++;
    }
    if (x < 0 || x >= table.headers.length || y < 0 || y > table.rows.length) return;
    move({ r: y, c: x }, shift && key.startsWith("Arrow"));
    root.current?.querySelector(`[data-cell="${y}-${x}"]`)?.scrollIntoView({ block: "nearest" });
  }
  function start(text: string) {
    setSelection(null);
    setAnchor(end);
    setDraft(text);
  }
  const host = draft !== null && active && cell();
  const button = "rounded border bg-white px-2 py-1 hover:bg-slate-100 aria-pressed:bg-blue-100";
  return <div data-table-editor="" tabIndex={0} ref={root} aria-label="Edit table cells"
    className="select-none outline-none"
    onMouseDown={e => {
      const pos = address(e.target);
      if (!pos || e.button !== 0 || e.target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      if (!isSelected) onSelect();
      move(pos, !!active && e.shiftKey);
    }}
    onMouseOver={e => {
      const pos = address(e.target);
      if (active && pos && e.buttons === 1 && draft === null) setEnd(pos);
    }}
    onDoubleClick={e => {
      if (active && address(e.target) && draft === null) start(value);
    }}
    onKeyDown={e => {
      if (!active || e.target !== root.current || e.nativeEvent.isComposing || e.altKey) return;
      const key = e.key;
      if (e.ctrlKey || e.metaKey) {
        if (key.toLowerCase() === "b") apply({ bold: !bold });
        else if (key.toLowerCase() === "i") apply({ italic: !italic });
        else return;
      } else if (key === "Escape") setSelection(null);
      else if (key === "Delete" || key === "Backspace") {
        if (selection) {
          apply(value.slice(0, selection.start) + value.slice(selection.end));
          setSelection(null);
        } else apply("");
      }
      else if (key === "Tab" && (e.shiftKey ? !r && !c : r === table.rows.length && c === table.headers.length - 1)) return;
      else if (key.startsWith("Arrow") || key === "Tab") navigate(key, e.shiftKey);
      else if (key === "Enter" || key === "F2") start(value);
      else if (key.length === 1) {
        if (selection) {
          start(value.slice(0, selection.start) + key + value.slice(selection.end));
          const caret = selection.start + 1;
          requestAnimationFrame(() => root.current?.querySelector("textarea")?.setSelectionRange(caret, caret));
        } else start(key);
      }
      else return;
      e.preventDefault();
      e.stopPropagation();
    }}>
    <Grid html={html} />
    {host && createPortal(<textarea autoFocus aria-label="Cell value" defaultValue={draft ?? ""}
      className="absolute left-0 top-0 z-10 h-full min-h-12 w-full select-text border-2 border-blue-600 bg-white p-1 text-sm text-black"
      onSelect={e => {
        const { selectionStart: start, selectionEnd: end, value } = e.currentTarget;
        setSelection(start < end ? { start, end, source: value } : null);
      }}
      onBlur={e => {
        if (committingFormat.current) return;
        if (!toolbarPress.current && !toolbar.current?.contains(e.relatedTarget)) setSelection(null);
        toolbarPress.current = false;
        if (e.currentTarget.value !== value) apply(e.currentTarget.value);
        setDraft(null);
      }}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (selection && (e.ctrlKey || e.metaKey) && ["b", "i"].includes(e.key?.toLowerCase())) {
          e.preventDefault();
          e.stopPropagation();
          apply(e.key?.toLowerCase() === "b" ? { bold: !bold } : { italic: !italic });
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.currentTarget.value = value;
          move({ r, c });
        } else if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
          e.preventDefault();
          root.current?.focus({ preventScroll: true });
          navigate(e.key, e.shiftKey);
        }
      }} />, host)}
    {formatting && active && anchor && createPortal(
      <div data-table-editor="" ref={toolbar}
        onMouseDown={() => { toolbarPress.current = true; }}
        onMouseUp={() => { toolbarPress.current = false; }}
        className="mb-3 space-y-2 text-xs" onClick={e => {
        e.stopPropagation();
        if (e.target instanceof Element && e.target.closest("button")) root.current?.focus({ preventScroll: true });
      }}>
        {selection ? <strong className="block truncate" title={selection.source.slice(selection.start, selection.end)}>Selected text “{selection.source.slice(selection.start, selection.end)}”</strong> : <strong>Selected cells ({(Math.abs(anchor.r - r) + 1) * (Math.abs(anchor.c - c) + 1)})</strong>}
        <div className="flex flex-wrap gap-1">
          <button className={button} aria-pressed={bold} onClick={() => apply({ bold: !bold })}><b>Bold</b></button>
          <button className={button} aria-pressed={italic} onClick={() => apply({ italic: !italic })}><i>Italic</i></button>
          {!selection && (["left", "center", "right"] as const).map(align =>
            <button key={align} className={button} aria-pressed={(style?.align ?? (c ? "center" : "left")) === align}
              onClick={() => apply({ align })}>{align}</button>)}
        </div>
        <div className="flex gap-3">
          <label>Text <input type="color" value={inline?.ink ?? style?.ink ?? (r ? table.text : table.headerText)}
            onChange={e => apply({ ink: e.target.value })} /></label>
          <label>Fill <input type="color" value={inline?.fill ?? style?.fill ?? (!r ? table.headerFill : r % 2 ? table.stripe : table.fill)}
            onChange={e => apply({ fill: e.target.value })} /></label>
        </div>
        <div className="flex gap-1">
          <button className={button} onClick={() => apply(null)}>Reset formatting</button>
          {selection ? <button className={button} onClick={() => setSelection(null)}>Done</button>
            : <button className={button} onClick={() => apply("")}>Clear values</button>}
        </div>
      </div>, formatting)}
  </div>;
}
