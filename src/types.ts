export type PageId =
  | "skills"
  | "sources"
  | "agents"
  | "directories"
  | "profiles"
  | "activity"
  | "settings";

export type SkillHealth = "healthy" | "conflict" | "warning";

export interface AgentInstance {
  id: string;
  name: string;
  kind: string;
  executablePath: string | null;
  available: boolean;
  rootIds: string[];
  accent: string;
  initials: string;
  note: string;
}

export interface DirectoryRoot {
  id: string;
  name: string;
  path: string;
  displayPath: string;
  kind: "agent" | "shared" | "custom" | string;
  exists: boolean;
  readable: boolean;
  monitored: boolean;
  agentIds: string[];
}

export interface DiscoverySnapshot {
  agents: AgentInstance[];
  roots: DirectoryRoot[];
  detectedAt: number;
}

export interface SkillLocation {
  id: string;
  rootId: string;
  rootName: string;
  path: string;
  displayPath: string;
  revision: string;
  treeHash: string;
  agentIds: string[];
  isSymlink: boolean;
  readOnly: boolean;
}

export interface SkillVariant {
  revision: string;
  treeHash: string;
  locations: number;
}

export interface SkillRecord {
  id: string;
  name: string;
  description: string;
  namespace: string | null;
  sourceType: "local" | string;
  tags: string[];
  locations: SkillLocation[];
  agentIds: string[];
  variants: SkillVariant[];
  health: SkillHealth;
  enabled: boolean;
}

export interface ScanIssue {
  rootPath: string;
  path: string | null;
  kind: "permission" | "invalid" | "limit" | "io" | "parse" | string;
  message: string;
}

export interface ScanReport {
  scannedAt: number;
  rootsScanned: number;
  directoriesVisited: number;
  manifestsFound: number;
  skills: SkillRecord[];
  issues: ScanIssue[];
  elapsedMs: number;
}

export type SourceStatus = "unchecked" | "available" | "error" | string;

export interface SourceInput {
  id?: string | null;
  name: string;
  url: string;
  requestedRef: string;
}

export interface SourceRecord {
  id: string;
  name: string;
  url: string;
  requestedRef: string;
  resolvedRevision: string | null;
  status: SourceStatus;
  trust: "untrusted" | "trusted" | string;
  lastCheckedAt: number | null;
  error: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ActivityRecord {
  id: string;
  kind: "scan" | "source-check" | string;
  status: "success" | "warning" | "error" | string;
  title: string;
  detail: string;
  createdAt: number;
  context: string | null;
}

export interface CatalogBootstrap {
  report: ScanReport | null;
  customRoots: DirectoryRoot[];
  selectedRootPaths: string[];
  directoryPreferencesConfigured: boolean;
  sources: SourceRecord[];
  activity: ActivityRecord[];
  databasePath: string;
  schemaVersion: number;
}

export interface WatcherStatus {
  active: boolean;
  paths: string[];
  warning: string | null;
}

export interface RootChangeEvent {
  paths: string[];
  occurredAt: number;
}

export type RuntimeMode = "desktop" | "browser";
