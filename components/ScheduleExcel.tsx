"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Download, Upload, CheckCircle2 } from "lucide-react";
import { plan, type Context, type Input } from "@/lib/fixture-plan";
import { snapshot,savePlan } from "@/lib/fixture-data";
import type { GeneratedGroupMatch } from "@/lib/regular-schedule";
import type { Tournament } from "@/lib/types";

type Review={source:Context;rows:Input[];result:ReturnType<typeof plan>;filename:string};

export function ScheduleExcel({event,suggested=[],busy}:{event:Tournament;suggested?:GeneratedGroupMatch[];busy:boolean}){
  const [review,setReview]=useState<Review|null>(null);
  const [working,setWorking]=useState("");
  const [error,setError]=useState("");
  const [saved,setSaved]=useState("");
  const lock=useRef(false);
  const pick=useRef<HTMLInputElement>(null);
  const disabled=busy||!!working||!!saved;
  const regular=event.tournament_format==="regular";
  const labels=new Map(review?.source.teams.map(t=>[t.id,t.name]));
  const result=review?.result;
  const adds=result?.writes.filter(f=>f.action==="Add").length||0;
  const moves=(result?.writes.length||0)-adds;

  async function perform(label:string,action:()=>Promise<void>){
    if(disabled||lock.current)return;
    lock.current=true;setWorking(label);setError("");
    try{await action()}catch(e){
      setError(e && typeof e==="object" && "message" in e?String(e.message):"Check the file and your connection, then try again.");
    }finally{lock.current=false;setWorking("")}
  }

  function download(blank:boolean){
    void perform("Building Excel file…",async()=>{
      const [c,book]=await Promise.all([snapshot(event.id),import("@/lib/fixture-book")]);
      const fixtures=blank?[]:c.games.length?c.games:suggested.map(f=>({
        id:"",a:f.team_1_id,b:f.team_2_id,round:f.round_number,court:f.court_number,group:f.group_name,locked:false
      }));
      if(!blank&&!fixtures.length)throw Error("No saved or proposed matches yet. Use a blank template or check the court plan.");
      const bytes=await book.makeBook(c,fixtures);
      const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
      const a=document.createElement("a");a.href=url;
      a.download=c.name.replace(/[^a-z0-9_-]+/gi,"-")+"-"+(blank?"template":"schedule")+".xlsx";
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    });
  }

  function inspect(file:File){
    setReview(null);
    void perform("Checking fixtures…",async()=>{
      if(!/\.xlsx$/i.test(file.name)||file.size>2097152)throw Error("Choose an .xlsx file under 2 MB.");
      const [source,book]=await Promise.all([snapshot(event.id),import("@/lib/fixture-book")]);
      const rows=await book.readBook(await file.arrayBuffer(),source);
      setReview({source,rows,result:plan(source,rows),filename:file.name});
    });
  }

  function apply(){
    if(!review||!result||result.errors.length||!result.writes.length)return;
    if(!window.confirm("Apply to "+review.source.name+"? Add "+adds+" and move "+moves+" fixtures. This updates the shared tournament schedule."))return;
    void perform("Applying changes…",async()=>{
      try{
        const count=await savePlan(review.source,review.rows);
        setSaved(count+" fixtures saved. Refreshing the schedule…");
        setTimeout(()=>window.location.reload(),1300);
      }finally{setReview(null)}
    });
  }
  return <div className="excel-import">
    <strong><FileSpreadsheet size={20}/> Excel schedule</strong>
    <p>{regular?"Group matches only. Assign teams to groups first.":"Team Americano uses the saved participants and round limit."} Select the tournament above, then edit one match per row. Use the Teams tab for names.</p>
    {event.status==="completed"?<p>Completed tournament · locked</p>:<>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn-secondary" disabled={disabled} onClick={()=>download(true)}><Download size={16}/> Blank template</button>
      <button type="button" className="btn-secondary" disabled={disabled} onClick={()=>download(false)}><Download size={16}/> Editable schedule</button>
      <input type="file" accept=".xlsx" ref={pick} hidden onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)inspect(file)}}/>
      <button type="button" className="btn-primary" disabled={disabled} onClick={()=>pick.current?.click()}><Upload size={16}/> Upload Excel</button>
    </div>
    <p>Editable schedule includes saved fixtures{regular?" or a proposed draw when none exist":""}. Grey rows are locked. Omitting a match keeps it. Changing a team creates another pairing.</p>
    <div role="status">{working||saved}</div>
    {error&&<p role="alert">{error}</p>}
    {review&&result&&<div className="space-y-3">
      <h3>{review.source.name} · {review.filename}</h3>
      {result.errors.length>0?<div role="alert"><b>Nothing saved. Fix these issues and upload again.</b><ul>{result.errors.slice(0,30).map((msg,i)=><li key={i}>{msg}</li>)}</ul>{result.errors.length>30&&"More issues remain."}</div>:
       <p>{adds} new · {moves} moved · {result.kept+result.changes.length-result.writes.length} kept</p>}
      <div className="overflow-auto max-h-80">
        <table className="min-w-full text-left text-sm"><thead><tr>{["Row","Action","Group","Team 1","Team 2","Previous","Round","Court"].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{result.changes.map(f=><tr key={f.line}><td>{f.line}</td><td>{f.action}</td><td>{regular?f.group:"—"}</td><td>{labels.get(f.a)}</td><td>{labels.get(f.b)}</td><td>{f.before||"—"}</td><td>{String(f.round)}</td><td>{String(f.court)}</td></tr>)}</tbody></table>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" type="button" disabled={disabled} onClick={()=>setReview(null)}>Cancel</button>
        {!result.errors.length&&!!result.writes.length&&<button className="btn-primary" type="button" disabled={disabled} onClick={apply}><CheckCircle2 size={16}/> Apply {result.writes.length} changes</button>}
        {!result.errors.length&&!result.writes.length&&<p>Already scheduled. No changes needed.</p>}
      </div>
    </div>}
    </>}
  </div>
}
