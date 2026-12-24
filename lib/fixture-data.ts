import { supabase } from "./supabase";
import type { Context, Input } from "./fixture-plan";
import { fingerprint, payload } from "./fixture-plan";
import type { TournamentTeam } from "./types";

export async function snapshot(id:string):Promise<Context>{
  if(!supabase)throw Error("Sign in again to access the schedule.");
  const event=await supabase.from("tournaments").select("id,name,status,tournament_format,court_count,americano_round_count").eq("id",id).single();
  if(event.error)throw event.error;
  const t=event.data;
  if(!["team_americano","regular"].includes(t.tournament_format))throw Error("Select a team tournament.");
  if(t.status==="completed")throw Error("Completed tournaments are locked.");
  const regular=t.tournament_format==="regular";
  const roster=await supabase.from("tournament_teams")
    .select("*,team:teams(team_name),player_1:players!tournament_teams_player_1_id_fkey(name),player_2:players!tournament_teams_player_2_id_fkey(name)",{count:"exact"})
    .eq("tournament_id",id);
  if(roster.error)throw roster.error;
  if(roster.count!==roster.data.length)throw Error("The full roster could not be loaded.");
  const teams=(roster.data as unknown as TournamentTeam[]).map(r=>{
    const names=[r.player_1?.name||"",r.player_2?.name||""];
    return {id:r.team_id,group:r.group_name,players:[r.player_1_id,r.player_2_id],names,name:r.team?.team_name||names.filter(Boolean).join(" / ")};
  });
  if(teams.length<2)throw Error("Assign at least two teams to this tournament before downloading or importing.");
  let query=supabase.from(regular?"matches":"americano_matches").select("*",{count:"exact"}).eq("tournament_id",id);
  if(regular)query=query.eq("stage","group");
  const saved=await query.order("round_number").order("court_number");
  if(saved.error)throw saved.error;
  if(saved.count!==saved.data.length)throw Error("The full schedule could not be verified.");
  const games=saved.data.map(m=>({
    id:String(m.id),a:regular?m.team_1_id:m.side_1_team_id,b:regular?m.team_2_id:m.side_2_team_id,
    group:regular?m.group_name:"A",round:m.round_number,court:m.court_number,
    locked:!!(m.played_at||m.submitted_at||m.winner_team_id||m.winner_side||m.deciding_point_winner_team_id||
      m.side_1_points!=null||m.side_2_points!=null||m.team_1_games!=null||m.team_2_games!=null)
  }));
  return {id,name:t.name,status:t.status,format:t.tournament_format,courts:t.court_count,
    rounds:regular?200:Math.min(200,t.americano_round_count||200),teams,games};
}

export async function savePlan(c:Context,rows:Input[]){
  if(!supabase)throw Error("Sign in again.");
  const changes=await payload(c,rows);
  if(!changes.length)throw Error("There are no changes to apply.");
  const now=await snapshot(c.id);
  if(fingerprint(now)!==fingerprint(c))throw Error("The tournament changed during review. Upload again to refresh your preview.");
  // One PostgREST statement. No score, player, registration or payment columns are sent.
  const table=c.format==="regular"?"matches":"americano_matches";
  const {error,data}=await supabase.from(table).upsert(changes,{onConflict:"id"}).select("id");
  if(error)throw error;
  if(data.length!==changes.length)throw Error("Could not verify the saved count. Refresh before retrying.");
  return data.length;
}
