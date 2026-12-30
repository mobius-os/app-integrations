// Integrations: only what is the app's own. The frame, rows, buttons, fields
// and messages are the Möbius UI Kit (@mobius/ui). Keep backticks out.
export const CSS = `
/* Lists are plain rows split by inset hairlines, with no box around them: the
   text stays on the page's line and only the hover wash reaches past it. */
.cx-rows { margin-inline: calc(-1 * var(--m-space-3, 12px)); }
.cx-rows > li { position: relative; }
.cx-rows > li + li::before { content: ''; position: absolute; top: 0; left: var(--m-space-3, 12px); right: var(--m-space-3, 12px);
  border-top: 1px solid var(--border-light, var(--border)); }

/* Remove only opens the confirm step, so it keeps the plain edge; the button
   that really removes is the filled one. */
.m-btn.cx-remove { border-color: var(--border); }
.m-btn.cx-confirm { border-color: transparent; background: var(--danger-fill, var(--danger)); color: var(--accent-fg); }
@media (hover: hover) { .m-btn.cx-confirm:hover:not(:disabled) { background: color-mix(in srgb, var(--danger-fill, var(--danger)) 88%, black); } }

.cx-endpoint { display: block; overflow: hidden; text-overflow: ellipsis; }
.cx-meta { display: block; white-space: normal; color: var(--muted); font-size: var(--m-text-secondary, 12px);
  line-height: 18px; font-variant-numeric: tabular-nums; }
.cx-mono { font-family: var(--mono, monospace); }

/* what is known about one integration: name on the left, value on the right */
.cx-facts { margin: 0; gap: 0; padding-block: var(--m-space-2, 8px); font-size: var(--m-text-row, 13px); line-height: var(--m-leading-row, 20px); }
.cx-facts > div { display: flex; align-items: baseline; justify-content: space-between; gap: var(--m-space-4, 16px); padding: 6px 0; }
.cx-facts dt { flex: none; color: var(--muted); }
.cx-facts dd { min-width: 0; margin: 0; text-align: right; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.cx-facts .m-status { color: inherit; font: inherit; }

.cx-tools .m-badge { white-space: normal; overflow-wrap: anywhere; }

.cx-copy.m-stack { flex-wrap: nowrap; }
.cx-copy .m-input { flex: 1; min-width: 0; font-family: var(--mono, monospace); }

.cx-suggestion { display: flex; align-items: center; gap: var(--m-space-3, 12px); }
.cx-suggestion-text { flex: 1; min-width: 0; }
.cx-suggestion-name { margin: 0; font-size: var(--m-text-body, 14px); line-height: var(--m-leading-body, 20px); font-weight: var(--m-weight-medium, 500); }
.cx-suggestion-detail { margin: 0; font-size: var(--m-text-row, 13px); line-height: var(--m-leading-row, 20px); }
`
