import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";

import { demoActivity, demoCatalog, demoDiscovery, demoReport, demoSources } from "../data/demo";
import type {
  ActivityRecord,
  CatalogBootstrap,
  DirectoryRoot,
  DiscoverySnapshot,
  RootChangeEvent,
  RuntimeMode,
  ScanReport,
  SourceInput,
  SourceRecord,
  WatcherStatus,
} from "../types";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export const runtimeMode: RuntimeMode =
  typeof window !== "undefined" && window.__TAURI_INTERNALS__ ? "desktop" : "browser";

const previewDelay = (duration: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, duration));

let previewSources = demoSources.map((source) => ({ ...source }));
let previewActivity = demoActivity.map((activity) => ({ ...activity }));
let previewRoots = demoCatalog.customRoots.map((root) => ({ ...root }));
let previewSelectedRootPaths = [...demoCatalog.selectedRootPaths];

export async function loadCatalog(): Promise<CatalogBootstrap> {
  if (runtimeMode === "desktop") {
    return invoke<CatalogBootstrap>("load_catalog");
  }
  await previewDelay(90);
  return {
    ...demoCatalog,
    report: demoCatalog.report ? { ...demoCatalog.report } : null,
    customRoots: previewRoots.map((root) => ({ ...root })),
    selectedRootPaths: [...previewSelectedRootPaths],
    sources: previewSources.map((source) => ({ ...source })),
    activity: previewActivity.map((activity) => ({ ...activity })),
  };
}

export async function discoverLocalState(): Promise<DiscoverySnapshot> {
  if (runtimeMode === "desktop") {
    return invoke<DiscoverySnapshot>("discover_local_state");
  }
  await previewDelay(260);
  return demoDiscovery;
}

export async function scanSkillRoots(
  paths: string[],
  trigger: "manual" | "startup" | "watcher" = "manual",
): Promise<ScanReport> {
  if (runtimeMode === "desktop") {
    return invoke<ScanReport>("scan_skill_roots", { paths, trigger });
  }
  await previewDelay(420);
  const report = {
    ...demoReport,
    scannedAt: Date.now(),
    rootsScanned: paths.length || demoReport.rootsScanned,
  };
  previewActivity = [
    {
      id: `activity-preview-scan-${report.scannedAt}`,
      kind: "scan",
      status: "success",
      title:
        trigger === "watcher"
          ? "目录变化已重新校验"
          : trigger === "startup"
            ? "启动 reconciliation 完成"
            : "手动扫描完成",
      detail: `${report.rootsScanned} roots · ${report.manifestsFound} manifests · ${report.skills.length} logical Skills · ${report.elapsedMs} ms`,
      createdAt: report.scannedAt,
      context: JSON.stringify({ trigger, issues: report.issues.length }),
    },
    ...previewActivity,
  ].slice(0, 80);
  return report;
}

export async function saveDirectoryPreferences(
  roots: DirectoryRoot[],
  selectedRootIds: string[],
): Promise<void> {
  if (runtimeMode === "desktop") {
    return invoke<void>("save_directory_preferences", { roots, selectedRootIds });
  }
  previewRoots = roots.filter((root) => root.kind === "custom").map((root) => ({ ...root }));
  previewSelectedRootPaths = roots
    .filter((root) => selectedRootIds.includes(root.id))
    .map((root) => root.path);
}

export async function configureRootWatch(paths: string[]): Promise<WatcherStatus> {
  if (runtimeMode === "desktop") {
    return invoke<WatcherStatus>("configure_root_watch", { paths });
  }
  return { active: paths.length > 0, paths: [...paths], warning: null };
}

export async function subscribeRootChanges(
  handler: (event: RootChangeEvent) => void,
): Promise<UnlistenFn> {
  if (runtimeMode !== "desktop") return () => undefined;
  return listen<RootChangeEvent>("skillmesh://roots-changed", (event) => handler(event.payload));
}

export async function listSources(): Promise<SourceRecord[]> {
  if (runtimeMode === "desktop") return invoke<SourceRecord[]>("list_sources");
  return previewSources.map((source) => ({ ...source }));
}

export async function upsertSource(input: SourceInput): Promise<SourceRecord> {
  if (runtimeMode === "desktop") return invoke<SourceRecord>("upsert_source", { input });
  await previewDelay(180);
  const now = Date.now();
  const existing = previewSources.find(
    (source) =>
      source.id === input.id ||
      (source.url === input.url && source.requestedRef === input.requestedRef),
  );
  const record: SourceRecord = {
    id: existing?.id ?? `source-preview-${now}`,
    name: input.name.trim(),
    url: input.url.trim(),
    requestedRef: input.requestedRef.trim(),
    resolvedRevision: null,
    status: "unchecked",
    trust: existing?.trust ?? "untrusted",
    lastCheckedAt: null,
    error: null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  previewSources = [record, ...previewSources.filter((source) => source.id !== record.id)];
  return { ...record };
}

export async function checkSource(id: string): Promise<SourceRecord> {
  if (runtimeMode === "desktop") return invoke<SourceRecord>("check_source", { id });
  await previewDelay(620);
  const current = previewSources.find((source) => source.id === id);
  if (!current) throw new Error("Source 不存在或已被移除。");
  const now = Date.now();
  const checked: SourceRecord = {
    ...current,
    resolvedRevision: "1b72ad81934e7a9fd4296a95ab9eb61e7d7e3d1c",
    status: "available",
    lastCheckedAt: now,
    error: null,
    updatedAt: now,
  };
  previewSources = previewSources.map((source) => (source.id === id ? checked : source));
  previewActivity = [
    {
      id: `activity-preview-source-${now}`,
      kind: "source-check",
      status: "success",
      title: "Git Source 可访问",
      detail: `${checked.name} · ${checked.requestedRef} → ${checked.resolvedRevision?.slice(0, 12) ?? "resolved"}`,
      createdAt: now,
      context: null,
    },
    ...previewActivity,
  ].slice(0, 80);
  return { ...checked };
}

export async function listActivity(limit = 80): Promise<ActivityRecord[]> {
  if (runtimeMode === "desktop") return invoke<ActivityRecord[]>("list_activity", { limit });
  return previewActivity.slice(0, limit).map((activity) => ({ ...activity }));
}

export async function chooseSkillDirectories(): Promise<string[]> {
  if (runtimeMode !== "desktop") {
    return [];
  }
  const selected = await open({
    directory: true,
    multiple: true,
    title: "选择 Skill 根目录",
  });
  if (!selected) return [];
  return Array.isArray(selected) ? selected : [selected];
}
