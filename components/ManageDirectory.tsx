"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ChevronDown, RotateCcw, Search, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { containsEmoji } from "@/lib/name-validation";
import { teamLabel } from "@/lib/format";
import type { Player, Team } from "@/lib/types";

type Entry = {
  id: string; raw: string | null; name: string; detail: string; active: boolean;
  created: string; pair: string; kind: "team" | "player";
};
type Info = { links: Record<string,string | number>; active: boolean };
const labels: Record<string,string> = {
  tournaments: "Podium finishes", tournament_teams: "Tournament teams",
  tournament_players: "Tournament entries", tournament_registrations: "Registrations",
  player_profile_merges: "Profile merges", linked_account: "Linked account",
  tournament_player_replacements: "Substitutions"
};
const normal = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export function ManageDirectory({teams,players}:{teams:Team[];players:Player[]}) {
  const router = useRouter();
  const [kind,setKind] = useState<"team"|"player">("team");
  const [search,setSearch] = useState("");
  const [filter,setFilter] = useState("all");
  const [selected,setSelected] = useState("");
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const entries: Entry[] = kind === "team" ? teams.map(t=>({
    id:t.id, raw:t.team_name, name:teamLabel(t), kind, active:t.is_active !== false,
    detail:[t.player_1?.name,t.player_2?.name].join(" / "), created:t.created_at,
    pair:[t.player_1_id,t.player_2_id].sort().join("/")
  })) : players.map(p=>({
    id:p.id, raw:p.name, name:p.name, kind, active:p.is_active !== false,
    detail:p.user_id ? "Linked account" : "Unclaimed", created:p.created_at, pair:""
  }));
  const same = (a:Entry,b:Entry) => a.id !== b.id &&
    ((!!a.pair && a.pair === b.pair) || normal(a.name) === normal(b.name));
  const flagged = entries.filter(a=>entries.some(b=>same(a,b)));
  const words = normal(search).split(" ");
  const rows = entries.filter(r=>{
    if (filter === "duplicates" && !flagged.includes(r)) return false;
    if (filter === "active" && !r.active || filter === "archived" && r.active) return false;
    const haystack = normal([r.name,r.detail,r.id].join(" "));
    return words.every(w=>haystack.includes(w));
  }).sort((a,b)=>a.name.localeCompare(b.name));
  function clear(){setNotice("");setSelected("");}
  return <section className="admin-panel-card sport-card min-w-0 space-y-4 p-4">
    <div>
      <h2 className="text-xl font-black">Manage teams and players</h2>
      <p className="mt-1 text-sm text-slate-500">Changes apply across all circles. Select a record to check its history before making changes.</p>
    </div>
    <div className="grid grid-cols-2 gap-2">
      {(["team","player"] as const).map(k=><button type="button" key={k} disabled={busy} aria-pressed={kind===k}
        className={kind===k?"btn-primary":"btn-secondary"} onClick={()=>{clear();setKind(k);setSearch("");setFilter("all");}}>
        {k==="team"?"Teams · "+teams.length:"Players · "+players.length}
      </button>)}
    </div>
    <div className="grid gap-2 sm:grid-cols-[1fr_14rem]">
      <label className="flex min-w-0 items-center gap-2"><Search size={18} aria-hidden/>
        <input type="search" className="field min-w-0" aria-label="Find a record" placeholder={kind==="team"?"Search team or either partner":"Search players"}
          disabled={busy} value={search} onChange={e=>{clear();setSearch(e.target.value);}}/>
      </label>
      <select className="field" aria-label="Filter records" disabled={busy} value={filter} onChange={e=>{clear();setFilter(e.target.value);}}>
        <option value="all">All records</option><option value="active">Active</option>
        <option value="archived">Archived</option><option value="duplicates">Possible duplicates ({flagged.length})</option>
      </select>
    </div>
    {notice && <p role="status" className="text-sm font-bold">{notice}</p>}
    <p className="text-xs font-bold text-slate-500">{rows.length} results · {kind==="team"?"Matching names or partners":"Matching names"} are flagged for review.</p>
    <div className="space-y-2">
      {rows.map(r=><div className="rounded-lg border border-slate-200" key={r.id}>
        <button type="button" className="flex w-full items-center gap-3 p-3 text-left" disabled={busy}
          aria-expanded={selected===r.id} onClick={()=>{clear();setSelected(selected===r.id?"":r.id);}}>
          <span className="min-w-0 flex-1 break-words">
            <strong className="block">{r.name}</strong>
            <span className="block text-sm text-slate-500">{r.detail}</span>
            <span className="text-xs text-slate-500">{r.created.slice(0,10)} · #{r.id.slice(0,6)}</span>
            {flagged.includes(r) && <span className="ml-2 inline-block text-xs font-bold text-amber-500">Possible duplicate</span>}
          </span>
          <span className="text-xs font-bold">{r.active?"Active":"Archived"}</span><ChevronDown size={16}/>
        </button>
        {selected===r.id && <Editor key={r.id} row={r} others={entries.filter(b=>same(r,b))} busy={busy} setBusy={setBusy}
          done={message=>{setNotice(message);setSelected("");router.refresh();}}/>}
      </div>)}
      {!rows.length && <p className="p-4 text-center text-sm">No matches. Try another name or filter.</p>}
    </div>
  </section>;
}

