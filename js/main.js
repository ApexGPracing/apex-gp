import * as THREE from 'three';
import { W, KERB, kerbHeight, DS, AI_GRIP, TRACKS, getTrack, previewPoints, locate, bankH, elevAt, pitRoad, mergeWallAt, speedProfiles } from './tracks.js?v=room29j';
import { World } from './world.js?v=room29j';
import { addLodProxy, setCarLod, mergeCarStatic, makeCar, disposeCar, setCompound, makeSafetyCar, loadCarModel, updateDash, addLiveMirrors, AXLE_F, AXLE_R } from './car.js?v=room29j';
import { Sound } from './audio.js?v=room29j';
import { Particles, Skids, Fireworks } from './fx.js?v=room29j';
import { Weather } from './weather.js?v=room29j';
import { SUPABASE_URL, SUPABASE_ANON_KEY, METERED_APP, METERED_KEY } from './config.js?v=room29j';
import { SERIES, CLASSES, SERIES_ORDER } from './series.js?v=room29j';
import { Net, newCode, loadTurn } from './net.js?v=room29j';
import { VIP_CODES, VIP_REVOKED } from './codes.js?v=room29j';
import { clamp, angDiff, rng, fmt, store, setMaxAniso, smooth } from './util.js?v=room29j';
import { OC_ON, oc, ocMe, agreedSlot, ocStandings, ocRoomCode } from './champs.js?v=room29j';

const $ = id => document.getElementById(id);
const VMAX = 100;

/* ---------------- Teams, drivers, tyres ---------------- */
// the 2026 grid: 11 teams, 2 drivers each (DRIVERS lists them in team order)
let TEAMS = [
  { name: 'McLaren', color: '#ff8000', accent: '#111111', liv: { p: 'twotone', c2: '#111111', c3: '#1fb4ff' } },
  { name: 'Ferrari', color: '#dc0000', accent: '#fff200', liv: { p: 'sash', c2: '#f4f4f4', c3: '#111111' } },
  { name: 'Red Bull Racing', color: '#1e2a5a', accent: '#e10600', liv: { p: 'arrow', c2: '#e10600', c3: '#ffcc00' } },
  { name: 'Mercedes', color: '#c8ccd0', accent: '#00a19c', liv: { p: 'fade', c2: '#111111', c3: '#00d2be' } },
  { name: 'Aston Martin', color: '#006f62', accent: '#cedc00', liv: { p: 'stripes', c2: '#cedc00', c3: '#0a2b26' } },
  { name: 'Alpine', color: '#0078c1', accent: '#ff87bc', liv: { p: 'fade', c2: '#ff87bc', c3: '#ffffff' } },
  { name: 'Williams', color: '#1868db', accent: '#ffffff', liv: { p: 'halves', c2: '#0a1e3d', c3: '#64c4ff' } },
  { name: 'Racing Bulls', color: '#f4f4f4', accent: '#1634cb', liv: { p: 'sash', c2: '#1634cb', c3: '#e10600' } },
  { name: 'Audi', color: '#5b5f63', accent: '#ff2d1a', liv: { p: 'nose', c2: '#ff2d1a', c3: '#111111' } },
  { name: 'Haas', color: '#f2f2f2', accent: '#e10600', liv: { p: 'twotone', c2: '#2a2a2a', c3: '#e10600' } },
  { name: 'Cadillac', color: '#111111', accent: '#e5e5e5', liv: { p: 'gulf', c2: '#e5e5e5', c3: '#b08d57' } },
];
let DRIVERS = [
  ['Lando Norris', 'NOR'], ['Oscar Piastri', 'PIA'],
  ['Charles Leclerc', 'LEC'], ['Lewis Hamilton', 'HAM'],
  ['Max Verstappen', 'VER'], ['Isack Hadjar', 'HAD'],
  ['George Russell', 'RUS'], ['Kimi Antonelli', 'ANT'],
  ['Fernando Alonso', 'ALO'], ['Lance Stroll', 'STR'],
  ['Pierre Gasly', 'GAS'], ['Franco Colapinto', 'COL'],
  ['Alex Albon', 'ALB'], ['Carlos Sainz', 'SAI'],
  ['Liam Lawson', 'LAW'], ['Arvid Lindblad', 'LIN'],
  ['Nico Hulkenberg', 'HUL'], ['Gabriel Bortoleto', 'BOR'],
  ['Esteban Ocon', 'OCO'], ['Oliver Bearman', 'BEA'],
  ['Sergio Perez', 'PER'], ['Valtteri Bottas', 'BOT'],
];
/* driver personalities: skill (pace), agg (how hard they attack and how late they brake when passing),
   def (how hard they defend), cons (consistency: fewer mistakes), tyre (wear rate: lower = kinder to tyres) */
const PERSONA = {
  NOR: [0.93, 0.7, 0.6, 0.85, 1.0], PIA: [0.92, 0.6, 0.7, 0.92, 0.95], LEC: [0.93, 0.75, 0.7, 0.8, 1.05], HAM: [0.92, 0.65, 0.8, 0.9, 0.9],
  VER: [0.98, 0.95, 0.95, 0.95, 0.95], HAD: [0.84, 0.75, 0.6, 0.75, 1.05], RUS: [0.91, 0.75, 0.75, 0.88, 1.0], ANT: [0.85, 0.8, 0.55, 0.72, 1.05],
  ALO: [0.9, 0.8, 0.95, 0.93, 0.85], STR: [0.78, 0.55, 0.55, 0.75, 1.0], GAS: [0.84, 0.65, 0.7, 0.85, 1.0], COL: [0.78, 0.8, 0.5, 0.68, 1.05],
  ALB: [0.85, 0.6, 0.75, 0.88, 0.95], SAI: [0.88, 0.65, 0.85, 0.9, 0.9], LAW: [0.8, 0.8, 0.7, 0.75, 1.05], LIN: [0.78, 0.75, 0.5, 0.7, 1.05],
  HUL: [0.83, 0.6, 0.8, 0.9, 0.95], BOR: [0.8, 0.65, 0.6, 0.78, 1.0], OCO: [0.82, 0.7, 0.9, 0.85, 0.95], BEA: [0.81, 0.8, 0.6, 0.75, 1.0],
  PER: [0.84, 0.6, 0.75, 0.82, 0.85], BOT: [0.83, 0.5, 0.7, 0.88, 0.95],
};
let SERIES_PERSONA = {};
// juniors and reserves who can come into F1 during a career: [name, code, number, born, available from, skill, agg, def, cons, tyre]
const CR_JUNIORS = [
  ['Yuki Tsunoda', 'TSU', 22, 2000, 2026, 0.86, 0.8, 0.65, 0.78, 1.0], ['Jack Doohan', 'DOO', 7, 2003, 2026, 0.79, 0.7, 0.6, 0.72, 1.0],
  ['Zhou Guanyu', 'ZHO', 24, 1999, 2026, 0.8, 0.55, 0.65, 0.85, 0.95], ['Felipe Drugovich', 'DRU', 34, 2000, 2026, 0.8, 0.6, 0.65, 0.84, 0.95],
  ['Paul Aron', 'ARO', 61, 2004, 2026, 0.79, 0.7, 0.6, 0.78, 1.0], ['Victor Martins', 'MAR', 97, 2001, 2026, 0.78, 0.7, 0.65, 0.76, 1.0],
  ['Leonardo Fornaroli', 'FOR', 26, 2004, 2026, 0.79, 0.6, 0.7, 0.88, 0.95], ['Dino Beganovic', 'BEG', 19, 2004, 2026, 0.77, 0.7, 0.6, 0.75, 1.0],
  ['Luke Browning', 'BRO', 25, 2002, 2026, 0.77, 0.65, 0.65, 0.8, 1.0], ['Jak Crawford', 'CRA', 21, 2005, 2026, 0.78, 0.75, 0.6, 0.76, 1.0],
  ['Alex Dunne', 'DUN', 28, 2005, 2027, 0.77, 0.8, 0.6, 0.72, 1.05], ['Gabriele Mini', 'MIN', 35, 2005, 2027, 0.76, 0.7, 0.6, 0.76, 1.0],
  ['Nikola Tsolov', 'TSO', 8, 2006, 2027, 0.75, 0.8, 0.55, 0.7, 1.05], ['Ugo Ugochukwu', 'UGO', 9, 2007, 2028, 0.74, 0.75, 0.55, 0.72, 1.0],
  ['Freddie Slater', 'SLA', 13, 2008, 2028, 0.75, 0.8, 0.55, 0.7, 1.0],
];
const CR_BORN = { NOR: 1999, PIA: 2001, LEC: 1997, HAM: 1985, VER: 1997, HAD: 2004, RUS: 1998, ANT: 2006, ALO: 1981, STR: 1998, GAS: 1996, COL: 2003, ALB: 1996, SAI: 1994, LAW: 2002, LIN: 2007, HUL: 1987, BOR: 2004, OCO: 1996, BEA: 2005, PER: 1990, BOT: 1989 };
CR_JUNIORS.forEach(j => PERSONA[j[1]] = j.slice(5));
let CR_SK = null;   // career mode: each driver's current skill (they improve and decline over the seasons)
const personaOf = code => { const a = PERSONA[code] || SERIES_PERSONA[code] || [0.85, 0.7, 0.7, 0.85, 1]; return { skill: (CR_SK && CR_SK[code]) || a[0], agg: a[1], def: a[2], cons: a[3], tyre: a[4] }; };
let CAR_NUMS = [4, 81, 16, 44, 3, 6, 63, 12, 14, 18, 10, 43, 23, 55, 30, 41, 27, 5, 31, 87, 11, 77];
let TEAM_MAP = DRIVERS.map((_, i) => Math.floor(i / 2));
const teamIdxOf = di => TEAM_MAP[di];
/* fixed line-ups: each driver always drives for their own team */
let FIXED_TEAMS = DRIVERS.map((_, i) => Math.floor(i / 2));
function shuffleTeams() { return FIXED_TEAMS.slice(); }
/* ---------------- Racing series ---------------- */
const F1_GRID = { teams: TEAMS, drivers: DRIVERS, nums: CAR_NUMS };
let SER = SERIES.f1;
const realCal = () => SER.calendar.map(id => TRACKS.findIndex(t => t.id === id)).filter(i => i >= 0);
const idsToIdx = ids => (ids || []).map(id => TRACKS.findIndex(t => t.id === id)).filter(i => i >= 0);
/* the calendar in play: a custom season's own list, otherwise the series' real one */
const calIdx = () => { const s = champMode() && loadSeason(); return s && s.cal && !s.finished ? idsToIdx(s.cal) : realCal(); };
/* building a custom season in the menu (championship mode, custom picked, no season running) */
const champMode = () => settings.mode === 'champ' || settings.mode === 'career';   // career seasons run on the championship code
const buildingCustom = () => { if (settings.mode !== 'champ' || settings.champType !== 'custom') return false; const s = loadSeason(); return !s || s.finished; };
/* a season's own rules (custom seasons store quali / weather / damage), otherwise the menu settings */
/* how likely 'random' weather brings rain, by track: never in the desert, more often where it really rains a lot, rare elsewhere */
const RAIN_NEVER = new Set(['sakhir', 'jeddah', 'lusail', 'abudhabi', 'lasvegas', 'rsaudi', 'derbyarena', 'kartdome']);
const RAIN_WET = new Set(['spa', 'silverstone', 'saopaulo', 'jacarepagua', 'sepang', 'singapore', 'nurburgring', 'nordschleife', 'zandvoort', 'montreal', 'rjapan', 'restonia', 'rfinland', 'rsweden', 'london', 'macau']);
const rainChance = T => { const id = T && T.def ? T.def.id : ''; return RAIN_NEVER.has(id) ? 0 : RAIN_WET.has(id) ? 0.3 : 0.15; };
const rule = k => (champMode() && game.season && game.season[k] !== undefined) ? game.season[k] : settings[k];
function applySeries(id) {
  SER = SERIES[id] || SERIES.f1;
  if (SER.id === 'f1') { TEAMS = F1_GRID.teams; DRIVERS = F1_GRID.drivers; CAR_NUMS = F1_GRID.nums; SERIES_PERSONA = {}; }
  else {
    TEAMS = SER.teams; DRIVERS = SER.drivers.map(d => [d[0], d[1]]);
    CAR_NUMS = SER.drivers.map((d, i) => d[3] ?? i + 2);
    SERIES_PERSONA = Object.fromEntries(SER.drivers.map(d => [d[1], d[2]]));
  }
  // teams can run two or three cars: the driver list says which team each driver is in
  FIXED_TEAMS = SER.id === 'f1' ? DRIVERS.map((_, i) => Math.floor(i / 2)) : SER.drivers.map((d, i) => d[4] ?? Math.floor(i / 2)); TEAM_MAP = FIXED_TEAMS.slice();
  builtFor = -1; crSync();
  if (SER.fullField) settings.track = TRACKS.findIndex(t => t.id === SER.calendar[0]);   // the Legendary Class Race is run at Le Mans
  if (champMode()) { const cal = calIdx(); if (!cal.includes(settings.track)) settings.track = cal[0]; }
}
// the class (physics, model, sound) a car races in
const PATS = ['stripes', 'twotone', 'sash', 'nose', 'arrow', 'fade', 'gulf', 'halves'];
const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
function liveryFor(teamIdx) {
  const t = TEAMS[teamIdx]; if (!t) return null;
  return t.liv || { p: PATS[(teamIdx * 3 + SER.id.length) % PATS.length], c2: t.accent, c3: lum(t.color) > 0.55 ? '#111111' : '#ffffff' };
}
const myLegClass = () => (SERIES.legend.classes.includes(settings.legClass) ? settings.legClass : 'gt3');
const CLS_TAG = { gt3: 'GT3', hyper: 'HY', cup: 'CUP', miata: 'MX5', kart: 'KART' };
function classFor(teamIdx, isMine) {
  if (SER.multiClass) { if (isMine) return SER.classes ? myLegClass() : settings.lmClass === 'gt3' ? 'gt3' : 'hyper'; return (TEAMS[teamIdx] && TEAMS[teamIdx].cls) || SER.cls; }
  return SER.cls;
}
const LIVERIES = ['#ffcc00', '#f8fafc', '#ef4444', '#3b82f6', '#10b981', '#a855f7', '#111827', '#d4af37', '#c9ced6', '#39ff14', '#202226', '#e8a598', '#b3121f', '#9fd8ff', '#16171a', '#4b5320', '#111111', '#f4f4f4', '#c9ced6', '#ff8c00', '#1b1f3a', '#e8edf2', '#2a0000', '#111111', '#111111'];
/* VIP liveries (unlocked with a code): special paint finishes */
const VIP_FROM = 7, VIP_LIV = { 7: { name: 'Gold', metal: 0.95, rough: 0.18 }, 8: { name: 'Chrome', metal: 1, rough: 0.06 }, 9: { name: 'Neon', metal: 0.2, rough: 0.3, glow: '#39ff14' }, 10: { name: 'Carbon & Gold', metal: 0.35, rough: 0.3, c2: '#d4af37' },
  11: { name: 'Rose Gold', metal: 0.95, rough: 0.15 }, 12: { name: 'Red Chrome', metal: 1, rough: 0.07 }, 13: { name: 'Ice Chrome', metal: 1, rough: 0.06 }, 14: { name: 'Matte Black', metal: 0.1, rough: 0.85, c2: '#ff2d2d' },
  // VIP liveries pack: special patterns (pat), second colour (c2) and pinstripe/third colour (c3)
  15: { name: 'Camo', metal: 0.05, rough: 0.8, pat: 'camo', c2: '#2f3a1f', c3: '#8a8f5a' }, 16: { name: 'Flames', metal: 0.3, rough: 0.25, pat: 'flames', c2: '#ffd400', c3: '#ff5a00' },
  17: { name: 'Checkered', metal: 0.2, rough: 0.3, pat: 'checker', c2: '#111111', c3: '#e10600' }, 18: { name: 'Holographic', metal: 0.9, rough: 0.12, pat: 'holo', c2: '#ffffff', c3: '#ffffff' },
  19: { name: 'Tiger', metal: 0.2, rough: 0.35, pat: 'tiger', c2: '#111111', c3: '#5a2a00' }, 20: { name: 'Lightning', metal: 0.4, rough: 0.25, pat: 'bolt', c2: '#00e5ff', c3: '#ffffff', glow: '#003a44' },
  21: { name: 'Arctic Camo', metal: 0.05, rough: 0.8, pat: 'camo', c2: '#9aa8b6', c3: '#5f6d7a' }, 22: { name: 'Hellfire', metal: 0.3, rough: 0.25, pat: 'flames', c2: '#ff2d2d', c3: '#ff9a00' },
  23: { name: 'Gold Checker', metal: 0.75, rough: 0.2, pat: 'checker', c2: '#d4af37', c3: '#d4af37' }, 24: { name: 'Toxic', metal: 0.2, rough: 0.3, pat: 'tiger', c2: '#39ff14', c3: '#1f8a0a' } };
/* VIP extras: gold rims, coloured underglow (both seen by other players online) and podium fireworks */
const GLOWS = [null, '#22d3ee', '#ff2bd6', '#39ff14', '#ffcc00', '#ff3b30'], GLOW_NAMES = ['Off', 'Blue', 'Pink', 'Green', 'Gold', 'Red'];
/* VIP garage: any main and accent colour, and a paint finish (shared with other players online) */
const FINISHES = [['Gloss', 0.25, 0.3, 1], ['Matte', 0.05, 0.85, 0], ['Chrome', 1, 0.05, 1], ['Pearl', 0.6, 0.2, 1], ['Satin', 0.35, 0.55, 0.3], ['Candy', 0.85, 0.12, 1]];
const HEX = /^#[0-9a-f]{6}$/i;
const myPaint = () => isVip() && settings.vipPaint && HEX.test(settings.vipC1 || '') ? { c1: settings.vipC1, c2: HEX.test(settings.vipC2 || '') ? settings.vipC2 : '#111827', f: (settings.vipFin | 0) % FINISHES.length } : null;
const paintOk = pp => pp && HEX.test(pp.c1 || '') && HEX.test(pp.c2 || '') ? pp : null;
function applyPaint(car, pp) {
  const m = car && car.mats && car.mats.body, F = pp && FINISHES[(pp.f | 0) % FINISHES.length]; if (!m || !F) return;
  m.metalness = F[1]; m.roughness = F[2]; if ('clearcoat' in m) m.clearcoat = F[3]; if (m.emissive) m.emissiveIntensity = 0; m.needsUpdate = true;
}
const myExtras = () => isVip() ? { rims: settings.vipRims !== false ? 1 : 0, glow: settings.vipGlow || 0, smoke: settings.vipSmoke || 0, flames: settings.vipFlames !== false ? 1 : 0, paint: myPaint(), trail: settings.vipTrail | 0 } : { rims: 0, glow: 0, smoke: 0, flames: 0 };
const SMOKES = [null, '#f2c94c', '#ff2bd6', '#22d3ee', '#39ff14', '#ff3b30', '#a855f7'], SMOKE_NAMES = ['Normal', 'Gold', 'Pink', 'Blue', 'Green', 'Red', 'Purple'];
const QCHAT = ['GG!', 'Nice move!', 'Sorry!', 'Thanks!', 'Good race!', 'See ya!'];
function makeCrown() { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#d4af37', emissive: '#7a5a00', emissiveIntensity: 0.6, metalness: 1, roughness: 0.25 }); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 20, 1, true), m)); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, c = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 6), m); c.position.set(Math.cos(a) * 0.42, 0.26, Math.sin(a) * 0.42); g.add(c); } g.position.y = 2.1; return g; }   // gold rims on unless switched off
let goldRim = null, goldFace = null, glowTex = null;
/* VIP neon light trail: a glowing ribbon that follows the car's path and fades out behind it */
const TRAILS = [null, '#00e5ff', '#ff2bd6', '#39ff14', '#ffd400', '#ff3b30', '#ffffff', 'rainbow'], TRAIL_NAMES = ['Off', 'Cyan', 'Pink', 'Green', 'Yellow', 'Red', 'White', 'Rainbow'];
const TRAIL_N = 60, trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
function trailTick(c, dt) {
  const g = c.group; if (!g || !g.visible) { if (c.trail) c.trail.visible = false; return; }
  if (!c.trail) {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(TRAIL_N * 2 * 3), col = new Float32Array(TRAIL_N * 2 * 3), idx = [];
    for (let k = 0; k < TRAIL_N - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
    c.trail = new THREE.Mesh(geo, trailMat); c.trail.frustumCulled = false; c.trail.renderOrder = 3; scene.add(c.trail); c.trailPts = [];
  }
  c.trail.visible = true;
  // a point every ~1.2 m, taken just behind the car's rear wing
  const h = g.rotation.y, bx = g.position.x - Math.sin(h) * 2.4, bz = g.position.z - Math.cos(h) * 2.4, by = game.replay ? g.position.y : bankH(game.T, c.idx || 0, c.lat || 0);   // the car's own height is set later in the frame
  const P = c.trailPts, last = P[0];
  // P[0] rides with the car; once it is 1.2 m clear of the last fixed point, a new fixed point is laid down
  if (!last) P.push([bx, by, bz, h], [bx, by, bz, h]);
  else { last[0] = bx; last[1] = by; last[2] = bz; last[3] = h; if (P.length < 2 || Math.hypot(bx - P[1][0], bz - P[1][2]) > 1.2) { P.unshift([bx, by, bz, h]); if (P.length > TRAIL_N) P.pop(); } }
  const pos = c.trail.geometry.attributes.position.array, col = c.trail.geometry.attributes.color.array, base = c.trailRainbow ? null : c.trailCol, tc = new THREE.Color();
  for (let k = 0; k < TRAIL_N; k++) {
    const p = P[Math.min(k, P.length - 1)] || [bx, by, bz, h], fade = P.length > 1 ? Math.max(0, 1 - k / (P.length - 1)) : 0, a = k * 6;
    // a flat glowing band about a metre wide, just above the road, so it shows from behind and from above
    const cx = Math.cos(p[3]) * 0.32, cz = -Math.sin(p[3]) * 0.32, w = 0.3 + 0.7 * fade;
    pos[a] = p[0] + cx * w; pos[a + 1] = p[1] + 0.32; pos[a + 2] = p[2] + cz * w; pos[a + 3] = p[0] - cx * w; pos[a + 4] = p[1] + 0.32; pos[a + 5] = p[2] - cz * w;
    if (base) tc.copy(base); else tc.setHSL(((k * 0.05 + performance.now() * 0.0004) % 1), 1, 0.55);
    const f = fade * fade * 0.85; col[a] = col[a + 3] = tc.r * f; col[a + 1] = col[a + 4] = tc.g * f; col[a + 2] = col[a + 5] = tc.b * f;
  }
  c.trail.geometry.attributes.position.needsUpdate = true; c.trail.geometry.attributes.color.needsUpdate = true;
}
function vipExtras(car, x) {
  if (!car || !x) return;
  const tr = TRAILS[x.trail | 0]; car.trailRainbow = tr === 'rainbow'; car.trailCol = tr && tr !== 'rainbow' ? new THREE.Color(tr) : null;
  car.smokeCol = x.smoke && SMOKES[x.smoke] ? new THREE.Color(SMOKES[x.smoke]) : null; car.flames = !!x.flames;
  if (x.rims) {
    goldRim = goldRim || new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.18, metalness: 1 });
    if (!goldFace) {
      // the wheel face you actually see: polished gold with five spokes and a bright centre nut
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
      g.fillStyle = '#8a6a12'; g.fillRect(0, 0, 128, 128); g.translate(64, 64);
      g.strokeStyle = '#f2d27a'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 57, 0, Math.PI * 2); g.stroke();
      for (let k = 0; k < 5; k++) { g.rotate(Math.PI * 2 / 5); g.fillStyle = '#e8c45a'; g.beginPath(); g.moveTo(-7, 14); g.lineTo(7, 14); g.lineTo(4, 54); g.lineTo(-4, 54); g.fill(); }
      g.fillStyle = '#fff1b8'; g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fill();
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      goldFace = new THREE.MeshStandardMaterial({ map: t, roughness: 0.22, metalness: 0.9 });
    }
    car.group.traverse(o => { if (!o.isMesh || !o.material || !o.material.userData) return; if (o.material.userData.part === 'rim') o.material = goldRim; else if (o.material.userData.part === 'face') o.material = goldFace; });
  }
  const g = GLOWS[x.glow | 0];
  if (g) {
    if (!glowTex) { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c2 = cv.getContext('2d'), gr = c2.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c2.fillStyle = gr; c2.fillRect(0, 0, 128, 128); glowTex = new THREE.CanvasTexture(cv); }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 6.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: g, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.position.y = 0.03; m.renderOrder = 2; car.group.add(m);
  }
}
if (VIP_REVOKED.includes(store.get('apexgp-vip-code'))) { store.set('apexgp-vip', '0'); store.set('apexgp-vip-code', ''); }   // a code the owner switched off
const isVip = () => store.get('apexgp-vip') === '1';
/* driver level: XP from every race (VIPs earn double), shown in the menu and next to your name online */
const myXp = () => Math.max(0, parseInt(store.get('apexgp-xp'), 10) || 0);
const levelOf = xp => Math.floor((Math.sqrt(1 + 8 * xp / 100) - 1) / 2) + 1;   // level n needs 100 x (1+2+...+(n-1)) XP
const xpFor = lv => 100 * (lv - 1) * lv / 2;
function lvlUi() {
  const el = document.getElementById('lvlBadge'); if (!el) return;
  const xp = myXp(), lv = levelOf(xp), a = xpFor(lv), b2 = xpFor(lv + 1);
  el.innerHTML = '<b>LV ' + lv + '</b><span class="lvbar"><i style="width:' + Math.round((xp - a) / (b2 - a) * 100) + '%"></i></span><small>' + (xp - a) + ' / ' + (b2 - a) + ' XP' + (isVip() ? ' · 2x VIP' : '') + '</small>';
  el.classList.toggle('vip', isVip());
}
function addXp(base, why) {
  const gain = Math.round(base * (isVip() ? 2 : 1)), before = levelOf(myXp()), xp = myXp() + gain; store.set('apexgp-xp', String(xp));
  const after = levelOf(xp); lvlUi();
  if (after > before) { radio('LEVEL UP! You are now level ' + after + '.', 'good', 6); try { say('Level up! Level ' + after + '.', true); } catch (e) { /* no voice */ } }
  return gain;
}
/* what free players get: F1 on 8 famous tracks, in Quick Race, Time Trial and online. Everything else is VIP. */
// free players get every track on the real F1 calendar; VIP unlocks the rest (classic, rally, kart and fantasy tracks)
const FREE_TRACKS = SERIES.f1.calendar.slice();
const trackVip = d => !!d && (d.vip || !FREE_TRACKS.includes(d.id));
const seriesVip = id => id !== 'f1';
const modeVip = m => m === 'career' || m === 'derby';   // championships are free; career mode and the bus derby are VIP
const myLivery = () => settings.livery >= VIP_FROM && !isVip() ? 0 : settings.livery;
function vipFinish(car, k) {
  const v = VIP_LIV[k], m = car && car.mats && car.mats.body; if (!v || !m) return;
  m.metalness = v.metal; m.roughness = v.rough; if (v.glow && m.emissive) { m.emissive.set(v.glow); m.emissiveIntensity = 0.35; }
  m.needsUpdate = true;
}
/* more VIP perks: own car number, helmet design, night racing, victory donuts, Time Trial ghost, win horn and message */
const HELMETS = [['White & black', '#f4f4f4', '#111111'], ['Gold', '#d4af37', '#111111'], ['Black & gold', '#111111', '#d4af37'], ['Red', '#e10600', '#ffffff'], ['Blue', '#1e5fd0', '#ffffff'], ['Neon', '#39ff14', '#111111'], ['Pink', '#ff2bd6', '#ffffff'], ['Chrome', '#c9ced6', '#e10600']];
const myNum = () => isVip() && settings.vipNum ? settings.vipNum : 1;
const myHelmet = () => isVip() ? (settings.vipHelmet || 0) : -1;
const myNight = () => isVip() && !!settings.vipNight;
const vipMsgText = () => String(settings.vipMsg || '').replace(/[<>&]/g, '').slice(0, 40);
const helmetTex = {};
function helmetDesign(car, k) {
  const H = HELMETS[k]; if (!H || !car || !car.helmet) return;
  if (!helmetTex[k]) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const g = cv.getContext('2d');
    g.fillStyle = H[1]; g.fillRect(0, 0, 256, 128);
    g.fillStyle = H[2]; g.fillRect(0, 40, 256, 14); g.fillRect(116, 0, 24, 128);              // band and crown stripe
    g.fillStyle = H[1] === '#d4af37' || H[2] === '#d4af37' ? '#f7e7a1' : H[2]; for (let x = 0; x < 256; x += 32) { g.beginPath(); g.arc(x + 16, 92, 6, 0, 7); g.fill(); }
    helmetTex[k] = new THREE.CanvasTexture(cv); helmetTex[k].colorSpace = THREE.SRGBColorSpace;
  }
  car.helmet.traverse(o => { if (o.isMesh && o.material && o.material.clearcoat === 1 && o.material.color) { o.material = o.material.clone(); o.material.color.set('#ffffff'); o.material.map = helmetTex[k]; o.material.metalness = k === 7 ? 0.9 : 0.3; o.material.needsUpdate = true; } });
}
/* VIP sky: sunset, dawn, fog or a thunderstorm (with rain and lightning) at any track */
const SKIES = [['', 'Normal'], ['sunset', 'Sunset'], ['dawn', 'Dawn'], ['fog', 'Fog'], ['storm', 'Thunderstorm']];
const mySky = () => { if (game.mp) return game.mp.sky || '';   // online: the (VIP) host's choice for the whole room
  const D = typeof dailyOn === 'function' && dailyOn(); if (D) return D.sky; return isVip() ? (SKIES.some(v => v[0] === settings.vipSky) ? settings.vipSky : '') : ''; };
function skyTheme(th, k) {
  if (!k || th.night) return th;
  const o = {
    sunset: { sunElev: 4, sunAz: 255, turbidity: 9, rayleigh: 3.2, mie: 0.025, exposure: 0.52, fog: '#e3a77e', fogDensity: th.fogDensity * 1.3, bloom: 0.5 },
    dawn: { sunElev: 6, sunAz: 105, turbidity: 6, rayleigh: 3.6, mie: 0.014, exposure: 0.48, fog: '#c9bfd8', fogDensity: th.fogDensity * 2.2, bloom: 0.4 },
    fog: { sunElev: 28, turbidity: 12, rayleigh: 0.8, mie: 0.025, exposure: 0.5, fog: '#c9cdd1', fogDensity: 0.0042, bloom: 0.3 },
    storm: { sunElev: 22, turbidity: 16, rayleigh: 0.5, mie: 0.035, exposure: 0.36, fog: '#5f6973', fogDensity: 0.0011, bloom: 0.3 },
  }[k];
  return o ? Object.assign({}, th, o) : th;
}
function nightTheme(th) {
  if (th.night) return th;
  return Object.assign({}, th, { night: true, lights: true, nightSky: ['#03050d', '#1b2340'], exposure: Math.max(0.9, th.exposure || 0), bloom: Math.max(0.5, th.bloom || 0), fog: '#0b1020' });
}
let vipNames = null;
async function loadVipNames() {
  if (vipNames || !LB_ON) return vipNames || new Set();
  try { const r = await fetch(SUPABASE_URL + '/rest/v1/vip_names?select=name&limit=2000', { headers: lbHeaders }); vipNames = new Set(r.ok ? (await r.json()).map(x => x.name) : []); } catch (e) { vipNames = new Set(); }
  return vipNames;
}
function registerVipName() {
  const n = lbName(); if (!n || !isVip() || !LB_ON) return;
  fetch(SUPABASE_URL + '/rest/v1/vip_names', { method: 'POST', headers: { ...lbHeaders, Prefer: 'return=minimal,resolution=ignore-duplicates' }, body: JSON.stringify({ name: n }) }).catch(() => {});
  if (vipNames) vipNames.add(n);
}
const accentFor = k => VIP_LIV[k] && VIP_LIV[k].c2 ? VIP_LIV[k].c2 : LIVERIES[k] === '#111827' ? '#ffcc00' : '#111827';
async function vipRpc(fn, args) {
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json', ...(SUPABASE_ANON_KEY.startsWith('eyJ') ? { Authorization: 'Bearer ' + SUPABASE_ANON_KEY } : {}) }, body: JSON.stringify(args) });
    let data = null; try { data = await r.json(); } catch (e) { /* empty */ }
    return { status: r.status, data };
  } catch (e) { return { status: 0, data: null }; }
}
/* on start-up: VIP stays on only while the database confirms this device's token (offline: left as it is) */
async function vipVerify() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
  const tok = store.get('apexgp-vip-token');
  if (!tok && store.get('apexgp-vip') !== '1') return;
  const r = await vipRpc('vip_check', { p_token: tok || '00000000-0000-0000-0000-000000000000' });
  if (r.status !== 200) return;   // not set up yet, or offline: nothing changes
  if (r.data === true) return;
  // no valid token: VIP off. A player who redeemed before the online check just enters their code once more.
  const legacy = !tok;
  store.set('apexgp-vip', '0'); store.set('apexgp-vip-token', '');
  if (legacy) store.set('apexgp-vip-reenter', '1');
  if (seriesVip(settings.series)) settings.series = 'f1';
  if (modeVip(settings.mode)) settings.mode = 'race';
  if (settings.mode === 'derby') settings.mode = 'race';
  if (typeof window.__vipChanged === 'function') window.__vipChanged(legacy);
}
async function redeemVip(raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 8) return 'Type the whole code, like APEX-XXXX-XXXX.';
  let hash = '';
  try { const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('apexgp-vip:' + code)); hash = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { return 'Your browser could not check the code.'; }
  // codes are checked online when the database has the VIP functions (supabase/vip-codes.sql): the database hands
  // this device a secret token, and the token is re-checked every time the game starts
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    const r = await vipRpc('vip_claim', { p_hash: hash });
    if (r.status === 200 && r.data) {
      if (r.data.ok) { store.set('apexgp-vip', '1'); store.set('apexgp-vip-token', r.data.token); store.set('apexgp-vip-code', hash.slice(0, 24)); store.set('apexgp-vip-reenter', ''); return true; }
      return r.data.why === 'used' ? 'That code has already been used.' : r.data.why === 'revoked' ? 'That code has been switched off.' : 'That code is not valid.';
    }
  }
  return 'Could not check the code online. Check your internet and try again.';
}
const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
// 100 = right on the limit and slightly over it (they rely on kerbs and run-off); 75 ≈ old Hard
// 101-200: beyond human. They stay on the limit (pace) but get ever more grip, braking and power (aiBoost)
const aiPace = s => 0.8 + 0.225 * Math.pow(clamp(s, 0, 100) / 100, 0.75) + 0.015 * clamp((s - 100) / 100, 0, 1);
const aiPaceCap = s => 1.035 + 0.015 * clamp((s - 100) / 100, 0, 1);
// skill 80-100 also get extra grip, braking and power so the very top is genuinely hard to beat
const aiBoost = s => 1 + BOOST_MAX * Math.pow(clamp((s - 70) / 30, 0, 1), 2) + 0.5 * clamp((s - 100) / 100, 0, 1);
const BOOST_MAX = 0.16;
const GEARS = [0, 22, 33, 44, 54, 64, 74, 84, 200];
const CAMS = ['COCKPIT', 'T-CAM', 'CHASE', 'HELMET CAM ★', 'BUMPER CAM ★', 'TV CAM ★'];   // the last three are VIP cameras
const camCount = () => isVip() ? CAMS.length : 3;
const COMP = {
  soft: { name: 'Soft', s: 'S', color: '#e2231a', grip: 1.035, life: 0.4 },
  medium: { name: 'Medium', s: 'M', color: '#f5c400', grip: 1.0, life: 0.68 },
  hard: { name: 'Hard', s: 'H', color: '#e8e8e8', grip: 0.972, life: 0.8 },
  inter: { name: 'Intermediate', s: 'I', color: '#2bb54a', grip: 0.93, life: 0.7 },
  wet: { name: 'Wet', s: 'W', color: '#1e6fe0', grip: 0.9, life: 0.95 },
};
const SLICK = c => c === 'soft' || c === 'medium' || c === 'hard';
const lerp4 = (pts, w) => { for (let i = 1; i < pts.length; i++) if (w <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (w - a) / (b - a); } return pts[pts.length - 1][1]; };
function tyreGrip(comp, wear, wet) {
  let g;
  if (SLICK(comp)) g = COMP[comp].grip * lerp4([[0, 1], [0.3, 0.84], [0.6, 0.67], [1, 0.52]], wet);
  else if (comp === 'inter') g = lerp4([[0, 0.86], [0.3, 0.93], [0.6, 0.9], [1, 0.74]], wet);
  else g = lerp4([[0, 0.78], [0.3, 0.85], [0.6, 0.9], [1, 0.89]], wet);
  return g * clamp(1 - 0.16 * Math.min(wear, 1) ** 2 - 0.3 * Math.max(0, wear - 1), 0.55, 1);
}

/* ---------------- Renderer & world ---------------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = false;
setMaxAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.08, 20000);
const world = new World(renderer, scene);
const weather = new Weather(scene);
const smoke = new Particles(scene, 1600, false);
const sparks = new Particles(scene, 500, true);
const fireworks = new Fireworks(scene);
const skids = new Skids(scene);

const settings = Object.assign({ steer: 'normal', series: 'f1', lmClass: 'hyper', track: 0, mode: 'race', laps: 5, opp: 9, ai: 50, line: 'off', livery: 0, quali: 'on', weather: 'random', damage: 'sim', champType: 'real' }, store.json('apexgp2-settings', {}));
if (seriesVip(settings.series) && store.get('apexgp-vip') !== '1') settings.series = 'f1';
if (modeVip(settings.mode) && store.get('apexgp-vip') !== '1') settings.mode = 'race';
if (settings.mode === 'derby' && store.get('apexgp-vip') !== '1') settings.mode = 'race';   // the bus derby is VIP only   // VIP-only series need a code
if (settings.track >= TRACKS.length) settings.track = 0;
if (typeof settings.diff === 'string') { settings.ai = { easy: 25, medium: 50, hard: 72 }[settings.diff] ?? 50; delete settings.diff; }
delete settings.gfx;
const saveSettings = () => store.set('apexgp2-settings', JSON.stringify(settings));

let builtFor = null;
function buildTrack(i) {
  const key = i + (myNight() ? ':night' : '') + (mySky() ? ':' + mySky() : '');
  if (builtFor === key) return getTrack(i);
  const T = getTrack(i);
  T.baseTheme = T.baseTheme || T.theme; T.theme = myNight() ? nightTheme(T.baseTheme) : skyTheme(T.baseTheme, mySky());   // VIP: night racing or a special sky anywhere
  world.build(T, 0, TEAMS.map(t => t.color), TEAMS.map(t => t.name));
  builtFor = key;
  smoke.clear(); sparks.clear(); skids.clear();
  return T;
}

/* ---------------- Audio ---------------- */
const sound = new Sound();
sound.muted = store.get('apexgp-muted') === '1';
// wake the sound on every tap, click or key press (browsers block audio that is not started by the player), and
// again when coming back to the tab (iOS suspends it in the background)
for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) window.addEventListener(ev, () => sound.unlock(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && sound.ctx) sound.unlock(); });
/* the sound button (top centre): shows whether sound is really playing; tap it to switch sound on or off */
function sndUi() {
  const b = document.getElementById('sndBtn'); if (!b) return;
  const st = sound.ctx ? sound.ctx.state : 'none', blocked = !sound.muted && st !== 'running';
  b.textContent = sound.muted ? '🔇 Sound off' : blocked ? '🔈 Tap for sound' : '🔊 Sound on';
  b.classList.toggle('off', sound.muted || blocked);
  b.style.top = game.derby && game.state === 'race' ? '74px' : '';   // below the derby health bar
}
setInterval(sndUi, 1000);
window.addEventListener('DOMContentLoaded', () => {
  const b = document.getElementById('sndBtn'); if (!b) return;
  b.addEventListener('click', e => {
    e.stopPropagation(); sound.unlock();
    const st = sound.ctx ? sound.ctx.state : 'none';
    if (sound.muted || st === 'running') { sound.muted = !sound.muted; store.set('apexgp-muted', sound.muted ? '1' : '0'); }   // a blocked sound is just woken up, not muted
    if (!sound.muted) try { sound.horn(); } catch (err) { /* no sound */ }   // a quick test beep so you can hear it works
    setTimeout(sndUi, 150); sndUi();
  });
  sndUi();
});
const audio = { init() { sound.init(); }, set() {}, get muted() { return sound.muted; }, set muted(v) { sound.muted = v; } };

/* ---------------- Championship ---------------- */
const seasonKey = () => settings.mode === 'career' ? 'apexgp3-career-season' : 'apexgp3-season' + (SER.id === 'f1' ? '' : '-' + SER.id);
const loadSeason = () => store.json(seasonKey(), null);
const saveSeason = s => store.set(seasonKey(), JSON.stringify(s));
function newSeason() {
  if (settings.mode === 'career') return careerNewSeason();
  const r = rng(Date.now() & 0xfffff);
  const order = DRIVERS.map((d, i) => i).sort(() => r() - 0.5).slice(0, settings.opp);
  const s = { round: 0, laps: settings.laps, ai: settings.ai, opp: settings.opp, lineup: order.map(di => ({ di, rating: 0.99 + r() * 0.02 })), pts: {}, finished: false };
  if (settings.champType === 'custom' && customCal().length) Object.assign(s, { cal: customCal().slice(), quali: settings.quali, weather: settings.weather, damage: settings.damage });
  s.teamMap = shuffleTeams(r, s.lineup.slice(1).map(l => l.di));
  s.pts.YOU = 0; order.forEach(di => s.pts[DRIVERS[di][1]] = 0);
  saveSeason(s); return s;
}

/* ---------------- Game state ---------------- */
const game = { state: 'menu', T: null, cars: [], player: null, mate: null, session: null, phase: 'idle', lightsT: 0, goAt: 0, raceTime: 0, camMode: 2, paused: false, finishCount: 0, orbit: 0, resultsAt: 0, season: null, laps: 5, skill: 50, q: null, grid: null, wx: {}, to: null, fastest: Infinity };
const cm = parseInt(store.get('apexgp-cam'), 10); if (cm >= 0 && cm < CAMS.length) game.camMode = cm;
const keys = {};
// VIP cars (not online): the V10 monster and the 1960s / 1980s classics; their times are kept separate
const VIP_CARS = [['', 'Off'], ['v10', 'V10 monster'], ['classic60', '1960s classic'], ['turbo80', '1980s turbo'], ['f2', 'F2'], ['indy', 'IndyCar'], ['gt3', 'GT3'], ['hyper', 'Hypercar'], ['rally', 'Rally car'], ['miata', 'MX-5'], ['bus', 'London bus'], ['cup', 'Flat-Six Cup car'], ['kart', 'Go-kart']];   // any car on any track
/* VIP daily challenge: one track, car and sky for everyone each day (UTC), Time Trial, its own leaderboard */
function dailyToday() {
  const d = new Date(), date = d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
  let h = 2166136261; for (const ch of 'apexgp-daily-' + date) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pick = (arr, salt) => arr[((h ^ Math.imul(salt, 2654435761)) >>> 0) % arr.length];
  const pool = TRACKS.map((t, i) => i).filter(i => !TRACKS[i].arena && !TRACKS[i].noBarriers && TRACKS[i].surface !== 'dirt' && TRACKS[i].surface !== 'gravel');
  const track = pick(pool, 1), car = pick(VIP_CARS.filter(v => v[0]), 2)[0], sky = pick(SKIES, 3)[0];
  return { date, track, car, sky };
}
const dailyOn = () => { if (!isVip() || !settings.daily || settings.mode !== 'tt') return null; const D = dailyToday(); return settings.track === D.track && settings.dailyDate === D.date ? D : null; };
const vipCarCls = () => { const D = dailyOn(); if (D) return D.car; if (!isVip() || settings.mode === 'mp') return ''; const c = settings.vipCar ?? (settings.vipV10 ? 'v10' : ''); return VIP_CARS.some(v => v[0] === c) ? c : ''; };
const v10On = () => vipCarCls() === 'v10';
const serKey = id => (dailyOn() ? 'daily' + dailyOn().date + '-' : vipCarCls() ? vipCarCls() + '-' : SER.id === 'f1' ? '' : SER.id + '-') + id;
const bestKey = T => 'apexgp2-best-' + serKey(T.def.id);
const recordFor = T => { const v = parseFloat(store.get(bestKey(T))); return isFinite(v) ? v : 0; };
const T = () => game.T;
const isRace = () => game.session === 'race';
const racing = () => isRace() && game.phase === 'race';
const curLap = c => Math.max(1, c.maxDone + 1);

function clearCars() { world.resetCrews(); for (const c of game.cars) { scene.remove(c.group); if (c.trail) { scene.remove(c.trail); c.trail.geometry.dispose(); } disposeCar(c); } game.cars = []; game.player = null; game.mate = null; }

function resetState(c) {
  Object.assign(c, {
    x: 0, z: 0, h: 0, vh: 0, v: 0, steer: 0, spin: 0, slip: 0, idx: 0, prog: 0, lat: 0, surf: 0, gripNow: 1, maxDone: -1, lapStart: 0, lastLap: 0, bestLap: Infinity,
    lapInvalid: false, lapTimes: [], finished: false, finishTime: 0, finishOrder: 0, splits: {}, lastBucket: -1e9, laneOff: 0, laneTarget: 0, blockT: 0, startDelay: 0,
    autopilot: false, inp: { throttle: 0, brake: 0, steer: 0 }, gear: 0, rpm: 4000, wheelRot: 0, hitT: 0, scrub: 0, sparkT: Math.random(),
    drsArmed: -1, drsOpen: false, drsGap: Infinity, offLimits: false, strikes: 0, penalty: 0, contactT: -9, pitReq: false, pit: null, pits: 0,
    dmg: { fw: 0, rw: 0, susp: 0, punct: false, pull: 0 }, dnf: false, retire: null, yieldT: 0, active: true, sessBest: Infinity, timedLaps: 0, evalT: 0, wearWarn: 0, outLap: false, inPitRoad: false, impact: 0, pitExitT: -99, lift: 0,
  });
  c.fwing.visible = c.rwing.visible = true;
}
function setTyres(c, comp) { c.tyre = { comp, wear: 0 }; c.tyreLap = Math.max(1, (c.maxDone ?? -1) + 1); c.stints = c.stints || []; c.stints.push(comp); setCompound(c, comp); }

/* Build the field: player, teammate (in Your Team colours) and AI rivals */
function makeField(lineup, skill) {
  clearCars();
  // career: you race in your team's colours and car (its development level sets the car's performance)
  const CR = settings.mode === 'career' && SER.id === 'f1' ? loadCareer() : null, CT = CR ? TEAMS[CR.team] : null;
  const lv = myLivery(), mp0 = CR ? null : myPaint(), colr = CT ? CT.color : mp0 ? mp0.c1 : LIVERIES[lv], acc = CT ? CT.accent : mp0 ? mp0.c2 : accentFor(lv);
  const basePcls = classFor(TEAMS.length, true), pcls = CR ? 'f1' : vipCarCls() || basePcls;
  const V0 = VIP_LIV[lv], myLiv = CT ? liveryFor(CR.team) : V0 && V0.pat && !mp0 ? { p: V0.pat, c2: V0.c2, c3: V0.c3 } : { p: PATS[(lv * 5) % PATS.length], c2: acc, c3: acc === '#111827' ? '#ffcc00' : '#ffffff' };
  const myTeamName = CT ? CT.name : 'Your Team', myTeamIdx = CR ? CR.team : TEAMS.length;
  const p = Object.assign(makeCar({ color: colr, accent: acc, helmet: '#ffffff', number: myNum(), compound: 'medium', model: CLASSES[pcls].model, livery: myLiv }), { name: 'You', code: 'YOU', team: myTeamName, color: colr, isPlayer: true, pace: 1, teamIdx: myTeamIdx, cls: pcls, spec: CR ? careerSpec(CR, CR.team) : CLASSES[pcls] });
  if (mp0) applyPaint(p, mp0); else if (!CR) vipFinish(p, lv);
  world.setTeamCrew(myTeamIdx, CR ? colr : isVip() ? '#d4af37' : '#ffcc00');   // VIP: a gold pit crew
  vipExtras(p, myExtras()); helmetDesign(p, myHelmet()); p.vip = isVip(); mergeCarStatic(p); game.cars.push(p); game.player = p; addLiveMirrors(p, mirrorRT.texture); p.hasMirrors = true;
  lineup.forEach((L, k) => {
    const di = L.di, mate = k === 0 && settings.mode !== 'tt';
    const retro = !CR && !!vipCarCls() && pcls !== 'v10';   // a VIP car (classic or any other) races a whole field of the same car
    const tm = TEAMS[teamIdxOf(di)], cls = retro ? pcls : mate ? basePcls : classFor(teamIdxOf(di), false);
    const c = Object.assign(makeCar({ color: mate ? colr : tm.color, accent: mate ? acc : tm.accent, helmet: ['#ffffff', '#ffcc00', '#ff4d4d', '#4da6ff'][di % 4], number: CAR_NUMS[di], compound: 'medium', model: CLASSES[cls].model, livery: mate ? myLiv : liveryFor(teamIdxOf(di)) }), { cls, spec: CR ? careerSpec(CR, mate ? CR.team : teamIdxOf(di)) : CLASSES[cls] },
      { name: DRIVERS[di][0], code: DRIVERS[di][1], team: mate ? myTeamName : tm.name, color: mate ? colr : tm.color, isPlayer: false, mate, teamIdx: mate ? myTeamIdx : teamIdxOf(di),
        per: personaOf(DRIVERS[di][1]), pace: Math.min(aiPaceCap(skill), aiPace(skill) * L.rating * (1 + (personaOf(DRIVERS[di][1]).skill - 0.86) * 0.03)), lateBrake: skill >= 70, rating: L.rating, boost: aiBoost(skill) });
    mergeCarStatic(c); addLodProxy(c); game.cars.push(c); if (mate) game.mate = c;
  });
  for (const c of game.cars) { resetState(c); c.stints = []; scene.add(c.group); }
  p.steering.visible = true;
}

/* ---------------- Placement: grid, garage ---------------- */
function placeOnTrack(c, idx, lat, Tr) {
  c.idx = idx; c.lat = lat; c.x = Tr.px[idx] + Tr.nx[idx] * lat; c.z = Tr.pz[idx] + Tr.nz[idx] * lat; c.h = c.vh = Math.atan2(Tr.tx[idx], Tr.tz[idx]);
}
function placeGrid(order, Tr) {
  order.forEach((c, s) => {
    const back = 8 + s * 8, idx = (Tr.N - Math.round(back / DS)) % Tr.N, lane = (s % 2 === 0 ? 1 : -1) * 3.2;
    placeOnTrack(c, idx, lane, Tr); c.prog = idx - Tr.N; c.laneOff = lane - Tr.race[idx]; c.laneTarget = (Math.random() - 0.5) * 1.2;
    c.startDelay = c.isPlayer ? 0 : 0.12 + Math.random() * 0.35; c.gridPos = s + 1;
  });
}
const boxIdx = (c, Tr) => (Tr.pit.boxStart + c.teamIdx * Tr.pit.boxGap) % Tr.N;
const boxK = (c, Tr) => (boxIdx(c, Tr) - Tr.pit.entry + Tr.N) % Tr.N;
function placeGarage(c, Tr) {
  c.pit = { stage: 'garage', k: boxK(c, Tr), lat0: Tr.pit.fast, wait: 0, stopAtBox: true, total: 1 };
  c.prog = boxIdx(c, Tr) - Tr.N; c.v = 0; pitPose(c, Tr);
}

/* ---------------- Weekend flow ---------------- */
let lapEstCache = null;
const profOf = (c, Tr) => speedProfiles(Tr, c.spec || CLASSES.f1)[c.lateBrake ? 1 : 0];
function estimateLap(Tr, pace, prof, boost = 1, spec = CLASSES.f1) {
  if (prof === null) { const pp = speedProfiles(Tr, spec); prof = pp[0]; }
  const vm = VMAX * spec.vmax * Math.sqrt(boost), sp = pace * Math.sqrt(boost);
  let v = prof[0] * sp, t = 0;
  for (let pass = 0; pass < 2; pass++) { t = 0; for (let i = 0; i < Tr.N; i++) { const lim = prof[(i + 1) % Tr.N] * sp, a = 11.5 * boost * spec.power * (1 - (v / vm) ** 2) - (0.3 + 0.00028 * (spec.drag || 1) * v * v); const nv = Math.min(lim, Math.sqrt(Math.max(1, v * v + 2 * a * DS))); t += DS / ((v + nv) / 2); v = nv; } }
  return t * 1.002; // AI drive almost exactly on the profile
}

function startWeekend() {
  if (settings.mode === 'career' && SER.id !== 'f1') { settings.series = 'f1'; applySeries('f1'); }
  crSync();
  const champ = champMode(), tt = settings.mode === 'tt', derby = settings.mode === 'derby' && isVip();
  if (derby) { if (SER.id !== 'bus') applySeries('bus'); settings.track = TRACKS.findIndex(t => t.id === 'derbyarena'); }   // bus demolition derby in the arena
  if (champ) { const old = loadSeason(); game.season = old && !old.finished ? old : newSeason(); settings.track = calIdx()[game.season.round] ?? calIdx()[0]; }
  const Tr = game.T = buildTrack(settings.track);
  game.laps = tt ? Infinity : derby ? 999 : (champ ? game.season.laps : settings.laps);
  game.skill = champ ? (game.season.ai ?? 50) : settings.ai;
  const r = rng((Date.now() & 0xffff) + 1);
  let lineup = [];
  if (champ) TEAM_MAP = shuffleTeams();
  if (champ) lineup = game.season.lineup.slice();
  else if (!tt && SER.fullField) { const mc = myLegClass(), drop = DRIVERS.map((d, i) => i).filter(i => TEAMS[FIXED_TEAMS[i]].cls === mc).pop(); lineup = DRIVERS.map((d, i) => i).filter(i => i !== drop).sort(() => r() - 0.5).map(di => ({ di, rating: 0.99 + r() * 0.02 })); const m = lineup.findIndex(l => TEAMS[FIXED_TEAMS[l.di]].cls === mc); lineup.unshift(lineup.splice(m, 1)[0]); }   // your teammate is in your class
  else if (!tt) lineup = DRIVERS.map((d, i) => i).sort(() => r() - 0.5).slice(0, derby ? clamp(settings.opp, 7, 11) : settings.opp).map(di => ({ di, rating: 0.99 + r() * 0.02 }));
  if (!champ && !tt) TEAM_MAP = shuffleTeams(r, lineup.slice(1).map(l => l.di));
  makeField(lineup, game.skill);
  game.seed = (Date.now() & 0xfffff) + 3;
  game.lapEst = estimateLap(Tr, aiPace(game.skill), null, 1, CLASSES[SER.cls]);
  game.record = recordFor(Tr); game.fastest = Infinity;
  game.wxMode = tt ? 'dry' : mySky() === 'storm' ? 'wet' : rule('weather');
  if (game.wxMode === 'random' && rainChance(Tr) === 0) game.wxMode = 'dry';   // no rain in the desert
  $('menu').classList.add('hidden'); $('results').classList.add('hidden'); $('pause').classList.add('hidden'); $('hud').classList.remove('hidden');
  buildMinimap(Tr);
  audio.init();
  if (tt) return startSession('tt');
  if (rule('quali') === 'on' && !derby) {
    const n = game.cars.length;
    game.q = { stages: n >= 12 ? ['Q1', 'Q2', 'Q3'] : ['Q'], idx: 0, entrants: game.cars.slice(), out: [], results: {} };
    if (n >= 12) { const rest = n - 10; game.q.elim = { Q1: Math.ceil(rest / 2), Q2: rest - Math.ceil(rest / 2), Q3: 0 }; } else game.q.elim = { Q: 0 };
    return startSession(game.q.stages[0]);
  }
  // no qualifying: grid by pace (with a little randomness), player mid-field
  const order = game.cars.filter(c => !c.isPlayer).map(c => [c, c.pace * ((c.spec && c.spec.vmax) || 1) * (1 + (r() - 0.5) * 0.006)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  // player mid-field (within their own class in multi-class races)
  const same = order.filter(c => c.cls === game.player.cls), at = same.length ? order.indexOf(same[Math.floor(same.length * 0.55)] || same[same.length - 1]) : Math.floor(game.cars.length * 0.55);
  order.splice(at, 0, game.player);
  game.grid = order;
  showStrategy();
}

function hideAllOverlays() { ['results', 'pause', 'qres', 'strategy'].forEach(id => $(id).classList.add('hidden')); }

function startSession(kind) {
  world.resetCrews();
  const Tr = game.T, p = game.player;
  hideAllOverlays();
  clearSC(); game.flag = null; $('flag').className = 'hidden';
  game.wx = { announced: 0, level: 0, raining: false, forecastSaid: false };
  game.session = kind; game.raceTime = 0; game.finishCount = 0; game.paused = false; game.resultsAt = 0; game.state = 'race';
  game.drsCross = Tr.drs.map(() => ({}));
  const quali = kind !== 'tt' && kind !== 'race';
  const dur = quali ? game.lapEst * 3.2 : game.lapEst * 30;
  weather.setup(Tr, game.wxMode, dur, game.seed + (quali ? 11 : 0), rainChance(Tr));
  for (const c of game.cars) { const keep = c.stints; resetState(c); c.stints = []; c.active = c.isPlayer; c.group.visible = c.isPlayer; }
  const wetStart = weather.average() > 0.3;
  setTyres(p, wetStart ? (weather.average() > 0.6 ? 'wet' : 'inter') : 'soft');
  placeGarage(p, Tr);
  game.phase = 'garage';
  if (quali) {
    const entrants = game.q.entrants, sess = { name: kind, times: {}, reveal: [] };
    const factor = { Q1: 1, Q2: 0.998, Q3: 0.996, Q: 1 }[kind];
    for (const c of entrants) {
      if (c.isPlayer || c.remote) continue;
      const base = estimateLap(Tr, Math.min(1.055, c.pace), profOf(c, Tr), c.boost || 1, c.spec || CLASSES.f1) * factor * 1.012;
      const wetPen = 1 + 0.16 * weather.average();
      const t = base * wetPen * (1 + (Math.random() - 0.5) * 0.006);
      sess.reveal.push({ c, t, at: 25 + Math.random() * (dur - 30) });
    }
    game.q.cur = sess;
    radio((kind === 'Q' ? 'Qualifying. Out lap, then two flying laps.' : kind + '. Out lap, then two flying laps. Bottom ' + game.q.elim[kind] + ' are knocked out.') + ' DRS is free in the zones.', 'info', 7);
  } else if (kind === 'tt') { radio('Time trial. Leave the garage when ready; DRS is free in the zones.', 'info', 6); if (isVip()) { const [g, sv, b] = medalTimes(); setTimeout(() => radio('Medal times · Gold ' + fmt(g) + ' · Silver ' + fmt(sv) + ' · Bronze ' + fmt(b), 'info', 8), 6500); } }
  $('board').classList.toggle('hidden', kind === 'tt'); $('tl').classList.toggle('hidden', kind === 'tt');
  $('startLights').classList.add('hidden'); $('garageBar').classList.remove('hidden');
  $('trackTag').textContent = (champMode() ? 'ROUND ' + (calIdx().indexOf(settings.track) + 1) + ' · ' : '') + Tr.def.name.toUpperCase() + ' · ' + sessionLabel();
  $('radio').innerHTML = ''; updatePenTag();
  world.setRaceLine(settings.line === 'on'); colorLineForPlayer();
  setCam(game.camMode, true);
}
const sessionLabel = () => ({ Q1: 'QUALIFYING 1', Q2: 'QUALIFYING 2', Q3: 'QUALIFYING 3', Q: 'QUALIFYING', race: 'RACE', tt: 'TIME TRIAL' })[game.session];

function leaveGarage() {
  const p = game.player; if (!p.pit || p.pit.stage !== 'garage') return;
  p.pit.stage = 'out'; game.phase = 'run'; $('garageBar').classList.add('hidden');
}

function endQualiSession() {
  const q = game.q, s = q.cur, p = game.player;
  if (q.mp) { game.phase = 'idle'; p.active = false; mpQualiTable(); return; }
  for (const r of s.reveal) s.times[r.c.code] = r.t;
  s.times.YOU = p.sessBest;
  const ent = q.entrants.slice().sort((a, b) => (s.times[a.code] ?? 1e9) - (s.times[b.code] ?? 1e9));
  const elim = q.elim[s.name] || 0, keep = ent.slice(0, ent.length - elim), out = ent.slice(ent.length - elim);
  q.results[s.name] = ent.map(c => ({ c, t: s.times[c.code] }));
  q.out = out.concat(q.out);  // later sessions' eliminations go in front
  q.entrants = keep;
  game.phase = 'idle'; p.active = false;
  showQualiResults(s.name, ent, elim);
}
function nextQualiStep() {
  const q = game.q, p = game.player;
  q.idx++;
  const playerIn = q.entrants.includes(p);
  if (q.idx < q.stages.length && playerIn) return startSession(q.stages[q.idx]);
  // simulate remaining sessions without the player
  while (q.idx < q.stages.length) {
    const name = q.stages[q.idx], f = { Q2: 0.998, Q3: 0.996 }[name] || 1;
    const times = {}; q.entrants.forEach(c => times[c.code] = estimateLap(game.T, Math.min(1.055, c.pace), profOf(c, game.T), c.boost || 1, c.spec || CLASSES.f1) * f * 1.012 * (1 + (Math.random() - 0.5) * 0.006));
    const ent = q.entrants.slice().sort((a, b) => times[a.code] - times[b.code]), elim = q.elim[name] || 0;
    q.results[name] = ent.map(c => ({ c, t: times[c.code] }));
    q.out = ent.slice(ent.length - elim).concat(q.out); q.entrants = ent.slice(0, ent.length - elim);
    q.idx++;
  }
  const last = q.results[q.stages[q.stages.length - 1]];
  game.grid = last.map(r => r.c).concat(q.out);
  showStrategy();
}

/* ---------------- Strategy ---------------- */
function strategyOptions() {
  const L = game.laps, wetNow = weather.average();
  if (wetNow > 0.3) return [
    { name: 'Start on Intermediates', stints: [['inter', 0]], note: 'Pit when the engineer calls it' },
    { name: 'Start on Full Wets', stints: [['wet', 0]], note: 'Safest if the rain gets heavier' },
  ];
  if (L < 5) return [
    { name: 'Flat out on Softs', stints: [['soft', 0]], note: 'Short race: no stop needed' },
    { name: 'Mediums, no stop', stints: [['medium', 0]], note: 'Less grip, more consistent' },
    { name: 'Hards, no stop', stints: [['hard', 0]], note: 'Lowest grip, never fades' },
  ];
  const o = [
    { name: '1-stop: Medium → Hard', stints: [['medium', 0], ['hard', Math.round(L * 0.5)]] },
    { name: '1-stop: Soft → Hard', stints: [['soft', 0], ['hard', Math.max(2, Math.round(L * 0.36))]] },
  ];
  if (L >= 8) o.push({ name: '2-stop: Soft → Medium → Soft', stints: [['soft', 0], ['medium', Math.round(L * 0.3)], ['soft', Math.round(L * 0.68)]] });
  else o.push({ name: '1-stop: Soft → Medium', stints: [['soft', 0], ['medium', Math.round(L * 0.45)]] });
  return o;
}
function forecastText() {
  const t = weather.nextRain(0), dur = game.lapEst * game.laps;
  if (weather.average() > 0.3) return 'Wet race: the track is soaked.';
  if (t < dur) return 'Forecast: rain likely around lap ' + Math.max(1, Math.round(t / game.lapEst)) + '.';
  return game.wxMode === 'dry' ? 'Forecast: dry all race.' : 'Forecast: dry, small chance of showers.';
}
function showStrategy() {
  // prepare race weather now so the forecast is meaningful
  game.session = 'race-prep';
  weather.setup(game.T, game.wxMode, game.lapEst * game.laps, game.seed + 99, rainChance(game.T));
  const opts = strategyOptions(), box = $('stratCards');
  $('stratSub').textContent = game.T.def.name + ' · ' + game.laps + ' laps · Grid P' + (game.grid.indexOf(game.player) + 1) + ' of ' + game.grid.length;
  $('stratWx').textContent = forecastText() + (game.laps >= 5 && weather.average() < 0.3 ? ' Rule: dry races need two different dry compounds.' : '');
  box.innerHTML = '';
  opts.forEach((o, k) => {
    const el = document.createElement('button'); el.className = 'scard panel' + (k === 0 ? ' on' : '');
    el.innerHTML = '<div class="sn">' + o.name + '</div><div class="tyres">' + o.stints.map(([c, lap]) => '<span class="tb" style="--tc:' + COMP[c].color + '">' + COMP[c].s + '</span>' + (lap ? '<small>box lap ' + lap + '</small>' : '')).join('<i>→</i>') + '</div>' + (o.note ? '<div class="note">' + o.note + '</div>' : '');
    el.onclick = () => { box.querySelectorAll('.scard').forEach(b => b.classList.remove('on')); el.classList.add('on'); game.stratPick = k; };
    box.appendChild(el);
  });
  game.stratPick = 0; game.stratOpts = opts;
  hideAllOverlays(); $('hud').classList.add('hidden'); $('strategy').classList.remove('hidden');
  game.phase = 'idle';
}

/* AI race strategy: every car picks its own plan, shaped by the driver (kind or hard on tyres, aggressive or calm)
   and where they start (cars at the back gamble on an alternative strategy). Stint lengths stay inside each tyre's life. */
const AI_STRATS = [
  // [name, stints as [compound, pit-lap fraction], weight, type]
  ['1-stop M-H', [['medium', 0], ['hard', 0.48]], 5, 'std'], ['1-stop S-H', [['soft', 0], ['hard', 0.34]], 4, 'std'],
  ['1-stop S-M', [['soft', 0], ['medium', 0.38]], 3, 'agg'], ['1-stop H-M', [['hard', 0], ['medium', 0.6]], 2, 'alt'],
  ['1-stop H-S', [['hard', 0], ['soft', 0.68]], 2, 'alt'], ['1-stop M-S', [['medium', 0], ['soft', 0.64]], 2, 'alt'],
  ['2-stop S-M-S', [['soft', 0], ['medium', 0.3], ['soft', 0.7]], 3, 'agg'], ['2-stop S-H-S', [['soft', 0], ['hard', 0.27], ['soft', 0.74]], 2, 'agg'],
  ['2-stop M-H-S', [['medium', 0], ['hard', 0.36], ['soft', 0.76]], 2, 'std'], ['2-stop S-S-M', [['soft', 0], ['soft', 0.3], ['medium', 0.58]], 2, 'agg'],
  ['2-stop H-M-S', [['hard', 0], ['medium', 0.45], ['soft', 0.78]], 1, 'alt'],
];
function aiPlan(c, L) {
  const wetNow = weather.average(), per = c.per || personaOf(c.code), r = Math.random;
  // each driver's own calls during the race
  const gp = game.grid ? game.grid.indexOf(c) / Math.max(1, game.grid.length - 1) : 0.5;
  c.strat = { sc: 0.2 + per.agg * 0.45, undercut: 0.15 + per.agg * 0.5, extend: 0.2 + (1 - per.agg) * 0.4 + (per.tyre < 0.95 ? 0.2 : 0),
    rainIn: 0.24 + r() * 0.16 - (per.cons > 0.88 ? 0.03 : 0), rainOut: 0.07 + r() * 0.09, late: 0.3 + per.agg * 0.4, name: '' };
  if (wetNow > 0.3) { c.strat.name = 'wet'; return [[wetNow > 0.6 && r() < 0.6 ? 'wet' : 'inter', 0]]; }
  if (L < 5) { const k = r(); c.strat.name = 'no-stop'; return [[k < 0.5 ? 'soft' : k < 0.85 ? 'medium' : 'hard', 0]]; }
  const pool = AI_STRATS.filter(sx => sx[1].length - 1 <= (L >= 20 ? 3 : L >= 8 ? 2 : 1));
  if (L >= 20) pool.push(['3-stop S-M-S-S', [['soft', 0], ['medium', 0.22], ['soft', 0.5], ['soft', 0.76]], 1, 'agg']);
  const wt = sx => sx[2] * (sx[3] === 'agg' ? 0.5 + per.agg + (per.tyre > 1 ? -0.3 : 0.2) : sx[3] === 'alt' ? 0.4 + gp * 2.2 : 1) * (per.tyre < 0.95 && sx[1].length === 2 ? 1.4 : 1);
  let tot = 0; pool.forEach(sx => tot += wt(sx)); let x = r() * tot, pick = pool[0];
  for (const sx of pool) { x -= wt(sx); if (x <= 0) { pick = sx; break; } }
  c.strat.name = pick[0];
  // the pit window moves a few laps either way, earlier for drivers who are hard on their tyres
  const shift = (r() - 0.5) * 0.12 - (per.tyre - 1) * 0.3;
  let last = 0;
  return pick[1].map(([cmp, f], i) => { if (!i) return [cmp, 0]; const lap = clamp(Math.round(L * (f + shift)), last + 2, L - 1); last = lap; return [cmp, lap]; });
}
// time lost making a pit stop here (lane at the limiter vs. racing past, plus the stop)
function pitLossEst(Tr) {
  const P = Tr.pit, len = (P.len || P.limOut + 20) * DS, avg = Tr.N * DS / Math.max(30, game.lapEst || 90);
  return clamp(len / 22 - len / avg + 2.6, 12, 35);
}
const secsTo = (a, b) => Math.abs(a.prog - b.prog) * DS / Math.max(25, (a.v + b.v) / 2);
function stratRadio(c, text) {
  const p = game.player; if (!p || c.isPlayer || clock - (game.stratSaid || -99) < 9) return;
  if (Math.abs(positionOf(c) - positionOf(p)) > 4 && positionOf(c) > 3) return;
  game.stratSaid = clock; radio(text, 'info', 5);
}
function startRace() {
  const Tr = game.T;
  hideAllOverlays(); $('hud').classList.remove('hidden');
  careerRaceStart();
  game.session = 'race'; game.raceTime = 0; game.finishCount = 0; game.paused = false; game.resultsAt = 0; game.state = 'race'; game.fastest = Infinity; game.mode = 1; engMenu(false); if (game.player) game.player.tyreChoice = null; game.derby = (settings.mode === 'derby' && isVip()) || (game.mp && game.mp.derby) ? { t: 0, limit: 180, out: 0 } : null; for (const c of game.cars) c.hp = 100; $('derbyHud').classList.toggle('hidden', !game.derby); if (game.derby) radio((game.mp ? 'ONLINE ' : '') + 'DEMOLITION DERBY! Ram the other buses. Last bus running wins (3 minutes).', 'info', 6); game.fwDone = false; game.xpGiven = false; game.xpGain = 0; fireworks.stop(); game.fwCar = null; game.champ = null;
  clearSC(); game.flag = null; game.dnfTimes = []; game.redWx = false; game.drsHoldLap = 0; $('flag').className = 'hidden';
  game.drsCross = Tr.drs.map(() => ({})); game.to = { issued: null }; game.wx = { announced: 0, level: 0, raining: false, forecastSaid: false };
  for (const c of game.cars) { resetState(c); c.stints = []; c.active = true; c.group.visible = true; }
  world.resetCrews(); placeGrid(game.grid, Tr);
  const pick = game.stratOpts[game.stratPick || 0];
  game.player.plan = pick.stints.map(s => s.slice());
  for (const c of game.cars) { if (!c.isPlayer) c.plan = aiPlan(c, game.laps); c.planIdx = 0; c.lastPitLap = -9; setTyres(c, c.plan[0][0]); }
  { const ai = game.cars.filter(c => !c.isPlayer && c.plan); if (ai.length >= 3 && game.laps >= 5 && !game.derby) {
    const by = n => ai.filter(c => c.plan.length - 1 === n).length, onH = ai.filter(c => c.plan[0][0] === 'hard').length, onS = ai.filter(c => c.plan[0][0] === 'soft').length;
    setTimeout(() => { if (game.session === 'race') radio('Strategy: rivals split. ' + [by(1) && by(1) + ' on a 1-stop', by(2) && by(2) + ' on a 2-stop', by(3) && by(3) + ' on a 3-stop'].filter(Boolean).join(', ') + '. ' + onS + ' start on Softs, ' + onH + ' on Hards.', 'info', 7); }, 9000); } }
  game.phase = 'lights'; game.lightsT = 0; game.goAt = 5.6 + Math.random() * 1.4;
  world.setStartLights(0);
  $('board').classList.remove('hidden'); $('tl').classList.remove('hidden'); $('garageBar').classList.add('hidden');
  $('startLights').classList.remove('hidden');
  $('trackTag').textContent = (champMode() ? 'ROUND ' + (settings.track + 1) + ' · ' : '') + Tr.def.name.toUpperCase() + ' · RACE';
  $('radio').innerHTML = ''; updatePenTag();
  world.setRaceLine(settings.line === 'on'); colorLineForPlayer();
  setCam(game.camMode, true);
  radio(forecastText() + ' Starting on ' + COMP[game.player.tyre.comp].name + 's.', 'info', 7);
}

/* ---------------- Physics ---------------- */
function surfaceOf(c, Tr) {
  if (Tr.def.arena) return 0;   // derby arena: the whole floor is driveable
  const a = Math.abs(c.lat);
  if (a <= W + 0.3) return 0;
  if (a <= W + KERB) return 1;
  const s = c.lat > 0 ? 1 : -1;
  // pit entry / exit roads are proper tarmac
  if (Tr.pit && s === Tr.pit.side) { const pr = pitRoad(Tr, c.idx); if (pr && a >= pr.a - 0.6 && a <= pr.b + 0.6) return 0; }
  // the tarmac strip between the track and the pit wall
  if (Tr.pit && s === Tr.pit.side) { const P = Tr.pit, kk = (c.idx - P.entry + Tr.N) % Tr.N; if (kk > P.limIn - 8 && kk < P.limOut + 8 && a < P.wall) return 2; }
  // escape roads are asphalt
  for (const z of Tr.escapes || []) if (z.off.has(c.idx) && Math.abs(c.lat - z.off.get(c.idx)) < 3.8) return 0;
  if (Tr.street) return 2;
  for (const z of Tr.runZones || []) if (z.side === s && ((c.idx - z.a + Tr.N) % Tr.N) <= z.len && a > W + KERB + 2.4) return z.kind === 'gravel' ? 3 : 2;
  if (Tr.def.runoffStyle && a > W + KERB) return Tr.gravel[c.idx] === s && a > W + KERB + 2.4 ? 3 : 2;
  if (a <= W + KERB + 2.4) return 2;
  if (Tr.gravel[c.idx] === s) return 3;
  return 4;
}
const GRIP = [1, 0.93, 0.88, 0.45, 0.6];
const PLAYER_GRIP = 1.18; // extra grip for the player's car
// driving modes the player can ask the engineer for: more grip and pace, or kinder to the tyres
const MODES = [{ name: 'SAVE', grip: 0.98, wear: 0.6 }, { name: 'STANDARD', grip: 1, wear: 1 }, { name: 'PUSH', grip: 1.03, wear: 1.5 }];
const DRAG = [0, 0, 0, 0.95, 0.4];

function setVel(c, vx, vz) {
  const sp = Math.hypot(vx, vz), fwd = vx * Math.sin(c.h) + vz * Math.cos(c.h);
  if (sp < 1e-3) { c.v = 0; return; }
  if (fwd >= 0) { c.v = sp; c.vh = Math.atan2(vx, vz); } else { c.v = -sp; c.vh = Math.atan2(-vx, -vz); }
}

function stepCar(c, inp, dt, Tr) {
  if (c.pit) return pitStep(c, dt, Tr);
  if (c.dnf) return retireStep(c, dt, Tr);
  const surf = c.surf = surfaceOf(c, Tr), wet = weather.wetAt(c.idx);
  // gravity along the slope: uphill slows the car, downhill speeds it up
  if (Tr.grade[c.idx] && Math.abs(c.v) > 1) c.v -= 9.81 * Tr.grade[c.idx] * Math.sign(c.v) * dt;
  const tg = tyreGrip(c.tyre.comp, c.tyre.wear, wet), d = c.dmg;
  const dmgF = 1 - 0.2 * d.fw - 0.1 * d.susp - (d.punct ? 0.3 : 0);
  const boost = c.boost || 1;
  const spec = c.spec || CLASSES.f1;
  for (const sg of Tr.sausages || []) {
    const di = ((c.idx - sg.i + Tr.N + Tr.N / 2) % Tr.N) - Tr.N / 2, base = W + KERB + 0.35;
    if (Math.abs(di) <= sg.half && Math.abs(c.lat - sg.side * base) < 0.45 && Math.abs(c.v) > 8 && (c.sausT || 0) <= 0) {
      c.sausT = 0.35; c.lift = Math.max(c.lift || 0, 0.12); c.spin += (Math.random() - 0.5) * 1.6; c.v *= 0.94; c.hitT = Math.max(c.hitT || 0, 0.3);
      if (c.isPlayer) c.impact = Math.max(c.impact || 0, 0.35);
    }
  }
  if (c.sausT > 0) { c.sausT -= dt; c.lift = Math.max(0, (c.lift || 0) - dt * 0.5); }
  const grip = c.gripNow = GRIP[surf] * tg * dmgF * (surf >= 3 ? 1 - 0.3 * wet : 1) * boost * spec.grip * (Tr.gripMul || 1) * (c.isPlayer ? PLAYER_GRIP * MODES[game.mode ?? 1].grip : AI_GRIP);
  c.gripTD = tg * dmgF;
  let v = c.v;
  const vm = VMAX * spec.vmax * (c.drsOpen ? 1.08 : 1) * (1 + 0.04 * (c.tow || 0)) * (1 - 0.05 * d.rw) * (d.punct ? 0.35 : 1) * Math.sqrt(boost);
  let yaw, slip;
  if ((c.isPlayer && !c.autopilot) || c.dynamic) {
    // the player's car uses a proper chassis/tyre model
    const st = clamp(inp.steer + d.pull, -1, 1);
    const bankA = Tr.bankSin[c.idx] * 9.81 * 1.6 * (st * Tr.curv[c.idx] > 0 ? 1 : -0.3);
    yaw = dynStep(c, inp, dt, grip, vm, bankA, st, surf, d);
    slip = c.slip; v = c.v;
  } else {
  if (inp.throttle > 0) {
    if (v < -0.2) v += 28 * dt * inp.throttle;
    else { const f = 1 - Math.pow(Math.max(v, 0) / vm, 2); v += 11.5 * boost * spec.power * inp.throttle * Math.max(f, 0) * (surf >= 3 ? 0.55 : 1) * Math.min(1, 0.45 + 0.6 * grip) * dt; }
  }
  if (inp.brake > 0) {
    if (v > 0.4) v = Math.max(0, v - 36 * grip * spec.brake * inp.brake * dt);
    else if (inp.throttle === 0) v = Math.max(v - 7 * dt, -12);
  }
  const dec = (0.3 + dragK(c) * v * v + (inp.throttle === 0 ? 1.2 : 0) + DRAG[surf] * Math.abs(v) + (d.punct ? 0.05 * Math.abs(v) : 0)) * dt;
  if (v > 0) v = Math.max(0, v - dec); else if (v < 0) v = Math.min(0, v + dec);

  const st = clamp(inp.steer + d.pull, -1, 1);
  const bankA = Tr.bankSin[c.idx] * 9.81 * 1.6 * (st * Tr.curv[c.idx] > 0 ? 1 : -0.3);
  const sp = Math.abs(v), geo = sp * Math.tan(0.42) / 3.6, dyn = ((18 + 0.25 * sp) * grip + bankA) / Math.max(sp, 1);
  yaw = st * Math.min(geo, dyn) * (v < 0 ? -1 : 1);
  // throttle-on oversteer when grip is low (wet, worn tyres, rear wing damage)
  const loose = Math.max(0, 0.84 - grip + 0.15 * d.rw) * inp.throttle * Math.min(1, sp / 30);
  c.h += (yaw + st * loose * 0.9 + c.spin) * dt;
  c.spin *= Math.exp(-2.2 * dt);
  c.scrub = (geo > dyn && Math.abs(st) > 0.6 && sp > 15) ? Math.abs(st) : 0;
  if (c.scrub) v -= Math.sign(v) * c.scrub * 2.2 * dt;
  // the direction of travel lags the nose when grip is low: the car slides
  const relax = clamp(16 * grip * grip - 4 * d.rw, 1.4, 16);
  c.vh += angDiff(c.h, c.vh) * Math.min(1, relax * dt);
  slip = c.slip = angDiff(c.h, c.vh);
  if (Math.abs(slip) > 0.12 && sp > 2) v -= Math.sign(v) * Math.min(sp, Math.abs(slip) * 7 * dt * (1 + sp / 40));
  c.x += Math.sin(c.vh) * v * dt; c.z += Math.cos(c.vh) * v * dt; c.v = v;
  }
  const sp = Math.abs(v);

  // tyre wear: faster when cornering hard, much faster for wet-weather tyres on a dry track
  const lapsLife = isRace() ? Math.max(2, COMP[c.tyre.comp].life * game.laps) : COMP[c.tyre.comp].life * 20;
  const load = Math.min(1, Math.abs(yaw * sp) / 30) + Math.abs(slip);
  const dryPen = !SLICK(c.tyre.comp) ? (c.tyre.comp === 'inter' ? 1 + 2.5 * Math.max(0, 0.25 - wet) * 4 : 1 + 4 * Math.max(0, 0.4 - wet) * 2.5) : 1;
  const wearK = c.isPlayer ? MODES[game.mode ?? 1].wear : (c.per ? c.per.tyre : 1);
  if (isRace()) c.tyre.wear += sp * dt / DS / (lapsLife * Tr.N) * (0.7 + 0.6 * load) * dryPen * wearK;

  const ni = locate(Tr, c.x, c.z, c.idx);
  let dn = ni - c.idx; if (dn > Tr.N / 2) dn -= Tr.N; else if (dn < -Tr.N / 2) dn += Tr.N;
  c.idx = ni; c.prog += dn;
  c.lat = (c.x - Tr.px[ni]) * Tr.nx[ni] + (c.z - Tr.pz[ni]) * Tr.nz[ni];
  // pit entry/exit roads: the pit-side wall has gaps there, and inside the pit lane the pit wall and outer wall apply
  const P = Tr.pit, kk = (ni - P.entry + Tr.N) % Tr.N, inRange = kk < P.len, pl = P.side * c.lat;
  const gap = inRange && (kk < 40 || kk > P.len - 40);
  if (gap && pl > P.wall - 0.3) c.inPitRoad = true;
  if (!inRange || pl < P.wall - 1.2) c.inPitRoad = false;
  const s = c.lat >= 0 ? 1 : -1, lim = (s > 0 ? Tr.limL[ni] : Tr.limR[ni]) - 1.05;
  if (inRange && s === P.side && (gap || c.inPitRoad)) {
    if (pl > P.outer - 1.05) wallHit(c, Tr, ni, s, P.outer - 1.05);
    else if (!gap && c.inPitRoad) wallHit(c, Tr, ni, -s, -(P.wall + 1.65));
  } else if (Math.abs(c.lat) > lim) wallHit(c, Tr, ni, s, lim);
  // the wall between a pit exit lane and the track (Interlagos): solid from both sides
  const mw = mergeWallAt(Tr, ni);
  if (mw && s === P.side) { const p2 = P.side * c.lat; if (p2 < mw) wallHit(c, Tr, ni, s, mw - 1.05); else wallHit(c, Tr, ni, -s, -(mw + 1.05)); }
}
/* ---- Player chassis model ----
   Bicycle model with Pacejka-style tyres: separate front/rear slip angles, a friction circle per axle
   (braking or driving uses up cornering grip), lock-ups, longitudinal weight transfer (trail-braking
   rotation, power oversteer), yaw inertia, and speed-dependent grip from downforce. The total grip
   envelope matches the AI's (18 + 0.25 v) m/s², so racing stays fair. Forces are per unit mass. */
// rearGrip > 1 gives the slight stability bias real cars run; muX = tyres grip harder in a straight line than sideways
// air drag: DRS opens the rear wing (big cut), a tow behind another car cuts it further
const dragK = c => 0.00028 * ((c.spec && c.spec.drag) || 1) * (c.drsOpen ? 0.58 : 1) * (1 - 0.35 * (c.tow || 0));
const DYN = { L: 3.6, a: 1.98, b: 1.62, h: 0.3, k2: 2.0, B: 16.7, C: 1.6, brakeF: 0.6, rearGrip: 1.1, muX: 1.35 };
const tyreCurve = a => Math.sin(DYN.C * Math.atan(DYN.B * a));
function dynStep(c, inp, dt, grip, vm, bankA, st, surf, d) {
  // rally cars: a gentler tyre curve that keeps most of its grip at big slip angles, a slightly loose rear,
  // less yaw damping and four-wheel drive, so they hang the tail out in long, catchable slides
  const SL = c.spec && c.spec.slide, tB = SL ? SL.B : DYN.B, tC = SL ? SL.C : DYN.C, tyre = SL ? (a => Math.sin(tC * Math.atan(tB * a))) : tyreCurve;
  const P = DYN, sh0 = Math.sin(c.h), ch0 = Math.cos(c.h);
  const vx0 = c.v * Math.sin(c.vh), vz0 = c.v * Math.cos(c.vh);
  let u = vx0 * sh0 + vz0 * ch0, vl = vx0 * ch0 - vz0 * sh0, r = (c.r || 0) + c.spin; c.spin = 0;
  c.lock = false; c.scrub = 0;
  if (u < 6) {
    // walking pace and reverse: simple, stable kinematic steering
    if (inp.throttle > 0) u += (u < -0.2 ? 28 : 9 * Math.min(1, 0.45 + 0.6 * grip)) * inp.throttle * dt;
    if (inp.brake > 0) { if (u > 0.4) u = Math.max(0, u - 36 * grip * inp.brake * dt); else if (inp.throttle === 0) u = Math.max(u - 7 * dt, -12); }
    const dec = (0.3 + (inp.throttle === 0 ? 1.2 : 0) + DRAG[surf] * Math.abs(u)) * dt;
    if (u > 0) u = Math.max(0, u - dec); else if (u < 0) u = Math.min(0, u + dec);
    vl *= Math.exp(-10 * dt);
    const rk = u * Math.tan(st * 0.42) / P.L;
    r += (rk - r) * Math.min(1, dt * 12);
  } else {
    const mu = 2.0 * grip, Ntot = 9 + 0.125 * u + Math.max(0, bankA) / 2;
    const Cfast = tB * tC * mu * Ntot;                       // total cornering stiffness (per rad)
    const n = Math.min(10, Math.max(1, Math.ceil(dt / (0.7 * u / Cfast))));
    const h = dt / n;
    for (let k = 0; k < n; k++) {
      const drive = SL && inp.hb ? 0 : inp.throttle > 0 ? 11.5 * (c.boost || 1) * (c.spec ? c.spec.power : 1) * inp.throttle * Math.max(0, 1 - (u / vm) ** 2) * (surf >= 3 ? 0.55 : 1) : 0;
      // braking is the original strong, consistent braking (no lock-ups)
      const brake = (inp.brake > 0 ? 36 * grip * (c.spec ? c.spec.brake : 1) * inp.brake : 0) + (SL && inp.hb ? 7 : 0);
      const drag = 0.3 + dragK(c) * u * u + (inp.throttle === 0 ? 1.2 : 0) + DRAG[surf] * u + (d.punct ? 0.05 * u : 0);
      // longitudinal weight transfer: braking loads the front, acceleration loads the rear
      const dN = clamp((drive - drag) * P.h / P.L, -4, 4);
      const Nf = Math.max(0.5, Ntot * 0.45 - dN), Nr = Math.max(0.5, Ntot * 0.55 + dN);
      // speed-sensitive steering: plenty of lock in slow corners, much less at high speed
      // (peak front grip arrives a little before full lock, so there is steering in reserve)
      const delta = st * clamp(0.05 + 1.2 * P.L * mu * Ntot / (u * u), 0.05, SL ? SL.lock : 0.4);
      const hb = SL && inp.hb, muR = mu * (SL ? SL.rearGrip : P.rearGrip) * (hb ? 0.32 : 1), xF = P.muX * mu * Nf, xR = P.muX * muR * Nr;
      // braking/driving use up some cornering grip (friction ellipse), never all of it
      const useF = SL && SL.awd ? Math.min(0.6, 0.4 * drive / xF) : 0, useR = SL && SL.awd ? Math.min(0.95, 0.75 * drive / xR) : Math.min(0.85, drive / xR);
      const capF = mu * Nf * Math.sqrt(1 - useF * useF), capR = muR * Nr * Math.sqrt(1 - useR * useR);
      const af = Math.atan2(vl + P.a * r, u) - delta, ar = Math.atan2(vl - P.b * r, u);
      const Fyf = -capF * tyre(af), Fyr = -capR * tyre(ar);
      const cd = Math.cos(delta), sd = Math.sin(delta);
      const du = drive - brake - Fyf * sd - drag + vl * r;
      const dvl = Fyf * cd + Fyr - u * r;
      const dr = (P.a * Fyf * cd - P.b * Fyr) / P.k2;
      u = Math.max(0, u + du * h); vl += dvl * h; r += dr * h;
      // yaw damping grows with speed: aero stability keeps the car calm in fast corners
      r *= Math.exp(-(SL ? SL.yawDamp + 0.008 * u : 0.5 + 0.02 * u) * h);
      c.scrub = Math.max(c.scrub, Math.abs(af) > 0.14 ? Math.min(1, (Math.abs(af) - 0.14) * 6) : 0);
    }
  }
  c.r = r; c.h += r * dt;
  const sh = Math.sin(c.h), ch = Math.cos(c.h), wx = u * sh + vl * ch, wz = u * ch - vl * sh;
  setVel(c, wx, wz);
  c.x += wx * dt; c.z += wz * dt;
  c.slip = Math.abs(c.v) > 2 ? angDiff(c.h, c.vh) : 0;
  return r;
}

/* push the car back from a barrier on side d (+1 left, -1 right) at lateral distance L along d, and bounce */
function wallHit(c, Tr, ni, d, L) {
  const pen = c.lat * d - L; if (pen <= 0) return;
  const ox = Tr.nx[ni] * d, oz = Tr.nz[ni] * d;
  c.x -= ox * pen; c.z -= oz * pen; c.lat -= d * pen;
  let vx = c.v * Math.sin(c.vh), vz = c.v * Math.cos(c.vh);
  const vn = vx * ox + vz * oz;
  if (vn <= 0) return;
  // bounce off the barrier, keep most of the sliding speed along it
  vx -= 1.25 * vn * ox; vz -= 1.25 * vn * oz;
  const fr = 1 - 0.35 * Math.min(1, vn / 12); vx *= fr; vz *= fr;
  setVel(c, vx, vz);
  const fx = Math.sin(c.h), fz = Math.cos(c.h), fdot = fx * ox + fz * oz;
  const th = Math.atan2(Tr.tx[ni], Tr.tz[ni]), tgt = (fx * Tr.tx[ni] + fz * Tr.tz[ni]) >= 0 ? th : th + Math.PI;
  c.h += angDiff(tgt, c.h) * Math.min(0.5, 0.15 + vn * 0.02);
  c.spin += -d * (fdot > 0 ? 1 : -1) * Math.min(3, vn * 0.12) * (1 - Math.abs(fdot));
  if (vn > 4) { c.hitT = Math.min(1, vn / 25); c.hitSide = d; if (c.isPlayer) c.impact = Math.min(1, vn / 20); damage(c, vn, fdot > 0.55 ? 'front' : fdot < -0.55 ? 'rear' : 'side'); }
}

/* VIP quick chat in online races: preset messages only, shown to everyone in the race */
function quickChat(k) {
  if (!game.mp || !isVip() || !QCHAT[k]) return;
  const now = performance.now(); if (now - (game.chatT || 0) < 1500) return; game.chatT = now;
  net.broadcast('chat', { k }); radio('★ You: ' + QCHAT[k], 'info', 3);
}
/* VIP Time Trial medals: gold, silver and bronze target times for your car on every track */
function medalTimes() { const Tr = game.T, sp = (game.player && game.player.spec) || CLASSES.f1, est = estimateLap(Tr, 1, null, 1, sp); return [est, est * 1.04, est * 1.09]; }
const medalKey = () => 'apexgp-medal-' + serKey(game.T.def.id);
function ttMedal(lt) {
  if (!isVip() || game.mp) return;
  const [g, sv, b] = medalTimes(), m = lt <= g ? 3 : lt <= sv ? 2 : lt <= b ? 1 : 0; if (!m) return;
  const best = +(store.get(medalKey()) || 0);
  if (m > best) { store.set(medalKey(), String(m)); flashMsg(['', 'BRONZE MEDAL', 'SILVER MEDAL', 'GOLD MEDAL'][m], 2.5, fmt(lt)); radio(['', 'Bronze medal! Silver is ' + fmt(sv) + '.', 'Silver medal! Gold is ' + fmt(g) + '.', 'GOLD MEDAL! Mega lap, mate!'][m], 'good', 5); }
}
/* VIP Time Trial ghost: your best lap is recorded and replayed as a see-through car to race against */
const ghostKey = () => 'apexgp-ghost2-' + serKey(game.T.def.id) + (game.T.def.ghostV ? '-v' + game.T.def.ghostV : '');   // def.ghostV: bumped when a track's start line moves   // v2: old Nordschleife ghosts were recorded the wrong way round
function ghostLap(lt, valid) {
  const G = game.ghost || (game.ghost = { rec: [], start: null });
  if (valid && G.rec.length > 20 && G.start !== null) {
    let best = null; try { best = JSON.parse(store.get(ghostKey()) || 'null'); } catch (e) { /* none */ }
    if (!best || lt < best.t) { const data = { t: lt, f: G.rec }; try { store.set(ghostKey(), JSON.stringify(data)); } catch (e) { /* storage full */ } G.data = data; if (isVip() && settings.vipGhost !== false) flashMsg('GHOST SAVED', 1.5, fmt(lt)); }
  }
  G.rec = []; G.start = game.raceTime;
}
function ghostTick(dt) {
  const p = game.player, on = p && game.session === 'tt' && isVip() && settings.vipGhost !== false && !game.mp;
  const G = game.ghost;
  if (!on) { if (G && G.car) { scene.remove(G.car.group); disposeCar(G.car); G.car = null; } return; }
  const g = game.ghost || (game.ghost = { rec: [], start: null });
  if (g.key !== ghostKey()) { g.key = ghostKey(); g.data = null; try { g.data = JSON.parse(store.get(g.key) || 'null'); } catch (e) { g.data = null; } if (g.car) { scene.remove(g.car.group); disposeCar(g.car); g.car = null; } }
  if (g.start === null) return;
  const t = game.raceTime - g.start; if (t < 0) { g.start = null; g.rec = []; return; }
  // record this lap (10 per second)
  if (!g.rec.length || t - g.rec[g.rec.length - 1][0] >= 0.1) g.rec.push([+t.toFixed(2), +p.x.toFixed(1), +p.z.toFixed(1), +p.h.toFixed(3), +p.group.position.y.toFixed(2)]);
  if (!g.data || !g.data.f || g.data.f.length < 2) return;
  if (!g.car) {
    g.car = makeCar({ color: '#ffffff', accent: '#d4af37', number: myNum(), model: p.spec ? p.spec.model : 'f1' });
    g.car.group.traverse(o => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.28; o.material.depthWrite = false; } });
    scene.add(g.car.group);
  }
  const F = g.data.f; let k = g.ki || 0; if (k >= F.length || F[k][0] > t) k = 0; while (k < F.length - 2 && F[k + 1][0] <= t) k++; g.ki = k;
  const a = F[k], b = F[Math.min(F.length - 1, k + 1)], u = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0;
  g.car.group.visible = t <= F[F.length - 1][0];
  g.car.group.position.set(a[1] + (b[1] - a[1]) * u, a[4] + (b[4] - a[4]) * u, a[2] + (b[2] - a[2]) * u);
  g.car.group.rotation.set(0, a[3] + angDiff(b[3], a[3]) * u, 0);
}
/* driving the wrong way round the track: warnings, then disqualified after 15 seconds of it */
function wrongWay(c, dt, Tr) {
  if (game.derby) return;
  if (!isRace() || !racing() || c.dnf || c.finished || c.pit) { c.wrongT = 0; return; }
  const along = c.v * (Math.sin(c.vh) * Tr.tx[c.idx] + Math.cos(c.vh) * Tr.tz[c.idx]);
  if (along < -2) c.wrongT = (c.wrongT || 0) + dt; else if (along > 3) c.wrongT = Math.max(0, (c.wrongT || 0) - dt * 3);
  if (!c.isPlayer) return;
  const left = 15 - (c.wrongT || 0), sec = Math.ceil(left);
  if (c.wrongT > 2 && sec !== c.wrongSaid && sec >= 1 && (sec % 5 === 0 || sec <= 3)) { c.wrongSaid = sec; radio('WRONG WAY! Turn around or you will be disqualified in ' + sec + ' s.', 'bad', 2.5); }
  if (c.wrongT >= 15) disqualify(c, 'driving the wrong way');
}
function disqualify(c, why) {
  if (c.dnf) return;
  c.dsq = why; retire(c, 'dsq');
  if (c.isPlayer) { radio('You have been DISQUALIFIED for ' + why + '.', 'bad', 8); if (game.mp) net.broadcast('dsq', { why }); }
  else radio(c.code + ' has been disqualified for ' + why + '.', 'warn', 5);
}
/* Car retiring: coast to the side of the track and park */
function retire(c, why) {
  if (c.dnf) return;
  c.dnf = true; c.drsOpen = false; c.retire = { why, side: c.lat >= 0 ? 1 : -1, dmg: { ...c.dmg } };
  if (c.isPlayer) { if (why !== 'dsq' && why !== 'wrecked') radio(why === 'accident' ? 'Car is too badly damaged. We have to retire it. Sorry.' : 'We have to retire the car.', 'bad', 8); game.resultsAt = game.raceTime + 3; }
  else if (isRace() && why !== 'dsq') radio('Yellow flag: ' + c.code + ' is out of the race.', 'warn', 4);
  if (why === 'accident') incident(c.code + ' has crashed');
}
function retireStep(c, dt, Tr) {
  c.v = Math.max(0, c.v - 10 * dt);
  const lim = (c.retire.side > 0 ? Tr.limL[c.idx] : Tr.limR[c.idx]) - 1.6;
  c.lat += (c.retire.side * lim - c.lat) * Math.min(1, dt * 0.8);
  const ds = c.v * dt / DS; c.prog += ds;
  const i0 = Math.floor(((c.prog % Tr.N) + Tr.N) % Tr.N) % Tr.N;
  c.idx = i0; c.x = Tr.px[i0] + Tr.nx[i0] * c.lat; c.z = Tr.pz[i0] + Tr.nz[i0] * c.lat;
  c.h += angDiff(Math.atan2(Tr.tx[i0], Tr.tz[i0]) + c.retire.side * 0.5, c.h) * Math.min(1, dt); c.vh = c.h;
}

/* ---------------- Pit lane ---------------- */
/* Between the two blue limiter lines the car runs on the limiter: it follows the fast lane,
   swings into its box (box lane) if it is stopping, then back out to the fast lane. Entry and
   exit roads either side of the limiter lines are driven normally. */
function pitLat(c, k, Tr) {
  const P = Tr.pit, kb = boxK(c, Tr);
  let lat = P.fast;
  if (k < P.limIn + 14) lat = c.pit.lat0 + (P.fast - c.pit.lat0) * smooth(P.limIn - 1, P.limIn + 14, k);
  if (c.pit.stopAtBox) {
    if (k > kb - 16 && k <= kb) lat = P.fast + (P.lat - P.fast) * smooth(kb - 16, kb, k);
    else if (k > kb && k < kb + 16) lat = P.lat + (P.fast - P.lat) * smooth(kb, kb + 16, k);
  }
  return lat;
}
/* a point on the pit lane: the track line and its sideways direction are both interpolated between samples, so a lane
   that runs well off to the side of the track (10-20 m) follows a smooth curve instead of stepping at every sample */
function pitPoint(c, k, Tr) {
  const P = Tr.pit, i0 = ((P.entry + Math.floor(k)) % Tr.N + Tr.N) % Tr.N, i1 = (i0 + 1) % Tr.N, f = k - Math.floor(k), lat = pitLat(c, k, Tr);
  const nx = Tr.nx[i0] + (Tr.nx[i1] - Tr.nx[i0]) * f, nz = Tr.nz[i0] + (Tr.nz[i1] - Tr.nz[i0]) * f, nl = Math.hypot(nx, nz) || 1;
  return { x: Tr.px[i0] + (Tr.px[i1] - Tr.px[i0]) * f + nx / nl * lat, z: Tr.pz[i0] + (Tr.pz[i1] - Tr.pz[i0]) * f + nz / nl * lat, i0, lat };
}
function pitPose(c, Tr) {
  const k = c.pit.k, a = pitPoint(c, k, Tr), b = pitPoint(c, k + 0.5, Tr), z0 = pitPoint(c, k - 0.5, Tr);
  c.x = a.x; c.z = a.z; c.idx = a.i0; c.lat = a.lat;
  const hNew = Math.atan2(b.x - z0.x, b.z - z0.z);
  c.h = c.vh = (c.pitH === undefined || Math.abs(angDiff(hNew, c.pitH)) > 0.6) ? hNew : c.pitH + angDiff(hNew, c.pitH) * 0.35;   // steady heading
  c.pitH = c.h; c.pitScale = Math.max(0.3, Math.hypot(b.x - z0.x, b.z - z0.z) / DS);   // lane length per track sample (longer round the outside of a bend)
  c.surf = 0; c.steer *= 0.8; c.driftVis = 0;   // smooth pit road: no kerb rattle, no rally slide
}
function pitStep(c, dt, Tr) {
  const p = c.pit, P = Tr.pit, kb = boxK(c, Tr);
  if (p.stage === 'garage') { c.v = 0; pitPose(c, Tr); return; }
  if (p.stage === 'stop') {
    c.v = 0; p.wait -= dt;
    const prog = clamp(1 - p.wait / p.total, 0, 1);
    world.crewAnim(c.teamIdx, prog);
    c.lift = 0.08 * clamp((prog - 0.04) / 0.06, 0, 1) * (1 - clamp((prog - 0.8) / 0.06, 0, 1));
    // wheels come off and go back on in the middle of the stop
    const tyresOff = p.wait < p.total * 0.75 && p.wait > p.total * 0.3;
    c.wheels.forEach(w => w.spin.visible = !tyresOff);
    if (p.wait <= 0) { p.stage = 'out'; c.lift = 0; c.wheels.forEach(w => w.spin.visible = true); if (c.isPlayer) radio('Go, go, go!', 'good', 2); }
    pitPose(c, Tr); return;
  }
  let target = 22;
  if (p.stage === 'in' && p.stopAtBox) {
    const d = (kb - p.k) * DS; target = Math.min(22, Math.sqrt(Math.max(0, 2 * 9 * d)));
    if (d < 90 && !p.crewReady) { p.crewReady = true; world.crewPose(c.teamIdx, true, c); }
    if (d <= 0.5) { p.stage = 'stop'; c.v = 0; serviceCar(c); p.total = p.wait; if (!p.crewReady) { p.crewReady = true; world.crewPose(c.teamIdx, true, c); } world.crewAnim(c.teamIdx, 0); pitPose(c, Tr); return; }
  }
  if (p.stage === 'out' && !p.crewBack && p.k > kb + 10) { p.crewBack = true; world.crewPose(c.teamIdx, null); }
  else if (p.stage === 'out' && !p.crewBack && p.crewReady) world.crewAnim(c.teamIdx, 1 + (p.k - kb) / 10);
  else if (p.stage === 'in' && p.crewReady) world.crewAnim(c.teamIdx, -1);
  c.v = c.v > target ? Math.max(target, c.v - 28 * dt) : Math.min(target, c.v + 9 * dt);
  const dk = c.v * dt / (DS * (c.pitScale || 1)); p.k += dk; c.prog += dk;   // constant real speed along the lane
  if (p.k >= P.limOut) {
    // past the exit limiter line: hand control back to the driver on the pit-exit road
    if (!p.crewBack) world.crewPose(c.teamIdx, null);
    pitPose(c, Tr); c.pit = null; c.inPitRoad = true; c.pitReq = false; c.pitExitT = game.raceTime;
    c.laneOff = 0; c.laneTarget = 0;
    if (c.isPlayer) radio('Limiter off. Watch the white line on pit exit.', 'info', 3);
    return;
  }
  pitPose(c, Tr);
}
function nextCompound(c) {
  if (c.isPlayer && c.tyreChoice) return c.tyreChoice; // the player picked it over the radio
  const w = weather.average(), used = c.stints || [];
  if (w > 0.55) return 'wet';
  if (w > 0.2) return 'inter';
  const plan = c.plan && c.plan[c.planIdx + 1];
  if (plan && SLICK(plan[0]) && !SLICK(c.tyre.comp) === false) return plan[0];
  if (plan) return plan[0];
  const lapsLeft = game.laps - curLap(c);
  if (!used.includes('hard') && lapsLeft > game.laps * 0.4) return 'hard';
  return used.includes('medium') ? (lapsLeft < game.laps * 0.35 ? 'soft' : 'hard') : 'medium';
}
function serviceCar(c) {
  let t = 2.2 + Math.random() * 0.6; const notes = [];
  if (Math.random() < 0.05) { t += 2.5; notes.push('slow stop, sorry'); }
  if (c.dmg.fw > 0.05) { t += 6.5; c.dmg.fw = 0; c.fwing.visible = true; notes.push('new front wing'); }
  if (c.dmg.rw > 0.05) { t += 8; c.dmg.rw = 0; c.rwing.visible = true; notes.push('new rear wing'); }
  c.dmg.punct = false;
  if (isRace() || c.isPlayer) {
    const wq = weather.average(), comp = isRace() ? nextCompound(c) : (wq > 0.55 ? 'wet' : wq > 0.2 ? 'inter' : 'soft');
    const nx = c.plan && c.plan[c.planIdx + 1];
    if (!c.isPlayer && c.pitReason === 'damage' && SLICK(comp) && nx && nx[1] - curLap(c) > game.laps * 0.3) {
      // an early stop for repairs: keep the planned stop, switch to a tyre that can go the distance until then
      setTyres(c, (c.stints || []).includes('hard') ? 'medium' : 'hard'); nx[1] = Math.min(game.laps - 1, nx[1] + 1);
    } else {
      if (c.plan && c.plan[c.planIdx + 1] && c.plan[c.planIdx + 1][0] === comp) c.planIdx++;
      else if (c.plan) c.planIdx++;
      setTyres(c, comp);
    }
    c.pitReason = null;
  }
  c.pits++; c.pitReq = false; c.pit.wait = t; c.lastPitLap = curLap(c);
  if (c.isPlayer) radio('Stop ' + t.toFixed(1) + 's. ' + COMP[c.tyre.comp].name + 's fitted' + (notes.length ? ', ' + notes.join(', ') : '') + '.', 'info', 5);
}

/* ---------------- Damage ---------------- */
function damage(c, impact, where, scale = 1) {
  if (game.derby) return;   // the derby uses its own bus health
  if (rule('damage') === 'off' || settings.mode === 'tt' || game.mp) return; // time trial: never any damage
  const k = (rule('damage') === 'reduced' ? 0.5 : 1) * scale, d = c.dmg, before = { ...d };
  if (impact < 5 || k <= 0) return;
  if (where === 'front') d.fw = Math.min(1, d.fw + impact * k / 22);
  else if (where === 'rear') d.rw = Math.min(1, d.rw + impact * k / 28);
  else { d.susp = Math.min(1, d.susp + Math.max(0, impact - 9) * k / 40); d.pull = clamp(d.pull + (Math.random() < 0.5 ? -1 : 1) * Math.max(0, impact - 7) * k / 300, -0.14, 0.14); }
  if (impact > 15 && Math.random() < 0.3 * k) d.punct = true;
  if (d.fw >= 0.85 && c.fwing.visible) { c.fwing.visible = false; c.fwing.userData.lodPrev = false; debris(c, 1.9); if (racing() && !game.flag && Math.random() < 0.35) deployFlag('vsc', 'debris on track'); }
  if (d.rw >= 0.9 && c.rwing.visible) { c.rwing.visible = false; c.rwing.userData.lodPrev = false; debris(c, -2.3); }
  if (impact > 30 / Math.max(k, 0.3) || d.susp >= 1) { retire(c, 'accident'); return; }
  if (c.isPlayer && isRace()) {
    if (d.fw - before.fw > 0.15) radio(d.fw > 0.6 ? 'Front wing is badly damaged. Box this lap.' : 'We have some front wing damage. Car will understeer.', d.fw > 0.6 ? 'bad' : 'warn');
    else if (d.rw - before.rw > 0.15) radio('Rear wing damage. Expect less grip at the rear.', 'warn');
    else if (d.susp - before.susp > 0.1) radio('Suspension damage. The car will pull to one side.', 'warn');
    if (d.punct && !before.punct) radio('Puncture! Bring it back to the pits.', 'bad');
    if (d.fw > 0.6 || d.punct) c.pitReq = true;
  }
}
const DEBRIS = new THREE.Color('#1a1b1f');
function debris(c, zOff) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h), ey = c.group.position.y;
  for (let k = 0; k < 26; k++) smoke.spawn(c.x + fx * zOff, ey + 0.3, c.z + fz * zOff, fx * c.v * 0.6 + (Math.random() - 0.5) * 6, 2 + Math.random() * 4, fz * c.v * 0.6 + (Math.random() - 0.5) * 6, 1.6 + Math.random(), 0.35, 0.3, 1, DEBRIS, 0.6, 9.8);
}

/* ---------------- Driver inputs ---------------- */
/* steering feel: how fast the wheel turns and how much it calms down at speed */
const STEER = { smooth: { rate: 0.7, back: 0.85, speed: 1.25 }, normal: { rate: 1, back: 1, speed: 1 }, sharp: { rate: 1.45, back: 1.25, speed: 0.8 } };
/* game controller: left stick (or d-pad) steers, right trigger accelerates, left trigger brakes */
function padInput() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const g of pads) {
    if (!g || !g.connected) continue;
    let x = g.axes[0] || 0; if (Math.abs(x) < 0.08) x = 0; else x = Math.sign(x) * ((Math.abs(x) - 0.08) / 0.92) ** 1.4;
    if (g.buttons[14] && g.buttons[14].pressed) x = -1; if (g.buttons[15] && g.buttons[15].pressed) x = 1;
    const thr = Math.max(g.buttons[7] ? g.buttons[7].value : 0, g.buttons[0] && g.buttons[0].pressed ? 1 : 0), brk = Math.max(g.buttons[6] ? g.buttons[6].value : 0, g.buttons[1] && g.buttons[1].pressed ? 1 : 0);
    const hb = !!(g.buttons[2] && g.buttons[2].pressed);
    if (x || thr > 0.02 || brk > 0.02 || hb) return { steer: -x, thr, brk, hb };
  }
  return null;
}
function playerInput(c, dt) {
  const S = STEER[settings.steer] || STEER.normal, pad = padInput();
  const slow = 1 + Math.max(0, Math.abs(c.v) - 25) / (35 * S.speed);
  if (pad) {
    // analog: follow the stick closely, with less lock at speed
    const want = pad.steer / Math.sqrt(slow);
    c.steer += clamp(want - c.steer, -9 * S.rate * dt, 9 * S.rate * dt);
    return { throttle: pad.thr, brake: pad.brk, steer: c.steer, hb: pad.hb || !!keys.hb };
  }
  const tgt = (keys.a ? 1 : 0) - (keys.d ? 1 : 0);
  // keyboard: the wheel winds on progressively the longer the key is held, and snaps back quicker when released
  c.held = tgt === 0 ? 0 : (Math.sign(tgt) === Math.sign(c.held || 0) ? c.held + dt : dt);
  const build = 0.6 + Math.min(1, c.held / 0.35) * 0.6;
  const rate = (tgt === 0 ? 7 * S.back : (c.steer !== 0 && Math.sign(tgt) !== Math.sign(c.steer) ? 9 : 4.2 * build) * S.rate) / slow;
  c.steer += clamp(tgt - c.steer, -rate * dt, rate * dt);
  return { throttle: keys.w ? 1 : 0, brake: keys.s ? 1 : 0, steer: c.steer, hb: !!keys.hb };   // Space: handbrake (rally cars)
}

function aiInput(c, dt, Tr) {
  if (game.derby) return derbyAI(c, dt);
  const N = Tr.N;
  c.blockT -= dt; c.yieldT -= dt; c.attackT = (c.attackT || 0) - dt; c.defT = (c.defT || 0) - dt; c.mistT = (c.mistT || 0) - dt;
  // ovals: cars hold their lane (packs run two and three wide); road courses: drift back to the racing line
  const oval = !!Tr.def.oval;
  if (c.blockT <= 0) c.laneTarget *= Math.pow(oval ? 0.93 : 0.5, dt);
  const per = c.per || personaOf(c.code), straight = Math.abs(Tr.curv[c.idx]) < 0.004;
  const flagged = !!(game.flag && (game.flag.type === 'sc' || game.flag.type === 'vsc') && racing());
  // only start an overtaking move when there is a straight ahead, not into or through a corner
  let clearRun = true; for (let k = 0; k < 30; k += 3) if (Math.abs(Tr.curv[(c.idx + k) % N]) > 0.006) { clearRun = false; break; }
  let follow = Infinity, pressure = false;
  for (const o of game.cars) {
    if (o === c || !o.active || o.pit) continue;
    const dp = o.prog - c.prog;
    if (flagged) {
      // Safety Car / VSC: no overtaking at all; hold station behind whoever is ahead
      // (the Safety Car queue itself is handled by flagSpeed; this only stops anyone driving into/past the car ahead)
      if (dp > 0 && !o.dnf && !o.inPitRoad && (dp < 5 || (game.flag.type === 'vsc' && dp < 10))) follow = Math.min(follow, Math.max(0, o.v - (dp < 4 ? 2.5 : 0.3)));
      continue;
    }
    if (Math.abs(dp) <= 3 && Math.abs(o.lat - c.lat) < 3.6) {
      const want = clamp(o.lat + (c.lat >= o.lat ? 3.8 : -3.8), -(W - 1.2), W - 1.2);
      if (Math.abs(want - o.lat) >= 3) { c.laneTarget = want - Tr.race[c.idx]; c.blockT = Math.max(c.blockT, 0.8); }
    }
    const crawl = o.dnf || o.v < Math.max(8, 0.45 * Tr.vprof[o.idx]) || Math.abs(o.spin || 0) > 0.3;   // stopped, spun or limping
    if (dp > 0 && dp < (crawl ? 22 : 10 + 10 * per.agg) && Math.abs(o.lat - c.lat) < 2.6) {
      if ((c.v > o.v - 0.5 && (clearRun || dp < 4)) || crawl) {
        const leftRoom = W - 1.4 - o.lat, rightRoom = o.lat + W - 1.4;
        c.laneTarget = clamp((leftRoom > rightRoom ? o.lat + 3.0 : o.lat - 3.0) - Tr.race[c.idx], -2 * W, 2 * W); c.blockT = 1.6;
        if (!crawl) c.attackT = 1.2;
      }
    }
    // car-following: in line with a car ahead, keep a speed-dependent gap (brake early, not into its gearbox)
    if (dp > 0 && dp < (crawl ? 4 : oval ? 24 : 16) && !o.dnf && Math.abs(o.lat - c.lat) < (oval ? 3.2 : 2.4)) {   // a crawling car is driven round, only braked for when right on it
      const gap = dp * DS - 2.5, want = (oval ? 9 : 6) + o.v * (oval ? 0.16 : 0.12);
      follow = Math.min(follow, o.v + (gap - want) * 0.7);
    }
    // multi-class (Le Mans): a car from a faster class closing in behind gets waved through
    if (dp < -1 && dp > -18 && !o.dnf && o.spec && c.spec && o.spec.vmax > c.spec.vmax + 0.05) {
      c.laneTarget = clamp((o.lat >= c.lat ? -1 : 1) * (W - 1.6) - Tr.race[c.idx], -2 * W, 2 * W); c.blockT = 0.8; continue;
    }
    // defending: a faster car close behind on a straight gets one move to cover the inside
    if (dp < -2 && dp > -14 && !o.dnf && !o.finished) {
      pressure = true;
      if (racing() && straight && c.defT <= 0 && c.yieldT <= 0 && !game.flag && !(c.mate && o.isPlayer) && o.v > c.v - 1) {
        c.defT = 6;
        if (Math.random() < per.def * 0.6) { c.laneTarget = clamp(c.lat + (o.lat - c.lat) * 0.6, -(W - 1.4), W - 1.4) - Tr.race[c.idx]; c.blockT = 1.2; }
      }
    }
  }
  const P = Tr.pit, toEntry = (P.entry - c.idx + N) % N, inEntryRoad = ((c.idx - P.entry + N) % N) < P.limIn + 2;
  const pitting = c.pitReq && !c.pit && ((toEntry < 140 && toEntry > 0) || inEntryRoad);
  if (c.yieldT > 0) { c.laneTarget = clamp((c.lat >= 0 ? W - 1.6 : -(W - 1.6)) - Tr.race[c.idx], -2 * W, 2 * W); c.blockT = 0.5; }
  if (flagged) { c.laneTarget = 0; c.blockT = 0; }
  c.laneOff += (c.laneTarget - c.laneOff) * Math.min(1, dt * 1.6);
  // precise line following: short look-ahead + feed-forward of the line's curvature + lateral error correction
  const sp0 = Math.max(Math.abs(c.v), 5);
  const ti = (c.idx + Math.round((5 + sp0 * 0.2) / DS)) % N;
  const edge = W - 1.1;
  let off = clamp(Tr.race[ti] + c.laneOff, -edge, edge);
  const pathAhead = pitPathLat(c, ti, Tr), pathHere = pitPathLat(c, c.idx, Tr);
  if (pathAhead !== null) off = pathAhead;
  const wide = pathHere !== null || pathAhead !== null ? 0 : Math.abs(c.lat) - (W - 0.5);   // on a pit road: not running wide
  // rejoining safely: off the track (ran wide) or turned round after a spin, look behind before coming back on.
  // While a car is coming, hold the line along the edge (or sit still if spun); then come back onto the track at
  // its edge and drift over to the racing line gradually, instead of cutting straight across in front of traffic.
  const spun = Math.abs(angDiff(Math.atan2(Tr.tx[c.idx], Tr.tz[c.idx]), c.h)) > 1.3 && Math.abs(c.v) < 12;
  c.rejoinWait = false;
  if (racing() && !c.pit && (wide > 0.6 || spun)) {
    c.rejoinT = (c.rejoinT || 0) + dt;
    if (c.rejoinT < 5) for (const o of game.cars) {   // never wait more than a few seconds (heavy traffic)
      if (o === c || !o.active || o.dnf || o.pit || o.inPitRoad || o.finished) continue;
      const gap = (c.prog - o.prog) * DS, closing = o.v - c.v;   // metres the other car is behind us
      if (gap < -6 || gap > 150) continue;
      if (gap < 10 || (closing > 1 && gap / closing < 2.8)) { c.rejoinWait = true; break; }
    }
    // when it comes back on, start from the edge it is at, not the racing line
    c.laneTarget = c.laneOff = clamp(Math.sign(c.lat) * (W - 1.6) - Tr.race[c.idx], -2 * W, 2 * W); c.blockT = Math.max(c.blockT, 1.5);
  } else c.rejoinT = 0;
  if (wide > 0) off = c.rejoinWait ? clamp(c.lat, -(W + 6), W + 6) : Math.sign(c.lat) * (W - 1.6);
  let tgtH = Math.atan2(Tr.px[ti] + Tr.nx[ti] * off - c.x, Tr.pz[ti] + Tr.nz[ti] * off - c.z);
  // after a spin, line the car back up with the track before going again
  const trackH = Math.atan2(Tr.tx[c.idx], Tr.tz[c.idx]), facing = Math.abs(angDiff(trackH, c.h));
  if (facing > 1.2 && Math.abs(c.v) < 6) { c.h += angDiff(trackH, c.h) * Math.min(1, dt * 1.5); c.vh = c.h; }
  const err = angDiff(tgtH, c.h) - c.slip * 0.6;
  const maxYaw = Math.max(0.05, Math.min(sp0 * Math.tan(0.42) / 3.6, (18 + 0.25 * sp0) * (c.gripNow || 1) / sp0));
  const ahead = (c.idx + Math.round(sp0 * 0.06 / DS)) % N;
  const ff = (pathHere !== null ? pitPathK(c, ahead, Tr) : Tr.rk[ahead]) * sp0 / maxYaw;
  const latErr = (pathHere !== null ? pathHere : clamp(Tr.race[c.idx] + c.laneOff, -edge, edge)) - c.lat;
  const want = clamp(ff + err * 2.2 + latErr * (pathHere !== null ? 0.12 : 0.05), -1, 1);
  // smooth hands: filter the wanted steering (no frame-to-frame sawing), then turn the wheel at a human rate
  c.steerF = (c.steerF ?? want) + (want - (c.steerF ?? want)) * Math.min(1, dt * 14);
  c.steer += clamp(c.steerF - c.steer, -6 * dt, 6 * dt);
  let target = Infinity;
  const pp = speedProfiles(Tr, c.spec || CLASSES.f1), prof = c.lateBrake ? pp[1] : pp[0];
  for (let k = 1; k <= 6; k++) target = Math.min(target, prof[(c.idx + k) % N]);
  // on a pit road (Spa: the exit lane round the inside of La Source) the corner speed is set by that road's own radius
  if (pathHere !== null) for (let k = 0; k <= 12; k += 3) { const kp = Math.abs(pitPathK(c, (c.idx + k) % N, Tr)); if (kp > 1e-3) target = Math.min(target, Math.sqrt(17 * (c.gripNow || 1) / kp)); }
  // going over the limit only pays in slow corners; in fast sweepers the best AI drive exactly on it
  const pace = c.pace > 1 ? 1 + (c.pace - 1) * clamp((72 - target) / 30, 0, 1) : c.pace;
  // worn tyres hurt the AI as much as they hurt you: corner speed drops with the lost grip, and past the cliff (100% worn) it falls away fast
  const wornT = c.tyre ? c.tyre.wear : 0, cliff = Math.max(0, wornT - 0.95);
  target = Math.min(target * pace * Math.pow(Math.min(1.04, c.gripTD || 1), 0.66) * Math.sqrt(c.boost || 1) * (1 - Math.min(0.12, cliff * 0.33)) * (c.yieldT > 0 ? 0.9 : 1), follow);
  // aggressive drivers brake later when they are attacking
  if (c.attackT > 0 && clearRun) target *= 1 + 0.012 * per.agg;
  if (racing() && c.maxDone < 0 && game.raceTime < 40 && !clearRun) target *= 0.96;
  if (oval && !clearRun) target *= 0.975; // a little margin into oval turns, where everyone is close together
  // mistakes: lock-ups and running wide, more likely in the wet and under pressure
  if (racing() && !game.flag && c.mistT <= -4 && c.v > 30 && c.v > target + 4) {
    const rate = (1 - per.cons) * 0.008 * (weather.wetAt(c.idx) > 0.3 ? 2.5 : 1) * (pressure ? 1.8 : 1) * (1 + 4 * Math.max(0, (c.tyre ? c.tyre.wear : 0) - 0.75));   // worn tyres: more lock-ups and running wide
    if (Math.random() < rate * dt) {
      c.mistT = 1.1; c.lockFx = 0.45;
      const p = game.player;
      if (p && !p.dnf && Math.abs(c.prog - p.prog) < 350 && clock - (game.mistSaid || -99) > 12) { game.mistSaid = clock; radio(c.code + (Math.random() < 0.5 ? ' has locked up and gone wide!' : ' has made a mistake, run wide!'), 'good', 4); }
    }
  }
  if (c.mistT > 0) target *= 1.06;
  if (c.lockFx > 0) c.lockFx -= dt;
  if (wide > 0) target = Math.min(target, Math.max(14, Tr.vprof[c.idx] * (1 - Math.min(0.35, wide * 0.05))));   // ran wide: ease off and rejoin, never brake to a standstill
  if (c.rejoinWait) target = Math.min(target, spun ? 0 : Math.max(12, Tr.vprof[c.idx] * 0.55));   // traffic coming: wait for the gap
  if (c.surf >= 3) target = Math.min(target, 35);
  if (c.dmg.punct) target = Math.min(target, 28);
  if (pitting) { const dl = ((P.entry + P.limIn - c.idx + N) % N) * DS; target = Math.min(target, Math.sqrt(21.5 * 21.5 + 2 * 16 * dl)); }
  if (game.flag && racing()) target = Math.min(target, flagSpeed(c, Tr, target));
  // pedals: squeeze them in proportion to how far off the target speed the car is, and move them smoothly (no on-off stabbing)
  const dv = target - c.v; let thrW = 0, brkW = 0;
  if (dv > -0.4) thrW = facing > 1.2 ? 0.4 : clamp(0.62 + dv * 0.2, 0.3, 1);
  else if (dv < -1) brkW = clamp(-dv / 4, 0.25, 1);
  else thrW = 0.15;
  c.aiThr = c.aiThr ?? 0; c.aiBrk = c.aiBrk ?? 0;
  c.aiBrk += clamp(brkW - c.aiBrk, -5 * dt, (brkW > 0.6 ? 14 : 7) * dt);
  c.aiThr += clamp((brkW > 0 ? 0 : thrW) - c.aiThr, -10 * dt, 3.5 * dt);
  const brake = c.aiBrk > 0.03 ? c.aiBrk : 0, throttle = brake ? 0 : c.aiThr;
  return { throttle, brake, steer: c.steer };
}

/* signed curvature of an AI car's pit road path at sample i (same convention as the racing line's Tr.rk) */
function pitPathK(c, i, Tr) {
  const N = Tr.N, pt = j => { j = (j + N) % N; const l = pitPathLat(c, j, Tr) ?? Tr.race[j]; return [Tr.px[j] + Tr.nx[j] * l, Tr.pz[j] + Tr.nz[j] * l]; };
  const [ax, az] = pt(i - 4), [bx, bz] = pt(i), [cx, cz] = pt(i + 4);
  const cross = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), d = Math.hypot(bx - ax, bz - az) * Math.hypot(cx - bx, cz - bz) * Math.hypot(cx - ax, cz - az);
  return d > 0 ? -2 * cross / d : 0;
}
/* lateral target for an AI car on the pit entry or pit exit road (null when not relevant) */
function pitPathLat(c, i, Tr) {
  const P = Tr.pit, N = Tr.N, kk = (i - P.entry + N) % N, before = (P.entry - i + N) % N, edge = P.side * (W + 0.6);
  if (c.pitReq && !c.pit) {
    if (before > 0 && before < 75) return Tr.race[i] + (edge - Tr.race[i]) * smooth(75, 0, before);
    if (kk <= P.limIn + 2) return edge + (P.fast - edge) * smooth(0, P.limIn - 6, kk);
  }
  if (P.merge && !c.pit && game.raceTime - (c.pitExitT ?? -99) < 25 && kk >= P.limOut - 2 && kk <= P.len + Math.round(P.merge / DS) + 30) { const r2 = pitRoad(Tr, i); if (r2) return P.side * (r2.c ?? (r2.a + r2.b) / 2); }
  if (c.inPitRoad && !c.pit && kk >= P.limOut - 2 && kk < P.len) return P.fast + (P.side * (W - 1.5) - P.fast) * smooth(P.limOut, P.len - 4, kk);
  return null;
}

/* slipstream: being close behind another car (and roughly in line with it) at speed */
function computeTow() {
  const cars = game.cars;
  for (const c of cars) {
    c.tow = 0;
    if (!c.active || c.pit || c.dnf || Math.abs(c.v) < 30) continue;
    const fx = Math.sin(c.h), fz = Math.cos(c.h), lx = Math.cos(c.h), lz = -Math.sin(c.h);
    for (const o of cars) {
      if (o === c || !o.active || o.pit || o.dnf || Math.abs(o.v) < 25) continue;
      const dx = o.x - c.x, dz = o.z - c.z, ahead = dx * fx + dz * fz, side = Math.abs(dx * lx + dz * lz);
      if (ahead < 4 || ahead > 45 || side > 3) continue;
      c.tow = Math.max(c.tow, (1 - (ahead - 4) / 41) * (1 - side / 3));
    }
  }
}

/* ---------------- Collisions (impulse based) ---------------- */
function collide() {
  const cars = game.cars.filter(c => c.active && !c.pit && !c.celebrate && !(c.dnf && Math.abs(c.v) < 1));
  for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
    const A = cars[a], B = cars[b], dx0 = B.x - A.x, dz0 = B.z - A.z;
    // a car is two overlapping circles along its length; a double-decker is four bigger ones
    const HA = A.closed === 'bus' ? BUS_HIT : CAR_HIT, HB = B.closed === 'bus' ? BUS_HIT : CAR_HIT, reach = HA.reach + HB.reach;
    if (dx0 * dx0 + dz0 * dz0 > reach * reach) continue;
    if (game.T.elev && Math.abs(game.T.elev[A.idx] - game.T.elev[B.idx]) > 3) continue;   // one on a bridge, one underneath
    const fa = [Math.sin(A.h), Math.cos(A.h)], fb = [Math.sin(B.h), Math.cos(B.h)], rr = HA.r + HB.r;
    let best = null;
    for (const oa of HA.offs) for (const ob of HB.offs) {
      const ax = A.x + fa[0] * oa, az = A.z + fa[1] * oa, bx = B.x + fb[0] * ob, bz = B.z + fb[1] * ob, d = Math.hypot(bx - ax, bz - az);
      if (d < rr && d > 1e-4 && (!best || d < best.d)) best = { d, dx: (bx - ax) / d, dz: (bz - az) / d, oa, ob };
    }
    if (!best) continue;
    const { d, dx, dz, oa, ob } = best, push = (rr - d) / 2;
    if (A.remote || B.remote) {
      // online: each player owns their own car, so only the local car is pushed, and gently (lag-friendly)
      if ((A.remote && B.remote) || A.netPit || B.netPit || !A.group.visible || !B.group.visible) continue;
      const L = A.remote ? B : A, sg = L === A ? -1 : 1;
      L.x += sg * dx * push * 1.6; L.z += sg * dz * push * 1.6;
      const vax2 = A.v * Math.sin(A.vh), vaz2 = A.v * Math.cos(A.vh), vbx2 = B.v * Math.sin(B.vh), vbz2 = B.v * Math.cos(B.vh), vn2 = (vbx2 - vax2) * dx + (vbz2 - vaz2) * dz;
      if (vn2 < 0) { const j2 = -vn2 * 0.55; if (L === A) setVel(A, vax2 - j2 * dx, vaz2 - j2 * dz); else setVel(B, vbx2 + j2 * dx, vbz2 + j2 * dz); if (-vn2 > 4) game.player.impact = Math.min(0.6, -vn2 / 25); }
      continue;
    }
    A.x -= dx * push; A.z -= dz * push; B.x += dx * push; B.z += dz * push;
    const vax = A.v * Math.sin(A.vh), vaz = A.v * Math.cos(A.vh), vbx = B.v * Math.sin(B.vh), vbz = B.v * Math.cos(B.vh);
    const vn = (vbx - vax) * dx + (vbz - vaz) * dz;
    if (vn >= 0) continue;
    const cs = -vn, j = cs * (1 + 0.3) / 2;
    setVel(A, vax - j * dx, vaz - j * dz); setVel(B, vbx + j * dx, vbz + j * dz);
    // off-centre hits make cars rotate
    const la = Math.cos(A.h) * dx - Math.sin(A.h) * dz, lb = Math.cos(B.h) * dx - Math.sin(B.h) * dz;
    if (cs > 3) { A.spin += clamp(-oa * j * la * 0.09, -2.5, 2.5); B.spin += clamp(ob * j * lb * 0.09, -2.5, 2.5); }
    if (game.derby && cs > 1.5 && racing()) derbyHit(A, B, cs, fa[0] * dx + fa[1] * dz, -(fb[0] * dx + fb[1] * dz));
    if (cs > 5) {
      const aF = fa[0] * dx + fa[1] * dz, bF = -(fb[0] * dx + fb[1] * dz);
      if (A.isPlayer || B.isPlayer) game.player.impact = Math.min(1, cs / 18);
      A.hitT = B.hitT = Math.min(1, cs / 20); A.hitSide = la > 0 ? 1 : -1; B.hitSide = lb > 0 ? -1 : 1;
      // AI-vs-AI bumps in the pack are softened so races are not decided by AI jostling
      const sc = (A.isPlayer || B.isPlayer) ? 1 : 0.35;
      damage(A, cs * 0.85, aF > 0.55 ? 'front' : aF < -0.55 ? 'rear' : 'side', sc);
      damage(B, cs * 0.85, bF > 0.55 ? 'front' : bF < -0.55 ? 'rear' : 'side', sc);
      if (aF > bF) contactFault(A, B, cs); else contactFault(B, A, cs);
    }
  }
}

const CAR_HIT = { offs: [1.35, -1.35], r: 1.075, reach: 2.6 }, BUS_HIT = { offs: [3.6, 1.2, -1.2, -3.6], r: 1.3, reach: 5.2 };

/* ---------------- London bus demolition derby (VIP): buses ram each other, last one running wins ---------------- */
function derbyHit(A, B, cs, aF, bF) {
  // the bus that is hit side-on or from behind takes more damage than the one doing the ramming
  for (const [c, f] of [[A, aF], [B, bF]]) {
    if (c.dnf || c.remote) continue;   // online: a remote bus's damage comes from its own player
    c.hp = Math.max(0, (c.hp ?? 100) - cs * 1.4 * (f > 0.55 ? 0.9 : f < -0.55 ? 1.6 : 2.2));
    c.hitT = Math.min(1, cs / 14);
    if (c.hp <= 0) derbyWreck(c);
  }
  if ((A.isPlayer || B.isPlayer) && cs > 4) { game.player.impact = Math.min(1, cs / 14); try { sound.boom(Math.min(0.5, cs / 30)); } catch (e) { /* no sound */ } }
}
function derbyWreck(c) {
  if (c.dnf) return;
  c.wrecked = true; c.derbyOut = ++game.derby.out; retire(c, 'wrecked');
  for (let k = 0; k < 40; k++) smoke.spawn(c.x, c.group.position.y + 2 + Math.random() * 2, c.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 3 + Math.random() * 2, 2, 9, 0.6, DERBY_SMOKE, 0.6);
  radio(c.isPlayer ? 'Your bus is wrecked! You are out of the derby.' : c.name + ' is wrecked! ' + derbyAlive().length + ' buses left.', c.isPlayer ? 'bad' : 'warn', 4);
}
const derbyAlive = () => game.cars.filter(c => c.active && !c.dnf);
function derbyAI(c, dt) {
  // hunt the nearest bus (often the player) and ram it; back out when stuck against a wall
  if (c.dnf) return { throttle: 0, brake: 1, steer: 0 };
  c.huntT = (c.huntT || 0) - dt;
  if (!c.prey || c.prey.dnf || c.huntT <= 0) {
    let best = null, bd = 1e9; for (const o of derbyAlive()) { if (o === c) continue; const d = Math.hypot(o.x - c.x, o.z - c.z) * (o.isPlayer ? 0.7 : 1) * (0.8 + Math.random() * 0.4); if (d < bd) { bd = d; best = o; } }
    c.prey = best; c.huntT = 3 + Math.random() * 3;
  }
  if (Math.abs(c.v) < 1.2 && game.raceTime > 3) c.stuckT = (c.stuckT || 0) + dt; else c.stuckT = Math.max(0, (c.stuckT || 0) - dt);
  if (c.reverseT > 0 || c.stuckT > 1.3) { if (!(c.reverseT > 0)) { c.reverseT = 1.4; c.stuckT = 0; c.revSteer = Math.random() < 0.5 ? 1 : -1; } c.reverseT -= dt; c.steer = c.revSteer; return { throttle: 0, brake: 1, steer: c.steer }; }
  const p = c.prey; if (!p) return { throttle: 0.4, brake: 0, steer: 0 };
  const lead = Math.min(1.2, Math.hypot(p.x - c.x, p.z - c.z) / 25), tx = p.x + Math.sin(p.vh) * p.v * lead, tz = p.z + Math.cos(p.vh) * p.v * lead;
  const err = angDiff(Math.atan2(tx - c.x, tz - c.z), c.h);
  c.steer += clamp(clamp(err * 2.2, -1, 1) - c.steer, -6 * dt, 6 * dt);
  return { throttle: Math.abs(err) > 1.6 ? 0.5 : 1, brake: 0, steer: c.steer };
}
function derbyTick(dt) {
  const D = game.derby; if (!D || !racing() || D.over) return;
  D.t += dt;
  const alive = derbyAlive(), p = game.player;
  $('derbyHp').style.width = Math.max(0, p.hp ?? 100) + '%';
  $('derbyLeft').textContent = alive.length + ' buses left · ' + Math.max(0, Math.ceil(D.limit - D.t)) + ' s';
  if (alive.length <= 1 || D.t >= D.limit) {
    D.over = true;
    const order = alive.slice().sort((a, b) => (b.hp ?? 100) - (a.hp ?? 100));
    order.forEach((c, k) => { c.finished = true; c.finishTime = game.raceTime; c.finishOrder = ++game.finishCount; });
    const w = order[0];
    radio(w ? (w.isPlayer ? 'YOU WIN THE DEMOLITION DERBY! Last bus standing!' : w.name + ' wins the demolition derby!') : 'Everyone is wrecked!', w && w.isPlayer ? 'good' : 'info', 6);
    game.phase = 'finished'; game.resultsAt = game.raceTime + 4;
  }
}

/* ---------------- Race rules ---------------- */
function addPenalty(c, secs, why) {
  c.penalty += secs; (c.penLog = c.penLog || []).push(why);
  if (c.isPlayer) { radio(secs + ' second time penalty: ' + why + '.', 'bad'); updatePenTag(); }
  else if (Math.abs(positionOf(c) - positionOf(game.player)) <= 3) radio(c.code + ' gets a ' + secs + 's penalty for ' + why + '.', 'info', 4);
}
function contactFault(hitter, victim, cs) {
  if (!racing() || !(hitter.isPlayer || victim.isPlayer) || game.raceTime - hitter.contactT < 3) return;
  hitter.contactT = game.raceTime;
  // no penalty for running into a car that was stopped, crawling, spinning, pointing the wrong way or going backwards:
  // that car caused the incident, not the one arriving at racing speed
  const Tr = game.T, vexp = Tr && Tr.vprof ? Tr.vprof[victim.idx] : 60, facing = Tr ? Math.abs(angDiff(Math.atan2(Tr.tx[victim.idx], Tr.tz[victim.idx]), victim.h)) : 0;
  if (victim.dnf || victim.v < Math.max(8, 0.45 * vexp) || Math.abs(victim.spin || 0) > 0.3 || Math.abs(victim.slip || 0) > 0.35 || facing > 0.9 || (victim.mistT || 0) > 0) {
    if (hitter.isPlayer) radio('Contact with ' + victim.code + ': they were ' + (victim.v < 2 ? 'stopped' : 'off the pace') + ' on track. No action.', 'info', 4);
    return;
  }
  if (cs >= 11) addPenalty(hitter, 5, 'causing a collision');
  else if (hitter.isPlayer) radio('Careful, that contact with ' + victim.code + ' is being looked at.', 'warn');
}
/* pit entry and exit roads count as track: no track-limit strikes on the pit side while using them */
function onPitRoad(c, Tr) {
  if (c.pit || c.inPitRoad) return true;
  const P = Tr.pit, N = Tr.N;
  if (c.lat * P.side <= 0) return false;
  const kk = (c.idx - P.entry + N) % N, before = (P.entry - c.idx + N) % N;
  if (kk < P.limIn + 20 || (kk > P.limOut - 20 && kk < P.len)) return true;    // entry and exit roads
  if (before <= 40 && c.pitReq) return true;                                     // diving across to the pit entry
  const dt0 = game.raceTime - (c.pitExitT ?? -99); return dt0 >= 0 && dt0 < 5;                               // rejoining after the pit exit
}
function trackLimits(c) {
  if (game.derby) return;
  const out = Math.abs(c.lat) > W + KERB + 0.9 && !c.dnf && !onPitRoad(c, game.T);
  if (out && !c.offLimits && Math.abs(c.v) > 12) {
    if (c.isPlayer && !c.lapInvalid && !isRace() && game.session !== 'tt' && c.maxDone >= 0) radio('Lap deleted for track limits.', 'bad', 3);
    if (c.isPlayer) c.lapInvalid = true;
    if (racing()) {
      c.strikes++;
      if (c.strikes > 3 && c.isPlayer) addPenalty(c, 5, 'track limits');
      else if (c.isPlayer) { radio(c.strikes === 3 ? 'Black and white flag. One more and it is a penalty.' : 'Track limits warning, ' + c.strikes + ' of 3.', c.strikes === 3 ? 'bad' : 'warn'); updatePenTag(); }
    }
  }
  c.offLimits = out;
}
const crossed = (N, from, to, mark) => { const span = (to - from + N) % N; const m = (mark - from + N) % N; return span > 0 && span < N / 2 && m > 0 && m <= span; };
const inZone = (N, i, z) => ((i - z.start + N) % N) <= ((z.end - z.start + N) % N);
function carAhead(c) {
  let best = null, bd = Infinity;
  for (const o of game.cars) { if (o === c || !o.active || o.finished || o.dnf || o.pit) continue; const d = o.prog - c.prog; if (d > 0 && d < bd) { bd = d; best = o; } }
  return best;
}
const freeDrs = () => !isRace() && weather.average() < 0.25;
const drsEnabled = c => freeDrs() || (racing() && !game.flag && c.maxDone >= 1 && c.maxDone >= (game.drsHoldLap || 0) && weather.average() < 0.25);
function drsLogic(c, prevIdx, Tr) {
  if (c.pit || c.dnf || (c.spec && !c.spec.drs)) { c.drsOpen = false; return; }
  const N = Tr.N;
  Tr.drs.forEach((z, k) => {
    if (crossed(N, prevIdx, c.idx, z.detect)) {
      game.drsCross[k][c.code] = game.raceTime;
      const a = carAhead(c), t = a ? game.drsCross[k][a.code] : undefined;
      c.drsGap = t !== undefined ? game.raceTime - t : Infinity;
      c.drsArmed = (freeDrs() || (drsEnabled(c) && c.drsGap < 1.0)) ? k : -1;
      if (c.isPlayer && racing() && c.maxDone >= 1) {
        if (weather.average() >= 0.25) radio('DRS disabled: track is too wet.', 'info', 2.5);
        else radio(c.drsArmed === k ? 'DRS enabled, gap ' + c.drsGap.toFixed(2) + 's.' : (isFinite(c.drsGap) ? 'No DRS, gap ' + c.drsGap.toFixed(2) + 's.' : 'No DRS this time.'), c.drsArmed === k ? 'good' : 'info', 2.5);
      }
    }
    if (crossed(N, prevIdx, c.idx, z.start) && c.drsArmed === k) c.drsOpen = true;
  });
  if (c.drsOpen) { const z = Tr.drs[c.drsArmed]; if (!z || c.inp.brake > 0 || !inZone(N, c.idx, z)) { c.drsOpen = false; c.drsArmed = -1; } }
}

/* Pit decisions: evaluated ~300 m before pit entry each lap */
function pitDecision(c, prevIdx, Tr) {
  if (game.derby) return;
  if (game.phase === 'run' && c.isPlayer) return qualiPitDecision(c, prevIdx, Tr);
  if (!racing() || c.pit || c.dnf || c.finished) return;
  const evalAt = (Tr.pit.entry - 150 + Tr.N) % Tr.N;
  if (!crossed(Tr.N, prevIdx, c.idx, evalAt)) return;
  const lap = curLap(c), lapsLeft = game.laps - lap, w = weather.average(), comp = c.tyre.comp;
  if (lap >= game.laps) return;
  let reason = null;
  const S = !c.isPlayer && c.strat, rIn = S ? S.rainIn : 0.32, rOut = S ? S.rainOut : 0.12;
  if (SLICK(comp) && w > rIn) reason = w > 0.6 ? 'wet' : 'inter';
  else if (comp === 'inter' && w < rOut && lapsLeft >= 1) reason = 'slicks';
  else if (comp === 'wet' && w < 0.45) reason = 'inter';
  else if (c.dmg.fw > 0.45 || c.dmg.punct || c.dmg.rw > 0.5) reason = 'damage';
  else if (c.plan && c.plan[c.planIdx + 1] && lap >= c.plan[c.planIdx + 1][1] && lapsLeft >= 1) reason = 'plan';
  else if (c.tyre.wear > 1.15 && lapsLeft >= 2) reason = 'wear';
  if (S && SLICK(comp) && w < 0.2 && lap - c.lastPitLap > 1) {
    const nx = c.plan && c.plan[c.planIdx + 1], L = game.laps, r = Math.random;
    // overcut: tyres still good at the planned stop, so stay out a few laps longer
    if (reason === 'plan' && c.tyre.wear < 0.55 && nx && nx[1] + 3 < L - 2 && r() < S.extend * 0.5) { nx[1] += 1 + Math.floor(r() * 3); reason = null; }
    if (!reason && lapsLeft >= 3) {
      const st = standings(), k = st.indexOf(c), ahead = st[k - 1];
      // a cheap stop under the Safety Car / VSC
      if (game.flag && (game.flag.type === 'sc' || game.flag.type === 'vsc') && (nx ? nx[1] - lap <= L * 0.35 : c.tyre.wear > 0.45 && lapsLeft > 4) && r() < S.sc) {
        reason = 'sc'; if (!nx) c.plan.push([lapsLeft < L * 0.3 ? 'soft' : 'medium', lap]);
        stratRadio(c, c.code + ' pits under the ' + (game.flag.type === 'vsc' ? 'VSC' : 'Safety Car') + '!');
      // undercut: stuck right behind a car with the stop coming up
      } else if (nx && ahead && !ahead.pit && nx[1] - lap <= 4 && secsTo(c, ahead) < 1.3 && r() < S.undercut * 0.45) {
        reason = 'undercut'; stratRadio(c, c.code + ' is trying the undercut on ' + ahead.code + '.');
      // cover: the car just behind (or just ahead) has stopped, react next time by
      } else if (nx && nx[1] - lap <= 5 && st.some(o => o !== c && o.lastPitLap === lap - 1 && Math.abs(st.indexOf(o) - k) === 1 && secsTo(c, o) < 3) && r() < S.undercut * 0.6) {
        reason = 'cover'; stratRadio(c, c.code + ' reacts and pits to cover.');
      // late free stop for Softs: a big gap behind and nothing to lose
      } else if (!nx && lapsLeft <= 5 && c.tyre.wear > 0.45 && st[k + 1] && secsTo(c, st[k + 1]) > pitLossEst(Tr) + 3 && r() < S.late * 0.5) {
        reason = 'late'; c.plan.push(['soft', lap]); stratRadio(c, c.code + ' takes a free stop for Softs.');
      }
    }
  }
  if (!reason) return;
  c.pitReason = reason;
  if (c.isPlayer) {
    if (c.pitReq) return;
    c.pitReq = true;
    const msg = { wet: 'Box, box. Heavy rain, we are going to full wets.', inter: 'Box, box. Rain is here, box for intermediates.', slicks: 'Track is drying. Box, box for slicks.', damage: 'Box this lap, we will fix the car.', plan: 'Box, box. Box this lap for ' + COMP[nextCompound(c)].name + 's.', wear: 'Tyres are finished. Box this lap.' }[reason];
    radio(msg + ' (P to stay out)', 'warn', 8);
  } else c.pitReq = true;
}

/* ---------------- Flags: VSC, Safety Car, Red flag ---------------- */
let scObj = null, sc = null;
function clearSC() { if (sc && scObj) scene.remove(scObj.group); sc = null; }
function flagBanner(text, cls) { const el = $('flag'); el.textContent = text; el.className = cls; }
function flagSpeed(c, Tr, target) {
  const f = game.flag;
  if (f.type === 'vsc') return Math.max(20, Tr.vprof[c.idx] * 0.6);
  if (f.type === 'sc') {
    // no overtaking: queue up behind the car (or the safety car) ahead with a ~14 m gap
    let ahead = null, bd = Infinity;
    for (const o of game.cars) { if (o === c || !o.active || o.dnf || o.pit || o.finished) continue; const dp = o.prog - c.prog; if (dp > 0 && dp < bd) { bd = dp; ahead = o; } }
    if (sc) { const dp = sc.prog - c.prog; if (dp > 0 && dp < bd) { bd = dp; ahead = { v: sc.v }; } }
    // everyone slows to the safety-car delta straight away (a little quicker if far behind, to close up)
    let cap = Math.min(55, Tr.vprof[c.idx] * 0.62);
    if (!ahead || bd * DS > 200) cap = Math.min(62, Tr.vprof[c.idx] * 0.7);
    if (ahead && bd * DS < 80) cap = Math.min(cap, Math.max(0, ahead.v + (bd * DS - 14) * 0.6));
    return cap;
  }
  return target;
}
function deployFlag(type, why) {
  if (game.derby) return;
  if (!racing() || game.flag || game.phase !== 'race') return;
  if (type === 'red') return redFlag(why);
  const p = game.player;
  game.flag = { type, t: game.raceTime, end: type === 'vsc' ? game.raceTime + 30 + Math.random() * 20 : Infinity, ahead: new Set(standings().slice(0, Math.max(0, positionOf(p) - 1)).map(c => c.code)), vscOver: 0, passT: 0, delta: 1.0, deltaLow: 0, dProg: null };
  for (const c of game.cars) { c.drsOpen = false; c.drsArmed = -1; }
  if (type === 'vsc') { radio('Virtual Safety Car: ' + why + '. Slow down and keep to the delta.', 'warn', 6); flagBanner('VIRTUAL SAFETY CAR', 'vsc'); }
  else {
    radio('Safety Car deployed: ' + why + '. No overtaking, close up to the car ahead.', 'warn', 7); flagBanner('SAFETY CAR', 'sc');
    const L = standings()[0];
    if (!scObj) scObj = makeSafetyCar();
    scene.add(scObj.group);
    sc = { prog: L.prog + 140, v: 40, inLap: false, last: 0 }; game.flag.startLap = L.maxDone;
  }
}
function clearFlag() {
  game.flag = null; $('delta').className = 'hidden'; game.drsHoldLap = standings()[0].maxDone + 1;
  flagBanner('GREEN FLAG', 'green'); setTimeout(() => { if (!game.flag) $('flag').className = 'hidden'; }, 2500);
  radio('Green flag! Racing resumes.', 'good', 4);
}
function updateFlags(dt) {
  const f = game.flag; if (!f || !racing()) { if ($('delta').className !== 'hidden') $('delta').className = 'hidden'; return; }
  const Tr = game.T, st = standings(), L = st[0], p = game.player;
  if (f.type === 'vsc') {
    if (game.raceTime > f.end - 6 && !f.ending) { f.ending = true; radio('VSC ending. Get ready to go.', 'info', 4); flagBanner('VSC ENDING', 'vsc'); }
    // the player must keep the delta positive (slower than the VSC reference lap)
    deltaStep(f, p, Tr, dt, true);
    if (game.raceTime >= f.end) clearFlag();
    return;
  }
  if (f.type === 'sc') {
    // until the player has caught the queue, they must also keep to the Safety Car delta
    deltaStep(f, p, Tr, dt, !closeBehind(p));
    if (sc) {
      const gapS = (sc.prog - L.prog) * DS;
      const i = Math.floor(((sc.prog % Tr.N) + Tr.N) % Tr.N) % Tr.N;
      let tgt = clamp(Tr.vprof[i] * 0.58, 24, 48); if (gapS > 160) tgt = 18;
      sc.v += clamp(tgt - sc.v, -10 * dt, 6 * dt); sc.prog += sc.v * dt / DS;
      const i2 = Math.floor(((sc.prog % Tr.N) + Tr.N) % Tr.N) % Tr.N;
      scObj.group.position.set(Tr.px[i2], bankH(Tr, i2, 0), Tr.pz[i2]); scObj.group.rotation.y = Math.atan2(Tr.tx[i2], Tr.tz[i2]);
      scObj.lamps.forEach((l, k) => l.color.set(sc.inLap ? '#222222' : ((performance.now() / 250 | 0) + k) % 2 ? '#ffb000' : '#3a2a00'));
      if (!sc.inLap && L.maxDone - f.startLap >= 2 && gapS < 40) { sc.inLap = true; radio('Safety Car in this lap. Leader controls the restart.', 'info', 5); flagBanner('SAFETY CAR IN THIS LAP', 'sc'); }
      if (sc.inLap && crossed(Tr.N, sc.last, i2, Tr.pit.entry)) { scene.remove(scObj.group); sc = null; f.restartLap = L.maxDone; }
      else sc.last = i2;
    } else if (f.restartLap !== undefined && L.maxDone > f.restartLap) clearFlag();
    // no overtaking under the safety car
    const passed = [...f.ahead].map(code => game.cars.find(c => c.code === code)).filter(c => c && !c.dnf && !c.pit && c.prog < p.prog - 2);
    if (passed.length && !p.pit) {
      f.passT += dt;
      if (f.passT > 0.5 && !f.toldBack) { f.toldBack = true; radio('You overtook ' + passed[0].code + ' under the Safety Car. Give the place back!', 'bad', 6); }
      if (f.passT > 12) { addPenalty(p, 5, 'overtaking under the Safety Car'); passed.forEach(c => f.ahead.delete(c.code)); f.passT = 0; f.toldBack = false; }
    } else { f.passT = 0; f.toldBack = false; }
  }
}
/* F1-style delta: time taken since the flag minus the reference time for the same distance at the
   VSC / Safety Car reference pace. Positive = slower than the reference (fine), negative = too fast. */
function refSpeed(f, Tr, i) { return f.type === 'vsc' ? Math.max(20, Tr.vprof[i] * 0.6) * 1.03 : Math.min(56, Tr.vprof[i] * 0.64); }
function closeBehind(c) {
  for (const o of game.cars) { if (o === c || !o.active || o.dnf || o.pit) continue; const d = (o.prog - c.prog) * DS; if (d > 0 && d < 150) return true; }
  return sc ? (sc.prog - c.prog) * DS > 0 && (sc.prog - c.prog) * DS < 150 : false;
}
function deltaStep(f, p, Tr, dt, enforce) {
  const el = $('delta');
  if (p.pit || p.dnf || p.finished) { f.dProg = null; el.className = 'hidden'; return; }
  if (f.dProg === null) f.dProg = p.prog;
  const ds = Math.max(0, p.prog - f.dProg) * DS; f.dProg = p.prog;
  f.delta += dt - ds / refSpeed(f, Tr, p.idx);
  f.delta = Math.min(f.delta, 9.9);
  const d = f.delta;
  el.className = d >= 0.3 ? 'ok' : d >= -0.3 ? 'close' : 'bad';
  $('deltaVal').textContent = (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1);
  if (!enforce) { f.deltaLow = 0; return; }
  if (d < -0.3) {
    f.deltaLow += dt;
    if (f.deltaLow > 1.5 && !f.warned) { f.warned = true; radio('Delta is negative. Slow down and get back above the delta!', 'bad', 4); }
    if (f.deltaLow > 5 && !f.penal) { f.penal = true; addPenalty(p, 5, f.type === 'vsc' ? 'not respecting the VSC delta' : 'not respecting the Safety Car delta'); }
  } else f.deltaLow = Math.max(0, f.deltaLow - dt);
}
function redFlag(why) {
  $('delta').className = 'hidden';
  game.flag = { type: 'red', t: game.raceTime }; game.phase = 'red'; game.redT = 4;
  if (sc) { scene.remove(scObj.group); sc = null; }
  radio('RED FLAG: ' + why + '. Session suspended, back to the grid.', 'bad', 8); flagBanner('RED FLAG', 'red');
}
function restartFromRed() {
  const Tr = game.T, order = standings().filter(c => !c.dnf), L = Math.max(0, order[0].maxDone);
  if (game.laps - L < 1) { for (const c of order) if (!c.finished) { c.finished = true; c.finishTime = game.raceTime; c.finishOrder = ++game.finishCount; } game.phase = 'finished'; showResults(); return; }
  placeGrid(order, Tr);
  const w = weather.average();
  for (const c of order) {
    c.prog += L * Tr.N; c.maxDone = L; c.lapStart = game.raceTime; c.splits = {}; c.lastBucket = Math.floor(c.prog / 25);
    c.v = 0; c.spin = 0; c.pit = null; c.inPitRoad = false; c.pitReq = false; c.drsOpen = false; c.drsArmed = -1;
    c.dmg = { fw: 0, rw: 0, susp: Math.min(c.dmg.susp, 0.5), punct: false, pull: 0 }; c.fwing.visible = c.rwing.visible = true;
    setTyres(c, w > 0.55 ? 'wet' : w > 0.2 ? 'inter' : (SLICK(c.tyre.comp) && c.tyre.comp !== 'soft' ? c.tyre.comp : 'medium'));
  }
  game.flag = null; game.phase = 'lights'; game.lightsT = 0; game.goAt = 5.6 + Math.random() * 1.2; game.drsHoldLap = L + 1;
  $('startLights').classList.remove('hidden'); flagBanner('RESTART', 'green'); setTimeout(() => { if (!game.flag) $('flag').className = 'hidden'; }, 3000);
  radio('Standing restart. ' + (game.laps - L) + ' laps to go. Fresh tyres fitted.', 'info', 6);
}
function incident(why) {
  if (!racing() || game.mp || game.derby) return;
  game.dnfTimes = (game.dnfTimes || []).filter(t => game.raceTime - t < 15); game.dnfTimes.push(game.raceTime);
  if (game.dnfTimes.length >= 3) return deployFlag('red', 'multiple cars crashed');
  if (game.flag) return;
  deployFlag(Math.random() < 0.55 ? 'sc' : 'vsc', why);
}

function qualiPitDecision(c, prevIdx, Tr) {
  if (c.pit || c.pitReq) return;
  const evalAt = (Tr.pit.entry - 150 + Tr.N) % Tr.N;
  if (!crossed(Tr.N, prevIdx, c.idx, evalAt)) return;
  const w = weather.average(), comp = c.tyre.comp, q = game.session !== 'tt';
  let msg = null;
  if (SLICK(comp) && w > 0.32) msg = (q ? 'We know it is quali, but it is raining too hard for slicks. ' : 'Too wet for slicks now. ') + (w > 0.6 ? 'Box, box for full wets.' : 'Box, box for inters.');
  else if (comp === 'inter' && w < 0.12) msg = 'Track is dry enough now. Box for softs, there is time to find.';
  else if (comp === 'wet' && w < 0.45) msg = 'Rain has eased. Box for inters.';
  else if (c.dmg.fw > 0.45 || c.dmg.punct) msg = 'We need to fix the car. Box this lap.';
  if (!msg) return;
  c.pitReq = true; radio(msg + (q ? ' This lap will not count against your flying laps.' : '') + ' (P to stay out)', 'warn', 8);
}

/* ---------------- Laps & sessions ---------------- */
function checkLaps(c, Tr) {
  const done = Math.floor(c.prog / Tr.N), bucket = Math.floor(c.prog / 25);
  if (bucket > c.lastBucket) { c.splits[bucket] = game.raceTime; c.lastBucket = bucket; }
  trackLimits(c);
  if (done <= c.maxDone) return;
  if (done === 0 && !isRace()) { c.lapStart = game.raceTime; c.lapInvalid = false; if (c.isPlayer && game.session === 'tt') ghostLap(0, false); if (c.isPlayer && game.session !== 'tt') radio('Flying lap. Push now.', 'info', 2.5); }
  if (done >= 1) {
    const lt = game.raceTime - c.lapStart, valid = !(c.isPlayer && c.lapInvalid);
    c.lastLap = lt; c.lapTimes.push(lt);
    if (valid && lt < c.bestLap) c.bestLap = lt;
    if (c.isPlayer && game.session === 'tt') { ghostLap(lt, valid); if (valid) ttMedal(lt); }
    c.lapStart = game.raceTime;
    if (isRace() && valid && lt < game.fastest && done >= 1) { game.fastest = lt; if (c.isPlayer && done > 1) say(pickLine(['Purple sector, purple lap! Fastest lap, {n}!', 'That is the fastest lap of the race. Mega, {n}!']), true); if (c.isPlayer && done > 1) radio('Purple! Fastest lap of the race: ' + fmt(lt) + '.', 'good', 4); }
    const notTimed = c.isPlayer && !isRace() && (c.pit || c.outLap);
    if (notTimed) { c.outLap = !!c.pit; c.lapTimes.pop(); if (c.bestLap === lt) c.bestLap = Math.min(Infinity, ...c.lapTimes); flashMsg(c.pit ? 'IN LAP' : 'FLYING LAP', 1.5); c.lapInvalid = false; }
    else if (c.isPlayer) {
      if (valid && game.session === 'tt' && LB_ON && lt <= c.bestLap) {
        if (!lbName()) radio('Set your driver name in the Time Trial menu to go on the global leaderboard.', 'info', 6);
        else { registerVipName(); } addXp(12); if (lbName()) lbSubmit(serKey(Tr.def.id), lt).then(pos => { if (pos) radio('Lap ' + fmt(lt) + ' is P' + pos + ' on the global leaderboard!', pos <= 3 ? 'good' : 'info', 6); });
      }
      if (valid && (!game.record || lt < game.record) && (game.session === 'tt' || !isRace())) { game.record = lt; store.set(bestKey(Tr), String(lt)); flashMsg('NEW RECORD', 2.5, fmt(lt)); }
      else if (!valid) flashMsg('LAP INVALID', 2, fmt(lt) + ' · track limits');
      else if (isRace() && done === game.laps - 1) flashMsg('FINAL LAP', 2, fmt(lt));
      else flashMsg('LAP ' + (done + 1), 1.8, fmt(lt));
      if (!isRace() && game.session !== 'tt') {
        c.timedLaps++;
        if (valid && lt < c.sessBest) c.sessBest = lt;
        if (c.timedLaps >= 2) { radio('Session over for us. ' + (isFinite(c.sessBest) ? 'Best ' + fmt(c.sessBest) + '.' : 'No time set.'), 'info', 4); c.lapInvalid = false; game.sessionEndAt = game.raceTime + 1.2; }
        if (game.mp) mpSendQuali();
      }
      if (isRace()) lapRadio(c, done);
      c.lapInvalid = false;
    }
  }
  c.maxDone = done;
  if (c.isPlayer && isRace() && done === 1 && Tr.drs.length) radio('DRS is now enabled. Within one second at detection.', 'info', 4);
  if (isRace() && done >= game.laps && !c.finished) {
    c.finished = true; c.finishTime = game.raceTime; c.finishOrder = ++game.finishCount;
    if (c.isPlayer) onPlayerFinish();
  }
}
function onPlayerFinish() {
  const p = game.player;
  game.phase = 'finished'; p.autopilot = true; p.pace = 0.8;
  game.resultsAt = game.raceTime + 3.2;
  if (willBeChampion()) {
    flashMsg('WORLD CHAMPION!', 5, (p.finishOrder === 1 ? 'Race win · ' : 'P' + positionOf(p) + ' · ') + fmt(p.finishTime));
    radio(champCall(), 'good', 9);
    game.champ = { t: 0 }; game.resultsAt = game.raceTime + 27; game.season.titleWon = game.season.round;   // once per season (saved with the season)
    return;
  }
  flashMsg(p.finishOrder === 1 ? 'YOU WIN!' : 'FINISHED P' + positionOf(p), 3, fmt(p.finishTime));
  radio(p.finishOrder === 1 ? 'Get in there! That is the win!' : 'Chequered flag. P' + positionOf(p) + '. Good job.', 'good', 6);
}

/* ---------------- World champion: radio call, donuts, then the driver climbs out and celebrates ---------------- */
const CHAMP_CALLS = [
  'MATE, YOU ARE WORLD CHAMPION!!! UNBELIEVABLE!',
  'GET IN THERE MATE, CHAMPION OF THE WORLD!',
  'YOU ARE THE WORLD CHAMPION! WORLD CHAMPION! WHAT A SEASON!',
  'THAT IS IT! YOU HAVE DONE IT! WORLD CHAMPION!',
  'GET IN THERE!!! YOU ARE A WORLD CHAMPION, MATE! A WORLD CHAMPION!',
  'WORLD CHAMPION! WORLD CHAMPION! I CANNOT BELIEVE IT, MATE!',
  'Mate... you are the champion of the world. Take it all in. WORLD CHAMPION!',
  'YESSS! THE TITLE IS YOURS! CHAMPION OF THE WORLD!',
  'WHAT A DRIVE, WHAT A YEAR! YOU ARE WORLD CHAMPION, MATE!',
  'SIMPLY LOVELY! WORLD CHAMPION! The whole team is going mad here!',
  'YOU ABSOLUTE LEGEND! WORLD CHAMPION! GET IN THERE!',
  'THE CHAMPIONSHIP IS YOURS! WORLD CHAMPION! UNREAL, MATE, UNREAL!',
  'From the whole team: thank you. YOU ARE WORLD CHAMPION!',
  'GET IN!!! THAT IS THE WORLD CHAMPIONSHIP, MATE! YOU DID IT!',
  'WORLD CHAMPION! Do some donuts, you have earned it!',
  'NUMBER ONE! NUMBER ONE! YOU ARE THE WORLD CHAMPION!',
  'THEY WILL REMEMBER THIS ONE FOREVER! WORLD CHAMPION, MATE!',
  'Get in there, get in there, GET IN THERE! WORLD CHAMPION!',
  'CHAMPION OF THE WORLD! WE ARE CHAMPIONS OF THE WORLD!',
  'I am lost for words, mate. WORLD CHAMPION. UNBELIEVABLE!',
];
function champCall() {
  // never the same call twice in a row
  let k = Math.floor(Math.random() * CHAMP_CALLS.length); const last = +(store.get('apexgp-champcall') ?? -1);
  if (k === last) k = (k + 1 + Math.floor(Math.random() * (CHAMP_CALLS.length - 1))) % CHAMP_CALLS.length;
  store.set('apexgp-champcall', String(k)); return CHAMP_CALLS[k];
}
/* would the points after this race make you champion, with nobody able to catch you in the rounds left? */
function willBeChampion() {
  const s = game.season; if (!champMode() || !s || game.mp) return false;
  if (s.titleWon !== undefined && s.titleWon !== s.round) return false;   // already celebrated the title earlier this season
  const pts = Object.assign({}, s.pts);
  standings().forEach((c, k) => { pts[c.code] = (pts[c.code] || 0) + (!c.dnf && POINTS[k] ? POINTS[k] : 0); });
  const left = calIdx().length - (s.round + 1), tab = Object.entries(pts).sort((a, b) => b[1] - a[1]);
  return tab[0][0] === 'YOU' && tab[0][1] - (tab[1] ? tab[1][1] : 0) > left * POINTS[0];
}
function makeDriverFigure(suit, helmet) {
  const g = new THREE.Group(), m = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
  const suitM = m(suit), dark = m('#16181d'), box = (w, h, d, mat, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); o.castShadow = true; return o; };
  g.add(box(0.42, 0.55, 0.24, suitM, 0, 1.12, 0));                                  // torso
  g.add(box(0.4, 0.12, 0.25, dark, 0, 0.86, 0));                                    // belt
  const leg = x => { const p = new THREE.Group(); p.position.set(x, 0.85, 0); p.add(box(0.16, 0.8, 0.18, suitM, 0, -0.4, 0), box(0.18, 0.1, 0.28, dark, 0, -0.8, 0.04)); g.add(p); return p; };
  const arm = x => { const p = new THREE.Group(); p.position.set(x, 1.36, 0); p.add(box(0.13, 0.62, 0.14, suitM, 0, -0.3, 0), box(0.15, 0.14, 0.15, dark, 0, -0.64, 0)); g.add(p); return p; };
  const head = new THREE.Group(); head.position.set(0, 1.55, 0);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), new THREE.MeshPhysicalMaterial({ color: helmet, roughness: 0.2, clearcoat: 1 })));
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.162, 20, 8, -0.9, 1.8, 1.2, 0.55), new THREE.MeshStandardMaterial({ color: '#0b0d12', roughness: 0.05, metalness: 0.8 })); visor.rotation.y = 0; head.add(visor);
  g.add(head);
  g.userData = { armL: arm(0.28), armR: arm(-0.28), legL: leg(0.1), legR: leg(-0.1), head };
  return g;
}
function updateChamp(dt) {
  const C = game.champ, p = game.player, Tr = game.T; if (!C || !p) return;
  C.t += dt; const t = C.t;
  if (t < 4) { p.pace = 0.55; return; }                                    // a few seconds of cool-down
  if (!C.pull) {
    // pull over to the side with more room, slowing down
    const roomL = Tr.limL[p.idx] - W, roomR = Tr.limR[p.idx] - W, sd = roomL > roomR ? 1 : -1, room = Math.max(roomL, roomR);
    C.pull = { lat0: p.lat, lat1: room > 7 ? sd * (W + Math.min(room - 5, 10)) : sd * (W - 3), v0: Math.max(Math.abs(p.v), 15), k: p.idx, f: 0, T: 2.5 };
    p.celebrate = true; p.autopilot = true; C.cam = true; C.ang = p.h + Math.PI * 0.8;
  }
  const P = C.pull;
  if (t < 4 + P.T) {
    const u = (t - 4) / P.T, v = P.v0 + (8 - P.v0) * u; P.f += v * dt / DS;
    while (P.f >= 1) { P.f -= 1; P.k = (P.k + 1) % Tr.N; }
    const i = P.k, lat = P.lat0 + (P.lat1 - P.lat0) * smooth(0, 1, u);
    p.x = Tr.px[i] + Tr.nx[i] * lat + Tr.tx[i] * P.f * DS; p.z = Tr.pz[i] + Tr.nz[i] * lat + Tr.tz[i] * P.f * DS;
    p.h = Math.atan2(Tr.tx[i], Tr.tz[i]) - Math.sign(P.lat1 - P.lat0) * 0.15 * Math.sin(Math.PI * u); p.v = v; p.slip = 0; p.steer = 0;
    p.inp = { throttle: 0.2, brake: 0.3, steer: 0 }; p.idx = i; p.lat = lat;
    return;
  }
  const fx = () => Math.sin(p.h), fz = () => Math.cos(p.h);
  if (!C.pivot) C.pivot = [p.x + fx() * 1.4, p.z + fz() * 1.4];
  const tD = t - 4 - P.T;
  if (tD < 8) {
    // donuts: the front stays put, the rear swings round in a cloud of smoke
    const w = 3.4 * Math.min(1, tD / 1.2) * (tD > 7 ? (8 - tD) : 1);
    p.h += w * dt; p.x = C.pivot[0] - fx() * 1.4; p.z = C.pivot[1] - fz() * 1.4;
    p.v = 28 * Math.min(1, tD / 0.6); p.steer = 1; p.slip = 0.6; p.inp = { throttle: 1, brake: 0, steer: 1 };
    const ey = p.group.position.y, lx = Math.cos(p.h), lz = -Math.sin(p.h);
    for (const [sd, k] of [[1, 0], [-1, 1]]) {
      const x = p.x + lx * sd * 0.83 + fx() * AXLE_R, z = p.z + lz * sd * 0.83 + fz() * AXLE_R;
      skids.mark('champ' + k, x, z, fx(), fz(), 0.7, ey);
      if (Math.random() < dt * 70) smoke.spawn(x, ey + 0.3, z, (Math.random() - 0.5) * 3 - lx * sd * 2, 0.8 + Math.random() * 1.5, (Math.random() - 0.5) * 3 - lz * sd * 2, 1.8 + Math.random() * 1.2, 1.2, 7, 0.45, SMOKE, 0.9);
    }
  } else {
    skids.lift('champ0'); skids.lift('champ1');
    p.v = 0; p.steer = 0; p.slip = 0; p.inp = { throttle: 0, brake: 0, steer: 0 };
  }
  p.idx = locate(Tr, p.x, p.z, p.idx); p.lat = (p.x - Tr.px[p.idx]) * Tr.nx[p.idx] + (p.z - Tr.pz[p.idx]) * Tr.nz[p.idx];
  // the driver climbs out and celebrates on the car
  const tO = tD - 9.5; if (tO < 0) return;
  if (!C.fig) {
    C.fig = makeDriverFigure(p.color || '#ffcc00', '#ffffff'); p.group.add(C.fig);
    if (p.helmet) p.helmet.visible = false; C.stand = p.closed ? 1.2 : 0.55;
    radio(['Go on, get out and celebrate! You have earned it!', 'Enjoy this, mate. Enjoy every second.', 'Look at the fans, mate! They are going mad!'][Math.floor(Math.random() * 3)], 'good', 6);
  }
  const F = C.fig, U = F.userData;
  if (tO < 1.4) {
    // climb up out of the cockpit (or the door on closed cars)
    const u = smooth(0, 1, tO / 1.4);
    if (p.closed) F.position.set(1.4 * (1 - u), C.stand * u + 0.4 * Math.sin(Math.PI * u), 0.1);
    else F.position.set(0, -0.6 + (C.stand + 0.6) * u + 0.35 * Math.sin(Math.PI * u), 0.35 + 0.3 * u);
    U.armL.rotation.z = U.armR.rotation.z = 0; F.rotation.y = 0;
  } else {
    // jump up and down, fists pumping, turning to the crowd
    const j = tO - 1.4, hop = Math.abs(Math.sin(j * Math.PI * 1.4));
    F.position.set(p.closed ? 0 : 0, C.stand + hop * 0.75, p.closed ? 0.1 : 0.65);
    F.rotation.y = Math.sin(j * 0.6) * 1.2;
    U.armL.rotation.z = Math.PI - 0.35 + Math.sin(j * 9) * 0.25 * (1 - hop); U.armR.rotation.z = -(Math.PI - 0.35) - Math.sin(j * 9 + 1) * 0.25 * (1 - hop);
    U.legL.rotation.x = U.legR.rotation.x = -hop * 0.5; U.head.rotation.x = -0.2 * hop;
  }
}
function champCamera(dt) {
  const C = game.champ, p = game.player;
  C.ang += dt * (C.fig ? 0.3 : 0.45);
  const r = C.fig ? 6.5 : 11, y = C.fig ? 2.2 : 3.4, gy = p.group.position.y;
  camera.position.set(p.x + Math.sin(C.ang) * r, gy + y, p.z + Math.cos(C.ang) * r);
  camera.lookAt(p.x, gy + (C.fig ? 1.3 : 0.6), p.z); camera.fov = 55; camera.updateProjectionMatrix();
}
function standings() {
  const cars = game.cars.filter(c => c.active);
  return cars.sort((a, b) => {
    if (a.dnf !== b.dnf) return a.dnf ? 1 : -1;
    if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
    if (a.finished) return -1; if (b.finished) return 1;
    return b.prog - a.prog;
  });
}
const positionOf = c => standings().indexOf(c) + 1;

/* ---------------- Race engineer & team orders ---------------- */
let radioQ = [], radioNext = 0;
/* VIP team radio voice: the engineer talks to you by name (the device's own speech voice) */
const voiceOn = () => isVip() && settings.vipVoice !== false && 'speechSynthesis' in window && !sound.muted;
let radioVoice = null, lastSay = 0;
function say(text, force) {
  if (!voiceOn()) return;
  const now = performance.now(); if (!force && now - lastSay < 6000) return; lastSay = now;
  try {
    const ss = window.speechSynthesis;
    if (!radioVoice) { const vs = ss.getVoices(); radioVoice = vs.find(v => /en-GB/i.test(v.lang) && /male|daniel|arthur|oliver|george/i.test(v.name)) || vs.find(v => /en-GB/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null; }
    if (force) ss.cancel();
    const u = new SpeechSynthesisUtterance(text); if (radioVoice) u.voice = radioVoice; u.rate = 1.08; u.pitch = 0.92; u.volume = 1; ss.speak(u);
  } catch (e) { /* no speech */ }
}
const myCallName = () => { const n = (typeof lbName === 'function' && lbName()) || (typeof mpName === 'function' && mpName()) || ''; return n && n !== 'Driver' ? n : 'mate'; };
const pickLine = arr => arr[Math.floor(Math.random() * arr.length)].replace('{n}', myCallName());
function radio(text, kind = 'info', dur = 6, who) {
  if (performance.now() < radioNext && kind !== 'bad' && !who) { if (radioQ.length < 3) radioQ.push([text, kind, dur]); return; }
  showRadio(text, kind, dur, who);
}
function showRadio(text, kind, dur, who) {
  if (!who) radioNext = performance.now() + 1800;
  const box = $('radio'), el = document.createElement('div');
  el.className = 'rmsg ' + kind + (who ? ' me' : ''); el.innerHTML = '<span class="who">' + (who || 'RACE ENGINEER') + '</span>' + text;
  box.prepend(el); while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, dur * 1000);
}
function pumpRadio() { if (radioQ.length && performance.now() >= radioNext) showRadio(...radioQ.shift()); }

/* ---- VIP rally co-driver: reads pace notes for the corners ahead, as a real co-driver does.
   Corners come from the track's curvature: direction, severity (hairpin, then 1 = slowest to 6 = nearly flat),
   "long", "tightens", "into" when the next corner follows straight on, and the distance to the next one. ---- */
const coOn = () => isVip() && settings.coDriver !== false && game.player && game.player.spec && game.player.spec.slide && game.player.spec.slide.awd && !game.derby;
const NUMW = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
function paceNotes(Tr) {
  if (Tr.notes) return Tr.notes;
  const N = Tr.N, DS = Tr.length / N, k = Tr.curv, on = i => Math.abs(k[((i % N) + N) % N]) > 1 / 220;
  // start the scan on a straight so no corner is split across the start
  let s0 = 0; while (s0 < N && on(s0)) s0++;
  const raw = [];
  for (let j = 0; j < N; j++) {
    const i = (s0 + j) % N; if (!on(i)) continue;
    const sg = Math.sign(k[i]); let e = j; while (e + 1 < N && on(s0 + e + 1) && Math.sign(k[(s0 + e + 1) % N]) === sg) e++;
    let mx = 0, at = j; for (let t = j; t <= e; t++) { const a = Math.abs(k[(s0 + t) % N]); if (a > mx) { mx = a; at = t; } }
    const len = (e - j + 1) * DS;
    if (len >= 12 || mx > 1 / 60) raw.push({ a: (s0 + j) % N, j, e, sg, r: 1 / mx, len, tight: at - j > (e - j) * 0.62 && len > 35 });
    j = e;
  }
  const sev = r => r < 17 ? 0 : r < 26 ? 1 : r < 40 ? 2 : r < 60 ? 3 : r < 90 ? 4 : r < 135 ? 5 : r < 220 ? 6 : 7;
  const notes = [];
  for (let n = 0; n < raw.length; n++) {
    const c = raw[n], v = sev(c.r); if (v > 6) continue;
    const dir = c.sg > 0 ? 'left' : 'right', D = c.sg > 0 ? 'L' : 'R';
    let say = v === 0 ? 'hairpin ' + dir : dir + ' ' + NUMW[v], txt = v === 0 ? 'HAIRPIN ' + D : D + v;
    if (c.len > 70 && v > 0) { say += ' long'; txt += ' long'; }
    if (c.tight) { say += ' tightens'; txt += ' tightens'; }
    if (v <= 2 && c.r < 40) { say += ", don't cut"; txt += ' ⚠'; }
    const nx = raw[(n + 1) % raw.length], gap = (((nx.a - (c.a + c.e - c.j)) % N) + N) % N * DS;
    if (raw.length > 1 && sev(nx.r) <= 6) { if (gap < 35) { say += ', into'; txt += ' ›'; } else if (gap >= 80) { const m = gap >= 400 ? Math.round(gap / 100) * 100 : Math.round(gap / 50) * 50; say += ', ' + m; txt += ' · ' + m; } }
    notes.push({ i: c.a, say, txt });
  }
  return (Tr.notes = notes);
}
let coVoice = null, coNext = -1, coLastIdx = -1;
function coSay(text) {
  if (!voiceOn()) return;
  try {
    const ss = window.speechSynthesis;
    if (!coVoice) { const vs = ss.getVoices(); coVoice = vs.find(v => /en-(GB|IE|AU)/i.test(v.lang) && /female|libby|sonia|maisie|karen|moira|serena|fiona/i.test(v.name)) || vs.find(v => /^en/i.test(v.lang) && v !== radioVoice) || null; }
    if (ss.pending) ss.cancel();   // never fall behind the car: drop a note that hasn't been read yet
    const u = new SpeechSynthesisUtterance(text); if (coVoice) u.voice = coVoice; u.rate = 1.3; u.pitch = 1.12; u.volume = 1; ss.speak(u);
  } catch (e) { /* no speech */ }
}
function coDriverTick(p, Tr) {
  if (!coOn() || !(game.phase === 'race' || game.phase === 'run') || (p.pit && p.pit.stage)) { coNext = -1; return; }
  const notes = paceNotes(Tr); if (!notes.length) return;
  const N = Tr.N, DS = Tr.length / N, ahead = i => ((i - p.idx) % N + N) % N;
  // (re)find the next note after a reset, a spin backwards or a long jump
  if (coNext < 0 || Math.abs(((p.idx - coLastIdx + N / 2) % N + N) % N - N / 2) > 60) { coNext = 0; let best = Infinity; notes.forEach((n, q) => { const a = ahead(n.i); if (a > 4 && a < best) { best = a; coNext = q; } }); }
  coLastIdx = p.idx;
  const n = notes[coNext], d = ahead(n.i) * DS, lead = Math.max(40, Math.abs(p.v) * 2.6);
  if (d < lead && d > 0) {
    coSay(n.say); showRadio(n.txt.toUpperCase(), 'info', 2.6, 'CO-DRIVER');
    coNext = (coNext + 1) % notes.length;
  } else if (ahead(n.i) > N - 6) coNext = (coNext + 1) % notes.length;   // already past it
}
function gapTo(a, b) {
  const bk = Math.min(a.lastBucket, b.lastBucket), ta = a.splits[bk], tb = b.splits[bk];
  return ta !== undefined && tb !== undefined ? Math.abs(ta - tb) : null;
}
function lapRadio(p, done) {
  if (done >= game.laps) return;
  const st = standings(), i = st.indexOf(p), ahead = st[i - 1], behind = st[i + 1];
  const parts = ['P' + (i + 1) + '.'];
  if (ahead) { const g = gapTo(p, ahead); if (g !== null) parts.push('Gap to ' + ahead.code + ' ' + g.toFixed(1) + '.'); }
  if (behind) { const g = gapTo(p, behind); if (g !== null) parts.push(behind.code + ' is ' + g.toFixed(1) + ' behind.'); }
  if (done === game.laps - 1) parts.push('Last lap, bring it home.');
  radio(parts.join(' '), 'info', 5);
}
function engineerTick() {
  const p = game.player; if (!(racing() || game.phase === 'run') || p.dnf) return;
  const quali = !isRace();
  const wx = game.wx, t = game.raceTime, g = weather.global(t);
  if (racing() && !game.redWx && weather.average() > 0.93) { game.redWx = true; deployFlag('red', 'too much standing water'); }
  // weather calls
  const nr = weather.nextRain(t);
  if (!wx.forecastSaid && nr - t < 70 && nr - t > 10 && g < 0.05) { wx.forecastSaid = true; radio('Rain expected in about a minute.', 'warn'); }
  if (!wx.raining && g > 0.05) {
    wx.raining = true; wx.level = Math.max(g, 0.3); wx.lastT = t;
    const sr = weather.sectorRain(), worst = sr.indexOf(Math.max(...sr)) + 1;
    radio((quali ? 'Rain is starting to fall, heaviest in sector ' + worst + '. Get a lap in now before it gets worse.' : "It's starting to rain. Heaviest in sector " + worst + '.'), 'warn');
  } else if (wx.raining) {
    if (t - (wx.lastT || 0) < 30) { /* don't nag */ }
    else if (g > wx.level + 0.3) { wx.lastT = t; wx.level = g; const sr = weather.sectorRain(), worst = sr.indexOf(Math.max(...sr)) + 1; radio('Rain is getting heavier, especially in sector ' + worst + '.', 'warn'); }
    else if (g < wx.level - 0.25 && g > 0.04) { wx.lastT = t; wx.level = g; radio('Rain is getting lighter.', 'info'); }
    else if (g < 0.03) { wx.raining = false; wx.level = 0; radio('Rain has stopped. The track will start drying.', 'info'); }
  }
  if (quali) return;
  // tyres
  if (p.tyre.wear > 0.7 && p.wearWarn < 1) { p.wearWarn = 1; radio('Tyres are starting to go off.', 'info'); }
  if (p.tyre.wear > 1.0 && p.wearWarn < 2) { p.wearWarn = 2; radio('Tyres are gone. Expect a lot less grip.', 'warn'); }
  if (SLICK(p.tyre.comp) && weather.wetAt(p.idx) > 0.45 && !p.pitReq && !wx.slickWarn) { wx.slickWarn = true; radio('Careful, very slippery on slicks here.', 'warn'); }
  // compound rule reminder
  const lapsLeft = game.laps - curLap(p);
  if (game.laps >= 5 && lapsLeft === 3 && !wx.ruleSaid && !(p.stints || []).some(s => !SLICK(s)) && new Set(p.stints.filter(SLICK)).size < 2) { wx.ruleSaid = true; radio('Reminder: we must use a second dry compound. We need to box.', 'warn'); }
  teamOrders();
}
function teamOrders() {
  const p = game.player, m = game.mate, to = game.to;
  if (!champMode() || !m || m.dnf || p.dnf || m.pit || p.pit || m.finished || p.finished) return;
  const gap = m.prog - p.prog, close = Math.abs(gap) < 45, lapsLeft = game.laps - curLap(p), t = game.raceTime;
  if (to.issued === 'let') {
    if (m.prog > p.prog + 8) { to.issued = 'done'; radio('Thank you. Good team play.', 'good'); }
    else if (t > to.deadline) { to.issued = 'done'; radio('You ignored a team order. That will be discussed after the race.', 'bad'); }
    return;
  }
  if (to.issued) return;
  if (!close || t < 45) { to.closeT = 0; return; }
  to.closeT = (to.closeT || 0) + 1;
  if (to.closeT < 8 || Math.random() > 0.15) return;
  if (lapsLeft <= 1) { to.issued = 'hold'; radio('Team order: hold position. No racing your teammate.', 'warn'); return; }
  if (gap < 0 && m.lastLap && p.lastLap && m.lastLap < p.lastLap - 0.25) { to.issued = 'let'; to.deadline = t + 50; radio('Team order: ' + m.code + ' is faster. Let them through, please.', 'warn', 8); }
  else if (gap > 0 && m.lastLap && p.lastLap && p.lastLap < m.lastLap - 0.25) { to.issued = 'swap'; m.yieldT = 14; radio('We have told ' + m.code + ' to let you by. Get past on the next straight.', 'good', 7); }
}

/* ---------------- Global time-trial leaderboard (Supabase REST) ---------------- */
const LB_ON = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
// new-style publishable keys (sb_publishable_...) go only in the apikey header; old anon JWTs also as a Bearer token
const lbHeaders = { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json', ...(SUPABASE_ANON_KEY.startsWith('eyJ') ? { Authorization: 'Bearer ' + SUPABASE_ANON_KEY } : {}) };
const lbName = () => (store.get('apexgp-name') || '').trim();
async function lbFetch(trackId, limit = 10) {
  if (!LB_ON) return null;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/best_laps?select=name,time_ms&track=eq.' + encodeURIComponent(trackId) + '&order=time_ms.asc&limit=' + limit, { headers: lbHeaders });
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}
async function lbSubmit(trackId, secs) {
  const name = lbName(); if (!LB_ON || !name) return null;
  const time_ms = Math.round(secs * 1000);
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/laptimes', { method: 'POST', headers: { ...lbHeaders, Prefer: 'return=minimal' }, body: JSON.stringify({ track: trackId, name, time_ms }) });
    if (!r.ok) return null;
    const c = await fetch(SUPABASE_URL + '/rest/v1/best_laps?select=name&track=eq.' + encodeURIComponent(trackId) + '&time_ms=lt.' + time_ms, { headers: { ...lbHeaders, Prefer: 'count=exact' } });
    const range = c.headers.get('content-range') || '', total = parseInt(range.split('/')[1], 10);
    return isFinite(total) ? total + 1 : null;
  } catch (e) { return null; }
}
let lbReq = 0;
async function refreshLeaderboard() {
  const box = $('lbBox'); if (!box) return;
  const show = settings.mode === 'tt'; box.classList.toggle('hidden', !show); if (!show) return;
  if (!LB_ON) { $('lbList').innerHTML = '<small>The global leaderboard is not switched on yet.</small>'; return; }
  const id = serKey(TRACKS[settings.track].id), req = ++lbReq; const DC = dailyOn(); $('lbTitle').textContent = DC ? '★ Daily VIP challenge · ' + TRACKS[DC.track].name + ' · ' + VIP_CARS.find(v => v[0] === DC.car)[1] + (DC.sky ? ' · ' + SKIES.find(v => v[0] === DC.sky)[1] : '') : (TRACKS[settings.track].vip ? '★ VIP leaderboard · ' : 'Global leaderboard · ') + SER.short + ' · ' + TRACKS[settings.track].name;
  $('lbList').innerHTML = '<small>Loading…</small>';
  const rows = await lbFetch(id); if (req !== lbReq) return;
  if (!rows) { $('lbList').innerHTML = '<small>Could not reach the leaderboard.</small>'; return; }
  const me = lbName(), vn = await loadVipNames(); if (req !== lbReq) return;
  $('lbList').innerHTML = rows.length ? '<table class="lb">' + rows.map((r, k) => '<tr' + (r.name === me ? ' class="me"' : '') + '><td>' + (k + 1) + '</td><td' + (vn.has(r.name) || (r.name === me && isVip()) ? ' class="vipn"' : '') + '>' + r.name.replace(/[<>&]/g, '') + '</td><td>' + fmt(r.time_ms / 1000) + '</td></tr>').join('') + '</table>' : '<small>No times yet. Set the first one!</small>';
}

/* ---------------- Online multiplayer ---------------- */
const net = new Net({ url: SUPABASE_URL, key: SUPABASE_ANON_KEY });
let mpOnlineN = 0;
// live count of players with the game open, and what they are doing
const ACT_NAMES = [['online', 'in online races'], ['derby', 'in bus derbies'], ['room', 'in online rooms'], ['search', 'searching for a 1v1'], ['ai', 'in AI races'], ['tt', 'in Time Trial'], ['menu', 'in the menus']];
net.watchOnline((n, list) => {
  mpOnlineN = n; const el = $('onlineNow'); el.classList.toggle('hidden', !n); el.querySelector('b').textContent = n;
  const c = {}; for (const p of list || []) { const a = p.a || 'menu'; c[a] = (c[a] || 0) + 1; }
  $('onlineWhat').textContent = ACT_NAMES.filter(([k]) => c[k]).map(([k, t]) => c[k] + ' ' + t).join(' · ');
});
function myActivity() {
  if (game.state === 'race' && game.player) return game.mp ? (game.derby ? 'derby' : 'online') : settings.mode === 'tt' ? 'tt' : game.derby ? 'derby' : 'ai';
  return mpSearching ? 'search' : net.code ? 'room' : 'menu';
}
setInterval(() => net.setActivity(myActivity()), 2000);
// the engineer calls out places gained and lost
setInterval(() => {
  const p = game.player; if (!p || game.state !== 'race' || !isRace() || game.phase !== 'race' || game.replay || p.finished || game.raceTime < 12) { if (p) p.lastCallPos = undefined; return; }
  const pos = positionOf(p);
  if (p.lastCallPos !== undefined && pos < p.lastCallPos) say(pos === 1 ? pickLine(['You are leading the race, {n}! P1!', "Into the lead! Brilliant, {n}, now bring it home."]) : pickLine(['Nice move, {n}. P' + pos + '.', 'Great overtake. P' + pos + ' now, {n}.', 'Up to P' + pos + '. Keep pushing, {n}.']));
  else if (p.lastCallPos !== undefined && pos > p.lastCallPos && pos - p.lastCallPos === 1) say(pickLine(['Lost a place, P' + pos + '. Stay calm, {n}.', 'P' + pos + '. Get it back, {n}.']));
  p.lastCallPos = pos;
}, 1500);
const carByNet = id => game.cars.find(c => c.netId === id);
const mpName = () => lbName() || 'Driver';
const mpCode3 = n => (n.replace(/[^A-Za-z]/g, '').toUpperCase() + 'XXX').slice(0, 3);
let mpSeq = 0, mpSendT = 0, mpLastInfo = '';
/* random 1v1 lobbies: find one opponent, join a private two-player room, and start automatically */
let mpRandom = false, mpSearching = false, mpAutoT = null;
async function mpRandomLobby() {
  if (mpSearching) { net.cancelMatch(); return; }
  await loadTurn(METERED_APP, METERED_KEY);
  if (!mpName() || mpName() === 'Driver') { mpStatus('Type your driver name in the box above first.'); $('mpName').focus(); $('mpName').classList.add('need'); return; }
  $('mpName').classList.remove('need');
  mpSearching = true; $('mpRandom').textContent = 'Cancel search';
  try {
    for (;;) {
      mpStatus('Searching for an opponent…');
      // tell the player what is happening while nobody else is searching (it only pairs players who search at the same time)
      const t0s = Date.now(); let alone = true;
      const tick = () => {
        if (!alone || !mpSearching) return;
        const s = Math.round((Date.now() - t0s) / 1000), others = Math.max(0, mpOnlineN - 1);
        mpStatus('Searching… ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' · nobody else is searching right now' + (others ? ' (' + others + (others === 1 ? ' other player has' : ' other players have') + ' the game open)' : '') + '. Ask a friend to press "Join random lobby" too: you will be paired as soon as they do.');
      };
      const tickT = setInterval(tick, 1000);
      const m = await net.matchmake(mpName(), n => { alone = n <= 1; if (alone) tick(); else mpStatus('Opponent found, setting up the race…'); });
      clearInterval(tickT);
      if (!m) { mpStatus('Search cancelled.'); break; }
      mpRandom = true;
      await net.join(m.code, mpName(), { lvl: levelOf(myXp()), livery: myLivery(), vip: isVip() ? 1 : 0, vx: myExtras(), num: isVip() ? myNum() : 0, hel: myHelmet(), track: settings.track, laps: settings.laps, rand: 1, lc: myLegClass() });
      const t0 = performance.now();
      while (net.room.length < 2 && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 250));
      if (net.room.length >= 2 && net.room.findIndex(p => p.id === net.id) < 2) { mpLastInfo = ''; renderRoom(); break; }
      await net.leave(); mpRandom = false;   // opponent vanished or the lobby was full: search again
    }
  } catch (e) { await net.leave(); mpRandom = false; mpStatus('Could not connect to the online service (' + (e && e.message || 'error') + '). Check your internet and try again.'); }
  mpSearching = false; $('mpRandom').textContent = 'Join random lobby (1v1)'; renderRoom();
}
function mpRandomCheck() {
  if (mpSearching) return;
  if (!mpRandom || !net.code || game.mp) { clearTimeout(mpAutoT); mpAutoT = null; return; }
  const k = net.room.findIndex(p => p.id === net.id);
  if (k >= 2) { net.leave().then(() => { mpRandom = false; renderRoom(); mpStatus('That lobby was full. Searching again…'); mpRandomLobby(); }); return; }
  const opp = net.room.find(p => p.id !== net.id);
  if (!opp) { clearTimeout(mpAutoT); mpAutoT = null; mpStatus('Your opponent left. Press Leave and search again.'); return; }
  const nm = String(opp.name || 'Driver').replace(/[<>&]/g, '');
  if (net.isHost) {
    mpStatus('Opponent found: ' + nm + '. The race starts in 5 seconds on ' + TRACKS[settings.track].name + '.');
    if (!mpAutoT) mpAutoT = setTimeout(() => { mpAutoT = null; if (mpRandom && net.isHost && net.room.length >= 2 && !game.mp) mpHostStart(); }, 5000);
  } else mpStatus('Opponent found: ' + nm + '. The race starts in a few seconds.');
}
/* VIP lobby chat in online rooms: VIPs type, everyone reads (also shown on the race radio) */
let lcLast = 0;
function lobbyMsg(name, text, vip) {
  const t = text.replace(/[<>&]/g, '').slice(0, 80).trim(); if (!t) return;
  const el = document.getElementById('lcList'); if (!el) return;
  const row = document.createElement('div'); row.innerHTML = '<span class="' + (vip ? 'vipn' : '') + '">' + name.replace(/[<>&]/g, '').slice(0, 16) + ':</span> ' + t;
  el.appendChild(row); while (el.children.length > 40) el.firstChild.remove(); el.scrollTop = el.scrollHeight;
  if (game.state === 'race' && game.mp) radio('★ ' + name.replace(/[<>&]/g, '').slice(0, 16) + ': ' + t, 'info', 5);
}
function lobbySend() {
  const inp = $('lcIn'), t = inp.value.trim(); if (!t || !isVip() || !net.code) return;
  if (performance.now() - lcLast < 1500) return; lcLast = performance.now();
  net.broadcast('lchat', { text: t.slice(0, 80) }); lobbyMsg(mpName(), t, true); inp.value = '';
}
function lobbyUi() { const inp = $('lcIn'); if (!inp) return; inp.disabled = !isVip(); $('lcSend').disabled = !isVip(); inp.placeholder = isVip() ? 'Message the room' : '🔒 Only VIPs can type here'; }
function mpStatus(t) { $('mpStatus').textContent = t || ''; }
function renderRoom() {
  const inRoom = !!net.code;
  $('mpOut').classList.toggle('hidden', inRoom); $('mpIn').classList.toggle('hidden', !inRoom);
  if (!inRoom) return;
  $('mpCodeShow').textContent = mpRandom ? 'RANDOM 1v1' : net.code; lobbyUi();
  const links = net.linkInfo(), host = net.room[0];
  $('mpPlayers').innerHTML = net.room.map((p, k) => '<div class="mpp"><i style="background:' + LIVERIES[p.livery || 0] + '"></i>' + (p.lvl ? '<span class="lvtag' + (p.vip ? ' vip' : '') + '">LV ' + (p.lvl | 0) + '</span> ' : '') + (p.vip ? '<span class="vipn">' : '') + String(p.name || 'Driver').replace(/[<>&]/g, '') + (p.vip ? '</span> <span class="tag vip">VIP</span>' : '') +
    (k === 0 ? ' <span class="tag">HOST</span>' : '') + (p.id === net.id ? ' <span class="tag you">YOU</span>' : ' <span class="tag ' + (links[p.id] ? 'ok' : '') + '">' + (links[p.id] ? 'DIRECT' : 'RELAY') + '</span>') + '</div>').join('');
  const db = $('mpDerby'); if (db) { db.classList.toggle('hidden', !net.isHost || mpRandom || !!game.ocPending); db.textContent = isVip() ? '🚌 Bus Demolition Derby ★: ' + (settings.mpDerby ? 'ON' : 'OFF') : '🔒 Bus Demolition Derby ★ (VIP hosts only)'; db.classList.toggle('primary', !!(settings.mpDerby && isVip())); }
  const extra = host && host.id !== net.id && host.vip ? (host.car ? ' · everyone in the ' + (VIP_CARS.find(v => v[0] === host.car) || ['', host.car])[1] + ' ★' : '') + (host.sky ? ' · ' + (SKIES.find(v => v[0] === host.sky) || ['', host.sky])[1] + ' ★' : '') : '';
  for (const [id, list, key, lab] of [['mpCar', VIP_CARS, 'mpCar', 'Room car'], ['mpSky', SKIES, 'mpSky', 'Room sky']]) { const b = $(id); if (!b) continue; b.classList.toggle('hidden', !net.isHost || mpRandom || !!game.ocPending || !isVip()); b.textContent = lab + ' ★: ' + ((list.find(v => v[0] === (settings[key] || '')) || list[0])[1].replace(/^Off$/, 'Normal')); }
  $('mpHostInfo').textContent = host && host.id !== net.id && host.derby ? 'Host has picked the London Bus Demolition Derby ★ (everyone in a bus, last one running wins)' : host && host.id !== net.id && host.track !== undefined ? 'Host has picked ' + (SERIES[host.series] || SER).name + ' · ' + TRACKS[host.track].name + ' · ' + host.laps + ' laps' + (host.quali ? ' · with qualifying' : '') + extra : (net.isHost ? 'You are the host: pick the track, laps and qualifying, then press Start.' : '');
  refreshStartBtn(); mpRandomCheck();
}
function refreshStartBtn() {
  if (settings.mode !== 'mp') return;
  const b = $('startBtn');
  b.textContent = !net.available ? 'Online needs the Supabase setup' : !net.code ? 'Create or join a room' : net.isHost ? (net.room.length > 1 ? (settings.mpDerby && isVip() && !mpRandom ? 'Start online bus derby (' : 'Start online race (') + net.room.length + ' players)' : 'Start (waiting for players…)') : 'Waiting for the host to start';
  b.disabled = !(net.code && net.isHost);
  // championship race: nobody can start it before the organiser's time; it starts by itself then
  const P = game.ocPending;
  if (P && net.code && !game.mp && Date.now() < P.at) { b.textContent = 'Race starts ' + ocIn(P.at - Date.now()) + ' (' + new Date(P.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ')'; b.disabled = true; }
  else if (P && net.code && net.isHost && net.room.length < 2) b.textContent = 'Starts when a second driver joins';
}
function mpShareInfo() {
  if (!net.code) return;
  const info = JSON.stringify([SER.id, settings.track, settings.laps, myLivery(), mpName(), myExtras(), settings.quali, myNum(), myHelmet(), !!settings.mpDerby, levelOf(myXp()), settings.mpCar || '', settings.mpSky || '']);
  if (info !== mpLastInfo) { mpLastInfo = info; net.setInfo({ car: isVip() ? settings.mpCar || '' : '', sky: isVip() ? settings.mpSky || '' : '', derby: settings.mpDerby && isVip() ? 1 : 0, series: SER.id, track: settings.track, laps: settings.laps, quali: settings.quali === 'on' ? 1 : 0, livery: myLivery(), vip: isVip() ? 1 : 0, vx: myExtras(), num: isVip() ? myNum() : 0, hel: myHelmet(), name: mpName(), lvl: levelOf(myXp()), lc: myLegClass() }); }
}
async function mpEnter(code, fixed = false) {
  await loadTurn(METERED_APP, METERED_KEY);
  if (!mpName() || mpName() === 'Driver') { mpStatus('Type your driver name in the box above first.'); $('mpName').focus(); $('mpName').classList.add('need'); return; }
  $('mpName').classList.remove('need');
  mpStatus(fixed ? 'Joining the championship race lobby…' : code ? 'Joining room ' + code + '…' : 'Creating room…');
  try {
    await net.join(code || newCode(), mpName(), { lvl: levelOf(myXp()), livery: myLivery(), vip: isVip() ? 1 : 0, vx: myExtras(), num: isVip() ? myNum() : 0, hel: myHelmet(), track: settings.track, laps: settings.laps, quali: settings.quali === 'on' ? 1 : 0, series: SER.id, ocPid: ocMe().id, lc: myLegClass() });
    if (code && !fixed) {
      // joining: make sure somebody is actually in that room (a mistyped code would otherwise make a new, empty room)
      const t0 = performance.now();
      while (net.room.length < 2 && performance.now() - t0 < 6000) await new Promise(r => setTimeout(r, 250));
      if (net.room.length < 2) { await net.leave(); renderRoom(); mpStatus('No room with code ' + code + ' was found. Check the code, and that the host still has the room open.'); return; }
    }
    mpLastInfo = ''; mpStatus(fixed ? 'Championship race: ' + game.ocPending.name + ', round ' + (game.ocPending.round + 1) + '. Starts ' + ocWhen(game.ocPending.at) + ' on its own. No early starts.' : code ? '' : 'Room ready. Send the code to your friends.'); renderRoom();
  } catch (e) { await net.leave(); renderRoom(); mpStatus('Could not connect to the online service (' + (e && e.message || 'error') + '). Check your internet and try again.'); }
}
net.on('room', () => renderRoom());
net.on('peerLink', () => renderRoom());
net.on('peerLeft', id => {
  const c = carByNet(id);
  // only say so if their car data has really stopped (it may still be arriving through the relay), and once per race
  const quiet = c && c.snaps && c.snaps.length ? performance.now() - c.snaps[c.snaps.length - 1].tr : 1e9;
  if (c && game.mp && !c.netGone && quiet > 4000) { c.netGone = true; if (!c.lostSaid) { c.lostSaid = true; radio(c.name + ' has lost connection.', 'warn', 4); } }
  renderRoom();
});
net.on('msg', m => {
  if (m.t === 'start' && m.cfg) startMp(m.cfg); else if (m.t === 'qlap') mpQualiLap(m);
  else if (m.t === 'lchat') {   // VIP lobby chat: only messages from players the room says are VIP are shown
    const who = net.room.find(p => p.id === m.from); if (!who || !who.vip) return;
    lobbyMsg(String(who.name || 'Driver'), String(m.text || ''), true);
  }
  else if (m.t === 'chat' && game.mp) { const c = carByNet(m.from), q = QCHAT[m.k | 0]; if (c && q) radio('★ ' + c.name + ': ' + q, 'info', 4); }
  else if (m.t === 'dsq' && game.mp) { const c = carByNet(m.from); if (c && !c.dsq) { c.dsq = m.why || 'driving the wrong way'; c.dnf = true; c.retire = { why: 'dsq', side: c.lat >= 0 ? 1 : -1, dmg: { ...c.dmg } }; radio(c.name + ' has been disqualified for ' + c.dsq + '.', 'warn', 5); } }
  else if (m.t === 'fw' && game.mp) {
    const c = carByNet(m.from); if (!c || c.fwSeen === game.mp.race) return; c.fwSeen = game.mp.race;
    const msg = String(m.msg || '').replace(/[<>&]/g, '').slice(0, 40);
    try { sound.horn(); } catch (e) { /* no sound */ }
    if (m.fw !== false) { game.fwCar = c; fireworks.start(c.x, c.group.position.y, c.z, c.h, m.pos === 1 ? 12 : 8, g => { try { sound.boom(g); } catch (e) { /* no sound */ } }); }
    radio(c.name + (m.pos === 1 ? ' wins!' : ' is on the podium!') + (msg ? ' "' + msg + '"' : (m.fw !== false ? ' VIP fireworks!' : '')), 'good', 6);
  }
});

/* ---------------- Online qualifying: everyone does an out lap + two flying laps on their own track,
   lap times are shared, then the host starts the race with the grid in time order ---------------- */
function startMpQuali(cfg) {
  game.q = { stages: ['Q'], idx: 0, entrants: game.cars.slice(), out: [], results: {}, elim: { Q: 0 }, mp: true };
  for (const c of game.cars) c.qDone = false;
  startSession('Q');
  radio('Online qualifying. Out lap, then two flying laps. Fastest starts on pole!', 'info', 7);
  clearTimeout(game.mpQualiT); game.mpQualiT = null;
  // the host closes qualifying once everyone is done, or after a time limit if someone is stuck or gone
  if (net.isHost) game.mpQualiT = setTimeout(() => mpQualiFinish(cfg), (game.lapEst * 4.5 + 60) * 1000);
}
// online qualifying keeps itself moving: the 'done' message is repeated, and whoever is host (also a new host, if the
// old one left) checks if everyone is done and holds the safety time limit
setInterval(() => {
  if (!game.mp || !game.q || !game.q.mp || game.q.closed) return;
  if (game.player && game.player.qDone) mpSendQuali();
  if (net.isHost) { if (!game.mpQualiT) game.mpQualiT = setTimeout(() => mpQualiFinish(game.mp), (game.lapEst * 4.5 + 60) * 1000); mpQualiCheck(); }
}, 2000);
function mpSendQuali() {
  const p = game.player; if (!game.mp || !game.q || !p) return;
  net.broadcast('qlap', { race: game.mp.race, best: isFinite(p.sessBest) ? p.sessBest : null, done: p.timedLaps >= 2 ? 1 : 0 });
  if (p.timedLaps >= 2 && !p.qDone) { p.qDone = true; mpQualiCheck(); }
}
function mpQualiLap(m) {
  if (!game.mp || !game.q || !game.q.mp || m.race !== game.mp.race) return;
  const c = carByNet(m.from); if (!c) return;
  if (m.best) game.q.cur.times[c.code] = m.best;
  if (m.done) c.qDone = true;
  if (!$('qres').classList.contains('hidden')) mpQualiTable();
  mpQualiCheck();
}
function mpQualiCheck() {
  if (!net.isHost || !game.q || !game.q.mp) return;
  if (game.cars.every(c => c.qDone || c.netGone)) mpQualiFinish(game.mp);
}
function mpQualiOrder() {
  const t = Object.assign({}, game.q.cur.times, { YOU: game.player.sessBest });
  return game.cars.slice().sort((a, b) => (isFinite(t[a.code]) ? t[a.code] : 1e9) - (isFinite(t[b.code]) ? t[b.code] : 1e9) || game.mp.grid.indexOf(a.netId) - game.mp.grid.indexOf(b.netId));
}
function mpQualiTable() {
  const ent = mpQualiOrder(), t = Object.assign({}, game.q.cur.times, { YOU: game.player.sessBest });
  game.q.results.Q = ent.map(c => ({ c, t: t[c.code] }));
  showQualiResults('Q', ent, 0);
  const waiting = game.cars.filter(c => !c.qDone && !c.netGone).length;
  $('qNext').textContent = waiting ? 'Waiting for ' + waiting + ' more driver' + (waiting > 1 ? 's' : '') + '…' : 'Starting the race…';
  $('qNext').disabled = true;
}
function mpQualiFinish(cfg) {
  if (!game.q || !game.q.mp || game.q.closed || !net.isHost || !game.mp || game.mp.race !== cfg.race) return;
  game.q.closed = true; clearTimeout(game.mpQualiT); game.mpQualiT = null;
  const grid = mpQualiOrder().map(c => c.netId);
  const race = Object.assign({}, cfg, { quali: false, grid, goAt: 5.6 + Math.random() * 1.4, race: Date.now() });
  setTimeout(() => { net.broadcast('start', { cfg: race }); startMp(race); }, 3000);   // a moment to see the final order
  setTimeout(() => net.broadcast('start', { cfg: race }), 4200); setTimeout(() => net.broadcast('start', { cfg: race }), 6500);
}
net.on('data', (id, d) => {
  if (!d || d.k !== 's') return;
  const c = carByNet(id); if (!c || !game.mp) return;
  if (c.lastSeq !== undefined && d.n <= c.lastSeq && c.lastSeq - d.n < 1000) return; // late, out-of-order packet
  const now = performance.now(); c.lastSeq = d.n; d.tr = now;
  if (d.t !== undefined) {
    // sender clock -> our clock: the smallest (arrival - sent) seen is the best estimate (least-delayed packet);
    // it creeps up slowly so a clock drift or a route change is followed
    const off = now - d.t;
    if (c.netOff === undefined || off < c.netOff) c.netOff = off; else c.netOff += (off - c.netOff) * 0.004;
    c.netJit = (c.netJit || 20) * 0.95 + Math.abs(off - c.netOff) * 0.05;
    const last = c.snaps[c.snaps.length - 1];
    if (last && last.t !== undefined && d.t > last.t) c.netInt = (c.netInt || 60) * 0.9 + (d.t - last.t) * 0.1;
  }
  // insert in sender-time order (packets can arrive out of order)
  let k = c.snaps.length; while (k > 0 && c.snaps[k - 1].t > d.t) k--;
  c.snaps.splice(k, 0, d); if (c.snaps.length > 60) c.snaps.shift();
  if (d.q && game.q && game.q.mp && game.q.cur && d.q.r === game.mp.race) { if (d.q.b) game.q.cur.times[c.code] = d.q.b; if (d.q.d && !c.qDone) { c.qDone = true; if (!$('qres').classList.contains('hidden')) mpQualiTable(); } mpQualiCheck(); }
  if ((c.netGone || c.dnf) && !c.dsq && !c.wrecked) { c.netGone = false; c.dnf = false; c.retire = null; c.group.visible = true; }
});
function mpHostStart() {
  if (!net.isHost) return;
  if (game.ocPending && Date.now() < game.ocPending.at) return;   // championship races start on time, not early
  const players = (mpRandom ? net.room.slice(0, 2) : net.room).map(p => ({ id: p.id, name: String(p.name || 'Driver').slice(0, 16), livery: p.livery || 0, vx: p.vx || null, vip: !!p.vip, num: p.num || 0, hel: p.hel ?? -1, ocPid: p.ocPid || null, lc: p.lc || '' }));
  const grid = players.map(p => p.id).sort(() => Math.random() - 0.5);
  const derby = !!settings.mpDerby && isVip() && !mpRandom && !game.ocPending, derbyT = TRACKS.findIndex(t => t.id === 'derbyarena');
  const roomCar = !derby && isVip() && VIP_CARS.some(v => v[0] && v[0] === settings.mpCar) ? settings.mpCar : '', roomSky = isVip() && SKIES.some(v => v[0] && v[0] === settings.mpSky) ? settings.mpSky : '';
  const cfg = { host: net.id, car: roomCar, sky: roomSky, series: derby ? 'bus' : SER.id, track: derby ? derbyT : settings.track, laps: derby ? 999 : settings.laps, derby, players, grid, goAt: 5.6 + Math.random() * 1.4, race: Date.now(), quali: settings.quali === 'on' && !derby, oc: game.ocPending ? { id: game.ocPending.id, round: game.ocPending.round } : null };
  net.broadcast('start', { cfg }); startMp(cfg);
  setTimeout(() => net.broadcast('start', { cfg }), 1200); setTimeout(() => net.broadcast('start', { cfg }), 3500);
}
function startMp(cfg) {
  if (!cfg.players.some(p => p.id === net.id)) return;
  if (cfg.derby || cfg.car || cfg.sky) {   // VIP modes (derby, room car, room sky) need a VIP host; anyone can then race them
    const hostId = cfg.host || (net.room[0] && net.room[0].id), hp = cfg.players.find(p => p.id === hostId) || (net.room[0] || {});
    if (hostId === net.id ? !isVip() : !hp.vip) { mpStatus('The bus derby needs a VIP host.'); return; }
  }
  if (game.mp && game.mp.race === cfg.race) return; // already racing this one (repeat of the start message)
  if (cfg.series && cfg.series !== SER.id) { settings.series = cfg.series; applySeries(cfg.series); }
  settings.track = cfg.track;
  withLoading(() => {
    hideAllOverlays(); game.paused = false;
    game.mp = cfg;   // set first: the track is built with the room's sky
    const Tr = game.T = buildTrack(cfg.track); game.laps = cfg.laps; game.skill = 50; game.season = null; game.q = null; $('qchat').classList.toggle('hidden', !isVip());
    TEAM_MAP = shuffleTeams();
    clearCars();
    cfg.players.forEach((pl, k) => {
      const mine0 = pl.id === net.id, pp = paintOk(mine0 ? myPaint() : pl.vx && pl.vx.paint);
      const lv = LIVERIES[pl.livery] ? pl.livery : 0, colr = pp ? pp.c1 : LIVERIES[lv], acc = pp ? pp.c2 : accentFor(lv), mine = mine0;
      const mcls = cfg.car && CLASSES[cfg.car] ? cfg.car : SER.classes ? (SER.classes.includes(mine0 ? myLegClass() : pl.lc) ? (mine0 ? myLegClass() : pl.lc) : 'gt3') : SER.multiClass ? 'hyper' : SER.cls;   // a VIP host can put the whole room in any car
      const c = Object.assign(makeCar({ color: colr, accent: acc, helmet: '#ffffff', number: pl.num || k + 1, compound: 'medium', model: CLASSES[mcls].model, livery: VIP_LIV[lv] && VIP_LIV[lv].pat && !pp ? { p: VIP_LIV[lv].pat, c2: VIP_LIV[lv].c2, c3: VIP_LIV[lv].c3 } : { p: PATS[(pl.livery * 5) % PATS.length], c2: acc, c3: '#ffffff' } }), { cls: mcls, spec: CLASSES[mcls] },
        { name: pl.name, code: mpCode3(pl.name), team: mine ? 'Your Team' : 'Online', color: colr, isPlayer: mine, remote: !mine, netId: pl.id, pace: 1,
          teamIdx: mine ? TEAMS.length : k % TEAMS.length, per: personaOf(''), snaps: [], lastSeq: undefined, ocPid: pl.ocPid || null });
      if (pp) applyPaint(c, pp); else vipFinish(c, lv); vipExtras(c, mine ? myExtras() : pl.vx); helmetDesign(c, mine ? myHelmet() : (pl.hel ?? -1)); c.vip = mine ? isVip() : !!pl.vip;
      if (c.vip && !mine) c.group.add(makeCrown());   // VIP crown over other VIP players' cars
      mergeCarStatic(c); if (!mine) addLodProxy(c); game.cars.push(c); if (mine) { game.player = c; addLiveMirrors(c, mirrorRT.texture); c.hasMirrors = true; }
    });
    game.mate = null;
    for (const c of game.cars) { resetState(c); c.stints = []; scene.add(c.group); }
    game.player.steering.visible = true;
    game.seed = 99; game.lapEst = estimateLap(Tr, aiPace(50), null, 1, CLASSES[SER.cls]); game.record = recordFor(Tr); game.fastest = Infinity; game.wxMode = 'dry';
    $('menu').classList.add('hidden'); $('results').classList.add('hidden'); $('pause').classList.add('hidden'); $('hud').classList.remove('hidden');
    buildMinimap(Tr); audio.init();
    game.grid = cfg.grid.map(carByNet).filter(Boolean);
    game.session = 'race-prep'; weather.setup(Tr, cfg.sky === 'storm' ? 'wet' : 'dry', game.lapEst * game.laps, 99); game.wxMode = cfg.sky === 'storm' ? 'wet' : 'dry';
    game.stratOpts = [{ name: 'Mediums', stints: [['medium', 0]] }]; game.stratPick = 0;
    if (cfg.quali) { startMpQuali(cfg); return; }
    startRace(); game.goAt = cfg.goAt;
    $('radio').innerHTML = '';
    if (!cfg.derby) radio('Online race at ' + Tr.def.name + ', ' + game.laps + ' laps, ' + game.cars.length + ' drivers. You start P' + (game.grid.indexOf(game.player) + 1) + '.', 'info', 7);
  });
}
/* remote cars: drawn a little in the past, between the two updates around that moment, timed by the SENDER's clock
   (so network jitter doesn't make them surge and stall). The delay adapts to how often updates arrive and how
   jittery they are; positions follow smooth curves using each update's velocity; and if a late update shows the
   car somewhere slightly different, it is eased across rather than snapped. */
function remoteStep(c, Tr, dt) {
  const S = c.snaps; if (!S.length) return;
  const now = performance.now(), off = c.netOff ?? 0;
  const delay = clamp((c.netInt || 60) * 1.7 + (c.netJit || 20) * 2.5 + 30, 90, 500);
  const rt = now - off - delay;                       // the moment to show, on the sender's clock
  while (S.length > 2 && S[1].t <= rt) S.shift();
  const a = S[0], b = S[1];
  let x, z, h, vh, v, prog, lat, src;
  if (b && rt >= a.t && rt <= b.t) {
    const T = Math.max(1, b.t - a.t), f = (rt - a.t) / T, Ts = T / 1000;
    // cubic Hermite between the two positions, using each one's velocity as the tangent
    const avx = Math.sin(a.vh) * a.v * Ts, avz = Math.cos(a.vh) * a.v * Ts, bvx = Math.sin(b.vh) * b.v * Ts, bvz = Math.cos(b.vh) * b.v * Ts;
    const f2 = f * f, f3 = f2 * f, h00 = 2 * f3 - 3 * f2 + 1, h10 = f3 - 2 * f2 + f, h01 = -2 * f3 + 3 * f2, h11 = f3 - f2;
    const curve = Math.hypot(b.x - a.x, b.z - a.z) < 60; // a teleport (pit, reset) is not a curve
    x = curve ? h00 * a.x + h10 * avx + h01 * b.x + h11 * bvx : a.x + (b.x - a.x) * f;
    z = curve ? h00 * a.z + h10 * avz + h01 * b.z + h11 * bvz : a.z + (b.z - a.z) * f;
    h = a.h + angDiff(b.h, a.h) * f; vh = a.vh + angDiff(b.vh, a.vh) * f;
    v = a.v + (b.v - a.v) * f; prog = a.prog + (b.prog - a.prog) * f; lat = a.lat + (b.lat - a.lat) * f; src = f < 0.5 ? a : b;
  } else {
    // ran out of updates: carry on along the last known path for a moment
    src = S[S.length - 1]; const ex = clamp((rt - src.t) / 1000, 0, 0.35);
    x = src.x + Math.sin(src.vh) * src.v * ex; z = src.z + Math.cos(src.vh) * src.v * ex; h = src.h + (src.yr || 0) * ex; vh = src.vh; v = src.v; prog = src.prog + src.v * ex / DS; lat = src.lat;
  }
  // soft correction: ease towards the computed spot unless it is far off (then jump)
  const err = Math.hypot(x - c.x, z - c.z), k = 1 - Math.exp(-(dt || 0.016) * 18);
  if (!c.netSeen || err > 12) { c.x = x; c.z = z; c.h = h; c.netSeen = true; }
  else { c.x += (x - c.x) * k; c.z += (z - c.z) * k; c.h += angDiff(h, c.h) * k; }
  Object.assign(c, { vh, v, lat, steer: src.st });
  c.prog = Math.max(c.prog, Math.round(prog)); c.idx = ((Math.round(prog) % Tr.N) + Tr.N) % Tr.N;
  c.netPit = !!src.pit; c.inp = { throttle: src.thr, brake: src.br, steer: src.st };
  if (src.cmp && c.tyre && c.tyre.comp !== src.cmp) setTyres(c, src.cmp);
  if (game.derby && S[S.length - 1].hp !== undefined) { const hp = S[S.length - 1].hp; if (hp < (c.hp ?? 100) - 2) c.hitT = 1; c.hp = hp; if (hp <= 0 && !c.dnf && racing()) derbyWreck(c); }
  // silent for a while: hide the car (it comes back as soon as data arrives again); only after a long gap is it out
  const quiet = now - S[S.length - 1].tr;
  c.group.visible = quiet < 4000;
  if (quiet > 45000 && !c.dnf) { c.dnf = true; c.retire = 'connection lost'; }
}
setInterval(() => { if (game.mp && game.state === 'race') mpSend(); }, 1000 / 20);
function mpSend() {
  const p = game.player; if (!p) return;
  net.sendFast({ k: 's', n: ++mpSeq, t: Math.round(performance.now()), yr: +((p.r || 0)).toFixed(3), x: +p.x.toFixed(2), z: +p.z.toFixed(2), h: +p.h.toFixed(3), vh: +p.vh.toFixed(3), v: +p.v.toFixed(2), prog: +p.prog.toFixed(1), lat: +p.lat.toFixed(2),
    st: +p.steer.toFixed(2), thr: p.inp.throttle, br: p.inp.brake, pit: !!p.pit, cmp: p.tyre && p.tyre.comp, hp: game.derby ? Math.round(p.hp ?? 100) : undefined,
    q: game.q && game.q.mp ? { b: isFinite(p.sessBest) ? +p.sessBest.toFixed(3) : null, d: p.qDone ? 1 : 0, r: game.mp.race } : undefined });   // qualifying state rides along with every car update
}

/* ---------------- Talk to the race engineer (R, then 1-8) ---------------- */
const ENG = [
  { q: 'How are my tyres?', a: engTyres },
  { q: 'What are the gaps?', a: engGaps },
  { q: "What's the weather doing?", a: engWeather },
  { q: 'How is my pace?', a: engPace },
  { q: 'Tell me about the car behind', a: engBehind },
  { q: 'Change mode (Save / Standard / Push)', a: engMode },
  { q: 'Box this lap / stay out', a: engBox },
  { q: 'Ask my teammate to let me by', a: engMate },
  { q: 'Next tyres', a: engTyreChoice },
];
function engMenu(open) {
  const el = $('engMenu'), show = open === undefined ? el.classList.contains('hidden') : open;
  if (show && !(game.state === 'race' && game.player && game.phase !== 'idle')) return;
  if (show) el.innerHTML = '<div class="eh">TEAM RADIO <small>press a number</small></div>' + ENG.map((o, k) => '<button data-k="' + k + '"><kbd>' + (k + 1) + '</kbd>' + (o.a === engTyreChoice ? 'Next tyres: ' + (game.player.tyreChoice ? COMP[game.player.tyreChoice].name : 'team choice') + ' <small>(press again to change)</small>' : o.q.replace('(Save / Standard / Push)', '(now ' + MODES[game.mode ?? 1].name + ')')) + '</button>').join('');
  el.classList.toggle('hidden', !show);
}
function engAsk(k) {
  const o = ENG[k]; if (!o) return;
  if (o.a === engTyreChoice) { const r = o.a(); engMenu(true); radio(r[0], r[1], 4); return; }
  engMenu(false);
  radio(o.q.replace(' (Save / Standard / Push)', ''), 'info', 4, 'YOU');
  setTimeout(() => { const r = o.a(); if (r) radio(r[0], r[1] || 'info', 7); }, 900 + Math.random() * 700);
}
const inRace = () => racing() && game.player && !game.player.dnf;
function engTyres() {
  const p = game.player, w = p.tyre.wear, name = COMP[p.tyre.comp].name + 's';
  if (!isRace()) return ['Tyres are fine for this session. Just push.'];
  const laps = Math.max(0.5, curLap(p) - (p.tyreLap || 1) + 1), perLap = w / laps, left = perLap > 0.005 ? Math.max(0, Math.floor((1 - w) / perLap)) : 99;
  const pct = Math.round(w * 100);
  if (w > 1) return [name + ' are finished, ' + pct + '% worn. We need to box.', 'warn'];
  return [name + ' at ' + pct + '% wear. ' + (left > game.laps - curLap(p) ? 'They will make it to the end.' : 'Good for about ' + left + ' more lap' + (left === 1 ? '' : 's') + '.'), w > 0.7 ? 'warn' : 'info'];
}
function engGaps() {
  if (!inRace()) return ['No gaps to give you in this session. Focus on your lap.'];
  const p = game.player, st = standings(), i = st.indexOf(p), a = st[i - 1], b = st[i + 1], parts = ['You are P' + (i + 1) + ' of ' + st.length + '.'];
  if (a) { const g = gapTo(p, a); parts.push(a.code + ' ahead' + (g !== null ? ' by ' + g.toFixed(1) + 's' : '') + '.'); } else parts.push('You are leading!');
  if (b) { const g = gapTo(p, b); parts.push(b.code + ' behind' + (g !== null ? ' by ' + g.toFixed(1) + 's' : '') + '.'); }
  return [parts.join(' ')];
}
function engWeather() {
  const t = game.raceTime, g = weather.global(t), nr = weather.nextRain(t), avg = weather.average();
  if (g > 0.05) return [(g > 0.6 ? 'Heavy rain' : g > 0.3 ? 'Steady rain' : 'Light rain') + ' right now. Track is ' + Math.round(avg * 100) + '% wet.' + (SLICK(game.player.tyre.comp) && avg > 0.3 ? ' Consider boxing for inters.' : ''), 'warn'];
  if (nr - t < 120) return ['Rain expected in about ' + Math.max(10, Math.round((nr - t) / 10) * 10) + ' seconds.', 'warn'];
  if (avg > 0.1) return ['No rain, track is drying. ' + Math.round(avg * 100) + '% wet now.'];
  return ['Dry, and the radar looks clear for now.'];
}
function engPace() {
  const p = game.player; if (!p.lastLap) return ['Complete a lap and I will tell you.'];
  let best = null; for (const c of game.cars) if (c !== p && c.active && !c.dnf && c.lastLap && (!best || c.lastLap < best.lastLap)) best = c;
  if (!best) return ['Your last lap was ' + fmt(p.lastLap) + '.'];
  const d = p.lastLap - best.lastLap;
  return [d <= 0 ? 'You are the fastest car on track! Last lap ' + fmt(p.lastLap) + '.' : 'Last lap ' + fmt(p.lastLap) + '. Fastest is ' + best.code + ', ' + d.toFixed(2) + 's quicker.', d <= 0 ? 'good' : 'info'];
}
function engBehind() {
  if (!inRace()) return ['Nobody racing you in this session.'];
  const p = game.player, st = standings(), b = st[st.indexOf(p) + 1];
  if (!b) return ['Nobody behind you. You are last.'];
  const g = gapTo(p, b), faster = b.lastLap && p.lastLap && b.lastLap < p.lastLap - 0.1, per = b.per || personaOf(b.code);
  const style = per.agg > 0.85 ? ' Very aggressive, expect a late lunge.' : per.def > 0.85 ? ' Smart racer, will wait for your mistake.' : per.cons < 0.75 ? ' Can make mistakes under pressure.' : '';
  return [b.code + (g !== null ? ', ' + g.toFixed(1) + 's behind' : '') + ' on ' + Math.round(b.tyre.wear * 100) + '% worn ' + COMP[b.tyre.comp].name + 's. ' + (faster ? 'They are faster than you.' : 'You are quicker.') + style, faster ? 'warn' : 'info'];
}
function engMode() {
  game.mode = ((game.mode ?? 1) + 1) % 3; const m = MODES[game.mode];
  return [{ SAVE: 'Copy, tyre save mode. Less pace, much less wear.', STANDARD: 'Copy, standard mode.', PUSH: 'Copy, push mode! More pace, but the tyres will go off faster.' }[m.name], m.name === 'PUSH' ? 'good' : 'info'];
}
function engBox() {
  const p = game.player;
  if (!(racing() || game.phase === 'run') || p.pit) return ['Not now.'];
  p.pitReq = !p.pitReq; return [p.pitReq ? 'Copy, box this lap. ' + COMP[nextCompound(p)].name + 's ready.' : 'Copy, staying out.'];
}
const TYRE_CYCLE = [null, 'soft', 'medium', 'hard', 'inter', 'wet'];
function engTyreChoice() {
  const p = game.player, k = (TYRE_CYCLE.indexOf(p.tyreChoice || null) + 1) % TYRE_CYCLE.length;
  p.tyreChoice = TYRE_CYCLE[k];
  return [p.tyreChoice ? 'Copy, ' + COMP[p.tyreChoice].name + 's ready for the next stop.' + (p.pitReq ? '' : ' Press 7 or P to box.') : 'Copy, we will choose the tyres for you.', 'info'];
}
function engMate() {
  const p = game.player, m = game.mate;
  if (!inRace() || !m || m.dnf || settings.mode === 'tt') return ['You do not have a teammate on track.'];
  if (m.prog < p.prog) return ['You are already ahead of ' + m.code + '.'];
  if (m.prog - p.prog > 60) return ['You need to be closer to ' + m.code + ' first.'];
  if (!p.lastLap || !m.lastLap || p.lastLap < m.lastLap + 0.3) { m.yieldT = 14; return ['OK, we have told ' + m.code + ' to let you by.', 'good']; }
  return ['Negative. ' + m.code + ' is faster than you. Hold position.', 'warn'];
}

/* ---------------- Effects ---------------- */
const tmpC = new THREE.Color();
const SNOWC = new THREE.Color('#f4f8fb'), DERBY_SMOKE = new THREE.Color('#3a3a3a');
const FLAME = new THREE.Color(3, 1.3, 0.35), FLAME2 = new THREE.Color(0.7, 1.1, 3);
const SMOKE = new THREE.Color('#e9e9ea'), DUST = new THREE.Color('#c9b48a'), GRASS = new THREE.Color('#6b7a3a'), SPARK = new THREE.Color(3, 1.6, 0.5), SPRAY = new THREE.Color('#c5ccd4');
function carEffects(c, dt) {
  if (!c.active || !c.group.visible) return;
  const camD = Math.hypot(c.x - camera.position.x, c.z - camera.position.z);
  if (camD > 220) { for (let k = 0; k < 2; k++) skids.lift(c.code + k); return; }
  const fx = Math.sin(c.h), fz = Math.cos(c.h), lx = Math.cos(c.h), lz = -Math.sin(c.h), sp = Math.abs(c.v);
  const wheel = (side, z) => [c.x + lx * side * 0.83 + fx * z, c.z + lz * side * 0.83 + fz * z];
  const wet = weather.wetAt(c.idx), ey = c.group.position.y;
  const lock = (c.isPlayer && !c.autopilot && c.inp.brake > 0.8 && sp > 25 && Math.abs(c.steer) > 0.5) || (c.lockFx > 0 && sp > 15);
  const sliding = lock || c.scrub > 0.9 || Math.abs(c.slip) > 0.35;
  [[1, AXLE_F], [-1, AXLE_F]].forEach(([s, z], k) => {
    const [x, wz] = wheel(s, z);
    if (sliding && c.surf <= 2 && wet < 0.3) {
      skids.mark(c.code + k, x, wz, fx, fz, 0.55, ey);
      if (Math.random() < dt * 40) smoke.spawn(x, ey + 0.3, wz, -fx * sp * 0.15 + (Math.random() - 0.5), 0.6 + Math.random(), -fz * sp * 0.15 + (Math.random() - 0.5), 1.4 + Math.random(), 0.8, 4.5, c.smokeCol ? 0.5 : 0.32, c.smokeCol || SMOKE, 1.2);
    } else skids.lift(c.code + k);
  });
  // VIP coloured tyre smoke: easy to show off. Rear-wheel burnout pulling away hard, puffs in any slide and
  // under heavy braking, in bigger brighter clouds than normal smoke
  if (c.smokeCol && c.inp && wet < 0.3 && c.surf <= 2) {
    const thr = c.inp.throttle || 0, brk = c.inp.brake || 0, inPit = c.pit || c.inPitRoad;
    // burnout: only when pulling away hard from (nearly) a standstill, for at most about two seconds
    if (sp < 3) c.burnT = 2.2; else c.burnT = Math.max(0, (c.burnT || 0) - dt);
    const burn = !inPit && thr > 0.8 && sp > 0.5 && sp < 16 && c.burnT > 0, slideAmt = Math.abs(c.slip) > 0.12 || c.scrub > 0.6, brake = brk > 0.7 && sp > 18;
    const rate = inPit ? 0 : burn ? 16 : slideAmt ? 14 : brake ? 8 : 0;
    if (rate) for (const s2 of [1, -1]) {
      const [x, wz] = wheel(s2, brake && !burn ? AXLE_F : AXLE_R);
      if (Math.random() < dt * rate) smoke.spawn(x, ey + 0.35, wz, -fx * sp * 0.12 + (Math.random() - 0.5) * 1.5, 0.8 + Math.random() * 1.2, -fz * sp * 0.12 + (Math.random() - 0.5) * 1.5, 1.1 + Math.random() * 0.6, 0.7, 3.2, 0.3, c.smokeCol, 1.4);
    }
  }
  // loose surfaces: a dust (or snow) trail kicked up behind every car
  if (T().gripMul < 1 && sp > 8 && c.surf <= 2) {
    const snow = T().surface === 'snow';
    for (const s2 of [1, -1]) if (Math.random() < dt * (6 + sp * 0.5)) { const [x, wz] = wheel(s2, AXLE_R - 0.3); smoke.spawn(x, ey + 0.3, wz, -fx * sp * 0.25 + (Math.random() - 0.5) * 2, 0.6 + Math.random() * 1.4, -fz * sp * 0.25 + (Math.random() - 0.5) * 2, 1.6 + Math.random() * 1.4, 1.0, 6, snow ? 0.5 : 0.36, snow ? SNOWC : DUST, 1.1); }
  }
  // VIP exhaust flames: a burst of flame when lifting off at speed, and pops while coasting at high revs
  if (c.flames && c.inp) {
    const thr = c.inp.throttle || 0, lift = (c.prevThr || 0) > 0.7 && thr < 0.15 && sp > 25;
    if (lift || (thr < 0.1 && sp > 35 && Math.random() < dt * 5)) {
      const ex = c.x - fx * (c.closed ? 2.3 : 2.6), ez = c.z - fz * (c.closed ? 2.3 : 2.6), n = lift ? 16 : 5;
      for (let k = 0; k < n; k++) sparks.spawn(ex + (Math.random() - 0.5) * 0.2, ey + (c.closed ? 0.4 : 0.55), ez + (Math.random() - 0.5) * 0.2, -fx * (4 + Math.random() * 5) + (Math.random() - 0.5) * 1.5, (Math.random() - 0.3) * 1.2, -fz * (4 + Math.random() * 5) + (Math.random() - 0.5) * 1.5, 0.12 + Math.random() * 0.12, 0.5, 0.15, 1, Math.random() < 0.3 ? FLAME2 : FLAME, 3, 0);
    }
    c.prevThr = thr;
  }
  // spray off the rear tyres in the wet
  if (wet > 0.2 && sp > 15 && Math.random() < dt * 60 * wet) {
    const [x, wz] = wheel(Math.random() < 0.5 ? 1 : -1, -1.7);
    smoke.spawn(x, ey + 0.5, wz, -fx * sp * 0.35 + (Math.random() - 0.5) * 2, 0.8 + Math.random(), -fz * sp * 0.35 + (Math.random() - 0.5) * 2, 0.9 + Math.random() * 0.6, 1.2, 6, 0.16 + 0.12 * wet, SPRAY, 1.6);
  }
  if (c.surf >= 3 && sp > 6) {
    for (const s of [1, -1]) {
      const [x, wz] = wheel(s, AXLE_R);
      if (Math.random() < dt * 30) { tmpC.copy(c.surf === 3 ? DUST : GRASS); smoke.spawn(x, ey + 0.25, wz, -fx * sp * 0.2 + (Math.random() - 0.5) * 2, 1 + Math.random() * 2, -fz * sp * 0.2 + (Math.random() - 0.5) * 2, 1.6, 1, 5, c.surf === 3 ? 0.55 : 0.35, tmpC, 1); }
    }
  }
  c.sparkT -= dt;
  const sparkRate = wet > 0.3 ? 0 : (sp > 62 && Math.abs(T().curv[c.idx]) < 0.003 ? 0.6 : 0) + (c.surf === 1 && sp > 35 ? 3 : 0);
  if (c.sparkT <= 0 && sparkRate > 0 && Math.random() < sparkRate * dt * 8) {
    c.sparkT = 0.15 + Math.random() * 0.4;
    for (let k = 0; k < 14; k++) sparks.spawn(c.x - fx * 1.9 + (Math.random() - 0.5) * 0.6, ey + 0.06, c.z - fz * 1.9 + (Math.random() - 0.5) * 0.6, -fx * sp * 0.35 + (Math.random() - 0.5) * 4, 0.5 + Math.random() * 2.5, -fz * sp * 0.35 + (Math.random() - 0.5) * 4, 0.25 + Math.random() * 0.35, 0.22, 0.08, 1, SPARK, 2, 9.8);
  }
  if (c.hitT > 0.05) {
    for (let k = 0; k < 30 * c.hitT; k++) sparks.spawn(c.x + lx * (c.hitSide || 1) * 0.9, ey + 0.4, c.z + lz * (c.hitSide || 1) * 0.9, fx * sp * 0.5 + (Math.random() - 0.5) * 8, Math.random() * 5, fz * sp * 0.5 + (Math.random() - 0.5) * 8, 0.3 + Math.random() * 0.4, 0.25, 0.1, 1, SPARK, 1.5, 9.8);
    smoke.spawn(c.x, ey + 0.6, c.z, 0, 1, 0, 1.5, 1, 6, 0.3 * c.hitT, SMOKE, 1);
    c.hitT = 0;
  }
  if (c.dmg.punct && sp > 8 && Math.random() < dt * 20) sparks.spawn(c.x, ey + 0.05, c.z, -fx * sp * 0.3, Math.random() * 2, -fz * sp * 0.3, 0.3, 0.2, 0.08, 1, SPARK, 2, 9.8);
}

/* ---------------- Update ---------------- */
let msgTimer = 0, tickT = 0;
function flashMsg(text, dur, sub) { $('msg').innerHTML = text + (sub ? '<small>' + sub + '</small>' : ''); $('msg').classList.add('show'); msgTimer = dur; }
function setStartLights(n) { world.setStartLights(n); [...$('startLights').children].forEach((p, k) => p.classList.toggle('on', k < n)); }

function update(dt) {
  const Tr = game.T, p = game.player;
  if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) $('msg').classList.remove('show'); }
  pumpRadio();
  if (p && Tr) coDriverTick(p, Tr);
  if (game.careerFail && racing()) careerTick();
  if (game.phase === 'idle') return;
  if (game.phase === 'red') { game.redT -= dt; if (game.redT <= 0) restartFromRed(); return; }
  if (game.phase === 'garage') { p.rpm += (4000 - p.rpm) * Math.min(1, dt * 2); if (keys.w) leaveGarage(); return; }
  if (game.phase === 'lights') {
    game.lightsT += dt;
    setStartLights(Math.min(5, Math.floor(game.lightsT)));
    if (game.lightsT >= game.goAt) { game.phase = 'race'; setStartLights(0); flashMsg('GO!', 1.2); if (isRace()) say(pickLine(['Lights out, go go go, {n}!', 'Go, go, go! Good start, {n}.', "And away we go. Let's do this, {n}."]), true); }
    const rev = keys.w ? 1 : 0;
    p.rpm += ((rev ? 11000 : 4000) - p.rpm) * Math.min(1, dt * (rev ? 4 : 2));
    audio.set(p.rpm, rev, true);
    return;
  }
  game.raceTime += dt;
  weather.update(dt, game.raceTime);
  if (game.raceTime > 1 && !$('startLights').classList.contains('hidden')) $('startLights').classList.add('hidden');
  computeTow();
  updateChamp(dt);
  const steps = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / steps;
  if (game.mp) { for (const c of game.cars) if (c.remote && c.active && !c.dnf) remoteStep(c, Tr, dt); }
  for (let s = 0; s < steps; s++) {
    for (const c of game.cars) {
      if (!c.active || c.remote || c.celebrate) continue;
      let inp = (c.isPlayer && !c.autopilot) ? playerInput(c, h) : aiInput(c, h, Tr);
      if (c.startDelay > 0) { c.startDelay -= h; inp = { throttle: 0, brake: 0, steer: 0 }; }
      c.inp = inp;
      const prev = c.idx; const wasPit = !!c.pit;
      stepCar(c, inp, h, Tr);
      if (!c.pit && !wasPit && c.inPitRoad && crossed(Tr.N, prev, c.idx, (Tr.pit.entry + Tr.pit.limIn) % Tr.N) && !c.dnf) {
        if (racing() && c.v > 25.5) addPenalty(c, 5, 'speeding in the pit lane');
        c.pit = { stage: 'in', k: Tr.pit.limIn, lat0: c.lat, wait: 0, stopAtBox: c.pitReq && !c.finished }; c.drsOpen = false;
        if (c.isPlayer) radio(c.pit.stopAtBox ? 'Pit limiter on. Crew are ready.' : 'Pit limiter on. Drive-through, we are not stopping.', 'info', 2.5);
      }
      drsLogic(c, prev, Tr);
      pitDecision(c, prev, Tr);
      wrongWay(c, h, Tr);
    }
    collide(); derbyTick(h);
    for (const c of game.cars) if (c.active && !c.celebrate) checkLaps(c, Tr);
  }
  // quali: reveal rival lap times as the session goes on
  if (game.q && game.q.cur && !isRace() && game.session !== 'tt') {
    for (const r of game.q.cur.reveal) if (!r.shown && game.raceTime >= r.at) { r.shown = true; game.q.cur.times[r.c.code] = r.t; }
    if (game.sessionEndAt && game.raceTime >= game.sessionEndAt) { game.sessionEndAt = 0; endQualiSession(); }
  }
  tickT -= dt; if (tickT <= 0) { tickT = 1; engineerTick(); }
  updateFlags(dt);
  if (isRace() && game.resultsAt && game.raceTime >= game.resultsAt && $('results').classList.contains('hidden')) showResults();
}

/* road height and grade under a car, interpolated between the 2 m track samples so slopes are smooth
   (using the nearest sample alone made the car step up and down on every hill) */
function segF(Tr, i, qx, qz) {
  const j = (i + 1) % Tr.N, ax = Tr.px[i], az = Tr.pz[i], dx = Tr.px[j] - ax, dz = Tr.pz[j] - az;
  const n0x = Tr.nx[i], n0z = Tr.nz[i], dnx = Tr.nx[j] - n0x, dnz = Tr.nz[j] - n0z;
  let f = ((qx - ax) * dx + (qz - az) * dz) / (dx * dx + dz * dz || 1);
  for (let k = 0; k < 3; k++) {   // Newton: the car lies on the blended cross-section line at f
    const lx = qx - ax - dx * f, lz = qz - az - dz * f, Nx = n0x + dnx * f, Nz = n0z + dnz * f;
    const gf = lx * Nz - lz * Nx, dg = -dx * Nz + lx * dnz + dz * Nx - lz * dnx;
    if (Math.abs(dg) < 1e-9) break; f -= gf / dg;
  }
  return f;
}
function surfAt(Tr, c) {
  // where the car is between two track samples, measured along lines that blend smoothly from one sample's
  // cross-section to the next, so the height is continuous even far off the centreline in a tight corner
  const N = Tr.N; let i = c.idx, f = segF(Tr, i, c.x, c.z);
  for (let k = 0; k < 4 && (f >= 1 || f < 0); k++) { i = f >= 1 ? (i + 1) % N : (i - 1 + N) % N; f = segF(Tr, i, c.x, c.z); }
  const j = (i + 1) % N, a = clamp(f, 0, 1);
  return { h: bankH(Tr, i, c.lat) * (1 - a) + bankH(Tr, j, c.lat) * a, g: (Tr.grade[i] || 0) * (1 - a) + (Tr.grade[j] || 0) * a };
}
function updateCarVisuals(dt) {
  for (const c of game.cars) {
    if (!c.group.visible) continue;
    c.group.position.set(c.x, 0, c.z); c.group.rotation.order = 'YXZ'; c.group.rotation.y = c.h;
    if (c.trailCol || c.trailRainbow) trailTick(c, dt);
    if (c.lodProxy) { const dC = Math.hypot(c.x - camera.position.x, c.z - camera.position.z); setCarLod(c, c.lodFar ? dC > 34 : dC > 42); }   // far cars: one merged mesh
    if (c.spec && c.spec.slide && !c.isPlayer && !c.dnf && !c.pit) {
      // AI rally cars slide too: the nose points into the corner, more the faster and tighter it is
      const Tr2 = game.T, j = (c.idx + 6) % Tr2.N, turn = angDiff(Math.atan2(Tr2.tx[j], Tr2.tz[j]), Math.atan2(Tr2.tx[c.idx], Tr2.tz[c.idx]));
      const want = Math.sign(turn) * Math.min(0.38, Math.abs(c.v) * Math.abs(Tr2.rk[c.idx]) * Math.abs(c.v) * 0.012);
      c.driftVis = (c.driftVis || 0) + (want - (c.driftVis || 0)) * Math.min(1, dt * 3);
      c.group.rotation.y += c.driftVis; c.scrub = Math.max(c.scrub || 0, Math.min(1, Math.abs(c.driftVis) * 2.5));
    }
    c.wheelRot += c.v * dt / 0.36;
    for (const w of c.wheels) { w.spin.rotation.x = c.wheelRot; if (w.front) w.pivot.rotation.y = c.steer * 0.32; }
    c.steering.rotation.z = -c.steer * 0.9;
    const surf = surfAt(game.T, c);
    const tgtPitch = (c.inp.brake ? 0.012 : 0) - (c.inp.throttle && c.v < 60 ? 0.006 : 0) - Math.atan(surf.g) * Math.cos(angDiff(c.h, Math.atan2(game.T.tx[c.idx], game.T.tz[c.idx]))), tgtRoll = -c.steer * Math.min(1, Math.abs(c.v) / 50) * 0.012 + c.dmg.pull * 0.15;
    c.group.rotation.x += (tgtPitch - c.group.rotation.x) * Math.min(1, dt * 6);
    c.roll = (c.roll || 0) + (tgtRoll - (c.roll || 0)) * Math.min(1, dt * 6); c.group.rotation.z = c.roll;
    const Tb = game.T, bh = surf.h, inBank = Math.abs(c.lat) < W + KERB + 2 ? Math.atan(Tb.bank[c.idx]) : 0;
    c.bankVis = c.bankVis === undefined ? inBank : c.bankVis + (inBank - c.bankVis) * Math.min(1, dt * 8);   // ease on and off the banking
    c.group.rotation.z += c.bankVis;
    // riding up over the kerb bump (and a little rattle across its stripes)
    const onKerb = c.surf === 1 ? kerbHeight(Math.abs(c.lat) - W) * 0.85 : 0;
    // suspension: the body follows the road height through a quick spring rather than jumping, so kerbs thump instead of teleporting the car (and the cockpit camera)
    const rattle = (c.surf === 1 && Math.abs(c.v) > 10) ? Math.sin((game.raceTime || 0) * 80 + c.x) * 0.006 : (c.dmg.punct ? -0.05 : 0);
    const yRoad = bh + (c.lift || 0);
    c.susp = c.susp === undefined ? onKerb + rattle : c.susp + (onKerb + rattle - c.susp) * Math.min(1, dt * 22);
    c.group.position.y = yRoad + c.susp;
    const sp = Math.abs(c.v);
    if (c.v < -0.5) { c.gear = -1; c.rpm = 4500 + sp * 400; }
    else {
      const spV = sp / ((c.spec && c.spec.vmax) || 1);
      let g = 1; while (g < 8 && spV > GEARS[g]) g++;
      c.gear = spV < 0.3 ? 0 : g;
      const lo = GEARS[g - 1], hi = GEARS[g] === 200 ? 91 : GEARS[g];
      c.rpm = c.gear === 0 ? 4000 : 5200 + clamp((spV - lo) / (hi - lo), 0, 1) * 6800;
    }
    if (game.phase !== 'lights' && game.phase !== 'garage') carEffects(c, dt);
  }
  smoke.update(dt); sparks.update(dt);
  ghostTick(dt);
  // VIP: fireworks over the track on the podium, the big 12 s show for a win
  if (game.player && game.player.finished && isRace() && !game.fwDone) {
    game.fwDone = true;
    const pos = positionOf(game.player);
    say(pos === 1 ? pickLine(["Get in there, {n}! You've won it! P1! What a drive!", 'Yes! Yes! Yes! You win, {n}! Fantastic job!']) : pos <= 3 ? pickLine(['P' + pos + ', {n}! That is a podium! Great job.', 'Brilliant, {n}, P' + pos + '. Podium!']) : pickLine(['P' + pos + '. Good effort, {n}. We go again.', 'Chequered flag, P' + pos + '. Well driven, {n}.']), true);
    if (isVip() && pos <= 3) {
      const fw = settings.vipFw !== false, msg = vipMsgText();
      try { sound.horn(); } catch (e) { /* no sound */ }
      if (msg) radio('You: "' + msg + '"', 'good', 5);
      if (pos === 1 && settings.vipDonuts !== false && !game.champ) { game.champ = { t: 0, vip: true }; if (!game.mp) game.resultsAt = Math.max(game.resultsAt, game.raceTime + 22); }
      if (game.mp) { net.broadcast('fw', { pos, fw, msg }); setTimeout(() => net.broadcast('fw', { pos, fw, msg }), 1500); }   // everyone in the race sees and hears it
    }
    if (isVip() && settings.vipFw !== false && pos <= 3) {
      const p = game.player;
      game.fwCar = p; fireworks.start(p.x, p.group.position.y, p.z, p.h, pos === 1 ? 12 : 8, g => { try { sound.boom(g); } catch (e) { /* no sound */ } });
      if (!game.mp) game.resultsAt = Math.max(game.resultsAt, game.raceTime + (pos === 1 ? 9 : 6)); // let the show play before the results card
    }
  }
  if (fireworks.t > 0) { const p = game.fwCar || game.player; if (p) Object.assign(fireworks.o, { x: p.x, y: p.group.position.y, z: p.z, h: p.h }); }
  fireworks.update(dt);
}

/* racing line colours worked out for the player's own car (its class and extra grip), braking as late as it can */
function colorLineForPlayer() {
  const p = game.player, Tr = game.T; if (!p || !Tr) return;
  const sp = p.spec || CLASSES.f1;
  world.colorRaceLine(speedProfiles(Tr, { grip: sp.grip * PLAYER_GRIP / AI_GRIP, brake: sp.brake, vmax: sp.vmax })[1], sp);
}
/* ---------------- Mirrors: a small rear-view picture for the cockpit mirrors ---------------- */
const mirrorRT = new THREE.WebGLRenderTarget(384, 128);
mirrorRT.texture.wrapS = THREE.RepeatWrapping; mirrorRT.texture.repeat.x = -1; mirrorRT.texture.offset.x = 1; // mirror image
const rearCam = new THREE.PerspectiveCamera(46, 3, 0.4, 900);
let mirrorTick = 0;
function renderMirrors() {
  const p = game.player; if (!p || !p.hasMirrors || (game.camMode !== 0 && game.camMode !== 3)) return;
  if (++mirrorTick % (document.body.classList.contains('touchUI') ? 3 : 2)) return;
  const g = p.group, E = p.eye || [0, 1, 0];
  g.localToWorld(rearCam.position.set(0, E[1] + 0.05, -0.4)); g.localToWorld(tmpL.set(0, E[1] - 0.25, -30)); rearCam.lookAt(tmpL);
  const was = p.steering.visible; p.steering.visible = false;
  renderer.setRenderTarget(mirrorRT); renderer.render(scene, rearCam); renderer.setRenderTarget(null);
  p.steering.visible = was;
}
/* ---------------- Camera ---------------- */
const tmpV = new THREE.Vector3(), tmpL = new THREE.Vector3(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function setCam(m, silent) {
  if (m >= 3 && !isVip()) m = 2;
  game.camMode = m; $('camName').textContent = CAMS[m];
  if (game.player) game.player.cockpitHide.forEach(o => o.visible = m !== 0 && m !== 3);
  store.set('apexgp-cam', String(m)); camPos.set(0, 0, 0);
  if (!silent) flashMsg(CAMS[m], 0.9);
}
function updateCamera(dt, time) {
  if (game.champ && game.champ.cam) { champCamera(dt); return; }
  const c = game.player, g = c.group; g.updateMatrixWorld();
  if (c.pit && c.pit.stage === 'garage') {
    const ps = game.T.pit.side;
    g.localToWorld(tmpV.set(ps * 5.5, 2.4, 4.2)); g.localToWorld(tmpL.set(0, 0.5, 0.4));
    camera.position.copy(tmpV); camera.lookAt(tmpL); camera.fov = 50; camera.updateProjectionMatrix(); camPos.set(0, 0, 0); return;
  }
  const sp = Math.abs(c.v), shake = (c.surf === 1 ? 0.012 : 0.002) * Math.min(1, sp / 60);
  // smooth vibration (a few mixed sine waves) rather than a new random offset every frame, which looked like glitching
  const jx = (Math.sin(time * 37.1) + Math.sin(time * 23.7 + 1.3) * 0.6) * 0.32 * shake, jy = (Math.sin(time * 41.3 + 0.7) + Math.sin(time * 29.9 + 2.1) * 0.6) * 0.32 * shake;
  c.lookSteer = (c.lookSteer || 0) + (c.steer - (c.lookSteer || 0)) * (1 - Math.exp(-dt * 5));   // the view turns smoothly into corners instead of snapping with every steering input
  if (game.camMode === 0) {
    const E = c.eye || [0, 0.92, 0.05];
    const latG = clamp((c.r || 0) * Math.abs(c.v) / 9.81, -4, 4), lonG = c.inp.brake ? 1 : c.inp.throttle && Math.abs(c.v) < 70 ? -0.4 : 0, kk = 1 - Math.exp(-dt * 6);
    c.headX = (c.headX || 0) + (clamp(-latG * 0.012, -0.045, 0.045) - (c.headX || 0)) * kk;
    c.headZ = (c.headZ || 0) + (lonG * 0.02 - (c.headZ || 0)) * kk;
    g.localToWorld(tmpV.set(E[0] + jx + c.headX, E[1] + jy - Math.abs(c.headZ) * 0.4, E[2] + c.headZ)); g.localToWorld(tmpL.set(E[0] + c.lookSteer * 0.6, E[1] - (c.dash && !c.closed ? 0.35 : -0.02), 14));
    camera.position.copy(tmpV); camera.lookAt(tmpL); camera.fov = c.closed ? 72 : 78;
  } else if (game.camMode === 3) {   // VIP helmet cam: from inside the helmet, rolling with the corners and shaking over kerbs
    const E = c.eye || [0, 0.92, 0.05], latG = clamp((c.r || 0) * Math.abs(c.v) / 9.81, -4, 4);
    g.localToWorld(tmpV.set(E[0] + jx * 1.8, E[1] + 0.05 + jy * 1.8, E[2] - 0.1)); g.localToWorld(tmpL.set(E[0] + c.lookSteer * 1.2, E[1] - 0.05, 14));
    camera.position.copy(tmpV); camera.lookAt(tmpL); camera.rotateZ(clamp(latG * 0.025, -0.09, 0.09)); camera.fov = 62;
  } else if (game.camMode === 4) {   // VIP bumper cam: low on the nose
    const nz = c.closed === 'bus' ? 5.25 : c.closed ? 2.35 : 2.45;
    g.localToWorld(tmpV.set(jx * 0.5, (c.closed === 'bus' ? 0.9 : 0.34) + jy * 0.5, nz)); g.localToWorld(tmpL.set(0, 0.3, nz + 20));
    camera.position.copy(tmpV); camera.lookAt(tmpL); camera.fov = 76;
  } else if (game.camMode === 5) {   // VIP TV cam: live trackside cameras up on gantries
    const T = game.T;
    if (!T.tvCams) { T.tvCams = []; for (let m = 0; m < T.length; m += 260) { const i = Math.round(m / DS) % T.N, sd = (m / 260) % 2 ? 1 : -1, l = sd * ((sd > 0 ? T.limL[i] : T.limR[i]) + 10); T.tvCams.push({ x: T.px[i] + T.nx[i] * l, z: T.pz[i] + T.nz[i] * l, y: elevAt(T, i) + 7.5 }); } }
    const fp = g.position; let best = null, bd = 1e9;
    for (const cm of T.tvCams) { const d = Math.hypot(cm.x - fp.x, cm.z - fp.z), ahead = (cm.x - fp.x) * Math.sin(c.h) + (cm.z - fp.z) * Math.cos(c.h); if (ahead > -45 && d < bd) { bd = d; best = cm; } }
    if (best) { camera.position.set(best.x, best.y, best.z); camera.lookAt(fp.x, fp.y + 0.6, fp.z); camera.fov = Math.max(8, Math.min(55, 1400 / Math.max(10, bd))); }
  } else if (game.camMode === 1) {
    const tc = c.tcam || [0, 1.36, -0.5, 0.8];
    g.localToWorld(tmpV.set(tc[0] + jx, tc[1] + jy, tc[2])); g.localToWorld(tmpL.set(tc[0], tc[3], tc[2] + 12.5));
    camera.position.copy(tmpV); camera.lookAt(tmpL); camera.fov = 68;
  } else {
    // chase cam follows the direction of travel so slides are visible
    const slipLook = clamp(c.slip, -0.6, 0.6);
    const big = c.closed === 'bus' ? 1.9 : c.closed === 'kart' ? 0.72 : 1;   // a double-decker needs the camera further back and higher
    g.localToWorld(tmpV.set(Math.sin(slipLook) * 9.8 * big, 2.9 * big * (big > 1 ? 1.3 : 1), -9.8 * big * Math.cos(slipLook))); g.localToWorld(tmpL.set(-c.steer * 1.2, 1.0 * big, 5));
    if (camPos.lengthSq() === 0) { camPos.copy(tmpV); camLook.copy(tmpL); }
    camPos.lerp(tmpV, 1 - Math.exp(-dt * 7)); camLook.lerp(tmpL, 1 - Math.exp(-dt * 12));
    camPos.y = Math.max(camPos.y, bankH(game.T, c.idx, c.lat) + 1.0);
    camera.position.copy(camPos).add(tmpV.set(jx * 4, jy * 4, 0)); camera.lookAt(camLook); camera.fov = 60 + sp * 0.1;
  }
  camera.updateProjectionMatrix();
}
function updateMenuCamera(dt) {
  const Tr = getTrack(settings.track);
  game.orbit += dt * 0.035;
  const i = Math.floor((game.orbit * 60) % Tr.N), j = (i + 40) % Tr.N, s = Math.sin(game.orbit * 0.7);
  camera.position.set(Tr.px[i] + Tr.nx[i] * (14 + 8 * s), elevAt(Tr, i) + 6 + 3 * Math.sin(game.orbit * 0.5), Tr.pz[i] + Tr.nz[i] * (14 + 8 * s));
  camera.lookAt(Tr.px[j], elevAt(Tr, j) + 1.5, Tr.pz[j]); camera.fov = 55; camera.updateProjectionMatrix();
}

/* ---------------- HUD ---------------- */
const mm = { ctx: $('minimap').getContext('2d'), bg: null, map: null };
function trackPath(pts, xs, zs, size, pad) {
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < pts; i++) { minX = Math.min(minX, xs(i)); maxX = Math.max(maxX, xs(i)); minZ = Math.min(minZ, zs(i)); maxZ = Math.max(maxZ, zs(i)); }
  const sx = maxX - minX, sz = maxZ - minZ, sc = (size - pad * 2) / Math.max(sx, sz), ox = (size - sx * sc) / 2, oz = (size - sz * sc) / 2;
  const map = (x, z) => [ox + (x - minX) * sc, oz + (z - minZ) * sc];
  const path = new Path2D();
  for (let i = 0; i <= pts; i++) { const [x, y] = map(xs(i % pts), zs(i % pts)); i === 0 ? path.moveTo(x, y) : path.lineTo(x, y); }
  path.closePath();
  return { path, map };
}
function drawShape(ctx, path, map, start, lw) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = lw * 2.2; ctx.stroke(path);
  ctx.strokeStyle = '#e9edf3'; ctx.lineWidth = lw; ctx.stroke(path);
  const [sx, sy] = map(start[0], start[1]); ctx.fillStyle = '#ffcc00'; ctx.beginPath(); ctx.arc(sx, sy, lw * 1.4, 0, Math.PI * 2); ctx.fill();
}
function buildMinimap(Tr) {
  const off = document.createElement('canvas'); off.width = off.height = 400;
  const { path, map } = trackPath(Math.floor(Tr.N / 3), i => Tr.px[i * 3], i => Tr.pz[i * 3], 400, 26);
  const g = off.getContext('2d');
  drawShape(g, path, map, [Tr.px[0], Tr.pz[0]], 7);
  for (const z of Tr.drs) {
    g.strokeStyle = '#22e05a'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath();
    const len = (z.end - z.start + Tr.N) % Tr.N;
    for (let k = 0; k <= len; k += 3) { const i = (z.start + k) % Tr.N, [x, y] = map(Tr.px[i], Tr.pz[i]); k === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
    const d = z.detect, [x, y] = map(Tr.px[d], Tr.pz[d]), nx = Tr.nx[d], nz = Tr.nz[d];
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - nx * 13, y - nz * 13); g.lineTo(x + nx * 13, y + nz * 13); g.stroke();
  }
  mm.bg = off; mm.map = map; mm.T = Tr;
}
function drawMinimap() {
  const ctx = mm.ctx; ctx.clearRect(0, 0, 400, 400); ctx.drawImage(mm.bg, 0, 0);
  // rain overlay along the lap
  const Tr = mm.T;
  if (weather.N && weather.global(game.raceTime) > 0.02) {
    ctx.lineWidth = 16; ctx.lineCap = 'butt';
    for (let i = 0; i < Tr.N; i += 6) { const r = weather.rainAt(i); if (r < 0.05) continue; const j = Math.min(Tr.N - 1, i + 6), [x1, y1] = mm.map(Tr.px[i], Tr.pz[i]), [x2, y2] = mm.map(Tr.px[j], Tr.pz[j]); ctx.strokeStyle = 'rgba(60,140,255,' + (0.15 + 0.5 * r) + ')'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  }
  for (const c of game.cars) { if (c.isPlayer || !c.active || !c.group.visible) continue; const [x, y] = mm.map(c.x, c.z); ctx.fillStyle = c.dnf ? '#555' : c.color; ctx.strokeStyle = c.mate ? '#ffcc00' : '#000'; ctx.lineWidth = c.mate ? 4 : 2; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  const p = game.player, [x, y] = mm.map(p.x, p.z);
  ctx.fillStyle = '#ffcc00'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
function updatePenTag() {
  const p = game.player, el = $('penTag'); if (!p) return;
  const parts = [];
  if (p.strikes) parts.push('TRACK LIMITS ' + Math.min(p.strikes, 3) + '/3');
  if (p.penalty) parts.push('+' + p.penalty + 's PENALTY');
  el.textContent = parts.join(' · '); el.classList.toggle('hidden', !parts.length);
}
function updateDrsHud() {
  const p = game.player, Tr = game.T, el = $('drs'), N = Tr.N;
  $('tow').className = (p.tow || 0) > 0.15 ? 'on' : 'hidden'; $('tow').textContent = 'SLIPSTREAM ' + Math.round((p.tow || 0) * 100) + '%';
  if (!Tr.drs.length || game.phase === 'lights' || game.phase === 'garage' || p.pit) { el.className = 'hidden'; return; }
  if (freeDrs() && !p.drsOpen) { let bd = Infinity; Tr.drs.forEach(z => { bd = Math.min(bd, ((z.start - p.idx + N) % N) * DS); }); if (bd <= 450) { el.className = 'armed'; el.textContent = 'DRS AVAILABLE · ' + Math.round(bd) + 'm'; } else el.className = 'hidden'; return; }
  if (p.drsOpen) { el.className = 'open'; el.textContent = 'DRS OPEN'; return; }
  let best = Infinity, bz = -1;
  Tr.drs.forEach((z, k) => { const d = ((z.start - p.idx + N) % N) * DS; if (d < best) { best = d; bz = k; } });
  if (best > 450) { el.className = 'hidden'; return; }
  if (p.drsArmed === bz) { el.className = 'armed'; el.textContent = 'DRS AVAILABLE · ' + Math.round(best) + 'm'; }
  else if (!drsEnabled(p)) { el.className = 'off'; el.textContent = 'DRS ZONE · ' + Math.round(best) + 'm · ' + (weather.average() >= 0.25 ? 'DISABLED (WET)' : 'DISABLED LAP 1'); }
  else { el.className = 'off'; el.textContent = 'DRS ZONE · ' + Math.round(best) + 'm' + (isFinite(p.drsGap) ? ' · GAP ' + p.drsGap.toFixed(1) + 's' : ''); }
}
function dmgColor(v) { return v < 0.05 ? '#2fd56a' : v < 0.4 ? '#f5c400' : v < 0.8 ? '#ff7a1a' : '#ff2a2a'; }
let boardT = 0;
let dashT = 0;
function updateHUD(dt) {
  const p = game.player, Tr = game.T, sess = game.session;
  $('hSpd').textContent = Math.round(Math.abs(p.v) * 3.6);
  $('hGear').textContent = p.pit ? 'P' : p.gear === -1 ? 'R' : p.gear === 0 ? 'N' : p.gear;
  $('hRpm').textContent = Math.round(p.rpm / 100) * 100;
  const lit = clamp(Math.floor((p.rpm - 7000) / 450), 0, 10);
  // live steering-wheel screen and shift lights in the cockpit view; the wheel replaces the dashboard panel
  $('speedo').classList.toggle('cockpitHide', game.camMode === 0 && !!p.dash);
  if (game.camMode === 0 && p.dash) { dashT -= dt; if (dashT <= 0) { dashT = 0.1; const st = isRace() ? standings() : null;
    updateDash(p, { gear: $('hGear').textContent, kmh: Math.round(Math.abs(p.v) * 3.6), frac: (p.rpm - 7000) / 4500, lap: isRace() ? 'L' + Math.min(game.laps, curLap(p)) + '/' + game.laps : '', pos: st ? 'P' + (st.indexOf(p) + 1) : '', delta: '' }); } }
  [...$('shift').children].forEach((el, k) => el.className = k < lit ? (k < 4 ? 'g' : k < 8 ? 'r' : 'b') : '');
  const timing = isRace() ? game.phase !== 'lights' : p.maxDone >= 0;
  const cur = timing ? game.raceTime - p.lapStart : 0;
  $('hCur').textContent = cur > 0 ? fmt(cur) : (isRace() ? '0:00.000' : 'OUT LAP');
  $('hCur').classList.toggle('invalid', p.lapInvalid && timing);
  $('hLast').textContent = fmt(p.lastLap); $('hBest').textContent = fmt(isRace() || sess === 'tt' ? p.bestLap : p.sessBest); $('hRec').textContent = fmt(game.record);
  const fwd = Math.sin(p.h) * Tr.tx[p.idx] + Math.cos(p.h) * Tr.tz[p.idx];
  $('wrongway').classList.toggle('hidden', !(fwd < -0.3 && p.v > 3 && game.phase === 'race' && !p.pit));
  // tyres, damage, pit, weather widgets
  const comp = COMP[p.tyre.comp], wearPct = Math.max(0, Math.round(100 - p.tyre.wear * 100));
  $('tyreBadge').textContent = comp.s; $('tyreBadge').style.setProperty('--tc', comp.color);
  $('tyreWear').textContent = wearPct + '%'; $('tyreWear').style.color = wearPct > 40 ? '#e9edf3' : wearPct > 10 ? '#f5c400' : '#ff3b3b';
  $('tyreName').textContent = comp.name.toUpperCase();
  const d = p.dmg;
  $('dFW').style.background = dmgColor(d.fw); $('dRW').style.background = dmgColor(d.rw); $('dSus').style.background = dmgColor(d.susp);
  ['dTL', 'dTR', 'dBL', 'dBR'].forEach(id => $(id).style.background = d.punct ? '#ff2a2a' : dmgColor(Math.min(1, p.tyre.wear) * 0.6));
  const pitEl = $('pitTag');
  if (p.pit && p.pit.stage !== 'garage') { pitEl.className = 'on'; pitEl.textContent = p.pit.stage === 'stop' ? 'PIT STOP · ' + Math.max(0, p.pit.wait).toFixed(1) + 's' : 'PIT LIMITER · 80'; }
  else if (p.pitReq) { pitEl.className = 'req'; pitEl.textContent = 'BOX THIS LAP · P TO CANCEL'; }
  else pitEl.className = 'hidden';
  const rain = weather.N ? weather.rainAt(p.idx) : 0, wetL = weather.N ? weather.wetAt(p.idx) : 0;
  $('wx').textContent = rain > 0.05 ? (rain > 0.6 ? 'HEAVY RAIN' : rain > 0.3 ? 'RAIN' : 'LIGHT RAIN') + ' · TRACK ' + Math.round(wetL * 100) + '% WET' : wetL > 0.08 ? 'DRYING · ' + Math.round(wetL * 100) + '% WET' : 'DRY';
  $('wx').className = rain > 0.05 || wetL > 0.08 ? 'wet' : '';
  if (sess !== 'tt') {
    if (isRace()) $('hLap').innerHTML = 'LAP <b>' + Math.min(game.laps, Math.max(1, p.maxDone + 1)) + '</b>/' + game.laps;
    else $('hLap').innerHTML = '<b>' + sess + '</b> · ' + (p.maxDone < 0 || p.outLap ? 'OUT LAP' : p.pit || p.pitReq ? 'IN LAP' : 'FLYING LAP ' + Math.min(2, p.timedLaps + 1) + '/2');
    boardT -= dt;
    if (boardT <= 0) { boardT = 0.25; isRace() ? raceBoard() : qualiBoard(); }
  }
  updateDrsHud();
  updateProximity(p);
  const P = Tr.pit, toEntry = ((P.entry - p.idx + Tr.N) % Tr.N) * DS;
  if (world.pitGuide) world.pitGuide.visible = !!(p.pitReq && !p.pit && !p.dnf);
  const hint = $('pitHint');
  if (p.pitReq && !p.pit && !p.inPitRoad && toEntry < 500) { hint.className = 'on'; hint.textContent = (P.side > 0 ? '◀ PIT ENTRY ' : 'PIT ENTRY ▶ ') + Math.round(toEntry) + 'm'; }
  else if (p.inPitRoad && !p.pit && ((p.idx - P.entry + Tr.N) % Tr.N) < P.limIn) { hint.className = 'on'; hint.textContent = 'SLOW TO 80 KM/H FOR THE LIMITER LINE'; }
  else hint.className = 'hidden';
  drawMinimap();
}
/* F1 25-style proximity arrows: chevrons beside your car pointing in at a car alongside, sliding up or down
   with how far ahead or behind it is, amber when close, red when you are overlapping wheel-to-wheel */
function updateProximity(p) {
  const side = { L: null, R: null }; let B = 0; const h = p.h, sh = Math.sin(h), ch = Math.cos(h);
  for (const o of game.cars) {
    if (o === p || !o.active || o.pit || !o.group.visible) continue;
    const dx = o.x - p.x, dz = o.z - p.z, fwd = dx * sh + dz * ch, left = dx * ch - dz * sh;
    if (fwd < -14 || fwd > 7 || Math.abs(left) > 7.5) continue;
    if (Math.abs(left) > 1.3) {
      const k = 1 - Math.min(1, Math.max(0, Math.abs(fwd) - 2) / 12) * 0.85, hot = Math.abs(fwd) < 5 && Math.abs(left) < 3.4, key = left > 0 ? 'L' : 'R';
      if (!side[key] || k > side[key].k) side[key] = { k, hot, fwd };
    } else if (fwd < -3) B = Math.max(B, 1 - Math.min(1, (-fwd - 3) / 11));
  }
  document.body.classList.toggle('cockpit', game.camMode === 0);
  for (const key of ['L', 'R']) {
    const el = $('prox' + key), s2 = side[key];
    if (!s2) { el.style.opacity = 0; continue; }
    el.style.opacity = s2.k; el.classList.toggle('hot', s2.hot);
    el.style.top = (game.camMode === 0 ? 50 - clamp(s2.fwd, -14, 7) * 0.9 : 55 - clamp(s2.fwd, -14, 7) * 1.4) + '%';
  }
  $('proxB').style.opacity = B;
}
function raceBoard() {
  const Tr = game.T, p = game.player, st = standings(), L = st[0];
  $('hPos').textContent = 'P' + (st.indexOf(p) + 1); $('hPosOf').textContent = '/' + st.length;
  let html = '';
  st.forEach((c, k) => {
    let gap;
    if (c.dnf) gap = 'OUT';
    else if (c.pit) gap = 'PIT';
    else if (k === 0) gap = c.finished ? 'FINISH' : 'LEADER';
    else if (c.finished && L.finished) gap = '+' + (c.finishTime - L.finishTime).toFixed(1);
    else if (L.prog - c.prog >= Tr.N) gap = '+' + Math.floor((L.prog - c.prog) / Tr.N) + ' LAP';
    else { const b = c.lastBucket, tl = L.splits[b], tc = c.splits[b]; gap = (tl !== undefined && tc !== undefined) ? '+' + Math.max(0, tc - tl).toFixed(1) : '—'; }
    html += '<div class="r' + (c.isPlayer ? ' me' : '') + (c.mate ? ' mate' : '') + (c.dnf ? ' out' : '') + '"><span class="p">' + (k + 1) + '</span><span class="c" style="background:' + c.color + '"></span><span class="n' + (c.vip ? ' vipn' : '') + '">' + c.code + (SER.multiClass && c.spec ? '<i class="cls ' + c.cls + '">' + (CLS_TAG[c.cls] || c.cls.toUpperCase()) + '</i>' : '') + '<i class="ty" style="--tc:' + COMP[c.tyre.comp].color + '">' + COMP[c.tyre.comp].s + '</i>' + (c.drsOpen ? '<i class="d">DRS</i>' : '') + (c.penalty ? '<i class="pen">+' + c.penalty + '</i>' : '') + '</span><span class="g">' + gap + '</span></div>';
  });
  $('board').innerHTML = html;
}
function qualiBoard() {
  const q = game.q, s = q.cur, p = game.player;
  const times = Object.assign({}, s.times, { YOU: p.sessBest });
  const ent = q.entrants.slice().sort((a, b) => (times[a.code] ?? 1e9) - (times[b.code] ?? 1e9));
  const cut = ent.length - (q.elim[s.name] || 0), best = times[ent[0].code];
  const myPos = ent.indexOf(p) + 1;
  $('hPos').textContent = 'P' + myPos; $('hPosOf').textContent = '/' + ent.length;
  let html = '';
  ent.forEach((c, k) => {
    const t = times[c.code], tStr = t && isFinite(t) ? (k === 0 ? fmt(t) : '+' + (t - best).toFixed(3)) : 'NO TIME';
    html += (k === cut ? '<div class="cut">KNOCK-OUT ZONE</div>' : '') + '<div class="r' + (c.isPlayer ? ' me' : '') + (k >= cut ? ' ko' : '') + '"><span class="p">' + (k + 1) + '</span><span class="c" style="background:' + c.color + '"></span><span class="n' + (c.vip ? ' vipn' : '') + '">' + c.code + '</span><span class="g">' + tStr + '</span></div>';
  });
  $('board').innerHTML = html;
}

/* ---------------- Results overlays ---------------- */
function showQualiResults(name, ent, elim) {
  const s = game.q.results[name], best = s[0].t, p = game.player, myPos = ent.indexOf(p) + 1, out = myPos > ent.length - elim;
  $('qTitle').textContent = (name === 'Q' ? 'Qualifying' : name) + ': P' + myPos + (out ? ', knocked out' : '');
  $('qTable').innerHTML = '<tr><th>Pos</th><th>Driver</th><th>Team</th><th>Time</th></tr>' + s.map((r, k) => '<tr class="' + (r.c.isPlayer ? 'me' : '') + (k >= ent.length - elim ? ' ko' : '') + '"><td>' + (k + 1) + '</td><td><span class="sw" style="background:' + r.c.color + '"></span>' + r.c.name + '</td><td>' + r.c.team + '</td><td>' + (isFinite(r.t) ? (k === 0 ? fmt(r.t) : '+' + (r.t - best).toFixed(3)) : 'No time') + '</td></tr>').join('');
  const last = game.q.idx >= game.q.stages.length - 1 || out;
  $('qNext').textContent = last ? 'Continue to strategy' : 'Go to ' + game.q.stages[game.q.idx + 1];
  $('qNext').disabled = false;
  $('hud').classList.add('hidden'); $('qres').classList.remove('hidden');
}
/* ---------------- VIP replays and photo mode ----------------
   Every race is recorded (each car's position and angle, 20 times a second). From the results a VIP can watch it
   back from trackside TV cameras, a chase camera or a helicopter, follow any car, and take clean screenshots. */
const REC_HZ = 20, REC_F = 9;
function recTick() {
  if (game.replay || game.session !== 'race' || !game.cars.length) return;
  const R = game.rec && game.rec.race === game.cars ? game.rec : (game.rec = { race: game.cars, cars: game.cars.slice(), frames: [], t: [] });
  if (R.t.length && game.raceTime - R.t[R.t.length - 1] < 1 / REC_HZ - 1e-6) return;
  if (R.t.length > REC_HZ * 60 * 20) return;   // 20 minutes is plenty
  const f = new Float32Array(R.cars.length * REC_F);
  R.cars.forEach((c, k) => { const g = c.group, o = k * REC_F; f[o] = g.position.x; f[o + 1] = g.position.y; f[o + 2] = g.position.z; f[o + 3] = g.rotation.x; f[o + 4] = g.rotation.y; f[o + 5] = g.rotation.z; f[o + 6] = c.steer || 0; f[o + 7] = c.v || 0; f[o + 8] = g.visible ? 1 : 0; });
  R.frames.push(f); R.t.push(game.raceTime);
}
const RP_SPEEDS = [0.25, 0.5, 1, 2, 4], RP_CAMS = ['TV', 'Chase', 'Heli'];
function startReplay() {
  const R = game.rec; if (!R || R.t.length < 10 || !isVip()) return;
  const T = game.T, cams = [];
  for (let m = 0; m < T.length; m += 260) { const i = Math.round(m / DS) % T.N, sd = (m / 260) % 2 ? 1 : -1, l = sd * ((sd > 0 ? T.limL[i] : T.limR[i]) + 10); cams.push({ i, x: T.px[i] + T.nx[i] * l, z: T.pz[i] + T.nz[i] * l, y: elevAt(T, i) + 7.5 /* up on a gantry, above the catch fencing */ }); }
  game.replay = { t: R.t[0], speed: 2, playing: true, cam: 0, focus: Math.max(0, R.cars.indexOf(game.player)), cams, tvCam: null };
  $('results').classList.add('hidden'); $('hud').classList.add('hidden'); $('replayUi').classList.remove('hidden'); $('rpSeek').max = R.t[R.t.length - 1]; rpUi();
}
function stopReplay() { game.replay = null; $('replayUi').classList.add('hidden'); $('hud').classList.remove('hidden'); $('results').classList.remove('hidden'); }
function rpUi() {
  const P = game.replay, R = game.rec; if (!P) return;
  $('rpPlay').textContent = P.playing ? '⏸' : '▶'; $('rpSpeed').textContent = RP_SPEEDS[P.speed] + 'x'; $('rpCam').textContent = '🎥 ' + RP_CAMS[P.cam];
  $('rpCar').textContent = (R.cars[P.focus] && R.cars[P.focus].name) || '—';
}
function replayTick(dt) {
  const P = game.replay, R = game.rec, T = game.T;
  if (P.playing) P.t = Math.min(R.t[R.t.length - 1], P.t + dt * RP_SPEEDS[P.speed]);
  if (P.t >= R.t[R.t.length - 1]) P.playing = false;
  if (document.activeElement !== $('rpSeek')) $('rpSeek').value = P.t;
  $('rpTime').textContent = fmt(Math.max(0, P.t));
  let k = 0, lo = 0, hi = R.t.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (R.t[mid] <= P.t) lo = mid; else hi = mid - 1; } k = lo;
  const a = R.frames[k], b = R.frames[Math.min(k + 1, R.frames.length - 1)], span = (R.t[Math.min(k + 1, R.t.length - 1)] - R.t[k]) || 1, u = Math.min(1, Math.max(0, (P.t - R.t[k]) / span));
  const L = (x, y) => x + (y - x) * u, LA = (x, y) => x + angDiff(y, x) * u;
  R.cars.forEach((c, n) => {
    const o = n * REC_F, g = c.group; if (!g) return;
    g.position.set(L(a[o], b[o]), L(a[o + 1], b[o + 1]), L(a[o + 2], b[o + 2])); g.rotation.order = 'YXZ'; g.rotation.set(LA(a[o + 3], b[o + 3]), LA(a[o + 4], b[o + 4]), LA(a[o + 5], b[o + 5]));
    g.visible = a[o + 8] > 0.5; const v = L(a[o + 7], b[o + 7]), st = L(a[o + 6], b[o + 6]);
    for (const w of c.wheels || []) { if (P.playing) w.spin.rotation.x += v * dt * RP_SPEEDS[P.speed] / 0.33; if (w.front) w.pivot.rotation.y = st * 0.35; }
    if (c.lodProxy) setCarLod(c, Math.hypot(g.position.x - camera.position.x, g.position.z - camera.position.z) > 42);
    if ((c.trailCol || c.trailRainbow) && P.playing) trailTick(c, dt);
  });
  // camera
  const f = R.cars[P.focus] || R.cars[0], fg = f.group, fp = fg.position;
  if (P.cam === 0) {   // trackside TV cameras: the next camera ahead picks the car up, then the next one takes over
    let best = null, bd = 1e9;
    for (const cm of P.cams) { const d = Math.hypot(cm.x - fp.x, cm.z - fp.z); const ahead = (cm.x - fp.x) * Math.sin(fg.rotation.y) + (cm.z - fp.z) * Math.cos(fg.rotation.y); if (ahead > -45 && d < bd) { bd = d; best = cm; } }
    if (best) { camera.position.set(best.x, best.y, best.z); camera.lookAt(fp.x, fp.y + 0.6, fp.z); camera.fov = Math.max(8, Math.min(55, 1400 / Math.max(10, bd))); }
  } else if (P.cam === 1) {
    const h = fg.rotation.y; camera.position.set(fp.x - Math.sin(h) * 9, fp.y + 3, fp.z - Math.cos(h) * 9); camera.lookAt(fp.x + Math.sin(h) * 5, fp.y + 1, fp.z + Math.cos(h) * 5); camera.fov = 60;
  } else {
    const h = fg.rotation.y; camera.position.set(fp.x - Math.sin(h) * 30 + Math.cos(h) * 18, fp.y + 34, fp.z - Math.cos(h) * 30 - Math.sin(h) * 18); camera.lookAt(fp.x, fp.y, fp.z); camera.fov = 45;
  }
  camera.updateProjectionMatrix();
  focus.set(fp.x, fp.y, fp.z);
}
function replayPhoto() {
  // a clean frame with no buttons: render once and grab the picture straight away
  $('replayUi').classList.add('hidden');
  world.update(0.016, focus, camera); renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  $('replayUi').classList.remove('hidden');
  $('photoImg').src = url; $('photoSave').href = url; $('photoSave').download = 'apexgp-' + (game.T.def.id || 'photo') + '-' + Date.now() + '.png'; $('photoBox').classList.remove('hidden');
}

function showResults() {
  const Tr = game.T, champ = champMode();
  if (!game.xpGiven && game.player && game.session === 'race') {
    game.xpGiven = true;
    const p = game.player, pos = positionOf(p), n = game.cars.length, laps = clamp(Math.floor((p.prog || 0) / Tr.N), 0, game.laps || 0);
    const base = p.dnf ? 10 : 40 + Math.max(0, n - pos) * 12 + Math.min(laps, 60) * 8 + (pos === 1 ? 100 : pos <= 3 ? 40 : 0) + (game.mp ? 50 : 0);
    game.xpGain = addXp(base);
  }
  // two-compound rule for dry races
  if (game.laps >= 5 && !game.mp) for (const c of game.cars) { const st = c.stints || []; if (!c.dnf && !st.some(x => !SLICK(x)) && new Set(st).size < 2 && !c.rulePen) { c.rulePen = true; c.penalty += 30; } }
  const rows = game.cars.map(c => {
    let t = c.finishTime, est = false;
    if (!c.finished && !c.dnf) { t = game.raceTime + (game.laps * Tr.N - c.prog) * DS / Math.max(Math.abs(c.v), 30); est = true; }
    return { c, t: c.dnf ? Infinity : t + c.penalty, est };
  }).sort((a, b) => (a.t - b.t) || (b.c.prog - a.c.prog));
  let fl = Infinity; rows.forEach(r => fl = Math.min(fl, r.c.bestLap));
  const pIdx = rows.findIndex(r => r.c.isPlayer) + 1, pr = rows[pIdx - 1];
  $('resTitle').textContent = pr.c.dnf ? 'Retired' : pIdx === 1 ? 'Victory!' : 'Finished P' + pIdx;
  $('resSub').textContent = (game.xpGain ? '+' + game.xpGain + ' XP' + (isVip() ? ' (VIP double)' : '') + ' · Level ' + levelOf(myXp()) + ' · ' : '') + (champ ? 'Round ' + (calIdx().indexOf(settings.track) + 1) + ' of ' + calIdx().length + ' · ' : '') + Tr.def.name + ' · ' + game.laps + ' laps';
  let html = '<tr><th>Pos</th><th>Driver</th><th>Team</th><th>Time</th><th>Best lap</th><th>Tyres</th>' + (champ ? '<th>Pts</th>' : '') + '</tr>';
  rows.forEach((r, k) => {
    const time = r.c.dsq ? 'DSQ' : r.c.wrecked ? 'WRECKED' : r.c.dnf ? 'DNF' : game.derby ? (k === 0 ? 'WINNER' : Math.round(r.c.hp ?? 100) + '% left') : k === 0 ? fmt(r.t) : '+' + (r.t - rows[0].t).toFixed(3) + (r.est ? '*' : '');
    const pts = !r.c.dnf && POINTS[k] ? POINTS[k] : 0;
    html += '<tr class="' + (r.c.isPlayer ? 'me' : '') + '"><td>' + (r.c.dnf ? '-' : k + 1) + '</td><td><span class="sw" style="background:' + r.c.color + '"></span>' + r.c.name + '</td><td>' + r.c.team + '</td><td>' + time + (r.c.penalty ? ' <span class="pen">(+' + r.c.penalty + 's)</span>' : '') + '</td><td class="' + (r.c.bestLap === fl ? 'fl' : '') + '">' + fmt(r.c.bestLap) + '</td><td>' + (r.c.stints || []).map(s => '<i class="tb sm" style="--tc:' + COMP[s].color + '">' + COMP[s].s + '</i>').join('') + '</td>' + (champ ? '<td><b>' + (pts ? '+' + pts : '') + '</b></td>' : '') + '</tr>';
    r.pts = pts;
  });
  $('resTable').innerHTML = html;
  if (game.mp && game.mp.oc) ocSubmitResults(rows);
  $('champBox').classList.add('hidden'); $('champFullBtn').classList.add('hidden');
  $('rAgain').textContent = 'Race again';
  if (champ) {
    const s = game.season;
    rows.forEach(r => { s.pts[r.c.code] = (s.pts[r.c.code] || 0) + r.pts; });
    // keep the whole season: every driver's finish and points at every round, and who drives for which team
    s.who = s.who || {}; s.results = s.results || [];
    rows.forEach(r => { s.who[r.c.code] = [r.c.isPlayer ? 'You' : r.c.name, r.c.team, r.c.color]; });
    const flr = rows.reduce((b, r) => (r.c.bestLap < (b ? b.c.bestLap : Infinity) && !r.c.dnf ? r : b), null);
    if (settings.mode === 'career') careerAfterRace(rows, s);
    s.results[s.round] = { t: Tr.def.id, r: rows.map((r, k) => [r.c.code, r.c.dsq ? 'DSQ' : r.c.dnf ? 'DNF' : k + 1, r.pts]), fl: flr ? flr.c.code : null };
    s.round++; s.finished = s.round >= calIdx().length; saveSeason(s);
    const names = { YOU: ['You', LIVERIES[myLivery()]] };
    s.lineup.forEach((l, k) => { names[DRIVERS[l.di][1]] = [DRIVERS[l.di][0], k === 0 ? LIVERIES[myLivery()] : TEAMS[teamIdxOf(l.di)].color]; });
    const tab = Object.entries(s.pts).sort((a, b) => b[1] - a[1]);
    const myPos = tab.findIndex(e => e[0] === 'YOU') + 1;
    $('champTitle').textContent = s.finished ? (myPos === 1 ? 'You are World Champion!' : 'Season complete: P' + myPos) : 'Championship after round ' + s.round;
    $('champTable').innerHTML = tab.slice(0, 10).map((e, k) => '<tr class="' + (e[0] === 'YOU' ? 'me' : '') + '"><td>' + (k + 1) + '</td><td><span class="sw" style="background:' + names[e[0]][1] + '"></span>' + names[e[0]][0] + '</td><td><b>' + e[1] + '</b></td></tr>').join('') + (myPos > 10 ? '<tr class="me"><td>' + myPos + '</td><td>You</td><td><b>' + s.pts.YOU + '</b></td></tr>' : '');
    $('champBox').classList.remove('hidden');
    $('champFullBtn').classList.remove('hidden');
    if (settings.mode === 'career') { if (s.finished) careerSeasonEnd(s); if (game.careerNote) $('champTitle').insertAdjacentHTML('afterend', '<div class="crNote">' + game.careerNote + '</div>'); }
    $('rAgain').textContent = s.finished ? 'New season' : 'Next round: ' + TRACKS[calIdx()[s.round]].name;
    if (settings.mode === 'career') $('rAgain').textContent = s.finished ? 'Season review & offers' : 'Next round: ' + TRACKS[calIdx()[s.round]].name;
  }
  $('rReplay').classList.toggle('hidden', !(isVip() && game.rec && game.rec.t.length > 10 && game.rec.race === game.cars));
  $('results').classList.remove('hidden');
}


/* ---------------- Career mode (VIP): join an F1 team, pick your teammate, develop the car, season after season ----------------
   Every team's car has four ratings (engine, aero, chassis, reliability) that set its real performance on track.
   You earn R&D points every race (more for a bigger budget and for scoring points) and spend them on upgrades;
   the other teams develop their cars through the season too. At the end of a season your reputation decides
   which teams offer you a seat. */
const CAREER_KEY = 'apexgp-career';
// 2026 starting cars [engine, aero, chassis, reliability] and budgets, in TEAMS order
const CAREER_BASE = [[93, 93, 92, 90], [90, 89, 88, 84], [89, 90, 89, 86], [94, 91, 91, 91], [86, 80, 81, 80], [93, 75, 76, 82], [93, 80, 82, 85], [89, 79, 80, 84], [84, 78, 79, 78], [90, 77, 78, 83], [90, 72, 73, 76]];
const CAREER_BUDGET = [1, 1, 0.95, 1, 0.95, 0.8, 0.85, 0.75, 0.9, 0.7, 0.85];
const CR_STATS = [['e', 'Engine', 'Top speed and acceleration'], ['a', 'Aerodynamics', 'Cornering grip'], ['c', 'Chassis', 'Braking and handling'], ['r', 'Reliability', 'Fewer mechanical failures']];
const loadCareer = () => { const C = store.json(CAREER_KEY, null); if (C && !C.w) { C.w = crMigrate(C); store.set(CAREER_KEY, JSON.stringify(C)); } return C; };
/* the career "world": a pool of every driver (F1 grid, reserves, juniors, and new rookies each year),
   their current skills, and the 22 seats (seat k belongs to team k>>1; -1 is you) */
function crFreshWorld() {
  const pool = F1_GRID.drivers.map((d, i) => [d[0], d[1], F1_GRID.nums[i], CR_BORN[d[1]] || 1998, 2026]).concat(CR_JUNIORS.map(j => j.slice(0, 5)));
  const sk = {}; pool.forEach(d => sk[d[1]] = PERSONA[d[1]] ? PERSONA[d[1]][0] : 0.78);
  return { pool, sk, grid: F1_GRID.drivers.map((_, i) => i), ret: {}, news: [] };
}
function crMigrate(C) {   // careers saved before the driver market existed
  const W = crFreshWorld();
  if (C.out !== undefined) W.grid[C.out] = -1;
  for (const di in C.seat || {}) if (+di !== C.mate) { const a = W.grid.indexOf(+di), b = W.grid.indexOf(C.mate); if (a >= 0 && b >= 0) { W.grid[a] = C.mate; W.grid[b] = +di; } }
  return W;
}
const crFree = (W, year) => W.pool.map((_, i) => i).filter(i => !W.grid.includes(i) && !W.ret[W.pool[i][1]] && W.pool[i][4] <= year);
const crSeatsOf = (W, t) => [W.grid[t * 2], W.grid[t * 2 + 1]];
const crAge = (W, i, year) => year - W.pool[i][3];
// career mode uses its own driver list and seats; any other mode gets the real 2026 grid back
function crSync() {
  if (SER.id !== 'f1') { CR_SK = null; return; }
  const C = settings.mode === 'career' ? loadCareer() : null;
  if (C && C.w) {
    const W = C.w; DRIVERS = W.pool; CAR_NUMS = W.pool.map(d => d[2]); CR_SK = W.sk;
    FIXED_TEAMS = W.pool.map((_, i) => { const k = W.grid.indexOf(i); return k < 0 ? -1 : k >> 1; });
  } else { DRIVERS = F1_GRID.drivers; CAR_NUMS = F1_GRID.nums; CR_SK = null; FIXED_TEAMS = DRIVERS.map((_, i) => Math.floor(i / 2)); }
  TEAM_MAP = FIXED_TEAMS.slice();
}
/* the off-season: drivers age (young ones improve, veterans fade), some retire, new rookies appear, and teams change drivers */
function crOffSeason(C) {
  const W = C.w, Y = C.year + 1, news = [], nm = i => W.pool[i][0], rank = crRank(C), r = Math.random;
  W.pool.forEach((d, i) => {
    const age = Y - d[3]; if (W.ret[d[1]]) return;
    const dv = age <= 22 ? 0.01 + r() * 0.02 : age <= 25 ? r() * 0.015 : age <= 31 ? -0.005 + r() * 0.013 : age <= 35 ? -r() * 0.012 : -0.008 - r() * 0.012;
    W.sk[d[1]] = clamp(+(W.sk[d[1]] + dv).toFixed(3), 0.62, 0.99);
  });
  // retirements: veterans, and drivers left without a seat for too long
  W.grid.forEach((i, k) => {
    if (i < 0) return; const age = Y - W.pool[i][3];
    if (age >= 36 && r() < 0.12 + (age - 36) * 0.13) { W.ret[W.pool[i][1]] = C.year; W.grid[k] = null; news.push('👋 ' + nm(i) + ' retires from F1 at ' + age); }
  });
  W.pool.forEach((d, i) => { if (!W.grid.includes(i) && !W.ret[d[1]] && d[4] < C.year && Y - d[3] >= 31 && r() < 0.5) W.ret[d[1]] = C.year; });
  // two new rookies from the junior series every year
  const FN = ['Mateo', 'Luca', 'Noah', 'Kai', 'Elias', 'Theo', 'Rafael', 'Oskar', 'Hugo', 'Jonah', 'Felix', 'Tomas', 'Leon', 'Ruben', 'Nico', 'Aiden', 'Emil', 'Marco', 'Sami', 'Kenta'];
  const LN = ['Varga', 'Lindqvist', 'Moreau', 'Okafor', 'Castell', 'Brandt', 'Ferreira', 'Halloran', 'Kowal', 'Sato', 'Novak', 'Delacroix', 'Rinaldi', 'Ashford', 'Mendez', 'Haugen', 'Petrov', 'Calloway', 'Ibarra', 'Wexley'];
  for (let n = 0; n < 2; n++) {
    const ln = LN[Math.floor(r() * LN.length)], name = FN[Math.floor(r() * FN.length)] + ' ' + ln;
    let code = ln.slice(0, 3).toUpperCase(), q = 0; while (W.pool.some(d => d[1] === code)) code = ln.slice(0, 2).toUpperCase() + String.fromCharCode(65 + q++);
    let num = 2 + Math.floor(r() * 97); while (W.pool.some(d => d[2] === num && !W.ret[d[1]])) num = 2 + Math.floor(r() * 97);
    W.pool.push([name, code, num, Y - 18 - Math.floor(r() * 2), Y]); W.sk[code] = +(0.72 + r() * 0.07).toFixed(3);
    news.push('🌟 New junior: ' + name + ' (' + Math.round(W.sk[code] * 100) + ')');
  }
  const val = i => W.sk[W.pool[i][1]] + (Y - W.pool[i][3] <= 23 ? 0.012 : 0);
  // empty seats go to the best driver available, best teams first
  for (const t of rank) for (let k = t * 2; k <= t * 2 + 1; k++) if (W.grid[k] === null) {
    const f = crFree(W, Y).sort((a, b) => val(b) - val(a))[0]; if (f === undefined) continue;
    W.grid[k] = f; news.push('✍️ ' + TEAMS[t].name + ' sign ' + nm(f));
  }
  // teams drop a weak driver when a clearly better one is free (not your own team: you choose your teammate)
  let swaps = 0;
  for (const t of rank.slice().reverse()) {
    if (swaps >= 3 || t === C.team) continue;
    const seats = [t * 2, t * 2 + 1].filter(k => W.grid[k] >= 0).sort((a, b) => val(W.grid[a]) - val(W.grid[b])), k = seats[0]; if (k === undefined) continue;
    const f = crFree(W, Y).sort((a, b) => val(b) - val(a))[0];
    if (f !== undefined && val(f) > val(W.grid[k]) + 0.025) { news.push('🔁 ' + TEAMS[t].name + ': ' + nm(f) + ' replaces ' + nm(W.grid[k])); W.grid[k] = f; swaps++; }
  }
  // top teams poach the stars of slower teams
  let poach = 0;
  for (const t of rank.slice(0, 4)) {
    if (poach >= 2 || t === C.team) continue;
    const mine = [t * 2, t * 2 + 1].filter(k => W.grid[k] >= 0).sort((a, b) => W.sk[W.pool[W.grid[a]][1]] - W.sk[W.pool[W.grid[b]][1]])[0]; if (mine === undefined) continue;
    let best = -1, bv = W.sk[W.pool[W.grid[mine]][1]] + 0.03;
    W.grid.forEach((i, k) => { const tk = k >> 1; if (i >= 0 && tk !== C.team && rank.indexOf(tk) > rank.indexOf(t) && W.sk[W.pool[i][1]] > bv) { bv = W.sk[W.pool[i][1]]; best = k; } });
    if (best >= 0) { const a = W.grid[mine]; news.push('🚀 ' + nm(W.grid[best]) + ' moves up to ' + TEAMS[t].name + ', ' + nm(a) + ' goes to ' + TEAMS[best >> 1].name); W.grid[mine] = W.grid[best]; W.grid[best] = a; poach++; }
  }
  W.news = news;
}
const saveCareer = C => store.set(CAREER_KEY, JSON.stringify(C));
const crOverall = v => v.e * 0.3 + v.a * 0.4 + v.c * 0.3;
const crRank = C => C.car.map((v, t) => [t, crOverall(v)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
const crCost = v => Math.round(8 + Math.max(0, v - 70) * 0.4);
const crDrv = (di, W) => W ? Math.round(W.sk[W.pool[di][1]] * 100) : Math.round(personaOf(DRIVERS[di][1]).skill * 100);
const crAim = k => ['Win the championship', 'Win the championship', 'Win races', 'Podiums', 'Regular points', 'Regular points', 'Points finishes', 'Points finishes', 'Fight for points', 'Beat the backmarkers', 'Escape last place'][k] || 'Points finishes';
function careerSpec(C, t) {
  const v = C.car[t] || { e: 85, a: 85, c: 85, r: 85 }, b = CLASSES.f1;
  return Object.assign({}, b, { vmax: b.vmax * (1 + (v.e - 85) * 0.002), power: b.power * (1 + (v.e - 85) * 0.004), grip: b.grip * (1 + (v.a - 85) * 0.0028 + (v.c - 85) * 0.0008), brake: b.brake * (1 + (v.c - 85) * 0.003) });
}
const careerNeedsSetup = () => { const C = loadCareer(), s = loadSeason(); return !C || C.offers || (s && s.finished); };
function careerStartLabel() { const C = loadCareer(), s = loadSeason(); if (!C) return 'Start your career'; if (careerNeedsSetup()) return 'Season review & offers'; return 'Start Round ' + ((s ? s.round : 0) + 1) + (s ? '' : ' · ' + C.year); }
function careerNewSeason() {
  crSync(); const C = loadCareer(), lineup = [{ di: C.mate, rating: 1 }].concat(C.w.grid.filter(i => i !== null && i >= 0 && i !== C.mate).map(di => ({ di, rating: 1 })));
  const s = { round: 0, laps: C.laps, ai: C.ai, opp: lineup.length, lineup, pts: { YOU: 0 }, finished: false, year: C.year };
  lineup.forEach(l => s.pts[DRIVERS[l.di][1]] = 0);
  saveSeason(s); return s;
}
function careerMenu() {
  const C = loadCareer(), s = loadSeason(), el = $('careerInfo');
  if (SER.id !== 'f1') { el.innerHTML = 'Career mode is Formula 1.'; return; }
  settings.track = s && !s.finished ? calIdx()[s.round] ?? realCal()[0] : realCal()[0];
  $('careerDevBtn').classList.toggle('hidden', !C); $('careerStandBtn').classList.toggle('hidden', !(s && s.round > 0)); $('careerQuit').classList.toggle('hidden', !C);
  if (!C) { el.innerHTML = 'Sign for a Formula 1 team, choose your teammate, develop your car and race season after season.<br><small>Uses the laps and AI skill above. Full 22-car grid, ' + realCal().length + ' rounds.</small>'; return; }
  const T = TEAMS[C.team], rk = crRank(C).indexOf(C.team) + 1, tab = s ? Object.entries(s.pts).sort((a, b) => b[1] - a[1]) : [], me = tab.findIndex(e => e[0] === 'YOU') + 1;
  let duel = [0, 0]; (s && s.results || []).forEach(R => { if (!R) return; const a = R.r.findIndex(x => x[0] === 'YOU'), b = R.r.findIndex(x => x[0] === DRIVERS[C.mate][1]); if (a >= 0 && b >= 0) duel[a < b ? 0 : 1]++; });
  el.innerHTML = '<div class="crHead"><span class="sw" style="background:' + T.color + '"></span><b>' + esc(T.name) + '</b> · ' + C.year + ' season' + (C.hist.length ? ' · year ' + (C.hist.length + 1) : '') + '</div>' +
    (s && !s.finished ? 'Round <b>' + (s.round + 1) + '</b> of ' + realCal().length + ' · ' + (s.round ? 'P' + me + ' with <b>' + (s.pts.YOU || 0) + '</b> pts' : 'season not started') + '<br>' : '') +
    'Teammate: <b>' + esc(DRIVERS[C.mate][0]) + '</b> (' + crDrv(C.mate) + ')' + (s && s.round ? ' · you lead ' + duel[0] + '–' + duel[1] : '') + '<br>' +
    'Car: <b>' + rk + getOrd(rk) + '</b> fastest on the grid · team goal: ' + crAim(CAREER_BASE.map((v, t) => [t, crOverall({ e: v[0], a: v[1], c: v[2] })]).sort((a, b) => b[1] - a[1]).findIndex(x => x[0] === C.team)) + '<br>' +
    'R&D points: <b>' + C.rd + '</b> · reputation <b>' + Math.round(C.rep) + '</b>/100' + careerTotals(C, s);
}
/* career record: world titles, wins, podiums and points over every season (the season in progress included), plus a line per season */
function careerTotals(C, s) {
  const H = C.hist || [], live = { w: 0, pod: 0, pts: 0, n: 0 };
  if (s && !s.finished) {
    (s.results || []).forEach(R => { if (!R || !R.r) return; const me = R.r.find(x => x[0] === 'YOU'); if (!me) return; live.n++; if (me[1] === 1) live.w++; if (typeof me[1] === 'number' && me[1] <= 3) live.pod++; });
    live.pts = (s.pts && s.pts.YOU) || 0;
  }
  const sum = f => H.reduce((a, h) => a + (h[f] || 0), 0);
  const titles = H.filter(h => h.champ).length, wins = sum('w') + live.w, pods = sum('pod') + live.pod, pts = sum('pts') + live.pts;
  const best = H.length ? Math.min(...H.map(h => h.pos)) : 0, teams = new Set(H.map(h => h.team).concat(C.team)).size;
  let html = '<div class="crReview"><b>Career record</b><br>🏆 World titles: <b>' + titles + '</b> · Wins: <b>' + wins + '</b> · Podiums: <b>' + pods + '</b> · Points: <b>' + pts + '</b><br>' +
    'Seasons: <b>' + (H.length + (live.n ? 1 : 0)) + '</b> · Teams: <b>' + teams + '</b>' + (best ? ' · Best championship finish: <b>P' + best + '</b>' : '');
  if (H.length) html += '<br><small>' + H.map(h => h.year + ' ' + esc(TEAMS[h.team] ? TEAMS[h.team].name : '') + ': ' + (h.champ ? '🏆 ' : '') + 'P' + h.pos + ', ' + h.pts + ' pts, ' + h.w + ' wins, ' + h.pod + ' podiums').join('<br>') + '</small>';
  return html + '</div>';
}
const getOrd = n => (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
/* reliability: each car may suffer a failure at some point in the race (players a little less often) */
function careerRaceStart() {
  game.careerFail = null; game.careerNote = '';
  if (settings.mode !== 'career' || game.mp) return;
  const C = loadCareer(); if (!C) return;
  const dur = (game.laps || 5) * (game.lapEst || 90), f = clamp((game.laps || 5) / 15, 0.3, 1.5);
  game.careerFail = [];
  for (const c of game.cars) {
    const v = C.car[c.teamIdx] || C.car[C.team]; if (!v) continue;
    if (Math.random() < (100 - v.r) * 0.0016 * f * (c.isPlayer ? 0.5 : 1)) game.careerFail.push([c, dur * (0.15 + Math.random() * 0.75)]);
  }
}
function careerTick() {
  for (const F of game.careerFail) {
    const [c, t] = F; if (!t || game.raceTime < t || c.dnf || c.finished) continue;
    F[1] = 0; const what = ['an engine failure', 'a hydraulics problem', 'a gearbox failure', 'a power unit failure', 'a brake failure'][Math.floor(Math.random() * 5)];
    retire(c, 'mechanical');
    if (c.isPlayer) radio('We have ' + what + '. Box, box, retire the car. Sorry.', 'bad', 7);
    else if (c.mate) radio('Your teammate ' + c.code + ' is out with ' + what + '.', 'warn', 5);
    else radio(c.code + ' retires with ' + what + '.', 'info', 4);
  }
}
function careerAfterRace(rows, s) {
  const C = loadCareer(); if (!C) return;
  const teamPts = rows.filter(r => r.c.isPlayer || r.c.mate).reduce((a, r) => a + r.pts, 0);
  const gain = Math.round(5 * CAREER_BUDGET[C.team] + 2 + teamPts * 0.35);
  C.rd += gain;
  // rival teams develop too, mostly where their car is weakest
  const moves = [];
  C.car.forEach((v, t) => {
    if (t === C.team) return;
    let amt = CAREER_BUDGET[t] * (0.25 + Math.random() * 0.3);
    const keys = ['e', 'a', 'c', 'r'].sort((x, y) => v[x] - v[y]), k = Math.random() < 0.6 ? keys[0] : keys[Math.floor(Math.random() * 4)];
    amt *= clamp((100 - v[k]) / 25, 0.2, 1.2); v[k] = Math.min(99, +(v[k] + amt).toFixed(2));
    if (amt > 0.4) moves.push(TEAMS[t].name);
  });
  saveCareer(C);
  game.careerNote = '🔧 R&D +' + gain + ' points (now ' + C.rd + ')' + (moves.length ? ' · upgrades this weekend: ' + esc(moves.slice(0, 3).join(', ')) : '');
}
function careerSeasonEnd(s) {
  const C = loadCareer(); if (!C || C.offers) return;
  const { drivers, teams } = champTables(s), me = drivers.findIndex(d => d.code === 'YOU') + 1, tp = teams.findIndex(t => t.drv.includes('YOU')) + 1;
  const expect = CAREER_BASE.map((v, t) => [t, crOverall({ e: v[0], a: v[1], c: v[2] })]).sort((a, b) => b[1] - a[1]).findIndex(x => x[0] === C.team) + 1;
  const mateD = drivers.findIndex(d => d.code === DRIVERS[C.mate][1]) + 1, my = drivers[me - 1] || { w: 0, pod: 0, pts: 0 };
  C.rep = clamp(C.rep + (expect - tp) * 4 + (me <= 3 ? 10 : 0) + (me === 1 ? 10 : 0) + (me < mateD ? 6 : -6) + my.w * 2, 5, 100);
  C.hist.push({ year: C.year, team: C.team, pos: me, pts: my.pts, w: my.w, pod: my.pod, tp, champ: me === 1 });
  crOffSeason(C); C.offers = true; saveCareer(C); crSync();
}
/* ---- career screens: pick a team (first season, or from your offers), then your teammate; car development ---- */
let crUi = { step: 'team', team: -1 };
function careerOpen(step) {
  const C = loadCareer();
  crUi = { step: step || (C && !C.offers && !careerNeedsSetup() ? 'dev' : 'team'), team: -1 };
  careerRender(); $('careerUI').classList.remove('hidden');
}
function careerTeamsInfo(C, W) {
  const cars = C ? C.car : CAREER_BASE.map(v => ({ e: v[0], a: v[1], c: v[2], r: v[3] }));
  const order = cars.map((v, t) => [t, crOverall(v)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  return TEAMS.map((T, t) => {
    const rank = order.indexOf(t), need = Math.max(0, 80 - rank * 6), drv = crSeatsOf(W, t).filter(i => i !== null);
    const offer = !C || !C.hist.length ? true : t === C.team ? C.rep >= 25 : C.rep >= need;
    return { t, T, v: cars[t], rank, need, drv, offer };
  });
}
function careerRender() {
  const C = loadCareer(), W = C ? C.w : (crUi.w = crUi.w || crFreshWorld()), Y = C ? (C.offers ? C.year + 1 : C.year) : 2026, box = $('crBody'), bar = (v, col) => '<span class="crBar"><i style="width:' + clamp((v - 65) / 35 * 100, 3, 100) + '%;background:' + (col || 'var(--acc)') + '"></i></span>';
  if (crUi.step === 'team') {
    const last = C && C.hist.length ? C.hist[C.hist.length - 1] : null;
    $('crTitle').textContent = C && C.offers ? 'Season ' + C.year + ' review · choose your team for ' + (C.year + 1) : 'Career · choose your team';
    let html = '';
    if (last) html += '<div class="crReview">' + (last.champ ? '🏆 <b>WORLD CHAMPION!</b> ' : '') + 'You finished <b>P' + last.pos + '</b> with ' + last.pts + ' pts (' + last.w + ' wins, ' + last.pod + ' podiums). ' + esc(TEAMS[last.team].name) + ' were P' + last.tp + ' in the constructors. Reputation now <b>' + Math.round(C.rep) + '</b>/100.</div>';
    if (C && C.offers && C.w.news && C.w.news.length) html += '<details class="crNews" open><summary>Driver market for ' + (C.year + 1) + '</summary>' + C.w.news.map(n => '<div>' + esc(n) + '</div>').join('') + '</details>';
    html += '<div class="crTeams">' + careerTeamsInfo(C && C.offers ? C : null, W).map(I => {
      const ov = crOverall(I.v), b = CAREER_BUDGET[I.t];
      return '<button class="crTeam' + (I.offer ? '' : ' off') + '" data-t="' + I.t + '"><span class="crStripe" style="background:' + I.T.color + '"></span><b>' + esc(I.T.name) + '</b>' +
        '<small>Car ' + (I.rank + 1) + getOrd(I.rank + 1) + ' ' + bar(ov, I.T.color) + '</small>' +
        '<small>Budget: ' + (b >= 0.95 ? 'Big' : b >= 0.85 ? 'Medium' : 'Small') + ' · Goal: ' + crAim(I.rank) + '</small>' +
        '<small>' + I.drv.map(d => d < 0 ? '<b>You</b>' : esc(W.pool[d][0]) + ' ' + crDrv(d, W)).join(' · ') + '</small>' +
        (I.offer ? (C && C.offers && I.t === C.team ? '<em>Contract extension offered</em>' : C && C.offers ? '<em>Offer on the table</em>' : '') : '<em class="no">Needs reputation ' + I.need + '</em>') + '</button>';
    }).join('') + '</div>';
    box.innerHTML = html;
    box.querySelectorAll('.crTeam').forEach(b => b.onclick = () => { if (b.classList.contains('off')) return; crUi.team = +b.dataset.t; crUi.step = 'mate'; careerRender(); });
  } else if (crUi.step === 'mate') {
    const t = crUi.team, T = TEAMS[t], own = crSeatsOf(W, t).filter(i => i !== null && i >= 0);
    const others = W.grid.filter(i => i !== null && i >= 0 && !own.includes(i)).sort((a, b) => crDrv(b, W) - crDrv(a, W));
    const free = crFree(W, Y).sort((a, b) => crDrv(b, W) - crDrv(a, W));
    $('crTitle').textContent = T.name + ' · choose your teammate';
    const row = (di, note) => '<button class="crDrv" data-d="' + di + '"><b>' + esc(W.pool[di][0]) + '</b><span>' + note + ' · age ' + crAge(W, di, Y) + '</span><span class="crRate">' + crDrv(di, W) + bar(crDrv(di, W), '#22c55e') + '</span></button>';
    box.innerHTML = '<p class="crHelp">You take one of the two seats. Keep one of ' + esc(T.name) + "'s drivers, sign someone from another team (their old team gets the driver you replace), or give a junior their F1 debut. Young drivers improve every season; veterans slow down and retire.</p>" +
      '<h4>' + esc(T.name) + ' drivers</h4>' + (own.length ? own.map(di => row(di, 'Current ' + esc(T.name) + ' driver')).join('') : '<p class="crHelp">No drivers under contract.</p>') +
      '<h4>Sign from another team</h4>' + others.map(di => row(di, esc(TEAMS[W.grid.indexOf(di) >> 1].name))).join('') +
      '<h4>Juniors, reserves and free agents</h4>' + (free.length ? free.map(di => row(di, W.pool[di][4] >= Y && Y > 2026 ? '🌟 Rookie' : crAge(W, di, Y) <= 23 ? 'Junior driver' : 'Reserve / free agent')).join('') : '<p class="crHelp">Nobody available.</p>') +
      '<button class="btn" id="crBack" style="margin-top:8px">‹ Back to teams</button>';
    box.querySelectorAll('.crDrv').forEach(b => b.onclick = () => careerSign(t, +b.dataset.d));
    $('crBack').onclick = () => { crUi.step = 'team'; careerRender(); };
  } else {
    if (!C) { crUi.step = 'team'; return careerRender(); }
    const T = TEAMS[C.team], v = C.car[C.team], rk = crRank(C);
    $('crTitle').textContent = 'Car development · ' + T.name;
    let html = '<div class="crRd">R&D points available: <b>' + C.rd + '</b><small>You earn points after every race: more with a bigger budget and for scoring points. Rival teams develop their cars too.</small></div><div class="crStats">';
    for (const [k, name, desc] of CR_STATS) {
      const vals = C.car.map(x => x[k]), best = Math.max(...vals), pos = vals.slice().sort((a, b) => b - a).indexOf(v[k]) + 1, cost = crCost(v[k]);
      html += '<div class="crStat"><b>' + name + '</b><small>' + desc + '</small><div class="crNum">' + v[k].toFixed(1) + ' <span>' + pos + getOrd(pos) + ' of ' + vals.length + ' · best ' + best.toFixed(1) + '</span></div>' + bar(v[k], T.color) +
        '<button class="btn' + (C.rd >= cost && v[k] < 99 ? ' primary' : '') + '" data-k="' + k + '"' + (C.rd >= cost && v[k] < 99 ? '' : ' disabled') + '>Upgrade +1 · ' + cost + ' pts</button></div>';
    }
    html += '</div><h4>Car performance ranking</h4><table class="res crRank"><tr><th></th><th>Team</th><th>Engine</th><th>Aero</th><th>Chassis</th><th>Reliability</th><th>Overall</th></tr>' +
      rk.map((t, k) => '<tr class="' + (t === C.team ? 'me' : '') + '"><td>' + (k + 1) + '</td><td><span class="sw" style="background:' + TEAMS[t].color + '"></span>' + esc(TEAMS[t].name) + '</td>' + ['e', 'a', 'c', 'r'].map(x => '<td>' + C.car[t][x].toFixed(1) + '</td>').join('') + '<td><b>' + crOverall(C.car[t]).toFixed(1) + '</b></td></tr>').join('') + '</table>';
    box.innerHTML = html;
    box.querySelectorAll('.crStat button').forEach(b => b.onclick = () => { const C2 = loadCareer(), k = b.dataset.k, cost = crCost(C2.car[C2.team][k]); if (C2.rd < cost) return; C2.rd -= cost; C2.car[C2.team][k] = Math.min(99, +(C2.car[C2.team][k] + 1).toFixed(2)); saveCareer(C2); careerRender(); careerMenu(); });
  }
}
function careerSign(t, mate) {
  let C = loadCareer();
  const fresh = !C;
  if (fresh) store.del(seasonKey());
  if (fresh) C = { v: 1, year: 2026, rd: 15, rep: 50, hist: [], laps: settings.laps, ai: settings.ai, car: CAREER_BASE.map(v => ({ e: v[0], a: v[1], c: v[2], r: v[3] })) };
  else if (C.offers) {
    // new season: the new regulations close the field up a little; half of this year's development carries over
    C.year++; C.offers = false; C.rd = Math.round(C.rd * 0.5) + 10; C.laps = settings.laps; C.ai = settings.ai;
    C.car = C.car.map((v, i) => { const b = CAREER_BASE[i], o = {}; ['e', 'a', 'c', 'r'].forEach((k, j) => o[k] = +(b[j] + (v[k] - b[j]) * 0.5 + (Math.random() - 0.5) * 2).toFixed(2)); return o; });
    store.del(seasonKey());
  }
  // seats: you take one of the team's seats; signing a driver from another team sends one of this team's drivers there
  if (fresh) C.w = crUi.w || crFreshWorld();
  const W = C.w, me = W.grid.indexOf(-1), a = t * 2, b = t * 2 + 1;
  if (me >= 0) W.grid[me] = null;
  const own = [a, b].filter(k => W.grid[k] !== null && W.grid[k] >= 0);
  if (own.some(k => W.grid[k] === mate)) { const so = W.grid[a] === mate ? b : a; W.grid[so] = -1; }
  else {
    const from = W.grid.indexOf(mate), sorted = own.slice().sort((x, y) => crDrv(W.grid[y], W) - crDrv(W.grid[x], W));
    if (from >= 0) W.grid[from] = sorted.length ? W.grid[sorted[0]] : null;   // the better of this team's drivers takes the seat your teammate left
    W.grid[a] = -1; W.grid[b] = mate;
  }
  // any empty seat (like the one you left) goes to the best driver available
  W.grid.forEach((i, k) => { if (i !== null) return; const f = crFree(W, C.year + (fresh ? 0 : 0)).filter(x => x !== mate).sort((x, y) => crDrv(y, W) - crDrv(x, W))[0]; W.grid[k] = f === undefined ? null : f; });
  W.news = [];
  Object.assign(C, { team: t, mate }); delete C.seat; delete C.out;
  saveCareer(C);
  $('careerUI').classList.add('hidden');
  crUi.w = null; crSync();
  radio('Welcome to ' + TEAMS[t].name + '! Your teammate is ' + C.w.pool[mate][0] + '.', 'good', 6);
  refreshMenu();
}

/* ---------------- Full championship: drivers, constructors and every result of the season ---------------- */
let champTab = 'drivers';
function seasonWho(s, code) {
  if (s.who && s.who[code]) return s.who[code];
  if (code === 'YOU') return ['You', 'Your Team', LIVERIES[myLivery()]];
  const k = s.lineup.findIndex(l => DRIVERS[l.di] && DRIVERS[l.di][1] === code); if (k < 0) return [code, '-', '#888'];
  const di = s.lineup[k].di, tm = k === 0 ? null : TEAMS[FIXED_TEAMS[di]];
  return [DRIVERS[di][0], tm ? tm.name : 'Your Team', tm ? tm.color : LIVERIES[myLivery()]];
}
function champTables(s) {
  const res = s.results || [], cal = calIdx(), codes = Object.keys(s.pts);
  const st = {}; codes.forEach(c => st[c] = { code: c, pts: s.pts[c] || 0, w: 0, pod: 0, best: 99, fl: 0 });
  res.forEach(R => { if (!R) return; R.r.forEach(([c, pos]) => { const o = st[c]; if (!o || typeof pos !== 'number') return; if (pos === 1) o.w++; if (pos <= 3) o.pod++; o.best = Math.min(o.best, pos); }); if (R.fl && st[R.fl]) st[R.fl].fl++; });
  const drivers = Object.values(st).sort((a, b) => b.pts - a.pts || b.w - a.w || a.best - b.best);
  const teams = {};
  drivers.forEach(d => { const [, tn, col] = seasonWho(s, d.code); const t = teams[tn] = teams[tn] || { name: tn, color: col, pts: 0, w: 0, pod: 0, drv: [] }; t.pts += d.pts; t.w += d.w; t.pod += d.pod; t.drv.push(d.code); if (d.code === 'YOU') t.color = col; });
  return { res, cal, drivers, teams: Object.values(teams).sort((a, b) => b.pts - a.pts || b.w - a.w) };
}
function showChampFull() {
  const s = (game.state === 'race' && game.season) || loadSeason(); if (!s) return;
  const { res, cal, drivers, teams } = champTables(s), nm = c => esc(seasonWho(s, c)[0]), sw = col => '<span class="sw" style="background:' + col + '"></span>';
  const rounds = cal.map((ti, k) => ({ k, t: TRACKS[ti], R: res[k] }));
  const AB = { montecarlo: 'MCO', montreal: 'CAN', monza: 'MZA', saopaulo: 'BRA', austin: 'USA', sakhir: 'BHR', jeddah: 'SAU', spielberg: 'AUT', silverstone: 'GBR', zandvoort: 'NED', budapest: 'HUN', baku: 'AZE', mexico: 'MEX', lasvegas: 'LVG', lusail: 'QAT', mexicocity: 'MEX', yasmarina: 'ABU', abudhabi: 'ABU', suzuka: 'JPN', shanghai: 'CHN', melbourne: 'AUS', barcelona: 'ESP', madrid: 'MAD', imola: 'IMO', singapore: 'SIN', miami: 'MIA', spa: 'SPA' }, used = {};
  const ab = t => { let a = AB[t.id] || t.id.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase(); return esc(a); };
  const cell = pos => pos === undefined ? '<td class="cf-e"></td>' : typeof pos !== 'number' ? '<td class="cf-dnf">' + pos + '</td>' : '<td class="' + (pos === 1 ? 'cf-1' : pos === 2 ? 'cf-2' : pos === 3 ? 'cf-3' : pos <= 10 ? 'cf-pts' : 'cf-no') + '">' + pos + '</td>';
  const head = '<tr><th></th><th>Driver</th>' + rounds.map(r => '<th title="' + esc(r.t.name) + '">' + ab(r.t) + '</th>').join('') + '<th>Pts</th></tr>';
  let html = '';
  if (champTab === 'drivers') {
    html = '<table class="res"><tr><th>Pos</th><th>Driver</th><th>Team</th><th>Wins</th><th>Podiums</th><th>Fastest laps</th><th>Best</th><th>Pts</th></tr>' + drivers.map((d, k) => { const w = seasonWho(s, d.code); return '<tr class="' + (d.code === 'YOU' ? 'me' : '') + '"><td>' + (k + 1) + '</td><td>' + sw(w[2]) + esc(w[0]) + '</td><td>' + esc(w[1]) + '</td><td>' + d.w + '</td><td>' + d.pod + '</td><td>' + d.fl + '</td><td>' + (d.best < 99 ? 'P' + d.best : '-') + '</td><td><b>' + d.pts + '</b></td></tr>'; }).join('') + '</table>';
  } else if (champTab === 'teams') {
    html = '<table class="res"><tr><th>Pos</th><th>Team</th><th>Drivers</th><th>Wins</th><th>Podiums</th><th>Pts</th></tr>' + teams.map((t, k) => '<tr class="' + (t.drv.includes('YOU') ? 'me' : '') + '"><td>' + (k + 1) + '</td><td>' + sw(t.color) + esc(t.name) + '</td><td>' + t.drv.map(nm).join(', ') + '</td><td>' + t.w + '</td><td>' + t.pod + '</td><td><b>' + t.pts + '</b></td></tr>').join('') + '</table>';
  } else if (champTab === 'dres') {
    html = '<div class="cf-scroll"><table class="res cf-grid">' + head + drivers.map((d, k) => { const w = seasonWho(s, d.code); return '<tr class="' + (d.code === 'YOU' ? 'me' : '') + '"><td>' + (k + 1) + '</td><td class="cf-name">' + sw(w[2]) + esc(w[0]) + '</td>' + rounds.map(r => { const e = r.R && r.R.r.find(x => x[0] === d.code); return cell(e ? e[1] : r.R ? '-' : undefined); }).join('') + '<td><b>' + d.pts + '</b></td></tr>'; }).join('') + '</table></div>';
  } else {
    html = '<div class="cf-scroll"><table class="res cf-grid"><tr><th></th><th>Team</th>' + rounds.map(r => '<th title="' + esc(r.t.name) + '">' + ab(r.t) + '</th>').join('') + '<th>Pts</th></tr>' + teams.map((t, k) => '<tr class="' + (t.drv.includes('YOU') ? 'me' : '') + '"><td>' + (k + 1) + '</td><td class="cf-name">' + sw(t.color) + esc(t.name) + '</td>' + rounds.map(r => {
      if (!r.R) return '<td class="cf-e"></td>';
      const es = r.R.r.filter(x => t.drv.includes(x[0])), p = es.reduce((a, x) => a + (x[2] || 0), 0), pos = es.map(x => x[1]).filter(x => typeof x === 'number'), bp = pos.length ? Math.min(...pos) : 99;
      return '<td class="' + (bp === 1 ? 'cf-1' : bp <= 3 ? 'cf-3' : p ? 'cf-pts' : 'cf-no') + '" title="' + esc(es.map(x => seasonWho(s, x[0])[0] + ': ' + x[1]).join(', ')) + '">' + p + '<small>' + es.map(x => x[1]).join('·') + '</small></td>';
    }).join('') + '<td><b>' + t.pts + '</b></td></tr>').join('') + '</table></div>';
  }
  const done = res.filter(Boolean).length;
  $('cfTitle').textContent = (s.finished ? 'Final standings' : 'Championship after round ' + s.round) + ' · ' + SER.name;
  $('cfSub').textContent = done < s.round ? 'Full results are kept from now on (older rounds only show points).' : rounds.length + ' rounds · 25-18-15-12-10-8-6-4-2-1 points';
  $('cfBody').innerHTML = html;
  document.querySelectorAll('#cfTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === champTab));
  $('champFull').classList.remove('hidden');
}

/* ---------------- Online championships: sign up with a code, vote on race times, race online, points table ---------------- */
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ocWhen = d => new Date(d).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function ocIn(ms) {
  const m = Math.round(ms / 60000); if (m <= 0) return 'now';
  if (m < 60) return 'in ' + m + ' min'; const h = Math.floor(m / 60); if (h < 48) return 'in ' + h + 'h ' + (m % 60) + 'm'; return 'in ' + Math.floor(h / 24) + ' days';
}
const OC_OPEN_BEFORE = 15 * 60000, OC_OPEN_AFTER = 3 * 3600000;   // the race lobby opens 15 min before the time, closes 3 h after
const ocUi = { view: 'list', id: null, data: null, open: -1, draft: null, timer: 0, busy: false };
const ocTrack = id => TRACKS.find(t => t.id === id);
function ocOpen() { $('ocPanel').classList.remove('hidden'); ocShow(ocUi.id ? 'champ' : 'list'); }
function ocClose() { $('ocPanel').classList.add('hidden'); clearInterval(ocUi.timer); ocUi.timer = 0; }
function ocNeedName() {
  if (mpName() && mpName() !== 'Driver') return false;
  ocMsg('Type your driver name in the Online box first (it is used in the points table).'); return true;
}
function ocMsg(t) { const el = $('ocBody').querySelector('.ocMsg'); if (el) el.textContent = t || ''; }
async function ocTry(fn) { if (ocUi.busy) return; ocUi.busy = true; ocMsg(''); try { await fn(); } catch (e) { ocMsg(e.message || String(e)); } finally { ocUi.busy = false; } }
async function ocShow(view, id) {
  ocUi.view = view; if (id !== undefined) ocUi.id = id;
  clearInterval(ocUi.timer); ocUi.timer = 0;
  const B = $('ocBody');
  if (!OC_ON) { B.innerHTML = '<h2>Online championships</h2><p class="ocSub">Online play is not switched on for this copy of the game.</p>'; return; }
  if (view === 'list') {
    B.innerHTML = '<h2>Online championships</h2><div class="ocSub">Run a season with your mates: sign up with a code, you set the time for each race, and the points table fills in as you race.</div>' +
      '<div class="ocRow"><button class="btn primary" id="ocNew">Create a championship</button><input class="ocIn ocCode" id="ocJoinCode" maxlength="6" placeholder="CODE"><button class="btn" id="ocJoin">Sign up</button></div><div class="ocMsg"></div><h3>Your championships</h3><div id="ocMine" class="ocSub">Loading…</div>';
    $('ocNew').onclick = () => { if (!ocNeedName()) ocShow('create'); };
    $('ocJoin').onclick = () => ocTry(async () => {
      if (ocNeedName()) return; const c = $('ocJoinCode').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (c.length !== 6) return ocMsg('Championship codes are 6 letters or numbers.');
      const id = await oc.join(mpName(), c, myLivery()); ocShow('champ', id);
    });
    try {
      const list = await oc.mine();
      if (ocUi.view !== 'list') return;
      $('ocMine').innerHTML = list.length ? '' : 'None yet. Create one, or sign up with a code from a mate.';
      for (const c of list) {
        const el = document.createElement('div'); el.className = 'ocItem';
        el.innerHTML = '<div><b>' + esc(c.name) + '</b><br><small>' + esc((SERIES[c.series] || SER).name) + ' · ' + c.rounds.length + ' rounds · ' + c.laps + ' laps' + (c.quali ? ' · quali' : '') + '</small></div><small>' + c.code + (c.owner === ocMe().id ? ' · organiser' : '') + '</small>';
        el.onclick = () => ocShow('champ', c.id); $('ocMine').appendChild(el);
      }
    } catch (e) { if ($('ocMine')) $('ocMine').textContent = e.message; }
    return;
  }
  if (view === 'create') {
    const d = ocUi.draft || (ocUi.draft = { title: '', laps: settings.laps || 5, quali: true, rounds: [] });
    const cal = realCal(), all = cal.concat(TRACKS.map((_, i) => i).filter(i => !cal.includes(i)));
    B.innerHTML = '<h2>New championship</h2><div class="ocSub">' + esc(SER.name) + ' cars (change the series in the menu first if you want a different one). Races are online rooms, no AI.</div>' +
      '<div class="ocRow"><input class="ocIn" id="ocTitle" maxlength="40" placeholder="Championship name" style="flex:1" value="' + esc(d.title) + '"></div>' +
      '<div class="ocRow">Laps <select class="ocIn" id="ocLaps">' + [3, 5, 8, 10, 15, 20, 30].map(n => '<option' + (n === d.laps ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>' +
      ' Qualifying <select class="ocIn" id="ocQuali"><option value="1"' + (d.quali ? ' selected' : '') + '>On</option><option value="0"' + (d.quali ? '' : ' selected') + '>Off</option></select></div>' +
      '<h3>Calendar · ' + d.rounds.length + ' rounds</h3><div id="ocChips" class="ocRow"></div>' +
      '<div class="ocRow"><select class="ocIn" id="ocPick" style="flex:1">' + all.map(i => '<option value="' + TRACKS[i].id + '">' + esc(TRACKS[i].name) + ' · ' + esc(TRACKS[i].loc) + '</option>').join('') + '</select><button class="btn" id="ocAdd">Add</button><button class="btn" id="ocReal">Use the real ' + esc(SER.short) + ' calendar</button></div>' +
      '<div class="ocMsg"></div><div class="ocRow"><button class="btn primary" id="ocMake">Create championship</button><button class="btn" id="ocBack">Back</button></div>';
    const keep = () => { d.title = $('ocTitle').value; d.laps = +$('ocLaps').value; d.quali = $('ocQuali').value === '1'; };
    $('ocChips').innerHTML = d.rounds.length ? d.rounds.map((id, k) => '<span class="cchip"><b>' + (k + 1) + '</b>' + esc((ocTrack(id) || {}).name || id) + '<button data-k="' + k + '" data-a="up">▲</button><button data-k="' + k + '" data-a="x">✕</button></span>').join('') : '<span class="ocSub">Add tracks below.</span>';
    $('ocChips').querySelectorAll('button').forEach(b => b.onclick = () => { keep(); const k = +b.dataset.k; if (b.dataset.a === 'x') d.rounds.splice(k, 1); else if (k > 0) [d.rounds[k - 1], d.rounds[k]] = [d.rounds[k], d.rounds[k - 1]]; ocShow('create'); });
    $('ocAdd').onclick = () => { keep(); if (d.rounds.length < 40) d.rounds.push($('ocPick').value); ocShow('create'); };
    $('ocReal').onclick = () => { keep(); d.rounds = realCal().map(i => TRACKS[i].id); ocShow('create'); };
    $('ocBack').onclick = () => { keep(); ocShow('list'); };
    $('ocMake').onclick = () => ocTry(async () => {
      keep(); if (!d.title.trim()) return ocMsg('Give it a name.'); if (!d.rounds.length) return ocMsg('Add at least one track.');
      const r = await oc.create(mpName(), d.title, SER.id, d.laps, d.quali, d.rounds, myLivery());
      ocUi.draft = null; ocShow('champ', r.id);
    });
    return;
  }
  // one championship
  B.innerHTML = '<h2>Loading…</h2><div class="ocMsg"></div>';
  try { ocUi.data = await oc.load(ocUi.id); } catch (e) { B.innerHTML = '<h2>Championship</h2><div class="ocMsg">' + esc(e.message) + '</div><div class="ocRow"><button class="btn" id="ocBack">Back</button></div>'; $('ocBack').onclick = () => { ocUi.id = null; ocShow('list'); }; return; }
  ocRender();
  ocUi.timer = setInterval(async () => { if (ocUi.view !== 'champ' || ocUi.busy || document.activeElement && document.activeElement.type === 'datetime-local') return; try { ocUi.data = await oc.load(ocUi.id); ocRender(); } catch (e) { /* keep the last view */ } }, 20000);
}
function ocNextRound(data) { const done = new Set(data.results.map(r => r.round)); return data.champ.rounds.findIndex((_, k) => !done.has(k)); }
function ocRender() {
  const D = ocUi.data, C = D.champ, me = ocMe().id, isOwner = C.owner === me, member = D.members.some(m => m.player_id === me), now = Date.now();
  const next = ocNextRound(D); if (ocUi.open < 0) ocUi.open = next;
  const stand = ocStandings(D, POINTS);
  let html = '<h2>' + esc(C.name) + '</h2><div class="ocSub">' + esc((SERIES[C.series] || SER).name) + ' · ' + C.rounds.length + ' rounds · ' + C.laps + ' laps · qualifying ' + (C.quali ? 'on' : 'off') + ' · ' + D.members.length + ' signed up</div>' +
    '<div class="ocShare">Sign-up code <b>' + C.code + '</b> <small>send it to your mates</small></div>' + (member ? '' : '<div class="ocRow"><button class="btn primary" id="ocSignup">Sign up to this championship</button></div>') + '<div class="ocMsg"></div>';
  html += '<div class="ocGrid"><div><h3>Calendar</h3>';
  C.rounds.forEach((tid, k) => {
    const t = ocTrack(tid), res = D.results.find(r => r.round === k), ag = agreedSlot(D.slots, k), open = ocUi.open === k;
    let status = res ? '🏁 ' + esc((res.results[0] || {}).name || '') + ' won' : ag ? '📅 ' + ocWhen(ag.at) + ' · ' + ocIn(new Date(ag.at) - now) : 'No time set yet';
    html += '<div class="ocRound' + (k === next ? ' next' : '') + '"><div class="t" data-r="' + k + '"><span><b>R' + (k + 1) + '</b>' + esc(t ? t.name : tid) + '</span><small class="ocSub">' + status + '</small></div>';
    if (open && !res) {
      html += '<div class="ocSlot"><span class="v">' + (ag ? '<span class="lk">Race time: </span>' + ocWhen(ag.at) : (isOwner ? 'Pick the date and time for this race:' : 'The organiser has not set a time yet.')) + '</span></div>';
      if (isOwner) html += '<div class="ocSlot"><input type="datetime-local" class="ocIn" id="ocWhen" style="font-size:14px"><button id="ocProp">' + (ag ? 'Change time' : 'Set race time') + '</button></div>';
      if (ag && member && now >= new Date(ag.at) - OC_OPEN_BEFORE && now <= +new Date(ag.at) + OC_OPEN_AFTER) html += '<div class="ocRow"><button class="btn ocGo" id="ocRace">Join the race lobby</button></div>';
      else if (ag) html += '<div class="ocSub" style="font-size:13px">The race lobby opens 15 minutes before the start time.</div>';
    }
    html += '</div>';
  });
  html += '</div><div><h3>Standings</h3><table class="ocTab">' + stand.map((s, k) => '<tr class="' + (s.pid === me ? 'me' : '') + '"><td>' + (k + 1) + '</td><td><span class="sw" style="background:' + (LIVERIES[s.livery] || '#888') + '"></span>' + esc(s.name) + (s.pid === C.owner ? ' <small class="ocSub">org</small>' : '') + '</td><td>' + (s.wins ? s.wins + '🏆' : '') + '</td><td><b>' + s.pts + '</b></td></tr>').join('') + '</table>' +
    '<div class="ocSub" style="font-size:13px;margin-top:6px">25-18-15-12-10-8-6-4-2-1 points per race.</div></div></div>' +
    '<div class="ocRow" style="margin-top:14px"><button class="btn" id="ocBack">All championships</button>' + (member ? '<button class="btn" id="ocLeave">' + (isOwner ? 'Delete championship' : 'Leave') + '</button>' : '') + '</div>';
  $('ocBody').innerHTML = html;
  $('ocBack').onclick = () => { ocUi.id = null; ocUi.open = -1; ocShow('list'); };
  $('ocBody').querySelectorAll('.ocRound .t').forEach(el => el.onclick = () => { ocUi.open = ocUi.open === +el.dataset.r ? -2 : +el.dataset.r; ocRender(); });
  const reload = async () => { ocUi.data = await oc.load(ocUi.id); ocRender(); };
  if ($('ocSignup')) $('ocSignup').onclick = () => ocTry(async () => { if (ocNeedName()) return; await oc.join(mpName(), C.code, myLivery()); await reload(); });
  if ($('ocLeave')) $('ocLeave').onclick = () => ocTry(async () => {
    const b = $('ocLeave'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = isOwner ? 'Sure? Deletes it for everyone' : 'Sure?'; return; }
    await oc.leave(C.id); ocUi.id = null; ocShow('list');
  });
  $('ocBody').querySelectorAll('[data-vote]').forEach(b => b.onclick = () => ocTry(async () => { await oc.vote(+b.dataset.vote, !b.classList.contains('on')); await reload(); }));
  $('ocBody').querySelectorAll('[data-lock]').forEach(b => b.onclick = () => ocTry(async () => { await oc.lock(+b.dataset.lock); await reload(); }));
  if ($('ocProp')) $('ocProp').onclick = () => ocTry(async () => { const v = $('ocWhen').value; if (!v) return ocMsg('Pick a date and time first.'); const at = new Date(v); if (at < Date.now()) return ocMsg('Pick a time in the future.'); await oc.propose(C.id, ocUi.open, at); await reload(); });
  if ($('ocRace')) $('ocRace').onclick = () => ocEnterRace(D, ocUi.open);
}
/* go to the round's online room with the championship's car, track, laps and qualifying */
function ocEnterRace(D, round) {
  if (ocNeedName()) return;
  const C = D.champ, ti = TRACKS.findIndex(t => t.id === C.rounds[round]), ag = agreedSlot(D.slots, round);
  if (ti < 0) return ocMsg('This version of the game does not have that track. Refresh the page to update.');
  if (C.series !== settings.series) { settings.series = C.series; applySeries(C.series); }
  Object.assign(settings, { mode: 'mp', track: ti, laps: C.laps, quali: C.quali ? 'on' : 'off' }); saveSettings();
  game.ocPending = { id: C.id, code: C.code, round, name: C.name, at: +new Date(ag.at) };
  ocClose(); refreshMenu(); withLoading(() => buildTrack(ti));
  mpRandom = false; mpEnter(ocRoomCode(C.code, round), true);
}
/* host: start the championship race on time once at least two drivers are in */
function ocAutoStart() {
  const P = game.ocPending; if (!P || !net.code || game.mp) return;
  refreshStartBtn();   // keeps the countdown on the button ticking
  if (!net.isHost || net.room.length < 2) return;
  if (Date.now() >= P.at) mpHostStart();
}
/* after the race: save the finishing order to the championship (the host straight away, others as a backup) */
function ocSubmitResults(rows) {
  const O = game.mp && game.mp.oc; if (!O || game.ocSent === game.mp.race) return; game.ocSent = game.mp.race;
  const list = rows.filter(r => r.c.ocPid).map(r => ({ pid: r.c.ocPid, name: r.c.name, dnf: !!r.c.dnf }));
  const send = () => oc.result(O.id, O.round, list).then(() => radio('Result saved to the championship.', 'good', 5)).catch(() => {});
  if (net.isHost) send(); else setTimeout(send, 15000);
  game.ocPending = null;
}

/* ---------------- Menu ---------------- */
function refreshMenu() {
  crSync();
  if (!isVip()) { if (seriesVip(settings.series)) { settings.series = 'f1'; applySeries('f1'); } if (modeVip(settings.mode)) settings.mode = 'race'; if (settings.champType === 'custom') settings.champType = 'real'; }
  document.querySelectorAll('.seg[data-opt="series"] button').forEach(b => b.classList.toggle('locked', !isVip() && seriesVip(b.dataset.v)));
  document.querySelectorAll('.seg[data-opt="mode"] button').forEach(b => b.classList.toggle('locked', !isVip() && modeVip(b.dataset.v)));
  { // calendar: only this series' tracks, numbered in calendar order
    // championship: the series' real calendar; other modes: every track, the series' own calendar first
    const building = buildingCustom(), picks = idsToIdx(customCal());
    const cal = building ? [...new Set(picks)] : calIdx(), list = champMode() && !building ? cal : cal.concat(TRACKS.map((_, i) => i).filter(i => !cal.includes(i)));
    if (!list.includes(settings.track) || (trackVip(TRACKS[settings.track]) && !isVip())) settings.track = isVip() ? list[0] : (list.find(i => !trackVip(TRACKS[i])) ?? list[0]);
    // section headers: the series' calendar, then "Other tracks"
    const head = (id, html, order, show) => { let h = $(id); if (!h) { h = document.createElement('div'); h.id = id; h.className = 'calHead'; $('trackList').appendChild(h); } h.innerHTML = html; h.style.order = order; h.style.display = show ? '' : 'none'; };
    const ss = champMode() && loadSeason();
    if (building) head('calHead', 'Your custom calendar · ' + picks.length + ' round' + (picks.length === 1 ? '' : 's') + '<small>Tap any track to add it to the season (twice for a double-header)</small>', -1, true);
    else if (ss && ss.cal && !ss.finished) head('calHead', 'Custom calendar · ' + cal.length + ' rounds', -1, true);
    else head('calHead', SER.name + ' 2026 calendar · ' + cal.length + ' rounds' + (SER.missing ? '<small>Not in the game yet: ' + SER.missing.join(', ') + '</small>' : ''), -1, true);
    head('otherHead', building ? 'Add more tracks' : 'Other tracks<small>Race any series here in Quick Race, Time Trial and Online</small>', cal.length * 2 - 1, list.length > cal.length);
    document.querySelectorAll('#trackList .tcard').forEach((el, i) => { const k = list.indexOf(i); el.style.display = k < 0 ? 'none' : ''; if (k >= 0) { el.style.order = k * 2; const rounds = building ? picks.map((p, r) => p === i ? r + 1 : 0).filter(Boolean) : []; el.querySelector('.rnd').innerHTML = building ? (rounds.length ? '<span class="cnum">' + rounds.join('·') + '</span>' : '+') : k < cal.length ? String(k + 1).padStart(2, '0') : '–'; el.querySelector('.st').innerHTML = cardStats(i); } });
    $('optLmClass').classList.toggle('hidden', SER.id !== 'lemans'); $('optLegClass').classList.toggle('hidden', SER.id !== 'legend');
    $('menuSub').textContent = SER.name + ' · ' + (building ? 'custom ' + picks.length : calIdx().length) + '-round championship · ' + TRACKS.length + ' tracks';
  }
  document.querySelectorAll('.seg').forEach(seg => { const k = seg.dataset.opt; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(settings[k]) === b.dataset.v)); });
  const mode = settings.mode, s = loadSeason();
  const running = mode === 'champ' && s && !s.finished;
  ['optLaps', 'optOpp', 'optDiff'].forEach(id => $(id).style.opacity = mode === 'tt' || running ? 0.35 : 1);
  ['optQuali', 'optWx', 'optDmg'].forEach(id => $(id).style.opacity = mode === 'tt' || (running && s.cal) ? 0.35 : 1);
  $('customBox').classList.toggle('hidden', mode !== 'champ' || running);
  $('careerBox').classList.toggle('hidden', mode !== 'career'); if (mode === 'career') careerMenu();
  if (mode === 'champ' && !running) renderCustomList();
  $('seasonBox').classList.toggle('hidden', mode !== 'champ');
  refreshLeaderboard();
  $('mpBox').classList.toggle('hidden', mode !== 'mp');
  if (mode === 'mp') { ['optOpp', 'optDiff', 'optWx', 'optDmg'].forEach(id => $(id).style.opacity = 0.35); $('optQuali').style.opacity = 1; $('optLaps').style.opacity = 1; mpShareInfo(); renderRoom(); }
  if (mode === 'champ') {
    $('seasonView').classList.toggle('hidden', !(s && s.round > 0));
    if (s && !s.finished) { settings.track = calIdx()[s.round]; $('seasonInfo').innerHTML = (s.cal ? 'Custom season · ' : '') + 'Round <b>' + (s.round + 1) + '</b> of ' + calIdx().length + ' · You have <b>' + (s.pts.YOU || 0) + '</b> pts<br><small>' + s.laps + ' laps · AI ' + (s.ai ?? 50) + '/100 · ' + s.opp + ' rivals' + (s.cal ? ' · quali ' + (s.quali === 'on' ? 'on' : 'off') + ' · weather ' + s.weather + ' · damage ' + s.damage : '') + ' · your teammate: ' + DRIVERS[s.lineup[0].di][0] + '</small>'; $('newSeason').classList.remove('hidden'); }
    else if (settings.champType === 'custom') { const n = customCal().length; settings.track = idsToIdx(customCal())[0] ?? 0; $('seasonInfo').innerHTML = n ? n + ' rounds, in the order above. 25-18-15-12-10-8-6-4-2-1 points.<br><small>Uses the laps, rivals, AI skill, qualifying, weather and damage you pick here.</small>' : '<small>Pick your tracks from the list on the right.</small>'; $('newSeason').classList.add('hidden'); }
    else { settings.track = realCal()[0] ?? 0; $('seasonInfo').innerHTML = 'A ' + realCal().length + '-round season. 25-18-15-12-10-8-6-4-2-1 points.<br><small>Uses the laps, rivals and AI skill above. You get a teammate.</small>'; $('newSeason').classList.add('hidden'); }
  }
  $('startBtn').textContent = mode === 'career' ? careerStartLabel() : mode === 'tt' ? 'Start Time Trial' : mode === 'champ' ? (s && !s.finished ? 'Start Round ' + (s.round + 1) : 'Start Season') : 'Start Weekend';
  $('startBtn').disabled = mode === 'champ' && !running && settings.champType === 'custom' && !customCal().length; refreshStartBtn();
  document.querySelectorAll('#swatches button').forEach((b, k) => b.classList.toggle('on', k === myLivery()));
  $('aiSlider').value = settings.ai; $('aiVal').textContent = settings.ai; $('aiDesc').textContent = aiLabel(settings.ai);
  document.querySelectorAll('.tcard').forEach((c, k) => { c.classList.toggle('on', k === settings.track); c.classList.toggle('locked', champMode() && !buildingCustom()); });
  const d = TRACKS[settings.track];
  $('tiName').textContent = d.name; $('tiBlurb').textContent = d.loc + ' · ' + (d.type === 'street' ? 'Street circuit · ' : 'Permanent circuit · ') + d.blurb;
  const on = document.querySelector('.tcard.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}
function aiLabel(s) { return s > 175 ? 'Alien: nobody beats these' : s > 150 ? 'Superhuman' : s > 125 ? 'Beyond F1' : s > 100 ? 'Better than the best' : s < 20 ? 'Rookie' : s < 40 ? 'Amateur' : s < 60 ? 'Club racer' : s < 75 ? 'Pro' : s < 90 ? 'Elite: brakes late' : 'Legend: right on the limit'; }
function showLoading(on) { $('loading').classList.toggle('hidden', !on); }
function withLoading(fn) { showLoading(true); setTimeout(() => { try { fn(); } finally { showLoading(false); } }, 30); }
/* custom championship: the picked track ids per series */
function customCal() { const all = settings.customCals || {}; return all[SER.id] || []; }
function setCustomCal(list) { settings.customCals = Object.assign({}, settings.customCals, { [SER.id]: list.slice(0, 40) }); saveSettings(); refreshMenu(); }
function renderCustomList() {
  const ids = customCal(), el = $('customList');
  if (settings.champType !== 'custom') { el.innerHTML = ''; return; }
  el.innerHTML = ids.length ? ids.map((id, k) => { const t = TRACKS.find(x => x.id === id); return '<span class="cchip"><b>' + (k + 1) + '</b>' + (t ? t.name : id) + '<button data-k="' + k + '" data-a="up" title="Move earlier">▲</button><button data-k="' + k + '" data-a="x" title="Remove">✕</button></span>'; }).join('') + '<span class="cchip"><button data-a="clear">Clear all</button></span>'
    : '<span class="hint">No tracks yet. Tap tracks on the right to build your season.</span>';
  el.querySelectorAll('button').forEach(b => b.onclick = () => {
    const l = customCal().slice(), k = +b.dataset.k;
    if (b.dataset.a === 'x') l.splice(k, 1); else if (b.dataset.a === 'up' && k > 0) [l[k - 1], l[k]] = [l[k], l[k - 1]]; else if (b.dataset.a === 'clear') l.length = 0;
    setCustomCal(l);
  });
}
function selectTrack(i) {
  if (trackVip(TRACKS[i]) && !isVip()) { $('vipMsg').textContent = '🔒 ' + TRACKS[i].name + ' is a VIP track. Free players get every F1 calendar track; VIP unlocks all ' + TRACKS.length + '. Enter a VIP code here to unlock it.'; $('vipCode').scrollIntoView({ block: 'center', behavior: 'smooth' }); $('vipCode').focus(); return; }
  if (buildingCustom()) { setCustomCal(customCal().concat(TRACKS[i].id)); withLoading(() => buildTrack(i)); return; }
  if (champMode()) return; settings.track = i; saveSettings(); refreshMenu(); withLoading(() => buildTrack(i)); }
function cardStats(i) {
  const d = TRACKS[i], pv = previewPoints(d, 60), rec = parseFloat(store.get('apexgp2-best-' + serKey(d.id)));
  return '<b>' + (pv.length / 1000).toFixed(2) + ' km</b> · ' + (d.oval ? 'Oval' : d.type === 'street' ? 'Street' : 'Circuit') + (isFinite(rec) ? ' · <b>' + fmt(rec) + '</b>' : '') + (trackVip(d) ? ' · <span class="viptrk">' + (isVip() ? (d.vip ? 'VIP' : '') : '🔒 VIP only') + '</span>' : '') + (isVip() ? ['', ' · 🥉', ' · 🥈', ' · 🥇'][+(store.get('apexgp-medal-' + serKey(d.id)) || 0)] : '');
}
function initMenu() {
  { const inp = $('lbNameIn'); inp.value = lbName(); inp.addEventListener('change', () => { const v = inp.value.replace(/[^\w .\-]/g, '').trim().slice(0, 16); inp.value = v; store.set('apexgp-name', v); refreshLeaderboard(); }); }
  document.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = seg.dataset.opt, v = b.dataset.v;
    if (k === 'mode' && v === 'derby' && !isVip()) { $('vipMsg').textContent = 'The London Bus Demolition Derby is VIP only. Enter a VIP code here to unlock it.'; $('vipCode').scrollIntoView({ block: 'center', behavior: 'smooth' }); $('vipCode').focus(); return; }
    if (k === 'champType' && v === 'custom' && !isVip()) { $('vipMsg').textContent = '🔒 Custom championship calendars are VIP only. Free players race the real F1 calendar. Enter a VIP code here to unlock them.'; $('vipCode').scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    if (k === 'mode' && v === 'career' && !isVip()) { $('vipMsg').textContent = '🔒 Career mode is VIP only: join a team, pick your teammate, develop your car and race season after season. Enter a VIP code here to unlock it.'; $('vipCode').scrollIntoView({ block: 'center', behavior: 'smooth' }); $('vipCode').focus(); return; }
    if (k === 'mode' && v === 'champ' && !isVip() && false) { $('vipMsg').textContent = '🔒 Championships are VIP only: full seasons, custom calendars and points tables. Enter a VIP code here to unlock them.'; $('vipCode').scrollIntoView({ block: 'center', behavior: 'smooth' }); $('vipCode').focus(); return; }
    if (k === 'series' && SERIES[v] && seriesVip(v) && !isVip()) { $('vipMsg').textContent = '🔒 ' + SERIES[v].name + ' is VIP only. Free players race F1; VIP unlocks every series. Enter a VIP code here to unlock it.'; $('vipCode').scrollIntoView({ block: 'center', behavior: 'smooth' }); $('vipCode').focus(); return; }
    settings[k] = (k === 'laps' || k === 'opp') ? parseInt(v, 10) : v; saveSettings();
    if (k === 'line') world.setRaceLine(v === 'on');
    const prev = settings.track; refreshMenu();
    if (k === 'mode' && v === 'career' && settings.series !== 'f1') { settings.series = 'f1'; saveSettings(); applySeries('f1'); refreshMenu(); withLoading(() => buildTrack(settings.track)); return; }
    if (k === 'series' && settings.mode === 'career' && v !== 'f1') { settings.series = 'f1'; saveSettings(); $('vipMsg').textContent = 'Career mode is Formula 1. Switch to another mode to race other series.'; applySeries('f1'); refreshMenu(); return; }
    if (k === 'series' || k === 'lmClass' || k === 'legClass') { applySeries(settings.series); refreshMenu(); withLoading(() => buildTrack(settings.track)); return; }
    if (k === 'mode' && settings.track !== prev) withLoading(() => buildTrack(settings.track));
  }));
  $('aiSlider').addEventListener('input', e => { settings.ai = parseInt(e.target.value, 10); saveSettings(); $('aiVal').textContent = settings.ai; $('aiDesc').textContent = aiLabel(settings.ai); });
  $('acceptBtn').onclick = () => { $('splash').classList.add('hidden'); audio.init(); audio.set(0, 0, false); };
  LIVERIES.forEach((c, k) => {
    const b = document.createElement('button'), v = VIP_LIV[k]; b.style.background = v && v.pat === 'holo' ? 'linear-gradient(135deg,#ff5f9e,#ffd36e,#6effa8,#6ec8ff,#c86eff)' : v && v.pat ? 'linear-gradient(135deg,' + c + ' 0 40%,' + v.c2 + ' 40% 70%,' + v.c3 + ' 70%)' : v && v.metal > 0.9 ? 'linear-gradient(135deg,' + c + ',#ffffff 45%,' + c + ')' : c; b.title = v ? v.name + ' (VIP)' : 'Livery ' + (k + 1);
    if (v) b.className = 'vipsw';
    b.onclick = () => { if (v && !isVip()) { $('vipMsg').textContent = 'This is a VIP livery. Enter a VIP code below to unlock it.'; $('vipCode').focus(); return; } settings.livery = k; saveSettings(); refreshMenu(); };
    $('swatches').appendChild(b);
  });
  const vipUi = () => {
    document.body.classList.toggle('isvip', isVip());
    if (isVip()) $('vipMsg').textContent = 'VIP unlocked: special liveries, gold rims, underglow, tyre smoke, exhaust flames, fireworks, Time Trial medals and ghost, VIP tracks, a crown and quick chat online.';
    $('vipRims').textContent = 'Gold rims: ' + (settings.vipRims !== false ? 'On' : 'Off');
    $('vipGlow').textContent = 'Underglow: ' + GLOW_NAMES[settings.vipGlow || 0];
    $('vipFw').textContent = 'Fireworks: ' + (settings.vipFw === false ? 'Off' : 'On');
    $('vipHelmet').textContent = 'Helmet: ' + HELMETS[settings.vipHelmet || 0][0];
    $('vipNight').textContent = 'Night racing: ' + (settings.vipNight ? 'On' : 'Off');
    $('vipDonuts').textContent = 'Win donuts: ' + (settings.vipDonuts === false ? 'Off' : 'On');
    $('vipGhost').textContent = 'Time Trial ghost: ' + (settings.vipGhost === false ? 'Off' : 'On');
    $('vipSmoke').textContent = 'Tyre smoke: ' + SMOKE_NAMES[settings.vipSmoke || 0];
    $('vipFlames').textContent = 'Exhaust flames: ' + (settings.vipFlames === false ? 'Off' : 'On');
    $('vipV10').textContent = 'VIP car: ' + (VIP_CARS.find(v => v[0] === (settings.vipCar ?? (settings.vipV10 ? 'v10' : ''))) || VIP_CARS[0])[1];
    { const D = dailyToday(); $('vipDaily').textContent = '🏆 Daily challenge: ' + TRACKS[D.track].name + ' · ' + VIP_CARS.find(v => v[0] === D.car)[1] + (D.sky ? ' · ' + SKIES.find(v => v[0] === D.sky)[1] : '') + (dailyOn() ? ' ✓' : ''); }
    $('vipVoice').textContent = 'Team radio voice: ' + (settings.vipVoice !== false ? 'On' : 'Off');
    $('vipCo').textContent = 'Rally co-driver: ' + (settings.coDriver !== false ? 'On' : 'Off');
    $('vipTrail').textContent = 'Light trail: ' + TRAIL_NAMES[(settings.vipTrail | 0) % TRAILS.length];
    $('vipSky').textContent = 'Sky: ' + (SKIES.find(v => v[0] === mySky()) || SKIES[0])[1];
    $('vipPaint').textContent = 'Custom paint: ' + (settings.vipPaint ? 'On' : 'Off'); $('vipFin').textContent = 'Finish: ' + FINISHES[(settings.vipFin | 0) % FINISHES.length][0];
    $('vipC1').value = HEX.test(settings.vipC1 || '') ? settings.vipC1 : '#e10600'; $('vipC2').value = HEX.test(settings.vipC2 || '') ? settings.vipC2 : '#111827';
    if (document.activeElement !== $('vipNum')) $('vipNum').value = settings.vipNum || '';
    if (document.activeElement !== $('vipMsgIn')) $('vipMsgIn').value = settings.vipMsg || '';
  };
  $('vipHelmet').onclick = () => { settings.vipHelmet = ((settings.vipHelmet || 0) + 1) % HELMETS.length; saveSettings(); vipUi(); mpShareInfo(); };
  $('vipNight').onclick = () => { settings.vipNight = !settings.vipNight; saveSettings(); vipUi(); withLoading(() => buildTrack(settings.track)); };
  $('vipDonuts').onclick = () => { settings.vipDonuts = settings.vipDonuts === false; saveSettings(); vipUi(); };
  $('vipGhost').onclick = () => { settings.vipGhost = settings.vipGhost === false; saveSettings(); vipUi(); };
  $('vipSmoke').onclick = () => { settings.vipSmoke = ((settings.vipSmoke || 0) + 1) % SMOKES.length; saveSettings(); vipUi(); mpShareInfo(); };
  $('vipFlames').onclick = () => { settings.vipFlames = settings.vipFlames === false; saveSettings(); vipUi(); mpShareInfo(); };
  $('vipV10').onclick = () => {
    const cur = settings.vipCar ?? (settings.vipV10 ? 'v10' : ''), k = (VIP_CARS.findIndex(v => v[0] === cur) + 1) % VIP_CARS.length;
    settings.vipCar = VIP_CARS[k][0]; settings.vipV10 = settings.vipCar === 'v10'; saveSettings(); vipUi(); refreshMenu();
    $('vipMsg').textContent = ({ '': 'VIP car off: you drive the normal car for the series.', v10: 'V10 monster on: ~900 hp, 19,000 rpm V10 scream. Quick Race, Time Trial and championships (not online).', classic60: '1960s classic on: a cigar-shaped 1.5-litre V8 with skinny tyres and no wings. Slide it! (not online)', turbo80: '1980s turbo on: 1.5-litre turbo V6, huge power, turbo lag and a giant rear wing (not online).' })[settings.vipCar] || (VIP_CARS.find(v => v[0] === settings.vipCar)[1] + ' on: race it on any track you pick, against a whole field of them (not online).');
  };
  document.querySelectorAll('#qchat button').forEach(b => b.onclick = () => quickChat(+b.dataset.k));
  $('vipNum').onchange = () => { const v = Math.round(+$('vipNum').value); settings.vipNum = v >= 1 && v <= 99 ? v : null; saveSettings(); vipUi(); mpShareInfo(); };
  $('vipMsgIn').onchange = () => { settings.vipMsg = $('vipMsgIn').value.replace(/[<>&]/g, '').trim().slice(0, 40); saveSettings(); vipUi(); };
  $('vipRims').onclick = () => { settings.vipRims = settings.vipRims === false; saveSettings(); vipUi(); mpShareInfo(); };
  $('vipGlow').onclick = () => { settings.vipGlow = ((settings.vipGlow || 0) + 1) % GLOWS.length; saveSettings(); vipUi(); mpShareInfo(); };
  $('vipDaily').onclick = () => {
    const D = dailyToday(); settings.daily = true; settings.dailyDate = D.date; settings.mode = 'tt'; settings.track = D.track; saveSettings(); vipUi(); refreshMenu();
    $('vipMsg').textContent = "Today's challenge is set: Time Trial at " + TRACKS[D.track].name + ' in the ' + VIP_CARS.find(v => v[0] === D.car)[1] + '. Press Start and set the fastest lap: it has its own VIP leaderboard, and a new challenge comes every day.';
    $('startBtn').scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  $('vipCo').onclick = () => { settings.coDriver = settings.coDriver === false; saveSettings(); vipUi(); if (settings.coDriver !== false) coSay('Co-driver ready. Left four into right three, 100.'); };
  $('vipVoice').onclick = () => { settings.vipVoice = settings.vipVoice === false; saveSettings(); vipUi(); if (settings.vipVoice !== false) say('Radio check. Loud and clear, ' + myCallName() + '.', true); };
  $('vipTrail').onclick = () => { settings.vipTrail = ((settings.vipTrail | 0) + 1) % TRAILS.length; saveSettings(); vipUi(); mpLastInfo = ''; mpShareInfo(); };
  $('vipSky').onclick = () => { const k = (SKIES.findIndex(v => v[0] === mySky()) + 1) % SKIES.length; settings.vipSky = SKIES[k][0]; saveSettings(); vipUi(); };
  const paintChanged = () => { saveSettings(); vipUi(); mpLastInfo = ''; mpShareInfo(); };
  $('vipPaint').onclick = () => { settings.vipPaint = !settings.vipPaint; if (settings.vipPaint && !HEX.test(settings.vipC1 || '')) settings.vipC1 = $('vipC1').value; paintChanged(); };
  $('vipFin').onclick = () => { settings.vipFin = ((settings.vipFin | 0) + 1) % FINISHES.length; paintChanged(); };
  for (const id of ['vipC1', 'vipC2']) $(id).addEventListener('input', () => { settings[id] = $(id).value; settings.vipPaint = true; paintChanged(); });
  $('vipFw').onclick = () => { settings.vipFw = settings.vipFw === false; saveSettings(); vipUi(); };
  vipUi(); lvlUi();
  window.__vipChanged = legacy => { vipUi(); refreshMenu(); $('vipMsg').textContent = legacy ? 'VIP codes are now checked online. Enter your VIP code once more to keep your VIP.' : 'Your VIP code has been switched off.'; };
  if (store.get('apexgp-vip-reenter') === '1' && !isVip()) $('vipMsg').textContent = 'VIP codes are now checked online. Enter your VIP code once more to keep your VIP.';
  vipVerify();
  $('vipBtn').onclick = async () => { $('vipBtn').disabled = true; $('vipMsg').textContent = 'Checking…'; const r = await redeemVip($('vipCode').value); $('vipBtn').disabled = false; if (r === true) { $('vipCode').value = ''; vipUi(); refreshMenu(); mpLastInfo = ''; mpShareInfo(); } else $('vipMsg').textContent = r; };
  TRACKS.forEach((d, i) => {
    const el = document.createElement('div'); el.className = 'tcard panel';
    const cv = document.createElement('canvas'); cv.width = 160; cv.height = 120;
    const pv = previewPoints(d, 200), g = cv.getContext('2d'); g.translate(20, 0);
    const { path, map } = trackPath(pv.pts.length, k => pv.pts[k][0], k => pv.pts[k][1], 120, 10);
    const s = d.scale || 1, a = d.pts[0], b = d.pts[1];
    drawShape(g, path, map, [(a[0] + (b[0] - a[0]) * 0.6) * s, (a[1] + (b[1] - a[1]) * 0.6) * s], 3);
    el.innerHTML = '<div class="rnd">' + String(i + 1).padStart(2, '0') + '</div><div class="pv"></div><div><div class="nm">' + d.name + '</div><div class="lc">' + d.loc + '</div><div class="st">' + cardStats(i) + '</div></div>';
    el.querySelector('.pv').appendChild(cv);
    el.onclick = () => selectTrack(i);
    $('trackList').appendChild(el);
  });
  $('startBtn').onclick = () => { if (settings.mode === 'mp') return mpHostStart(); if (settings.mode === 'career' && careerNeedsSetup()) return careerOpen(); withLoading(startWeekend); };
  { const inp = $('mpName'); inp.value = lbName(); inp.addEventListener('change', () => { const v = inp.value.replace(/[^\w .\-]/g, '').trim().slice(0, 16); inp.value = v; store.set('apexgp-name', v); $('lbNameIn').value = v; mpShareInfo(); renderRoom(); }); }
  const takeName = () => { const v = $('mpName').value.replace(/[^\w .\-]/g, '').trim().slice(0, 16); if (v) { store.set('apexgp-name', v); $('lbNameIn').value = v; } };
  $('mpCreate').onclick = () => { takeName(); mpRandom = false; mpEnter(null); };
  $('mpRandom').onclick = () => { takeName(); mpRandomLobby(); };
  $('mpJoin').onclick = () => { takeName(); const c = $('mpCode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length === 4) { mpRandom = false; mpEnter(c); } else mpStatus('Room codes are 4 letters or numbers.'); };
  $('ocOpen').onclick = ocOpen; $('ocClose').onclick = ocClose; setInterval(ocAutoStart, 1000);
  $('lcSend').onclick = lobbySend; $('lcIn').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') lobbySend(); });
  const roomCycle = (key, list) => () => { if (!isVip()) { mpStatus('Room cars and skies are VIP: only a VIP host can pick them, then everyone in the room races them.'); return; } const k = (list.findIndex(v => v[0] === (settings[key] || '')) + 1) % list.length; settings[key] = list[k][0]; saveSettings(); mpLastInfo = ''; mpShareInfo(); renderRoom(); };
  $('mpCar').onclick = roomCycle('mpCar', VIP_CARS); $('mpSky').onclick = roomCycle('mpSky', SKIES);
  $('mpDerby').onclick = () => { if (!isVip()) { settings.mpDerby = false; mpStatus('The bus derby is VIP only: only a VIP can host one. Enter a VIP code to unlock it.'); return; } settings.mpDerby = !settings.mpDerby; saveSettings(); mpShareInfo(); renderRoom(); };
  $('mpLeave').onclick = async () => { game.ocPending = null; mpRandom = false; clearTimeout(mpAutoT); mpAutoT = null; await net.leave(); renderRoom(); refreshStartBtn(); mpStatus(''); };
  $('champFullBtn').onclick = $('seasonView').onclick = showChampFull;
  $('careerDevBtn').onclick = () => careerOpen('dev'); $('careerStandBtn').onclick = showChampFull; $('crClose').onclick = () => $('careerUI').classList.add('hidden');
  $('careerQuit').onclick = () => { if (!confirm('Retire from your career? Your career and its current season are deleted.')) return; store.del(CAREER_KEY); store.del(seasonKey()); crSync(); refreshMenu(); };
  $('cfClose').onclick = () => $('champFull').classList.add('hidden');
  document.querySelectorAll('#cfTabs button').forEach(b => b.onclick = () => { champTab = b.dataset.t; showChampFull(); });
  $('newSeason').onclick = () => { store.del(seasonKey()); refreshMenu(); withLoading(() => buildTrack(settings.track)); };
  for (let k = 0; k < 5; k++) { const pod = document.createElement('div'); pod.className = 'pod'; pod.innerHTML = '<i></i><i></i>'; $('startLights').appendChild(pod); }
  for (let k = 0; k < 10; k++) $('shift').appendChild(document.createElement('i'));
  $('pResume').onclick = () => togglePause(false);
  $('pRestart').onclick = () => { if (champMode()) return; withLoading(startWeekend); };
  $('pEnd').onclick = () => { togglePause(false); if (!isRace() && game.session !== 'tt') { game.player.lapInvalid = false; endQualiSession(); } };
  $('pQuit').onclick = toMenu; $('rMenu').onclick = () => { if (game.replay) stopReplay(); toMenu(); };
  $('rReplay').onclick = startReplay;
  $('rpExit').onclick = stopReplay;
  $('rpPlay').onclick = () => { const P = game.replay; if (!P) return; if (!P.playing && P.t >= game.rec.t[game.rec.t.length - 1] - 0.05) P.t = game.rec.t[0]; P.playing = !P.playing; rpUi(); };
  $('rpBack').onclick = () => { if (game.replay) { game.replay.t = Math.max(game.rec.t[0], game.replay.t - 10); } };
  $('rpSpeed').onclick = () => { const P = game.replay; if (P) { P.speed = (P.speed + 1) % RP_SPEEDS.length; rpUi(); } };
  $('rpCam').onclick = () => { const P = game.replay; if (P) { P.cam = (P.cam + 1) % RP_CAMS.length; rpUi(); } };
  const rpCarStep = d => { const P = game.replay, R = game.rec; if (!P) return; for (let n = 0; n < R.cars.length; n++) { P.focus = (P.focus + d + R.cars.length) % R.cars.length; if (R.cars[P.focus].group && !R.cars[P.focus].dnf) break; } rpUi(); };
  $('rpPrev').onclick = () => rpCarStep(-1); $('rpNext').onclick = () => rpCarStep(1);
  $('rpSeek').addEventListener('input', () => { if (game.replay) game.replay.t = +$('rpSeek').value; });
  $('rpPhoto').onclick = replayPhoto; $('photoClose').onclick = () => $('photoBox').classList.add('hidden');
  $('rAgain').onclick = () => { if (game.mp) return toMenu(); if (settings.mode === 'career') { const s = loadSeason(); if (!s || s.finished) { toMenu(); return careerOpen(); } return withLoading(startWeekend); } if (settings.mode === 'champ') { const s = loadSeason(); if (s && s.finished) store.del(seasonKey()); } withLoading(startWeekend); };
  $('qNext').onclick = () => { if (game.mp) return; $('qres').classList.add('hidden'); $('hud').classList.remove('hidden'); withLoading(nextQualiStep); };
  $('stratGo').onclick = () => withLoading(startRace);
  $('leaveGarage').onclick = leaveGarage;
  applySeries(settings.series);
  refreshMenu();
  withLoading(() => buildTrack(settings.track));
}
function toMenu() {
  game.derby = null; $('derbyHud').classList.add('hidden');
  $('qchat').classList.add('hidden');
  engMenu(false);
  clearSC(); game.flag = null; $('flag').className = 'hidden';
  game.mp = null; game.state = 'menu'; game.paused = false; game.phase = 'idle'; game.session = null; audio.set(0, 0, false); clearCars(); smoke.clear(); sparks.clear(); skids.clear(); fireworks.stop(); game.fwCar = null; game.champ = null;
  weather.N = 0; weather.lines.visible = false; world.setWeather(0, 0);
  ['hud', 'pause', 'results', 'qres', 'strategy', 'garageBar'].forEach(id => $(id).classList.add('hidden')); $('menu').classList.remove('hidden');
  document.querySelectorAll('.tcard .st').forEach((el, i) => el.innerHTML = cardStats(i));
  refreshMenu(); withLoading(() => buildTrack(settings.track));
}
function togglePause(force) {
  if (game.state !== 'race' || !$('results').classList.contains('hidden') || !$('qres').classList.contains('hidden') || !$('strategy').classList.contains('hidden')) return;
  game.paused = typeof force === 'boolean' ? force : !game.paused;
  $('pause').classList.toggle('hidden', !game.paused);
  $('pRestart').classList.toggle('hidden', champMode() || !!game.mp);
  $('pEnd').classList.toggle('hidden', isRace() || game.session === 'tt');
  if (game.paused) audio.set(0, 0, false);
}

/* ---------------- Input ---------------- */
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  const ak = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' }[k];
  if (ak) { keys[ak] = true; e.preventDefault(); }
  if (k === 'w' || k === 'a' || k === 'd' || k === 's') { keys[k] = true; e.preventDefault(); }
  if (e.code === 'Space' && game.state === 'race') { keys.hb = true; e.preventDefault(); }
  if (e.repeat) return;
  if (k === 'c' && game.state === 'race' && !game.paused) setCam((game.camMode + 1) % 3);
  if (k === 'escape') togglePause();
  if (k === 'l' && game.state === 'race') { settings.line = settings.line === 'on' ? 'off' : 'on'; saveSettings(); world.setRaceLine(settings.line === 'on'); colorLineForPlayer(); flashMsg('RACING LINE ' + settings.line.toUpperCase(), 0.9); }
  if (k === 'p' && (racing() || game.phase === 'run') && game.player && !game.player.pit) { const p = game.player; p.pitReq = !p.pitReq; radio(p.pitReq ? 'Copy, box this lap.' : 'Copy, staying out.', 'info', 3); }
  if (k === 'r' && game.state === 'race' && !game.paused) engMenu();
  if (e.shiftKey && game.mp && /^Digit[1-6]$/.test(e.code)) { quickChat(+e.code.slice(5) - 1); return; }
  if (k >= '1' && k <= '9' && !$('engMenu').classList.contains('hidden')) engAsk(+k - 1);
  if (k === 'm') { audio.muted = !audio.muted; store.set('apexgp-muted', audio.muted ? '1' : '0'); sndUi(); if (game.state === 'race') flashMsg(audio.muted ? 'SOUND OFF' : 'SOUND ON', 0.9); }
});
$('engMenu').addEventListener('click', e => { const b = e.target.closest('button'); if (b) engAsk(+b.dataset.k); });
addEventListener('keyup', e => { if (e.code === 'Space') keys.hb = false; const k = e.key.toLowerCase(), ak = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' }[k]; if (ak) keys[ak] = false; if (k in keys) keys[k] = false; });
/* touch controls (phones and tablets): steering buttons on the left, pedals on the right */
{
  const tc = document.getElementById('touch');
  if (tc && (matchMedia('(pointer: coarse)').matches || /[?&]touch\b/.test(location.search))) {
    document.body.classList.add('touchUI');
    tc.querySelectorAll('[data-k]').forEach(b => {
      const k = b.dataset.k, on = e => { e.preventDefault(); keys[k] = true; b.classList.add('on'); }, off = e => { e.preventDefault(); keys[k] = false; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
    });
    tc.querySelector('[data-act="cam"]').addEventListener('pointerdown', e => { e.preventDefault(); if (game.state === 'race') setCam((game.camMode + 1) % 3); });
    tc.querySelector('[data-act="radio"]').addEventListener('pointerdown', e => { e.preventDefault(); if (game.state === 'race') engMenu(); });
    tc.querySelector('[data-act="pause"]').addEventListener('pointerdown', e => { e.preventDefault(); togglePause(); });
  }
}
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (game.state === 'race' && !game.mp && (game.phase === 'race' || game.phase === 'run')) togglePause(true); });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

/* ---------------- Main loop ---------------- */
let last = performance.now(), clock = 0;
const focus = new THREE.Vector3();
function renderWeather(dt) {
  const p = game.player;
  if (game.state === 'race' && p && weather.N) {
    const rain = weather.rainAt(p.idx), wet = weather.wetAt(p.idx);
    world.setWeather(Math.max(rain, weather.global(game.raceTime) * 0.6), wet);
    weather.render(dt, camera, rain);
  } else { weather.render(dt, camera, 0); }
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  if (game.state === 'race' && game.player) {
    if (game.replay) replayTick(dt);
    else if (!game.paused || game.mp) {
      update(dt); updateCarVisuals(dt); recTick();
      audio.set(game.player.rpm, game.phase === 'lights' ? (keys.w ? 1 : 0) : game.player.inp.throttle, game.phase !== 'idle');
    }
    if (!game.replay) { if (!window.__camLock) updateCamera(dt, clock); updateHUD(dt); focus.set(game.player.x, game.player.group.position.y, game.player.z); }
  } else {
    if (!window.__camLock) updateMenuCamera(dt);
    focus.copy(camera.position).setY(0);
  }
  if (game.state === 'race' && mySky() === 'storm' && !game.paused) {   // lightning: a flash, then thunder a moment later
    game.boltT = (game.boltT ?? 4) - dt;
    if (game.boltT <= 0) { game.boltT = 5 + Math.random() * 12; game.bolt = 1; const far = 0.4 + Math.random() * 2.2; setTimeout(() => { try { sound.burst(0.5 / far, 2.2, 70, 0.6); sound.burst(0.25 / far, 0.6, 220, 0.8); } catch (e) { /* no sound */ } }, far * 1000); }
  }
  game.bolt = Math.max(0, (game.bolt || 0) - dt * 5); world.flash = game.bolt > 0.6 || (game.bolt > 0.2 && game.bolt < 0.35) ? game.bolt : 0;
  renderWeather(dt);
  world.update(dt, focus, camera);
  renderer.render(scene, camera);
  if (game.state === 'race') renderMirrors();
  updateSound(dt);
}
function updateSound(dt) {
  const p = game.player;
  if (!(game.state === 'race' && p && !game.paused && !game.replay && game.phase !== 'idle' && game.phase !== 'red')) { sound.update(dt, { on: false }); return; }
  let rival = null, bd = 60;
  for (const o of game.cars) { if (o === p || !o.active || !o.group.visible) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; rival = { eng: o.spec && o.spec.eng, rpm: o.rpm, thr: o.inp.throttle, gain: (1 - d / 60) ** 2 * 0.8 }; } }
  const lock = p.inp.brake > 0.8 && Math.abs(p.v) > 25 && Math.abs(p.steer) > 0.5;
  sound.update(dt, { on: true, eng: p.spec && p.spec.eng, rpm: p.rpm, throttle: game.phase === 'lights' ? (keys.w ? 1 : 0) : p.inp.throttle, gear: p.gear, speed: Math.abs(p.v), kerb: p.surf === 1, slide: Math.max(Math.abs(p.slip) * 2.5, lock ? 0.6 : 0, p.scrub > 0.9 ? 0.4 : 0) * (weather.N && weather.wetAt(p.idx) > 0.3 ? 0.2 : 1), rain: weather.N ? weather.rainAt(p.idx) : 0, impact: p.impact || 0, rival });
  p.impact = 0;
}
await loadCarModel('js/car.bin?v=room29j');
initMenu();
requestAnimationFrame(frame);

// debugging hooks for automated checks
window.__apex = {
  deployFlag, careerSeasonEnd, loadSeason, careerOpen, game, settings, update, updateCarVisuals, updateCamera, updateHUD, setCam, startWeekend, startRace, startSession, leaveGarage, nextQualiStep, endQualiSession, showStrategy,
  recTick, startReplay, replayTick, replayPhoto, mpSendQuali,
  buildTrack, getTrack, world, weather, renderer, scene, camera, standings, positionOf, keys, estimateLap, aiPace,
  frameOnce: () => { renderWeather(0.016); world.update(0.016, focus.set(game.player ? game.player.x : 0, game.player ? game.player.group.position.y : 0, game.player ? game.player.z : 0), camera); mirrorTick = 1; renderMirrors(); renderer.render(scene, camera); },
};
