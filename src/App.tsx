import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Command,
  Database,
  Eye,
  FileSearch,
  Folder,
  FolderOpen,
  GitBranch,
  HardDrive,
  Info,
  Layers3,
  LoaderCircle,
  LockKeyhole,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  type ComponentType,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  checkSource,
  chooseSkillDirectories,
  configureRootWatch,
  discoverLocalState,
  listActivity,
  loadCatalog,
  runtimeMode,
  saveDirectoryPreferences,
  scanSkillRoots,
  subscribeRootChanges,
  upsertSource,
} from "./lib/api";
import type {
  ActivityRecord,
  AgentInstance,
  CatalogBootstrap,
  DirectoryRoot,
  DiscoverySnapshot,
  PageId,
  ScanReport,
  SkillHealth,
  SkillRecord,
  SourceInput,
  SourceRecord,
  WatcherStatus,
} from "./types";

type IconComponent = ComponentType<{ size?: number; className?: string }>;
type SkillStatusFilter = "all" | SkillHealth;
type SkillView = "list" | "directory" | "agent";
type InspectorTab = "overview" | "locations";

interface ToastState {
  title: string;
  detail: string;
}

interface PageMeta {
  eyebrow: string;
  title: string;
  subtitle: string;
}

const PAGE_META: Record<PageId, PageMeta> = {
  skills: {
    eyebrow: "LIBRARY / LOCAL",
    title: "Skills",
    subtitle: "跨目录去重后的本地 Skill 目录",
  },
  sources: {
    eyebrow: "LIBRARY / ORIGINS",
    title: "Sources",
    subtitle: "登记远端来源，并以只读方式解析固定 revision",
  },
  agents: {
    eyebrow: "WORKSPACE / RUNTIMES",
    title: "Agents",
    subtitle: "本机 Agent、执行入口与 Skill 根目录",
  },
  directories: {
    eyebrow: "WORKSPACE / ROOTS",
    title: "Directories",
    subtitle: "选择本次扫描授权的目录边界",
  },
  profiles: {
    eyebrow: "WORKSPACE / DESIRED STATE",
    title: "Profiles",
    subtitle: "把 Agent、目录和固定 revision 组合为期望状态",
  },
  activity: {
    eyebrow: "OPERATIONS / AUDIT",
    title: "Activity",
    subtitle: "持久化记录扫描、监听与远端检查",
  },
  settings: {
    eyebrow: "SYSTEM / PREFERENCES",
    title: "Settings",
    subtitle: "本地 Catalog、安全边界与扫描策略",
  },
};

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: PageId; label: string; icon: IconComponent }>;
}> = [
  {
    label: "LIBRARY",
    items: [
      { id: "skills", label: "Skills", icon: BookOpen },
      { id: "sources", label: "Sources", icon: GitBranch },
    ],
  },
  {
    label: "WORKSPACE",
    items: [
      { id: "agents", label: "Agents", icon: Bot },
      { id: "directories", label: "Directories", icon: Folder },
      { id: "profiles", label: "Profiles", icon: Layers3 },
    ],
  },
  {
    label: "OPERATIONS",
    items: [{ id: "activity", label: "Activity", icon: Activity }],
  },
  {
    label: "SETTINGS",
    items: [{ id: "settings", label: "Settings", icon: Settings }],
  },
];

const EMPTY_REPORT: ScanReport = {
  scannedAt: 0,
  rootsScanned: 0,
  directoriesVisited: 0,
  manifestsFound: 0,
  skills: [],
  issues: [],
  elapsedMs: 0,
};

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "发生了未知错误";
}

