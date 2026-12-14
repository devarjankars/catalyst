"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLoggedInUserStore } from "@/store/logged-in-user";
import { FileText, LogOut, Home, Loader2, ArrowUpRight, MessageSquare, PanelsTopLeft, RectangleHorizontal } from "lucide-react";
import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BrandSelectionModal, BRANDS, type Brand } from "./brand-selection-modal";
import logo from "../public/Cipher_logo.png";

const mlrDashboardUrl = "http://mx2.us/test/MLR_Catalyst/dashboard.html";

const menus = [
  { name: "Home", href: "/", icon: Home },
];

const cipherToolLinks = [
  { name: "Cipher Storyboard", icon: PanelsTopLeft, href: "http://cipherstoryboard.medtrixtest.com/" },
  { name: "Cipher Chat", icon: MessageSquare, href: "http://cipherchatai.medtrixtest.com/login" },
  { name: "Cipher Banner", icon: RectangleHorizontal, href: "https://animatedbannertool.netlify.app/#/" },
];

export default function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { logoutUser, userEmail } = useLoggedInUserStore();
  const [mlrDialogOpen, setMlrDialogOpen] = useState(false);
  const [mlrCountdown, setMlrCountdown] = useState(3);
  const mlrTabRef = useRef<Window | null>(null);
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

  function handleMLROpen() {
    // Reserve the tab during the click so the delayed navigation can use it.
    const tab = window.open("about:blank", "_blank");
    if (tab) {
      tab.opener = null;
      tab.document.title = "Connecting to MLR";
      tab.document.body.style.cssText = "display:grid;place-items:center;min-height:100vh;margin:0;font:16px system-ui";
      tab.document.body.textContent = "Opening the MLR dashboard in 3…";
    }
    mlrTabRef.current = tab;
    setMlrCountdown(3);
    setMlrDialogOpen(true);
  }

  useEffect(() => {
    if (!mlrDialogOpen) return;
    const tab = mlrTabRef.current;
    const waitingPage = tab?.document;
    const isWaiting = () => tab && !tab.closed && waitingPage?.defaultView === tab;
    const countdownTimers = [2, 1].map(seconds => window.setTimeout(() => {
      setMlrCountdown(seconds);
      if (isWaiting() && tab) {
        if (waitingPage) waitingPage.body.textContent = `Opening the MLR dashboard in ${seconds}…`;
      }
    }, (3 - seconds) * 1000));
    const redirect = window.setTimeout(() => {
      setMlrCountdown(0);
      if (isWaiting() && tab) {
        tab.location.replace(mlrDashboardUrl);
        mlrTabRef.current = null;
        setMlrDialogOpen(false);
      }
    }, 3000);
    return () => {
      countdownTimers.forEach(timer => window.clearTimeout(timer));
      window.clearTimeout(redirect);
      if (mlrTabRef.current === tab) {
        mlrTabRef.current = null;
        if (isWaiting()) tab?.close();
      }
    };
  }, [mlrDialogOpen]);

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
               <FileText className="h-4 w-4" />
              {name}
              {/* <ArrowUpRight className="h-3 w-3 text-slate-300" aria-hidden="true" /> */}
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
            onClick={handleMLROpen}
            disabled={mlrDialogOpen}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
              mlrDialogOpen ? 'bg-gray-200 text-white cursor-not-allowed' : 'text-white hover:bg-red-400'
            }`}
          >
            <FileText className="h-4 w-4" />
            Cipher Review(MLR)
            {mlrDialogOpen && <Loader2 className="h-4 w-4 animate-spin" />}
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

      <Dialog open={mlrDialogOpen} onOpenChange={setMlrDialogOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
              Connecting to MLR
            </DialogTitle>
            <DialogDescription>
              {mlrCountdown > 0 ? <>Opening the MLR dashboard in <strong className="tabular-nums">{mlrCountdown}</strong>…</> : "Open the dashboard in a new tab."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            {mlrCountdown === 0 && (
              <a href={mlrDashboardUrl} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white"
                onClick={() => setMlrDialogOpen(false)}>
                Open dashboard
              </a>
            )}
            <button
              type="button"
              onClick={() => setMlrDialogOpen(false)}
              className="inline-flex items-center rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
            >
              Cancel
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
