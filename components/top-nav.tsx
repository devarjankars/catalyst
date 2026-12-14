"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLoggedInUserStore } from "@/store/logged-in-user";
import { FileText, LogOut, Home, Loader2, ArrowUpRight, MessageSquare, PanelsTopLeft, RectangleHorizontal } from "lucide-react";
import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BrandSelectionModal, BRANDS, type Brand } from "./brand-selection-modal";
import logo from "../public/Cipher_logo.png";

const menus = [
  { name: "Home", href: "/", icon: Home },
];

const cipherToolLinks = [
  { name: "Cipher Chat", icon: MessageSquare, href: "http://cipherchatai.medtrixtest.com/login" },
  { name: "Cipher Storyboard", icon: PanelsTopLeft, href: "http://cipherstoryboard.medtrixtest.com/" },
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
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 lg:flex-nowrap">
        <div className="flex items-center gap-4">
          <img src={logo.src} alt="Cipher Logo" className="h-8" />
        </div>

        <nav className="order-last flex w-full flex-wrap items-center gap-1 lg:order-none lg:w-auto">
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

          {cipherToolLinks.map(({ name, href, icon: Icon }) => (
            <a key={href} href={href} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
              <Icon className="h-4 w-4 text-rose-300" aria-hidden="true" />
              {name}
              <ArrowUpRight className="h-3 w-3 text-slate-300" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ))}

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
