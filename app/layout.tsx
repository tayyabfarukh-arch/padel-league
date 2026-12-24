import type { Metadata } from "next";
import Link from "next/link";
import { Award, CircleUserRound, ShieldCheck } from "lucide-react";
import { FriendCircleSelector } from "@/components/FriendCircleSelector";
import { NavigationLink } from "@/components/NavigationLink";
import { PpcBrand } from "@/components/PpcBrand";
import type { NavigationIconName } from "@/components/NavigationLink";
import { getSelectedFriendCircle } from "@/lib/friend-circle-server";
import { NightMode } from "@/components/NightMode";
import "./globals.css";
import "./night.css";

export const metadata: Metadata = {
  title: {
    default: "Pakistan Padel Community",
    template: "%s | PPC"
  },
  description: "Pakistan Padel Community tournaments, rankings, matches and player profiles"
};

const nav: Array<[string, string, NavigationIconName]> = [
  ["Upcoming", "/upcoming", "upcoming"],
  ["Active", "/current", "calendar"],
  ["History", "/tournaments", "history"],
  ["Predict", "/predictions", "vote"],
  ["Teams", "/teams", "shield"],
  ["Players", "/players", "users"],
  ["Records", "/records", "chart"]
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const selectedCircle = getSelectedFriendCircle();

  return (
    <html lang="en">
      <body>
        <header className="app-header sticky top-0 z-30 border-b border-white/10 bg-ink/95 text-white shadow-lg shadow-slate-950/10 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <Link href="/" className="shrink-0 text-white" aria-label="Pakistan Padel Community home">
              <PpcBrand />
            </Link>
            <div className="ml-auto md:ml-2">
              <FriendCircleSelector selected={selectedCircle} />
            </div>
            <NightMode />
            <nav className="ml-auto hidden gap-1 overflow-x-auto text-sm md:flex">
              {nav.map(([label, href, icon]) => (
                <NavigationLink key={href} label={label} href={href} icon={icon} />
              ))}
            </nav>
            <Link
              href="/awards"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-white/15 bg-white/10 text-slate-200 transition hover:bg-limeball hover:text-ink"
              title="Player awards"
              aria-label="Player awards"
            >
              <Award className="h-5 w-5" />
            </Link>
            <Link
              href="/account"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-white/15 bg-white/10 text-slate-200 transition hover:bg-limeball hover:text-ink"
              title="Player account"
              aria-label="Player account"
            >
              <CircleUserRound className="h-5 w-5" />
            </Link>
            <Link
              href="/admin"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-white/15 bg-white/10 text-slate-200 transition hover:bg-limeball hover:text-ink"
              title="Admin panel"
              aria-label="Admin panel"
            >
              <ShieldCheck className="h-5 w-5" />
            </Link>
          </div>
        </header>
        <main className="page-shell mx-auto max-w-6xl px-4 pb-24 pt-5 md:py-8">{children}</main>
        <footer className="mx-auto hidden max-w-6xl items-center justify-between px-4 pb-8 text-xs font-bold text-slate-500 md:flex">
          <span>Pakistan Padel Community</span>
          <Link href="/partnerships">Partnerships ↗</Link>
        </footer>
        <nav className="mobile-dock fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-ink/95 px-2 py-2 shadow-[0_-8px_24px_rgba(15,23,42,0.2)] backdrop-blur md:hidden">
          <div className="mx-auto grid max-w-lg grid-cols-7 gap-1">
            {nav.map(([label, href, icon]) => (
              <NavigationLink key={href} label={label} href={href} icon={icon} mobile />
            ))}
          </div>
        </nav>
      </body>
    </html>
  );
}
