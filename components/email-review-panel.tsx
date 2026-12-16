"use client";

import { Button } from "@/components/ui/button";
import type { GrammarFinding, ReviewFinding } from "@/lib/email-review";

export interface OptionReview {
  name: string;
  findings: ReviewFinding[];
}

interface EmailReviewPanelProps {
  options: OptionReview[];
  suggestions: GrammarFinding[];
  complete: boolean;
  onEdit: (name: string) => void;
  onDecorative: (name: string, offset: number) => void;
}

export function EmailReviewPanel({ options, suggestions, complete, onEdit, onDecorative }: EmailReviewPanelProps) {
  return (
    <section aria-label="Email review results" className="space-y-4 text-sm">
      {options.map(option => {
        const copySuggestions = suggestions.filter(finding => finding.option === option.name);
        return (
          <section key={option.name} className="space-y-3 rounded-2xl border border-white/10 bg-[#191923] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-white">{option.name === "index" ? "Email" : option.name.replace("Option", "Option ")}</h3>
              {(option.findings.length > 0 || copySuggestions.length > 0) && (
                <Button type="button" variant="ghost" size="sm" className="text-violet-200 hover:bg-violet-400/10 hover:text-violet-100" onClick={() => onEdit(option.name)}>Back to editor</Button>
              )}
            </div>
            {option.findings.length > 0 && (
              <>
                <h4 className="text-xs font-semibold text-rose-300">Fix before exporting</h4>
                <ul className="space-y-2">
                  {option.findings.map((finding, index) => (
                    <li className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-3" key={index}>
                      {finding.line && <span className="mr-1 text-xs text-slate-400">HTML line {finding.line} ·</span>}
                      <span className="break-words">{finding.message}</span>
                      {finding.imageOffset !== undefined && (
                        <div className="mt-2 space-y-1">
                          {finding.imageSrc && /^(?:https?:\/\/|\/(?!\/))/i.test(finding.imageSrc) && (
                            <img src={finding.imageSrc} alt="Image flagged in review" loading="lazy"
                              className="h-12 max-w-28 rounded border object-contain" />
                          )}
                          <p className="break-all text-xs text-slate-400">{finding.imageSrc?.slice(0, 200) || "Image has no source"}</p>
                          <Button type="button" variant="outline" size="sm"
                            className="border-white/15 bg-[#232133] text-violet-100 hover:bg-[#302749] hover:text-white"
                            onClick={() => onDecorative(option.name, finding.imageOffset!)}>
                            Confirm decorative
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {copySuggestions.length > 0 && (
              <>
                <h4 className="text-xs font-semibold text-amber-200">Spelling and grammar suggestions</h4>
                <ul className="space-y-2">
                  {copySuggestions.map((finding, index) => (
                    <li className="space-y-2 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3" key={index}>
                      <blockquote className="break-words border-l-2 border-amber-300/60 pl-3 font-medium text-slate-100">“{finding.quote}”</blockquote>
                      <p className="text-slate-300">{finding.issue}</p>
                      <div className="rounded-md bg-emerald-400/10 px-3 py-2">
                        <p className="mb-1 text-xs font-semibold text-emerald-300">Suggested wording</p>
                        <q className="break-words text-emerald-100">{finding.correction}</q>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {option.findings.length === 0 && copySuggestions.length === 0 && (
              <p className="text-slate-400">{complete ? "No blocking issues or copy suggestions." : "HTML checks passed for this option."}</p>
            )}
          </section>
        );
      })}
    </section>
  );
}
