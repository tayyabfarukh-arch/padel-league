"use client";

import { NavigationFeedback } from "./NavigationFeedback";
import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, ArrowUpRight, Award, CalendarDays, ChartNoAxesColumn, CircleUserRound, Handshake, History, LayoutGrid, Menu, Radio, Shield, ShieldCheck, Star, Trophy, Users, Vote, X } from "lucide-react";
import { FriendCircleSelector } from "./FriendCircleSelector";
import type { FriendCircle } from "@/lib/friend-circles";


const groups = [
 ["Matchday", [["Overview","/",LayoutGrid],["Live matches","/current",Radio],["Upcoming","/upcoming",CalendarDays],["Results & history","/tournaments",History],["Predictions","/predictions",Vote]]],
 ["Community", [["Players","/players",Users],["Teams","/teams",Shield],["Partnerships","/partnerships",Handshake],["Hall of Fame","/records",Trophy],["Awards","/awards",Award]]],
 ["Analysis", [["Performance","/performance",Activity],["Player ratings","/ratings",Star]]],
 ["Manage", [["My account","/account",CircleUserRound],["Admin","/admin",ShieldCheck]]]
] as const;
const routes = groups.flatMap<(typeof groups)[number][1][number]>(g=>g[1]);
export function ClubShell({circle,children}:{circle:FriendCircle;children:React.ReactNode}){
 const path=usePathname();
 const drawer=useRef<HTMLDialogElement>(null);
 const current=routes.find(([,url])=>path===url||path.startsWith(url+"/"));
 useEffect(()=>{drawer.current?.close()},[path]);
 const brand=<Link href="/" className="pn-logo" aria-label="PPC · Pakistan Padel Community" onClick={()=>drawer.current?.close()}>
   <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true"><path fill="currentColor" d="M2 36 14 4h16C46 4 39 27 24 27h-7l3-8h5c5 0 6-7 2-7h-7l-9 24Z"/><circle cx="24" cy="34" r="4" fill="currentColor"/></svg>
   <span>PPC<small>Pakistan Padel Community</small></span></Link>;
 const menu=<nav aria-label="All pages">{groups.map(([title,links])=><div key={title}><small>{title}</small>{links.map(([label,url,Icon])=>
   <Link key={url} aria-current={current?.[1]===url?"page":undefined} href={url} onClick={()=>drawer.current?.close()}><Icon size={18}/>{label}</Link>)}</div>)}</nav>;
 return <div className="club">
  <Suspense fallback={null}><NavigationFeedback /></Suspense>
  <aside className="rail">{brand}{menu}</aside>
  <dialog ref={drawer} className="rail drawer" onClick={e=>{if(e.target===e.currentTarget)drawer.current?.close()}}>
    <div><button aria-label="Close navigation" onClick={()=>drawer.current?.close()}><X/></button>{brand}{menu}</div>
  </dialog>
  <div className="stage">
    <header className="toolbar">
      <button className="open-menu" aria-label="Open navigation" onClick={()=>drawer.current?.showModal()}><Menu/></button>
      <div className="crumb"><ChartNoAxesColumn size={19}/> {current?.[0] || "Padel Night"}</div>
      <div className="small-brand">{brand}</div>
      <FriendCircleSelector selected={circle}/>
      <Link href="/account" aria-label="My account"><CircleUserRound size={22}/></Link>
    </header>
    <main className="page-shell">{children}</main>
    <footer>Pakistan Padel Community <Link href="/account">My account <ArrowUpRight size={14}/></Link></footer>
  </div>
  <nav className="pocket" aria-label="Quick links">{[routes[0],routes[1],routes[2],routes[5]].map(([label,url,Icon],i)=><Link key={url} href={url} aria-current={current?.[1]===url?"page":undefined}><Icon size={20}/>{["Home","Live","Upcoming","Players"][i]}</Link>)}<button onClick={()=>drawer.current?.showModal()}><Menu size={20}/>More</button></nav>
 </div>
}