async function request(row:Entry, action:string, name?:string) {
  if (!supabase) throw new Error("Connection unavailable.");
  const {data,error}=await supabase.rpc("manage_directory_record",{
    p_kind:row.kind,p_id:row.id,p_action:action,p_expected_name:row.raw,p_name:name??null
  });
  if(error) throw new Error(error.message);
  return data;
}

function Editor({row,others,busy,setBusy,done}:{row:Entry;others:Entry[];busy:boolean;setBusy:(v:boolean)=>void;done:(m:string)=>void}) {
  const [name,setName]=useState(row.name);
  const [info,setInfo]=useState<Info|null>(null);
  const [error,setError]=useState("");
  const [deleting,setDeleting]=useState(false);
  const [confirm,setConfirm]=useState("");
  useEffect(()=>{
    let current=true;
    request(row,"inspect").then(data=>{if(current)setInfo(data);})
      .catch(e=>{if(current)setError(e.message);});
    return ()=>{current=false;};
  },[row.id,row.raw]);
  const clean=name.trim().replace(/\s+/g," ");
  async function save(action:"rename"|"delete"|"restore"|"archive"){
    if(!info || busy || (action==="delete" && confirm!=="DELETE")) return;
    if(action==="rename" && row.kind==="player" && containsEmoji(clean)){setError("Remove emoji from the player name.");return;}
    if(action==="archive" && !window.confirm("Archive "+row.name+" across all circles? History will be preserved.")) return;
    setBusy(true);setError("");
    try{
      const result=await request(row,action,clean);
      if(!result?.saved) throw new Error("Could not confirm the change. Refresh and check the record.");
      done(action==="rename"?row.name+" renamed to "+clean+".":row.name+" "+({delete:"deleted",archive:"archived",restore:"restored"}[action])+".");
    }catch(e){setError(e instanceof Error?e.message:"Unable to save changes.");}
    finally{setBusy(false);}
  }
  const links=Object.entries(info?.links??{});
  return <div className="space-y-3 border-t border-slate-200 p-3 text-sm">
    {!!others.length && <div className="break-words rounded-md bg-amber-500/10 p-3">
      <strong>Compare before changing</strong>
      {others.map(o=><p key={o.id}>{o.name} · {o.detail} · {o.created.slice(0,10)} · #{o.id.slice(0,6)}</p>)}
      {row.kind==="player" && <p>Use People → Merge duplicate profiles to combine player history.</p>}
    </div>}
    {!info && !error && <p role="status">Checking linked records…</p>}
    {info && <>
      <p className="text-xs font-semibold">{links.length?links.map(([k,v])=>(labels[k]||k.replace(/_/g," "))+ " · "+v).join("  /  "):"No linked records found."}</p>
      {!deleting ? <>
        <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();void save("rename");}}>
          <label className="min-w-0 flex-1"><span className="field-label">Display name</span>
            <input className="field" value={name} maxLength={100} required disabled={busy} onChange={e=>setName(e.target.value)}/>
          </label>
          <button className="btn-primary" disabled={busy||!clean||clean===row.name}>Rename</button>
        </form>
        <p className="text-xs text-slate-500">Renaming updates the name shown in past results. Archiving keeps the history and can be undone.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" disabled={busy} onClick={()=>void save(info.active?"archive":"restore")}>
            {info.active?<Archive size={15}/>:<RotateCcw size={15}/>}{info.active?"Archive":"Restore"}
          </button>
          <button type="button" className="btn-secondary disabled:opacity-40" disabled={busy||links.length>0} onClick={()=>setDeleting(true)}>
            <Trash2 size={15}/> Delete permanently
          </button>
        </div>
        {!!links.length && <p className="text-xs text-slate-500">Deletion is locked because this record is linked to other data.</p>}
      </> : <div className="space-y-2 rounded-md bg-rose-500/10 p-3">
        <label className="block break-words">Type DELETE to permanently remove {row.name} (#{row.id.slice(0,6)}). This cannot be undone.
          <input className="field mt-2" autoComplete="off" value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" disabled={busy} onClick={()=>{setDeleting(false);setConfirm("");}}>Cancel</button>
          <button type="button" className="rounded-md bg-rose-700 px-3 py-2 font-bold text-white disabled:opacity-40" disabled={busy||confirm!=="DELETE"} onClick={()=>void save("delete")}>Confirm deletion</button>
        </div>
      </div>}
    </>}
    {busy && <p role="status">Saving…</p>}
    {error && <p role="alert" className="font-semibold text-rose-500">{error}</p>}
  </div>;
}
