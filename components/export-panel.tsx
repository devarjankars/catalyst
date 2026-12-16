"use client"

import type React from "react"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Check, ClipboardCheck, Code2, Download, Loader2, PackageCheck, Sparkles, Upload } from "lucide-react"
import { exportToZip, prepareOptionHtml, type PreparedEmailOption } from "@/lib/export-utils"
import type { EmailComponent } from "@/types/email-builder"
import { useEmailBuilderStore } from "@/store/email-builder-store"

import { EmailReviewPanel, type OptionReview } from "@/components/email-review-panel"
import { batchCopyReview, inspectEmailHtml, markDecorativeImage, type GrammarFinding } from "@/lib/email-review"

interface ReviewResult {
  snapshot: PreparedEmailOption[]
  options: OptionReview[]
  suggestions: GrammarFinding[]
  complete: boolean
}

type Decorations = Record<string, { baseHtml: string; html: string }>

interface ExportPanelProps {
  components: EmailComponent[]
  canvasRef: React.RefObject<HTMLDivElement>
  sourceHtmlByOption?: Partial<Record<1 | 2 | 3, string>>
}

export function ExportPanel({ components, canvasRef, sourceHtmlByOption }: ExportPanelProps) {
  const [isExporting, setIsExporting] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [review, setReview] = useState<ReviewResult | null>(null)
  const [decorations, setDecorations] = useState<Decorations>({})
  const [reviewing, setReviewing] = useState(false)
  const [proofreading, setProofreading] = useState<{ completed: number; total: number } | null>(null)
  const [acknowledged, setAcknowledged] = useState(false)
  const [error, setError] = useState("")
  const [reviewCancelled, setReviewCancelled] = useState(false)
  const reviewRequest = useRef<AbortController | null>(null)
  useEffect(() => () => reviewRequest.current?.abort(), [])
  const [selectedOptions, setSelectedOptions] = useState<Record<1 | 2 | 3, boolean>>({ 1: true, 2: true, 3: true })
  const {
    currentTemplate,
    preheaderText,
    optionMode,
    optionSubMode,
    setActiveOption,
    option2Components,
    option3Components,
  } = useEmailBuilderStore()

  const isMultiMode = optionMode === "two" || optionMode === "three"
  const allOptions = [
    { id: 1 as const, name: "Option1", components, sourceHtml: sourceHtmlByOption?.[1] },
    { id: 2 as const, name: "Option2", components: option2Components, sourceHtml: sourceHtmlByOption?.[2] },
    { id: 3 as const, name: "Option3", components: option3Components, sourceHtml: sourceHtmlByOption?.[3] },
  ]
  const optionsToExport = isMultiMode
    ? allOptions
        .slice(0, optionMode === "two" ? 2 : 3)
        .filter((option) => selectedOptions[option.id])
        .map(({ name, components, sourceHtml }) => ({ name, components, sourceHtml }))
    : [{ name: "index", components, sourceHtml: sourceHtmlByOption?.[1] }]

  const prepare = (confirmations: Decorations) => optionsToExport.map(option => {
    const baseHtml = prepareOptionHtml(option.sourceHtml, option.components, preheaderText)
    const entry = confirmations[option.name]
    const html = entry?.baseHtml === baseHtml ? entry.html : baseHtml
    return { name: option.name, html }
  })

  function resetReview() {
    reviewRequest.current?.abort()
    setReviewing(false)
    setProofreading(null)
    setReview(null)
    setAcknowledged(false)
    setError("")
    setReviewCancelled(false)
  }

  function cancelReview() {
    reviewRequest.current?.abort()
    setReviewing(false)
    setProofreading(null)
    setReviewCancelled(true)
  }

  async function handleReview(confirmations = decorations) {
    resetReview()
    if (!optionsToExport.length) return
    const request = new AbortController()
    reviewRequest.current = request
    setReviewing(true)
    try {
      const snapshot = prepare(confirmations)
      const inspected = snapshot.map(option => ({ name: option.name, ...inspectEmailHtml(option.html) }))
      const options = inspected.map(({ name, findings }) => ({ name, findings }))
      setReview({ snapshot, options, suggestions: [], complete: false })

      const suggestions: GrammarFinding[] = []
      const batches = batchCopyReview(inspected.map(({ name, copy }) => ({ name, text: copy })))
      setProofreading({ completed: 0, total: batches.length })
      for (const [index, batch] of batches.entries()) {
        const response = await fetch("/api/review-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ options: batch }),
          signal: request.signal,
        })
        const result = await response.json()
        if (request.signal.aborted) return
        if (!response.ok) throw new Error(result.error || "Ollama review could not complete.")
        if (!Array.isArray(result.findings)) throw new Error("The proofreading response was incomplete.")
        suggestions.push(...result.findings)
        setProofreading({ completed: index + 1, total: batches.length })
      }
      setReview({ snapshot, options, suggestions, complete: true })
    } catch (error) {
      if (!request.signal.aborted) setError(error instanceof Error ? error.message : "Could not review the email.")
    } finally {
      if (!request.signal.aborted) setReviewing(false)
    }
  }

  function confirmDecorative(name: string, offset: number) {
    const base = prepare({}).find(option => option.name === name)
    const reviewed = review?.snapshot.find(option => option.name === name)
    if (!base || !reviewed || !snapshotMatches) return
    const next = { ...decorations, [name]: { baseHtml: base.html, html: markDecorativeImage(reviewed.html, offset) } }
    setDecorations(next)
    void handleReview(next)
  }

  const snapshotMatches = !!review && JSON.stringify(review.snapshot) === JSON.stringify(prepare(decorations))

  const currentReview = snapshotMatches ? review : null
  const blockingCount = currentReview?.options.reduce((count, option) => count + option.findings.length, 0) ?? 0
  const mayExport = !!currentReview?.complete && blockingCount === 0 && (!currentReview.suggestions.length || acknowledged)
  const suggestionCount = currentReview?.suggestions.length ?? 0
  const readingCopy = reviewing && !!proofreading
  const reviewStatus = isExporting ? "Packaging the reviewed HTML and images"
    : readingCopy ? "Ollama is proofreading the email copy"
    : reviewing ? "Checking the selected HTML"
    : reviewCancelled ? "Review canceled"
    : blockingCount ? "Fix the HTML findings to continue"
    : currentReview?.complete ? (mayExport ? "Ready to download" : "Review the copy suggestions")
    : error ? "Review needs attention"
    : "Ready to run the review"

  const reviewSteps = [
    { label: "HTML checks", icon: Code2, done: !!currentReview && !blockingCount, active: reviewing && !proofreading },
    { label: "AI proofreading", icon: Sparkles, done: !!currentReview?.complete, active: readingCopy },
    { label: "ZIP export", icon: PackageCheck, done: false, active: isExporting || mayExport },
  ]

  const handleExport = async () => {
    if (!canvasRef.current || isExporting || !mayExport || !review) return
    if (JSON.stringify(review.snapshot) !== JSON.stringify(prepare(decorations))) {
      resetReview()
      setError("The email changed. Review the current HTML before exporting.")
      return
    }

    setIsExporting(true)
    setError("")
    try {
      await exportToZip(review.snapshot, currentTemplate?.name, isMultiMode && optionSubMode === "completely-different")
      setIsOpen(false)
      resetReview()
    } catch (error) {
      setError(error instanceof Error ? error.message : "ZIP export failed. Please try again.")
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!isExporting) { setIsOpen(open); if (!open) resetReview() } }}>
      <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 px-2.5 text-xs"
        aria-haspopup="dialog" disabled={!optionsToExport.length || isExporting}
        onClick={() => { setIsOpen(true); void handleReview() }}>
        <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Review email
      </Button>
      <DialogTrigger asChild>
        <Button className="flex items-center gap-2">
          <Upload className="w-4 h-4" />
          Export
        </Button>
      </DialogTrigger>
      <DialogContent className="!inset-0 !flex h-[100dvh] w-full !max-w-none !translate-x-0 !translate-y-0 flex-col !gap-0 overflow-hidden !rounded-none border-0 !bg-[#101018] !p-0 text-slate-100 [color-scheme:dark] [&>button:last-child]:text-slate-300 [&>button:last-child]:!bg-white/10 [&>button:last-child]:ring-violet-400 [&>button:last-child]:ring-offset-[#15151f] data-[state=open]:animate-none data-[state=closed]:animate-none">
        <DialogHeader className="shrink-0 border-b border-white/10 bg-[#15151f] px-5 py-5 pr-12 text-left sm:px-8 sm:pr-14">
          <DialogTitle className="flex items-center gap-3 text-xl font-semibold tracking-tight text-white sm:text-2xl">
            <ClipboardCheck className="h-6 w-6 text-violet-300" aria-hidden="true" />
            Review email
          </DialogTitle>
          <DialogDescription className="text-slate-400">Review every selected option before downloading the HTML and images.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top_left,#24203c_0%,transparent_52%)]">
          <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-6 sm:px-8 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4 lg:sticky lg:top-0">
              {(optionMode === "two" || optionMode === "three") && (
                <div className="space-y-3 rounded-xl border border-white/10 bg-[#191923] p-4">
                  {(optionMode === "two" ? [1, 2] : [1, 2, 3]).map((option) => (
                    <label key={option} className="flex items-center gap-2 text-sm font-medium">
                      <Checkbox
                        checked={selectedOptions[option as 1 | 2 | 3]}
                        disabled={isExporting}
                        onCheckedChange={(checked) => {
                          resetReview()
                          setSelectedOptions(prev => ({ ...prev, [option]: checked === true }))
                        }}
                      />
                      Export Option {option}
                    </label>
                  ))}
                </div>
              )}

              <section aria-label="Review progress" className="relative isolate overflow-hidden rounded-2xl border border-violet-400/25 bg-gradient-to-br from-[#26213d] to-[#191925] p-4 text-white shadow-lg shadow-black/20 sm:p-5">
                {(reviewing || isExporting) && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden motion-reduce:hidden">
                    <div className="email-review-sweep absolute -inset-y-1/2 left-0 w-1/2 bg-gradient-to-r from-transparent via-violet-400/20 to-transparent" />
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-violet-300/30 bg-violet-400/15 text-violet-200">
                    {reviewing || isExporting
                      ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
                      : <Sparkles className="h-5 w-5" aria-hidden="true" />}
                  </div>
                  <div className="min-w-0" role="status" aria-live="polite">
                    <p className="text-sm font-semibold">{reviewStatus}</p>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {readingCopy && proofreading
                        ? `Batch ${Math.min(proofreading.completed + 1, proofreading.total)} of ${proofreading.total} · ${proofreading.completed} completed`
                        : `${optionsToExport.length} selected ${optionsToExport.length === 1 ? "option" : "options"}${currentReview ? ` · ${blockingCount} blocking · ${suggestionCount} suggestions` : ""}`}
                    </p>
                  </div>
                </div>
                <ol className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2">
                  {reviewSteps.map(({ label, icon: Icon, done, active }) => (
                    <li key={label} className={`flex items-center gap-1.5 rounded-md border px-2 py-2 text-[11px] font-medium sm:text-xs ${done
                      ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200"
                      : active ? "border-violet-300/40 bg-violet-400/15 text-violet-100"
                      : "border-white/10 bg-black/20 text-slate-300"}`}>
                      {done ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                      <span>{label}</span><span className="sr-only">{done ? " complete" : active ? " active" : " pending"}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-xs leading-relaxed text-slate-300">
                  {isExporting ? "Downloading images and assembling the ZIP from the reviewed HTML."
                    : readingCopy ? "The local model is checking visible copy for spelling and grammar. Suggestions will appear under the affected option."
                    : reviewing ? "Checking image descriptions, link destinations, and HTML structure."
                    : reviewCancelled ? "Run the review again to finish proofreading and unlock the ZIP."
                    : blockingCount ? "Use the findings to fix image, link, or markup issues in the editor."
                    : currentReview?.complete ? "Review any remaining suggestions before downloading the ZIP."
                    : "The review checks image descriptions, links, and markup before Ollama proofreads the copy."}
                </p>
                {readingCopy && proofreading && (
                  <div className="mt-3">
                    <progress aria-label="AI proofreading batches completed" value={proofreading.completed} max={proofreading.total}
                      className="block h-1.5 w-full accent-violet-400" />
                    <div aria-hidden="true" className="mt-1 h-px bg-gradient-to-r from-transparent via-violet-300 to-transparent motion-safe:animate-pulse" />
                  </div>
                )}
              </section>

              <Button type="button" variant="outline" onClick={() => void handleReview()} disabled={!optionsToExport.length || reviewing || isExporting} className="w-full gap-2 border-white/15 bg-[#232133] text-violet-100 hover:bg-[#302749] hover:text-white">
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                {reviewing ? "Reviewing email…" : "Review before export"}
              </Button>
              {reviewing && (
                <Button type="button" variant="ghost" onClick={cancelReview} className="w-full text-slate-300 hover:bg-white/10 hover:text-white">Cancel review</Button>
              )}
            </div>
            <section aria-labelledby="review-results-title" className="min-w-0 space-y-4">
              <h2 id="review-results-title" className="text-lg font-semibold tracking-tight text-white">Review results</h2>
              {!review && !error && (
                <p className="rounded-xl border border-dashed border-white/15 bg-[#191923] px-5 py-8 text-sm text-slate-300">
                  {reviewing ? "Findings will appear here as the review runs." : "Run the review to see findings for the selected email options."}
                </p>
              )}
              {review && snapshotMatches && (
                <EmailReviewPanel options={review.options} suggestions={review.suggestions} complete={review.complete}
                  onDecorative={confirmDecorative} onEdit={name => {
                    const option = Number(name.replace("Option", ""))
                    if (option === 1 || option === 2 || option === 3) setActiveOption(option)
                    setIsOpen(false)
                    resetReview()
                  }} />
              )}
              {review && !snapshotMatches && <p role="status" className="text-sm">The email changed. Run the review again.</p>}
              {error && <p role="alert" className="break-words rounded-xl border border-rose-400/25 bg-rose-400/10 p-4 text-sm text-rose-200">{error}</p>}
              {snapshotMatches && review.complete && review.suggestions.length > 0 && (
                <label className="flex items-start gap-3 rounded-xl border border-violet-400/25 bg-violet-400/10 p-4 text-sm text-violet-100">
                  <Checkbox checked={acknowledged} onCheckedChange={value => setAcknowledged(value === true)} />
                  I reviewed the spelling and grammar suggestions and accept the remaining findings.
                </label>
              )}

            </section>
          </div>
        </div>
        <footer className="shrink-0 border-t border-white/10 bg-[#15151f] px-4 py-3 sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-400">{mayExport ? "Reviewed HTML and images are ready to package." : "Complete the review to unlock your ZIP."}</p>
            <Button
              onClick={handleExport}
              disabled={isExporting || reviewing || !mayExport}
              className="ml-auto inline-flex items-center gap-2 bg-violet-400 text-slate-950 hover:bg-violet-300 disabled:bg-white/10 disabled:text-slate-300 disabled:opacity-100"
            >
              <Download className="w-4 h-4" />
              {isExporting ? "Exporting..." : "Download ZIP (HTML + Images)"}
            </Button>

          </div>
        </footer>
      </DialogContent>
    </Dialog>
  )
}