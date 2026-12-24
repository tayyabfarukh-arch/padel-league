"use client";

import { useState, Children, type ReactNode } from "react";

export function Sections({names,children}:{names:string[];children:ReactNode}){
 const [active,setActive]=useState(0);
 return <div className="segments">
  <div className="choices">{names.map((n,i)=><button key={n} type="button" aria-pressed={active===i} onClick={()=>setActive(i)}>{n}</button>)}</div>
  {Children.map(children,(child,i)=><div className="space-y-5" hidden={active!==i}>{child}</div>)}
 </div>
}