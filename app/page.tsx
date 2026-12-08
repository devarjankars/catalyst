"use client"

export const dynamic = 'force-dynamic'

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowUpRight,
  Mail,
  RectangleHorizontal,
  BarChart2,
  FileText,
  Settings2,
} from "lucide-react"
import { BrandSelectionModal, type Brand } from "@/components/brand-selection-modal"

export default function LandingPage() {
  const router = useRouter()
  const [brandModalOpen, setBrandModalOpen] = useState(false)

  const tools = [
    {
      label: "Emailer",
      icon: Mail,
      // Emailer triggers brand selection; other tools navigate directly
      onClick: () => setBrandModalOpen(true),
    },
    {
      label: "Banner",
      icon: RectangleHorizontal,
      onClick: () => router.push("/banners"),
    },
    {
      label: "Infographic",
      icon: BarChart2,
      onClick: () => router.push("/infographics"),
    },
    {
      label: "Brochure",
      icon: FileText,
      onClick: () => router.push("/brochures"),
    },
    {
      label: "Custom",
      icon: Settings2,
      onClick: () => router.push("/custom"),
    },
  ]

  function handleBrandSelect(brand: Brand) {
    setBrandModalOpen(false)
    // Pass the selected brand as a query param into the dashboard/emailer flow
    router.push(`/dashboard?brand=${brand}`)
  }

  return (
    <>
      <section aria-labelledby="workspace-tools" className="min-h-full bg-slate-50 px-5 py-10 sm:px-8 sm:py-14">
        <div className="mx-auto max-w-5xl">
          <h1 id="workspace-tools" className="mb-5 text-2xl font-semibold tracking-tight text-slate-950">Tools</h1>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tools.map(({ label, icon: Icon, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                aria-haspopup={label === "Emailer" ? "dialog" : undefined}
                className="group flex min-h-20 items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-blue-200 hover:bg-blue-50/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 motion-reduce:transition-none"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-blue-100 group-hover:text-blue-700">
                  <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-sm font-semibold text-slate-900">{label}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-700" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Brand selection modal — shown when the user clicks "Emailer" */}
      <BrandSelectionModal
        open={brandModalOpen}
        onOpenChange={setBrandModalOpen}
        onSelect={handleBrandSelect}
      />
    </>
  )
}
