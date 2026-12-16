"use client"

import type React from "react"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ClipboardCheck, Download, Upload } from "lucide-react"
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
  const [acknowledged, setAcknowledged] = useState(false)
  const [error, setError] = useState("")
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
    setReview(null)
    setAcknowledged(false)
    setError("")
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
      if (options.some(option => option.findings.length)) return

      const suggestions: GrammarFinding[] = []
      const batches = batchCopyReview(inspected.map(({ name, copy }) => ({ name, text: copy })))
      for (const batch of batches) {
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
  const mayExport = snapshotMatches && review.complete && (!review.suggestions.length || acknowledged)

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
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Export Email</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {(optionMode === "two" || optionMode === "three") && (
            <div className="rounded-md border p-3 space-y-3">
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

          <Button type="button" variant="outline" onClick={() => void handleReview()} disabled={!optionsToExport.length || reviewing || isExporting} className="w-full gap-2">
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            {reviewing ? "Reviewing email…" : "Review before export"}
          </Button>
          {review && snapshotMatches && (
            <EmailReviewPanel options={review.options} suggestions={review.suggestions}
              onDecorative={confirmDecorative} onEdit={name => {
                const option = Number(name.replace("Option", ""))
                if (option === 1 || option === 2 || option === 3) setActiveOption(option)
                setIsOpen(false)
                resetReview()
              }} />
          )}
          {review && !snapshotMatches && <p role="status" className="text-sm">The email changed. Run the review again.</p>}
          {error && <p role="alert" className="break-words text-sm text-red-700">{error}</p>}
          {snapshotMatches && review.complete && review.suggestions.length > 0 && (
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={acknowledged} onCheckedChange={value => setAcknowledged(value === true)} />
              I reviewed the spelling and grammar suggestions and accept the remaining findings.
            </label>
          )}

          <Button
            onClick={handleExport}
            disabled={isExporting || reviewing || !mayExport}
            className="w-full flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            {isExporting ? "Exporting..." : "Download ZIP (HTML + Images)"}
          </Button>

          <p className="text-sm text-gray-600">
            {(optionMode === "two" || optionMode === "three") && optionSubMode === "completely-different"
              ? "The ZIP will contain a separate folder per option, each with its own HTML file and images folder."
              : "The ZIP file will contain separate HTML files for each selected email option and a shared images folder."}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}