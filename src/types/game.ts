export type Language = 'pt-BR' | 'en';

export type Position = 'PG' | 'SG' | 'SF' | 'PF' | 'C';
export type Conference = 'East' | 'West';

export type Trait =
  | '3&D'
  | 'RimProtector'
  | 'FloorGeneral'
  | 'Clutch'
  | 'SixthMan'
  | 'GlassCleaner'
  | 'Slasher'
  | 'Microwave'
  | 'Q4Closer';

export type Tendency = 'Chucker' | 'Balanced' | 'PassFirst' | 'Interior' | 'Perimeter';

export type BoardProfile = 'Contender' | 'Balanced' | 'Rebuilder';

export type TrainingFocus = 'INS' | '3PT' | 'PLY' | 'DEF' | 'REB' | 'PHY';

export type TacticalPace = 'Fast' | 'Balanced' | 'Slow';
export type DefensiveScheme = 'ManToMan' | 'Zone' | 'Switch' | 'Drop';
export type OffensiveFocus = 'Balanced' | 'Perimeter' | 'Paint' | 'Iso';

export type PlayActionType = 'PnR' | 'DriveKick' | 'Floppy3PT' | 'PostSplit' | 'HornsIso';
export type PlayZone = 'paint' | 'mid' | 'wing3' | 'corner3' | 'top3';

export interface CustomPlay {
  id: string;
  name: string;
  action: PlayActionType;
  initiatorSlot: Position;
  screenerSlot: Position;
  targetSlot: Position;
  preferredZone: PlayZone;
}

export type SpecificDrillType =
  | 'shoot_3pt'
  | 'post_footwork'
  | 'pnr_reads'
  | 'lockdown_def'
  | 'versatility_pos';

export interface PlayerAttributes {
  ins: number; // Garrafão / Inside scoring
  tpt: number; // 3 pontos / Perimeter shooting
  ply: number; // Criação / Playmaking
  def: number; // Defesa / Defense
  reb: number; // Rebote / Rebounding
  phy: number; // Físico / Stamina & athleticism
}

export interface PlayerSeasonStats {
  games: number;
  minutes: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  pf: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
  tripleDoubles: number;
  doubleDoubles: number;
}

export interface Player {
  id: string;
  name: string;
  age: number;
  pos: Position;
  secondaryPos?: Position;
  teamId: string | null; // null = Free Agent
  ovr: number;
  potential: number;
  attrs: PlayerAttributes;
  trait: Trait | null;
  tendency: Tendency;
  salary: number; // in millions, e.g. 18.5
  contractYears: number;
  fatigue: number; // 0..100 (0 = fresh, 100 = exhausted)
  morale: number; // 0..100
  targetMinutes: number; // 0..40 rotation preference
  trainingFocus: TrainingFocus;
  seasonStats: PlayerSeasonStats;
  careerStats: PlayerSeasonStats;
  noTradeClause?: boolean;
  tradeCooldownUntilRound?: number; // cannot be traded before this round in the current season
  injuryGamesLeft?: number; // 0 or undefined = healthy
  inGLeague?: boolean; // assigned to G-League for youth development
  xp?: number; // 0..99 in-season progression toward trainingFocus
  mentorId?: string | null; // veteran teammate passing trait & XP boost
  mentorProgress?: number; // 0..100 progress toward inheriting mentor's trait
  posDrillTarget?: Position | null;
  posDrillProgress?: number; // 0..100 progress toward unlocking secondaryPos
  disciplineProgress?: number; // 0..100 progress toward reforming Chucker tendency
  lastGainNote?: Record<Language, string> | null;
  avatarUrl?: string;
}

export interface DraftPick {
  id: string;
  season: number;
  round: 1 | 2;
  originalTeamId: string;
  ownerTeamId: string;
  protectedTop4?: boolean;
}

