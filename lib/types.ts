export type Stage = "group" | "prequarterfinal" | "quarterfinal" | "semifinal" | "final" | "third_place";
export type TournamentStatus = "upcoming" | "active" | "completed";
export type GroupName = "A" | "B" | "C" | "D";
export type TournamentFormat = "regular" | "singles_americano" | "team_americano";
export type PointsScoringMode = "fixed_total" | "race_to";
export type KnockoutFormat = "direct_semifinal" | "quarterfinal" | "prequarterfinal";

export type Player = {
  id: string;
  user_id?: string | null;
  is_active: boolean;
  name: string;
  photo_url: string | null;
  created_at: string;
};

export type AppUser = {
  id: string;
  username: string;
  created_at: string;
  updated_at: string;
};

export type PlayingLevel = "beginner" | "amateur" | "intermediate" | "advanced" | "professional";

export type PlayerRegistrationDetails = {
  user_id: string;
  full_name: string;
  phone_number: string;
  nationality: string;
  playing_level: PlayingLevel;
  created_at: string;
  updated_at: string;
  account?: AppUser;
};

export type PlayerClaim = {
  id: string;
  user_id: string;
  player_id: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  reviewed_at: string | null;
  player?: Player;
  account?: AppUser;
};

export type RatingCalibrationStatus = "draft" | "open" | "closed";

export type RatingCalibration = {
  id: string;
  name: string;
  status: RatingCalibrationStatus;
  min_votes: number;
  created_at: string;
  opened_at: string | null;
  closed_at: string | null;
  published_at?: string | null;
  published_by?: string | null;
};

export type PlayerRating = {
  player_id: string;
  rating: number;
  reliability: number;
  rated_matches: number;
  provisional: boolean;
  updated_at: string;
};

export type PlayerRatingVote = {
  id: string;
  calibration_id: string;
  voter_user_id: string;
  voter_player_id: string;
  rated_player_id: string;
  rating: number | null;
  created_at: string;
  updated_at: string;
};

export type Team = {
  id: string;
  is_active: boolean;
  player_1_id: string;
  player_2_id: string;
  team_name: string;
  team_photo_url: string | null;
  created_at: string;
  player_1?: Player;
  player_2?: Player;
};

export type Tournament = {
  id: string;
  name: string;
  tournament_format: TournamentFormat;
  points_scoring_mode: PointsScoringMode;
  friend_circle: string;
  group_count: 1 | 2 | 4;
  court_count: number;
  group_target_points: number;
  knockout_format: KnockoutFormat;
  counts_for_rankings?: boolean;
  auto_knockouts?: boolean;
  auto_third_place?: boolean;
  prequarterfinal_target_games: number;
  quarterfinal_target_games: number;
  semifinal_target_games: number;
  final_target_games: number;
  third_place_target_games: number;
  americano_target_points: number;
  americano_round_count: number;
  status: TournamentStatus;
  start_date: string;
  end_date: string | null;
  champion_team_id: string | null;
  runner_up_team_id: string | null;
  third_place_team_id: string | null;
  cover_image_url: string | null;
  registration_open?: boolean;
  public_scoring_enabled: boolean;
  team_fee?: number;
  advance_amount?: number;
  created_at: string;
  champion?: Team | null;
  runner_up?: Team | null;
  third_place?: Team | null;
};

export type RegistrationStatus = "pending" | "confirmed" | "waitlisted" | "withdrawn" | "rejected";
export type PaymentStatus = "unpaid" | "advance_paid" | "fully_paid" | "refunded";

export type TournamentRegistration = {
  id: string;
  tournament_id: string;
  team_id: string;
  captain_user_id?: string;
  status: RegistrationStatus;
  payment_status: PaymentStatus;
  fee_amount?: number;
  amount_paid?: number;
  admin_notes?: string | null;
  advance_paid_at?: string | null;
  fully_paid_at?: string | null;
  created_at: string;
  updated_at?: string;
  team?: Team;
};

export type TournamentExpense = {
  id: string;
  tournament_id: string;
  description: string;
  amount: number;
  created_at: string;
};

export type TournamentPlayer = {
  id: string;
  tournament_id: string;
  player_id: string;
  created_at: string;
  player?: Player;
};

