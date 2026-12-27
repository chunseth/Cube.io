export type Penalty = "none" | "+2" | "DNF";
export type MultiBlindSet = {
  event: "333mbf";
  count: number;
  scrambles: string[];
  startedAt?: number;
};
export type FewestMovesDraft = {
  event: "333fm";
  scramble: string;
  startedAt: number;
  solution: string;
};
export type Solve = {
  id: string;
  timeMs: number;
  scramble: string;
  createdAt: number;
  source: "timer" | "manual";
  comment?: string;
  phasesMs?: number[];
  details?:
    | { event: "333mbf"; scrambles: string[] }
    | { event: "333fm"; solution: string; reason?: string };
  score?:
    | { event: "333fm"; moves: number }
    | { event: "333mbf"; solved: number; attempted: number };
  penalty: Penalty;
};
export type Session = {
  id: string;
  name: string;
  solves: Solve[];
  draft?: MultiBlindSet | FewestMovesDraft;
  hasAo5?: boolean;
  createdAt?: number;
  event?: string;
};
export type Case = {
  id: string;
  type: "OLL" | "PLL";
  number: number;
  name: string;
  family: string;
  twoLook: boolean;
  twoLookVersion?: number;
  solutionVersion?: number;
  algorithms: string[];
  setup: string;
  answers: string[];
  imageId?: string;
  signature?: string;
  sources?: { name: string; url: string }[];
  algorithmSources?: {
    moves: string;
    original: string;
    source: string;
    url?: string;
    replaces?: string[];
  }[];
  setups?: CaseSetup[];
};
export type CaseSetup = {
  id: string;
  moves: string;
  original?: string;
  source: string;
  url?: string;
  kind: "trainer" | "published" | "inverse";
  derivedFrom?: string;
  verification: { f2l: boolean; caseId: string; signature: string };
};
export type Attempt = Solve & {
  caseId: string;
  mode: "execution" | "full" | "two-sided";
  correct?: boolean;
  answerId?: string;
};
export type Preferences = {
  inspection: boolean;
  haptics: boolean;
  sound: boolean;
  onboarding: boolean;
  tutorialSeen?: boolean;
  xRotationHintSeen?: boolean;
  zbllSupportSeen?: boolean;
  zbllSet?: string;
  zbllLearnedOnly?: boolean;
  reviewRequested?: boolean;
  holdMs?: number;
  phaseCount?: number;
  runningDisplay?: "full" | "tenths" | "seconds" | "hidden";
  inspectionUp?: boolean;
  confirmTime?: boolean;
  keepAwake?: boolean;
  portrait?: boolean;
  background?: string;
  backgroundOpacity?: number;
  timerColor?: string;
  timerSize?: number;
  scrambleSize?: number;
  bright?: boolean;
  hidePreview?: boolean;
  hideStats?: boolean;
  smallDecimals?: boolean;
  twoLookPrompted?: string[];
};
export type Store = {
  sessions: Session[];
  activeSessionId: string;
  preferences: Preferences;
  learned: string[];
  custom: Record<string, string[]>;
  selected: Record<string, string[]>;
  solutionOrder?: Record<string, string[]>;
  attempts: Attempt[];
  prompts: string[];
  daily: Record<string, string>;
  achievements: Record<string, number>;
  cases: Case[];
};
export const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
