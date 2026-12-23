// Signal and Static — UI Theme v2 Iconography & Compositional Builders
// Implements:
//   - Ruling 249-A: Framed 52px Ability Unlock Medallion builder
//   - Ruling 257 & 257-A: FAPI Peripheral-Readability Vector Iconography + Compositional Badges
//   - Ruling 259: Inspector Flow Strip ("Fed by [icons] -> Feeds [icons]")
//   - Ruling 260: 1-Glance Prep Odds ("Ready / Risky / Brutal") + Enemy Counter Strip
// Standalone UMD/IIFE. Zero external dependencies.

(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.SNS_UI_V2 = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function svg(body) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="ico ico-v2" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  // Canonical High-Contrast System & Semantic Color Tokens (matching ui_theme_v2.css)
  const SYSTEM_COLORS = {
    base: '#38bdf8',
    pipe: '#f59e0b',
    res: '#a855f7',
    ws: '#84cc16',
    crew: '#14b8a6',
    world: '#f43f5e',
    star: '#6366f1',
    cmd: '#eab308',
    patchbay: '#ec4899',
    archive: '#22d3ee',
  };

  const SEMANTIC_COLORS = {
    attack: '#ef4444',
    hp: '#3b82f6',
    shield: '#3b82f6',
    alloy: '#f59e0b',
    power: '#38bdf8',
    data: '#a855f7',
    salvage: '#a3e635',
    growth: '#10b981',
    beryl: '#22d3ee',
    dp: '#facc15',
    isotopes: '#c084fc',
    speed: '#38bdf8',
    timer: '#fbbf24',
    flare: '#facc15',
    dropship: '#2dd4bf',
    subroutine: '#a855f7',
    barricade: '#94a3b8',
    turret_auto: '#fb923c',
    turret_rail: '#38bdf8',
    turret_arc: '#c084fc',
    turret_repair: '#10b981',
    star_chart: '#6366f1',
    world_map: '#f43f5e',
    colonies: '#34d399',
    proving: '#38bdf8',
    patchbay: '#ec4899',
    deep_band: '#a855f7',
    handover: '#facc15',
    carrier_lock: '#22d3ee',
    side_leads: '#c084fc',
    archive: '#22d3ee',
  };

  const FACTION_COLORS = {
    mycelia: '#4ade80',
    archon: '#38bdf8',
    null: '#c084fc',
    vex: '#fb923c',
    abyssal: '#2dd4bf',
    static: '#f43f5e',
  };

  // Canonical High-Contrast Custom Vector SVG Icon Set (>= 32 distinct peripheral-readable icons)
  // Every icon uses pure geometric SVG primitives with zero external/internal ID references
  // so repeated inline usage never causes DOM id collisions.
  const ICONS_V2 = {
    // ---- Core Navigation & Systems ----
    star_chart: svg(
      '<ellipse cx="12" cy="12" rx="10" ry="3.7" transform="rotate(-24 12 12)" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<circle cx="12" cy="12" r="5" fill="currentColor"/>' +
      '<path d="M5.2 15.1a10 3.7 -24 0 0 13.6-6.2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
      '<circle cx="19.3" cy="6.2" r="1.5" fill="currentColor"/>' +
      '<path d="M4.2 5.4h2.6M5.5 4.1v2.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'
    ),
    colonies: svg(
      '<path d="M2.5 20.5C5.5 14.8 18.5 14.8 21.5 20.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M7 16.4v-4.9a3 3 0 0 1 6 0v4.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
      '<path d="M16.5 16.4V4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
      '<path d="M16.5 4.5l4.8 1.9-4.8 1.9z" fill="currentColor"/>'
    ),
    world_map: svg(
      '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<ellipse cx="12" cy="12" rx="4.4" ry="9" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
      '<path d="M3.4 9.2h17.2M3.4 14.8h17.2" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
      '<circle cx="15.2" cy="9.2" r="2" fill="currentColor"/>'
    ),
    proving: svg(
      '<circle cx="12" cy="12" r="6.8" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<path d="M12 2.2v3.6M12 18.2v3.6M2.2 12h3.6M18.2 12h3.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M4.5 7.5V4.5h3M19.5 7.5V4.5h-3M4.5 16.5v3h3M19.5 16.5v3h-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="12" r="2.2" fill="currentColor"/>'
    ),
    patchbay: svg(
      '<rect x="3" y="3.5" width="18" height="17" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<circle cx="7.5" cy="8" r="1.7" fill="currentColor"/>' +
      '<circle cx="16.5" cy="8" r="1.7" fill="currentColor"/>' +
      '<circle cx="7.5" cy="16" r="1.7" fill="currentColor"/>' +
      '<circle cx="16.5" cy="16" r="1.7" fill="currentColor"/>' +
      '<path d="M7.5 8c0 4.5 9 3.5 9 8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>'
    ),
    deep_band: svg(
      '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M4.5 12h2.8l1.9-4.8 2.6 9.6 2.5-7.2 1.8 2.4h3.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'
    ),
    handover: svg(
      '<path d="M4 5.5l6.5 6.5L4 18.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M11 5.5l6.5 6.5L11 18.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="19" y="5" width="2.4" height="14" rx="1.2" fill="currentColor"/>'
    ),
    carrier_lock: svg(
      '<path d="M4.5 18.5l7.5-7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M5.5 7.5a9.2 9.2 0 0 0 11 11z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<path d="M13.2 5.2a6.4 6.4 0 0 1 5.6 5.6M13.4 2.5a9.3 9.3 0 0 1 8.1 8.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M3 20.5h9.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    ),
    side_leads: svg(
      '<path d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5c0 4.8 6.5 12 6.5 12s6.5-7.2 6.5-12A6.5 6.5 0 0 0 12 2.5z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="9" r="2.4" fill="currentColor"/>' +
      '<path d="M5 19.5c2 1.4 12 1.4 14 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'
    ),
    archive: svg(
      '<rect x="2.5" y="5" width="19" height="14" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<circle cx="8" cy="11.5" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<circle cx="16" cy="11.5" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<circle cx="8" cy="11.5" r="0.9" fill="currentColor"/>' +
      '<circle cx="16" cy="11.5" r="0.9" fill="currentColor"/>' +
      '<path d="M8 14.1h8M6.5 19l1.4-2.5h8.2l1.4 2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
    ),

    // ---- Combat Units, Defenses & Tactical Tools ----
    dropship: svg(
      '<path d="M12 2.5l4.2 6.3 5.3 4.2-1.4 2.7-4.4-1.2-1.4 4.2h-4.6l-1.4-4.2-4.4 1.2-1.4-2.7 5.3-4.2L12 2.5z" fill="currentColor"/>' +
      '<path d="M9.5 19.5l-1 2.2M14.5 19.5l1 2.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    ),
    subroutine: svg(
      '<polygon points="12,2.5 16.2,6.7 12,10.9 7.8,6.7" fill="currentColor"/>' +
      '<polygon points="6.2,10.2 9.8,13.8 6.2,17.4 2.6,13.8" fill="currentColor" fill-opacity="0.72"/>' +
      '<polygon points="17.8,10.2 21.4,13.8 17.8,17.4 14.2,13.8" fill="currentColor" fill-opacity="0.72"/>' +
      '<polygon points="12,13.1 16.2,17.3 12,21.5 7.8,17.3" fill="currentColor"/>'
    ),
    barricade: svg(
      '<path d="M3 9.5L6 6h12l3 3.5V19H3V9.5z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M7.5 18.5l4-12M12.5 18.5l4-12M3 13.5h18" stroke="currentColor" stroke-width="1.8"/>'
    ),
    turret_auto: svg(
      '<path d="M4 19.5h16l-1.8-4.5H5.8L4 19.5z" fill="currentColor"/>' +
      '<rect x="6.5" y="9" width="8.5" height="6" rx="1.6" fill="currentColor"/>' +
      '<path d="M15 10.4h6.5M15 13.4h6.5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
      '<path d="M9.5 6.5h4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
    ),
    turret_rail: svg(
      '<path d="M3.5 19.5h13l-1.6-4H5.1l-1.6 4z" fill="currentColor"/>' +
      '<rect x="5.5" y="9.5" width="7.2" height="6" rx="1.4" fill="currentColor"/>' +
      '<path d="M12.7 10.6h8.8M12.7 13.6h8.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
      '<path d="M15.4 8.5v7.2M18.4 8.5v7.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'
    ),
    turret_arc: svg(
      '<path d="M7 20.5h10l-2-4.5H9l-2 4.5z" fill="currentColor"/>' +
      '<path d="M12 16V7.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="12" cy="5.5" r="2.3" fill="currentColor"/>' +
      '<path d="M5.5 6.5L8.2 9 6 11.8M18.5 6.5L15.8 9l2.2 2.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
    ),
    turret_repair: svg(
      '<path d="M5.5 20h13l-1.8-4H7.3L5.5 20z" fill="currentColor"/>' +
      '<circle cx="12" cy="10" r="6.2" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.9"/>' +
      '<path d="M12 6.8v6.4M8.8 10h6.4" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>'
    ),
    flare: svg(
      '<path d="M12 2.5l1.4 3.4 3.6.4-2.7 2.4.8 3.5-3.1-1.9-3.1 1.9.8-3.5-2.7-2.4 3.6-.4L12 2.5z" fill="currentColor"/>' +
      '<path d="M12 12v8.5M8 20.5h8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
      '<path d="M5 17.5a7.2 3.2 0 0 0 14 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'
    ),

    // ---- Combat Stats & Modifiers ----
    attack: svg(
      '<path d="M19.5 3.5l-2.4 6.2-7.6 7.6-2.8-2.8 7.6-7.6L19.5 3.5z" fill="currentColor"/>' +
      '<path d="M4.5 16.5l3 3M6.2 14.8l3 3M4 20l2.4-2.4" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>'
    ),
    shield: svg(
      '<path d="M12 2.4l7.8 3.2v6.1c0 4.9-3.2 8.2-7.8 10.1-4.6-1.9-7.8-5.2-7.8-10.1V5.6L12 2.4z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M12 5.4v12.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'
    ),
    speed: svg(
      '<path d="M4 6.5l5.5 5.5L4 17.5M10.5 6.5L16 12l-5.5 5.5M16.5 6.5L22 12l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>'
    ),
    timer: svg(
      '<path d="M9.5 2.5h5M12 2.5v2.4M18.3 6.2l1.6-1.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<circle cx="12" cy="13.2" r="7.6" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M12 9v4.4l3.2 2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'
    ),

    // ---- Resources & Currencies ----
    alloy: svg(
      '<polygon points="12,2.2 20.2,6.8 20.2,17.2 12,21.8 3.8,17.2 3.8,6.8" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M12 2.6v9.4m0 0l7.8-4.6M12 12L4.2 7.4M12 12v9.4" stroke="currentColor" stroke-width="1.6"/>'
    ),
    power: svg(
      '<path d="M13.2 1.8L4.4 13.1h6.1L9.4 22.2 19.6 9.8h-6.2l-.2-8z" fill="currentColor"/>'
    ),
    data: svg(
      '<rect x="6.5" y="6.5" width="11" height="11" rx="1.8" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="9.5" y="9.5" width="5" height="5" rx="0.8" fill="currentColor"/>' +
      '<path d="M9 2.5v3.5M15 2.5v3.5M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
    ),
    salvage: svg(
      '<path d="M10.4 2.5h3.2l.6 2.4 1.8.7 2.1-1.3 2.2 2.2-1.3 2.1.7 1.8 2.4.6v3.2l-2.4.6-.7 1.8 1.3 2.1-2.2 2.2-2.1-1.3-1.8.7-.6 2.4h-3.2l-.6-2.4-1.8-.7-2.1 1.3-2.2-2.2 1.3-2.1-.7-1.8-2.4-.6v-3.2l2.4-.6.7-1.8-1.3-2.1 2.2-2.2 2.1 1.3 1.8-.7.6-2.4z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="12" r="3.4" fill="currentColor"/>'
    ),
    beryl: svg(
      '<polygon points="7,3 17,3 21.5,9 12,21.5 2.5,9" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
      '<path d="M2.8 9h18.4M7.2 3.2L9.4 9 12 21M16.8 3.2L14.6 9 12 21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>'
    ),
    dp: svg(
      '<polygon points="12,2.2 14.9,8.3 21.5,9.1 16.6,13.6 17.9,20.2 12,16.9 6.1,20.2 7.4,13.6 2.5,9.1 9.1,8.3" fill="currentColor"/>'
    ),
    isotopes: svg(
      '<ellipse cx="12" cy="12" rx="9.2" ry="3.8" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
      '<ellipse cx="12" cy="12" rx="9.2" ry="3.8" transform="rotate(60 12 12)" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
      '<ellipse cx="12" cy="12" rx="9.2" ry="3.8" transform="rotate(120 12 12)" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
      '<circle cx="12" cy="12" r="2.4" fill="currentColor"/>'
    ),

    // ---- 5 Alien Faction Crests + STATIC ----
    mycelia: svg(
      '<path d="M12 20.5v-8.5M12 12c-3.5-1.2-6-3.8-6-7 2.8.5 5 2.4 6 5 1-2.6 3.2-4.5 6-5 0 3.2-2.5 5.8-6 7z" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="5.5" r="2.3" fill="currentColor"/>' +
      '<circle cx="6.2" cy="12.5" r="1.8" fill="currentColor"/>' +
      '<circle cx="17.8" cy="12.5" r="1.8" fill="currentColor"/>' +
      '<path d="M8 20.5h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    ),
    archon: svg(
      '<polygon points="12,2 20.5,12 12,22 3.5,12" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      '<polygon points="12,6.2 16.4,12 12,17.8 7.6,12" fill="currentColor"/>' +
      '<circle cx="12" cy="12" r="1.9" fill="#09101c"/>'
    ),
    null: svg(
      '<circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-dasharray="9 3"/>' +
      '<circle cx="12" cy="12" r="3.8" fill="currentColor"/>' +
      '<path d="M4.2 19.8L19.8 4.2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'
    ),
    vex: svg(
      '<path d="M3.5 5.5l8.5 5.2 8.5-5.2-3.2 8.5L12 21.5 6.7 14 3.5 5.5z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
      '<path d="M8.4 10.5l3.6 3.2 3.6-3.2M12 13.7v6.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'
    ),
    abyssal: svg(
      '<path d="M12 3v18M6.5 5.5v5.2c0 3.2 2.4 5.3 5.5 5.3s5.5-2.1 5.5-5.3V5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<polygon points="12,2 14.3,6 9.7,6" fill="currentColor"/>' +
      '<polygon points="6.5,3.5 8.5,7 4.5,7" fill="currentColor"/>' +
      '<polygon points="17.5,3.5 19.5,7 15.5,7" fill="currentColor"/>' +
      '<circle cx="12" cy="11.5" r="2" fill="currentColor"/>'
    ),
    static: svg(
      '<polygon points="7.5,2.5 16.5,2.5 21.5,7.5 21.5,16.5 16.5,21.5 7.5,21.5 2.5,16.5 2.5,7.5" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
      '<path d="M5.5 12h3l1.7-4.5 2.6 9 2.2-5.5 1.5 1h2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'
    ),

    // ---- Bonus Practical Utility & System Icons ----
    hp: svg(
      '<path d="M12 20.5S4.5 15.6 4.5 10.3C4.5 7.1 6.9 5 9.6 5c1.4 0 2.1.7 2.4 1.5.3-.8 1-1.5 2.4-1.5 2.7 0 5.1 2.1 5.1 5.3 0 5.3-7.5 10.2-7.5 10.2z" fill="currentColor"/>'
    ),
    growth: svg(
      '<path d="M4 18.5h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M5.5 14.5l4.2-4.2 3.2 2.8 5.6-6.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M14.5 6.5h4v4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'
    ),
    base: svg(
      '<path d="M12 2.8L3 9.5h2.5V20h5v-5.5h3V20h5V9.5H21L12 2.8z" fill="currentColor"/>'
    ),
    crew: svg(
      '<circle cx="12" cy="8.2" r="4" fill="currentColor"/>' +
      '<path d="M4.5 19.5c.8-3.8 3.6-5.8 7.5-5.8s6.7 2 7.5 5.8H4.5z" fill="currentColor"/>'
    ),
    workshop: svg(
      '<path d="M14.8 5.2a4.6 4.6 0 0 0-5.4 5.9L4.2 16.3a1.8 1.8 0 0 0 2.5 2.5l5.2-5.2a4.6 4.6 0 0 0 5.9-5.4l-2.6 2.6-2-2 2.6-2.6z" fill="currentColor"/>'
    ),
    lock: svg(
      '<rect x="5" y="10.5" width="14" height="10.5" rx="2" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<circle cx="12" cy="15.5" r="1.5" fill="currentColor"/>'
    ),
    // 22 Dec 2026 (Ruling 257): the screens that had no v2 vector yet, one distinct silhouette each
    pipeline: svg(
      '<circle cx="4.6" cy="12" r="2.4" fill="currentColor"/><circle cx="19.4" cy="12" r="2.4" fill="currentColor"/>' +
      '<path d="M7 12h3.4M13.6 12H17" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '<rect x="9.6" y="7.6" width="4.8" height="8.8" rx="1.4" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M12 4v2M12 18v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    ),
    research: svg(
      '<path d="M9.4 3h5.2M10.6 3v5.6L5 18.3A2 2 0 0 0 6.7 21.4h10.6a2 2 0 0 0 1.7-3.1L13.4 8.6V3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<path d="M7.6 15.2h8.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
      '<circle cx="10.4" cy="18" r="1.1" fill="currentColor"/><circle cx="14" cy="16.8" r="0.9" fill="currentColor"/>'
    ),
    intercepts: svg(
      '<path d="M12 21V11" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '<circle cx="12" cy="9" r="2.1" fill="currentColor"/>' +
      '<path d="M7.6 5.2a6.2 6.2 0 0 0 0 7.6M16.4 5.2a6.2 6.2 0 0 1 0 7.6M4.6 2.8a10 10 0 0 0 0 12.4M19.4 2.8a10 10 0 0 1 0 12.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'
    ),
    dome: svg(
      '<path d="M3 18a9 9 0 0 1 18 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M12 6.4V3.2M7 18v-4.6M17 18v-4.6M2.5 20.8h19" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
      '<circle cx="12" cy="3" r="1.2" fill="currentColor"/>'
    ),
    record: svg(
      '<path d="M7.2 3h9.6v5.6a4.8 4.8 0 0 1-9.6 0V3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M7.2 5H4v1.6A3.4 3.4 0 0 0 7.4 10M16.8 5H20v1.6A3.4 3.4 0 0 1 16.6 10M12 13.4V18M8 21h8M9.6 18h4.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
    ),
    command: svg(
      '<path d="M4 12a8 8 0 1 0 2.6-5.9" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
      '<path d="M3.6 3.6v4.8h4.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M12 8v4.4l2.8 1.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    ),
    upgrades: svg(
      '<path d="M12 3.2l7 7.2h-4.2V21H9.2V10.4H5l7-7.2z" fill="currentColor"/>'
    ),
  };

  function resolveColor(token, fallback) {
    const fb = fallback || '#38bdf8';
    if (!token || typeof token !== 'string') return fb;
    const t = token.trim();
    if (!t) return fb;
    if (t.startsWith('#') || t.startsWith('rgb') || t.startsWith('hsl') || t.startsWith('var(')) {
      return t;
    }
    if (t.startsWith('--')) {
      return 'var(' + t + ')';
    }
    const key = t.toLowerCase();
    if (SYSTEM_COLORS[key]) return SYSTEM_COLORS[key];
    if (SEMANTIC_COLORS[key]) return SEMANTIC_COLORS[key];
    if (FACTION_COLORS[key]) return FACTION_COLORS[key];
    return fb;
  }

  function iconHtml(iconId, fallbackId) {
    const key = String(iconId || '').trim();
    if (Object.prototype.hasOwnProperty.call(ICONS_V2, key)) {
      return ICONS_V2[key];
    }
    const fb = String(fallbackId || 'proving').trim();
    if (Object.prototype.hasOwnProperty.call(ICONS_V2, fb)) {
      return ICONS_V2[fb];
    }
    return ICONS_V2.proving;
  }

  // Ruling 257-A: FAPI-style Compositional Icon Badge ([Target] + [Modifier])
  function compBadge(targetIcon, modIcon, colorToken) {
    const tKey = String(targetIcon || 'alloy').trim();
    const mKey = String(modIcon || 'speed').trim();
    const color = resolveColor(colorToken || tKey, '#38bdf8');
    const title = esc(tKey + ' + ' + mKey);
    return (
      '<span class="comp-badge" style="--cb-c:' + esc(color) + '" data-target="' + esc(tKey) + '" data-mod="' + esc(mKey) + '" title="' + title + '">' +
        '<span class="cb-main">' + iconHtml(tKey, 'alloy') + '</span>' +
        '<span class="cb-mod">' + iconHtml(mKey, 'speed') + '</span>' +
      '</span>'
    );
  }

  // Ruling 249-A: Framed 52px Glowing Ability Unlock Medallion
  function unlockMedallionHtml(iconId, accentHex, label) {
    const key = String(iconId || 'carrier_lock').trim();
    const color = resolveColor(accentHex || key, '#38bdf8');
    const lblText = label != null ? String(label).trim() : '';
    const medallion =
      '<div class="unlock-medallion" style="--med-c:' + esc(color) + '" data-icon="' + esc(key) + '">' +
        '<span class="unlock-medallion-ring" aria-hidden="true"></span>' +
        iconHtml(key, 'carrier_lock') +
      '</div>';
    if (!lblText) {
      return medallion;
    }
    return (
      '<div class="unlock-medallion-wrap">' +
        medallion +
        '<span class="unlock-medallion-label">' + esc(lblText) + '</span>' +
      '</div>'
    );
  }

  function normalizeIconItem(entry) {
    if (entry && typeof entry === 'object') {
      const id = String(entry.id || entry.icon || '').trim();
      const label = entry.label != null ? String(entry.label) : id;
      const color = resolveColor(entry.color || id, '#cbd5e1');
      return { id: id || 'alloy', label: label || id || 'alloy', color: color };
    }
    const id = String(entry || '').trim();
    return { id: id || 'alloy', label: id || 'alloy', color: resolveColor(id, '#cbd5e1') };
  }

  // Ruling 259: Inspector Flow Strip ("Fed by [icons] -> Feeds [icons]")
  function fedByFeedsHtml(fedByIds, feedsIds) {
    const fedArr = Array.isArray(fedByIds) ? fedByIds.map(normalizeIconItem) : [];
    const feedsArr = Array.isArray(feedsIds) ? feedsIds.map(normalizeIconItem) : [];

    function renderChips(arr) {
      if (!arr.length) {
        return '<span class="v2-flow-none">—</span>';
      }
      return arr.map(function (item) {
        return (
          '<span class="v2-flow-chip" style="--fc-c:' + esc(item.color) + '" data-icon="' + esc(item.id) + '" title="' + esc(item.label) + '">' +
            iconHtml(item.id, 'alloy') +
          '</span>'
        );
      }).join('');
    }

    return (
      '<div class="v2-flow-strip" role="group" aria-label="Resource flow">' +
        '<span class="v2-flow-group v2-fed-by">' +
          '<span class="v2-flow-lbl">Fed by</span>' +
          '<span class="v2-flow-icons">' + renderChips(fedArr) + '</span>' +
        '</span>' +
        '<span class="v2-flow-arrow" aria-hidden="true">&#8594;</span>' +
        '<span class="v2-flow-group v2-feeds">' +
          '<span class="v2-flow-lbl">Feeds</span>' +
          '<span class="v2-flow-icons">' + renderChips(feedsArr) + '</span>' +
        '</span>' +
      '</div>'
    );
  }

  // Ruling 260: 1-Glance Prep Odds ("Ready / Risky / Brutal") + Enemy Counter Icon Strip
  function prepCounterStripHtml(oddsLevel, counterIcons) {
    const raw = String(oddsLevel || 'ready').trim().toLowerCase();
    let tier = 'ready';
    let label = 'Ready';
    if (raw === 'risky' || raw === 'above' || raw === 'even' || raw === 'warn') {
      tier = 'risky';
      label = 'Risky';
    } else if (raw === 'brutal' || raw === 'out' || raw === 'danger' || raw === 'hard') {
      tier = 'brutal';
      label = 'Brutal';
    }

    const counters = Array.isArray(counterIcons) ? counterIcons.map(normalizeIconItem) : [];
    const chipsHtml = counters.length
      ? counters.map(function (c) {
          return (
            '<span class="v2-counter-chip" style="--cc-c:' + esc(c.color) + '" data-counter="' + esc(c.id) + '" title="' + esc(c.label) + '">' +
              iconHtml(c.id, 'shield') +
              '<span>' + esc(c.label) + '</span>' +
            '</span>'
          );
        }).join('')
      : '<span class="v2-counter-none">None</span>';

    return (
      '<div class="v2-prep-strip" data-odds="' + tier + '">' +
        '<span class="v2-odds-pill ' + tier + '">' + label + '</span>' +
        '<span class="v2-counter-row">' +
          '<span class="v2-counter-lbl">Counters</span>' +
          chipsHtml +
        '</span>' +
      '</div>'
    );
  }

  function listIcons() {
    return Object.keys(ICONS_V2);
  }

  return {
    ICONS_V2: ICONS_V2,
    SYSTEM_COLORS: SYSTEM_COLORS,
    SEMANTIC_COLORS: SEMANTIC_COLORS,
    FACTION_COLORS: FACTION_COLORS,
    iconHtml: iconHtml,
    hasIcon: function (id) { return Object.prototype.hasOwnProperty.call(ICONS_V2, String(id || '')); },
    compBadge: compBadge,
    unlockMedallionHtml: unlockMedallionHtml,
    fedByFeedsHtml: fedByFeedsHtml,
    prepCounterStripHtml: prepCounterStripHtml,
    resolveColor: resolveColor,
    listIcons: listIcons,
  };
});
