"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { renderResults } from "@/lib/elzonris-results";
import type { EmailComponent } from "@/types/email-builder";

export function ResultsCanvas({ component, nested }: { component: EmailComponent; nested: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(false);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setMobile(entry.contentRect.width <= 480));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  return <div className="select-text" data-results-id={component.id} ref={host} dangerouslySetInnerHTML={{ __html: renderResults({ ...component, displayType: "all" }, mobile ? "mobile" : "desktop", nested, true) }} />;
}