export interface TeamTactics {
  pace: TacticalPace;
  defense: DefensiveScheme;
  offense: OffensiveFocus;
  playbook?: CustomPlay[];
  activePlayId?: string | null;
}

export interface TeamRecord {
  wins: number;
  losses: number;
  ptsFor: number;
  ptsAgainst: number;
  streak: number; // positive = win streak, negative = loss streak
  homeWins: number;
  homeLosses: number;
  awayWins: number;
  awayLosses: number;
}

export interface Team {
  id: string;
  city: string;
  name: string;
  abbr: string;
  conference: Conference;
  color: string;
  accent: string;
  boardProfile: BoardProfile;
  tactics: TeamTactics;
  record: TeamRecord;
  championships: number;
  logoUrl?: string;
}

export interface ScheduledGame {
  id: string;
  round: number; // 1..30
  homeTeamId: string;
  awayTeamId: string;
  played: boolean;
  result?: BoxScore;
}

export interface PlayerBoxLine {
  playerId: string;
  name: string;
  pos: Position;
  minutes: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  pf: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
  fouledOut: boolean;
}

export interface TeamBoxScore {
  teamId: string;
  abbr: string;
  score: number;
  quarterScores: number[];
  players: PlayerBoxLine[];
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  pf: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
  timeoutsLeft: number;
}

export type PlayEventType =
  | '2PT_MAKE'
  | 'DUNK'
  | '2PT_MISS'
  | '3PT_MAKE'
  | '3PT_MISS'
  | 'FT_MAKE'
  | 'TOV'
  | 'FOUL'
  | 'BLOCK'
  | 'STEAL'
  | 'TIMEOUT'
  | 'RUN'
  | 'BUZZER'
  | 'QUARTER_END'
  | 'OT_START'
  | 'SUB';

export interface PlayEvent {
  quarter: number;
  clockSec: number; // seconds remaining in quarter
  teamId: string | null;
  type: PlayEventType;
  text: Record<Language, string>;
  homeScore: number;
  awayScore: number;
}

export interface BoxScore {
  gameId: string;
  home: TeamBoxScore;
  away: TeamBoxScore;
  overtimes: number;
  events: PlayEvent[];
  mvpPlayerId: string;
}

export interface PlayoffSeries {
  id: string;
  round: 1 | 2 | 3; // 1: Conf Semis (Bo5), 2: Conf Finals (Bo5), 3: Finals (Bo7)
  conference: Conference | 'Finals';
  bestOf: 5 | 7;
  topSeedId: string;
  bottomSeedId: string;
  topWins: number;
  bottomWins: number;
  winnerId: string | null;
  games: BoxScore[];
}

export interface DraftProspect extends Player {
  scoutedOvrMin: number;
  scoutedOvrMax: number;
  scoutedPotMin: number;
  scoutedPotMax: number;
  projectedRank: number;
  draftedByTeamId: string | null;
}

export interface AllLeagueEntry {
  playerId: string;
  name: string;
  teamId: string;
  teamAbbr: string;
  pos: Position;
  ppg: number;
  rpg: number;
  apg: number;
}

export interface LeagueRecordEntry {
  playerId: string;
  name: string;
  teamAbbr: string;
  season: number;
  value: number;
}

export interface LeagueRecords {
  singleGamePts: LeagueRecordEntry | null;
  singleGameReb: LeagueRecordEntry | null;
  singleGameAst: LeagueRecordEntry | null;
  careerPts: LeagueRecordEntry | null;
  careerReb: LeagueRecordEntry | null;
  careerAst: LeagueRecordEntry | null;
  careerTripleDoubles: LeagueRecordEntry | null;
}

export interface SeasonStatRecord {
  playerId: string;
  name: string;
  teamAbbr: string;
  season: number;
  value: number;
}

export interface CountRecord {
  id: string;
  name: string;
  count: number;
}

