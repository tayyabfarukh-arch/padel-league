"use client";

import { useState } from "react";
import { courtStreamUrl } from "@/lib/format";
import { calculateGroupStandings } from "@/lib/scoring";
import { groupNamesForCount } from "@/lib/tournament-format";
import type { CourtStream, GroupName, Match, Team, Tournament, TournamentTeam } from "@/lib/types";
import { GroupMatchFilter } from "./GroupMatchFilter";
import { TeamLeaderboard } from "./Leaderboard";

export function TournamentGroups({
  tournament,
  tournamentTeams,
  matches,
  courtStreams = [],
  allowScoreEntry = false
}: {
  tournament: Tournament;
  tournamentTeams: TournamentTeam[];
  matches: Match[];
  courtStreams?: CourtStream[];
  allowScoreEntry?: boolean;
}) {
  const groupNames = groupNamesForCount(tournament.group_count);
  const hasMultipleGroups = groupNames.length > 1;
  const [selectedGroup, setSelectedGroup] = useState<GroupName>("A");
  const visibleGroups = hasMultipleGroups ? [selectedGroup] : groupNames;
  const allGroupTeams = tournamentTeams.map((entry) => entry.team).filter((team): team is Team => Boolean(team));
  const allGroupMatches = matches.filter((match) => match.stage === "group");

  return (
    <div className="space-y-6">
      {hasMultipleGroups && <div className="group-picker">
        <h2>Group standings</h2>
        <div>{groupNames.map(g=><button type="button" key={g} aria-pressed={selectedGroup===g} onClick={()=>setSelectedGroup(g)}>Group {g}</button>)}</div>
      </div>}

      {visibleGroups.map((groupName) => {
        const groupEntries = tournamentTeams.filter((entry) => entry.group_name === groupName);
        const groupTeams = groupEntries.map((entry) => entry.team).filter((team): team is Team => Boolean(team));
        const groupTeamIds = new Set(groupTeams.map((team) => team.id));
        const groupMatches = allGroupMatches.filter(
          (match) =>
            match.stage === "group" &&
            (
              tournament.group_count === 1 ||
              (groupTeamIds.has(match.team_1_id) && groupTeamIds.has(match.team_2_id))
            )
        );
        const standings = calculateGroupStandings(groupTeams, groupMatches, [tournament]);
        const groupLabel = hasMultipleGroups ? `Group ${groupName}` : "Group";

        const played=groupMatches.filter(m=>m.team_1_games!=null&&m.team_2_games!=null).length;
        return (
          <div key={groupName} className="space-y-6">
            <section>
              <div className="group-meter">
                <strong>{groupLabel} · {standings.length} teams</strong>
                <span>{played} of {groupMatches.length} matches played</span>
                <progress value={played} max={groupMatches.length||1} aria-label="Group matches completed"/>
              </div>
              <TeamLeaderboard rows={standings} matches={groupMatches} />
            </section>

          </div>
        );
      })}

      {allGroupMatches.length ? (
        <GroupMatchFilter
          matches={allGroupMatches}
          teams={allGroupTeams}
          title="Group match schedule"
          allowScoreEntry={allowScoreEntry}
          scoreTarget={tournament.group_target_points}
          pointsScoringMode={tournament.points_scoring_mode}
          showGroupFilter={hasMultipleGroups}
          youtubeUrls={Object.fromEntries(
            allGroupMatches.map((match) => [match.id, courtStreamUrl(match, courtStreams)])
          )}
        />
      ) : null}
    </div>
  );
}
