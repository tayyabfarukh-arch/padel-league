"use client";

import { ManageDirectory } from "./ManageDirectory";
import { ScheduleExcel } from "./ScheduleExcel";

import { FormEvent, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowLeftRight, Award, CalendarRange, Check, ClipboardCheck, Eye, EyeOff, Filter, GripVertical, ListChecks, LogIn, LogOut, Plus, RotateCcw, Save, Sparkles, Star, Trash2, Trophy, Upload, UserCog, UsersRound, Youtube } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { FRIEND_CIRCLES } from "@/lib/friend-circles";
import { AmericanoAdminPanel } from "@/components/AmericanoAdminPanel";
import { AwardAdminPanel } from "@/components/AwardAdminPanel";
import { PlayerAccountAdmin } from "@/components/PlayerAccountAdmin";
import { PlayerPicker } from "@/components/PlayerPicker";
import { PlayerProfileAdmin } from "@/components/PlayerProfileAdmin";
import { PublicScoringToggle, RankingToggle } from "@/components/PublicScoringToggle";
import { RegistrationAdminPanel } from "@/components/RegistrationAdminPanel";
import { RatingCalibrationAdmin } from "@/components/RatingCalibrationAdmin";
import { TournamentDashboard } from "@/components/TournamentDashboard";
import { teamLabel } from "@/lib/format";
import { containsEmoji } from "@/lib/name-validation";
import { calculateGroupStandings, getTargetGamesForStage, validateScore } from "@/lib/scoring";
import { generateRegularGroupSchedule, matchPairKey } from "@/lib/regular-schedule";
import { groupNamesForCount } from "@/lib/tournament-format";
import type { CourtScheduleRule } from "@/lib/regular-schedule";
import type { AmericanoMatch, CourtStream, GroupName, Match, Player, Stage, Team, Tournament, TournamentPlayer, TournamentTeam } from "@/lib/types";

type Props = {
  configured: boolean;
  players: Player[];
  teams: Team[];
  tournaments: Tournament[];
  tournamentPlayers: TournamentPlayer[];
  tournamentTeams: TournamentTeam[];
  matches: Match[];
  americanoMatches: AmericanoMatch[];
  courtStreams: CourtStream[];
};

type AdminSection = "manage" | "accounts" | "ratings" | "awards" | "people" | "registrations" | "tournament" | "schedule" | "results";

const ADMIN_SECTIONS = [
  ["accounts", "Accounts", UserCog],
  ["ratings", "Ratings", Star],
  ["awards", "Awards", Award],
  ["people", "People", UsersRound],
  ["manage", "Manage", ListChecks],
  ["registrations", "Registrations", ClipboardCheck],
  ["tournament", "Tournament", Trophy],
  ["schedule", "Schedule", CalendarRange],
  ["results", "Score Centre", ListChecks]
] as const;

