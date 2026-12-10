"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock3, History, Loader2, Monitor, Moon, Plus, RotateCcw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { buildEmailPreviewHtml } from "@/lib/email-preview-html";
import { firebaseService } from "@/services/firebase-service";
import type { EmailTemplateVersion, EmailTemplateVersionContent } from "@/types/template";

const versionLabels = { named: "Named version", draft: "Draft backup", restore: "Restore backup" };

interface VersionHistoryDialogProps {
  templateId: string;
  templateName: string;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
  onRestore: (version: EmailTemplateVersionContent) => Promise<void>;
}

export function VersionHistoryDialog({ templateId, templateName, onClose, onSave, onRestore }: VersionHistoryDialogProps) {
  const [versions, setVersions] = useState<EmailTemplateVersion[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [operation, setOperation] = useState<"save" | "restore" | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(0);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [dark, setDark] = useState(false);
  const [option, setOption] = useState(1);
  const version = versions.find(item => item.id === selectedId) ?? versions[0];
  const count = version?.content.optionMode === "three" ? 3 : version?.content.optionMode === "two" ? 2 : 1;

  useEffect(() => {
    let active = true;
    firebaseService.listTemplateVersions(templateId).then(items => {
      if (active) setVersions(items);
    }).catch(() => {
      if (active) setError("Could not load version history.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [request, templateId]);

  const html = useMemo(() => {
    const content = version?.content;
    if (!content) return "";
    const components = option === 2 ? content.option2Components ?? []
      : option === 3 ? content.option3Components ?? [] : content.components;
    return buildEmailPreviewHtml(components, content.preheaderText, dark, mobile);
  }, [version, option, dark, mobile]);

  const refresh = () => {
    setLoading(true);
    setError("");
    setRequest(value => value + 1);
  };

  const save = async () => {
    if (!name.trim() || operation) return;
    setOperation("save");
    setError("");
    try {
      await onSave(name.trim());
      setName("");
      setSelectedId("");
      setOption(1);
      setConfirmRestore(false);
      refresh();
    } catch {
      setError("Could not save this version. Your draft is still open.");
    } finally {
      setOperation(null);
    }
  };

  const restore = async () => {
    if (!version || operation) return;
    setOperation("restore");
    setError("");
    try {
      await onRestore(version.content);
    } catch (error) {
      setError(error instanceof Error && error.message.startsWith("The draft changed")
        ? error.message : "Could not create a recovery snapshot. Your draft has not changed.");
      setOperation(null);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !operation) onClose(); }}>
      <DialogContent className="flex h-[min(820px,92dvh)] w-[min(1040px,96vw)] max-w-none flex-col gap-0 overflow-hidden border-slate-200 p-0">
        <DialogHeader className="border-b border-slate-200 px-5 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4 text-blue-600" aria-hidden="true" />Version history</DialogTitle>
          <DialogDescription className="truncate">{templateName}</DialogDescription>
        </DialogHeader>

        {error && (
          <div role="alert" className="flex items-center justify-between gap-3 border-b bg-red-50 px-4 py-2 text-xs text-red-800">
            {error}
            {error === "Could not load version history." && <Button type="button" size="sm" variant="ghost" onClick={refresh}>Retry</Button>}
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-rows-[minmax(120px,35%)_minmax(0,1fr)] md:grid-cols-[260px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
          <section aria-label="Saved versions" className="flex min-h-0 flex-col border-b border-slate-200 bg-slate-50 md:border-b-0 md:border-r">
            <form className="flex gap-1.5 border-b border-slate-200 bg-white p-3" onSubmit={event => { event.preventDefault(); void save(); }}>
              <Input aria-label="Version name" placeholder="Name this version" className="h-8 min-w-0 text-xs" maxLength={100}
                value={name} onChange={event => setName(event.target.value)} />
              <Button type="submit" size="icon" className="h-8 w-8 shrink-0" title="Save named version" aria-label="Save named version" disabled={!name.trim() || !!operation}>
                {operation === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              </Button>
            </form>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
              {loading && <p role="status" className="p-2 text-xs text-slate-600">Loading versions…</p>}
              {!loading && !error && versions.length === 0 && <p className="p-2 text-xs text-slate-600">Save a named version to start your history.</p>}
              {versions.map(item => (
                <button key={item.id} type="button" aria-pressed={item.id === version?.id} disabled={!!operation}
                  className="flex w-full items-start gap-2 rounded-md border border-transparent px-2 py-2 text-left hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 aria-pressed:border-blue-200 aria-pressed:bg-blue-50"
                  onClick={() => { setSelectedId(item.id); setOption(1); setConfirmRestore(false); }}>
                  <Clock3 aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-slate-900" title={item.name}>{item.name}</span>
                    <span className="block text-[11px] text-slate-600">{versionLabels[item.kind]}{item.savedAt && <> · <time dateTime={item.savedAt.toISOString()}>{item.savedAt.toLocaleString()}</time></>}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Version preview" className="flex min-h-0 min-w-0 flex-col bg-slate-100">
            {version ? (
              <>
                <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white p-2">
                  <span className="min-w-0 flex-1 truncate px-1 text-sm font-medium" title={version.name}>{version.name}</span>
                  {count > 1 && <select aria-label="Preview option" value={option} onChange={event => setOption(Number(event.target.value))} className="h-8 rounded-md border px-2 text-xs">
                    {Array.from({ length: count }, (_, index) => <option key={index} value={index + 1}>Option {index + 1}</option>)}
                  </select>}
                  <div role="group" aria-label="Preview display" className="flex rounded-md border">
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 aria-pressed:bg-blue-50" title="Desktop preview" aria-label="Desktop preview" aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor className="h-4 w-4" /></Button>
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 aria-pressed:bg-blue-50" title="Mobile preview" aria-label="Mobile preview" aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone className="h-4 w-4" /></Button>
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 aria-pressed:bg-blue-50" title="Dark mode" aria-label="Dark mode" aria-pressed={dark} onClick={() => setDark(value => !value)}><Moon className="h-4 w-4" /></Button>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs" disabled={!!operation} onClick={() => setConfirmRestore(true)}><RotateCcw className="h-3.5 w-3.5" />Restore</Button>
                </div>
                {confirmRestore && (
                  <div className="flex flex-wrap items-center gap-2 border-b border-blue-200 bg-blue-50 p-3">
                    <p className="min-w-44 flex-1 text-xs text-slate-800">Restore this version into your draft? We’ll save a recovery snapshot first. Use Save Draft to save the restored changes to the shared emailer.</p>
                    <Button type="button" size="sm" variant="ghost" disabled={!!operation} onClick={() => setConfirmRestore(false)}>Cancel</Button>
                    <Button type="button" size="sm" disabled={!!operation} onClick={() => void restore()}>{operation === "restore" ? "Restoring…" : "Restore draft"}</Button>
                  </div>
                )}
                <div className="min-h-0 flex-1 p-2 md:p-3">
                  <iframe title="Email version preview" sandbox="" srcDoc={html} className="mx-auto block h-full w-full rounded-md border bg-white shadow-sm" style={{ maxWidth: mobile ? 375 : 600 }} />
                </div>
              </>
            ) : <p className="m-auto p-4 text-sm text-slate-600">{loading ? "Loading preview…" : "Select a version to preview it."}</p>}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
