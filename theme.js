// Integrations — scoped stylesheet (JS template literal; keep backticks out).
// Inherits the shell's design tokens: --bg --surface --surface-2 --border
// --text --muted --accent --accent-fg --green --danger --font.
export const CSS = `
.cx-root { position: relative; display: flex; flex-direction: column; height: 100%; width: 100%;
  overflow: hidden; background: var(--bg); color: var(--text);
  font-family: var(--font); -webkit-font-smoothing: antialiased; }
.cx-scroll { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 14px 16px 40px;
  width: 100%; max-width: 760px; margin-inline: auto;
  display: flex; flex-direction: column; gap: 10px; word-break: break-word; overflow-wrap: anywhere;
  scrollbar-width: none; }
.cx-scroll::-webkit-scrollbar { display: none; }
.cx-scroll > * { flex-shrink: 0; }

.cx-header { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between;
  min-height: 48px; background: var(--bg); }
.cx-header-inner { position: relative; width: 100%; max-width: 760px; margin-inline: auto; display: flex; align-items: center;
  justify-content: space-between; gap: 12px; padding: max(12px, env(safe-area-inset-top)) 16px 12px; }
.cx-header-inner::after { content: ''; position: absolute; inset-inline: 16px; bottom: 0; height: 1px; background: var(--border); }
.cx-brand { display: flex; align-items: center; gap: 11px; min-width: 0; }
.cx-brand-icon { flex: 0 0 auto; width: 34px; height: 34px; border-radius: 8px;
  object-fit: contain; display: block; }
.cx-brand-fallback { flex: 0 0 auto; width: 34px; height: 34px; border-radius: 8px;
  display: grid; place-items: center; color: var(--text);
  background: var(--surface-2, var(--surface)); }
/* Icon-only: a 36px visible box with a 44px hit area. */
.cx-back { position: relative; flex: 0 0 auto; width: 36px; height: 36px; border: 0; border-radius: 9px;
  background: transparent; color: var(--muted); font-size: 19px; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; }
.cx-back::after { content: ''; position: absolute; inset: -4px; }
@media (hover: hover) { .cx-back:hover { color: var(--text); background: var(--hover-wash, color-mix(in srgb, var(--text) 6%, transparent)); } }
.cx-brand-text { min-width: 0; line-height: 1.15; }
.cx-title { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.015em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cx-subtitle { display: block; margin-top: 2px; font-size: 12px; font-weight: 500; color: var(--muted);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.cx-header-right { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }

/* Möbius's question-block Submit size for every text button, at natural width.
   Plain buttons are outlined secondaries; the primary is the neutral fill, so
   purple stays for marks that carry state. A coarse pointer gets a 44px band. */
.cx-btn { position: relative; width: fit-content; min-height: var(--card-action-height, 36px);
  padding: 0 var(--card-action-pad, 16px); border-radius: var(--card-action-radius, 9px); border: 1px solid var(--border);
  background: transparent; color: var(--text); font: 600 var(--card-action-font, 14px)/1.2 var(--font);
  white-space: nowrap; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
  gap: 6px; text-decoration: none; transition: background .15s, color .15s, border-color .15s, opacity .15s; }
@media (any-pointer: coarse) { .cx-btn::after { content: ''; position: absolute; inset: -5px 0; } }
.cx-btn:disabled { opacity: .55; cursor: default; }
.cx-root :where(button, a, summary, [tabindex]:not([tabindex="-1"])):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.cx-btn--primary { background: var(--btn-fill, var(--surface-2));
  border-color: var(--btn-edge, color-mix(in srgb, var(--text) 12%, transparent)); }
/* Opens the confirm step; only the confirming button is filled. */
.cx-btn--remove { color: var(--danger-text, var(--danger)); }
.cx-btn--danger { background: var(--danger-fill, var(--danger)); border-color: transparent; color: var(--accent-fg); }
@media (hover: hover) {
  .cx-btn:hover:not(:disabled) { background: var(--hover-wash, color-mix(in srgb, var(--text) 6%, transparent)); }
  .cx-btn--primary:hover:not(:disabled) { background: var(--btn-fill-hover, color-mix(in srgb, var(--surface-2) 88%, var(--text))); }
  .cx-btn--danger:hover:not(:disabled) { background: color-mix(in srgb, var(--danger-fill, var(--danger)) 88%, black); }
}

/* The integration list: plain rows split by hairlines, no perimeter box. */
.cx-list { display: flex; flex-direction: column; }
.cx-card { position: relative; display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 6px 8px 0;
  background: transparent; border: 0; border-radius: 10px;
  font-family: var(--font); color: var(--text);
  transition: background .15s; }
.cx-card + .cx-card::before { content: ''; position: absolute; top: 0; left: 6px; right: 6px;
  border-top: 1px solid var(--border); }
@media (hover: hover) { .cx-card:hover { background: var(--hover-wash, color-mix(in srgb, var(--text) 6%, transparent)); } }
.cx-card-open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px;
  padding: 5px 0 5px 6px; border: 0; background: transparent; text-align: left;
  cursor: pointer; font-family: var(--font); color: var(--text); border-radius: 10px 0 0 10px; }
.cx-card.is-off .cx-card-name, .cx-card.is-off .cx-card-meta { opacity: .6; }
.cx-dot { flex: 0 0 auto; width: 10px; height: 10px; border-radius: 50%; margin-top: 1px; }
.cx-dot--green { background: var(--green); }
.cx-dot--danger { background: var(--danger); }
.cx-dot--muted { background: var(--border); }
.cx-card-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.cx-card-name { font-size: 14.5px; font-weight: 650; white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; }
.cx-card-endpoint { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; }
.cx-card-meta { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
.cx-card-meta .is-warn { color: var(--danger-text, var(--danger)); font-weight: 600; }
.cx-chevron { flex: 0 0 auto; color: var(--muted); font-size: 16px; }

.cx-switch { flex: 0 0 auto; position: relative; width: 44px; height: 26px; border-radius: 13px;
  border: 1px solid var(--border); background: var(--surface-2, var(--bg)); cursor: pointer;
  transition: background .18s, border-color .18s; padding: 0; }
.cx-switch span { position: absolute; top: 2px; left: 2px; width: 20px; height: 20px;
  border-radius: 50%; background: var(--muted); transition: transform .18s, background .18s; }
.cx-switch.is-on { background: var(--accent); border-color: var(--accent); }
.cx-switch.is-on span { transform: translateX(18px); background: var(--accent-fg); }
.cx-switch:disabled { opacity: .5; cursor: default; }

.cx-empty { display: flex; flex-direction: column; align-items: center; gap: 10px;
  padding: 44px 24px; text-align: center; color: var(--muted); }
.cx-empty-glyph { width: 64px; height: 64px; display: grid; place-items: center;
  border-radius: 18px; color: var(--text);
  background: var(--surface-2, var(--surface)); opacity: 1; }
.cx-empty-title { font-size: 15px; font-weight: 650; color: var(--text); margin: 0; }
.cx-empty p { margin: 0; font-size: 13px; line-height: 1.5; max-width: 340px; }

.cx-notice { padding: 12px 14px; border-radius: 12px; font-size: 13px; line-height: 1.5;
  background: var(--surface); border: 1px solid var(--border); color: var(--muted); }
.cx-notice--danger { border-color: color-mix(in srgb, var(--danger) 45%, var(--border));
  background: color-mix(in srgb, var(--danger) 8%, var(--surface)); color: var(--text); }
/* An informational notice: neutral surface, full-strength text. */
.cx-notice--accent { color: var(--text); }
.cx-notice a, .cx-notice button.cx-linklike { color: inherit; font-weight: 650; text-decoration: underline; text-underline-offset: 2px; }
.cx-linklike { border: 0; background: none; padding: 0; font: inherit; cursor: pointer; }
.cx-fresh-toggle { display: block; margin: 12px auto 0; color: var(--muted);
  font-size: 13px; font-weight: 600; }
@media (hover: hover) { .cx-fresh-toggle:hover:not(:disabled) { color: var(--text); } }
.cx-fresh-toggle:disabled { opacity: .55; cursor: default; }

.cx-section-label { margin: 8px 2px 0; font-size: 12px; font-weight: 700; letter-spacing: .04em;
  text-transform: uppercase; color: var(--muted); }

.cx-detail { display: flex; flex-direction: column; gap: 10px; }
.cx-detail-head { display: flex; align-items: flex-start; gap: 12px; padding: 16px 14px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px; }
.cx-detail-name { margin: 0; font-size: 17px; font-weight: 700; }
.cx-detail-state { margin-top: 3px; font-size: 12.5px; color: var(--muted); }
.cx-kv { display: flex; flex-direction: column; gap: 0; background: var(--surface);
  border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
.cx-kv-row { display: flex; justify-content: space-between; align-items: baseline; gap: 14px;
  padding: 11px 14px; font-size: 13px; border-top: 1px solid var(--border); }
.cx-kv-row:first-child { border-top: 0; }
.cx-kv-key { color: var(--muted); flex: 0 0 auto; font-weight: 600; }
.cx-kv-value { min-width: 0; text-align: right; font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere; }
.cx-kv-value.is-warn { color: var(--danger-text, var(--danger)); }
.cx-tools { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 14px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px; }
.cx-tool-chip { padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600;
  background: var(--surface-2, var(--bg)); color: var(--text); }
.cx-detail-actions { display: flex; gap: 8px; flex-wrap: wrap; }

.cx-form { display: flex; flex-direction: column; gap: 12px; padding: 16px 14px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px; }
.cx-field { display: flex; flex-direction: column; gap: 6px; }
.cx-field > span { font-size: 12.5px; font-weight: 650; color: var(--muted); }
.cx-field input { min-height: 40px; padding: 8px 12px; border-radius: 10px;
  border: 1px solid var(--border); background: var(--bg); color: var(--text);
  font-family: var(--font); font-size: 14px; }
.cx-field input:focus { outline: none; border-color: var(--focus-edge, color-mix(in srgb, var(--text) 40%, var(--border))); box-shadow: 0 0 0 1px var(--focus-edge, color-mix(in srgb, var(--text) 40%, var(--border))); }
.cx-form-actions { display: flex; justify-content: flex-end; gap: 8px; }
.cx-support-note { margin: 0; font-size: 12px; color: var(--muted); line-height: 1.5; }
.cx-copy-row { display: flex; gap: 8px; align-items: center; }
.cx-copy-row input { flex: 1; min-width: 0; font-family: var(--font-mono, monospace); font-size: 12.5px; }
.cx-copy-row .cx-btn { flex: 0 0 auto; }

/* Google sign-in: the open-link button as an anchor, and the project picker. */
.cx-google-open { margin-bottom: 6px; }
.cx-google-open.is-disabled { opacity: .55; pointer-events: none; }
.cx-project-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 4px; }
.cx-project-option { display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
  width: 100%; padding: 10px 14px; border-radius: 10px; border: 1px solid var(--border);
  background: var(--surface); color: var(--text); font-family: var(--font); cursor: pointer;
  text-align: left; transition: border-color .15s, background .15s; }
@media (hover: hover) { .cx-project-option:hover:not(:disabled) {
  background: var(--hover-wash, color-mix(in srgb, var(--text) 6%, var(--surface))); } }
.cx-project-option:disabled { opacity: .55; cursor: default; }
.cx-project-name { font-size: 14px; font-weight: 650; display: inline-flex;
  align-items: center; gap: 8px; }
.cx-project-option[aria-current="true"] { border-color:
  color-mix(in srgb, var(--green) 45%, var(--border)); }
.cx-project-id { font-size: 12px; color: var(--muted);
  font-family: var(--font-mono, monospace); }

.cx-search { min-height: 40px; padding: 8px 14px; border-radius: 10px;
  border: 1px solid var(--border); background: var(--surface); color: var(--text);
  font-family: var(--font); font-size: 14px; width: 100%; }
.cx-search:focus { outline: none; border-color: var(--focus-edge, color-mix(in srgb, var(--text) 40%, var(--border))); box-shadow: 0 0 0 1px var(--focus-edge, color-mix(in srgb, var(--text) 40%, var(--border))); }
.cx-card-icon { flex: 0 0 auto; width: 22px; height: 22px; border-radius: 6px; }
.cx-signin-btn { flex: 0 0 auto; margin-right: 2px; }

.cx-suggestion { display: flex; flex-direction: column; gap: 8px; padding: 14px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px; }
.cx-suggestion-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.cx-suggestion-id { display: flex; align-items: center; gap: 11px; min-width: 0; }
.cx-suggestion-icon { flex: 0 0 auto; width: 30px; height: 30px; border-radius: 8px; }
.cx-suggestion-name { margin: 0; font-size: 15px; font-weight: 700; }
.cx-suggestion-tagline { font-size: 12.5px; color: var(--muted); font-weight: 600; }
.cx-suggestion-detail { margin: 0; font-size: 13px; line-height: 1.5; }
.cx-suggestion-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px;
  font-size: 12px; color: var(--muted); }
.cx-pill { padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 650;
  border: 1px solid var(--border); background: var(--bg); color: var(--muted); }
.cx-pill--added { border-color: color-mix(in srgb, var(--green) 55%, var(--border));
  color: var(--green-text, var(--green)); }

.cx-confirm { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }

/* mobius-ui:CenteredRail v1 */
@media (min-width: 900px) {
  .cx-root {

  }
  .cx-header { width: min(100%, 760px); margin-inline: auto; }

}
/* /mobius-ui:CenteredRail */
`