export function AdminPanel({ configured, players, teams, tournaments: allTournaments, tournamentPlayers, tournamentTeams, matches, americanoMatches, courtStreams }: Props) {
  const tournaments = allTournaments.filter((item) => item.tournament_format === "regular");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"info" | "success" | "error">("info");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [busy, setBusy] = useState(false);
  const [adminWorkspace, setAdminWorkspace] = useState<"regular" | "americano">("regular");
  const [adminSection, setAdminSection] = useState<AdminSection>("people");
  const activeTournament = tournaments.find((item) => item.status === "active") ?? tournaments[0];
  const [knockoutTournamentId, setKnockoutTournamentId] = useState(activeTournament?.id ?? "");
  const [resultTournamentId, setResultTournamentId] = useState(activeTournament?.id ?? "");
  const [resultTeamFilterId, setResultTeamFilterId] = useState("all");
  const [selectedResultMatchId, setSelectedResultMatchId] = useState("");
  const [teamTournamentId, setTeamTournamentId] = useState(activeTournament?.id ?? "");
  const [playerReplacementTeamId, setPlayerReplacementTeamId] = useState("");
  const [outgoingPlayerId, setOutgoingPlayerId] = useState("");
  const [replacementPlayerId, setReplacementPlayerId] = useState("");
  const [matchTournamentId, setMatchTournamentId] = useState(activeTournament?.id ?? "");
  const [matchStage, setMatchStage] = useState<Stage>("group");
  const [matchGroup, setMatchGroup] = useState("A");
  const [courtScheduleRules, setCourtScheduleRules] = useState<Record<number, { maxMatches: number; groups: GroupName[] }>>({});
  const [scheduleRoundFilter, setScheduleRoundFilter] = useState("all");
  const [scheduleGroupFilter, setScheduleGroupFilter] = useState("all");
  const [scheduleTeamFilter, setScheduleTeamFilter] = useState("all");
  const [scheduleCourtFilter, setScheduleCourtFilter] = useState("all");
  const [scheduleScoreFilter, setScheduleScoreFilter] = useState("all");
  const [selectedScheduleMatchIds, setSelectedScheduleMatchIds] = useState<string[]>([]);
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, { roundNumber: number; courtNumber: number }>>({});
  const [draggedMatchId, setDraggedMatchId] = useState<string | null>(null);
  const [swapMatchId, setSwapMatchId] = useState<string | null>(null);
  const [roundSwapFrom, setRoundSwapFrom] = useState("");
  const [roundSwapTo, setRoundSwapTo] = useState("");
  const teamTournament = tournaments.find((item) => item.id === teamTournamentId);
  const knockoutTournament = tournaments.find((item) => item.id === knockoutTournamentId);
  const matchTournament = tournaments.find((item) => item.id === matchTournamentId);
  const tournamentTeamIds = useMemo(
    () => new Set(
      tournamentTeams
        .filter(
          (item) =>
            item.tournament_id === matchTournamentId &&
            (matchStage !== "group" || item.group_name === matchGroup)
        )
        .map((item) => item.team_id)
    ),
    [matchGroup, matchStage, matchTournamentId, tournamentTeams]
  );
  const resultTeamOptions = useMemo(() => {
    const tournamentMatches = matches.filter(
      (match) => !resultTournamentId || match.tournament_id === resultTournamentId
    );
    const teamIds = new Set(
      tournamentMatches.flatMap((match) => [match.team_1_id, match.team_2_id])
    );
    return teams.filter((team) => teamIds.has(team.id));
  }, [matches, resultTournamentId, teams]);
  const resultMatches = useMemo(
    () =>
      matches
        .filter(
          (match) =>
            (!resultTournamentId || match.tournament_id === resultTournamentId) &&
            (
              resultTeamFilterId === "all" ||
              match.team_1_id === resultTeamFilterId ||
              match.team_2_id === resultTeamFilterId
            )
        )
        .sort(
          (a, b) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        ),
    [matches, resultTeamFilterId, resultTournamentId]
  );
  const selectedResultMatch = resultMatches.find((match) => match.id === selectedResultMatchId) ?? resultMatches[0];
  const selectedResultTournament = tournaments.find((tournament) => tournament.id === selectedResultMatch?.tournament_id);
  const selectedResultTarget = selectedResultMatch
    ? getTargetGamesForStage(selectedResultTournament, selectedResultMatch.stage)
    : 3;
  const selectedResultMaximum =
    selectedResultMatch?.stage === "group"
      ? selectedResultTarget
      : selectedResultTarget + 1;
  const scoreTournament = tournaments.find((tournament) => tournament.id === resultTournamentId) ?? activeTournament;
  const scoreTournamentTeams = tournamentTeams.filter((item) => item.tournament_id === scoreTournament?.id);
  const scoreTournamentMatches = matches.filter((item) => item.tournament_id === scoreTournament?.id);
  const scoreTournamentStreams = courtStreams.filter((item) => item.tournament_id === scoreTournament?.id);
  const selectedTournamentAssignments = tournamentTeams.filter((item) => item.tournament_id === teamTournamentId);
  const effectivePlayerReplacementTeamId = selectedTournamentAssignments.some((item) => item.team_id === playerReplacementTeamId)
    ? playerReplacementTeamId
    : selectedTournamentAssignments[0]?.team_id ?? "";
  const playerReplacementAssignment = selectedTournamentAssignments.find((item) => item.team_id === effectivePlayerReplacementTeamId);
  const rosterPlayers = [playerReplacementAssignment?.team?.player_1, playerReplacementAssignment?.team?.player_2].filter((player): player is Player => Boolean(player));
  const effectiveOutgoingPlayerId = rosterPlayers.some((player) => player.id === outgoingPlayerId)
    ? outgoingPlayerId
    : rosterPlayers[0]?.id ?? "";
  const tournamentRosterPlayerIds = new Set(selectedTournamentAssignments.flatMap((entry) => [entry.player_1_id, entry.player_2_id]));
  const availableReplacementPlayers = players.filter((player) =>
    player.is_active !== false &&
    !tournamentRosterPlayerIds.has(player.id) &&
    !rosterPlayers.some((rosterPlayer) => rosterPlayer.id === player.id)
  );
  const effectiveReplacementPlayerId = availableReplacementPlayers.some((player) => player.id === replacementPlayerId)
    ? replacementPlayerId
    : availableReplacementPlayers[0]?.id ?? "";
  const selectedTournamentMatches = matches
    .filter((item) => item.tournament_id === matchTournamentId)
    .sort(
        (a, b) =>
        (["group", "prequarterfinal", "quarterfinal", "semifinal", "final", "third_place"] as Stage[]).indexOf(a.stage) -
          (["group", "prequarterfinal", "quarterfinal", "semifinal", "final", "third_place"] as Stage[]).indexOf(b.stage) ||
        (a.round_number ?? Number.MAX_SAFE_INTEGER) - (b.round_number ?? Number.MAX_SAFE_INTEGER) ||
        (a.court_number ?? Number.MAX_SAFE_INTEGER) - (b.court_number ?? Number.MAX_SAFE_INTEGER) ||
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  const selectedMatchAssignments = tournamentTeams.filter((item) => item.tournament_id === matchTournamentId);
  const groupFixtureCount = groupNamesForCount(matchTournament?.group_count ?? 1).reduce((total, groupName) => {
    const teamCount = selectedMatchAssignments.filter((entry) => entry.group_name === groupName).length;
    return total + (teamCount < 2 ? 0 : teamCount * (teamCount - 1) / 2);
  }, 0);
  const recommendedMatchesPerCourt = Math.max(1, Math.ceil(groupFixtureCount / Math.max(1, matchTournament?.court_count ?? 1)));
  const activeScheduleRules: CourtScheduleRule[] = Array.from(
    { length: matchTournament?.court_count ?? 0 },
    (_, index) => {
      const courtNumber = index + 1;
      const configured = courtScheduleRules[courtNumber];
      return {
        court_number: courtNumber,
        max_matches: configured?.maxMatches ?? recommendedMatchesPerCourt,
        groups: configured?.groups ?? groupNamesForCount(matchTournament?.group_count ?? 1)
      } as CourtScheduleRule;
    }
  );
  let generatedGroupSchedule: ReturnType<typeof generateRegularGroupSchedule> = [];
  let scheduleGenerationError = "";
  if (matchTournament) {
    try {
      generatedGroupSchedule = generateRegularGroupSchedule(
        selectedMatchAssignments,
        matchTournament.group_count,
        matchTournament.court_count,
        activeScheduleRules
      );
    } catch (error) {
      scheduleGenerationError = error instanceof Error ? error.message : "The selected court rules cannot fit the complete schedule.";
    }
  }
  const existingGroupPairKeys = new Set(
    selectedTournamentMatches
      .filter((match) => match.stage === "group")
      .map((match) => matchPairKey(match.team_1_id, match.team_2_id))
  );
  const missingGeneratedMatches = generatedGroupSchedule.filter(
    (match) => !existingGroupPairKeys.has(matchPairKey(match.team_1_id, match.team_2_id))
  );
  const generatedScheduleByPair = new Map(
    generatedGroupSchedule.map((match) => [matchPairKey(match.team_1_id, match.team_2_id), match])
  );
  const groupMatchesMissingRounds = selectedTournamentMatches.filter(
    (match) =>
      match.stage === "group" &&
      !match.round_number &&
      generatedScheduleByPair.has(matchPairKey(match.team_1_id, match.team_2_id))
  );
  const scheduleRoundCount = Math.max(0, ...generatedGroupSchedule.map((match) => match.round_number));
  const selectedCourtStreams = courtStreams.filter((item) => item.tournament_id === matchTournamentId);
  const scheduleFilterTeams = teams.filter((team) =>
    selectedMatchAssignments.some(
      (entry) =>
        entry.team_id === team.id &&
        (scheduleGroupFilter === "all" || entry.group_name === scheduleGroupFilter)
    )
  );
  const filteredScheduleMatches = selectedTournamentMatches.filter((match) =>
    (
      scheduleRoundFilter === "all" ||
      (scheduleRoundFilter === "unscheduled"
        ? match.stage === "group" && !match.round_number
        : match.stage === "group" && String(match.round_number) === scheduleRoundFilter)
    ) &&
    (scheduleGroupFilter === "all" || match.group_name === scheduleGroupFilter) &&
    (scheduleTeamFilter === "all" || match.team_1_id === scheduleTeamFilter || match.team_2_id === scheduleTeamFilter) &&
    (scheduleCourtFilter === "all" || String(match.court_number ?? "unassigned") === scheduleCourtFilter) &&
    (
      scheduleScoreFilter === "all" ||
      (scheduleScoreFilter === "remaining"
        ? match.team_1_games === null || match.team_2_games === null
        : match.team_1_games !== null && match.team_2_games !== null)
    )
  );
  const filteredScheduleMatchIds = filteredScheduleMatches.map((match) => match.id);
  const allFilteredScheduleMatchesSelected = Boolean(filteredScheduleMatchIds.length) &&
    filteredScheduleMatchIds.every((id) => selectedScheduleMatchIds.includes(id));
  const availableScheduleRounds = Array.from(
    new Set(selectedTournamentMatches.filter((match) => match.stage === "group" && match.round_number).map((match) => match.round_number as number))
  ).sort((a, b) => a - b);
  const scheduleMatchesByRound = Array.from(
    filteredScheduleMatches.reduce((groups, match) => {
      const key = match.stage === "group" ? String(match.round_number ?? "Unscheduled") : "Knockout matches";
      groups.set(key, [...(groups.get(key) ?? []), match]);
      return groups;
    }, new Map<string, Match[]>())
  );

  useEffect(() => {
    if (!matchTournament) return;
    const defaultGroups = groupNamesForCount(matchTournament.group_count);
    setCourtScheduleRules(
      Object.fromEntries(
        Array.from({ length: matchTournament.court_count }, (_, index) => [
          index + 1,
          { maxMatches: recommendedMatchesPerCourt, groups: defaultGroups }
        ])
      )
    );
  }, [groupFixtureCount, matchTournamentId, matchTournament?.court_count, matchTournament?.group_count, recommendedMatchesPerCourt]);

  useEffect(() => {
    setScheduleRoundFilter("all");
    setScheduleGroupFilter("all");
    setScheduleTeamFilter("all");
    setScheduleCourtFilter("all");
    setScheduleScoreFilter("all");
    setSelectedScheduleMatchIds([]);
    setScheduleDrafts({});
    setDraggedMatchId(null);
    setSwapMatchId(null);
    setRoundSwapFrom("");
    setRoundSwapTo("");
  }, [matchTournamentId]);

  useEffect(() => {
    if (!supabase) {
      setCheckingSession(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      await applyAdminSession(data.session);
      setCheckingSession(false);
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void applyAdminSession(session).finally(() => setCheckingSession(false));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function applyAdminSession(session: Session | null) {
    if (!session) {
      setSignedInEmail(null);
      setUnauthorizedEmail(null);
      return false;
    }
    const { data, error } = await supabase!.rpc("is_admin");
    const allowed = !error && data === true;
    setSignedInEmail(allowed ? session.user.email ?? null : null);
    setUnauthorizedEmail(allowed ? null : session.user.email ?? null);
    return allowed;
  }

  useEffect(() => {
    const savedSection = window.sessionStorage.getItem("padel_admin_section");
    if (isAdminSection(savedSection)) setAdminSection(savedSection);
    if (window.sessionStorage.getItem("padel_admin_workspace") === "americano") setAdminWorkspace("americano");
  }, []);

  if (!configured || !supabase) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-5">
        <h1 className="text-2xl font-black text-slate-950">Supabase is not connected</h1>
        <p className="mt-2 text-sm text-slate-700">Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `.env.local`, then restart the app.</p>
      </div>
    );
  }

  async function run(action: () => Promise<void>, successMessage = "Saved. Refreshing data...") {
    setBusy(true);
    setMessage("");
    setMessageType("info");
    try {
      await action();
      setMessageType("success");
      setMessage(successMessage);
      setTimeout(() => {
        window.location.reload();
      }, 700);
    } catch (error) {
      setMessageType("error");
      setMessage(readErrorMessage(error, "Something went wrong."));
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(bucket: string, file?: File | null) {
    if (!file || !file.name || file.size === 0) return null;
    const path = `${crypto.randomUUID()}-${file.name}`;
    const { error } = await supabase!.storage.from(bucket).upload(path, file, { upsert: false });
    if (error) throw error;
    return supabase!.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setMessageType("info");
    try {
      const { data, error } = await supabase!.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const allowed = await applyAdminSession(data.session);
      if (!allowed) throw new Error("This account is not registered as the website administrator.");
      setPassword("");
      setMessageType("success");
      setMessage("You are signed in. You can now add players, teams, tournaments, and results.");
    } catch (error) {
      setSignedInEmail(null);
      setUnauthorizedEmail(null);
      setMessageType("error");
      setMessage(error instanceof Error ? `Login failed: ${error.message}` : "Login failed. Please check your email and password.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase!.auth.signOut();
      if (error) throw error;
      setSignedInEmail(null);
      setMessageType("info");
      setMessage("You are signed out.");
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Could not sign out.");
    } finally {
      setBusy(false);
    }
  }

  async function addPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    if (containsEmoji(name)) {
      setMessageType("error");
      setMessage("Player names cannot contain emojis. Please remove the emoji and try again.");
      return;
    }
    await run(async () => {
      const photo_url = await uploadPhoto("player-photos", form.get("photo") as File);
      const { error } = await supabase!.from("players").insert({ name, photo_url });
      if (error) throw error;
    });
  }

  async function updatePlayerPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const playerId = String(form.get("player_id") ?? "");
    await run(async () => {
      const photo_url = await uploadPhoto("player-photos", form.get("photo") as File);
      if (!photo_url) throw new Error("Please choose a player photo.");
      const { error } = await supabase!.from("players").update({ photo_url }).eq("id", playerId);
      if (error) throw error;
    });
  }

  async function createTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const player1 = players.find((player) => player.id === form.get("player_1_id"));
    const player2 = players.find((player) => player.id === form.get("player_2_id"));
    await run(async () => {
      const team_photo_url = await uploadPhoto("team-photos", form.get("photo") as File);
      const { error } = await supabase!.from("teams").insert({
        player_1_id: form.get("player_1_id"),
        player_2_id: form.get("player_2_id"),
        team_name: form.get("team_name") || `${player1?.name ?? "Player"} / ${player2?.name ?? "Player"}`,
        team_photo_url
      });
      if (error) throw error;
    });
  }

  async function toggleTeamStatus(team: Team) {
    const nextActive = team.is_active === false;
    if (!nextActive && !window.confirm(`Deactivate ${teamLabel(team)}? It will leave the default Teams leaderboard but all history and player statistics will remain.`)) return;
    await run(async () => {
      const { data, error } = await supabase!
        .from("teams")
        .update({ is_active: nextActive })
        .eq("id", team.id)
        .select("id")
        .single();
      if (error) throw error;
      if (!data) throw new Error("The team status was not updated.");
    }, nextActive ? "Team reactivated. Refreshing data..." : "Team deactivated. Its history and player statistics are unchanged.");
  }

  async function createTournament(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.has("auto_knockouts") && form.get("knockout_format")==="direct_semifinal" && Number(form.get("group_count"))===4) {
      setMessageType("error");
      setMessage("For automatic semifinals choose one or two groups. Four groups use pre-quarterfinals.");
      return;
    }
    if (form.get("knockout_format") === "quarterfinal" && Number(form.get("group_count")) !== 2) {
      setMessageType("error");
      setMessage("Quarter-finals require two groups with at least 4 teams in each group.");
      return;
    }
    if (form.get("knockout_format") === "prequarterfinal" && Number(form.get("group_count")) !== 4) {
      setMessageType("error");
      setMessage("Pre-quarter-finals require four groups with at least 4 teams in each group.");
      return;
    }
    await run(async () => {
      const cover_image_url = await uploadPhoto("tournament-photos", form.get("cover") as File);
      const { error } = await supabase!.from("tournaments").insert({
        name: form.get("name"),
        friend_circle: form.get("friend_circle"),
        points_scoring_mode: form.get("points_scoring_mode"),
        group_count: Number(form.get("group_count")),
        court_count: Number(form.get("court_count")),
        group_target_points: Number(form.get("group_target_points")),
        knockout_format: form.get("knockout_format"),
        counts_for_rankings: form.has("counts_for_rankings"),
        auto_knockouts: form.has("auto_knockouts"),
        auto_third_place: form.has("auto_knockouts") && form.has("auto_third_place"),
        prequarterfinal_target_games: Number(form.get("prequarterfinal_target_games")),
        quarterfinal_target_games: Number(form.get("quarterfinal_target_games")),
        semifinal_target_games: Number(form.get("semifinal_target_games")),
        final_target_games: Number(form.get("final_target_games")),
        third_place_target_games: Number(form.get("third_place_target_games")),
        status: form.get("status"),
        public_scoring_enabled: form.get("public_scoring_enabled") === "on",
        start_date: form.get("start_date"),
        cover_image_url
      });
      if (error) throw error;
    });
  }

  async function addTeamToTournament(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const teamIds = form.getAll("team_ids").map(String);
    if (!teamIds.length) {
      setMessageType("error");
      setMessage("Select at least one team.");
      return;
    }
    await run(async () => {
      const { error } = await supabase!.from("tournament_teams").insert(
        teamIds.map((teamId) => ({
          tournament_id: form.get("tournament_id"),
          team_id: teamId,
          group_name: form.get("group_name")
        }))
      );
      if (error) throw error;
    });
  }

  async function replaceTournamentTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const outgoingTeamId = String(form.get("outgoing_team_id") ?? "");
    const replacementTeamId = String(form.get("replacement_team_id") ?? "");
    const outgoingTeam = teams.find((team) => team.id === outgoingTeamId);
    const replacementTeam = teams.find((team) => team.id === replacementTeamId);
    if (!outgoingTeam || !replacementTeam) {
      setMessageType("error");
      setMessage("Select both the withdrawn team and its replacement.");
      return;
    }
    if (!window.confirm(`Replace ${teamLabel(outgoingTeam)} with ${teamLabel(replacementTeam)} in this tournament and every scheduled match?`)) return;

    await run(async () => {
      const { data, error } = await supabase!.rpc("replace_tournament_team", {
        p_tournament_id: teamTournamentId,
        p_outgoing_team_id: outgoingTeamId,
        p_replacement_team_id: replacementTeamId
      });
      if (error) throw error;
      const result = data as { updated_matches?: number; cleared_predictions?: number } | null;
      setMessage(`Team replaced in ${result?.updated_matches ?? 0} matches. ${result?.cleared_predictions ?? 0} withdrawn-team predictions were cleared.`);
    }, "Team and scheduled matches replaced successfully. Refreshing data...");
  }

  async function removeTournamentTeam(teamId: string) {
    const assignment = selectedTournamentAssignments.find((item) => item.team_id === teamId);
    if (!assignment) {
      setMessageType("error");
      setMessage("This team is not part of the selected tournament.");
      return;
    }
    const scheduledMatchCount = matches.filter(
      (match) =>
        match.tournament_id === teamTournamentId &&
        (match.team_1_id === teamId || match.team_2_id === teamId)
    ).length;
    const teamName = teamLabel(assignment.team);
    const warning = scheduledMatchCount
      ? `Remove ${teamName} from this tournament and delete its ${scheduledMatchCount} scheduled ${scheduledMatchCount === 1 ? "match" : "matches"}? The team profile and its history in other tournaments will stay unchanged.`
      : `Remove ${teamName} from this tournament? The team profile and its history in other tournaments will stay unchanged.`;
    if (!window.confirm(warning)) return;

    await run(async () => {
      const { error } = await supabase!.rpc("remove_tournament_team", {
        p_tournament_id: teamTournamentId,
        p_team_id: teamId
      });
      if (error) throw error;
    }, `${teamName} was removed from the tournament. Its scheduled matches were deleted and its registration was marked as withdrawn.`);
  }

  async function replaceTournamentPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const teamId = String(form.get("roster_team_id") ?? "");
    const outgoingId = String(form.get("outgoing_player_id") ?? "");
    const replacementId = String(form.get("replacement_player_id") ?? "");
    const assignment = selectedTournamentAssignments.find((item) => item.team_id === teamId);
    const outgoingPlayer = players.find((player) => player.id === outgoingId);
    const replacementPlayer = players.find((player) => player.id === replacementId);
    if (!assignment || !outgoingPlayer || !replacementPlayer) {
      setMessageType("error");
      setMessage("Select the team, injured player, and replacement player.");
      return;
    }
    if (!window.confirm(`Replace ${outgoingPlayer.name} with ${replacementPlayer.name} for the entire ${teamTournament?.name ?? "tournament"}? Every submitted and upcoming match will use ${replacementPlayer.name}. Scores stay unchanged, while player statistics and ratings are recalculated.`)) return;

    await run(async () => {
      const { data, error } = await supabase!.rpc("replace_tournament_player", {
        p_tournament_id: teamTournamentId,
        p_team_id: teamId,
        p_outgoing_player_id: outgoingId,
        p_replacement_player_id: replacementId
      });
      if (error) throw error;
      const result = data as { updated_matches?: number; recalculated_completed_matches?: number } | null;
      setMessage(`${replacementPlayer.name} replaced ${outgoingPlayer.name} across ${result?.updated_matches ?? 0} tournament matches. ${result?.recalculated_completed_matches ?? 0} submitted matches were included in the statistics and rating rebuild.`);
    }, "Player replaced across the entire tournament. Scores and schedule were preserved; statistics and ratings were recalculated.");
  }

  async function updateTournamentSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const groupCount = Number(form.get("group_count"));
    const courtCount = Number(form.get("court_count"));
    const groupTargetPoints = Number(form.get("group_target_points"));
    const prequarterfinalTargetGames = Number(form.get("prequarterfinal_target_games"));
    const quarterfinalTargetGames = Number(form.get("quarterfinal_target_games"));
    const semifinalTargetGames = Number(form.get("semifinal_target_games"));
    const finalTargetGames = Number(form.get("final_target_games"));
    const thirdPlaceTargetGames = Number(form.get("third_place_target_games"));
    const knockoutFormat = String(form.get("knockout_format"));
    if (form.has("auto_knockouts") && knockoutFormat==="direct_semifinal" && groupCount===4) {
      setMessageType("error");
      setMessage("For automatic semifinals choose one or two groups. Four groups use pre-quarterfinals.");
      return;
    }
    if (!Number.isInteger(courtCount) || courtCount < 1 || courtCount > 20) {
      setMessageType("error");
      setMessage("Enter a number of courts between 1 and 20.");
      return;
    }
    if (knockoutFormat === "quarterfinal" && groupCount !== 2) {
      setMessageType("error");
      setMessage("Quarter-finals require two groups with at least 4 teams in each group.");
      return;
    }
    if (knockoutFormat === "prequarterfinal" && groupCount !== 4) {
      setMessageType("error");
      setMessage("Pre-quarter-finals require four groups with at least 4 teams in each group.");
      return;
    }
    if (!Number.isInteger(groupTargetPoints) || groupTargetPoints < 1 || groupTargetPoints > 100) {
      setMessageType("error");
      setMessage("Enter a group points target between 1 and 100.");
      return;
    }
    if ([prequarterfinalTargetGames, quarterfinalTargetGames, semifinalTargetGames, finalTargetGames, thirdPlaceTargetGames].some((value) => !Number.isInteger(value) || value < 1 || value > 10)) {
      setMessageType("error");
      setMessage("Each knockout games target must be between 1 and 10.");
      return;
    }
    await run(async () => {
      const { error } = await supabase!
        .from("tournaments")
        .update({
          group_count: groupCount,
          court_count: courtCount,
          points_scoring_mode: form.get("points_scoring_mode"),
          group_target_points: groupTargetPoints,
          knockout_format: knockoutFormat,
          auto_knockouts: form.has("auto_knockouts"),
          auto_third_place: form.has("auto_knockouts") && form.has("auto_third_place"),
          prequarterfinal_target_games: prequarterfinalTargetGames,
          quarterfinal_target_games: quarterfinalTargetGames,
          semifinal_target_games: semifinalTargetGames,
          final_target_games: finalTargetGames,
          third_place_target_games: thirdPlaceTargetGames,
          status: form.get("status"),
          public_scoring_enabled: form.get("public_scoring_enabled") === "on"
        })
        .eq("id", teamTournamentId);
      if (error) throw error;

      if (groupCount === 1) {
        const { error: assignmentError } = await supabase!
          .from("tournament_teams")
          .update({ group_name: "A" })
          .eq("tournament_id", teamTournamentId);
        if (assignmentError) throw assignmentError;
      }

      if (courtCount !== teamTournament?.court_count || groupCount !== teamTournament?.group_count) {
        const normalizedAssignments = tournamentTeams
          .filter((entry) => entry.tournament_id === teamTournamentId)
          .map((entry) => groupCount === 1 ? { ...entry, group_name: "A" as const } : entry);
        const regeneratedSchedule = generateRegularGroupSchedule(
          normalizedAssignments,
          groupCount as 1 | 2 | 4,
          courtCount
        );
        const regeneratedByPair = new Map(
          regeneratedSchedule.map((match) => [matchPairKey(match.team_1_id, match.team_2_id), match])
        );
        const tournamentMatches = matches.filter((match) => match.tournament_id === teamTournamentId);
        const extraGroupMatches = tournamentMatches.filter(
          (match) => match.stage === "group" && !regeneratedByPair.has(matchPairKey(match.team_1_id, match.team_2_id))
        );
        const generatedRoundCount = Math.max(0, ...regeneratedSchedule.map((match) => match.round_number));
        const updates = await Promise.all(
          tournamentMatches.map((match, index) => {
            const generated = match.stage === "group"
              ? regeneratedByPair.get(matchPairKey(match.team_1_id, match.team_2_id))
              : undefined;
            const extraIndex = extraGroupMatches.findIndex((item) => item.id === match.id);
            const values = generated
              ? {
                  group_name: generated.group_name,
                  round_number: generated.round_number,
                  court_number: generated.court_number
                }
              : match.stage === "group" && extraIndex >= 0
                ? {
                    round_number: generatedRoundCount + Math.floor(extraIndex / courtCount) + 1,
                    court_number: (extraIndex % courtCount) + 1
                  }
                : {
                    round_number: match.round_number,
                    court_number: (index % courtCount) + 1
                  };
            return supabase!
              .from("matches")
              .update(values)
              .eq("id", match.id);
          })
        );
        const courtError = updates.find((result) => result.error)?.error;
        if (courtError) throw courtError;
      }
    });
  }

  async function changeTournamentTeamGroup(assignmentId: string, groupName: string) {
    await run(async () => {
      const { error } = await supabase!
        .from("tournament_teams")
        .update({ group_name: groupName })
        .eq("id", assignmentId);
      if (error) throw error;
    });
  }

  async function addMatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(async () => {
      const { error } = await supabase!.from("matches").insert({
        tournament_id: form.get("tournament_id"),
        team_1_id: form.get("team_1_id"),
        team_2_id: form.get("team_2_id"),
        stage: form.get("stage"),
        group_name: form.get("stage") === "group" ? form.get("group_name") : null,
        round_number: form.get("stage") === "group" || form.get("stage") === "prequarterfinal" || form.get("stage") === "quarterfinal" || form.get("stage") === "semifinal"
          ? Number(form.get("round_number"))
          : null,
        court_number: Number(form.get("court_number"))
      });
      if (error) throw error;
    });
  }

  async function generateGroupSchedule() {
    if (!matchTournament) {
      setMessageType("error");
      setMessage("Select a tournament first.");
      return;
    }
    if (scheduleGenerationError) {
      setMessageType("error");
      setMessage(scheduleGenerationError);
      return;
    }
    const requiredGroups = groupNamesForCount(matchTournament.group_count);
    const incompleteGroup = requiredGroups.find(
      (groupName) => selectedMatchAssignments.filter((entry) => entry.group_name === groupName).length < 2
    );
    if (incompleteGroup) {
      setMessageType("error");
      setMessage(`Group ${incompleteGroup} needs at least two teams before its schedule can be generated.`);
      return;
    }
    if (!missingGeneratedMatches.length && !groupMatchesMissingRounds.length) {
      setMessageType("success");
      setMessage("The complete group schedule already exists. You can amend courts, delete matches, or add matches manually below.");
      return;
    }

    await run(async () => {
      if (groupMatchesMissingRounds.length) {
        const updates = await Promise.all(
          groupMatchesMissingRounds.map((match) => {
            const generated = generatedScheduleByPair.get(matchPairKey(match.team_1_id, match.team_2_id))!;
            return supabase!
              .from("matches")
              .update({
                group_name: generated.group_name,
                round_number: generated.round_number,
                court_number: generated.court_number
              })
              .eq("id", match.id);
          })
        );
        const updateError = updates.find((result) => result.error)?.error;
        if (updateError) throw updateError;
      }
      if (missingGeneratedMatches.length) {
        const { error } = await supabase!.from("matches").insert(
          missingGeneratedMatches.map((match) => ({
            tournament_id: matchTournament.id,
            team_1_id: match.team_1_id,
            team_2_id: match.team_2_id,
            stage: "group",
            group_name: match.group_name,
            round_number: match.round_number,
            court_number: match.court_number
          }))
        );
        if (error) throw error;
      }
    });
  }

  async function applyCourtPlanToExistingSchedule() {
    if (!matchTournament || scheduleGenerationError || !generatedGroupSchedule.length) return;
    const existingGeneratedMatches = selectedTournamentMatches.filter(
      (match) => match.stage === "group" && generatedScheduleByPair.has(matchPairKey(match.team_1_id, match.team_2_id))
    );
    if (!existingGeneratedMatches.length) {
      setMessageType("error");
      setMessage("Generate the group matches first, then apply the court plan.");
      return;
    }
    const confirmed = window.confirm(
      `Reassign the round and court for ${existingGeneratedMatches.length} group matches? Existing scores will be preserved.`
    );
    if (!confirmed) return;
    await run(async () => {
      const updates = await Promise.all(
        existingGeneratedMatches.map((match) => {
          const generated = generatedScheduleByPair.get(matchPairKey(match.team_1_id, match.team_2_id))!;
          return supabase!.from("matches").update({
            group_name: generated.group_name,
            round_number: generated.round_number,
            court_number: generated.court_number
          }).eq("id", match.id);
        })
      );
      const error = updates.find((result) => result.error)?.error;
      if (error) throw error;
    });
  }

  async function changeMatchCourt(matchId: string, courtNumber: number) {
    await run(async () => {
      const { error } = await supabase!.from("matches").update({ court_number: courtNumber }).eq("id", matchId);
      if (error) throw error;
    });
  }

  async function changeMatchRound(matchId: string, roundNumber: number) {
    await run(async () => {
      const { error } = await supabase!.from("matches").update({ round_number: roundNumber }).eq("id", matchId);
      if (error) throw error;
    });
  }

  function updateCourtScheduleRule(courtNumber: number, values: Partial<{ maxMatches: number; groups: GroupName[] }>) {
    setCourtScheduleRules((current) => ({
      ...current,
      [courtNumber]: {
        maxMatches: values.maxMatches ?? current[courtNumber]?.maxMatches ?? recommendedMatchesPerCourt,
        groups: values.groups ?? current[courtNumber]?.groups ?? groupNamesForCount(matchTournament?.group_count ?? 1)
      }
    }));
  }

  function toggleCourtGroup(courtNumber: number, groupName: GroupName) {
    const currentGroups = courtScheduleRules[courtNumber]?.groups ?? groupNamesForCount(matchTournament?.group_count ?? 1);
    const groups = currentGroups.includes(groupName)
      ? currentGroups.filter((item) => item !== groupName)
      : [...currentGroups, groupName];
    updateCourtScheduleRule(courtNumber, { groups });
  }

  function updateScheduleDraft(match: Match, values: Partial<{ roundNumber: number; courtNumber: number }>) {
    setScheduleDrafts((current) => ({
      ...current,
      [match.id]: {
        roundNumber: values.roundNumber ?? current[match.id]?.roundNumber ?? match.round_number ?? 1,
        courtNumber: values.courtNumber ?? current[match.id]?.courtNumber ?? match.court_number ?? 1
      }
    }));
  }

  async function saveMatchSchedule(match: Match) {
    const draft = scheduleDrafts[match.id] ?? {
      roundNumber: match.round_number ?? 1,
      courtNumber: match.court_number ?? 1
    };
    if (match.stage === "group") {
      if (draft.roundNumber !== match.round_number) {
        await moveMatchToRound(match, draft.roundNumber, draft.courtNumber);
        return;
      }
      const roundMatches = selectedTournamentMatches.filter(
        (item) => item.id !== match.id && item.stage === "group" && item.round_number === draft.roundNumber
      );
      const occupiedSlot = roundMatches.find((item) => item.court_number === draft.courtNumber);
      if (occupiedSlot) {
        await swapMatchSlots(match.id, occupiedSlot.id);
        return;
      }
      if (roundMatches.some((item) => [item.team_1_id, item.team_2_id].some((teamId) => teamId === match.team_1_id || teamId === match.team_2_id))) {
        setMessageType("error");
        setMessage(`One of these teams already has another match in Round ${draft.roundNumber}.`);
        return;
      }
    }
    await run(async () => {
      const { data, error } = await supabase!
        .from("matches")
        .update({
          round_number: match.stage === "group" ? draft.roundNumber : null,
          court_number: draft.courtNumber
        })
        .eq("id", match.id)
        .select("id")
        .single();
      if (error) throw error;
      if (!data) throw new Error("The match was not updated. Please sign in again and retry.");
      setScheduleDrafts((current) => {
        const next = { ...current };
        delete next[match.id];
        return next;
      });
    });
  }

  async function moveMatchToRound(match: Match, targetRound: number, preferredCourt: number) {
    const sourceRound = match.round_number;
    if (!sourceRound || sourceRound === targetRound || !matchTournament) return;
    const courtCount = matchTournament.court_count;
    const sourceGroupMatches = selectedTournamentMatches.filter(
      (item) => item.stage === "group" && item.group_name === match.group_name && item.round_number === sourceRound
    );
    const targetGroupMatches = selectedTournamentMatches.filter(
      (item) => item.stage === "group" && item.group_name === match.group_name && item.round_number === targetRound
    );
    const componentMatchIds = new Set<string>([match.id]);
    const componentTeamIds = new Set<string>([match.team_1_id, match.team_2_id]);
    let expanded = true;
    while (expanded) {
      expanded = false;
      [...sourceGroupMatches, ...targetGroupMatches].forEach((item) => {
        if (
          !componentMatchIds.has(item.id) &&
          (componentTeamIds.has(item.team_1_id) || componentTeamIds.has(item.team_2_id))
        ) {
          componentMatchIds.add(item.id);
          componentTeamIds.add(item.team_1_id);
          componentTeamIds.add(item.team_2_id);
          expanded = true;
        }
      });
    }

    const movingFromSource = sourceGroupMatches.filter((item) => componentMatchIds.has(item.id));
    const movingFromTarget = targetGroupMatches.filter((item) => componentMatchIds.has(item.id));
    const sourceRoundMatches = selectedTournamentMatches.filter(
      (item) => item.stage === "group" && item.round_number === sourceRound
    );
    const targetRoundMatches = selectedTournamentMatches.filter(
      (item) => item.stage === "group" && item.round_number === targetRound
    );
    const sourceFinal = [
      ...sourceRoundMatches.filter((item) => !movingFromSource.some((moving) => moving.id === item.id)),
      ...movingFromTarget
    ];
    const targetFinal = [
      ...targetRoundMatches.filter((item) => !movingFromTarget.some((moving) => moving.id === item.id)),
      ...movingFromSource
    ];
    const hasDuplicateTeam = (roundMatches: Match[]) => {
      const teamIds = roundMatches.flatMap((item) => [item.team_1_id, item.team_2_id]);
      return teamIds.length !== new Set(teamIds).size;
    };
    if (hasDuplicateTeam(sourceFinal) || hasDuplicateTeam(targetFinal)) {
      setMessageType("error");
      setMessage("The website could not repair this move without scheduling a team twice. Choose another destination round.");
      return;
    }
    if (sourceFinal.length > courtCount || targetFinal.length > courtCount) {
      setMessageType("error");
      setMessage("This move needs more simultaneous courts than the tournament has. Choose another round or court.");
      return;
    }

    function assignCourts(roundMatches: Match[], preferredMatchId?: string, preferredCourtNumber?: number) {
      const assignments = new Map<string, number>();
      const usedCourts = new Set<number>();
      const orderedMatches = preferredMatchId
        ? [...roundMatches].sort((a, b) => Number(b.id === preferredMatchId) - Number(a.id === preferredMatchId))
        : roundMatches;
      orderedMatches.forEach((item) => {
        const requestedCourt = item.id === preferredMatchId ? preferredCourtNumber : item.court_number;
        const requestedIsAvailable = Boolean(
          requestedCourt &&
          requestedCourt >= 1 &&
          requestedCourt <= courtCount &&
          !usedCourts.has(requestedCourt)
        );
        const courtNumber = requestedIsAvailable
          ? requestedCourt!
          : Array.from({ length: courtCount }, (_, index) => index + 1).find((court) => !usedCourts.has(court));
        if (!courtNumber) throw new Error("No free court is available for the repaired schedule.");
        assignments.set(item.id, courtNumber);
        usedCourts.add(courtNumber);
      });
      return assignments;
    }

    const sourceCourts = assignCourts(sourceFinal);
    const targetCourts = assignCourts(targetFinal, match.id, preferredCourt);
    const desiredSchedule = new Map<string, { roundNumber: number; courtNumber: number }>();
    sourceFinal.forEach((item) => desiredSchedule.set(item.id, { roundNumber: sourceRound, courtNumber: sourceCourts.get(item.id)! }));
    targetFinal.forEach((item) => desiredSchedule.set(item.id, { roundNumber: targetRound, courtNumber: targetCourts.get(item.id)! }));
    const changedMatches = [...sourceRoundMatches, ...targetRoundMatches].filter((item) => {
      const desired = desiredSchedule.get(item.id);
      return desired && (desired.roundNumber !== item.round_number || desired.courtNumber !== item.court_number);
    });
    if (changedMatches.length > 1) {
      const confirmed = window.confirm(
        `Move this match to Round ${targetRound}? The website must adjust ${changedMatches.length - 1} connected matches to prevent duplicate teams. Scores will not change.`
      );
      if (!confirmed) return;
    }

    await run(async () => {
      const updates = await Promise.all(
        changedMatches.map((item) => {
          const desired = desiredSchedule.get(item.id)!;
          return supabase!.from("matches").update({
            round_number: desired.roundNumber,
            court_number: desired.courtNumber
          }).eq("id", item.id).select("id");
        })
      );
      const error = updates.find((result) => result.error)?.error;
      if (error) throw error;
      if (updates.some((result) => !result.data?.length)) {
        throw new Error("Some matches were not updated. Please sign in again and retry.");
      }
      setScheduleDrafts((current) => {
        const next = { ...current };
        delete next[match.id];
        return next;
      });
    }, `Match moved to Round ${targetRound}. ${Math.max(0, changedMatches.length - 1)} connected matches were adjusted to keep every team conflict-free. Refreshing data...`);
  }

  function toggleScheduleMatchSelection(matchId: string) {
    setSelectedScheduleMatchIds((current) =>
      current.includes(matchId) ? current.filter((id) => id !== matchId) : [...current, matchId]
    );
  }

  async function deleteSelectedMatches() {
    if (!selectedScheduleMatchIds.length) return;
    const confirmed = window.confirm(
      `Delete ${selectedScheduleMatchIds.length} selected matches? Any scores entered for them will also be removed from the standings.`
    );
    if (!confirmed) return;
    await run(async () => {
      const { error } = await supabase!.from("matches").delete().in("id", selectedScheduleMatchIds);
      if (error) throw error;
      setSelectedScheduleMatchIds([]);
    });
  }

  async function swapMatchSlots(firstMatchId: string, secondMatchId: string) {
    if (firstMatchId === secondMatchId) return;
    const firstMatch = selectedTournamentMatches.find((match) => match.id === firstMatchId);
    const secondMatch = selectedTournamentMatches.find((match) => match.id === secondMatchId);
    if (!firstMatch || !secondMatch) return;
    if (firstMatch.stage !== "group" || secondMatch.stage !== "group") {
      setMessageType("error");
      setMessage("Only group matches can be swapped on the round schedule.");
      return;
    }
    const excludedIds = new Set([firstMatch.id, secondMatch.id]);
    const causesTeamConflict = (match: Match, targetRound: number | null) =>
      selectedTournamentMatches.some(
        (item) =>
          !excludedIds.has(item.id) &&
          item.stage === "group" &&
          item.round_number === targetRound &&
          [item.team_1_id, item.team_2_id].some((teamId) => teamId === match.team_1_id || teamId === match.team_2_id)
      );
    if (causesTeamConflict(firstMatch, secondMatch.round_number) || causesTeamConflict(secondMatch, firstMatch.round_number)) {
      setMessageType("error");
      setMessage("These two match slots cannot be swapped directly because one team would play twice. Change the selected match's Round dropdown and click Update to let the website repair the connected conflicts automatically.");
      setDraggedMatchId(null);
      return;
    }
    await run(async () => {
      const updates = await Promise.all([
        supabase!.from("matches").update({
          round_number: secondMatch.round_number,
          court_number: secondMatch.court_number
        }).eq("id", firstMatch.id),
        supabase!.from("matches").update({
          round_number: firstMatch.round_number,
          court_number: firstMatch.court_number
        }).eq("id", secondMatch.id)
      ]);
      const error = updates.find((result) => result.error)?.error;
      if (error) throw error;
      setSwapMatchId(null);
      setDraggedMatchId(null);
    });
  }

  function chooseMatchToSwap(matchId: string) {
    if (!swapMatchId) {
      setSwapMatchId(matchId);
      setMessageType("info");
      setMessage("First match selected. Choose Swap on the second match to exchange their round and court.");
      return;
    }
    void swapMatchSlots(swapMatchId, matchId);
  }

  async function swapCompleteRounds() {
    const firstRound = Number(roundSwapFrom);
    const secondRound = Number(roundSwapTo);
    if (!firstRound || !secondRound || firstRound === secondRound) {
      setMessageType("error");
      setMessage("Choose two different rounds to swap.");
      return;
    }
    const firstRoundMatches = selectedTournamentMatches.filter(
      (match) => match.stage === "group" && match.round_number === firstRound
    );
    const secondRoundMatches = selectedTournamentMatches.filter(
      (match) => match.stage === "group" && match.round_number === secondRound
    );
    if (!firstRoundMatches.length || !secondRoundMatches.length) {
      setMessageType("error");
      setMessage("Both selected rounds must contain at least one group match.");
      return;
    }
    const confirmed = window.confirm(
      `Swap every match in Round ${firstRound} with Round ${secondRound}? Court numbers and scores will remain unchanged.`
    );
    if (!confirmed) return;
    await run(async () => {
      const updates = await Promise.all([
        ...firstRoundMatches.map((match) =>
          supabase!.from("matches").update({ round_number: secondRound }).eq("id", match.id).select("id")
        ),
        ...secondRoundMatches.map((match) =>
          supabase!.from("matches").update({ round_number: firstRound }).eq("id", match.id).select("id")
        )
      ]);
      const error = updates.find((result) => result.error)?.error;
      if (error) throw error;
      if (updates.some((result) => !result.data?.length)) {
        throw new Error("Some matches were not updated. Please sign in again and retry.");
      }
      setRoundSwapFrom("");
      setRoundSwapTo("");
    });
  }

  async function deleteMatch(match: Match) {
    const confirmed = window.confirm(
      `Delete ${teamLabel(match.team_1)} vs ${teamLabel(match.team_2)}? This will also remove its score from the standings.`
    );
    if (!confirmed) return;

    await run(async () => {
      const { error } = await supabase!.from("matches").delete().eq("id", match.id);
      if (error) throw error;
    });
  }

  async function saveCourtStreams(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!matchTournament) {
      setMessageType("error");
      setMessage("Select a tournament first.");
      return;
    }

    const form = new FormData(event.currentTarget);
    const rows = Array.from({ length: matchTournament.court_count }, (_, index) => {
      const courtNumber = index + 1;
      return {
        tournament_id: matchTournament.id,
        court_number: courtNumber,
        youtube_url: String(form.get(`court_stream_${courtNumber}`) ?? "").trim()
      };
    });

    for (const row of rows.filter((item) => item.youtube_url)) {
      try {
        const url = new URL(row.youtube_url);
        const youtubeHost =
          url.hostname === "youtu.be" ||
          url.hostname === "youtube.com" ||
          url.hostname.endsWith(".youtube.com");
        if (!youtubeHost) throw new Error();
      } catch {
        setMessageType("error");
        setMessage(`Court ${row.court_number} needs a valid YouTube link.`);
        return;
      }
    }

    await run(async () => {
      const links = rows.filter((item) => item.youtube_url);
      if (links.length) {
        const { error } = await supabase!
          .from("tournament_court_streams")
          .upsert(links, { onConflict: "tournament_id,court_number" });
        if (error) throw error;
      }

      const emptyCourts = rows.filter((item) => !item.youtube_url).map((item) => item.court_number);
      if (emptyCourts.length) {
        const { error } = await supabase!
          .from("tournament_court_streams")
          .delete()
          .eq("tournament_id", matchTournament.id)
          .in("court_number", emptyCourts);
        if (error) throw error;
      }
    });
  }

  async function saveResult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const match = matches.find((item) => item.id === form.get("match_id"));
    const team1 = Number(form.get("team_1_games"));
    const team2 = Number(form.get("team_2_games"));
    const tournament = tournaments.find((item) => item.id === match?.tournament_id);
    const targetGames = match ? getTargetGamesForStage(tournament, match.stage) : 3;
    const endedDueToTime = form.get("ended_due_to_time") === "true";
    const result = validateScore(
      team1,
      team2,
      targetGames,
      match?.stage ?? "group",
      endedDueToTime,
      selectedResultTournament?.points_scoring_mode ?? "fixed_total"
    );
    const decidingPointWinnerId = emptyToNull(form.get("deciding_point_winner_team_id"));
    if (!match || !result.valid) {
      const isTimedFinishScore =
        Boolean(match) &&
        match?.stage !== "group" &&
        Math.max(team1, team2) === targetGames &&
        Math.min(team1, team2) === targetGames - 1;
      const unit = match?.stage === "group" ? "points" : "games";
      setMessageType("error");
      setMessage(
        match?.stage === "group"
          ? selectedResultTournament?.points_scoring_mode === "race_to"
            ? `One team must reach ${targetGames} points and the other score must be lower.`
            : `The two team scores must total ${targetGames} points. Example: ${Math.ceil(targetGames / 2)}-${Math.floor(targetGames / 2)}.`
          : isTimedFinishScore
            ? `Choose "Closed at ${targetGames} because court time ended" to accept ${team1}-${team2}, or continue the extra game to ${targetGames + 1}.`
          : `Finish at ${targetGames} ${unit}. After ${targetGames - 1}-${targetGames - 1}, continue until one team reaches ${targetGames + 1}.`
      );
      return;
    }
    const tiedGroupScore = match.stage === "group" && team1 === team2;
    if (
      tiedGroupScore &&
      decidingPointWinnerId !== match.team_1_id &&
      decidingPointWinnerId !== match.team_2_id
    ) {
      setMessageType("error");
      setMessage("Select the team that won the Golden point.");
      return;
    }
    await run(async () => {
      const { error } = await supabase!.from("matches").update({
        team_1_games: team1,
        team_2_games: team2,
        winner_team_id: tiedGroupScore
          ? decidingPointWinnerId
          : result.winnerSide === "team_1"
            ? match.team_1_id
            : result.winnerSide === "team_2"
              ? match.team_2_id
              : null,
        deciding_point_winner_team_id: tiedGroupScore ? decidingPointWinnerId : null,
        ended_due_to_time: match.stage === "group" ? false : endedDueToTime,
        played_at: new Date().toISOString()
      }).eq("id", match.id);
      if (error) throw error;
    });
  }

  async function createOpeningKnockoutFromStandings() {
    await run(async () => {
      if (!knockoutTournamentId) throw new Error("Select a tournament first.");
      if (!knockoutTournament) throw new Error("Tournament not found.");
      const tournamentTeamsForSelection = tournamentTeams.filter(
        (item) => item.tournament_id === knockoutTournamentId
      );
      const tournamentTeamIdsForSelection = new Set(tournamentTeamsForSelection.map((item) => item.team_id));
      const tournamentTeamsList = teams.filter((team) => tournamentTeamIdsForSelection.has(team.id));
      const groupMatches = matches.filter(
        (match) => match.tournament_id === knockoutTournamentId && match.stage === "group"
      );
      const existingOpeningRound = matches.filter(
        (match) => match.tournament_id === knockoutTournamentId && (["prequarterfinal", "quarterfinal", "semifinal"] as Stage[]).includes(match.stage)
      );
      if (existingOpeningRound.length) throw new Error("Knockout matches already exist for this tournament.");
      if (
        !groupMatches.length ||
        groupMatches.some((match) => match.team_1_games === null || match.team_2_games === null)
      ) {
        throw new Error("Finish all group match scores before creating the knockout round.");
      }

      const selectedTournament = knockoutTournament;

      if (selectedTournament.knockout_format === "prequarterfinal") {
        if (selectedTournament.group_count !== 4) throw new Error("Pre-quarter-finals require four groups. Change Group setup to Four groups first.");
        const standings = Object.fromEntries(groupNamesForCount(4).map((groupName) => {
          const teamIds = new Set(tournamentTeamsForSelection.filter((item) => item.group_name === groupName).map((item) => item.team_id));
          const groupTeams = teams.filter((team) => teamIds.has(team.id));
          const relevantMatches = groupMatches.filter((match) => teamIds.has(match.team_1_id) && teamIds.has(match.team_2_id));
          if (groupTeams.length < 4 || !relevantMatches.length) throw new Error(`Group ${groupName} needs at least 4 teams and completed group matches.`);
          return [groupName, calculateGroupStandings(groupTeams, relevantMatches).slice(0, 4).map((row) => row.team)];
        })) as Record<GroupName, Team[]>;
        const prequarterPairs = [
          [standings.A[0], standings.B[3]], [standings.A[1], standings.B[2]],
          [standings.A[2], standings.B[1]], [standings.A[3], standings.B[0]],
          [standings.C[0], standings.D[3]], [standings.C[1], standings.D[2]],
          [standings.C[2], standings.D[1]], [standings.C[3], standings.D[0]]
        ];
        const { error } = await supabase!.from("matches").insert(prequarterPairs.map(([team1, team2], index) => ({
          tournament_id: knockoutTournamentId,
          team_1_id: team1.id,
          team_2_id: team2.id,
          stage: "prequarterfinal",
          round_number: index + 1,
          court_number: index % selectedTournament.court_count + 1
        })));
        if (error) throw error;
        return;
      }

      if (selectedTournament.group_count === 2) {
        const groupATeamIds = new Set(
          tournamentTeamsForSelection.filter((item) => item.group_name === "A").map((item) => item.team_id)
        );
        const groupBTeamIds = new Set(
          tournamentTeamsForSelection.filter((item) => item.group_name === "B").map((item) => item.team_id)
        );
        const groupATeams = teams.filter((team) => groupATeamIds.has(team.id));
        const groupBTeams = teams.filter((team) => groupBTeamIds.has(team.id));
        const groupAMatches = groupMatches.filter(
          (match) => groupATeamIds.has(match.team_1_id) && groupATeamIds.has(match.team_2_id)
        );
        const groupBMatches = groupMatches.filter(
          (match) => groupBTeamIds.has(match.team_1_id) && groupBTeamIds.has(match.team_2_id)
        );

        if (!groupAMatches.length || !groupBMatches.length) {
          throw new Error("Both Group A and Group B need completed group matches before creating the knockout round.");
        }

        const qualifierCount = selectedTournament.knockout_format === "quarterfinal" ? 4 : 2;
        if (groupATeams.length < qualifierCount || groupBTeams.length < qualifierCount) {
          throw new Error(`${selectedTournament.knockout_format === "quarterfinal" ? "Quarter-finals" : "Direct semifinals"} need at least ${qualifierCount} teams in both groups.`);
        }
        const groupAStandings = calculateGroupStandings(groupATeams, groupAMatches).slice(0, qualifierCount);
        const groupBStandings = calculateGroupStandings(groupBTeams, groupBMatches).slice(0, qualifierCount);

        if (selectedTournament.knockout_format === "quarterfinal") {
          const quarterfinalPairs = [
            [groupAStandings[0].team, groupBStandings[3].team],
            [groupAStandings[1].team, groupBStandings[2].team],
            [groupAStandings[2].team, groupBStandings[1].team],
            [groupAStandings[3].team, groupBStandings[0].team]
          ];
          const { error } = await supabase!.from("matches").insert(
            quarterfinalPairs.map(([team1, team2], index) => ({
              tournament_id: knockoutTournamentId,
              team_1_id: team1.id,
              team_2_id: team2.id,
              stage: "quarterfinal",
              round_number: index + 1,
              court_number: index % selectedTournament.court_count + 1
            }))
          );
          if (error) throw error;
          return;
        }

        const semifinalPairs = [
          [groupAStandings[0].team, groupBStandings[1].team],
          [groupAStandings[1].team, groupBStandings[0].team]
        ];
        const { error } = await supabase!.from("matches").insert(
          semifinalPairs.map(([team1, team2], index) => ({
            tournament_id: knockoutTournamentId,
            team_1_id: team1.id,
            team_2_id: team2.id,
            stage: "semifinal",
            round_number: index + 1,
            court_number: index % selectedTournament.court_count + 1
          }))
        );
        if (error) throw error;
        return;
      } else {
        if (selectedTournament.knockout_format === "quarterfinal") {
          throw new Error("Quarter-finals require two groups. Change Group setup to Two groups first.");
        }
        const topFour = calculateGroupStandings(tournamentTeamsList, groupMatches).slice(0, 4);
        if (topFour.length < 4) throw new Error("Could not find 4 ranked teams from the group standings.");
        const semifinalPairs = [[topFour[0].team, topFour[3].team], [topFour[1].team, topFour[2].team]];
        const { error } = await supabase!.from("matches").insert(
          semifinalPairs.map(([team1, team2], index) => ({
            tournament_id: knockoutTournamentId,
            team_1_id: team1.id,
            team_2_id: team2.id,
            stage: "semifinal",
            round_number: index + 1,
            court_number: index % selectedTournament.court_count + 1
          }))
        );
        if (error) throw error;
      }
    });
  }

  async function createQuarterfinalsFromPrequarterfinals() {
    await run(async () => {
      if (!knockoutTournamentId) throw new Error("Select a tournament first.");
      const prequarterfinals = matches
        .filter((match) => match.tournament_id === knockoutTournamentId && match.stage === "prequarterfinal")
        .sort((a, b) => (a.round_number ?? 99) - (b.round_number ?? 99));
      if (matches.some((match) => match.tournament_id === knockoutTournamentId && match.stage === "quarterfinal")) throw new Error("Quarter-finals already exist for this tournament.");
      if (prequarterfinals.length !== 8 || prequarterfinals.some((match) => !match.winner_team_id)) throw new Error("Enter all eight pre-quarter-final scores before creating the quarter-finals.");
      const pqf = prequarterfinals;
      const pairs = [[pqf[0], pqf[5]], [pqf[1], pqf[4]], [pqf[2], pqf[7]], [pqf[3], pqf[6]]];
      const courtCount = knockoutTournament?.court_count ?? 1;
      const { error } = await supabase!.from("matches").insert(pairs.map(([first, second], index) => ({
        tournament_id: knockoutTournamentId,
        team_1_id: first.winner_team_id,
        team_2_id: second.winner_team_id,
        stage: "quarterfinal",
        round_number: index + 1,
        court_number: index % courtCount + 1
      })));
      if (error) throw error;
    });
  }

  async function createSemifinalsFromQuarterfinals() {
    await run(async () => {
      if (!knockoutTournamentId) throw new Error("Select a tournament first.");
      const quarterfinals = matches
        .filter((match) => match.tournament_id === knockoutTournamentId && match.stage === "quarterfinal")
        .sort((a, b) => (a.round_number ?? 99) - (b.round_number ?? 99) || new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      const existingSemifinals = matches.filter(
        (match) => match.tournament_id === knockoutTournamentId && match.stage === "semifinal"
      );
      if (existingSemifinals.length) throw new Error("Semifinals already exist for this tournament.");
      if (quarterfinals.length !== 4 || quarterfinals.some((match) => !match.winner_team_id)) {
        throw new Error("Enter all four quarter-final scores before creating the semifinals.");
      }
      const [q1, q2, q3, q4] = quarterfinals;
      const semifinalPairs = knockoutTournament?.knockout_format === "prequarterfinal"
        ? [[q1.winner_team_id!, q2.winner_team_id!], [q3.winner_team_id!, q4.winner_team_id!]]
        : [[q1.winner_team_id!, q3.winner_team_id!], [q2.winner_team_id!, q4.winner_team_id!]];
      const courtCount = knockoutTournament?.court_count ?? 1;
      const { error } = await supabase!.from("matches").insert(
        semifinalPairs.map(([team1Id, team2Id], index) => ({
          tournament_id: knockoutTournamentId,
          team_1_id: team1Id,
          team_2_id: team2Id,
          stage: "semifinal",
          round_number: index + 1,
          court_number: index % courtCount + 1
        }))
      );
      if (error) throw error;
    });
  }

  async function createFinalFromSemifinals() {
    await run(async () => {
      const semifinals = matches.filter(
        (match) => match.tournament_id === knockoutTournamentId && match.stage === "semifinal"
      );
      const existingFinal = matches.find(
        (match) => match.tournament_id === knockoutTournamentId && match.stage === "final"
      );

      if (!knockoutTournamentId) throw new Error("Select a tournament first.");
      if (existingFinal) throw new Error("A final match already exists for this tournament.");
      if (semifinals.length !== 2 || semifinals.some((match) => !match.winner_team_id)) {
        throw new Error("Enter both semifinal scores before creating the final.");
      }

      const { error } = await supabase!.from("matches").insert({
        tournament_id: knockoutTournamentId,
        team_1_id: semifinals[0].winner_team_id,
        team_2_id: semifinals[1].winner_team_id,
        stage: "final",
        court_number: 1
      });
      if (error) throw error;
    });
  }

  async function createThirdPlaceFromSemifinals() {
    await run(async () => {
      const semifinals = matches.filter(
        (match) => match.tournament_id === knockoutTournamentId && match.stage === "semifinal"
      );
      const existingThirdPlace = matches.find(
        (match) => match.tournament_id === knockoutTournamentId && match.stage === "third_place"
      );
      const selectedTournament = tournaments.find((item) => item.id === knockoutTournamentId);

      if (!knockoutTournamentId) throw new Error("Select a tournament first.");
      if (existingThirdPlace) throw new Error("A third-place match already exists for this tournament.");
      if (semifinals.length !== 2 || semifinals.some((match) => !match.winner_team_id)) {
        throw new Error("Enter both semifinal scores before creating the third-place match.");
      }

      const semifinalLosers = semifinals.map((match) =>
        match.winner_team_id === match.team_1_id ? match.team_2_id : match.team_1_id
      );

      const { error } = await supabase!.from("matches").insert({
        tournament_id: knockoutTournamentId,
        team_1_id: semifinalLosers[0],
        team_2_id: semifinalLosers[1],
        stage: "third_place",
        court_number: selectedTournament?.court_count && selectedTournament.court_count > 1 ? 2 : 1
      });
      if (error) throw error;
    });
  }

  async function closeTournamentFromFinal() {
    await run(async () => {
      const final = matches.find(
        (match) => match.tournament_id === knockoutTournamentId && match.stage === "final"
      );
      const thirdPlace = matches.find(
        (match) => match.tournament_id === knockoutTournamentId && match.stage === "third_place"
      );

      if (!knockoutTournamentId) throw new Error("Select a tournament first.");
      if (!final || !final.winner_team_id) throw new Error("Enter the final score before closing the tournament.");
      if (thirdPlace && !thirdPlace.winner_team_id) {
        throw new Error("Enter the third-place score before closing, or remove that match if you are not using it.");
      }

      const runnerUpTeamId = final.winner_team_id === final.team_1_id ? final.team_2_id : final.team_1_id;
      const { error } = await supabase!.from("tournaments").update({
        champion_team_id: final.winner_team_id,
        runner_up_team_id: runnerUpTeamId,
        third_place_team_id: thirdPlace?.winner_team_id ?? null,
        status: "completed",
        end_date: new Date().toISOString().slice(0, 10)
      }).eq("id", knockoutTournamentId);
      if (error) throw error;
    });
  }

  async function closeTournament(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(async () => {
      const { error } = await supabase!.from("tournaments").update({
        champion_team_id: emptyToNull(form.get("champion_team_id")),
        runner_up_team_id: emptyToNull(form.get("runner_up_team_id")),
        third_place_team_id: emptyToNull(form.get("third_place_team_id")),
        status: form.get("status"),
        end_date: form.get("status") === "completed" ? new Date().toISOString().slice(0, 10) : null
      }).eq("id", form.get("tournament_id"));
      if (error) throw error;
    });
  }

  async function clearTournamentScores() {
    const tournament = tournaments.find((item) => item.id === resultTournamentId);
    if (!tournament) {
      setMessageType("error");
      setMessage("Select a tournament first.");
      return;
    }

    const confirmed = window.confirm(
      `Reset ${tournament.name}? Group matches will be kept with blank scores. All pre-quarter-final, quarter-final, semifinal, final, and third-place matches will be deleted so they can be created again from fresh standings.`
    );
    if (!confirmed) return;

    await run(async () => {
      const { error: groupMatchError } = await supabase!
        .from("matches")
        .update({
          team_1_games: null,
          team_2_games: null,
          winner_team_id: null,
          deciding_point_winner_team_id: null,
          ended_due_to_time: false,
          submitted_by: null,
          submitted_at: null,
          played_at: null
        })
        .eq("tournament_id", tournament.id)
        .eq("stage", "group");
      if (groupMatchError) throw groupMatchError;

      const { error: knockoutMatchError } = await supabase!
        .from("matches")
        .delete()
        .eq("tournament_id", tournament.id)
        .neq("stage", "group");
      if (knockoutMatchError) throw knockoutMatchError;

      const { error: tournamentError } = await supabase!
        .from("tournaments")
        .update({
          champion_team_id: null,
          runner_up_team_id: null,
          third_place_team_id: null,
          status: tournament.status === "completed" ? "active" : tournament.status,
          end_date: null
        })
        .eq("id", tournament.id);
      if (tournamentError) throw tournamentError;
    });
  }

  return (
    <div className="ops space-y-5">
      <section className="court-panel rounded-lg px-5 py-4 text-white">
        <p className="text-[10px] font-black uppercase text-limeball">PPC operations</p>
        <h1 className="mt-0.5 text-2xl font-black">Admin control room</h1>
        <p className="mt-1 text-xs font-semibold text-slate-300">Manage people, competitions, schedules and results from one workspace.</p>
      </section>

      {signedInEmail ? (
        <section className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 shadow-sm md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-black text-emerald-900">Signed in successfully</p>
            <p className="text-sm text-emerald-800">{signedInEmail}</p>
          </div>
          <button type="button" className="btn-secondary" onClick={signOut} disabled={busy}>
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </section>
      ) : (
        <form onSubmit={signIn} className="sport-card grid gap-3 p-4 md:grid-cols-[1fr_1fr_auto]">
          <input className="field" type="email" placeholder="Admin email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <input className="field" type="password" placeholder="Password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          <button className="btn-primary" disabled={busy}>
            <LogIn className="h-4 w-4" /> {busy ? "Checking..." : "Sign in"}
          </button>
        </form>
      )}

      {message ? <p className={messageClass(messageType)}>{message}</p> : null}

      {!signedInEmail ? (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-bold text-amber-950">
            {checkingSession
              ? "Checking login status..."
              : unauthorizedEmail
                ? `${unauthorizedEmail} is signed in as a participant, not an Admin.`
                : "Please sign in before editing tournament data."}
          </p>
          <p className="mt-1 text-sm text-amber-800">If login fails, the message above will tell you why.</p>
        </section>
      ) : null}

      {signedInEmail ? (
        <>
          <div className="ops-switch grid grid-cols-2 gap-2 rounded-lg bg-ink p-2 shadow-sm">
            <button type="button" className={adminWorkspace === "regular" ? "btn-primary" : "btn-secondary border-transparent bg-white/10 text-white hover:bg-white/20"} onClick={() => { setAdminWorkspace("regular"); window.sessionStorage.setItem("padel_admin_workspace", "regular"); }}>Regular Tournament</button>
            <button type="button" className={adminWorkspace === "americano" ? "btn-primary" : "btn-secondary border-transparent bg-white/10 text-white hover:bg-white/20"} onClick={() => { setAdminWorkspace("americano"); window.sessionStorage.setItem("padel_admin_workspace", "americano"); }}>Americano</button>
          </div>

          {adminWorkspace === "regular" && <div className="ops-counts">
           <div>Players<b>{players.length}</b></div><div>Teams<b>{teams.length}</b></div><div>Tournaments<b>{allTournaments.length}</b></div>
          </div>}
          <div className={adminWorkspace === "regular" ? "admin-section-nav" : "hidden"}>
            {ADMIN_SECTIONS.map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                className={`admin-section-tab ${adminSection === value ? "is-active" : ""}`}
                onClick={() => {
                  setAdminSection(value);
                  window.sessionStorage.setItem("padel_admin_section", value);
                }}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div
            className={
              adminWorkspace === "regular"
                ? `grid gap-5 ${adminSection === "results" || adminSection === "manage" ? "grid-cols-1" : "lg:grid-cols-2"}`
                : "hidden"
            }
          >
        {adminSection === "manage" ? <ManageDirectory teams={teams} players={players} /> : null}
        {adminSection === "accounts" ? <PlayerAccountAdmin /> : null}
        {adminSection === "ratings" ? <RatingCalibrationAdmin players={players} /> : null}
        {adminSection === "awards" ? <AwardAdminPanel players={players} /> : null}
        {adminSection === "registrations" ? <RegistrationAdminPanel tournaments={allTournaments.filter((item) => item.tournament_format !== "singles_americano")} teams={teams} /> : null}
        {adminSection === "people" ? (
          <>
        <PlayerProfileAdmin players={players} />
        <Panel title="Add player">
          <form onSubmit={addPlayer} className="space-y-3">
            <input className="field" name="name" placeholder="Player name" required />
            <FileField name="photo" label="Player photo" />
            <button className="btn-primary" disabled={busy}><Plus className="h-4 w-4" /> Add player</button>
          </form>
        </Panel>

        <Panel title="Update player photo">
          <form onSubmit={updatePlayerPhoto} className="space-y-3">
            <PlayerPicker name="player_id" label="Player" players={players} />
            <FileField name="photo" label="New player photo" required />
            <button className="btn-primary" disabled={busy}><Upload className="h-4 w-4" /> Update photo</button>
          </form>
        </Panel>

        <Panel title="Create team">
          <form onSubmit={createTeam} className="space-y-3">
            <PlayerPicker name="player_1_id" label="Player 1" players={players} />
            <PlayerPicker name="player_2_id" label="Player 2" players={players} />
            <input className="field" name="team_name" placeholder="Team name (optional)" />
            <FileField name="photo" label="Team photo" />
            <button className="btn-primary" disabled={busy}><Plus className="h-4 w-4" /> Create team</button>
          </form>
        </Panel>

        <Panel title="Manage team status">
          <p className="mb-3 text-xs font-semibold text-slate-500">Inactive teams disappear from the default Teams leaderboard. They remain stored in tournament history, and both players keep all individual statistics.</p>
          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200">
            {[...teams].sort((a, b) => teamLabel(a).localeCompare(teamLabel(b))).map((team) => {
              const active = team.is_active !== false;
              return (
                <div key={team.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black text-slate-950">{teamLabel(team)}</p>
                    <p className={`text-xs font-bold ${active ? "text-emerald-700" : "text-slate-500"}`}>{active ? "Active" : "Inactive"}</p>
                  </div>
                  <button
                    type="button"
                    className={active ? "btn-secondary shrink-0 text-rose-700" : "btn-primary shrink-0"}
                    disabled={busy}
                    onClick={() => void toggleTeamStatus(team)}
                  >
                    {active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    {active ? "Deactivate" : "Reactivate"}
                  </button>
                </div>
              );
            })}
          </div>
        </Panel>
          </>
        ) : null}

        {adminSection === "tournament" ? (
          <>
        <Panel title="Create tournament">
          <form onSubmit={createTournament} className="space-y-3">
            <input className="field" name="name" placeholder="Tournament name" required />
            <Select name="friend_circle" label="Friend circle" options={FRIEND_CIRCLES.filter((circle) => circle.value !== "overall").map((circle) => [circle.value, circle.label])} />
            <Select name="group_count" label="Group setup" options={[["1", "One group"], ["2", "Two groups (A and B)"], ["4", "Four groups (A, B, C and D)"]]} />
            <Select name="points_scoring_mode" label="Group points scoring rule" options={[["race_to", "Race to target (example: 20-19)"], ["fixed_total", "Fixed combined total (example: 12-8 = 20)"]]} />
            <Select name="knockout_format" label="Knockout format" options={[["direct_semifinal", "Direct semifinals"], ["quarterfinal", "Quarter-finals then semifinals"], ["prequarterfinal", "Pre-quarter-finals, quarter-finals, then semifinals"]]} />
            <ProgressionOptions />
            <NumberField name="court_count" label="Number of courts" defaultValue={4} max={20} />
            <input className="field" name="start_date" type="date" required />
            <div className="grid grid-cols-2 gap-3">
              <NumberField name="group_target_points" label="Group points target" defaultValue={15} max={100} />
              <NumberField name="prequarterfinal_target_games" label="Pre-quarter-final games target" defaultValue={6} max={10} />
              <NumberField name="quarterfinal_target_games" label="Quarter-final games target" defaultValue={6} max={10} />
              <NumberField name="semifinal_target_games" label="Semifinal games target" defaultValue={6} max={10} />
              <NumberField name="final_target_games" label="Final games target" defaultValue={6} max={10} />
              <NumberField name="third_place_target_games" label="Third-place games target" defaultValue={6} max={10} />
            </div>
            <p className="text-xs font-semibold text-slate-500">
              Group matches use points. Knockout matches extend by two games if both teams reach the selected target.
            </p>
            <Select name="status" label="Status" options={[["upcoming", "Upcoming"], ["active", "Active"], ["completed", "Completed"]]} />
            <PublicScoringToggle />
            <RankingToggle />
            <FileField name="cover" label="Cover image" />
            <button className="btn-primary" disabled={busy}><Plus className="h-4 w-4" /> Create tournament</button>
          </form>
        </Panel>

        <Panel title="Add team to tournament">
          <div className="mb-4 space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
            <Select
              name="selected_tournament"
              label="Tournament"
              value={teamTournamentId}
              onChange={setTeamTournamentId}
              options={tournaments.map((tournament) => [tournament.id, tournament.name])}
            />
            <form onSubmit={updateTournamentSetup} className="grid gap-2 sm:grid-cols-2">
              <div>
                <Select
                  key={`group-setup-${teamTournamentId}`}
                  name="group_count"
                  label="Group setup"
                  defaultValue={String(teamTournament?.group_count ?? 1)}
                  options={[["1", "One group"], ["2", "Two groups (A and B)"], ["4", "Four groups (A, B, C and D)"]]}
                />
              </div>
              <div>
                <NumberField
                  key={`courts-setup-${teamTournamentId}`}
                  name="court_count"
                  label="Number of courts"
                  defaultValue={teamTournament?.court_count ?? 1}
                  max={20}
                />
              </div>
              <div>
                <Select
                  key={`knockout-setup-${teamTournamentId}`}
                  name="knockout_format"
                  label="Knockout format"
                  defaultValue={teamTournament?.knockout_format ?? "direct_semifinal"}
                  options={[["direct_semifinal", "Direct semifinals"], ["quarterfinal", "Quarter-finals then semifinals"], ["prequarterfinal", "Pre-quarter-finals, quarter-finals, then semifinals"]]}
                />
              </div>
              {teamTournament?.tournament_format==="regular" && <ProgressionOptions key={teamTournament.id} event={teamTournament} />}
              <div>
                <NumberField key={`group-target-${teamTournamentId}`} name="group_target_points" label="Group points target" defaultValue={teamTournament?.group_target_points ?? 15} max={100} />
              </div>
              <div>
                <NumberField key={`prequarterfinal-target-${teamTournamentId}`} name="prequarterfinal_target_games" label="Pre-quarter-final games target" defaultValue={teamTournament?.prequarterfinal_target_games ?? 6} max={10} />
                <NumberField key={`quarterfinal-target-${teamTournamentId}`} name="quarterfinal_target_games" label="Quarter-final games target" defaultValue={teamTournament?.quarterfinal_target_games ?? 6} max={10} />
              </div>
              <div>
                <NumberField key={`semifinal-target-${teamTournamentId}`} name="semifinal_target_games" label="Semifinal games target" defaultValue={teamTournament?.semifinal_target_games ?? 6} max={10} />
              </div>
              <div>
                <NumberField key={`final-target-${teamTournamentId}`} name="final_target_games" label="Final games target" defaultValue={teamTournament?.final_target_games ?? 6} max={10} />
              </div>
              <div>
                <NumberField key={`third-place-target-${teamTournamentId}`} name="third_place_target_games" label="Third-place games target" defaultValue={teamTournament?.third_place_target_games ?? 6} max={10} />
              </div>
              <div>
                <Select
                  key={`scoring-setup-${teamTournamentId}`}
                  name="points_scoring_mode"
                  label="Group scoring"
                  defaultValue={teamTournament?.points_scoring_mode ?? "fixed_total"}
                  options={[["race_to", "Race to target"], ["fixed_total", "Fixed combined total"]]}
                />
              </div>
              <div>
                <Select
                  key={`status-setup-${teamTournamentId}`}
                  name="status"
                  label="Tournament status"
                  defaultValue={teamTournament?.status ?? "upcoming"}
                  options={[["upcoming", "Upcoming"], ["active", "Active"], ["completed", "Completed"]]}
                />
              </div>
              <div className="sm:col-span-2">
                <p className="mb-2 text-sm font-bold">{teamTournament?.counts_for_rankings === false ? "Unranked · Results only" : "Ranked · Counts toward ratings and rankings"}</p>
                <PublicScoringToggle
                  key={`public-scoring-${teamTournamentId}`}
                  defaultChecked={teamTournament?.public_scoring_enabled === true}
                />
              </div>
              <button className="btn-secondary shrink-0 sm:col-span-2" disabled={busy}>
                <Save className="h-4 w-4" /> Save setup
              </button>
            </form>
            <p className="text-xs font-semibold text-slate-500">
              Changing the number of courts redistributes existing matches evenly. Changing scoring targets affects this tournament only and does not alter saved scores.
            </p>
          </div>
          <form onSubmit={addTeamToTournament} className="space-y-3">
            <input type="hidden" name="tournament_id" value={teamTournamentId} />
            <Select
              name="group_name"
              label="Group"
              options={groupNamesForCount(teamTournament?.group_count ?? 1).map((groupName) => [groupName, `Group ${groupName}`])}
            />
            <fieldset>
              <legend className="mb-2 text-xs font-black uppercase text-slate-500">Select teams</legend>
              <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-2">
                {teams.filter((team) => !selectedTournamentAssignments.some((entry) => entry.team_id === team.id)).map((team) => (
                  <label key={team.id} className="flex cursor-pointer items-center gap-3 rounded-md bg-white p-3 text-sm shadow-sm">
                    <input className="h-4 w-4 accent-emerald-600" type="checkbox" name="team_ids" value={team.id} />
                    <span className="min-w-0 truncate font-bold text-slate-900">{teamLabel(team)}</span>
                  </label>
                ))}
                {teams.length === selectedTournamentAssignments.length ? (
                  <p className="p-3 text-sm font-semibold text-slate-500">All available teams are already in this tournament.</p>
                ) : null}
              </div>
            </fieldset>
            <button className="btn-primary" disabled={busy}><Plus className="h-4 w-4" /> Add selected teams</button>
          </form>
          {selectedTournamentAssignments.length ? (
            <form onSubmit={replaceTournamentTeam} className="mt-5 space-y-3 border-t border-slate-200 pt-4">
              <div>
                <h3 className="text-sm font-black text-slate-950">Replace a withdrawn team</h3>
                <p className="mt-1 text-xs font-semibold text-slate-500">The replacement keeps the same group, rounds and courts. This is allowed only while the tournament is Upcoming and before the withdrawn team has a submitted result.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  name="outgoing_team_id"
                  label="Withdrawn team"
                  options={selectedTournamentAssignments.map((entry) => [entry.team_id, teamLabel(entry.team)])}
                />
                <Select
                  name="replacement_team_id"
                  label="Replacement team"
                  options={teams
                    .filter((team) => team.is_active !== false && !selectedTournamentAssignments.some((entry) => entry.team_id === team.id))
                    .map((team) => [team.id, teamLabel(team)])}
                />
              </div>
              <button
                className="btn-secondary"
                disabled={busy || !teams.some((team) => team.is_active !== false && !selectedTournamentAssignments.some((entry) => entry.team_id === team.id))}
              >
                <ArrowLeftRight className="h-4 w-4" /> Replace team in schedule
              </button>
            </form>
          ) : null}
          {selectedTournamentAssignments.length ? (
            <form onSubmit={replaceTournamentPlayer} className="mt-5 space-y-3 border-t border-slate-200 pt-4">
              <div>
                <h3 className="text-sm font-black text-slate-950">Replace one player during a tournament</h3>
                <p className="mt-1 text-xs font-semibold text-slate-500">The replacement applies to every match in this active tournament, including submitted results. Scores and schedule remain intact; player statistics and ratings are recalculated.</p>
              </div>
              <Select
                name="roster_team_id"
                label="Tournament team"
                value={effectivePlayerReplacementTeamId}
                onChange={(teamId) => {
                  const nextAssignment = selectedTournamentAssignments.find((item) => item.team_id === teamId);
                  setPlayerReplacementTeamId(teamId);
                  setOutgoingPlayerId(nextAssignment?.player_1_id ?? "");
                  setReplacementPlayerId("");
                }}
                options={selectedTournamentAssignments.map((entry) => [entry.team_id, teamLabel(entry.team)])}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <PlayerPicker name="outgoing_player_id" label="Player leaving" players={rosterPlayers} value={effectiveOutgoingPlayerId} onChange={setOutgoingPlayerId} />
                <PlayerPicker name="replacement_player_id" label="Replacement player" players={availableReplacementPlayers} value={effectiveReplacementPlayerId} onChange={setReplacementPlayerId} placeholder="Choose replacement" />
              </div>
              <button className="btn-secondary" disabled={busy || teamTournament?.status === "completed" || !availableReplacementPlayers.length}>
                <ArrowLeftRight className="h-4 w-4" /> Replace player in entire tournament
              </button>
              {teamTournament?.status === "completed" ? <p className="text-xs font-bold text-amber-700">Completed tournaments are locked.</p> : null}
            </form>
          ) : null}
          <div className="mt-5 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-black text-slate-950">Teams already added</h3>
            <div className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200">
              {selectedTournamentAssignments.length ? selectedTournamentAssignments.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <span className="min-w-0"><span className="block truncate font-bold text-slate-900">{teamLabel(entry.team)}</span><span className="block truncate text-xs font-semibold text-slate-500">{entry.team?.player_1?.name ?? "Player"} / {entry.team?.player_2?.name ?? "Player"}</span></span>
                  <div className="flex shrink-0 items-center gap-2">
                    {(teamTournament?.group_count ?? 1) > 1 ? (
                      <select
                        className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-black text-slate-700"
                        value={entry.group_name}
                        disabled={busy}
                        onChange={(event) => void changeTournamentTeamGroup(entry.id, event.target.value)}
                        aria-label={`Change group for ${teamLabel(entry.team)}`}
                      >
                        {groupNamesForCount(teamTournament?.group_count ?? 1).map((groupName) => <option key={groupName} value={groupName}>Group {groupName}</option>)}
                      </select>
                    ) : (
                      <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-xs font-black text-slate-600">
                        Group A
                      </span>
                    )}
                    <button
                      type="button"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                      disabled={busy || teamTournament?.status === "completed"}
                      onClick={() => void removeTournamentTeam(entry.team_id)}
                      aria-label={`Remove ${teamLabel(entry.team)} from tournament`}
                      title={teamTournament?.status === "completed" ? "Completed tournaments are locked" : "Remove team from tournament"}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )) : (
                <p className="p-3 text-sm font-semibold text-slate-500">No teams added to this tournament yet.</p>
              )}
            </div>
          </div>
        </Panel>
          </>
        ) : null}

        {adminSection === "schedule" ? (
          <>
        <section className="sport-card p-4 min-w-0 lg:col-span-full">
          <Select name="excel_tournament" label="Schedule tournament" value={matchTournamentId}
            options={[["","Select a tournament"],...tournaments.map(t=>[t.id,t.name+" · "+t.start_date])]}
            onChange={id=>{setMatchTournamentId(id);setMatchGroup("A")}}/>
          {matchTournament && <ScheduleExcel key={matchTournament.id} event={matchTournament} suggested={generatedGroupSchedule} busy={busy}/>}
        </section>
        <Panel title="Court YouTube streams">
          <div className="space-y-3">
            <Select
              name="stream_tournament_id"
              label="Tournament"
              value={matchTournamentId}
              onChange={(value) => {
                setMatchTournamentId(value);
                setMatchGroup("A");
              }}
              options={tournaments.map((tournament) => [tournament.id, tournament.name])}
            />
            <form key={`court-streams-${matchTournamentId}`} onSubmit={saveCourtStreams} className="space-y-3">
              {Array.from({ length: matchTournament?.court_count ?? 0 }, (_, index) => {
                const courtNumber = index + 1;
                const existingUrl = selectedCourtStreams.find((stream) => stream.court_number === courtNumber)?.youtube_url ?? "";
                return (
                  <label key={`court-stream-${courtNumber}`} className="block">
                    <span className="mb-1 flex items-center gap-1 text-xs font-black uppercase text-slate-500">
                      <Youtube className="h-4 w-4 text-red-600" /> Court {courtNumber} YouTube link
                    </span>
                    <input
                      className="field"
                      name={`court_stream_${courtNumber}`}
                      type="url"
                      defaultValue={existingUrl}
                      placeholder="https://www.youtube.com/watch?v=..."
                    />
                  </label>
                );
              })}
              <button className="btn-primary" disabled={busy || !matchTournament}>
                <Save className="h-4 w-4" /> Save court links
              </button>
            </form>
            <p className="text-xs font-semibold text-slate-500">
              Paste each stream once. Matches automatically use the link matching their court number.
            </p>
          </div>
        </Panel>

        <Panel title="Generate group schedule">
          <div className="space-y-4">
            <Select
              name="generator_tournament_id"
              label="Tournament"
              value={matchTournamentId}
              onChange={(value) => {
                setMatchTournamentId(value);
                setMatchGroup("A");
              }}
              options={tournaments.map((tournament) => [tournament.id, tournament.name])}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              {groupNamesForCount(matchTournament?.group_count ?? 1).map((groupName) => {
                const teamCount = selectedMatchAssignments.filter((entry) => entry.group_name === groupName).length;
                const fixtureCount = teamCount < 2 ? 0 : teamCount * (teamCount - 1) / 2;
                return (
                  <div key={groupName} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-black uppercase text-slate-500">Group {groupName}</p>
                    <p className="mt-1 text-sm font-black text-slate-950">{teamCount} teams | {fixtureCount} matches</p>
                  </div>
                );
              })}
            </div>
            <div>
              <p className="field-label">Court schedule rules</p>
              <div className="mt-2 overflow-hidden rounded-md border border-slate-200">
                {activeScheduleRules.map((rule) => {
                  const scheduledCount = generatedGroupSchedule.filter((match) => match.court_number === rule.court_number).length;
                  return (
                    <div key={rule.court_number} className="grid gap-3 border-b border-slate-100 p-3 last:border-b-0 sm:grid-cols-[90px_1fr_1.25fr] sm:items-center">
                      <p className="font-black text-ink">Court {rule.court_number}</p>
                      <label>
                        <span className="mb-1 block text-xs font-black uppercase text-slate-500">Maximum matches</span>
                        <input
                          className="field"
                          type="number"
                          min={1}
                          max={200}
                          value={rule.max_matches}
                          onChange={(event) => updateCourtScheduleRule(rule.court_number, { maxMatches: Math.max(1, Number(event.target.value)) })}
                        />
                      </label>
                      <div>
                        <span className="mb-1 block text-xs font-black uppercase text-slate-500">Allowed groups</span>
                        <div className="flex flex-wrap gap-3">
                          {groupNamesForCount(matchTournament?.group_count ?? 1).map((groupName) => (
                            <label key={`${rule.court_number}-${groupName}`} className="flex items-center gap-2 text-sm font-bold text-slate-700">
                              <input
                                type="checkbox"
                                checked={rule.groups.includes(groupName)}
                                onChange={() => toggleCourtGroup(rule.court_number, groupName)}
                              />
                              Group {groupName}
                            </label>
                          ))}
                        </div>
                        <p className="mt-1 text-xs font-semibold text-slate-500">Planned: {scheduledCount} of {rule.max_matches}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className={scheduleGenerationError ? "rounded-md bg-red-50 p-3 text-sm font-bold text-red-700" : "rounded-md bg-limeball/25 p-3 text-sm font-bold text-ink"}>
              {scheduleGenerationError
                ? scheduleGenerationError
                : missingGeneratedMatches.length
                ? `${missingGeneratedMatches.length} missing matches will be added across ${scheduleRoundCount} rounds. Existing scores will not be changed.`
                : groupMatchesMissingRounds.length
                  ? `${groupMatchesMissingRounds.length} existing matches will receive their round numbers.`
                : generatedGroupSchedule.length
                  ? "The complete round-robin schedule already exists."
                  : "Add at least two teams to each group before generating matches."}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                className="btn-primary w-full"
                onClick={() => void generateGroupSchedule()}
                disabled={busy || !matchTournament || !generatedGroupSchedule.length || Boolean(scheduleGenerationError)}
              >
                <Sparkles className="h-4 w-4" /> Generate missing matches
              </button>
              <button
                type="button"
                className="btn-secondary w-full"
                onClick={() => void applyCourtPlanToExistingSchedule()}
                disabled={busy || !matchTournament || !generatedGroupSchedule.length || Boolean(scheduleGenerationError)}
              >
                <RotateCcw className="h-4 w-4" /> Apply plan to existing schedule
              </button>
            </div>
            <p className="text-xs font-semibold text-slate-500">
              Set how many matches each court can hold and which groups may use it. Every team still plays every other team in its own group once.
            </p>
          </div>
        </Panel>

        <Panel title="Add match">
          <form onSubmit={addMatch} className="space-y-3">
            <Select
              name="tournament_id"
              label="Tournament"
              value={matchTournamentId}
              onChange={(value) => {
                setMatchTournamentId(value);
                setMatchGroup("A");
              }}
              options={tournaments.map((tournament) => [tournament.id, tournament.name])}
            />
            <Select
              name="stage"
              label="Stage"
              value={matchStage}
              onChange={(value) => setMatchStage(value as Stage)}
              options={(["group", "prequarterfinal", "quarterfinal", "semifinal", "final", "third_place"] as Stage[]).map((stage) => [stage, stage.replace("_", " ")])}
            />
            {matchStage === "group" ? (
              <div className="grid grid-cols-2 gap-3">
                <Select
                  name="group_name"
                  label="Group"
                  value={matchGroup}
                  onChange={setMatchGroup}
                  options={groupNamesForCount(matchTournament?.group_count ?? 1).map((groupName) => [groupName, `Group ${groupName}`])}
                />
                <NumberField name="round_number" label="Round" defaultValue={Math.max(1, scheduleRoundCount + 1)} max={200} />
              </div>
            ) : null}
            {matchStage === "prequarterfinal" || matchStage === "quarterfinal" || matchStage === "semifinal" ? (
              <NumberField
                name="round_number"
                label={matchStage === "prequarterfinal" ? "Pre-quarter-final number (PQF1-PQF8)" : matchStage === "quarterfinal" ? "Quarter-final number (Q1-Q4)" : "Semifinal number (SF1-SF2)"}
                defaultValue={1}
                max={matchStage === "prequarterfinal" ? 8 : matchStage === "quarterfinal" ? 4 : 2}
              />
            ) : null}
            <Select
              name="court_number"
              label="Court"
              options={Array.from({ length: matchTournament?.court_count ?? 1 }, (_, index) => [
                String(index + 1),
                `Court ${index + 1}`
              ])}
            />
            <Select name="team_1_id" label="Team 1" options={teams.filter((team) => tournamentTeamIds.has(team.id)).map((team) => [team.id, teamLabel(team)])} />
            <Select name="team_2_id" label="Team 2" options={teams.filter((team) => tournamentTeamIds.has(team.id)).map((team) => [team.id, teamLabel(team)])} />
            <button className="btn-primary" disabled={busy}><Plus className="h-4 w-4" /> Add match</button>
          </form>
          <div className="mt-5 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-950">Matches already created</h3>
                <p className="text-xs font-semibold text-slate-500">Drag one group match onto another to swap their round and court.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {swapMatchId ? (
                  <button type="button" className="btn-secondary" onClick={() => setSwapMatchId(null)}>
                    Cancel swap
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn-secondary text-red-700"
                  onClick={() => void deleteSelectedMatches()}
                  disabled={busy || !selectedScheduleMatchIds.length}
                >
                  <Trash2 className="h-4 w-4" /> Delete selected ({selectedScheduleMatchIds.length})
                </button>
              </div>
            </div>

            {message ? (
              <div className={messageType === "error" ? "mt-3 rounded-md bg-red-50 p-3 text-sm font-bold text-red-700" : messageType === "success" ? "mt-3 rounded-md bg-emerald-50 p-3 text-sm font-bold text-emerald-700" : "mt-3 rounded-md bg-slate-100 p-3 text-sm font-bold text-slate-700"}>
                {message}
              </div>
            ) : null}

            <div className="mt-3 rounded-md border border-court/20 bg-court/5 p-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black text-ink">Swap complete rounds</p>
                  <p className="text-xs font-semibold text-slate-600">Moves every match between two rounds. Courts and saved scores stay unchanged.</p>
                </div>
                <label className="block lg:w-40">
                  <span className="field-label">First round</span>
                  <select className="field" value={roundSwapFrom} onChange={(event) => setRoundSwapFrom(event.target.value)}>
                    <option value="">Choose round</option>
                    {availableScheduleRounds.map((round) => <option key={`swap-from-${round}`} value={String(round)}>Round {round}</option>)}
                  </select>
                </label>
                <ArrowLeftRight className="hidden h-5 w-5 shrink-0 text-court lg:block" />
                <label className="block lg:w-40">
                  <span className="field-label">Second round</span>
                  <select className="field" value={roundSwapTo} onChange={(event) => setRoundSwapTo(event.target.value)}>
                    <option value="">Choose round</option>
                    {availableScheduleRounds.map((round) => <option key={`swap-to-${round}`} value={String(round)}>Round {round}</option>)}
                  </select>
                </label>
                <button type="button" className="btn-primary lg:mb-0.5" onClick={() => void swapCompleteRounds()} disabled={busy || !roundSwapFrom || !roundSwapTo || roundSwapFrom === roundSwapTo}>
                  <ArrowLeftRight className="h-4 w-4" /> Swap rounds
                </button>
              </div>
            </div>

            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex items-center gap-2 text-xs font-black uppercase text-slate-500">
                <Filter className="h-4 w-4" /> Filter created matches
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <select className="field" value={scheduleRoundFilter} onChange={(event) => setScheduleRoundFilter(event.target.value)}>
                  <option value="all">All rounds</option>
                  {availableScheduleRounds.map((round) => <option key={`filter-round-${round}`} value={String(round)}>Round {round}</option>)}
                  <option value="unscheduled">Unscheduled</option>
                </select>
                <select
                  className="field"
                  value={scheduleGroupFilter}
                  onChange={(event) => {
                    const groupName = event.target.value;
                    setScheduleGroupFilter(groupName);
                    if (
                      scheduleTeamFilter !== "all" &&
                      groupName !== "all" &&
                      !selectedMatchAssignments.some(
                        (entry) => entry.group_name === groupName && entry.team_id === scheduleTeamFilter
                      )
                    ) {
                      setScheduleTeamFilter("all");
                    }
                  }}
                >
                  <option value="all">All groups and stages</option>
                  {groupNamesForCount(matchTournament?.group_count ?? 1).map((groupName) => <option key={groupName} value={groupName}>Group {groupName}</option>)}
                </select>
                <select className="field" value={scheduleTeamFilter} onChange={(event) => setScheduleTeamFilter(event.target.value)}>
                  <option value="all">All teams</option>
                  {scheduleFilterTeams.map((team) => <option key={`filter-team-${team.id}`} value={team.id}>{teamLabel(team)}</option>)}
                </select>
                <select className="field" value={scheduleCourtFilter} onChange={(event) => setScheduleCourtFilter(event.target.value)}>
                  <option value="all">All courts</option>
                  {Array.from({ length: matchTournament?.court_count ?? 0 }, (_, index) => <option key={`filter-court-${index + 1}`} value={String(index + 1)}>Court {index + 1}</option>)}
                  <option value="unassigned">Unassigned court</option>
                </select>
                <select className="field" value={scheduleScoreFilter} onChange={(event) => setScheduleScoreFilter(event.target.value)}>
                  <option value="all">All matches</option>
                  <option value="remaining">Scores not entered</option>
                  <option value="completed">Scores entered</option>
                </select>
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={allFilteredScheduleMatchesSelected}
                  onChange={() => setSelectedScheduleMatchIds((current) =>
                    allFilteredScheduleMatchesSelected
                      ? current.filter((id) => !filteredScheduleMatchIds.includes(id))
                      : Array.from(new Set([...current, ...filteredScheduleMatchIds]))
                  )}
                />
                Select all {filteredScheduleMatchIds.length} visible matches
              </label>
            </div>

            <div className="mt-3 space-y-4">
              {scheduleMatchesByRound.length ? scheduleMatchesByRound.map(([round, roundMatches]) => (
                <section key={round} className="overflow-hidden rounded-md border border-slate-200">
                  <div className="flex items-center justify-between bg-ink px-3 py-2 text-white">
                    <h4 className="font-black">{round === "Knockout matches" ? round : round === "Unscheduled" ? "Round not assigned" : `Round ${round}`}</h4>
                    <span className="text-xs font-bold text-slate-200">{roundMatches.length} {roundMatches.length === 1 ? "match" : "matches"}</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {roundMatches.map((match) => {
                      const draft = scheduleDrafts[match.id] ?? {
                        roundNumber: match.round_number ?? 1,
                        courtNumber: match.court_number ?? 1
                      };
                      const isSwapSelected = swapMatchId === match.id;
                      return (
                        <div
                          key={match.id}
                          className={isSwapSelected ? "bg-limeball/20 p-3 text-sm" : "bg-white p-3 text-sm"}
                          draggable={match.stage === "group"}
                          onDragStart={() => setDraggedMatchId(match.id)}
                          onDragEnd={() => setDraggedMatchId(null)}
                          onDragOver={(event) => {
                            if (match.stage === "group") event.preventDefault();
                          }}
                          onDrop={() => {
                            if (draggedMatchId && match.stage === "group") void swapMatchSlots(draggedMatchId, match.id);
                          }}
                        >
                          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                            <div className="flex min-w-0 items-center gap-2">
                              <input
                                type="checkbox"
                                checked={selectedScheduleMatchIds.includes(match.id)}
                                onChange={() => toggleScheduleMatchSelection(match.id)}
                                aria-label={`Select ${teamLabel(match.team_1)} vs ${teamLabel(match.team_2)}`}
                              />
                              {match.stage === "group" ? <GripVertical className="h-5 w-5 shrink-0 cursor-grab text-slate-400" /> : null}
                              <div className="min-w-0">
                                <p className="truncate font-black text-slate-950">{teamLabel(match.team_1)} vs {teamLabel(match.team_2)}</p>
                                <p className="text-xs font-bold uppercase text-slate-500">
                                  {match.stage.replace("_", " ")}{match.group_name ? ` | Group ${match.group_name}` : ""}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {match.stage === "group" ? (
                                <label className="flex items-center gap-1 text-xs font-black text-slate-600">
                                  Round
                                  <select
                                    className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-black text-slate-800"
                                    value={draft.roundNumber}
                                    onChange={(event) => updateScheduleDraft(match, { roundNumber: Number(event.target.value) })}
                                    disabled={busy}
                                  >
                                    {Array.from({ length: Math.max(scheduleRoundCount + 5, match.round_number ?? 1) }, (_, index) => (
                                      <option key={`${match.id}-round-${index + 1}`} value={index + 1}>{index + 1}</option>
                                    ))}
                                  </select>
                                </label>
                              ) : null}
                              <label className="flex items-center gap-1 text-xs font-black text-court">
                                Court
                                <select
                                  className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-black text-slate-800"
                                  value={draft.courtNumber}
                                  onChange={(event) => updateScheduleDraft(match, { courtNumber: Number(event.target.value) })}
                                  disabled={busy}
                                >
                                  {Array.from({ length: matchTournament?.court_count ?? 1 }, (_, index) => (
                                    <option key={`${match.id}-court-${index + 1}`} value={index + 1}>{index + 1}</option>
                                  ))}
                                </select>
                              </label>
                              <button type="button" className="btn-primary px-3 py-2" onClick={() => void saveMatchSchedule(match)} disabled={busy || !scheduleDrafts[match.id]}>
                                <Save className="h-4 w-4" /> Update
                              </button>
                              {match.stage === "group" ? (
                                <button type="button" className="btn-secondary px-3 py-2" onClick={() => chooseMatchToSwap(match.id)} disabled={busy}>
                                  <ArrowLeftRight className="h-4 w-4" /> {isSwapSelected ? "Selected" : "Swap"}
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="grid h-9 w-9 place-items-center rounded-md text-red-600 transition hover:bg-red-50"
                                onClick={() => void deleteMatch(match)}
                                disabled={busy}
                                title="Delete match"
                                aria-label={`Delete ${teamLabel(match.team_1)} vs ${teamLabel(match.team_2)}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )) : (
                <p className="rounded-md border border-slate-200 p-3 text-sm font-semibold text-slate-500">No matches found for the selected filters.</p>
              )}
            </div>
          </div>
        </Panel>

        <Panel title="Knockout setup">
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-black uppercase text-slate-500">Tournament</span>
              <select
                className="field"
                value={knockoutTournamentId}
                onChange={(event) => setKnockoutTournamentId(event.target.value)}
              >
                {tournaments.map((tournament) => (
                  <option key={`knockout-tournament-${tournament.id}`} value={tournament.id}>
                    {tournament.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-2 md:grid-cols-2">
              <button type="button" className="btn-secondary" onClick={createOpeningKnockoutFromStandings} disabled={busy}>
                {knockoutTournament?.knockout_format === "prequarterfinal" ? "Create pre-quarter-finals from standings" : knockoutTournament?.knockout_format === "quarterfinal" ? "Create quarter-finals from standings" : "Create semifinals from standings"}
              </button>
              {knockoutTournament?.knockout_format === "prequarterfinal" ? (
                <button type="button" className="btn-secondary" onClick={createQuarterfinalsFromPrequarterfinals} disabled={busy}>
                  Create quarter-finals from pre-quarter-final winners
                </button>
              ) : null}
              {knockoutTournament?.knockout_format === "quarterfinal" || knockoutTournament?.knockout_format === "prequarterfinal" ? (
                <button type="button" className="btn-secondary" onClick={createSemifinalsFromQuarterfinals} disabled={busy}>
                  Create semifinals from quarter-final winners
                </button>
              ) : null}
              <button type="button" className="btn-secondary" onClick={createFinalFromSemifinals} disabled={busy}>
                Create final from semifinal winners
              </button>
              <button type="button" className="btn-secondary" onClick={createThirdPlaceFromSemifinals} disabled={busy}>
                Create third-place match
              </button>
              <button type="button" className="btn-primary" onClick={closeTournamentFromFinal} disabled={busy}>
                Close from final result
              </button>
            </div>
            <p className="text-xs font-semibold text-slate-500">
              {knockoutTournament?.auto_knockouts
                ? "Automatic progression is on. All results in a round must be saved first. If the draw pauses, check group assignments, missing games and tied rankings before using the manual buttons. Review later fixtures before correcting earlier results. Close the event after the final."
                : knockoutTournament?.knockout_format === "prequarterfinal"
                ? "Flow: finish all four groups, create eight pre-quarter-finals, then create Q1 (PQF1 vs PQF6), Q2 (PQF2 vs PQF5), Q3 (PQF3 vs PQF8), Q4 (PQF4 vs PQF7), followed by SF1 (Q1 vs Q2) and SF2 (Q3 vs Q4)."
                : knockoutTournament?.knockout_format === "quarterfinal"
                ? "Flow: finish group scores, create quarter-finals, enter all four results, create semifinals (Q1 vs Q3 and Q2 vs Q4), then create the final."
                : "Flow: finish group scores, create semifinals, enter semifinal scores, create final, enter final score, then close from final result."}
            </p>
          </div>
        </Panel>
          </>
        ) : null}

        {adminSection === "results" ? (
          <>
        <Panel title="Score Centre">
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-black uppercase text-slate-500">Tournament</span>
              <select
                className="field"
                value={scoreTournament?.id ?? ""}
                onChange={(event) => {
                  setResultTournamentId(event.target.value);
                  setResultTeamFilterId("all");
                  setSelectedResultMatchId("");
                }}
              >
                {tournaments.map((tournament) => (
                  <option key={`score-tournament-${tournament.id}`} value={tournament.id}>
                    {tournament.name}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm font-semibold text-slate-600">
              Enter scores on any unfinished match below. Selecting <span className="font-black text-slate-900">Submit all entered results</span> on any match saves every complete score currently entered on this page.
            </p>
          </div>
        </Panel>

        {scoreTournament ? (
          <TournamentDashboard
            tournament={scoreTournament}
            tournamentTeams={scoreTournamentTeams}
            matches={scoreTournamentMatches}
            courtStreams={scoreTournamentStreams}
            allowScoreEntry
          />
        ) : (
          <Panel title="Tournament schedule">
            <p className="text-sm font-semibold text-slate-600">Create a regular tournament before entering results.</p>
          </Panel>
        )}

        <Panel title="Correct one saved result">
          <form onSubmit={saveResult} className="space-y-3">
            <Select
              name="result_team_filter"
              label="Filter matches by team"
              value={resultTeamFilterId}
              onChange={(value) => {
                setResultTeamFilterId(value);
                setSelectedResultMatchId("");
              }}
              options={[
                ["all", "All teams"],
                ...resultTeamOptions.map((team) => [team.id, teamLabel(team)] as [string, string])
              ]}
            />
            <Select
              name="match_id"
              label="Match"
              value={selectedResultMatchId || resultMatches[0]?.id || ""}
              onChange={(value) => setSelectedResultMatchId(value)}
              options={resultMatches.map((match) => [match.id, `${teamLabel(match.team_1)} vs ${teamLabel(match.team_2)} (${match.stage})`])}
            />
            {selectedResultMatch ? (
              <p className="rounded-md bg-limeball/40 p-3 text-sm font-black text-ink">
                {selectedResultMatch.stage === "group"
                  ? selectedResultTournament?.points_scoring_mode === "race_to"
                    ? `Race to ${selectedResultTarget}: one team must finish on ${selectedResultTarget}.`
                    : `The two team scores must total ${selectedResultTarget} points.`
                  : `First to ${selectedResultTarget}. After ${selectedResultTarget - 1}-${selectedResultTarget - 1}, play to ${selectedResultTarget + 1}; a ${selectedResultTarget}-${selectedResultTarget - 1} finish must be marked as ended due to court time.`}
              </p>
            ) : null}
            {!resultMatches.length ? (
              <p className="rounded-md bg-amber-50 p-3 text-sm font-semibold text-amber-900">
                No matches found for this tournament yet.
              </p>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <input className="field" name="team_1_games" type="number" min={0} max={selectedResultMaximum} placeholder={`Team 1 ${selectedResultMatch?.stage === "group" ? "points" : "games"}`} required />
              <input className="field" name="team_2_games" type="number" min={0} max={selectedResultMaximum} placeholder={`Team 2 ${selectedResultMatch?.stage === "group" ? "points" : "games"}`} required />
            </div>
            {selectedResultMatch?.stage === "group" ? (
              <Select
                key={`deciding-point-${selectedResultMatch.id}`}
                name="deciding_point_winner_team_id"
                label="Golden point winner (only when tied)"
                required={false}
                options={[
                  ["", "Not needed"],
                  [selectedResultMatch.team_1_id, teamLabel(selectedResultMatch.team_1)],
                  [selectedResultMatch.team_2_id, teamLabel(selectedResultMatch.team_2)]
                ]}
              />
            ) : selectedResultMatch ? (
              <Select
                key={`match-ending-${selectedResultMatch.id}`}
                name="ended_due_to_time"
                label="Match ending"
                options={[
                  ["false", `Normal result (after ${selectedResultTarget - 1}-${selectedResultTarget - 1}, continue to ${selectedResultTarget + 1})`],
                  ["true", `Closed at ${selectedResultTarget}-${selectedResultTarget - 1} because court time ended`]
                ]}
              />
            ) : null}
            <button className="btn-primary" disabled={busy}><Save className="h-4 w-4" /> Save result</button>
          </form>
        </Panel>

        <Panel title="Testing reset">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-700">
              Reset test results for <span className="font-black text-slate-950">
                {tournaments.find((item) => item.id === resultTournamentId)?.name ?? "the selected tournament"}
              </span>.
              Group matches stay scheduled with blank scores. Semifinal, final, and third-place matches are removed so you can generate them again from fresh standings.
            </p>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2.5 font-black text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => void clearTournamentScores()}
              disabled={busy || !resultTournamentId}
            >
              <RotateCcw className="h-4 w-4" /> Reset tournament results
            </button>
          </div>
        </Panel>

        <Panel title="Manual close tournament">
          <form onSubmit={closeTournament} className="space-y-3">
            <Select name="tournament_id" label="Tournament" options={tournaments.map((tournament) => [tournament.id, tournament.name])} />
            <Select name="champion_team_id" label="Champion" required={false} options={[["", "None"], ...teams.map((team) => [team.id, teamLabel(team)] as [string, string])]} />
            <Select name="runner_up_team_id" label="Runner-up" required={false} options={[["", "None"], ...teams.map((team) => [team.id, teamLabel(team)] as [string, string])]} />
            <Select name="third_place_team_id" label="Third place" required={false} options={[["", "None"], ...teams.map((team) => [team.id, teamLabel(team)] as [string, string])]} />
            <Select name="status" label="Status" options={[["active", "Active"], ["completed", "Completed"]]} />
            <button className="btn-primary" disabled={busy}><Check className="h-4 w-4" /> Update tournament</button>
          </form>
        </Panel>
          </>
        ) : null}
          </div>
          {adminWorkspace === "americano" ? (
            <AmericanoAdminPanel
              players={players}
              teams={teams}
              tournaments={allTournaments}
              tournamentPlayers={tournamentPlayers}
              tournamentTeams={tournamentTeams}
              matches={americanoMatches}
              courtStreams={courtStreams}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function readErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
}

function messageClass(type: "info" | "success" | "error") {
  const base = "rounded-lg border p-3 text-sm font-semibold";
  if (type === "success") return `${base} border-emerald-200 bg-emerald-50 text-emerald-900`;
  if (type === "error") return `${base} border-red-200 bg-red-50 text-red-900`;
  return `${base} border-slate-200 bg-white text-slate-700`;
}

function isAdminSection(value: string | null): value is AdminSection {
  return value === "manage" || value === "accounts" || value === "ratings" || value === "awards" || value === "people" || value === "registrations" || value === "tournament" || value === "schedule" || value === "results";
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="admin-panel-card sport-card p-4">
      <h2 className="admin-panel-title mb-4 text-base font-black text-slate-950">{title}</h2>
      {children}
    </section>
  );
}

function Select({
  name,
  label,
  options,
  required = true,
  value,
  defaultValue,
  onChange
}: {
  name: string;
  label: string;
  options: string[][];
  required?: boolean;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-black uppercase text-slate-500">{label}</span>
      <select
        className="field"
        name={name}
        required={required}
        value={value}
        defaultValue={defaultValue}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      >
        {options.map(([value, text]) => <option key={`${name}-${value}`} value={value}>{text}</option>)}
      </select>
    </label>
  );
}

function NumberField({
  name,
  label,
  defaultValue,
  max
}: {
  name: string;
  label: string;
  defaultValue: number;
  max: number;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-black uppercase text-slate-500">{label}</span>
      <input className="field" name={name} type="number" min={1} max={max} defaultValue={defaultValue} required />
    </label>
  );
}

function FileField({ name, label, required = false }: { name: string; label: string; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center gap-1 text-xs font-black uppercase text-slate-500"><Upload className="h-3.5 w-3.5" /> {label}</span>
      <input className="field" name={name} type="file" accept="image/*" required={required} />
    </label>
  );
}

function emptyToNull(value: FormDataEntryValue | null) {
  return value ? String(value) : null;
}

function ProgressionOptions({event}:{event?:Tournament}) {
  const [enabled,setEnabled] = useState(event ? Boolean(event.auto_knockouts) : true);
  return <fieldset className="sport-card space-y-3 p-4 sm:col-span-2">
    <label className="flex items-center gap-3 text-sm font-bold">
      <input className="h-5 w-5 accent-lime-400" type="checkbox" name="auto_knockouts" checked={enabled}
        onChange={e=>setEnabled(e.target.checked)} /> Automatically generate knockout matches
    </label>
    <label className={"flex items-center gap-3 text-sm font-bold"+(enabled?"":" opacity-50")}>
      <input className="h-5 w-5 accent-lime-400" type="checkbox" name="auto_third_place" disabled={!enabled}
        defaultChecked={Boolean(event?.auto_third_place)} /> Automatically generate third-place match
    </label>
    <p className="text-xs leading-5" style={{color:"var(--muted)"}}>
      For active tournaments, save the full group schedule before scoring. The last result in each round creates the next one.
      Enabling this after a round has finished requires creating that round’s next fixtures manually. Close the tournament yourself after the final.
    </p>
  </fieldset>;
}
