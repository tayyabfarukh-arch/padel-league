"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronDown, PlayCircle, Trophy, UserRound } from "lucide-react";
import { useState, useEffect } from "react";

type Side={name:string;pic:string;second:string};
type Game={id:string;tid:string;court:number|null;when:string;stage:string;round:number|null;a:Side;b:Side;x:number|null;y:number|null;win:number;video?:string;href:string;event:string;date:string;start:string;status:string};
type Person={id:string;name:string;photo:string|null;rank:number;rating:string;wins:number;played:number;losses:number;draws:number;titles:number;points:number;finals:number;semis:number;partner?:string};

function Face({name,src,size=30}:{name:string;src:string|null;size?:number}){
  const [bad,setBad]=useState("");
  return src&&bad!==src?<Image unoptimized alt="" width={size} height={size} style={{width:size,height:size}} src={src} onError={()=>setBad(src)}/>
    : <span style={{width:size,height:size}}>{name.trim().slice(0,1).toUpperCase()}</span>;
}

function Pair({s}:{s:Side}){
 return <div className="pair"><div className="faces"><Face name={s.name} src={s.pic}/>{s.second&&<Face name={s.name} src={s.second}/>}</div><b>{s.name}</b></div>
}

export function Scoreboard({rows}:{rows:Game[]}){
 const [view,setView]=useState(rows.some(r=>r.status==="active")?"Active":"Results");
 const [court,setCourt]=useState("");
 const [limit,setLimit]=useState(5);
 const games=rows.filter(r=>view==="Active"?r.status==="active":view==="Results"?r.x!=null&&r.y!=null:r.x==null||r.y==null)
 .sort((a,b)=>view==="Results"?b.start.localeCompare(a.start)||b.when.localeCompare(a.when):a.start.localeCompare(b.start)||(a.round??100)-(b.round??100)||(a.court??0)-(b.court??0));
 const courts=Array.from(new Set(games.map(m=>m.court).filter(Boolean))).sort((a,b)=>Number(a)-Number(b));
 const chosen=games.filter(m=>!court||String(m.court)===court);
 return <section className="box scores">
  <div className="boxhead"><h2>Match centre</h2>
    {courts.length>0&&<label className="court-choice"><select aria-label="Filter by court" value={court} onChange={e=>{setCourt(e.target.value);setLimit(5)}}>
     <option value="">All courts</option>{courts.map(c=><option key={c} value={String(c)}>Court {c}</option>)}</select><ChevronDown size={14}/></label>}
  </div>
  <div className="score-tabs">{["Results","Fixtures","Active"].map(t=><button key={t} aria-pressed={view===t} onClick={()=>{setView(t);setCourt("");setLimit(5)}}>{t}</button>)}</div>
  {!chosen.length&&<div className="no-game"><p>{view==="Active"?"No tournament in progress.":view==="Results"?"No results in this circle.":"No fixtures scheduled yet."}</p><Link href="/upcoming">Upcoming tournaments →</Link></div>}
  {chosen.slice(0,limit).map((m,i)=><div key={m.id}>
    {chosen[i-1]?.tid!==m.tid&&<Link className="eventline" href={m.href}><span>{m.event}</span><time>{m.date}</time></Link>}
    <div className="fixture">
      <Link href={m.href}><Pair s={m.a}/><div className="score">
        {m.x==null||m.y==null?<b>VS</b>:<><b className={m.win===1?"won":""}>{m.x}</b><i>:</i><b className={m.win===2?"won":""}>{m.y}</b></>}
      </div><Pair s={m.b}/></Link>
      <small>{m.court?"Court "+m.court+" · ":""}{m.stage}{m.video&&/^https?:\/\//i.test(m.video)&&<a href={m.video} target="_blank" rel="noreferrer" aria-label="Watch court video"><PlayCircle size={16}/></a>}</small>
    </div>
  </div>)}
  {chosen.length>5&&<button className="expand" onClick={()=>setLimit(limit>=chosen.length?5:limit+10)}>{limit>=chosen.length?"Show less":"More matches"} <ChevronDown size={15}/></button>}
 </section>;
}

export function Spotlight({people}:{people:Person[]}){
 const [id,setId]=useState("");
 useEffect(()=>{try{setId(localStorage.getItem("pn-focus")||"")}catch{}},[]);
 const p=people.find(s=>s.id===id)||people[0];
 const rate=p.played?Math.round(p.wins/p.played*100):0;
 return <section className="box scout">
   <div className="boxhead"><h2>Player focus</h2>
    <label className="switcher"><UserRound size={15}/>Change<ChevronDown size={13}/>
     <select aria-label="Choose featured player" value={p.id} onChange={e=>{setId(e.target.value);try{localStorage.setItem("pn-focus",e.target.value)}catch{}}}>
       {people.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(s=><option value={s.id} key={s.id}>{s.name} · #{s.rank}</option>)}
     </select>
    </label>
   </div>
   <Link className="pass" href={"/players/"+p.id}>
    <div className="faces"><Face src={p.photo} name={p.name} size={64}/></div>
    <div><small>Rank #{p.rank}</small><h3>{p.name}</h3><p><Trophy size={13}/>{p.titles} {p.titles===1?"title":"titles"}</p></div>
    <div className="rating">{p.rating}<small>Rating</small></div>
   </Link>
   <div className="numbers"><div><b>{p.played}</b>Played</div><div><b>{p.wins}</b>Won</div><div><b>{p.losses}</b>Lost</div><div><b>{p.draws}</b>Drawn</div></div>
   <div className="wheel">
     <div className="ring" style={{background:"conic-gradient(var(--accent) "+rate+"%,var(--rule) 0)"}}><div>{rate}%<small>Win rate</small></div></div>
     <div><span>Points <b>{p.points}</b></span><span>Semifinals <b>{p.semis}</b></span><span>Finals <b>{p.finals}</b></span></div>
   </div>
   {p.partner&&<div className="partner-note">Best partner <b>{p.partner}</b></div>}
   <Link className="expand" href={"/players/"+p.id}>Full player profile <ArrowRight size={15}/></Link>
 </section>
}
