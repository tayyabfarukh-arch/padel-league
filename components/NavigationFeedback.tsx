"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import styles from "./NavigationFeedback.module.css";

export function NavigationFeedback() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setPending(false);
    let timeout: number | undefined;
    function reset() {
      window.clearTimeout(timeout);
      setPending(false);
    }
    function start(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      window.clearTimeout(timeout);
      setPending(true);
      // Recover from cancelled navigation, including an interrupted download.
      timeout = window.setTimeout(reset, 15000);
    }
    document.addEventListener("click", start, true);
    window.addEventListener("pageshow", reset);
    window.addEventListener("popstate", reset);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener("click", start, true);
      window.removeEventListener("pageshow", reset);
      window.removeEventListener("popstate", reset);
    };
  }, [path, query]);

  // One continuous indicator from link activation through the streamed loading state.
  return <div className={styles.layer} data-pending={pending} role="status" aria-live="polite">
    <div className={styles.badge}>
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 32 32">
        <circle cx="16" cy="16" r="14" fill="#ccff38"/>
        <path d="M5.1 7.2C14 11 14 21 5.1 24.8M26.9 7.2C18 11 18 21 26.9 24.8" fill="none" stroke="#162009" strokeWidth="2"/>
      </svg>
      <span>Loading…</span>
    </div>
  </div>;
}
