"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COPY_REVIEW_LIMIT, DEFAULT_REVIEW_MODEL } from "@/lib/email-review";

interface ReviewOption {
  name: string;
  copy: string;
  findings: string[];
}

export function EmailReviewPanel({ options }: { options: ReviewOption[] }) {
  const [busy, setBusy] = useState(false);
  const [findings, setFindings] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const totalLength = options.reduce((length, option) => length + option.copy.length, 0);

  async function reviewCopy() {
    setBusy(true);
    setFindings(null);
    setError("");
    try {
      const response = await fetch("/api/review-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ options: options.map(({ name, copy }) => ({ name, text: copy })) }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "AI copy review couldn’t finish.");
        return;
      }
      setFindings(result.findings);
    } catch {
      setError("AI copy review couldn’t finish. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Email review results" className="max-h-64 space-y-3 overflow-y-auto rounded-lg border bg-slate-50 p-3 text-sm">
      {options.map(option => (
        <div key={option.name}>
          <h3 className="font-semibold text-slate-900">{option.name}</h3>
          {option.findings.length ? (
            <ul className="ml-4 list-disc space-y-1 text-slate-700">
              {option.findings.map(finding => <li key={finding}>{finding}</li>)}
            </ul>
          ) : <p className="text-slate-600">No issues found by the built-in checks.</p>}
        </div>
      ))}
      {process.env.NODE_ENV === "development" ? (
        <div className="space-y-2 border-t pt-2">
          <p className="text-xs text-slate-600">Local AI model defaults to <code>{DEFAULT_REVIEW_MODEL}</code> in Ollama. It checks spelling, grammar, and placeholders.</p>
          {totalLength > COPY_REVIEW_LIMIT && <p className="text-xs text-slate-600">Select fewer options to stay within the 12,000-character limit.</p>}
          <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => void reviewCopy()}
            disabled={busy || !totalLength || totalLength > COPY_REVIEW_LIMIT}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {busy ? "Reviewing copy…" : "Run AI copy review"}
          </Button>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          {findings && (
            <div role="status">
              {findings.length
                ? <ul className="ml-4 list-disc space-y-1">{findings.map((finding, index) => <li key={index}>{finding}</li>)}</ul>
                : <p>No additional copy issues found.</p>}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-1 border-t pt-2">
          <h3 className="font-semibold text-slate-900">AI copy review</h3>
          <p className="text-xs text-slate-600">
            Run this branch locally with Ollama and <code>{DEFAULT_REVIEW_MODEL}</code> to use AI copy review.
            This hosted build offers the built-in checks above.
          </p>
        </div>
      )}
    </section>
  );
}
