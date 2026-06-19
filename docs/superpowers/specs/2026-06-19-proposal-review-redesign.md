# Proposal Review Screen Redesign

## Overview

Visual reskin of the full-screen proposal review overlay (`AiProposalReview.vue`) to match the High Tide copper/display-font design language. The major functional addition is a prose-friendly GitHub-style diff view for body content changes. Layout changes from two-column to unified single-column.

## Scope

**In scope:**
- `components/AiProposalReview.vue` -- full visual reskin + diff view + layout restructure

**Out of scope:**
- `composables/useAiChat.ts` -- no logic changes
- Server routes -- no changes
- `AiChatPanel.vue`, `AiProposalCard.vue` -- already reskinned

## Design Decisions

All decisions made via visual companion mockups.

### 1. Layout: Unified Single Column

Replace the two-column layout (frontmatter left, body right) with a single centered scrollable column (max-width ~720px). Frontmatter changes appear first, then body content below. Sections separated by centered copper gradient dividers.

**Rationale:** The two-column layout wastes space on wide screens and cramps the body diff on narrow ones. A single column gives the body diff room to breathe and creates a natural reading flow: reasoning, then field changes, then body changes.

### 2. Topbar

Mirrors the entity detail page pattern:
- **Left:** "Back to chat" muted text link with ArrowLeft icon (no pill/border, same style as entity detail page action links)
- **Center:** Entity type badge (entity-type colored, uppercase) + entity name in display font (16px)
- **Right:** "Reject All" muted text link + "Apply N of M Changes" copper button
- **Bottom:** Centered copper gradient divider (`linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.35), transparent)`)
- Remove the "Pending review" status badge -- redundant since the screen only shows for pending proposals

### 3. Reasoning Section

- Copper display font label: "QUILL'S REASONING" (`font-family: var(--font-display); font-size: 9px; text-transform: uppercase; letter-spacing: 1.5px; color: var(--accent)`)
- Reasoning text: `font-size: 12px; color: var(--text-secondary); font-style: italic; line-height: 1.7`
- Separated from content below by centered copper gradient divider

### 4. Frontmatter Changes Section

- Copper display font section label: "FRONTMATTER CHANGES"
- Each field as a row with bottom border (`1px solid rgba(208, 152, 92, 0.08)`)
- Field name in display font (`font-size: 12px; color: var(--text-primary)`)
- Old value: red left border (`3px solid rgba(192, 64, 64, 0.35)`), red-tinted background (`rgba(192, 64, 64, 0.06)`), strikethrough, muted opacity
- New value (editable textarea): green left border (`3px solid rgba(58, 122, 74, 0.45)`), green-tinted background (`rgba(58, 122, 74, 0.07)`), green text
- Accept/reject buttons: small squares (22px), border-radius 5px. Accept active: green border + green background tint. Reject active: red border + red background tint. Inactive: `border: 1px solid var(--border)`
- Edit hint: `font-size: 10px; color: var(--text-muted); font-style: italic`
- Image attachment row: same accept/reject pattern, thumbnail + filename

### 5. Body Content Section: Diff View (New Feature)

The major functional addition. Three view modes toggled by Diff / View / Edit tabs:

**Diff mode (new, default when body has changes):**
- Computes a line-by-line diff between old and new body content
- Uses a diff library (`diff` npm package, `diffLines()` function) to compute changes
- Renders in the body font (not monospace) as flowing prose
- Added blocks: green left border (`3px solid rgba(58, 122, 74, 0.45)`), subtle green background (`rgba(58, 122, 74, 0.07)`), green text, `border-radius: 0 6px 6px 0`
- Removed blocks: red left border (`3px solid rgba(192, 64, 64, 0.35)`), subtle red background (`rgba(192, 64, 64, 0.06)`), red text with strikethrough, muted opacity
- Unchanged blocks: muted text (`color: var(--text-secondary)`)
- Markdown headings within diff blocks render in display font
- Context collapsing: unchanged sections longer than 6 lines show first 3 and last 3 with a "Show N more lines" expander between them (stretch goal -- implement only if straightforward)

**View mode (existing, restyled):**
- Rendered markdown preview via WikilinkBody component (existing behavior)
- Styled to match entity detail body content: display font headings with copper gradient underlines, copper blockquote borders

**Edit mode (existing, restyled):**
- Raw textarea for editing the proposed body text
- Transparent background, copper border on focus (matching chat input style)

**Mode toggle:** Three text tabs (Diff / View / Edit). Active tab gets copper background tint (`rgba(208, 152, 92, 0.12)`) and copper text. Inactive tabs are muted. Separated from accept/reject buttons by a vertical divider (`1px solid var(--border)`, 14px tall).

**Accept/reject buttons:** Same 22px square pattern as frontmatter fields, positioned to the right of the mode toggle.

### 6. Bottom Status Bar

- Left-aligned copper gradient divider above
- Italic muted text describing current mode: "Rendered preview -- switch to Edit to modify" / "Editable -- make any changes before accepting" / "Showing changes between original and proposed body"
- Same pattern as existing `body-edit-bar`

### 7. Background and Chrome

- Full overlay background: `var(--bg-primary)` (already correct)
- No `var(--bg-secondary)` backgrounds on topbar or section headers -- everything lives on the primary dark background
- Remove all `border-bottom: 1px solid var(--border)` dividers; replace with copper gradient dividers where needed

## CSS Patterns Reference

Reuse established High Tide patterns:
- **Copper gradient divider (centered):** `linear-gradient(90deg, transparent, rgba(208, 152, 92, 0.35), transparent)`
- **Copper gradient divider (left-aligned):** `linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 60%)`
- **Display font label:** `font-family: var(--font-display); font-size: 9px; text-transform: uppercase; letter-spacing: 1.5px; color: var(--accent)`
- **Muted action link:** `font-size: 11px; color: var(--text-muted)` with hover to `var(--accent)`
- **Accept/reject buttons:** 22px squares, border-radius 5px, green/red active states with tinted backgrounds

## Dependencies

- `diff` npm package for `diffLines()` -- needs to be installed
