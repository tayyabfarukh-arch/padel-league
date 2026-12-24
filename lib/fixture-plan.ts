export type Entry = { id:string; name:string; group:string; players:string[]; names:string[] };
export type Fixture = { id:string; a:string; b:string; round:number|null; court:number|null; locked:boolean; group:string };
export type Context = {
  id:string; name:string; courts:number; rounds:number; status:string; format:string;
  teams:Entry[]; games:Fixture[];
};
export type Input = { line:number; values:string[] };
export type Change = Fixture & { line:number; action:"Add"|"Move"|"Locked"|"Unchanged"; before?:string };

export const clean=(s:string)=>s.trim().replace(/\s+/g," ").toLowerCase();
const key=(a:string,b:string)=>[a,b].sort().join("|");
const slot=(f:Fixture)=>"R"+(f.round??"–")+" / C"+(f.court??"–");
export function fingerprint(c:Context){
  return JSON.stringify({...c,teams:c.teams.slice().sort((a,b)=>a.id.localeCompare(b.id)),games:c.games.slice().sort((a,b)=>a.id.localeCompare(b.id))});
}

export function plan(c:Context,rows:Input[]){
  const errors:string[]=[];
  const changes:Change[]=[];
  const teams=new Map<string,Entry>();
  const ids=new Map(c.teams.map(t=>[t.id,t]));
  const original=new Map<string,Fixture>();
  const seen=new Set<string>();
  if(!["active","upcoming"].includes(c.status))errors.push("This tournament is closed.");
  if(!["regular","team_americano"].includes(c.format))errors.push("Select a team tournament.");
  if(c.teams.length<2)errors.push("Assign teams to the tournament first.");
  for(const team of c.teams){
    const name=clean(team.name);
    if(!name||teams.has(name))errors.push("Missing or duplicate team name: "+team.name+". Give each team a unique name first.");
    if(team.players.length!==2||!team.players.every(Boolean)||team.players[0]===team.players[1])errors.push("Check the player assignments for "+team.name+".");
    teams.set(name,team);
  }
  for(const game of c.games){
    const pair=key(game.a,game.b);
    if(original.has(pair))errors.push("Existing schedule has a repeated pairing. Resolve it before importing.");
    if(!ids.has(game.a)||!ids.has(game.b))errors.push("An existing fixture has a team outside this roster.");
    original.set(pair,game);
  }
  if(!rows.length)errors.push("Enter at least one match in the Schedule sheet.");
  for(const {line,values} of rows){
    const [event,round,court,first,second]=values;
    const warn=(message:string)=>errors.push("Row "+line+" · "+message);
    if(clean(event)!==clean(c.name))warn("Tournament must be "+c.name+".");
    const number=(s:string,max:number)=>/^\d+$/.test(s)&&Number(s)>=1&&Number(s)<=max;
    if(!number(round,c.rounds))warn("Round must be a whole number from 1 to "+c.rounds+".");
    if(!number(court,c.courts))warn("Court must be a whole number from 1 to "+c.courts+".");
    const a=teams.get(clean(first)),b=teams.get(clean(second));
    if(!a||!b){warn("Select two assigned teams. Check "+(!a?first||"Team 1":second||"Team 2")+".");continue}
    if(a.id===b.id){warn("A team cannot play itself.");continue}
    if(c.format==="regular"&&a.group!==b.group){warn("Teams must belong to the same group.");continue}
    const pair=key(a.id,b.id);
    if(seen.has(pair)){warn("Repeated matchup, including reversed team order.");continue}
    seen.add(pair);
    const old=original.get(pair);
    const moved=old&&(old.round!==Number(round)||old.court!==Number(court));
    if(old?.locked&&moved)warn("This match has a result and cannot move.");
    if(old&&old.group!==a.group&&c.format==="regular")warn("Group assignment changed. Review the existing fixture.");
    changes.push({id:old?.id||"",line,a:old?.a||a.id,b:old?.b||b.id,round:Number(round),court:Number(court),
      locked:old?.locked||false,group:a.group,before:old?slot(old):undefined,
      action:!old?"Add":old.locked?"Locked":moved?"Move":"Unchanged"});
  }
  // Check the final schedule, including matches left out of the upload.
  const used=new Map<string,string>();
  function check(f:Fixture,label:string){
    if(!f.round)return;
    function claim(id:string,what:string){
      const k=f.round+":"+id;
      if(used.has(k))errors.push(label+" · "+what+" already booked in round "+f.round+" ("+used.get(k)+").");
      else used.set(k,label);
    }
    if(f.court)claim("court"+f.court,"Court "+f.court);
    for(const id of [f.a,f.b]){
      const t=ids.get(id);
      if(t)t.players.forEach((p,i)=>claim("player"+p,t.names[i]||t.name));
    }
  }
  const kept=c.games.filter(f=>!seen.has(key(f.a,f.b)));
  for(const f of kept)check(f,"Existing "+slot(f));
  for(const f of changes)check(f,"Row "+f.line);
  return {changes,errors,kept:kept.length,writes:changes.filter(f=>f.action==="Move"||f.action==="Add")};
}

// A stable ID for a new pair makes concurrent re-imports target the same fixture.
async function pairId(event:string,a:string,b:string){
  const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(event+"|"+key(a,b))));
  bytes[6]=(bytes[6]&15)|128;
  bytes[8]=(bytes[8]&63)|128;
  const h=Array.from(bytes.slice(0,16),v=>v.toString(16).padStart(2,"0")).join("");
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join("-");
}

export async function payload(c:Context,rows:Input[]){
  const result=plan(c,rows);
  if(result.errors.length)throw Error(result.errors[0]);
  return Promise.all(result.writes.map(async f=>{
    const base={id:f.id||await pairId(c.id,f.a,f.b),tournament_id:c.id,round_number:f.round,court_number:f.court};
    return c.format==="regular"
      ? {...base,stage:"group",group_name:f.group,team_1_id:f.a,team_2_id:f.b}
      : {...base,side_1_team_id:f.a,side_2_team_id:f.b};
  }));
}
