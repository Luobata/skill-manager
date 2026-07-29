(() => {
  "use strict";

  const agentCatalog = {
    "claude-kimi": { id: "claude-kimi", label: "Claude-Kimi", initials: "CK", className: "agent-ck" },
    codex: { id: "codex", label: "Codex", initials: "CX", className: "agent-cx" },
    claude: { id: "claude", label: "Claude Code", initials: "CL", className: "agent-cl" },
  };

  const skills = [
    {
      id: "cart-fe-kb",
      name: "cart-fe-kb",
      description: "购物车前端知识库查询、定位与更新的一手 Skill。",
      namespace: "commerce/cart",
      sourceType: "git",
      source: "team/agent-skills",
      sourceDetail: "main · 7c31e9a",
      revision: "7c31e9a",
      trust: "团队已信任",
      roots: [
        { name: "Managed library", path: "~/.skillmesh/library/cart-fe-kb", mode: "managed", state: "canonical" },
        { name: "Claude-Kimi native", path: "~/.claude/skills/cart-fe-kb", mode: "symlink", state: "effective" },
      ],
      agents: ["claude-kimi", "codex"],
      profiles: 2,
      enabled: true,
      status: "healthy",
      hasUpdate: false,
      tags: ["Knowledge", "Commerce"],
    },
    {
      id: "frontend-design",
      name: "frontend-design",
      description: "创建高质量、可生产使用的前端界面与交互实现。",
      namespace: "design/frontend",
      sourceType: "git",
      source: "team/design-skills",
      sourceDetail: "main · 91ad122",
      revision: "91ad122",
      trust: "团队已信任",
      roots: [
        { name: "Managed library", path: "~/.skillmesh/library/frontend-design", mode: "managed", state: "canonical" },
        { name: "Claude-Kimi native", path: "~/.claude/skills/frontend-design", mode: "copy", state: "drift" },
        { name: "Personal lab", path: "~/Developer/my-skills/frontend-design", mode: "external", state: "shadowed" },
      ],
      agents: ["claude-kimi", "codex", "claude"],
      profiles: 2,
      enabled: true,
      status: "conflict",
      hasUpdate: false,
      tags: ["Design", "UI"],
    },
    {
      id: "skill-creator",
      name: "skill-creator",
      description: "创建、校验和迭代结构清晰的 Agent Skills。",
      namespace: "core/authoring",
      sourceType: "git",
      source: "openai/skills",
      sourceDetail: "pinned · 3f620d8",
      revision: "3f620d8",
      trust: "公开来源",
      roots: [
        { name: "Managed library", path: "~/.skillmesh/library/skill-creator", mode: "managed", state: "canonical" },
        { name: "Codex native", path: "~/.codex/skills/.system/skill-creator", mode: "reference", state: "effective" },
      ],
      agents: ["codex", "claude"],
      profiles: 3,
      enabled: true,
      status: "healthy",
      hasUpdate: true,
      tags: ["Authoring", "Core"],
    },
    {
      id: "browser-automation",
      name: "browser-automation",
      description: "基于视觉理解驱动浏览器完成网页任务与验证。",
      namespace: "automation/browser",
      sourceType: "git",
      source: "team/automation",
      sourceDetail: "stable · a34f287",
      revision: "a34f287",
      trust: "团队已信任",
      roots: [
        { name: "Managed library", path: "~/.skillmesh/library/browser-automation", mode: "managed", state: "canonical" },
      ],
      agents: ["claude-kimi", "codex", "claude"],
      profiles: 1,
      enabled: true,
      status: "healthy",
      hasUpdate: false,
      tags: ["Automation", "Browser"],
    },
    {
      id: "openai-docs",
      name: "openai-docs",
      description: "使用官方资料回答 OpenAI 产品与 API 开发问题。",
      namespace: "openai/docs",
      sourceType: "git",
      source: "openai/skills",
      sourceDetail: "pinned · d124bb7",
      revision: "d124bb7",
      trust: "公开来源",
      roots: [
        { name: "Codex native", path: "~/.codex/skills/.system/openai-docs", mode: "reference", state: "effective" },
      ],
      agents: ["codex"],
      profiles: 2,
      enabled: true,
      status: "healthy",
      hasUpdate: true,
      tags: ["Docs", "OpenAI"],
    },
    {
      id: "as-ppt",
      name: "as-ppt",
      description: "根据主题、需求和资料包生成演示文稿。",
      namespace: "personal/slides",
      sourceType: "local",
      source: "Personal lab",
      sourceDetail: "local · 227df09",
      revision: "227df09",
      trust: "本地外部目录",
      roots: [
        { name: "Personal lab", path: "~/Developer/my-skills/as-ppt", mode: "external", state: "unwatched" },
      ],
      agents: ["claude-kimi"],
      profiles: 0,
      enabled: false,
      status: "disabled",
      hasUpdate: false,
      tags: ["Slides", "Local"],
    },
    {
      id: "design-screenshot",
      name: "design-screenshot",
      description: "分析参考图并生成结构、视觉与交互一致的页面设计。",
      namespace: "design/reference",
      sourceType: "git",
      source: "team/design-skills",
      sourceDetail: "main · b51ac90",
      revision: "b51ac90",
      trust: "团队已信任",
      roots: [
        { name: "Managed library", path: "~/.skillmesh/library/design-screenshot", mode: "managed", state: "canonical" },
        { name: "Claude-Kimi native", path: "~/.claude/skills/design-screenshot", mode: "symlink", state: "effective" },
      ],
      agents: ["claude-kimi", "claude"],
      profiles: 1,
      enabled: true,
      status: "healthy",
      hasUpdate: false,
      tags: ["Design", "Reference"],
    },
    {
      id: "pdf",
      name: "pdf",
      description: "读取、创建、检查、渲染并验证 PDF 文件。",
      namespace: "documents/pdf",
      sourceType: "git",
      source: "openai/skills",
      sourceDetail: "pinned · 5eae302",
      revision: "5eae302",
      trust: "公开来源",
      roots: [
        { name: "Managed library", path: "~/.skillmesh/library/pdf", mode: "managed", state: "canonical" },
      ],
      agents: ["codex", "claude"],
      profiles: 2,
      enabled: true,
      status: "healthy",
      hasUpdate: false,
      tags: ["Documents", "PDF"],
    },
  ];

  const agentDetails = {
    "claude-kimi": {
      label: "Claude-Kimi",
      initials: "CK",
      className: "agent-ck",
      executable: "alias: claude-kimi",
      root: "~/.claude/skills",
      adapter: "claude-compatible@1",
      precedence: "Native root → managed links",
      diagnostics: [
        ["可执行入口", "Shell alias 已发现，可正常调用"],
        ["Skill 根目录", "可读写，7 个已关联位置"],
        ["解析模型", "1 个同名异内容需要确认"],
      ],
    },
    codex: {
      label: "Codex",
      initials: "CX",
      className: "agent-cx",
      executable: "/usr/local/bin/codex",
      root: "~/.codex/skills",
      adapter: "codex@1",
      precedence: "System → user → plugin cache",
      diagnostics: [
        ["可执行入口", "已发现，版本信息可读取"],
        ["Skill 根目录", "包含 .system 与插件缓存"],
        ["解析模型", "所有生效路径均可解释"],
      ],
    },
    claude: {
      label: "Claude Code",
      initials: "CL",
      className: "agent-cl",
      executable: "~/.local/bin/claude",
      root: "~/.claude/skills",
      adapter: "claude-code@1",
      precedence: "Project → user",
      diagnostics: [
        ["可执行入口", "已发现，健康检查通过"],
        ["Skill 根目录", "共享 Claude-compatible 根"],
        ["解析模型", "项目级覆盖尚未启用"],
      ],
    },
  };

  const pageMeta = {
    skills: {
      eyebrow: "LIBRARY / LOCAL",
      title: "Skills",
      subtitle: "8 个逻辑 Skill，分布在 4 个目录并服务于 3 个 Agent",
      actions: [
        { id: "import", label: "导入", icon: "plus", primary: true },
        { id: "scan", label: "扫描本地", icon: "scan" },
        { id: "refresh", label: "刷新", icon: "refresh" },
      ],
    },
    sources: {
      eyebrow: "LIBRARY / ORIGINS",
      title: "Sources",
      subtitle: "固定内容来源与 revision，部署目标在 Skills 中管理",
      actions: [{ id: "import", label: "添加来源", icon: "plus", primary: true }],
    },
    agents: {
      eyebrow: "WORKSPACE / RUNTIMES",
      title: "Agents",
      subtitle: "3 个本地实例已发现，解析规则由适配器解释",
      actions: [
        { id: "detect-agents", label: "重新发现", icon: "scan" },
        { id: "run-diagnostics", label: "运行诊断", icon: "activity", primary: true },
      ],
    },
    directories: {
      eyebrow: "WORKSPACE / ROOTS",
      title: "Directories",
      subtitle: "4 个授权根目录；优先级、权限和监控策略彼此独立",
      actions: [{ id: "add-root", label: "添加目录", icon: "plus", primary: true }],
    },
    profiles: {
      eyebrow: "WORKSPACE / DESIRED STATE",
      title: "Profiles",
      subtitle: "将 Agent、目录与固定 revision 组合成可重复应用的环境",
      actions: [{ id: "new-profile", label: "新建 Profile", icon: "plus", primary: true }],
    },
    activity: {
      eyebrow: "OPERATIONS / AUDIT",
      title: "Activity",
      subtitle: "所有扫描、写入、补偿与回滚都有本地记录",
      actions: [{ id: "refresh-activity", label: "刷新", icon: "refresh" }],
    },
    settings: {
      eyebrow: "PREFERENCES / LOCAL",
      title: "Settings",
      subtitle: "安全策略优先；路径与会话信息默认不离开本机",
      actions: [],
    },
  };

  const state = {
    page: "skills",
    view: "list",
    status: "all",
    query: "",
    selected: new Set(),
    selectedSkillId: null,
    inspectorTab: "overview",
    filters: { sources: new Set(), agents: new Set() },
  };

  const elements = {
    pageTitle: document.querySelector("#pageTitle"),
    pageSubtitle: document.querySelector("#pageSubtitle"),
    pageEyebrow: document.querySelector("#pageEyebrow"),
    pageActions: document.querySelector("#pageActions"),
    rows: document.querySelector("#skillRows"),
    search: document.querySelector("#skillSearch"),
    selectAll: document.querySelector("#selectAll"),
    standardToolbar: document.querySelector("#standardToolbar"),
    bulkToolbar: document.querySelector("#bulkToolbar"),
    selectedCount: document.querySelector("#selectedCount"),
    activeFilters: document.querySelector("#activeFilters"),
    filterCount: document.querySelector("#filterCount"),
    inspector: document.querySelector("#skillInspector"),
    inspectorContent: document.querySelector("#inspectorContent"),
    scrim: document.querySelector("#mobileScrim"),
    importDialog: document.querySelector("#importDialog"),
    filterDialog: document.querySelector("#filterDialog"),
    commandDialog: document.querySelector("#commandDialog"),
    commandInput: document.querySelector("#commandInput"),
    commandResults: document.querySelector("#commandResults"),
    toastRegion: document.querySelector("#toastRegion"),
  };

  const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const escapeHTML = (value) => String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" }[char]));

  function filteredSkills() {
    const query = state.query.trim().toLocaleLowerCase("zh-CN");
    return skills.filter((skill) => {
      if (state.status === "updates" && !skill.hasUpdate) return false;
      if (state.status === "conflict" && skill.status !== "conflict") return false;
      if (state.status === "disabled" && skill.enabled) return false;
      if (state.filters.sources.size && !state.filters.sources.has(skill.sourceType)) return false;
      if (state.filters.agents.size && !skill.agents.some((agent) => state.filters.agents.has(agent))) return false;
      if (!query) return true;
      const haystack = [skill.name, skill.description, skill.namespace, skill.source, ...skill.tags, ...skill.roots.map((root) => root.path)].join(" ").toLocaleLowerCase("zh-CN");
      return haystack.includes(query);
    });
  }

  function statusPresentation(skill) {
    if (!skill.enabled) return { label: "已停用", detail: "不分配给 Agent", className: "neutral", icon: "pause" };
    if (skill.status === "conflict") return { label: "需要处理", detail: "同名异内容", className: "danger", icon: "alert" };
    if (skill.hasUpdate) return { label: "有可用更新", detail: "当前版本仍生效", className: "warn", icon: "refresh" };
    return { label: "正常", detail: "解析结果明确", className: "success", icon: "check" };
  }

  function renderAgentOrbs(agentIds) {
    return agentIds.map((agentId) => {
      const agent = agentCatalog[agentId];
      return `<span class="agent-orb ${agent.className}" title="${escapeHTML(agent.label)}">${agent.initials}</span>`;
    }).join("");
  }

  function renderSkillRow(skill, contextLabel = "") {
    const status = statusPresentation(skill);
    const routeState = !skill.enabled ? "disabled" : skill.status === "conflict" ? "conflict" : "";
    const checked = state.selected.has(skill.id);
    const isOpen = state.selectedSkillId === skill.id;
    const rootLabel = contextLabel || `${skill.roots.length} root${skill.roots.length > 1 ? "s" : ""}`;
    const routeCaption = contextLabel || `${skill.roots.length} 个目录 · ${skill.agents.length} 个 Agent · ${skill.profiles} Profiles`;
    return `
      <div class="table-row skill-row${checked ? " is-selected" : ""}${isOpen ? " is-open" : ""}${skill.status === "conflict" ? " is-conflict" : ""}" role="row" data-skill-id="${skill.id}" tabindex="0" aria-label="打开 ${escapeHTML(skill.name)} 详情">
        <div role="cell"><label class="check-wrap" title="选择 ${escapeHTML(skill.name)}"><input type="checkbox" data-select-skill="${skill.id}" ${checked ? "checked" : ""}/><span></span></label></div>
        <div role="cell"><div class="skill-main"><span class="skill-glyph ${skill.sourceType === "local" ? "local" : ""}">${icon(skill.sourceType === "local" ? "folder" : "book")}</span><span class="skill-copy"><span class="skill-name-line"><strong>${escapeHTML(skill.name)}</strong><span class="mini-tag">${escapeHTML(skill.tags[0])}</span></span><span>${escapeHTML(skill.description)}</span></span></div></div>
        <div role="cell" class="source-column"><span class="source-copy"><strong>${icon(skill.sourceType === "local" ? "folder" : "git")}<span>${escapeHTML(skill.source)}</span></strong><span>${escapeHTML(skill.sourceDetail)}</span></span></div>
        <div role="cell"><div class="route-cell"><div class="route-rail ${routeState}"><span class="root-node" title="${escapeHTML(skill.roots.map((root) => root.path).join("\n"))}">${icon("folder")}${escapeHTML(rootLabel)}</span><span class="route-line"></span><span class="route-revision" title="revision ${escapeHTML(skill.revision)}">${escapeHTML(skill.revision.slice(0, 6))}</span><span class="route-line"></span><span class="route-agents">${renderAgentOrbs(skill.agents)}</span></div><span class="route-caption">${escapeHTML(routeCaption)}</span></div></div>
        <div role="cell"><span class="status-copy"><strong class="status-line ${status.className}">${icon(status.icon)}${status.label}</strong><span>${status.detail}</span></span></div>
        <div role="cell"><button class="row-action" type="button" data-more-skill="${skill.id}" aria-label="${escapeHTML(skill.name)} 更多操作">${icon("more")}</button></div>
      </div>`;
  }

  function renderSkills() {
    const visibleSkills = filteredSkills();
    let html = "";

    if (!visibleSkills.length) {
      html = `<div class="empty-state"><span class="empty-icon">${icon("search")}</span><h3>没有符合条件的 Skill</h3><p>尝试清除搜索词或筛选；如果刚添加了目录，可以重新扫描。</p><button class="text-button" type="button" data-empty-reset>清除全部条件</button></div>`;
    } else if (state.view === "list") {
      html = visibleSkills.map((skill) => renderSkillRow(skill)).join("");
    } else {
      const groups = new Map();
      visibleSkills.forEach((skill) => {
        if (state.view === "directory") {
          skill.roots.forEach((root) => {
            if (!groups.has(root.name)) groups.set(root.name, []);
            groups.get(root.name).push({ skill, context: root.mode });
          });
        } else {
          skill.agents.forEach((agentId) => {
            const agent = agentCatalog[agentId];
            if (!groups.has(agent.label)) groups.set(agent.label, []);
            groups.get(agent.label).push({ skill, context: agent.label });
          });
        }
      });
      html = [...groups.entries()].map(([group, entries]) => {
        const groupIcon = state.view === "directory" ? "folder" : "agent";
        return `<div class="group-heading">${icon(groupIcon)}${escapeHTML(group)}<span>${entries.length} ${state.view === "directory" ? "locations" : "assigned Skills"}</span></div>${entries.map(({ skill, context }) => renderSkillRow(skill, context)).join("")}`;
      }).join("");
    }

    elements.rows.innerHTML = html;
    const visibleIds = new Set(visibleSkills.map((skill) => skill.id));
    const selectedVisible = [...state.selected].filter((id) => visibleIds.has(id)).length;
    elements.selectAll.checked = visibleSkills.length > 0 && selectedVisible === visibleSkills.length;
    elements.selectAll.indeterminate = selectedVisible > 0 && selectedVisible < visibleSkills.length;
    updateBulkToolbar();
    renderActiveFilters();
  }

  function updateCounts() {
    document.querySelector("#countAll").textContent = skills.length;
    document.querySelector("#countUpdates").textContent = skills.filter((skill) => skill.hasUpdate).length;
    document.querySelector("#countConflicts").textContent = skills.filter((skill) => skill.status === "conflict").length;
    document.querySelector("#countDisabled").textContent = skills.filter((skill) => !skill.enabled).length;
  }

  function updateBulkToolbar() {
    const hasSelection = state.selected.size > 0;
    elements.standardToolbar.hidden = hasSelection;
    elements.bulkToolbar.hidden = !hasSelection;
    elements.selectedCount.textContent = state.selected.size;
  }

  function renderActiveFilters() {
    const chips = [];
    state.filters.sources.forEach((source) => chips.push({ key: `source:${source}`, label: source === "git" ? "来源：Git" : "来源：本地" }));
    state.filters.agents.forEach((agentId) => chips.push({ key: `agent:${agentId}`, label: `Agent：${agentCatalog[agentId].label}` }));
    elements.activeFilters.hidden = chips.length === 0;
    elements.filterCount.hidden = chips.length === 0;
    elements.filterCount.textContent = chips.length;
    elements.activeFilters.innerHTML = chips.map((chip) => `<button type="button" data-remove-filter="${chip.key}">${escapeHTML(chip.label)}${icon("x")}</button>`).join("");
  }

  function renderPageActions() {
    const meta = pageMeta[state.page];
    elements.pageActions.innerHTML = meta.actions.map((action) => `<button class="button ${action.primary ? "primary" : "secondary"}" type="button" data-header-action="${action.id}">${icon(action.icon)}<span class="action-label">${escapeHTML(action.label)}</span></button>`).join("");
  }

  function navigate(page) {
    if (!pageMeta[page]) return;
    state.page = page;
    document.querySelectorAll(".nav-item[data-page]").forEach((item) => item.classList.toggle("is-active", item.dataset.page === page));
    document.querySelectorAll(".page-panel").forEach((panel) => panel.classList.toggle("is-active", panel.dataset.pagePanel === page));
    const meta = pageMeta[page];
    elements.pageTitle.textContent = meta.title;
    elements.pageSubtitle.textContent = meta.subtitle;
    elements.pageEyebrow.textContent = meta.eyebrow;
    renderPageActions();
    closeInspector();
    document.querySelector(".page-scroll").scrollTop = 0;
    if (page === "agents") renderAgentDetail("claude-kimi");
  }

  function openInspector(skillId, tab = "overview") {
    const skill = skills.find((item) => item.id === skillId);
    if (!skill) return;
    state.selectedSkillId = skillId;
    state.inspectorTab = tab;
    document.body.classList.add("inspector-open");
    elements.inspector.setAttribute("aria-hidden", "false");
    if (window.matchMedia("(max-width: 1199px)").matches) elements.scrim.hidden = false;
    renderInspector();
    renderSkills();
  }

  function closeInspector() {
    state.selectedSkillId = null;
    document.body.classList.remove("inspector-open");
    elements.inspector.setAttribute("aria-hidden", "true");
    elements.scrim.hidden = true;
    if (state.page === "skills") renderSkills();
  }

  function renderInspector() {
    const skill = skills.find((item) => item.id === state.selectedSkillId);
    if (!skill) return;
    const status = statusPresentation(skill);
    const body = renderInspectorBody(skill);
    elements.inspectorContent.innerHTML = `
      <div class="inspector-header">
        <div class="inspector-header-top">
          <div class="inspector-title"><span class="skill-glyph ${skill.sourceType === "local" ? "local" : ""}">${icon(skill.sourceType === "local" ? "folder" : "book")}</span><div><h2>${escapeHTML(skill.name)}</h2><p>${escapeHTML(skill.namespace)} · ${escapeHTML(skill.revision)}</p></div></div>
          <button class="icon-button" type="button" data-close-inspector aria-label="关闭详情">${icon("x")}</button>
        </div>
        <div class="inspector-actions"><button class="button primary compact" type="button" data-inspector-action="assign">分配到…</button><button class="button secondary compact" type="button" data-inspector-action="more">${icon("more")}<span class="sr-only">更多操作</span></button></div>
      </div>
      <div class="inspector-tabs" role="tablist" aria-label="Skill 详情标签">
        <button type="button" class="${state.inspectorTab === "overview" ? "is-active" : ""}" data-inspector-tab="overview">概览</button>
        <button type="button" class="${state.inspectorTab === "locations" ? "is-active" : ""}" data-inspector-tab="locations">位置 ${skill.roots.length}</button>
        <button type="button" class="${state.inspectorTab === "agents" ? "is-active" : ""}" data-inspector-tab="agents">Agents ${skill.agents.length}</button>
      </div>
      <div class="inspector-body" data-status-class="${status.className}">${body}</div>`;
  }

  function renderInspectorBody(skill) {
    if (state.inspectorTab === "locations") {
      return `${skill.status === "conflict" ? `<div class="conflict-callout">${icon("alert")}<div><strong>位置内容不一致</strong><span>以下位置具有相同名称但不同 tree hash。选择 canonical revision 前不会自动覆盖。</span></div></div>` : ""}<div class="detail-block"><span>Resolution order</span><div class="location-list">${skill.roots.map((root, index) => `<article class="location-card"><b>${index + 1}</b><div><strong>${escapeHTML(root.name)} · ${escapeHTML(root.mode)}</strong><code>${escapeHTML(root.path)}</code><em>${escapeHTML(root.state)}</em></div></article>`).join("")}</div></div>`;
    }

    if (state.inspectorTab === "agents") {
      return `<div class="detail-block"><span>Effective resolution</span><div class="resolution-list">${skill.agents.map((agentId, index) => {
        const agent = agentCatalog[agentId];
        const ambiguous = skill.status === "conflict" && index === 0;
        return `<article class="resolution-card"><span class="agent-orb ${agent.className}">${agent.initials}</span><div><strong>${escapeHTML(agent.label)}</strong><small>${ambiguous ? "检测到 2 个候选 revision" : `${skill.revision} · 解析明确`}</small></div><b class="state-label ${ambiguous ? "warn" : "success"}">${ambiguous ? "待确认" : "Effective"}</b></article>`;
      }).join("")}</div></div><div class="detail-block"><span>Scope note</span><p>对单个 Agent 解决冲突不会改变其他 Agent；Profile 应用前会重新计算全部目标。</p></div>`;
    }

    const status = statusPresentation(skill);
    return `${skill.status === "conflict" ? `<div class="conflict-callout">${icon("alert")}<div><strong>同名异内容，需要选择生效版本</strong><span>Claude-Kimi 原生目录中的副本有本地修改；当前不会自动更新。</span></div></div>` : ""}
      <div class="detail-summary"><div><span>Status</span><strong class="status-line ${status.className}">${icon(status.icon)}${status.label}</strong></div><div><span>Revision</span><strong>${escapeHTML(skill.revision)}</strong></div><div><span>Locations</span><strong>${skill.roots.length} 个物理位置</strong></div><div><span>Consumers</span><strong>${skill.agents.length} Agents · ${skill.profiles} Profiles</strong></div></div>
      <div class="detail-block"><span>Description</span><p>${escapeHTML(skill.description)}</p></div>
      <div class="detail-block"><span>Source</span><p>${escapeHTML(skill.source)}<br/>${escapeHTML(skill.sourceDetail)}</p><div class="trust-row">${icon("shield")}${escapeHTML(skill.trust)} · 内容只读解析</div></div>
      <div class="detail-block"><span>Tags</span><p>${skill.tags.map((tag) => `<span class="mini-tag">${escapeHTML(tag)}</span>`).join(" ")}</p></div>`;
  }

  function renderAgentDetail(agentId) {
    const detail = agentDetails[agentId];
    if (!detail) return;
    document.querySelectorAll("[data-agent-select]").forEach((button) => button.classList.toggle("is-active", button.dataset.agentSelect === agentId));
    document.querySelector("#agentDetail").innerHTML = `
      <div class="agent-detail-header"><span class="agent-orb ${detail.className}">${detail.initials}</span><div><h2>${escapeHTML(detail.label)}</h2><p>${escapeHTML(detail.adapter)} · 健康</p></div><b class="state-label success">可用</b></div>
      <div class="agent-facts"><div><span>Executable</span><code>${escapeHTML(detail.executable)}</code></div><div><span>Native root</span><code>${escapeHTML(detail.root)}</code></div><div><span>Adapter</span><code>${escapeHTML(detail.adapter)}</code></div><div><span>Precedence</span><code>${escapeHTML(detail.precedence)}</code></div></div>
      <div class="diagnostic-list">${detail.diagnostics.map(([title, note]) => `<div class="diagnostic-row">${icon("check")}<span><strong>${escapeHTML(title)}</strong><small>${escapeHTML(note)}</small></span></div>`).join("")}</div>`;
  }

  function showToast(title, description, type = "success") {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `${icon(type === "warn" ? "alert" : "check")}<div><strong>${escapeHTML(title)}</strong><span>${escapeHTML(description)}</span></div>`;
    elements.toastRegion.appendChild(toast);
    window.setTimeout(() => {
      toast.classList.add("is-leaving");
      window.setTimeout(() => toast.remove(), 180);
    }, 3600);
  }

  function simulateHeaderAction(button, title, description) {
    if (!button || button.disabled) return;
    const original = button.innerHTML;
    button.disabled = true;
    button.classList.add("is-loading");
    button.innerHTML = `${icon("refresh")}<span class="action-label">处理中…</span>`;
    window.setTimeout(() => {
      button.disabled = false;
      button.classList.remove("is-loading");
      button.innerHTML = original;
      showToast(title, description);
    }, 900);
  }

  function handleHeaderAction(action, button) {
    if (action === "import") {
      elements.importDialog.showModal();
      window.setTimeout(() => document.querySelector("#sourceInput").focus(), 0);
      return;
    }
    if (action === "scan") return simulateHeaderAction(button, "扫描完成", "4 个根目录：新增 0、变化 0、发现 1 个既有冲突。");
    if (action === "refresh") return simulateHeaderAction(button, "视图已刷新", "索引快照与目录状态已重新同步。");
    if (action === "detect-agents") return simulateHeaderAction(button, "发现完成", "Claude-Kimi、Codex 与 Claude Code 均可用。");
    if (action === "run-diagnostics") return simulateHeaderAction(button, "诊断通过", "3 个 Agent 可执行，1 个解析冲突仍需人工确认。");
    if (action === "add-root") return showToast("添加目录", "真实产品会在此打开系统目录选择器。");
    if (action === "new-profile") return showToast("新建 Profile", "下一步将选择 Agent、目录、Skill 与部署策略。");
    if (action === "refresh-activity") return simulateHeaderAction(button, "活动已刷新", "操作记录为最新本地快照。");
  }

  function openCommandPalette() {
    if (!elements.commandDialog.open) elements.commandDialog.showModal();
    elements.commandInput.value = "";
    filterCommands("");
    window.setTimeout(() => elements.commandInput.focus(), 0);
  }

  function filterCommands(query) {
    const normalized = query.trim().toLowerCase();
    const buttons = [...elements.commandResults.querySelectorAll("button")];
    buttons.forEach((button) => {
      button.hidden = normalized && !button.textContent.toLowerCase().includes(normalized);
      button.classList.remove("is-highlighted");
    });
    const firstVisible = buttons.find((button) => !button.hidden);
    if (firstVisible) firstVisible.classList.add("is-highlighted");
  }

  function executeCommand(command) {
    elements.commandDialog.close();
    const [type, value] = command.split(":");
    if (type === "navigate") return navigate(value);
    if (value === "import") return elements.importDialog.showModal();
    if (value === "scan") {
      navigate("skills");
      const scanButton = document.querySelector('[data-header-action="scan"]');
      return handleHeaderAction("scan", scanButton);
    }
  }

  document.addEventListener("click", (event) => {
    const closeDialog = event.target.closest("[data-close-dialog]");
    if (closeDialog) {
      document.querySelector(`#${closeDialog.dataset.closeDialog}`)?.close();
      return;
    }

    const navItem = event.target.closest("[data-page]");
    if (navItem) return navigate(navItem.dataset.page);

    const headerAction = event.target.closest("[data-header-action]");
    if (headerAction) return handleHeaderAction(headerAction.dataset.headerAction, headerAction);

    const row = event.target.closest(".skill-row");
    if (row && !event.target.closest("button, input, label")) return openInspector(row.dataset.skillId);

    const moreSkill = event.target.closest("[data-more-skill]");
    if (moreSkill) return openInspector(moreSkill.dataset.moreSkill);

    const inspectorTab = event.target.closest("[data-inspector-tab]");
    if (inspectorTab) {
      state.inspectorTab = inspectorTab.dataset.inspectorTab;
      return renderInspector();
    }

    if (event.target.closest("[data-close-inspector]")) return closeInspector();

    const inspectorAction = event.target.closest("[data-inspector-action]");
    if (inspectorAction) return showToast(inspectorAction.dataset.inspectorAction === "assign" ? "创建分配计划" : "更多操作", "原型不会写入文件；真实流程会先展示目标路径与生效结果。");

    const viewButton = event.target.closest("[data-view]");
    if (viewButton) {
      state.view = viewButton.dataset.view;
      document.querySelectorAll("[data-view]").forEach((button) => button.classList.toggle("is-active", button === viewButton));
      return renderSkills();
    }

    const statusButton = event.target.closest("[data-status]");
    if (statusButton) {
      state.status = statusButton.dataset.status;
      document.querySelectorAll("[data-status]").forEach((button) => {
        const active = button === statusButton;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", String(active));
      });
      return renderSkills();
    }

    const statusShortcut = event.target.closest("[data-status-shortcut]");
    if (statusShortcut) {
      state.status = statusShortcut.dataset.statusShortcut;
      document.querySelectorAll("[data-status]").forEach((button) => {
        const active = button.dataset.status === state.status;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", String(active));
      });
      return renderSkills();
    }

    const removeFilter = event.target.closest("[data-remove-filter]");
    if (removeFilter) {
      const [type, value] = removeFilter.dataset.removeFilter.split(":");
      state.filters[type === "source" ? "sources" : "agents"].delete(value);
      syncFilterDialog();
      return renderSkills();
    }

    if (event.target.closest("[data-empty-reset]")) {
      state.query = "";
      elements.search.value = "";
      state.filters.sources.clear();
      state.filters.agents.clear();
      state.status = "all";
      document.querySelectorAll("[data-status]").forEach((button) => button.classList.toggle("is-active", button.dataset.status === "all"));
      syncFilterDialog();
      return renderSkills();
    }

    const bulkAction = event.target.closest("[data-bulk-action]");
    if (bulkAction) return showToast("已生成批量预演", `${state.selected.size} 个 Skill · 操作：${bulkAction.textContent.trim()}。`);

    const agentSelect = event.target.closest("[data-agent-select]");
    if (agentSelect) return renderAgentDetail(agentSelect.dataset.agentSelect);

    const profileButton = event.target.closest("[data-profile]");
    if (profileButton) return showToast("Profile 预演已准备", "3 项期望状态差异；原型不会执行真实写入。");

    const action = event.target.closest("[data-action]");
    if (action) return showToast("操作已触发", `${action.textContent.trim()}：真实产品会打开对应的计划或详情。`);

    const command = event.target.closest("[data-command]");
    if (command) return executeCommand(command.dataset.command);
  });

  document.addEventListener("change", (event) => {
    const selectSkill = event.target.closest("[data-select-skill]");
    if (selectSkill) {
      if (selectSkill.checked) state.selected.add(selectSkill.dataset.selectSkill);
      else state.selected.delete(selectSkill.dataset.selectSkill);
      return renderSkills();
    }

    if (event.target === elements.selectAll) {
      filteredSkills().forEach((skill) => event.target.checked ? state.selected.add(skill.id) : state.selected.delete(skill.id));
      return renderSkills();
    }

    if (event.target.closest(".switch")) {
      showToast(event.target.checked ? "监控已启用" : "监控已关闭", "原型仅更新视觉状态，没有修改系统设置。");
    }
  });

  elements.search.addEventListener("input", (event) => {
    state.query = event.target.value;
    renderSkills();
  });

  document.querySelector("#clearSelection").addEventListener("click", () => {
    state.selected.clear();
    renderSkills();
  });

  document.querySelector("#filterButton").addEventListener("click", () => elements.filterDialog.showModal());
  document.querySelector("#checkUpdatesButton").addEventListener("click", (event) => simulateHeaderAction(event.currentTarget, "检查完成", "2 个 Skill 有可用更新；本地漂移项已跳过。"));
  document.querySelector("#quickOpenButton").addEventListener("click", openCommandPalette);
  elements.scrim.addEventListener("click", closeInspector);

  document.querySelectorAll("[data-import-type]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-import-type]").forEach((item) => item.classList.toggle("is-active", item === button));
      const input = document.querySelector("#sourceInput");
      const values = {
        git: ["https://github.com/openai/skills", "来源地址"],
        local: ["~/Developer/my-skills", "本地目录"],
        archive: ["~/Downloads/skills.zip", "压缩包路径"],
      };
      input.value = values[button.dataset.importType][0];
      document.querySelector(".field-label").textContent = values[button.dataset.importType][1];
    });
  });

  document.querySelector("#importForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!document.querySelector("#sourceInput").value.trim()) return;
    elements.importDialog.close();
    showToast("来源预检完成", "发现 2 个 Skills；未检测到路径越界，下一步可选择目标 Agent。");
  });

  function syncFilterDialog() {
    document.querySelectorAll('#filterForm input[name="source"]').forEach((input) => { input.checked = state.filters.sources.has(input.value); });
    document.querySelectorAll('#filterForm input[name="agent"]').forEach((input) => { input.checked = state.filters.agents.has(input.value); });
  }

  document.querySelector("#filterForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.filters.sources = new Set([...document.querySelectorAll('#filterForm input[name="source"]:checked')].map((input) => input.value));
    state.filters.agents = new Set([...document.querySelectorAll('#filterForm input[name="agent"]:checked')].map((input) => input.value));
    elements.filterDialog.close();
    renderSkills();
  });

  document.querySelector("#resetFilters").addEventListener("click", () => {
    state.filters.sources.clear();
    state.filters.agents.clear();
    syncFilterDialog();
  });

  elements.commandInput.addEventListener("input", (event) => filterCommands(event.target.value));
  elements.commandInput.addEventListener("keydown", (event) => {
    const buttons = [...elements.commandResults.querySelectorAll("button:not([hidden])")];
    if (!buttons.length) return;
    let index = buttons.findIndex((button) => button.classList.contains("is-highlighted"));
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      buttons[index]?.classList.remove("is-highlighted");
      index = event.key === "ArrowDown" ? (index + 1) % buttons.length : (index - 1 + buttons.length) % buttons.length;
      buttons[index].classList.add("is-highlighted");
      buttons[index].scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const highlighted = buttons.find((button) => button.classList.contains("is-highlighted")) || buttons[0];
      executeCommand(highlighted.dataset.command);
    }
  });

  document.addEventListener("keydown", (event) => {
    const targetIsInput = event.target.matches("input, textarea, select, [contenteditable='true']");
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openCommandPalette();
    }
    if (event.key === "/" && !targetIsInput && state.page === "skills") {
      event.preventDefault();
      elements.search.focus();
    }
    if (event.key === "Escape" && state.selectedSkillId && !document.querySelector("dialog[open]")) closeInspector();
    const row = event.target.closest(".skill-row");
    if (row && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openInspector(row.dataset.skillId);
    }
  });

  window.addEventListener("resize", () => {
    if (state.selectedSkillId) elements.scrim.hidden = !window.matchMedia("(max-width: 1199px)").matches;
  });

  updateCounts();
  renderPageActions();
  renderSkills();
  renderAgentDetail("claude-kimi");
})();