export interface AllTimeRecords {
  bestSeasonPpg: SeasonStatRecord | null;
  bestSeasonRpg: SeasonStatRecord | null;
  bestSeasonApg: SeasonStatRecord | null;
  mostChampionshipsTeam: CountRecord | null;
  mostMvpsPlayer: CountRecord | null;
  mostFmvpsPlayer: CountRecord | null;
  championshipsByTeam: Record<string, { name: string; count: number }>;
  mvpsByPlayer: Record<string, { name: string; count: number }>;
  fmvpsByPlayer: Record<string, { name: string; count: number }>;
}

export interface GmContract {
  startSeason: number;
  durationYears: number;
  target: 'finals' | 'champion';
  status: 'active' | 'won' | 'failed';
}

export interface RosterDataPack {
  format: 'hardwood-coach-datapack-v1';
  name: string;
  teams: Array<{
    id: string;
    city: string;
    name: string;
    abbr: string;
    conference: Conference;
    color: string;
    accent: string;
    boardProfile: BoardProfile;
    logoUrl?: string;
  }>;
  players: Array<{
    name: string;
    age: number;
    pos: Position;
    teamId: string | null;
    attrs: PlayerAttributes;
    potential?: number;
    trait?: Trait | null;
    tendency?: Tendency;
    salary?: number;
    contractYears?: number;
    avatarUrl?: string;
  }>;
}

export interface SeasonAward {
  season: number;
  championTeamId: string;
  runnerUpTeamId: string;
  mvpPlayerId: string;
  mvpName: string;
  mvpTeamId: string;
  finalsMvpPlayerId: string;
  finalsMvpName: string;
  finalsMvpTeamId: string;
  scoringLeaderId: string;
  scoringLeaderName: string;
  scoringLeaderPpg: number;
  allLeagueFirst?: AllLeagueEntry[];
  allLeagueSecond?: AllLeagueEntry[];
}

export type LeaguePhase = 'REGULAR' | 'PLAYOFFS' | 'LOTTERY' | 'DRAFT' | 'FREE_AGENCY';

export interface FranchiseFacilities {
  trainingCenter: number; // 1..5 (boosts offseason youth growth)
  medicalLab: number;     // 1..5 (reduces game fatigue & boosts recovery)
  arena: number;          // 1..5 (boosts home-court edge & seasonal revenue)
}

export interface LeagueState {
  version: number;
  language: Language;
  season: number;
  phase: LeaguePhase;
  round: number; // 1..30 (31 when done)
  userTeamId: string;
  salaryCap: number; // 100.0 ($M)
  scoutingLevel: number; // 1..5
  budget: number; // $M available for facility upgrades
  facilities: FranchiseFacilities;
  teams: Team[];
  players: Player[];
  schedule: ScheduledGame[];
  picks: DraftPick[];
  playoffs: PlayoffSeries[];
  draftClass: DraftProspect[];
  draftOrder: string[]; // teamIds in pick order
  draftPickIndex: number;
  history: SeasonAward[];
  records: LeagueRecords;
  allTimeRecords?: AllTimeRecords;
  gmContract?: GmContract;
  drillsUsedThisRound?: number;
  lastBoxScore: BoxScore | null;
  news: { id: string; season: number; round: number; text: Record<Language, string> }[];
}

export interface TradePackage {
  fromTeamId: string;
  toTeamId: string;
  fromPlayerIds: string[];
  toPlayerIds: string[];
  fromPickIds: string[];
  toPickIds: string[];
  protectTop4PickIds?: string[];
}

export interface TradeEvaluation {
  accepted: boolean;
  capValid: boolean;
  valueDelta: number; // positive = good for AI team
  reasonKey:
    | 'accepted'
    | 'rejectedValue'
    | 'rejectedCap'
    | 'rejectedEmpty'
    | 'rejectedRosterSize'
    | 'rejectedAntiSpam'
    | 'rejectedDeadline'
    | 'rejectedStepien'
    | 'rejectedNTC'
    | 'rejectedCooldown';
}
