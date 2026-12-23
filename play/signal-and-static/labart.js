// Ruling 308: the Research Spire's blueprint drawings, one per lab (sub-branch), by hand as SVG line work on a 64×64
// sheet. currentColor carries the discipline colour; no ids, so any number of copies can share a page.
(function () {
  const S = (d, w = 2.4, more = '') => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const F = (d, o = .3) => `<path d="${d}" fill="currentColor" opacity="${o}"/>`;
  const C = (x, y, r, w = 2.4, fill = 'none') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="currentColor" stroke-width="${w}"/>`;
  const ART = {
    // Squad Tactics: a rail rifle across a unit shield
    squads: F('M32 6 L54 14 V32 C54 46 44 54 32 59 C20 54 10 46 10 32 V14Z', .16) + S('M32 6 L54 14 V32 C54 46 44 54 32 59 C20 54 10 46 10 32 V14Z') + S('M15 45 L46 20 M40 17 L51 15 L49 26 M22 40 L27 48 M28 35 L36 34 L35 27', 3) + C(21, 22, 4, 2),
    // Long Reach: a scope reticle with range marks
    reach: C(32, 32, 21) + C(32, 32, 11, 1.6) + C(32, 32, 2.6, 0, 'currentColor') + S('M32 4 V17 M32 47 V60 M4 32 H17 M47 32 H60') + S('M28 39 H36 M29 44 H35 M30 49 H34', 1.4),
    // Heavy Metal: a siege walker
    heavy: F('M16 20 H42 L48 28 V36 H14 V24Z') + S('M16 20 H42 L48 28 V36 H14 V24Z') + S('M42 24 L60 16', 4) + S('M20 36 L12 46 L16 57 H9 M40 36 L50 46 L46 57 H55 M31 36 V46 L27 57 H36') + C(26, 28, 3, 2) + S('M34 27 H41', 1.6),
    // Fabrication: an assembly arm over a gear
    fab: C(22, 44, 11) + C(22, 44, 3.5, 2) + S('M22 29 V33 M22 55 V59 M7 44 H11 M33 44 H37 M11 33 L14 36 M30 52 L33 55 M11 55 L14 52 M30 36 L33 33', 3) + S('M54 58 V30 L40 12 L27 18', 3.2) + C(54, 30, 3.4, 2) + C(40, 12, 3.4, 2) + S('M27 18 L20 14 M27 18 L24 26') + S('M46 58 H62'),
    // Archive Relay: a data core of stacked discs with an uplink
    archive: [24, 36, 48].map(y => F(`M12 ${y} C12 ${y - 5} 52 ${y - 5} 52 ${y} V${y + 8} C52 ${y + 13} 12 ${y + 13} 12 ${y + 8}Z`, .14) + S(`M12 ${y} C12 ${y + 6} 52 ${y + 6} 52 ${y} M12 ${y} C12 ${y - 6} 52 ${y - 6} 52 ${y} M12 ${y} V${y + 8} C12 ${y + 14} 52 ${y + 14} 52 ${y + 8} V${y}`, 2)).join('') + S('M32 15 V5 M26 10 L32 4 L38 10', 2.4) + C(20, 36, 1.6, 0, 'currentColor') + C(20, 48, 1.6, 0, 'currentColor'),
    // Lab Throughput: a flask with a timing ring
    lab: F('M17 46 L22 38 H38 L45 52 C47 56 45 58 41 58 H17 C13 58 11 56 13 52Z') + S('M23 8 H37 M26 8 V26 L13 52 C11 56 13 58 17 58 H41 C45 58 47 56 45 52 L34 26 V8') + S('M19 43 H40', 1.6) + C(48, 20, 11, 2) + S('M48 13 V20 L53 23', 2) + C(27, 49, 2.4, 1.6) + C(34, 52, 1.6, 1.4),
    // Recon Drones: a quad-rotor with a sensor eye
    drones: S('M16 18 L48 46 M48 18 L16 46', 3) + [[16, 18], [48, 18], [16, 46], [48, 46]].map(([x, y]) => C(x, y, 10, 1.8) + S(`M${x - 7} ${y} H${x + 7}`, 1.6)).join('') + F('M24 26 H40 V38 H24Z', .9) + C(32, 32, 4.4, 2, '#08121a'),
    // Lantern Signal: the caged lens and its waveform
    lantern: C(32, 22, 9, 2.4) + F('M32 16 L38 22 L32 28 L26 22Z', .9) + S('M19 11 C13 17 13 27 19 33 M45 11 C51 17 51 27 45 33 M11 5 C2 15 2 29 11 39 M53 5 C62 15 62 29 53 39', 2) + S('M4 52 H16 L21 44 L27 60 L33 46 L38 56 L43 50 L47 52 H60', 2.4),
    // Memory Vault: a memory core chip
    vault: F('M17 17 H47 V47 H17Z', .14) + S('M17 17 H47 V47 H17Z') + S('M24 17 V7 M32 17 V7 M40 17 V7 M24 57 V47 M32 57 V47 M40 57 V47 M17 24 H7 M17 32 H7 M17 40 H7 M57 24 H47 M57 32 H47 M57 40 H47', 2) + S('M32 23 L41 28 V37 L32 42 L23 37 V28Z', 2) + C(32, 32, 3, 0, 'currentColor'),
  };
  const art = sub => ART[sub] || ART.lab;
  window.LabArt = {
    color: r => r.sub === 'vault' ? '#f0abfc' : r.branch === 'arsenal' ? '#fdba74' : r.branch === 'logistics' ? '#5eead4' : '#c4b5fd',
    icon: sub => `<svg class="lab-ic" viewBox="0 0 64 64" aria-hidden="true">${art(sub)}</svg>`,
    // the bay's holographic viewport: the drawing on a drafting sheet, with dimension marks and a scanning line
    view(sub) {
      return `<div class="bp"><svg class="bp-art" viewBox="0 0 64 64" aria-hidden="true">${art(sub)}</svg><i class="bp-scan"></i><i class="bp-dim x"></i><i class="bp-dim y"></i></div>`;
    },
  };
})();
