# SkillMesh Design System

> Source of truth for the prototype and future desktop app. Page overrides in `pages/` take precedence.

**Updated:** 2026-07-28
**Product:** local-first multi-Agent Skill manager
**Direction:** light native utility · compact · calm · explainable

## Design rationale

The reference image establishes a macOS utility pattern: cool-gray sidebar, white workspace, one blue primary action, segmented controls, hairline borders, and a dense two-line resource table. The generic database suggestion of dark glassmorphism was rejected because it conflicts with both the screenshot and long-session readability.

The distinctive component is the **Location Rail**:

```text
[directory count] ── [revision] ── [Agent stack]
```

It visualizes the path from physical copies to the immutable content revision and its consumers. Conflict rails use a dashed amber connector plus a striped row spine, so color is not the only signal.

## Color tokens

| Token | Value | Use |
|---|---|---|
| `--bg-app` | `#F4F5F7` | window background |
| `--bg-sidebar` | `#F0F2F4` | navigation |
| `--bg-surface` | `#FFFFFF` | panels, dialogs |
| `--bg-soft` | `#F7F8FA` | grouped controls, headers |
| `--bg-selected` | `#E8EAED` | selected navigation |
| `--text-strong` | `#171A1F` | titles, primary values |
| `--text` | `#343A43` | body |
| `--text-muted` | `#687381` | metadata |
| `--border` | `#DCE1E6` | structural borders |
| `--border-soft` | `#EDF0F2` | row dividers |
| `--accent` | `#087EF5` | primary action, focus |
| `--accent-hover` | `#006FDF` | primary hover |
| `--success` | `#167A56` | healthy with icon/text |
| `--warning` | `#99600A` | drift/update with icon/text |
| `--danger` | `#BD3F46` | conflict/failure with icon/text |

Never use a status color without an icon and label. Normal body contrast targets WCAG 2.2 AA.

## Typography

```css
--font-ui: "SF Pro Text", "SF Pro Display", -apple-system,
  BlinkMacSystemFont, "Segoe UI", sans-serif;
--font-mono: ui-monospace, "SFMono-Regular", Consolas, monospace;
```

| Role | Size / weight / line |
|---|---|
| Page title | 30 / 720 / 32 |
| Section title | 15 / 650 / 20 |
| Row title | 13 / 680 / 18 |
| Body | 12–14 / 400–570 / 18–21 |
| Metadata | 10–11 / 400–620 / 14–16 |
| Path/hash | 9–11 / 400 / 14 |

Use tabular numerals for counts, versions, durations, and hashes.

## Spacing and geometry

- Base grid: 4px; preferred scale: 4, 8, 12, 16, 24, 32.
- Sidebar: 248px; header: 96px; page gutter: 24px.
- View bar: 52px; status tabs: 44px; toolbar: 58px; table row: 82px.
- Inspector: 380px embedded at ≥1200px, overlay below that.
- Radius: 6px chip, 8–9px control, 12px panel, 14–16px modal.
- Visible controls may be compact, but pointer/keyboard targets should be 40–44px where critical.

## Elevation

- Structure uses backgrounds and 1px borders before shadow.
- Panel: `0 1px 2px rgb(24 31 40 / 2%)`.
- Popover/modal: `0 18px 50px rgb(24 31 40 / 14%), 0 3px 10px rgb(24 31 40 / 8%)`.
- Never lift table rows on hover; change background only.

## Components

### Buttons

- Primary blue is reserved for the page's most important next action.
- Secondary: near-white fill + neutral border; destructive text remains red on neutral fill.
- Async buttons disable immediately, keep their width, show a spinner and verb.

### Navigation

- Use grouped sidebar navigation with one selected item.
- Counts are quiet text, not notification pills, unless attention is required.
- Cmd/Ctrl+K opens a command palette; `/` focuses Skill search on the Skills page.

### Data table

- One semantic surface; no nested cards around every row.
- Rows contain two information lines and use hairline dividers, not zebra stripes.
- View mode and status filter are separate layers.
- Selection replaces the search toolbar with a bulk toolbar without layout shift.
- When the inspector opens, hide Source before compressing the Location Rail.

### Location Rail

- Order is directory → revision → consumers.
- The compact rail shows count, 6-char revision, and up to three Agent markers.
- Tooltip/inspector exposes full paths and full revision.
- Healthy connector: neutral solid line; conflict: amber dashed line; disabled: faded line.
- Conflict rows add a 3px diagonal stripe spine.

### Inspector

- Tabs: Overview, Locations, Agents.
- Locations are ordered by known precedence and label managed/external/link plus drift.
- If precedence is not known, label it ambiguous rather than inventing an effective result.

### Feedback

- Empty results include a cause and recovery actions.
- Async operations provide pending, success, partial, and failed states.
- Toasts do not steal focus; destructive dialogs name affected Agents and rollback behavior.

## Motion

- 150ms hover/state, 180ms drawer/popover, 220ms modal maximum.
- Use ease-out and short 3–8px translations only when spatial continuity matters.
- `prefers-reduced-motion` removes movement and leaves near-instant opacity changes.

## Responsive behavior

- ≥1200px: full sidebar/table; inspector is a third column.
- 1024–1199px: 216px sidebar; Source folds into Skill metadata; inspector overlays.
- 900–1023px: 72px icon rail; text labels move to tooltips.
- <700px: auxiliary mode; rows become cards and the inspector remains a sheet.
- Never remove search, status filters, conflict marker, or the Location Rail summary.

## Accessibility checklist

- Visible `:focus-visible` ring on every interactive control.
- All icon-only buttons have accessible names; SVG is decorative unless meaningful.
- Minimum 4.5:1 normal-text contrast; status is not color-only.
- Dialog focus is contained by native `<dialog>`; Escape closes the top layer.
- Progress and results use polite live regions; errors use alert semantics.
- Keyboard can navigate, select, inspect, filter, and close without hover.

## Forbidden patterns

- Dark glassmorphism as the default theme.
- Emoji used as interface icons.
- Generic file-system or shell access exposed to the WebView.
- Silent completion, hover-only actions, invisible focus, or layout-shifting hover transforms.
- Treating same-name Skills as identical without source/hash evidence.
