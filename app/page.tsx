"use client"

export const dynamic = 'force-dynamic'

import { useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { useRouter } from "next/navigation"
import {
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
      onClick: () => setBrandModalOpen(true),
    },
    {
      label: "Banner",
      icon: RectangleHorizontal,
      href: "https://animatedbannertool.netlify.app/#/",
    },
    {
      label: "Infographic",
      icon: BarChart2,
      disabled: true,
    },
    {
      label: "Brochure",
      icon: FileText,
      disabled: true,
    },
    {
      label: "Custom",
      icon: Settings2,
      disabled: true,
    },
  ]

  function handleBrandSelect(brand: Brand) {
    setBrandModalOpen(false)
    // Pass the selected brand as a query param into the dashboard/emailer flow
    router.push(`/dashboard?brand=${brand}`)
  }

  return (
    <>
      <div className="w-full min-h-screen flex items-start justify-center bg-neutral-100 pt-10">
        <div className="w-[80%] max-w-4xl grid grid-cols-3 gap-5 p-4">
          {tools.map(({ label, icon: Icon, onClick, href, disabled }) => {
            const placement = "[&:nth-child(4)]:col-start-1 [&:nth-child(5)]:col-start-2"
            const card = (
              <Card
                className="group relative overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#111111] transition-all duration-300 hover:-translate-y-1 hover:border-[#E12A29] hover:shadow-[0_12px_32px_rgba(225,42,41,0.18)]"
              >
                <div className="absolute top-0 left-0 right-0 h-[3px] bg-[#E12A29] opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                <CardContent className="flex items-center gap-4 p-7">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E12A29]/25 bg-[#E12A29]/10 transition-colors duration-300 group-hover:bg-[#E12A29]/20">
                    <Icon className="h-6 w-6 text-[#E12A29]" strokeWidth={1.8} />
                  </div>
                  <span className="text-[20px] tracking-widest uppercase text-white transition-colors duration-300 group-hover:text-[#E12A29]">
                    {label}
                  </span>
                </CardContent>
              </Card>
            )

            if (disabled) {
              return (
                <div key={label} aria-disabled="true" className={`rounded-2xl ${placement}`}>
                  {card}
                </div>
              )
            }

            if (href) {
              return (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${label} (opens in a new tab)`}
                  className={`block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12A29] ${placement}`}
                >
                  {card}
                </a>
              )
            }

            if (onClick) {
              return (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  className={`block w-full rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12A29] ${placement}`}
                >
                  {card}
                </button>
              )
            }

            return null
          })}
        </div>
      </div>

      {/* Brand selection modal — shown when the user clicks "Emailer" */}
      <BrandSelectionModal
        open={brandModalOpen}
        onOpenChange={setBrandModalOpen}
        onSelect={handleBrandSelect}
      />
    </>
  )
}
