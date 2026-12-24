"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

// Keep the server-rendered ranking numbers, including ties and movement badges.
export function FindRows({children, label, archive = false}: {
  children: ReactNode;
  label: string;
  archive?: boolean;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(true);
  useEffect(() => {
    const terms = query.trim().toLowerCase().split(/\s+/);
    let count = 0;
    list.current?.querySelectorAll<HTMLElement>(archive ? ".archive-entry" : ".rank-row").forEach(row => {
      const text = (row.dataset.search || row.innerText || row.textContent || "").toLowerCase();
      const match = terms.every(term => text.includes(term));
      row.classList.toggle("filtered-out", !match);
      if (match) count++;
    });
    setFound(count > 0);
  }, [query, children, archive]);
  return <div>
    <div className="find-row">
      <Search size={18}/>
      <input type="text" aria-label={label} placeholder={label} value={query} onChange={e=>setQuery(e.target.value)}/>
      {query && <button type="button" aria-label="Clear search" onClick={()=>setQuery("")}><X size={18}/></button>}
    </div>
    {!found && <p role="status" className="p-4">No matches. Try a shorter name.</p>}
    <div ref={list} hidden={!found}>{children}</div>
  </div>;
}
