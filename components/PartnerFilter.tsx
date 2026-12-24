"use client";

import { useState } from "react";
import { ChevronDown, Users } from "lucide-react";
import styles from "./PartnerFilter.module.css";

type Row = {id:string; name:string; played:number; wins:number; draws:number};
function rate(wins:number, played:number) {
  return played ? Math.round(wins * 100 / played) + "%" : "—";
}

export function PartnerFilter({rows}:{rows:Row[]}) {
  const [selected,setSelected] = useState<string[] | null>(null);
  const [search,setSearch] = useState("");
  if (!rows.length) return null;
  const active = rows.filter(row => !selected || selected.includes(row.id));
  const all = active.length === rows.length;
  const total = active.reduce((sum,r)=>({
    played:sum.played+r.played, wins:sum.wins+r.wins, draws:sum.draws+r.draws
  }),{played:0,wins:0,draws:0});
  const visible = rows.filter(r=>r.name.toLowerCase().includes(search.trim().toLowerCase()));
  const caption = all ? "All partners" : active.length === 1 ? active[0].name :
    !active.length ? "Select a partner" : active.length === rows.length-1 ?
    "Without " + rows.find(r=>!selected?.includes(r.id))?.name : active.length + " of " + rows.length + " partners";
  function toggle(id:string) {
    const ids = active.map(r=>r.id);
    setSelected(ids.includes(id) ? ids.filter(v=>v!==id) : [...ids,id]);
  }
  return <details className={styles.panel}>
    <summary>
      <Users size={21} aria-hidden/>
      <span><b>Win rate by partner</b><small>{caption}</small></span>
      <strong>{rate(total.wins,total.played)}</strong><ChevronDown size={18} aria-hidden/>
    </summary>
    <div className={styles.body}>
      <div className={styles.stats} aria-live="polite" aria-atomic="true">
        <span><b>{rate(total.wins,total.played)}</b>Win rate</span>
        <span><b>{total.played}</b>Played</span>
        <span><b>{total.wins}</b>Wins</span>
        <span><b>{total.draws}</b>Draws</span>
        <span><b>{total.played-total.wins-total.draws}</b>Losses</span>
      </div>
      <p>Uncheck anyone to exclude them. Choose Only to start with one partner, then tick more to combine results.</p>
      <div className={styles.tools}>
        <input type="search" placeholder="Find a partner" aria-label="Find a partner" value={search} onChange={e=>setSearch(e.target.value)}/>
        <button type="button" onClick={()=>{setSelected(null);setSearch("")}}>Select all</button>
        <button type="button" onClick={()=>{setSelected([]);setSearch("")}}>Clear</button>
      </div>
      <div className={styles.list}>
        {visible.map(row=><div className={styles.row} key={row.id}>
          <label><input type="checkbox" checked={all || !!selected?.includes(row.id)} onChange={()=>toggle(row.id)}/>
            <span>{row.name}<small>{row.wins} wins in {row.played} {row.played===1?"match":"matches"}</small></span>
            <b>{rate(row.wins,row.played)}</b>
          </label>
          <button type="button" aria-label={"Only "+row.name} onClick={()=>{setSelected([row.id]);setSearch("")}}>Only</button>
        </div>)}
        {!visible.length && <p>No matching partners</p>}
      </div>
    </div>
  </details>;
}
