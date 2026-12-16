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
    <section aria-label="Email review results" className="space-y-3 rounded-lg border bg-slate-50 p-3 text-sm">
      {options.map(option => {
        const copySuggestions = suggestions.filter(finding => finding.option === option.name);
        return (
          <section key={option.name} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-slate-900">{option.name === "index" ? "Email" : option.name.replace("Option", "Option ")}</h3>
              {(option.findings.length > 0 || copySuggestions.length > 0) && (
                <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(option.name)}>Back to editor</Button>
              )}
            </div>
            {option.findings.length > 0 && (
              <>
                <h4 className="text-xs font-semibold text-red-800">Fix before exporting</h4>
                <ul className="space-y-2">
                  {option.findings.map((finding, index) => (
                    <li className="rounded-md border border-red-200 bg-white p-2" key={index}>
                      {finding.line && <span className="mr-1 text-xs text-slate-600">HTML line {finding.line} ·</span>}
                      <span className="break-words">{finding.message}</span>
                      {finding.imageOffset !== undefined && (
                        <div className="mt-2 space-y-1">
                          {finding.imageSrc && /^(?:https?:\/\/|\/(?!\/))/i.test(finding.imageSrc) && (
                            <img src={finding.imageSrc} alt="Image flagged in review" loading="lazy"
                              className="h-12 max-w-28 rounded border object-contain" />
                          )}
                          <p className="break-all text-xs text-slate-600">{finding.imageSrc?.slice(0, 200) || "Image has no source"}</p>
                          <Button type="button" variant="outline" size="sm"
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
                <h4 className="text-xs font-semibold text-amber-800">Spelling and grammar suggestions</h4>
                <ul className="space-y-2">
                  {copySuggestions.map((finding, index) => (
                    <li className="space-y-1 rounded-md border border-amber-200 bg-white p-2" key={index}>
                      <blockquote className="break-words font-medium">“{finding.quote}”</blockquote>
                      <p>{finding.issue}</p>
                      <p className="break-words text-slate-700">Suggested wording <q>{finding.correction}</q></p>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {option.findings.length === 0 && copySuggestions.length === 0 && (
              <p className="text-slate-600">{complete ? "No blocking issues or copy suggestions." : "HTML checks passed for this option."}</p>
            )}
          </section>
        );
      })}
    </section>
  );
}
