"use client"

import type React from "react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ClipboardCheck, Download, Upload } from "lucide-react"
import { exportToZip, prepareOptionHtml } from "@/lib/export-utils"
import type { EmailComponent } from "@/types/email-builder"
import { useEmailBuilderStore } from "@/store/email-builder-store"

import { EmailReviewPanel } from "@/components/email-review-panel"
import { reviewEmailHtml } from "@/lib/email-review"

interface ExportPanelProps {
  components: EmailComponent[]
  canvasRef: React.RefObject<HTMLDivElement>
  sourceHtmlByOption?: Partial<Record<1 | 2 | 3, string>>
}

export function ExportPanel({ components, canvasRef, sourceHtmlByOption }: ExportPanelProps) {
  const [isExporting, setIsExporting] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [review, setReview] = useState<React.ComponentProps<typeof EmailReviewPanel>["options"] | null>(null)
  const [selectedOptions, setSelectedOptions] = useState<Record<1 | 2 | 3, boolean>>({ 1: true, 2: true, 3: true })
  const {
    currentTemplate,
    preheaderText,
    optionMode,
    optionSubMode,           // ← pull this from store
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

  const handleReview = () => {
    setReview(optionsToExport.map(option => ({
      name: option.name === "index" ? "Email" : option.name.replace("Option", "Option "),
      ...reviewEmailHtml(prepareOptionHtml(option.sourceHtml, option.components, preheaderText)),
    })))
  }

  const handleExport = async () => {
    if (!canvasRef.current) return

    setIsExporting(true)
    try {
      if (optionsToExport.length === 0) return

      await exportToZip(
        optionsToExport,
        currentTemplate?.name,
        preheaderText,
        isMultiMode && optionSubMode === "completely-different",
      )
      setIsOpen(false)
      setReview(null)
    } catch (error) {
      console.error("Export failed:", error)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={open => { setIsOpen(open); if (!open) setReview(null) }}>
      <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 px-2.5 text-xs"
        aria-haspopup="dialog" disabled={!optionsToExport.length || isExporting}
        onClick={() => { handleReview(); setIsOpen(true) }}>
        <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Review email
      </Button>
      <DialogTrigger asChild>
        <Button className="flex items-center gap-2">
          <Upload className="w-4 h-4" />
          Export
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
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
                    onCheckedChange={(checked) => {
                      setReview(null)
                      setSelectedOptions(prev => ({ ...prev, [option]: checked === true }))
                    }}
                  />
                  Export Option {option}
                </label>
              ))}
            </div>
          )}

          <Button type="button" variant="outline" onClick={handleReview} disabled={!optionsToExport.length || isExporting} className="w-full gap-2">
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            Review email
          </Button>
          {review && <EmailReviewPanel key={JSON.stringify(review)} options={review} />}

          <Button
            onClick={handleExport}
            disabled={
              isExporting ||
              ((optionMode === "two" || optionMode === "three") && !Object.values(selectedOptions).some(Boolean)) ||
              (components.length === 0 && option2Components.length === 0 && option3Components.length === 0)
            }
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