export type TournamentTeam = {
  id: string;
  tournament_id: string;
  team_id: string;
  player_1_id: string;
  player_2_id: string;
  group_name: GroupName;
  created_at: string;
  player_1?: Player;
  player_2?: Player;
  team?: Team;
};

export type CourtStream = {
  id: string;
  tournament_id: string;
  court_number: number;
  youtube_url: string;
  created_at: string;
};

export type Prediction = {
  id: string;
  tournament_id: string;
  voter_token: string | null;
  voter_user_id: string | null;
  predicted_team_id: string;
  created_at: string;
  predicted_team?: Team;
};

export type AwardPeriodType = "weekly" | "monthly";
export type AwardCycleStatus = "draft" | "open" | "closed";
export type AwardSelectionMethod = "admin" | "vote";

export type AwardWinner = {
  id: string;
  category_id: string;
  player_id: string;
  awarded_at: string;
  player?: Player;
  category?: AwardCategory;
};

export type AwardCategory = {
  id: string;
  cycle_id: string;
  award_key: string;
  name: string;
  description: string;
  selection_method: AwardSelectionMethod;
  display_order: number;
  created_at: string;
  winners?: AwardWinner[];
  cycle?: AwardCycle;
};

export type AwardCycle = {
  id: string;
  title: string;
  period_type: AwardPeriodType;
  period_start: string;
  period_end: string;
  status: AwardCycleStatus;
  created_at: string;
  published_at: string | null;
  categories?: AwardCategory[];
};

export type AwardVote = {
  id: string;
  category_id: string;
  voter_user_id: string;
  voter_player_id: string;
  nominee_player_id: string;
  created_at: string;
  updated_at: string;
};

export type PublishedAwardVoteTotal = {
  cycle_id: string;
  category_id: string;
  nominee_player_id: string;
  vote_count: number;
  participant_count: number;
};

export type Match = {
  id: string;
  tournament_id: string;
  team_1_id: string;
  team_2_id: string;
  team_1_player_1_id: string;
  team_1_player_2_id: string;
  team_2_player_1_id: string;
  team_2_player_2_id: string;
  team_1_games: number | null;
  team_2_games: number | null;
  winner_team_id: string | null;
  team_1_rating_change?: number | null;
  team_2_rating_change?: number | null;
  deciding_point_winner_team_id: string | null;
  ended_due_to_time: boolean;
  stage: Stage;
  group_name: GroupName | null;
  round_number: number | null;
  court_number: number | null;
  submitted_by: string | null;
  submitted_at: string | null;
  played_at: string | null;
  created_at: string;
  team_1?: Team;
  team_2?: Team;
  rating_events?: Array<{
    player_id: string;
    rating_before: number;
    rating_change: number;
    rating_after: number;
    reason: string;
    rated_matches_before?: number;
    provisional_before?: boolean;
    created_at: string;
  }>;
};

export type AmericanoMatch = {
  id: string;
  tournament_id: string;
  round_number: number;
  court_number: number | null;
  side_1_team_id: string | null;
  side_2_team_id: string | null;
  side_1_player_1_id: string | null;
  side_1_player_2_id: string | null;
  side_2_player_1_id: string | null;
  side_2_player_2_id: string | null;
  side_1_points: number | null;
  side_2_points: number | null;
  winner_side: 1 | 2 | null;
  submitted_at: string | null;
  played_at: string | null;
  created_at: string;
  side_1_team?: Team | null;
  side_2_team?: Team | null;
  side_1_player_1?: Player | null;
  side_1_player_2?: Player | null;
  side_2_player_1?: Player | null;
  side_2_player_2?: Player | null;
};

export type AmericanoStanding = {
  id: string;
  name: string;
  player?: Player;
  team?: Team;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
};

export type TeamStats = {
  team: Team;
  rating?: number | null;
  rankMovement?: number | null;
  rankMovementTournamentName?: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  gamesWon: number;
  gamesLost: number;
  gameDiff: number;
  points: number;
  semifinalsPlayed: number;
  semifinalsWon: number;
  finalsPlayed: number;
  finalsWon: number;
  titles: number;
  bestFinish: string;
};

export type PlayerStats = Omit<TeamStats, "team"> & {
  player: Player;
  predictionOutcome?: "correct" | "wrong" | "no_vote" | null;
  latestTournamentChampion?: boolean;
  bestPartner?: Player;
  mostPlayedPartner?: Player;
  mostSuccessfulPartner?: Player;
};
