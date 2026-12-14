"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLoggedInUserStore } from "@/store/logged-in-user";
import { FileText, LogOut, Home, Loader2, ChevronDown, ArrowUpRight, Sparkles, PanelsTopLeft, RectangleHorizontal } from "lucide-react";
import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BrandSelectionModal, BRANDS, type Brand } from "./brand-selection-modal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import logo from "../public/Cipher_logo.png";

const menus = [
  { name: "Home", href: "/", icon: Home },
];

const cipherAiLinks = [
  { name: "Cipher AI", icon: Sparkles, href: "http://cipherstoryboard.medtrixtest.com/" },
  { name: "Cipher Storyboard", icon: PanelsTopLeft, href: "http://cipherchatai.medtrixtest.com/login" },
  { name: "Cipher Banner", icon: RectangleHorizontal, href: "https://animatedbannertool.netlify.app/#/" },
];

export default function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { logoutUser, userEmail } = useLoggedInUserStore();
  const [isConnectingToMRL, setIsConnectingToMRL] = useState(false);
  const [mlrDialogOpen, setMlrDialogOpen] = useState(false);
  const [mlrDialogStep, setMlrDialogStep] = useState<'idle' | 'connecting' | 'redirecting' | 'success' | 'error'>('idle');
  const [mlrDialogMessage, setMlrDialogMessage] = useState('Preparing the MLR connection...');
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const searchParams = useSearchParams();
  const rawBrand = searchParams.get("brand") ?? "";
  const currentBrand = (BRANDS.some((b) => b.id === rawBrand) ? rawBrand : "orserdu") as Brand;

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/dashboard") return pathname === "/dashboard" || pathname === "/dashboard/";
    if (href === "/dashboard/templates") return pathname === "/dashboard/templates" || pathname.startsWith("/dashboard/templates");
    return pathname.startsWith(href);
  };

  const isDashboardActive = pathname.includes("/dashboard");
  const initials = userEmail ? userEmail[0].toUpperCase() : "U";

  async function handleMLRConnect() {
    const email = 'kumar@medtrixhealthcare.com';
    const mlrUrl = encodeURI(`http://tuned.mlrcatalyst.com/MLRCatalyst/VerifyOTP?emailAddress=${email}`);
  

    setMlrDialogOpen(true);
    setMlrDialogStep('connecting');
    setMlrDialogMessage('Preparing the MLR connection...');
    setIsConnectingToMRL(true);

    try {
      const response = await fetch('http://34.55.227.107:8000/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ email }),
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(response.statusText || 'Failed to connect to MLR');
      }

      setMlrDialogStep('redirecting');
      setMlrDialogMessage('Opening the MLR portal in a new tab...');
     const anchor = document.createElement('a');
    anchor.href = mlrUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

      setMlrDialogStep('success');
      setMlrDialogMessage('The MLR page is opening. You can close this dialog once the new tab appears.');
    } catch (error) {
      console.error('Error during MLR connection:', error);
     
      setMlrDialogStep('error');
      setMlrDialogMessage('The connection could not be completed. Please try again.');
    } finally {
      setIsConnectingToMRL(false);
    }
  }

  function handleLogout() {
    logoutUser();
    router.replace("/login");
  }

  function handleBrandSelect(brand: Brand) {
    setBrandModalOpen(false);
    router.push(`/dashboard?brand=${brand}`);
  }

  function handleEmailBuilderClick() {
    setBrandModalOpen(true);
  }

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-[#121822] shadow-sm">
      <div className="flex h-16 items-center justify-between px-6">
        <div className="flex items-center gap-4">
          <img src={logo.src} alt="Cipher Logo" className="h-8" />
        </div>

        <nav className="flex items-center gap-2">
          {menus.map(({ name, href, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
                  active ? "bg-[#BC2030] text-white" : "text-white hover:bg-red-400"
                }`}
              >
                <Icon className="h-4 w-4" />
                {name}
              </Link>
            );
          })}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="group inline-flex items-center gap-2 rounded-lg border border-transparent px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 data-[state=open]:border-white/15 data-[state=open]:bg-white/10"
              >
                <Sparkles className="h-4 w-4 text-rose-300" aria-hidden="true" />
                Cipher AI
                <ChevronDown className="h-3.5 w-3.5 text-slate-300 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              sideOffset={10}
              collisionPadding={12}
              className="w-64 max-w-[calc(100vw-24px)] rounded-xl border border-slate-700 bg-[#18212e] p-1.5 text-slate-100 shadow-xl"
            >
              {cipherAiLinks.map(({ name, href, icon: Icon }) => (
                <DropdownMenuItem
                  key={href}
                  asChild
                  className="group flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium text-slate-100 data-[highlighted]:bg-slate-700 data-[highlighted]:text-white"
                >
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/10 bg-white/5 text-rose-300" aria-hidden="true">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">{name}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 group-data-[highlighted]:text-slate-100" aria-hidden="true" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            type="button"
            onClick={handleEmailBuilderClick}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
              isDashboardActive ? "bg-[#BC2030] text-white" : "text-white hover:bg-red-400"
            }`}
          >
            <FileText className="h-4 w-4" />
            Cipher Email
          </button>

          <button
            type="button"
            onClick={handleMLRConnect}
            disabled={isConnectingToMRL}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
              isConnectingToMRL ? 'bg-gray-200 text-white cursor-not-allowed' : 'text-white hover:bg-red-400'
            }`}
          >
            <FileText className="h-4 w-4" />
            Cipher Review(MLR)
            {isConnectingToMRL && <Loader2 className="h-4 w-4 animate-spin" />}
          </button>
        </nav>

        <div className="flex items-center gap-3">
         
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FFE7E7] text-[#BC2030] font-semibold">
            {initials}
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </div>
    </header>

      <Dialog open={mlrDialogOpen} onOpenChange={(open) => {
        if (!isConnectingToMRL) {
          setMlrDialogOpen(open);
        }
      }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Connecting to MLR</DialogTitle>
            <DialogDescription>{mlrDialogMessage}</DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-3 rounded-lg border bg-slate-50 p-4">
            {(mlrDialogStep === 'connecting' || mlrDialogStep === 'redirecting') && (
              <Loader2 className="mt-0.5 h-5 w-5 animate-spin text-blue-600" />
            )}
            <div className="text-sm text-slate-700">
              {mlrDialogStep === 'connecting' && 'Preparing the MLR connection request...'}
              {mlrDialogStep === 'redirecting' && 'Opening the MLR portal in a new tab...'}
              {mlrDialogStep === 'success' && 'The MLR page is opening. You can close this dialog once the new tab appears.'}
              {mlrDialogStep === 'error' && 'The connection could not be completed. Please try again.'}
            </div>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setMlrDialogOpen(false)}
              className="inline-flex items-center rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
              disabled={mlrDialogStep === 'connecting' || mlrDialogStep === 'redirecting'}
            >
              Close
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BrandSelectionModal
        open={brandModalOpen}
        onOpenChange={setBrandModalOpen}
        onSelect={handleBrandSelect}
        currentBrand={currentBrand}
      />
    </>
  );
}