function shortTime(timestamp: number): string {
  if (!timestamp) return "尚未扫描";
  const elapsed = Math.max(0, Date.now() - timestamp);
  if (elapsed < 60_000) return "刚刚";
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)} 分钟前`;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}

function compactPath(path: string): string {
  const homeMatch = path.match(/^\/Users\/[^/]+/);
  return homeMatch ? path.replace(homeMatch[0], "~") : path;
}

function customRoot(path: string, index: number): DirectoryRoot {
  const normalized = path.replace(/\/$/, "");
  const name = normalized.split("/").filter(Boolean).at(-1) ?? "Custom directory";
  return {
    id: `custom-${Date.now()}-${index}`,
    name,
    path: normalized,
    displayPath: compactPath(normalized),
    kind: "custom",
    exists: true,
    readable: true,
    monitored: false,
    agentIds: [],
  };
}

function rootContainsLocation(root: DirectoryRoot, locationPath: string, rootId: string): boolean {
  return root.id === rootId || locationPath === root.path || locationPath.startsWith(`${root.path}/`);
}

function App() {
  const [page, setPage] = useState<PageId>("skills");
  const [catalog, setCatalog] = useState<CatalogBootstrap | null>(null);
  const [discovery, setDiscovery] = useState<DiscoverySnapshot | null>(null);
  const [roots, setRoots] = useState<DirectoryRoot[]>([]);
  const [selectedRootIds, setSelectedRootIds] = useState<string[]>([]);
  const [report, setReport] = useState<ScanReport | null>(null);
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [activity, setActivity] = useState<ActivityRecord[]>([]);
  const [watcherStatus, setWatcherStatus] = useState<WatcherStatus>({
    active: false,
    paths: [],
    warning: null,
  });
  const [loadingDiscovery, setLoadingDiscovery] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [sourceDialogOpen, setSourceDialogOpen] = useState(false);
  const [checkingSourceIds, setCheckingSourceIds] = useState<string[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | null>(null);
  const scanInFlight = useRef(false);
  const pendingWatcherScan = useRef<string[] | null>(null);
  const performScanRef = useRef<
    (
      paths: string[],
      announce?: boolean,
      trigger?: "manual" | "startup" | "watcher",
    ) => Promise<void>
  >(async () => undefined);

  const showToast = useCallback((title: string, detail: string) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ title, detail });
    toastTimer.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  const refreshActivity = useCallback(async () => {
    const records = await listActivity(80);
    setActivity(records);
  }, []);

  const persistDirectoryState = useCallback(
    async (nextRoots: DirectoryRoot[], nextSelectedIds: string[]) => {
      await saveDirectoryPreferences(nextRoots, nextSelectedIds);
      const paths = nextRoots
        .filter(
          (root) =>
            nextSelectedIds.includes(root.id) && root.exists && root.readable,
        )
        .map((root) => root.path);
      const status = await configureRootWatch(paths);
      setWatcherStatus(status);
      return paths;
    },
    [],
  );

  const performScan = useCallback(
    async (
      paths: string[],
      announce = false,
      trigger: "manual" | "startup" | "watcher" = "manual",
    ) => {
      if (!paths.length) {
        setError("请至少选择一个可读目录后再扫描。");
        return;
      }
      if (scanInFlight.current) {
        if (trigger === "watcher") pendingWatcherScan.current = [...paths];
        return;
      }
      scanInFlight.current = true;
      setScanning(true);
      setError(null);
      try {
        const nextReport = await scanSkillRoots(paths, trigger);
        setReport(nextReport);
        setSelectedSkillId((current) =>
          current && nextReport.skills.some((skill) => skill.id === current) ? current : null,
        );
        await refreshActivity();
        if (announce) {
          showToast(
            "扫描完成",
            `${nextReport.manifestsFound} 个 manifest，归并为 ${nextReport.skills.length} 个逻辑 Skill`,
          );
        } else if (trigger === "watcher") {
          showToast(
            "目录变化已同步",
            `${nextReport.rootsScanned} 个目录已重新校验，Catalog 已原子更新`,
          );
        }
      } catch (scanError) {
        setError(toErrorMessage(scanError));
      } finally {
        scanInFlight.current = false;
        setScanning(false);
        const replayPaths = pendingWatcherScan.current;
        pendingWatcherScan.current = null;
        if (replayPaths?.length) {
          window.setTimeout(
            () => void performScanRef.current(replayPaths, false, "watcher"),
            0,
          );
        }
      }
    },
    [refreshActivity, showToast],
  );
  performScanRef.current = performScan;

  const refreshDiscovery = useCallback(
    async (announce = true) => {
      setLoadingDiscovery(true);
      setError(null);
      try {
        const snapshot = await discoverLocalState();
        const existingCustomRoots = roots.filter((root) => root.kind === "custom");
        const combined = [
          ...snapshot.roots,
          ...existingCustomRoots.filter(
            (custom) => !snapshot.roots.some((root) => root.path === custom.path),
          ),
        ];
        const readableIds = combined
          .filter((root) => root.exists && root.readable)
          .map((root) => root.id);
        const retained = selectedRootIds.filter((id) =>
          combined.some((root) => root.id === id && root.exists && root.readable),
        );
        const nextSelectedIds = retained.length ? retained : readableIds;
        setDiscovery(snapshot);
        setRoots(combined);
        setSelectedRootIds(nextSelectedIds);
        setSelectedAgentId((current) =>
          current && snapshot.agents.some((agent) => agent.id === current)
            ? current
            : (snapshot.agents.find((agent) => agent.available)?.id ?? snapshot.agents[0]?.id ?? null),
        );
        if (announce) {
          showToast(
            "本机发现完成",
            `${snapshot.agents.filter((agent) => agent.available).length} 个 Agent 可用，${combined.length} 个目录已识别`,
          );
        }
        const paths = await persistDirectoryState(combined, nextSelectedIds);
        return { snapshot, combined, readableIds, selectedIds: nextSelectedIds, paths };
      } catch (discoveryError) {
        setError(toErrorMessage(discoveryError));
        return null;
      } finally {
        setLoadingDiscovery(false);
      }
    },
    [persistDirectoryState, roots, selectedRootIds, showToast],
  );

  useEffect(() => {
    let active = true;
    const boot = async () => {
      setLoadingDiscovery(true);
      try {
        let cached: CatalogBootstrap | null = null;
        try {
          cached = await loadCatalog();
          if (!active) return;
          setCatalog(cached);
          setReport(cached.report);
          setSources(cached.sources);
          setActivity(cached.activity);
        } catch (catalogError) {
          if (active) setError(toErrorMessage(catalogError));
        }

        const snapshot = await discoverLocalState();
        if (!active) return;
        const customRoots = cached?.customRoots ?? [];
        const combined = [
          ...snapshot.roots,
          ...customRoots.filter(
            (custom) => !snapshot.roots.some((root) => root.path === custom.path),
          ),
        ];
        const readableRoots = combined.filter((root) => root.exists && root.readable);
        const selectedPaths = new Set(cached?.selectedRootPaths ?? []);
        const persistedIds = combined
          .filter((root) => selectedPaths.has(root.path) && root.exists && root.readable)
          .map((root) => root.id);
        const initialSelectedIds = cached?.directoryPreferencesConfigured
          ? persistedIds
          : readableRoots.map((root) => root.id);
        setDiscovery(snapshot);
        setRoots(combined);
        setSelectedRootIds(initialSelectedIds);
        setSelectedAgentId(
          snapshot.agents.find((agent) => agent.available)?.id ?? snapshot.agents[0]?.id ?? null,
        );
        const initialPaths = await persistDirectoryState(combined, initialSelectedIds);
        if (!active) return;
        setLoadingDiscovery(false);
        if (initialPaths.length) {
          await performScan(initialPaths, false, "startup");
        } else {
          setReport(EMPTY_REPORT);
          await refreshActivity();
        }
      } catch (discoveryError) {
        if (active) {
          setLoadingDiscovery(false);
          setError(toErrorMessage(discoveryError));
        }
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, [performScan, persistDirectoryState, refreshActivity]);

  const selectedSkill = useMemo(
    () => report?.skills.find((skill) => skill.id === selectedSkillId) ?? null,
    [report, selectedSkillId],
  );

  useEffect(() => {
    document.body.classList.toggle("inspector-open", Boolean(selectedSkill));
    return () => document.body.classList.remove("inspector-open");
  }, [selectedSkill]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.getAttribute("contenteditable") === "true";
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((value) => !value);
        return;
      }
      if (event.key === "Escape") {
        if (paletteOpen) setPaletteOpen(false);
        else setSelectedSkillId(null);
        return;
      }
      if (event.key === "/" && !isTyping && page === "skills") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [page, paletteOpen]);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const selectedPaths = roots
    .filter((root) => selectedRootIds.includes(root.id) && root.exists && root.readable)
    .map((root) => root.path);
  const selectedPathsKey = selectedPaths.join("\n");

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void subscribeRootChanges((event) => {
      if (disposed || !selectedPaths.length) return;
      if (scanInFlight.current) {
        pendingWatcherScan.current = [...selectedPaths];
        return;
      }
      if (event.paths.length) void performScan(selectedPaths, false, "watcher");
    }).then((cleanup) => {
      if (disposed) cleanup();
      else unlisten = cleanup;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [performScan, selectedPathsKey]);

  const handleAddDirectory = async () => {
    const paths = await chooseSkillDirectories();
    if (!paths.length) {
      if (runtimeMode === "browser") {
        showToast("浏览器预览模式", "原生目录选择器只在 macOS App 中启用。");
      }
      return;
    }
    const additions = paths
      .filter((path) => !roots.some((root) => root.path === path))
      .map(customRoot);
    const nextRoots = [...roots, ...additions];
    const nextSelectedIds = Array.from(
      new Set([
        ...selectedRootIds,
        ...nextRoots.filter((root) => paths.includes(root.path)).map((root) => root.id),
      ]),
    );
    setRoots(nextRoots);
    setSelectedRootIds(nextSelectedIds);
    setPage("directories");
    try {
      const nextPaths = await persistDirectoryState(nextRoots, nextSelectedIds);
      await performScan(nextPaths, true);
    } catch (directoryError) {
      setError(toErrorMessage(directoryError));
    }
  };

  const handleRediscover = async () => {
    const result = await refreshDiscovery(true);
    if (!result) return;
    await performScan(result.paths, false);
  };

  const toggleRoot = (rootId: string) => {
    const nextSelectedIds = selectedRootIds.includes(rootId)
      ? selectedRootIds.filter((id) => id !== rootId)
      : [...selectedRootIds, rootId];
    setSelectedRootIds(nextSelectedIds);
    void persistDirectoryState(roots, nextSelectedIds)
      .then(() => refreshActivity())
      .catch((preferenceError) => setError(toErrorMessage(preferenceError)));
  };

  const updateSource = useCallback((nextSource: SourceRecord) => {
    setSources((current) => [
      nextSource,
      ...current.filter((source) => source.id !== nextSource.id),
    ]);
  }, []);

  const handleCheckSource = useCallback(
    async (id: string) => {
      setCheckingSourceIds((current) => Array.from(new Set([...current, id])));
      setError(null);
      try {
        const checked = await checkSource(id);
        updateSource(checked);
        await refreshActivity();
        if (checked.status === "available") {
          showToast(
            "Source 可访问",
            `${checked.requestedRef} → ${checked.resolvedRevision?.slice(0, 12) ?? "resolved"}`,
          );
        } else {
          showToast("Source 检查失败", checked.error ?? "远端未返回该 ref");
        }
        return checked;
      } catch (sourceError) {
        setError(toErrorMessage(sourceError));
        throw sourceError;
      } finally {
        setCheckingSourceIds((current) => current.filter((sourceId) => sourceId !== id));
      }
    },
    [refreshActivity, showToast, updateSource],
  );

  const handleSaveSource = useCallback(
    async (input: SourceInput) => {
      const saved = await upsertSource(input);
      updateSource(saved);
      const checked = await handleCheckSource(saved.id);
      setSourceDialogOpen(false);
      return checked;
    },
    [handleCheckSource, updateSource],
  );

  const meta = PAGE_META[page];
  const skillCount = report?.skills.length ?? 0;
  const availableAgents = discovery?.agents.filter((agent) => agent.available).length ?? 0;
  const navCount = (id: PageId): number | null => {
    if (id === "skills") return skillCount;
    if (id === "sources") return sources.length;
    if (id === "agents") return discovery?.agents.length ?? 0;
    if (id === "directories") return roots.length;
    if (id === "activity") return activity.length;
    return null;
  };

  const dynamicSubtitle =
    page === "skills" && report
      ? `${report.skills.length} 个逻辑 Skill，来自 ${report.rootsScanned} 个目录、${report.manifestsFound} 个 manifest`
      : page === "agents" && discovery
        ? `${availableAgents}/${discovery.agents.length} 个本地 Agent 可用`
        : page === "directories"
          ? `${selectedRootIds.length}/${roots.length} 个目录包含在下一次扫描中`
          : page === "sources"
            ? `${sources.length} 个 Git Source，${sources.filter((source) => source.status === "available").length} 个已解析 revision`
            : page === "activity"
              ? `${activity.length} 条持久化操作记录`
          : meta.subtitle;

  return (
    <>
      <a className="skip-link" href="#mainContent">
        跳到主要内容
      </a>
      <div className="app-shell">
        <aside className="sidebar" aria-label="主导航">
          <div
            className={`window-controls ${runtimeMode === "desktop" ? "is-native" : ""}`}
            data-tauri-drag-region="deep"
            aria-hidden="true"
          >
            <i />
            <i />
            <i />
          </div>
          <div className="brand" data-tauri-drag-region="deep">
            <div className="brand-mark" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="brand-copy">
              <strong>SkillMesh</strong>
              <span>Local skill control</span>
            </div>
          </div>
          <button className="quick-open" type="button" onClick={() => setPaletteOpen(true)}>
            <Search size={18} />
            <span>快速打开</span>
            <kbd>⌘K</kbd>
          </button>

          <nav className="nav-groups">
            {NAV_GROUPS.map((group) => (
              <div className="nav-group" key={group.label}>
                <p>{group.label}</p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const count = navCount(item.id);
                  return (
                    <button
                      className={`nav-item ${page === item.id ? "is-active" : ""}`}
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPage(item.id);
                        setSelectedSkillId(null);
                      }}
                    >
                      <Icon size={18} />
                      <span>{item.label}</span>
                      {count !== null ? <b>{count}</b> : null}
                      {item.id === "activity" && report ? (
                        <i className="unread-dot" aria-label="有扫描记录" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <footer className="sidebar-footer">
            <div className="local-health">
              <span className={`health-dot ${error ? "is-error" : ""}`} />
              <strong>Local Agents</strong>
              <span>
                {availableAgents}/{discovery?.agents.length ?? 0}
              </span>
            </div>
            <p>
              {roots.length} roots · {scanning ? "正在扫描" : shortTime(report?.scannedAt ?? 0)}
            </p>
            <div className="agent-orbs" aria-label="已发现 Agent">
              {discovery?.agents.slice(0, 3).map((agent) => (
                <AgentOrb agent={agent} key={agent.id} />
              ))}
              {(discovery?.agents.length ?? 0) > 3 ? (
                <button type="button" onClick={() => setPage("agents")}>
                  +{(discovery?.agents.length ?? 0) - 3}
                </button>
              ) : null}
            </div>
          </footer>
        </aside>

        <main className="main-workspace" id="mainContent" tabIndex={-1}>
          <header className="page-header" data-tauri-drag-region="deep">
            <div className="page-heading">
              <div className="eyebrow">{meta.eyebrow}</div>
              <h1>{meta.title}</h1>
              <p>{dynamicSubtitle}</p>
            </div>
            <div className="header-actions" aria-label="页面操作">
              {page === "skills" || page === "directories" ? (
                <button className="button primary" type="button" onClick={handleAddDirectory}>
                  <Plus size={17} />
                  <span className="action-label">添加目录</span>
                </button>
              ) : null}
              {page === "skills" || page === "directories" ? (
                <button
                  className={`button secondary ${scanning ? "is-loading" : ""}`}
                  disabled={scanning || !selectedPaths.length}
                  type="button"
                  onClick={() => void performScan(selectedPaths, true)}
                >
                  {scanning ? <LoaderCircle size={17} /> : <ScanLine size={17} />}
                  <span className="action-label">扫描本地</span>
                </button>
              ) : null}
              {page === "agents" ? (
                <button
                  className="button primary"
                  disabled={loadingDiscovery || scanning}
                  type="button"
                  onClick={() => void handleRediscover()}
                >
                  <RefreshCw size={17} />
                  <span className="action-label">重新发现</span>
                </button>
              ) : null}
              {page === "sources" ? (
                <button
                  className="button primary"
                  type="button"
                  onClick={() => setSourceDialogOpen(true)}
                >
                  <Plus size={17} />
                  <span className="action-label">添加 Git Source</span>
                </button>
              ) : null}
              {page === "activity" ? (
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => void refreshActivity()}
                >
                  <RefreshCw size={17} />
                  <span className="action-label">刷新记录</span>
                </button>
              ) : null}
              {page === "profiles" ? (
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => showToast("已列入路线图", "Profile 将在写入计划和回滚点完成后开放。")}
                >
                  <Sparkles size={17} />
                  <span className="action-label">查看里程碑</span>
                </button>
              ) : null}
            </div>
          </header>

          <div className="page-scroll">
            {runtimeMode === "browser" ? <PreviewBanner /> : null}
            {error ? <ErrorBanner message={error} onRetry={() => void handleRediscover()} /> : null}
            {page === "skills" ? (
              <SkillsPage
                agents={discovery?.agents ?? []}
                loading={loadingDiscovery || (!report && scanning)}
                report={report}
                roots={roots}
                scanning={scanning}
                searchRef={searchRef}
                selectedSkillId={selectedSkillId}
                onOpenSkill={setSelectedSkillId}
                onScan={() => void performScan(selectedPaths, true)}
              />
            ) : null}
            {page === "agents" ? (
              <AgentsPage
                agents={discovery?.agents ?? []}
                loading={loadingDiscovery}
                report={report}
                roots={roots}
                selectedAgentId={selectedAgentId}
                onSelectAgent={setSelectedAgentId}
              />
            ) : null}
            {page === "directories" ? (
              <DirectoriesPage
                report={report}
                roots={roots}
                selectedRootIds={selectedRootIds}
                watcherStatus={watcherStatus}
                onToggleRoot={toggleRoot}
              />
            ) : null}
            {page === "sources" ? (
              <SourcesPage
                checkingSourceIds={checkingSourceIds}
                sources={sources}
                onAdd={() => setSourceDialogOpen(true)}
                onCheck={(id) => void handleCheckSource(id)}
              />
            ) : null}
            {page === "profiles" ? <ProfilesPage /> : null}
            {page === "activity" ? (
              <ActivityPage
                activity={activity}
                databasePath={catalog?.databasePath ?? "Catalog 初始化中"}
                watcherStatus={watcherStatus}
              />
            ) : null}
            {page === "settings" ? (
              <SettingsPage catalog={catalog} watcherStatus={watcherStatus} />
            ) : null}
          </div>
        </main>

        <aside className="inspector" aria-label="Skill 详情" aria-hidden={!selectedSkill}>
          {selectedSkill ? (
            <SkillInspector
              agents={discovery?.agents ?? []}
              skill={selectedSkill}
              onClose={() => setSelectedSkillId(null)}
              onCopy={(path) => {
                void navigator.clipboard?.writeText(path);
                showToast("路径已复制", compactPath(path));
              }}
            />
          ) : null}
        </aside>
      </div>

      {paletteOpen ? (
        <CommandPalette
          query={paletteQuery}
          skills={report?.skills ?? []}
          onChange={setPaletteQuery}
          onClose={() => setPaletteOpen(false)}
          onSelectPage={(nextPage) => {
            setPage(nextPage);
            setPaletteOpen(false);
            setPaletteQuery("");
          }}
          onSelectSkill={(skillId) => {
            setPage("skills");
            setSelectedSkillId(skillId);
            setPaletteOpen(false);
            setPaletteQuery("");
          }}
        />
      ) : null}

      {sourceDialogOpen ? (
        <SourceDialog
          onClose={() => setSourceDialogOpen(false)}
          onSubmit={handleSaveSource}
        />
      ) : null}

      <div className="toast-region" aria-live="polite">
        {toast ? (
          <div className="toast">
            <CheckCircle2 size={17} />
            <div>
              <strong>{toast.title}</strong>
              <span>{toast.detail}</span>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}

function PreviewBanner() {
  return (
    <div className="preview-banner">
      <Eye size={16} />
      <span>
        <strong>浏览器预览</strong> 当前使用可交互示例 Catalog；macOS App 会连接本机 SQLite、目录监听与系统 Git。
      </span>
    </div>
  );
}

function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="error-banner" role="alert">
      <AlertTriangle size={18} />
      <div>
        <strong>本地读取未完成</strong>
        <span>{message}</span>
      </div>
      <button className="button secondary compact" type="button" onClick={onRetry}>
        <RotateCcw size={14} /> 重试
      </button>
    </div>
  );
}

interface SkillsPageProps {
  agents: AgentInstance[];
  loading: boolean;
  report: ScanReport | null;
  roots: DirectoryRoot[];
  scanning: boolean;
  searchRef: React.RefObject<HTMLInputElement | null>;
  selectedSkillId: string | null;
  onOpenSkill: (skillId: string) => void;
  onScan: () => void;
}

function SkillsPage({
  agents,
  loading,
  report,
  roots,
  scanning,
  searchRef,
  selectedSkillId,
  onOpenSkill,
  onScan,
}: SkillsPageProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SkillStatusFilter>("all");
  const [view, setView] = useState<SkillView>("list");
  const [checked, setChecked] = useState<string[]>([]);
  const skills = report?.skills ?? [];
  const statusCounts: Record<SkillStatusFilter, number> = {
    all: skills.length,
    healthy: skills.filter((skill) => skill.health === "healthy").length,
    conflict: skills.filter((skill) => skill.health === "conflict").length,
    warning: skills.filter((skill) => skill.health === "warning").length,
  };
  const normalizedQuery = query.trim().toLowerCase();
  const visible = skills.filter((skill) => {
    const matchesStatus = status === "all" || skill.health === status;
    const haystack = [
      skill.name,
      skill.description,
      skill.namespace ?? "",
      ...skill.tags,
      ...skill.locations.map((location) => location.displayPath),
    ]
      .join(" ")
      .toLowerCase();
    return matchesStatus && (!normalizedQuery || haystack.includes(normalizedQuery));
  });

  const groups = useMemo(() => {
    if (view === "directory") {
      return roots
        .map((root) => ({
          id: root.id,
          label: root.name,
          detail: root.displayPath,
          icon: Folder,
          skills: visible.filter((skill) =>
            skill.locations.some((location) =>
              rootContainsLocation(root, location.path, location.rootId),
            ),
          ),
          contextRoot: root,
        }))
        .filter((group) => group.skills.length);
    }
    if (view === "agent") {
      return agents
        .map((agent) => ({
          id: agent.id,
          label: agent.name,
          detail: agent.available ? "本机可用" : "仅发现配置",
          icon: Bot,
          skills: visible.filter((skill) => skill.agentIds.includes(agent.id)),
          contextAgentId: agent.id,
        }))
        .filter((group) => group.skills.length);
    }
    return [
      {
        id: "all",
        label: "",
        detail: "",
        icon: BookOpen,
        skills: visible,
      },
    ];
  }, [agents, roots, view, visible]);

  const physicalLocations = skills.reduce((total, skill) => total + skill.locations.length, 0);
  const allVisibleChecked = visible.length > 0 && visible.every((skill) => checked.includes(skill.id));
  const toggleAll = () => {
    setChecked((current) => {
      if (allVisibleChecked) return current.filter((id) => !visible.some((skill) => skill.id === id));
      return Array.from(new Set([...current, ...visible.map((skill) => skill.id)]));
    });
  };

  return (
    <section className="page-panel is-active" aria-label="Skills catalog">
      <div className="surface skills-surface">
        <div className="view-bar">
          <div className="segmented-control" role="group" aria-label="Skills 视图">
            {(
              [
                ["list", "技能列表"],
                ["directory", "按目录"],
                ["agent", "按 Agent"],
              ] as const
            ).map(([id, label]) => (
              <button
                className={view === id ? "is-active" : ""}
                key={id}
                type="button"
                onClick={() => setView(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="last-scan">
            {scanning ? <LoaderCircle className="spin" size={14} /> : <Clock3 size={14} />}
            {scanning ? "正在扫描目录" : `上次扫描：${shortTime(report?.scannedAt ?? 0)}`}
          </span>
        </div>

        <div className="status-tabs" role="tablist" aria-label="Skill 状态">
          {(
            [
              ["all", "全部"],
              ["healthy", "一致"],
              ["conflict", "冲突"],
              ["warning", "注意"],
            ] as const
          ).map(([id, label]) => (
            <button
              aria-selected={status === id}
              className={status === id ? "is-active" : ""}
              key={id}
              role="tab"
              type="button"
              onClick={() => setStatus(id)}
            >
              {label} <b>{statusCounts[id]}</b>
            </button>
          ))}
        </div>

        <div className="toolbar">
          <label className="search-field">
            <Search size={18} />
            <input
              ref={searchRef}
              type="search"
              value={query}
              placeholder="搜索名称、描述、标签或路径…"
              onChange={(event) => setQuery(event.target.value)}
            />
            {query ? (
              <button className="inline-clear" type="button" onClick={() => setQuery("")}>
                <X size={14} />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </label>
          <button
            className={`button secondary ${scanning ? "is-loading" : ""}`}
            disabled={scanning}
            type="button"
            onClick={onScan}
          >
            {scanning ? <LoaderCircle size={17} /> : <RefreshCw size={17} />}
            重新扫描
          </button>
        </div>

        {report?.issues.length ? (
          <div className="scan-issues">
            <AlertTriangle size={15} />
            <span>
              {report.issues.length} 个路径未完整读取；已保留其余扫描结果。
              <small title={report.issues[0]?.message}>{report.issues[0]?.message}</small>
            </span>
          </div>
        ) : null}

        <div className="catalog-summary">
          <span>
            {skills.length} 个逻辑 Skill · {physicalLocations} 个物理位置 · {report?.rootsScanned ?? 0} 个目录
            · {agents.filter((agent) => agent.available).length} 个可用 Agent
          </span>
          {statusCounts.conflict ? (
            <button className="text-button" type="button" onClick={() => setStatus("conflict")}>
              {statusCounts.conflict} 个冲突需要确认
            </button>
          ) : (
            <span className="catalog-ok">
              <Check size={12} /> revision 一致
            </span>
          )}
        </div>

        <div className="skills-table" role="table" aria-label="Skill 列表">
          <div className="table-row table-head" role="row">
            <div role="columnheader">
              <label className="check-wrap" title="选择全部可见 Skill">
                <input type="checkbox" checked={allVisibleChecked} onChange={toggleAll} />
                <span />
              </label>
            </div>
            <div role="columnheader">Skill</div>
            <div className="source-column" role="columnheader">
              来源
            </div>
            <div role="columnheader">生效路径</div>
            <div role="columnheader">状态</div>
            <div role="columnheader">
              <span className="sr-only">操作</span>
            </div>
          </div>
          {loading ? (
            <SkillTableSkeleton />
          ) : visible.length ? (
            groups.map((group) => {
              const GroupIcon = group.icon;
              return (
                <div key={group.id} role="rowgroup">
                  {view !== "list" ? (
                    <div className="table-group" role="row">
                      <GroupIcon size={14} />
                      <strong>{group.label}</strong>
                      <span>{group.detail}</span>
                      <b>{group.skills.length}</b>
                    </div>
                  ) : null}
                  {group.skills.map((skill) => (
                    <SkillRow
                      agents={agents}
                      checked={checked.includes(skill.id)}
                      contextAgentId={"contextAgentId" in group ? group.contextAgentId : undefined}
                      contextRoot={"contextRoot" in group ? group.contextRoot : undefined}
                      key={`${group.id}-${skill.id}`}
                      open={selectedSkillId === skill.id}
                      skill={skill}
                      onCheck={(value) =>
                        setChecked((current) =>
                          value
                            ? Array.from(new Set([...current, skill.id]))
                            : current.filter((id) => id !== skill.id),
                        )
                      }
                      onOpen={() => onOpenSkill(skill.id)}
                    />
                  ))}
                </div>
              );
            })
          ) : (
            <EmptySkills hasCatalog={skills.length > 0} onReset={() => { setQuery(""); setStatus("all"); }} />
          )}
        </div>
      </div>
    </section>
  );
}

function SkillTableSkeleton() {
  return (
    <div aria-label="正在读取本地 Skills" role="status">
      {[0, 1, 2, 3, 4].map((item) => (
        <div className="table-row skill-row skeleton-row" key={item}>
          <div />
          <div className="skeleton-block wide" />
          <div className="skeleton-block" />
          <div className="skeleton-block wide" />
          <div className="skeleton-block" />
          <div />
        </div>
      ))}
    </div>
  );
}

function EmptySkills({ hasCatalog, onReset }: { hasCatalog: boolean; onReset: () => void }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <FileSearch size={22} />
      </span>
      <h3>{hasCatalog ? "没有匹配的 Skill" : "目录中还没有 SKILL.md"}</h3>
      <p>{hasCatalog ? "调整关键词或状态筛选。" : "添加一个 Skill 根目录，然后重新扫描。"}</p>
      {hasCatalog ? (
        <button className="button secondary compact" type="button" onClick={onReset}>
          清除筛选
        </button>
      ) : null}
    </div>
  );
}

interface SkillRowProps {
  agents: AgentInstance[];
  checked: boolean;
  contextAgentId?: string;
  contextRoot?: DirectoryRoot;
  open: boolean;
  skill: SkillRecord;
  onCheck: (checked: boolean) => void;
  onOpen: () => void;
}

function SkillRow({
  agents,
  checked,
  contextAgentId,
  contextRoot,
  open,
  skill,
  onCheck,
  onOpen,
}: SkillRowProps) {
  const contextLocations = contextRoot
    ? skill.locations.filter((location) =>
        rootContainsLocation(contextRoot, location.path, location.rootId),
      )
    : skill.locations;
  const primaryLocation = contextLocations[0] ?? skill.locations[0];
  const agentIds = contextAgentId ? [contextAgentId] : primaryLocation?.agentIds.length ? primaryLocation.agentIds : skill.agentIds;
  const status = healthPresentation(skill.health, skill.variants.length);
  const StatusIcon = status.icon;

  return (
    <div
      className={`table-row skill-row ${open ? "is-open" : ""} ${skill.health === "conflict" ? "is-conflict" : ""}`}
      role="row"
      onDoubleClick={onOpen}
    >
      <div role="cell">
        <label className="check-wrap">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => onCheck(event.target.checked)}
          />
          <span />
        </label>
      </div>
      <div role="cell">
        <button className="skill-main row-open-button" type="button" onClick={onOpen}>
          <span className="skill-glyph local">
            <BookOpen size={17} />
          </span>
          <span className="skill-copy">
            <span className="skill-name-line">
              <strong>{skill.name}</strong>
              {skill.namespace ? <span className="mini-tag">{skill.namespace}</span> : null}
            </span>
            <span>{skill.description}</span>
          </span>
        </button>
      </div>
      <div className="source-column" role="cell">
        <div className="source-copy">
          <strong>
            <HardDrive size={14} />
            <span>{skill.locations.length} 个本地位置</span>
          </strong>
          <span>{skill.tags.length ? skill.tags.join(" · ") : "SKILL.md manifest"}</span>
        </div>
      </div>
      <div role="cell">
        <div className="route-cell">
          <div className={`route-rail ${skill.health === "conflict" ? "conflict" : ""}`}>
            <span className="root-node" title={primaryLocation?.rootName}>
              <Folder size={12} />
              {primaryLocation?.rootName.replace(/\s*Skills?$/i, "").split(" ")[0] ?? "Root"}
            </span>
            <span className="route-line" />
            <code className="route-revision">{primaryLocation?.revision ?? "unknown"}</code>
            <span className="route-line" />
            <span className="route-agents">
              {agentIds.length ? (
                agentIds.slice(0, 3).map((agentId) => (
                  <AgentOrb agent={agents.find((agent) => agent.id === agentId)} key={agentId} fallbackId={agentId} />
                ))
              ) : (
                <span className="unassigned-orb" title="尚未映射 Agent">
                  —
                </span>
              )}
            </span>
          </div>
          <span className="route-caption" title={primaryLocation?.displayPath}>
            {primaryLocation?.displayPath ?? "位置不可用"}
            {skill.locations.length > 1 ? ` · 另有 ${skill.locations.length - 1} 个位置` : ""}
          </span>
        </div>
      </div>
      <div role="cell">
        <div className="status-copy">
          <span className={`status-line ${status.className}`}>
            <StatusIcon size={15} /> {status.label}
          </span>
          <span>{status.detail}</span>
        </div>
      </div>
      <div role="cell">
        <button className="row-action" aria-label={`查看 ${skill.name}`} type="button" onClick={onOpen}>
          <MoreHorizontal size={18} />
        </button>
      </div>
    </div>
  );
}

function healthPresentation(health: SkillHealth, variants: number) {
  if (health === "conflict") {
    return {
      label: "Revision 冲突",
      detail: `${variants} 个内容版本`,
      className: "warn",
      icon: AlertTriangle,
    };
  }
  if (health === "warning") {
    return {
      label: "需要注意",
      detail: "包含只读位置",
      className: "neutral",
      icon: LockKeyhole,
    };
  }
  return {
    label: "内容一致",
    detail: variants === 1 ? "同一 revision" : "已校验",
    className: "success",
    icon: CheckCircle2,
  };
}

function AgentOrb({
  agent,
  fallbackId,
}: {
  agent?: AgentInstance;
  fallbackId?: string;
}) {
  const initials =
    agent?.initials ??
    fallbackId
      ?.split(/[-_]/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() ??
    "?";
  return (
    <span
      className={`agent-orb agent-${agent?.accent ?? "slate"} ${agent && !agent.available ? "is-offline" : ""}`}
      title={agent?.name ?? fallbackId ?? "Unknown agent"}
    >
      {initials}
    </span>
  );
}

function SkillInspector({
  agents,
  skill,
  onClose,
  onCopy,
}: {
  agents: AgentInstance[];
  skill: SkillRecord;
  onClose: () => void;
  onCopy: (path: string) => void;
}) {
  const [tab, setTab] = useState<InspectorTab>("overview");
  const status = healthPresentation(skill.health, skill.variants.length);

  return (
    <div id="inspectorContent">
      <div className="inspector-header">
        <div className="inspector-header-top">
          <div className="inspector-title">
            <span className="skill-glyph local">
              <BookOpen size={18} />
            </span>
            <div>
              <h2>{skill.name}</h2>
              <p>{skill.namespace ?? "local skill"}</p>
            </div>
          </div>
          <button className="icon-button" aria-label="关闭详情" type="button" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="inspector-actions">
          <button
            className="button secondary compact"
            type="button"
            onClick={() => skill.locations[0] && onCopy(skill.locations[0].path)}
          >
            <FolderOpen size={14} /> 复制主路径
          </button>
          <span className={`state-label ${skill.health === "conflict" ? "warn" : "success"}`}>
            {status.label}
          </span>
        </div>
      </div>
      <div className="inspector-tabs" role="tablist">
        <button
          className={tab === "overview" ? "is-active" : ""}
          role="tab"
          type="button"
          onClick={() => setTab("overview")}
        >
          概览
        </button>
        <button
          className={tab === "locations" ? "is-active" : ""}
          role="tab"
          type="button"
          onClick={() => setTab("locations")}
        >
          位置 {skill.locations.length}
        </button>
      </div>
      <div className="inspector-body">
        {skill.health === "conflict" ? (
          <div className="conflict-callout">
            <AlertTriangle size={17} />
            <div>
              <strong>同名 Skill 存在不同内容</strong>
              <span>当前仅展示差异并保持只读；版本选择与写入计划将在 M2 提供。</span>
            </div>
          </div>
        ) : null}

        {tab === "overview" ? (
          <>
            <div className="detail-summary">
              <div>
                <span>Revision</span>
                <strong>{skill.variants.map((variant) => variant.revision).join(" / ")}</strong>
              </div>
              <div>
                <span>Agents</span>
                <strong>{skill.agentIds.length || "未映射"}</strong>
              </div>
              <div>
                <span>Locations</span>
                <strong>{skill.locations.length}</strong>
              </div>
              <div>
                <span>Source</span>
                <strong>Local filesystem</strong>
              </div>
            </div>
            <div className="detail-block">
              <span>DESCRIPTION</span>
              <p>{skill.description}</p>
            </div>
            <div className="detail-block">
              <span>EFFECTIVE AGENTS</span>
              <div className="inspector-agent-list">
                {skill.agentIds.length ? (
                  skill.agentIds.map((agentId) => {
                    const agent = agents.find((item) => item.id === agentId);
                    return (
                      <span key={agentId}>
                        <AgentOrb agent={agent} fallbackId={agentId} />
                        <b>{agent?.name ?? agentId}</b>
                        <small>{agent?.available ? "可执行入口已发现" : "目录兼容映射"}</small>
                      </span>
                    );
                  })
                ) : (
                  <p className="muted-copy">共享目录中的 Skill 尚未绑定到具体 Agent。</p>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="detail-block inspector-location-block">
            <span>PHYSICAL LOCATIONS</span>
            <LocationList skill={skill} onCopy={onCopy} />
          </div>
        )}

        {tab === "overview" ? (
          <div className="detail-block">
            <span>LOCATION RAIL</span>
            <LocationList skill={skill} onCopy={onCopy} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function LocationList({ skill, onCopy }: { skill: SkillRecord; onCopy: (path: string) => void }) {
  return (
    <div className="location-list">
      {skill.locations.map((location, index) => (
        <button
          className="location-card location-button"
          key={location.id}
          type="button"
          title="复制路径"
          onClick={() => onCopy(location.path)}
        >
          <b>{index + 1}</b>
          <div>
            <strong>{location.rootName}</strong>
            <code>{location.displayPath}</code>
            <em>
              {location.revision}
              {location.isSymlink ? " · symlink" : ""}
              {location.readOnly ? " · read-only" : " · readable"}
            </em>
          </div>
          <ChevronRight size={14} />
        </button>
      ))}
    </div>
  );
}

function AgentsPage({
  agents,
  loading,
  report,
  roots,
  selectedAgentId,
  onSelectAgent,
}: {
  agents: AgentInstance[];
  loading: boolean;
  report: ScanReport | null;
  roots: DirectoryRoot[];
  selectedAgentId: string | null;
  onSelectAgent: (id: string) => void;
}) {
  if (loading) return <PageLoader label="正在发现本机 Agent…" />;
  const selected = agents.find((agent) => agent.id === selectedAgentId) ?? agents[0];
  const skills = report?.skills ?? [];
  const available = agents.filter((agent) => agent.available).length;
  const conflicts = skills.filter((skill) => skill.health === "conflict").length;
  const mappedLocations = skills.reduce(
    (total, skill) => total + skill.locations.filter((location) => location.agentIds.length).length,
    0,
  );

  return (
    <section className="page-panel is-active">
      <div className="metric-grid four">
        <Metric label="已发现" value={agents.length} detail={`${available} 个入口可执行`} />
        <Metric label="生效位置" value={mappedLocations} detail={`${skills.length} 个逻辑 Skill`} />
        <Metric label="Revision 冲突" value={conflicts} detail={conflicts ? "需要人工确认" : "全部一致"} />
        <Metric label="发现模式" value="只读" detail="不会执行 Agent 命令" good />
      </div>
      <div className="split-panels">
        <div className="surface agent-list-panel">
          <div className="section-title compact-title">
            <div>
              <h2>Agent 实例</h2>
              <p>入口检测与目录映射相互独立。</p>
            </div>
          </div>
          {agents.map((agent) => {
            const count = skills.filter((skill) => skill.agentIds.includes(agent.id)).length;
            return (
              <button
                className={`agent-card ${selected?.id === agent.id ? "is-active" : ""}`}
                key={agent.id}
                type="button"
                onClick={() => onSelectAgent(agent.id)}
              >
                <AgentOrb agent={agent} />
                <span>
                  <strong>{agent.name}</strong>
                  <small>{agent.available ? "可用" : "入口未发现"}</small>
                </span>
                <b>{count} Skills</b>
              </button>
            );
          })}
        </div>
        <div className="surface agent-detail">
          {selected ? (
            <AgentDetail agent={selected} report={report} roots={roots} />
          ) : (
            <div className="empty-state compact-empty">
              <Bot size={24} />
              <h3>没有发现 Agent</h3>
              <p>安装 Agent 或添加兼容目录后重新发现。</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function AgentDetail({
  agent,
  report,
  roots,
}: {
  agent: AgentInstance;
  report: ScanReport | null;
  roots: DirectoryRoot[];
}) {
  const agentRoots = roots.filter(
    (root) => agent.rootIds.includes(root.id) || root.agentIds.includes(agent.id),
  );
  const agentSkills = report?.skills.filter((skill) => skill.agentIds.includes(agent.id)) ?? [];
  const conflicts = agentSkills.filter((skill) => skill.health === "conflict").length;
  return (
    <>
      <div className="agent-detail-header">
        <AgentOrb agent={agent} />
        <div>
          <h2>{agent.name}</h2>
          <p>{agent.note}</p>
        </div>
        <span className={`state-label ${agent.available ? "success" : "neutral"}`}>
          {agent.available ? "入口可用" : "仅配置"}
        </span>
      </div>
      <div className="agent-facts">
        <div>
          <span>Executable</span>
          <code title={agent.executablePath ?? "未发现"}>{agent.executablePath ?? "未发现"}</code>
        </div>
        <div>
          <span>Adapter</span>
          <code>{agent.kind}@discovery-v1</code>
        </div>
        <div>
          <span>Skill roots</span>
          <code>{agentRoots.length || "未映射"}</code>
        </div>
        <div>
          <span>Effective skills</span>
          <code>{agentSkills.length}</code>
        </div>
      </div>
      <div className="diagnostic-list">
        <Diagnostic
          healthy={agent.available}
          label="可执行入口"
          detail={agent.available ? "已在 PATH 中发现；本次未执行版本命令" : "可在后续设置中手动确认 alias"}
        />
        <Diagnostic
          healthy={agentRoots.every((root) => root.readable)}
          label="Skill 根目录"
          detail={
            agentRoots.length
              ? agentRoots.map((root) => root.displayPath).join(" · ")
              : "没有发现默认目录"
          }
        />
        <Diagnostic
          healthy={!conflicts}
          label="内容解析"
          detail={conflicts ? `${conflicts} 个同名 Skill 存在不同 revision` : "所有已映射内容 revision 一致"}
        />
      </div>
    </>
  );
}

function Diagnostic({ healthy, label, detail }: { healthy: boolean; label: string; detail: string }) {
  return (
    <div className={`diagnostic-row ${healthy ? "" : "is-warning"}`}>
      {healthy ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
      <span>
        <strong>{label}</strong>
        <small>{detail}</small>
      </span>
    </div>
  );
}

function Metric({
  label,
  value,
  detail,
  good = false,
}: {
  label: string;
  value: ReactNode;
  detail: string;
  good?: boolean;
}) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong className={good ? "metric-good" : ""}>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function DirectoriesPage({
  report,
  roots,
  selectedRootIds,
  watcherStatus,
  onToggleRoot,
}: {
  report: ScanReport | null;
  roots: DirectoryRoot[];
  selectedRootIds: string[];
  watcherStatus: WatcherStatus;
  onToggleRoot: (id: string) => void;
}) {
  return (
    <section className="page-panel is-active">
      <div className="notice-banner">
        <Eye size={18} />
        <div>
          <strong>
            {watcherStatus.active ? "已监听授权目录变化" : "勾选定义扫描与监听边界"}
          </strong>
          <span>
            监听仅触发防抖后的只读 reconciliation，不会移动、链接或删除任何 Skill 文件。
          </span>
        </div>
        <span className={`state-label ${watcherStatus.active ? "success" : "neutral"}`}>
          {watcherStatus.active ? "WATCHING" : "READ ONLY"}
        </span>
      </div>
      <div className="surface content-surface">
        <div className="section-title">
          <div>
            <h2>Directory roots</h2>
            <p>默认目录由 Agent 适配器发现；你也可以添加任意明确目录。</p>
          </div>
          <span className="legend">
            <i className="health-dot" /> {selectedRootIds.length} 个已授权
          </span>
        </div>
        {roots.length ? (
          <ol className="directory-stack">
            {roots.map((root, index) => {
              const selected = selectedRootIds.includes(root.id);
              const locationCount =
                report?.skills.reduce(
                  (total, skill) =>
                    total +
                    skill.locations.filter((location) =>
                      rootContainsLocation(root, location.path, location.rootId),
                    ).length,
                  0,
                ) ?? 0;
              return (
                <li className={!root.readable ? "is-disabled" : ""} key={root.id}>
                  <span className="drag-handle" aria-hidden="true">
                    ⠿
                  </span>
                  <b className="priority-number">{index + 1}</b>
                  <span className={`list-icon ${root.kind === "custom" ? "amber" : root.kind === "shared" ? "violet" : "blue"}`}>
                    <Folder size={17} />
                  </span>
                  <span>
                    <strong>{root.name}</strong>
                    <small title={root.path}>
                      {root.displayPath} · {root.kind} · {locationCount} locations
                    </small>
                  </span>
                  <span className="dir-policy">
                    <b>
                      {selected && watcherStatus.paths.includes(root.path)
                        ? "实时监听"
                        : root.readable
                          ? "可读取"
                          : "不可读取"}
                    </b>
                    <small>
                      {root.agentIds.length ? `${root.agentIds.length} 个 Agent` : "共享 / 自定义"}
                    </small>
                  </span>
                  <label className="switch" title={selected ? "从扫描中排除" : "包含在扫描中"}>
                    <input
                      aria-label={`${selected ? "取消选择" : "选择"} ${root.name}`}
                      checked={selected}
                      disabled={!root.readable}
                      type="checkbox"
                      onChange={() => onToggleRoot(root.id)}
                    />
                    <span />
                  </label>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="empty-state compact-empty">
            <FolderOpen size={24} />
            <h3>尚未发现目录</h3>
            <p>点击“添加目录”选择一个包含 SKILL.md 的根路径。</p>
          </div>
        )}
      </div>
    </section>
  );
}

function SourcesPage({
  sources,
  checkingSourceIds,
  onAdd,
  onCheck,
}: {
  sources: SourceRecord[];
  checkingSourceIds: string[];
  onAdd: () => void;
  onCheck: (id: string) => void;
}) {
  const available = sources.filter((source) => source.status === "available").length;
  const needsAttention = sources.filter((source) => source.status === "error").length;
  return (
    <section className="page-panel is-active">
      <div className="metric-grid three">
        <Metric label="Git Sources" value={sources.length} detail="仅登记来源，不克隆文件" />
        <Metric label="已解析" value={available} detail="ref 已解析为 commit" good={available > 0} />
        <Metric
          label="需要处理"
          value={needsAttention}
          detail={needsAttention ? "远端或 ref 检查失败" : "没有远端错误"}
          good={!needsAttention}
        />
      </div>
      <div className="surface content-surface source-surface">
        <div className="section-title">
          <div>
            <h2>Remote catalog</h2>
            <p>使用系统 Git 的 ls-remote 检查来源；不会 clone、checkout 或写入 Skill 目录。</p>
          </div>
          <span className="state-label success">READ ONLY</span>
        </div>
        {sources.length ? (
          <div className="source-list">
            {sources.map((source) => {
              const checking = checkingSourceIds.includes(source.id);
              const statusClass =
                source.status === "available"
                  ? "success"
                  : source.status === "error"
                    ? "warn"
                    : "neutral";
              return (
                <article className="source-row" key={source.id}>
                  <span className="source-mark">
                    <GitBranch size={18} />
                  </span>
                  <div className="source-copy">
                    <strong>{source.name}</strong>
                    <code title={source.url}>{source.url}</code>
                    {source.error ? <small className="source-error">{source.error}</small> : null}
                  </div>
                  <div className="source-revision">
                    <span>REQUESTED REF</span>
                    <code>{source.requestedRef}</code>
                    <small>
                      {source.resolvedRevision
                        ? `commit ${source.resolvedRevision.slice(0, 12)}`
                        : "尚未解析 commit"}
                    </small>
                  </div>
                  <div className="source-state">
                    <span className={`state-label ${statusClass}`}>
                      {source.status === "available"
                        ? "AVAILABLE"
                        : source.status === "error"
                          ? "ERROR"
                          : "UNCHECKED"}
                    </span>
                    <small>
                      {source.lastCheckedAt ? shortTime(source.lastCheckedAt) : "等待首次检查"}
                    </small>
                  </div>
                  <button
                    className={`button secondary compact ${checking ? "is-loading" : ""}`}
                    disabled={checking}
                    type="button"
                    onClick={() => onCheck(source.id)}
                  >
                    {checking ? <LoaderCircle size={14} /> : <RefreshCw size={14} />}
                    {checking ? "检查中" : "检查"}
                  </button>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state compact-empty">
            <GitBranch size={25} />
            <h3>还没有 Git Source</h3>
            <p>登记 HTTPS 或 SSH 仓库，并把 branch / tag 解析成明确 commit。</p>
            <button className="button primary" type="button" onClick={onAdd}>
              <Plus size={16} /> 添加 Git Source
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function SourceDialog({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (input: SourceInput) => Promise<SourceRecord>;
}) {
  const [name, setName] = useState("OpenAI Skills");
  const [url, setUrl] = useState("https://github.com/openai/skills.git");
  const [requestedRef, setRequestedRef] = useState("main");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [busy, onClose]);

  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (!busy && event.currentTarget === event.target) onClose();
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDialogError(null);
    setBusy(true);
    try {
      await onSubmit({ name, url, requestedRef });
    } catch (sourceError) {
      setDialogError(toErrorMessage(sourceError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="command-backdrop" role="presentation" onMouseDown={handleBackdrop}>
      <section
        className="modal source-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sourceDialogTitle"
      >
        <form onSubmit={(event) => void submit(event)}>
          <header>
            <div>
              <span className="modal-kicker">ADD GIT SOURCE</span>
              <h2 id="sourceDialogTitle">登记并检查远端来源</h2>
              <p>先验证 URL 与 ref，再保存解析到的 commit。</p>
            </div>
            <button
              className="icon-button"
              disabled={busy}
              type="button"
              aria-label="关闭"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </header>
          <div className="modal-body source-form">
            <label>
              <span className="field-label">显示名称</span>
              <span className="input-with-icon">
                <BookOpen size={16} />
                <input
                  autoFocus
                  required
                  maxLength={80}
                  value={name}
                  placeholder="例如 OpenAI Skills"
                  onChange={(event) => setName(event.target.value)}
                />
              </span>
            </label>
            <label>
              <span className="field-label">Git URL</span>
              <span className="input-with-icon">
                <GitBranch size={16} />
                <input
                  required
                  value={url}
                  placeholder="https://github.com/org/repo.git"
                  spellCheck={false}
                  onChange={(event) => setUrl(event.target.value)}
                />
              </span>
            </label>
            <label>
              <span className="field-label">Branch / tag / ref</span>
              <span className="input-with-icon">
                <GitBranch size={16} />
                <input
                  required
                  maxLength={180}
                  value={requestedRef}
                  placeholder="main"
                  spellCheck={false}
                  onChange={(event) => setRequestedRef(event.target.value)}
                />
              </span>
            </label>
            <div className="preflight-note">
              <ShieldCheck size={16} />
              <div>
                <strong>Restricted preflight</strong>
                <span>
                  仅允许 HTTPS / SSH Git 地址；禁用交互凭据、本地 file 协议和 ext transport，15 秒超时。
                </span>
              </div>
            </div>
            {dialogError ? (
              <div className="modal-error" role="alert">
                <AlertTriangle size={15} /> {dialogError}
              </div>
            ) : null}
          </div>
          <footer>
            <button className="button secondary" disabled={busy} type="button" onClick={onClose}>
              取消
            </button>
            <button
              className={`button primary ${busy ? "is-loading" : ""}`}
              disabled={busy || !name.trim() || !url.trim() || !requestedRef.trim()}
              type="submit"
            >
              {busy ? <LoaderCircle size={16} /> : <ScanLine size={16} />}
              {busy ? "正在检查" : "保存并检查"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function ProfilesPage() {
  return (
    <section className="page-panel is-active">
      <RoadmapSurface
        icon={Layers3}
        title="Profiles 是期望状态，不是目录别名"
        description="一个 Profile 将固定 Agent、目录优先级和 Skill revision，并且应用前必须先展示完整计划。"
        items={["Agent × Skill 分配矩阵", "目录优先级", "固定 revision", "Preview → Apply → Rollback"]}
      />
    </section>
  );
}

function ActivityPage({
  activity,
  databasePath,
  watcherStatus,
}: {
  activity: ActivityRecord[];
  databasePath: string;
  watcherStatus: WatcherStatus;
}) {
  const scanCount = activity.filter((record) => record.kind === "scan").length;
  const failedCount = activity.filter((record) => record.status === "error").length;
  return (
    <section className="page-panel is-active">
      <div className="metric-grid three">
        <Metric label="持久化事件" value={activity.length} detail="最近 80 条" />
        <Metric label="扫描记录" value={scanCount} detail="manual / startup / watcher" />
        <Metric
          label="失败"
          value={failedCount}
          detail={failedCount ? "需要检查上下文" : "没有失败事件"}
          good={!failedCount}
        />
      </div>
      <div className="surface activity-surface">
        <div className="section-title">
          <div>
            <h2>Persistent audit log</h2>
            <p title={databasePath}>
              SQLite Catalog · {compactPath(databasePath)} · 目录监听
              {watcherStatus.active ? ` ${watcherStatus.paths.length} roots` : "未启用"}
            </p>
          </div>
          <span className="state-label success">NO MUTATIONS</span>
        </div>
        {activity.length ? (
          <div className="session-timeline">
            {activity.map((record) => (
              <TimelineItem
                icon={
                  record.kind.startsWith("source")
                    ? GitBranch
                    : record.kind === "directory-preferences"
                      ? Folder
                      : ScanLine
                }
                key={record.id}
                title={record.title}
                detail={record.detail}
                status={record.status}
                time={shortTime(record.createdAt)}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state compact-empty">
            <Activity size={25} />
            <h3>尚无活动记录</h3>
            <p>完成一次本地扫描或 Git Source 检查后会在这里持久化。</p>
          </div>
        )}
      </div>
    </section>
  );
}

function TimelineItem({
  icon: Icon,
  title,
  detail,
  status = "success",
  time,
}: {
  icon: IconComponent;
  title: string;
  detail: string;
  status?: string;
  time: string;
}) {
  return (
    <article className={`session-event is-${status}`}>
      <span>
        {status === "error" ? <AlertTriangle size={17} /> : <Icon size={17} />}
      </span>
      <div>
        <strong>{title}</strong>
        <small>{detail}</small>
      </div>
      <time>{time}</time>
    </article>
  );
}

function SettingsPage({
  catalog,
  watcherStatus,
}: {
  catalog: CatalogBootstrap | null;
  watcherStatus: WatcherStatus;
}) {
  return (
    <section className="page-panel is-active">
      <div className="settings-grid live-settings">
        <PolicyCard
          icon={ShieldCheck}
          title="安全"
          detail="WebView 最小权限"
          rows={["扫描命令只读", "拒绝扫描 HOME 与文件系统根", "单次最多 16 个目录"]}
        />
        <PolicyCard
          icon={FileSearch}
          title="扫描限制"
          detail="避免意外遍历超大目录"
          rows={["最大深度 12", "每个 Root 25,000 entries", "单 Skill 最大 64 MB 哈希输入"]}
        />
        <PolicyCard
          icon={Database}
          title="本地数据"
          detail={`SQLite schema v${catalog?.schemaVersion ?? 1}`}
          rows={[
            "启动先展示缓存快照",
            "扫描结果事务性发布",
            catalog ? compactPath(catalog.databasePath) : "Catalog 初始化中",
          ]}
        />
        <PolicyCard
          icon={Activity}
          title="目录监听"
          detail={watcherStatus.active ? `${watcherStatus.paths.length} 个 Root 生效` : "当前未启用"}
          rows={[
            "450 ms 事件防抖",
            "仅把变化作为重新扫描提示",
            watcherStatus.warning ?? "监听异常会回退为手动扫描",
          ]}
        />
        <PolicyCard
          icon={GitBranch}
          title="Git Source"
          detail="只读远端解析"
          rows={["系统 Git · 参数数组执行", "禁用 file / ext transport", "无交互凭据 · 15 秒超时"]}
        />
        <PolicyCard
          icon={LockKeyhole}
          title="写入门禁"
          detail="尚未开放任何写操作"
          rows={["Source 检查不会 clone", "目录监听不会修改文件", "未来 Apply 前必须预览与回滚"]}
        />
      </div>
    </section>
  );
}

function PolicyCard({
  icon: Icon,
  title,
  detail,
  rows,
}: {
  icon: IconComponent;
  title: string;
  detail: string;
  rows: string[];
}) {
  return (
    <article className="surface settings-card policy-card">
      <header>
        <span className="settings-icon">
          <Icon size={18} />
        </span>
        <div>
          <h2>{title}</h2>
          <p>{detail}</p>
        </div>
      </header>
      <ul>
        {rows.map((row) => (
          <li key={row}>
            <Check size={13} /> {row}
          </li>
        ))}
      </ul>
    </article>
  );
}

function RoadmapSurface({
  icon: Icon,
  title,
  description,
  items,
}: {
  icon: IconComponent;
  title: string;
  description: string;
  items: string[];
}) {
  return (
    <div className="surface roadmap-surface">
      <div className="roadmap-copy">
        <span className="roadmap-icon">
          <Icon size={24} />
        </span>
        <span className="state-label neutral">NEXT MILESTONE</span>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <div className="roadmap-items">
        {items.map((item, index) => (
          <div key={item}>
            <b>{String(index + 1).padStart(2, "0")}</b>
            <span>{item}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PageLoader({ label }: { label: string }) {
  return (
    <section className="page-panel is-active">
      <div className="surface page-loader" role="status">
        <LoaderCircle className="spin" size={24} />
        <strong>{label}</strong>
      </div>
    </section>
  );
}

function CommandPalette({
  query,
  skills,
  onChange,
  onClose,
  onSelectPage,
  onSelectSkill,
}: {
  query: string;
  skills: SkillRecord[];
  onChange: (query: string) => void;
  onClose: () => void;
  onSelectPage: (page: PageId) => void;
  onSelectSkill: (skillId: string) => void;
}) {
  const normalized = query.trim().toLowerCase();
  const pages = Object.entries(PAGE_META).filter(([id, meta]) =>
    `${id} ${meta.title} ${meta.subtitle}`.toLowerCase().includes(normalized),
  ) as Array<[PageId, PageMeta]>;
  const filteredSkills = skills
    .filter((skill) => `${skill.name} ${skill.description}`.toLowerCase().includes(normalized))
    .slice(0, 7);
  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (event.currentTarget === event.target) onClose();
  };

  return (
    <div className="command-backdrop" role="presentation" onMouseDown={handleBackdrop}>
      <section className="command-dialog" role="dialog" aria-modal="true" aria-label="快速打开">
        <div className="command-search">
          <Command size={20} />
          <input
            autoFocus
            placeholder="搜索页面或 Skill…"
            value={query}
            onChange={(event) => onChange(event.target.value)}
          />
          <kbd>esc</kbd>
        </div>
        <div className="command-results">
          {pages.length ? <p>导航</p> : null}
          {pages.map(([id, meta]) => (
            <button key={id} type="button" onClick={() => onSelectPage(id)}>
              <span className="command-icon">
                <ChevronRight size={16} />
              </span>
              <span>
                <strong>{meta.title}</strong>
                <small>{meta.subtitle}</small>
              </span>
              <kbd>↵</kbd>
            </button>
          ))}
          {filteredSkills.length ? <p>Skills</p> : null}
          {filteredSkills.map((skill) => (
            <button key={skill.id} type="button" onClick={() => onSelectSkill(skill.id)}>
              <span className="command-icon">
                <BookOpen size={16} />
              </span>
              <span>
                <strong>{skill.name}</strong>
                <small>{skill.description}</small>
              </span>
              <span className={`state-label ${skill.health === "conflict" ? "warn" : "success"}`}>
                {skill.health === "conflict" ? "冲突" : "一致"}
              </span>
            </button>
          ))}
          {!pages.length && !filteredSkills.length ? (
            <div className="command-empty">没有匹配结果</div>
          ) : null}
        </div>
        <footer>
          <span>
            <kbd>↑↓</kbd> 浏览
          </span>
          <span>
            <kbd>↵</kbd> 打开
          </span>
          <span>SkillMesh 只读目录</span>
        </footer>
      </section>
    </div>
  );
}

export default App;
