// 拼音岛主程序：场景、声音、十四座岛的关卡数据和全部玩法都在这个文件里
import * as THREE from '../vendor/three/three.module.js';
import { PACKS, clipUrl } from './sounds.js';
import { makeParent } from './parent.js';

const TAU = Math.PI * 2;
const V3 = THREE.Vector3;
const $ = (s) => document.querySelector(s);
const INK = '#3b2a4a', RED = '#ff5d73', PAPER = '#fffaf3';
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 渲染器 ----------
const canvas = $('#scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (e) {
  document.body.insertAdjacentHTML('beforeend', '<div id="nogl">这台设备的浏览器没有打开 3D 绘图，小岛显示不出来。<br>换一个浏览器或设备再打开这一页。</div>');
  throw e;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1.5, 0.1, 120);

// ---------- 小工具 ----------
function std(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.82, metalness: 0, flatShading: !!o.flat,
    transparent: o.opacity !== undefined, opacity: o.opacity ?? 1 });
}
const F = (c, o) => std(c, o);
function add(parent, geo, material, pos = [0, 0, 0], o = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(pos[0], pos[1], pos[2]);
  if (o.scale) m.scale.set(o.scale[0], o.scale[1], o.scale[2]);
  if (o.rot) m.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false;
  parent.add(m);
  return m;
}
const linear = (k) => k;
const easeInOut = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const backOut = (k) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

// 补间：换场时旧的补间直接丢掉
let session = 0;
const tweens = new Set();
function tween(dur, fn, ease = easeInOut, keep = false) {
  return new Promise((res) => { tweens.add({ t: 0, dur: Math.max(0.001, dur), fn, ease, res, tok: session, keep }); });
}
const wait = (s) => tween(s, () => {}, linear);
class Cancel extends Error {}
async function T(tok, p) { const r = await p; if (tok !== session) throw new Cancel(); return r; }

// ---------- 字母和声调：用笔画画，不靠字体 ----------
function toneMark(x, tone, cx, y, w) {
  x.beginPath();
  if (tone === 1) { x.moveTo(cx - w / 2, y); x.lineTo(cx + w / 2, y); }
  if (tone === 2) { x.moveTo(cx - w * 0.4, y + w * 0.24); x.lineTo(cx + w * 0.4, y - w * 0.24); }
  if (tone === 3) { x.moveTo(cx - w * 0.45, y - w * 0.2); x.lineTo(cx, y + w * 0.22); x.lineTo(cx + w * 0.45, y - w * 0.2); }
  if (tone === 4) { x.moveTo(cx - w * 0.4, y - w * 0.24); x.lineTo(cx + w * 0.4, y + w * 0.24); }
  x.stroke();
}
// 一个音节：几个字母排成一行，声调标在韵母上
const ADV = { a: 0.64, o: 0.68, e: 0.68, i: 0.32, u: 0.58, 'ü': 0.58, b: 0.66, p: 0.66, m: 0.92, f: 0.46, d: 0.66, t: 0.46, n: 0.6, l: 0.3, g: 0.66, k: 0.56, h: 0.6, j: 0.4, q: 0.66, x: 0.56, z: 0.56, c: 0.58, s: 0.52, r: 0.44, y: 0.56, w: 0.8 };
const NUDGE = { a: 0.04, b: -0.05, p: -0.05, f: 0.02, d: 0.05, g: 0.04, q: 0.05, k: 0.02, j: 0.04, r: -0.02 };
// j q x 后面的 ü 不写两点：jü 写成 ju
const spell = (c, v) => ('jqxy'.includes(c) && v[0] === 'ü' ? c + 'u' + v.slice(1) : c + v);
// z c s 一笔写成，路线单独存一份，字母赛道要照着它开
function strokeOf(ch) {
  const P = [];
  if (ch === 'z') { const k = [[-0.2, -0.22], [0.2, -0.22], [-0.2, 0.29], [0.2, 0.29]]; for (let i = 0; i < 3; i++) for (let j = 0; j < 12; j++) P.push([k[i][0] + (k[i + 1][0] - k[i][0]) * j / 12, k[i][1] + (k[i + 1][1] - k[i][1]) * j / 12]); P.push(k[3]); }
  if (ch === 'c') for (let j = 0; j <= 36; j++) { const t = -Math.PI * 0.27 - j / 36 * Math.PI * 1.46; P.push([Math.cos(t) * 0.27, 0.02 + Math.sin(t) * 0.27]); }
  if (ch === 's') { const B = [[[0.17, -0.12], [0.12, -0.27], [-0.2, -0.27], [-0.18, -0.1]], [[-0.18, -0.1], [-0.16, 0.06], [0.2, 0.0], [0.19, 0.17]], [[0.19, 0.17], [0.18, 0.34], [-0.14, 0.33], [-0.2, 0.19]]];
    B.forEach((b, n) => { for (let j = n ? 1 : 0; j <= 12; j++) { const t = j / 12, u = 1 - t; P.push([0, 1].map((i) => u * u * u * b[0][i] + 3 * u * u * t * b[1][i] + 3 * u * t * t * b[2][i] + t * t * t * b[3][i])); } }); }
  return P;
}
const baseOf = (k) => k.replace(/\d$/, ''), toneOf = (k) => +((/\d$/.exec(k) || [0])[0]);
const isVowel = (c) => c.length === 1 && 'aoeiuü'.includes(c);
// 复韵母九个、鼻韵母九个。成绩记在韵母头上：bai 记给 ai，jue 记给 üe，jun 记给 ün
const FINALS = ['ai', 'ei', 'ui', 'ao', 'ou', 'iu', 'ie', 'üe', 'er', 'an', 'en', 'in', 'un', 'ün', 'ang', 'eng', 'ing', 'ong'];
const finalOf = (k) => { const b = baseOf(k); if (FINALS.includes(b)) return b; const r = b.slice(initialOf(b).length); if ((r === 'ue' || r === 'un') && 'jqxy'.includes(b[0])) return 'ü' + r[1]; return FINALS.find((f) => r.endsWith(f)) || r; };
// 63 个拼音：声母 23 个、韵母 24 个、整体认读音节 16 个，顺序和课本后面的拼音表一样
const INITIALS = 'b p m f d t n l g k h j q x zh ch sh r z c s y w'.split(' '), WHOLE = 'zhi chi shi ri zi ci si yi wu yu ye yue yuan yin yun ying'.split(' ');
const KEYS = [...INITIALS, ...'aoeiuü', ...FINALS, ...WHOLE], TONES = ['t1', 't2', 't3', 't4'];
// 一道题的成绩记在谁头上：字母和学过的整体认读音节记给自己，别的音节记给这座岛在学的那一半，声母或者韵母
const recKey = (k) => { const b = baseOf(k); return KEYS.includes(b) && homeOf(b) <= state.isle ? b : isle().finals ? finalOf(b) : initialOf(b); };
// 声调标在哪个字母上：有 a 找 a，没 a 找 o e，i u 并列标在后
const markAt = (str) => { const cs = [...str]; return ['a', 'o', 'e'].map((v) => cs.indexOf(v)).find((i) => i >= 0) ?? cs.findLastIndex((c) => isVowel(c)); };
const markRule = (f) => (f.includes('a') ? '有 a 在，帽子戴在 a 上' : /[oe]/.test(f) ? '没有 a，就找 o 和 e' : 'i 和 u 在一起，帽子戴在后面那个上');
// zh ch sh 是两个字母写的一个声母，记成绩、算干扰项的时候当一个
const initialOf = (k) => (/^(zh|ch|sh)/.exec(k) || [k[0]])[0];
const isToneKey = (k) => /^t[1-4]$/.test(k);
const advOf = (str) => [...str].reduce((t, c) => t + (ADV[c] || 0.6), 0);
const showId = (k) => baseOf(k) + (toneOf(k) || '');
function word(x, str, tone, cx, cy, s, color) {
  const cs = [...str], total = cs.reduce((t, c) => t + (ADV[c] || 0.6), 0);
  // 声母要看它占哪一格，所以不挪上挪下，统一画在四线格里：b f 占上中格，p 占中下格，m 占中格
  const s2 = s * Math.min(1, 0.94 / Math.max(0.94, total)) * 0.76;
  const y0 = cy - s2 * 0.02;
  { const hw = Math.max(total, 0.9) * s2 / 2 + s2 * 0.16;
    x.save(); x.strokeStyle = 'rgba(59,42,74,.2)'; x.lineWidth = Math.max(1.5, s2 * 0.014); x.beginPath();
    for (const k of [-0.58, -0.24, 0.29, 0.62]) { x.moveTo(cx - hw, y0 + k * s2); x.lineTo(cx + hw, y0 + k * s2); }
    x.stroke(); x.restore(); }
  const vi = ['a', 'o', 'e'].map((v) => cs.indexOf(v)).find((i) => i >= 0) ?? cs.findLastIndex((c) => isVowel(c));
  let acc = -total / 2;
  cs.forEach((c, i) => { const w = ADV[c] || 0.6; letter(x, c, i === vi ? tone : 0, cx + (acc + w / 2 + (NUDGE[c] || 0)) * s2, y0, s2, color); acc += w; });
}
// word 会按音节长短缩小字母。要让字母本身是 s2 那么大，传给它的尺寸用这个反着算
const sizeFor = (str, s2) => s2 / (0.76 * Math.min(1, 0.94 / Math.max(0.94, advOf(str))));
// 航海图卡片上的一排字母：共用一条基线，不画格子
const rowGap = (letters) => (letters.some((l) => l.length > 1) ? 0.4 : 0.22);   // 有 zh 这样两个字母的声母时，间隔拉开一点
const rowWidth = (letters) => letters.reduce((t, l) => t + advOf(l), 0) + rowGap(letters) * (letters.length - 1);
function letterRow(x, letters, cx, cy, s, color) {
  const all = letters.join(''), asc = [...all].some((c) => 'bfdtlkh'.includes(c)), desc = [...all].some((c) => 'pgjqy'.includes(c));
  const y0 = cy + s * (asc && !desc ? 0.15 : desc && !asc ? -0.19 : asc && desc ? -0.02 : 0);
  const gap = rowGap(letters), total = rowWidth(letters);
  let acc = -total / 2;
  letters.forEach((l) => { [...l].forEach((c) => { const w = ADV[c] || 0.6; letter(x, c, 0, cx + (acc + w / 2 + (NUDGE[c] || 0)) * s, y0, s, color); acc += w; }); acc += gap; });
  return total;
}
function glyph(x, ch, tone, cx, cy, s, color) {
  x.strokeStyle = color; x.lineWidth = s * 0.115; x.lineCap = 'round'; x.lineJoin = 'round';
  if (!ch) { x.lineWidth = s * 0.14; toneMark(x, tone, cx, cy, s * 0.62); return; }
  if (ch.length > 1 || !isVowel(ch)) return word(x, ch, tone, cx, cy, s, color);
  if (ch === 'ü' && tone) { s *= 0.86; }
  letter(x, ch, tone, cx, tone ? cy + s * (ch === 'ü' ? 0.2 : 0.11) : cy, s, color);
}
function letter(x, ch, tone, cx, y0, s, color) {
  x.strokeStyle = color; x.lineWidth = s * 0.115; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath();
  if (ch === 'b' || ch === 'p') { const r = s * 0.25, sx = cx - s * 0.2; x.arc(sx + r, y0 + s * 0.03, r, 0, TAU); x.moveTo(sx, y0 + s * (ch === 'b' ? -0.58 : -0.24)); x.lineTo(sx, y0 + s * (ch === 'b' ? 0.29 : 0.62)); }
  if (ch === 'm') { const r = s * 0.18; x.moveTo(cx - 2 * r, y0 - s * 0.22); x.lineTo(cx - 2 * r, y0 + s * 0.29); x.moveTo(cx - 2 * r, y0 - s * 0.04); x.arc(cx - r, y0 - s * 0.04, r, Math.PI, TAU); x.lineTo(cx, y0 + s * 0.29); x.moveTo(cx, y0 - s * 0.04); x.arc(cx + r, y0 - s * 0.04, r, Math.PI, TAU); x.lineTo(cx + 2 * r, y0 + s * 0.29); }
  if (ch === 'd') { const r = s * 0.25, sx = cx + s * 0.2; x.arc(sx - r, y0 + s * 0.03, r, 0, TAU); x.moveTo(sx, y0 - s * 0.58); x.lineTo(sx, y0 + s * 0.29); }
  if (ch === 't') { x.moveTo(cx - s * 0.03, y0 - s * 0.47); x.lineTo(cx - s * 0.03, y0 + s * 0.12); x.quadraticCurveTo(cx - s * 0.03, y0 + s * 0.29, cx + s * 0.17, y0 + s * 0.27); x.moveTo(cx - s * 0.2, y0 - s * 0.2); x.lineTo(cx + s * 0.16, y0 - s * 0.2); }
  if (ch === 'n') { const r = s * 0.2; x.moveTo(cx - r, y0 - s * 0.22); x.lineTo(cx - r, y0 + s * 0.29); x.moveTo(cx - r, y0 - s * 0.02); x.arc(cx, y0 - s * 0.02, r, Math.PI, TAU); x.lineTo(cx + r, y0 + s * 0.29); }
  if (ch === 'l') { x.moveTo(cx, y0 - s * 0.58); x.lineTo(cx, y0 + s * 0.29); }
  if (ch === 'g' || ch === 'q') { const r = s * 0.25, ox = cx - s * 0.04; x.arc(ox, y0 + s * 0.03, r, 0, TAU); x.moveTo(ox + r, y0 - s * 0.24);
    if (ch === 'q') x.lineTo(ox + r, y0 + s * 0.62); else { x.lineTo(ox + r, y0 + s * 0.4); x.quadraticCurveTo(ox + r, y0 + s * 0.63, ox + r - s * 0.26, y0 + s * 0.62); x.quadraticCurveTo(ox - r * 0.55, y0 + s * 0.62, ox - r * 0.8, y0 + s * 0.52); } }
  if (ch === 'k') { const sx = cx - s * 0.18; x.moveTo(sx, y0 - s * 0.58); x.lineTo(sx, y0 + s * 0.29); x.moveTo(cx + s * 0.18, y0 - s * 0.2); x.lineTo(sx, y0 + s * 0.08); x.moveTo(cx - s * 0.05, y0 + s * 0.0); x.lineTo(cx + s * 0.21, y0 + s * 0.29); }
  if (ch === 'h') { const r = s * 0.2; x.moveTo(cx - r, y0 - s * 0.58); x.lineTo(cx - r, y0 + s * 0.29); x.moveTo(cx - r, y0 - s * 0.02); x.arc(cx, y0 - s * 0.02, r, Math.PI, TAU); x.lineTo(cx + r, y0 + s * 0.29); }
  if (ch === 'j') { x.moveTo(cx + s * 0.06, y0 - s * 0.2); x.lineTo(cx + s * 0.06, y0 + s * 0.42); x.quadraticCurveTo(cx + s * 0.06, y0 + s * 0.63, cx - s * 0.17, y0 + s * 0.58); }
  if (ch === 'x') { x.moveTo(cx - s * 0.2, y0 - s * 0.22); x.lineTo(cx + s * 0.2, y0 + s * 0.29); x.moveTo(cx + s * 0.2, y0 - s * 0.22); x.lineTo(cx - s * 0.2, y0 + s * 0.29); }
  if (ch === 'z' || ch === 'c' || ch === 's') strokeOf(ch).forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](cx + p[0] * s, y0 + p[1] * s));
  if (ch === 'r') { const sx = cx - s * 0.12; x.moveTo(sx, y0 - s * 0.22); x.lineTo(sx, y0 + s * 0.29); x.moveTo(sx, y0 + s * 0.0); x.quadraticCurveTo(sx + s * 0.03, y0 - s * 0.23, sx + s * 0.27, y0 - s * 0.2); }
  if (ch === 'y') { x.moveTo(cx - s * 0.2, y0 - s * 0.22); x.lineTo(cx + s * 0.006, y0 + s * 0.29); x.moveTo(cx + s * 0.2, y0 - s * 0.22); x.lineTo(cx - s * 0.12, y0 + s * 0.62); }
  if (ch === 'w') { x.moveTo(cx - s * 0.3, y0 - s * 0.22); x.lineTo(cx - s * 0.15, y0 + s * 0.29); x.lineTo(cx, y0 - s * 0.2); x.lineTo(cx + s * 0.15, y0 + s * 0.29); x.lineTo(cx + s * 0.3, y0 - s * 0.22); }
  if (ch === 'f') { x.moveTo(cx + s * 0.2, y0 - s * 0.53); x.quadraticCurveTo(cx - s * 0.04, y0 - s * 0.68, cx - s * 0.04, y0 - s * 0.36); x.lineTo(cx - s * 0.04, y0 + s * 0.29); x.moveTo(cx - s * 0.22, y0 - s * 0.2); x.lineTo(cx + s * 0.16, y0 - s * 0.2); }
  if (ch === 'a') { const r = s * 0.25, ox = cx - s * 0.04; x.arc(ox, y0 + s * 0.03, r, 0, TAU); x.moveTo(ox + r, y0 - s * 0.24); x.lineTo(ox + r, y0 + s * 0.29); }
  if (ch === 'o') x.arc(cx, y0 + s * 0.02, s * 0.27, 0, TAU);
  if (ch === 'e') { const r = s * 0.27; x.moveTo(cx - r, y0 + s * 0.02); x.lineTo(cx + r, y0 + s * 0.02); x.arc(cx, y0 + s * 0.02, r, 0, Math.PI * 0.3, true); }
  if (ch === 'i') { x.moveTo(cx, y0 - s * 0.2); x.lineTo(cx, y0 + s * 0.29); }
  if (ch === 'u' || ch === 'ü') { const r = s * 0.2; x.moveTo(cx - r, y0 - s * 0.22); x.lineTo(cx - r, y0 + s * 0.08); x.arc(cx, y0 + s * 0.08, r, Math.PI, 0, true); x.lineTo(cx + r, y0 - s * 0.22); x.moveTo(cx + r, y0 - s * 0.22); x.lineTo(cx + r, y0 + s * 0.29); }
  x.stroke();
  x.fillStyle = color;
  if (ch === 'i' && !tone) { x.beginPath(); x.arc(cx, y0 - s * 0.42, s * 0.07, 0, TAU); x.fill(); }
  if (ch === 'j') { x.beginPath(); x.arc(cx + s * 0.06, y0 - s * 0.42, s * 0.07, 0, TAU); x.fill(); }
  if (ch === 'ü') for (const d of [-1, 1]) { x.beginPath(); x.arc(cx + d * s * 0.12, y0 - s * 0.42, s * 0.06, 0, TAU); x.fill(); }
  if (tone) toneMark(x, tone, cx, y0 - s * (ch === 'ü' ? 0.64 : 0.47), s * 0.3);
}
// 家长面板拼音表的一格：没有四线格，y0 是字母中线，同一组的字母一样大、底线对齐
function drawTile(x, str, cx, y0, s, color, tone = 0) {
  let acc = -advOf(str) / 2;
  for (const c of str) { const w = ADV[c] || 0.6; letter(x, c, tone, cx + (acc + w / 2 + (NUDGE[c] || 0)) * s, y0, s, color); acc += w; }
}
const texCache = new Map();
function makeTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}
// 棒棒糖牌的正面：圆片上写字母
const bannerTex = (ch, tone) => makeTex(`b${ch}${tone}`, 256, 256, (x, w) => {
  x.fillStyle = PAPER; x.fillRect(0, 0, w, w);
  glyph(x, ch, tone, w / 2, w / 2, 250, INK);
});
const discTex = (ch, tone, ring = RED) => makeTex(`d${ch}${tone}${ring}`, 256, 256, (x, w) => {
  x.fillStyle = '#ffffff'; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 6, 0, TAU); x.fill();
  x.strokeStyle = ring; x.lineWidth = 14; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 14, 0, TAU); x.stroke();
  glyph(x, ch, tone, w / 2, w / 2, 222, INK);
});
// 拼读牌：几块字母排开，缺的那块画一个虚线框；拼好了就是一个带声调的音节。两块是两拼，三块是三拼
const signTex = (parts, merged, even = isle().sea === 3) => makeTex(`g${even ? '=' : ''}${parts.join('|')}|${merged || ''}`, 512, 256, (x, w, h) => {
  x.fillStyle = PAPER; x.fillRect(0, 0, w, h);
  if (even) {   // 鼻韵母长，每块按自己的宽度排开，字母都画成一样大
    if (merged) return word(x, merged, 1, w / 2, h / 2, sizeFor(merged, Math.min(140, w * 0.84 / advOf(merged))), INK);
    const wide = parts.map((p) => (p ? Math.max(0.9, advOf(p)) : 1.15)), gap = 0.66, total = wide.reduce((a, b) => a + b) + gap * (parts.length - 1), s = Math.min(132, w * 0.87 / total);
    let at = w / 2 - total * s / 2;
    parts.forEach((p, i) => {
      const cx = at + wide[i] * s / 2; at += (wide[i] + gap) * s;
      if (p) word(x, p, 0, cx, h / 2, sizeFor(p, s), INK);
      else { const bw = s * 0.56, bh = s * 0.62; x.strokeStyle = RED; x.lineWidth = 7; x.setLineDash([16, 14]); x.beginPath(); if (x.roundRect) x.roundRect(cx - bw, h / 2 - bh, bw * 2, bh * 2, 26); else x.rect(cx - bw, h / 2 - bh, bw * 2, bh * 2); x.stroke(); x.setLineDash([]); }
      if (i < parts.length - 1) { const px = at - gap * s / 2, pl = s * 0.11; x.strokeStyle = '#c9c2d2'; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(px - pl, h / 2); x.lineTo(px + pl, h / 2); x.moveTo(px, h / 2 - pl); x.lineTo(px, h / 2 + pl); x.stroke(); }
    });
    return;
  }
  if (merged) return glyph(x, merged, 1, w / 2, h / 2, 250, INK);
  const three = parts.length === 3, xs = three ? [0.17, 0.5, 0.83] : [0.27, 0.73], sz = three ? 158 : 215, bw = three ? 58 : 78, bh = three ? 70 : 82, pl = three ? 13 : 22;
  parts.forEach((ch, i) => {
    const cx = w * xs[i];
    if (ch) return glyph(x, ch, 0, cx, h / 2, sz, INK);
    x.strokeStyle = RED; x.lineWidth = 7; x.setLineDash([16, 14]); x.beginPath(); if (x.roundRect) x.roundRect(cx - bw, h / 2 - bh, bw * 2, bh * 2, 30); else x.rect(cx - bw, h / 2 - bh, bw * 2, bh * 2); x.stroke(); x.setLineDash([]);
  });
  x.strokeStyle = '#c9c2d2'; x.lineWidth = three ? 9 : 12; x.lineCap = 'round'; x.beginPath();
  for (let i = 0; i < parts.length - 1; i++) { const cx = w * (xs[i] + xs[i + 1]) / 2; x.moveTo(cx - pl, h / 2); x.lineTo(cx + pl, h / 2); x.moveTo(cx, h / 2 - pl); x.lineTo(cx, h / 2 + pl); }
  x.stroke();
});
const askTex = () => makeTex('ask', 256, 256, (x, w) => {
  x.fillStyle = '#ffffff'; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 6, 0, TAU); x.fill();
  x.strokeStyle = '#3aa5e8'; x.lineWidth = 14; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 14, 0, TAU); x.stroke();
  x.fillStyle = INK; x.font = '800 150px -apple-system, "Helvetica Neue", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', w / 2, w / 2 + 8);
});
const slabTex = (ch) => makeTex(`s${ch}`, 256, 256, (x, w) => {
  x.fillStyle = PAPER; x.fillRect(0, 0, w, w);
  if (ch) glyph(x, ch, 0, w / 2, w / 2, 250, INK);
  else { x.fillStyle = RED; x.beginPath(); x.arc(w / 2, w / 2, 26, 0, TAU); x.fill(); }
});
const markTex = (n, st) => makeTex(`m${n}${st}`, 160, 200, (x, w, h) => {
  const col = st === 'done' ? '#ffc93c' : st === 'open' ? RED : '#b9b3c4';
  x.fillStyle = col; x.beginPath(); x.moveTo(w / 2, h - 6); x.lineTo(w / 2 - 30, h - 62); x.lineTo(w / 2 + 30, h - 62); x.fill();
  x.beginPath(); x.arc(w / 2, 78, 70, 0, TAU); x.fill();
  x.strokeStyle = '#ffffff'; x.lineWidth = 9; x.beginPath(); x.arc(w / 2, 78, 58, 0, TAU); x.stroke();
  x.fillStyle = st === 'done' ? INK : '#ffffff'; x.font = 'bold 78px -apple-system, "Helvetica Neue", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(String(n), w / 2, 82);
});
function sprite(tex, w, h, top = false) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: !top }));
  s.scale.set(w, h, 1);
  return s;
}
function skyTexture(top, bottom) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top); g.addColorStop(1, bottom); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 伙伴：圆团子 ----------
const BODY = [0xff8a5c, 0x6cc5e9, 0xb58cf0, 0xffc93c];
const BELLY = [0xffe2c2, 0xe6f7ff, 0xf1e6ff, 0xfff3c4];
const EARS = ['圆耳朵', '长耳朵', '小芽', '小角'];
const NAMES = ['团团', '糯米', '果果', '泡泡', '啾啾', '豆豆', '布丁', '小芽', '年糕', '汤圆'];
function buildPal(o) {
  const g = new THREE.Group();
  const body = F(BODY[o.body], { rough: 0.78 }), belly = F(BELLY[o.body]);
  const dark = F(0x2b2330, { rough: 0.4 }), white = F(0xffffff, { rough: 0.5 }), cheek = F(0xff9db0);
  add(g, new THREE.SphereGeometry(0.8, 36, 24), body, [0, 0.95, 0], { scale: [1, 1.08, 0.95] });
  add(g, new THREE.SphereGeometry(0.52, 24, 16), belly, [0, 0.8, 0.42], { scale: [1, 1, 0.6] });
  for (const s of [-1, 1]) {
    add(g, new THREE.SphereGeometry(0.105, 18, 14), dark, [0.27 * s, 1.22, 0.672], { scale: [1, 1.25, 0.32], rot: [-0.18, 0.32 * s, 0], cast: false });
    add(g, new THREE.SphereGeometry(0.034, 10, 8), white, [0.27 * s - 0.03, 1.275, 0.708], { scale: [1, 1, 0.4], cast: false });
    add(g, new THREE.SphereGeometry(0.12, 12, 10), cheek, [0.52 * s, 1.02, 0.56], { scale: [1, 0.6, 0.5] });
    add(g, new THREE.SphereGeometry(0.21, 16, 12), body, [0.34 * s, 0.14, 0.15], { scale: [1, 0.7, 1.3] });
    add(g, new THREE.CapsuleGeometry(0.11, 0.3, 6, 12), body, [0.84 * s, 0.85, 0.1], { rot: [0, 0, 0.55 * s] });
    if (o.ear === 0) add(g, new THREE.SphereGeometry(0.27, 18, 14), body, [0.52 * s, 1.72, 0], { scale: [1, 1, 0.6] });
    if (o.ear === 1) add(g, new THREE.CapsuleGeometry(0.14, 0.6, 6, 14), body, [0.34 * s, 2.0, 0], { rot: [0, 0, -0.22 * s] });
    if (o.ear === 3) add(g, new THREE.ConeGeometry(0.16, 0.42, 20), belly, [0.4 * s, 1.86, 0], { rot: [0, 0, -0.35 * s] });
  }
  if (o.ear === 2) {
    const leaf = F(0x6fcf6a);
    add(g, new THREE.CapsuleGeometry(0.035, 0.26, 4, 8), leaf, [0, 1.95, 0]);
    add(g, new THREE.SphereGeometry(0.2, 14, 10), leaf, [0.17, 2.14, 0], { scale: [1, 0.45, 0.6], rot: [0, 0, 0.5] });
    add(g, new THREE.SphereGeometry(0.2, 14, 10), leaf, [-0.17, 2.14, 0], { scale: [1, 0.45, 0.6], rot: [0, 0, -0.5] });
  }
  add(g, new THREE.TorusGeometry(0.1, 0.026, 8, 16, Math.PI), dark, [0, 1.09, 0.745], { rot: [0, 0, Math.PI] });
  // 过关奖励的装备，孩子自己挑
  const has = (id) => (o.gear || []).includes(id);
  if (has('cape')) {
    const red = F(0xe8455a, { rough: 0.7 }); red.side = THREE.DoubleSide;
    add(g, new THREE.CylinderGeometry(0.74, 1.28, 1.05, 28, 1, true, Math.PI - 1.25, 2.5), red, [0, 0.8, -0.1], { rot: [-0.14, 0, 0] });
    for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(0.075, 10, 8), F(0xffc93c, { rough: 0.35 }), [0.7 * s, 1.3, 0.2]);
  }
  if (has('pack')) {
    const or = F(0x3d6fd9), br = F(0xffd34d);
    add(g, new THREE.SphereGeometry(0.44, 20, 14), or, [0, 0.92, -0.74], { scale: [1, 1.1, 0.62] });
    add(g, new THREE.SphereGeometry(0.26, 16, 12), br, [0, 0.78, -0.98], { scale: [1, 0.8, 0.4] });
  }
  if (has('goggles')) {
    const rim = F(0x3b2a4a, { rough: 0.4 }), lens = F(0x8fe3ff, { rough: 0.15 });
    add(g, new THREE.TorusGeometry(0.585, 0.035, 8, 40), rim, [0, 1.56, -0.01], { rot: [Math.PI / 2, 0, 0], scale: [1, 0.95, 1] });
    for (const s of [-1, 1]) {
      add(g, new THREE.TorusGeometry(0.13, 0.036, 10, 20), rim, [0.19 * s, 1.57, 0.555], { rot: [-0.55, 0.24 * s, 0] });
      add(g, new THREE.SphereGeometry(0.115, 14, 10), lens, [0.19 * s, 1.57, 0.545], { rot: [-0.55, 0.24 * s, 0], scale: [1, 1, 0.3] });
    }
  }
  if (has('crown')) {
    add(g, new THREE.TorusGeometry(0.42, 0.04, 8, 28), F(0x6fcf6a), [0, 1.69, 0], { rot: [Math.PI / 2, 0, 0] });
    const cs = [0xff8fb3, 0xffd34d, 0xffffff, 0xb58cf0];
    for (let i = 0; i < 8; i++) { const t = i / 8 * TAU; add(g, new THREE.SphereGeometry(0.095, 12, 10), F(cs[i % 4]), [Math.sin(t) * 0.42, 1.71, Math.cos(t) * 0.42]); }
  }
  if (has('bow')) {
    const pk = F(0xff5d9e, { rough: 0.5 });
    for (const s of [-1, 1]) add(g, new THREE.ConeGeometry(0.17, 0.3, 16), pk, [0.3 + 0.15 * s, 1.73, 0.34], { rot: [0, 0, Math.PI / 2 * s] });
    add(g, new THREE.SphereGeometry(0.085, 12, 10), pk, [0.3, 1.73, 0.36]);
  }
  if (has('balloon')) {
    add(g, new THREE.CylinderGeometry(0.012, 0.012, 1.25, 5), F(0xffffff), [1.08, 1.62, 0.1], { rot: [0, 0, -0.2], cast: false });
    add(g, new THREE.SphereGeometry(0.34, 20, 16), F(0xff5d73, { rough: 0.3 }), [1.2, 2.5, 0.1], { scale: [1, 1.15, 1] });
    add(g, new THREE.ConeGeometry(0.06, 0.1, 8), F(0xff5d73), [1.2, 2.08, 0.1]);
  }
  if (has('wand')) {
    add(g, new THREE.CapsuleGeometry(0.03, 0.62, 4, 8), F(0xffffff), [-1.02, 1.22, 0.22], { rot: [0.2, 0, 0.35] });
    add(g, new THREE.OctahedronGeometry(0.19), F(0xffc93c, { rough: 0.3 }), [-1.15, 1.66, 0.3], { rot: [0.3, 0.4, 0.2], scale: [1, 1.25, 0.6] });
  }
  if (has('hat')) {
    add(g, new THREE.ConeGeometry(0.27, 0.6, 22), F(0x57b8f0, { rough: 0.6 }), [-0.26, 2.0, 0.12], { rot: [0.1, 0, 0.3] });
    add(g, new THREE.SphereGeometry(0.085, 12, 10), F(0xffc93c), [-0.35, 2.3, 0.15]);
  }
  if (has('wings')) {
    const wg = F(0xffffff, { rough: 0.6 });
    for (const s of [-1, 1]) {
      add(g, new THREE.SphereGeometry(0.34, 16, 12), wg, [0.74 * s, 1.22, -0.42], { scale: [0.62, 1.1, 0.2], rot: [0, 0, -0.6 * s] });
      add(g, new THREE.SphereGeometry(0.24, 14, 10), wg, [0.8 * s, 0.92, -0.42], { scale: [0.6, 1, 0.2], rot: [0, 0, -0.95 * s] });
    }
  }
  if (has('flag')) {
    add(g, new THREE.CylinderGeometry(0.03, 0.03, 1.8, 8), F(0xffffff), [0, 2.1, -0.56]);
    add(g, new THREE.ConeGeometry(0.27, 0.62, 3), F(0xff5d73, { rough: 0.5 }), [0.34, 2.7, -0.56], { rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.12] });
    add(g, new THREE.SphereGeometry(0.07, 10, 8), F(0xffc93c), [0, 3.02, -0.56]);
  }
  if (has('board')) {
    g.children.forEach((c) => { c.position.y += 0.17; });   // 整个伙伴站到板上
    const deck = F(0x2fb8a6), wh = F(0x3b2a4a, { rough: 0.4 });
    add(g, new THREE.CapsuleGeometry(0.2, 1.1, 6, 14), deck, [0, 0.11, 0.12], { rot: [0, 0, Math.PI / 2], scale: [0.3, 1, 1.15] });
    add(g, new THREE.CapsuleGeometry(0.04, 0.9, 4, 8), F(0xffd34d), [0, 0.175, 0.12], { rot: [0, 0, Math.PI / 2] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.CylinderGeometry(0.075, 0.075, 0.07, 14), wh, [0.5 * sx, 0.075, 0.12 + 0.2 * sz], { rot: [Math.PI / 2, 0, 0] });
  }
  return g;
}
const GEAR = [{ id: 'cape', name: '披风' }, { id: 'goggles', name: '护目镜' }, { id: 'board', name: '滑板' }, { id: 'crown', name: '花环' }, { id: 'bow', name: '蝴蝶结' }, { id: 'pack', name: '背包' }, { id: 'balloon', name: '气球' }, { id: 'wand', name: '星星棒' }, { id: 'hat', name: '尖帽子' }, { id: 'wings', name: '小翅膀' }, { id: 'flag', name: '小旗' }];
// 每次过岛给三件挑：一件偏酷的，一件偏漂亮的，再加一件别的
function gearOffers() {
  const left = (ids) => shuffle(GEAR.filter((x) => ids.includes(x.id) && !state.pal.gear.includes(x.id)));
  const out = [left(['cape', 'goggles', 'board', 'wand', 'flag'])[0], left(['crown', 'bow', 'balloon', 'wings'])[0]].filter(Boolean);
  for (const x of left(GEAR.map((y) => y.id))) if (out.length < 3 && !out.includes(x)) out.push(x);
  return out;
}
const PAL_S = 0.78, PEACH_S = 1.3, SKY = 4.6;
const pal = { root: new THREE.Group(), model: null, moving: false, ground: 0 };
pal.root.scale.setScalar(PAL_S);
// 名字：右上角一直显示；在小岛地图上，头顶再挂一块小牌子
const EAR_TOP = [2.0, 2.45, 2.26, 2.08];
function refreshTag() {
  const name = state.pal.name || '';
  const who = document.getElementById('who');
  if (who) { who.hidden = !name; who.querySelector('b').textContent = name; who.querySelector('i').style.background = '#' + BODY[state.pal.body].toString(16).padStart(6, '0'); }
  const tex = makeTex(`n${name}`, 512, 160, (x, w, h) => {
    x.font = '800 76px ui-rounded, "Yuanti SC", "PingFang SC", "Microsoft YaHei", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const tw = Math.min(w - 40, Math.max(170, x.measureText(name).width + 96)), x0 = (w - tw) / 2, r = 56, y0 = 24, y1 = 136;
    x.fillStyle = 'rgba(59,42,74,.82)'; x.beginPath(); x.moveTo(x0 + r, y0); x.arcTo(x0 + tw, y0, x0 + tw, y1, r); x.arcTo(x0 + tw, y1, x0, y1, r); x.arcTo(x0, y1, x0, y0, r); x.arcTo(x0, y0, x0 + tw, y0, r); x.fill();
    x.fillStyle = '#ffffff'; x.fillText(name, w / 2, 83, tw - 56);
  });
  if (!pal.tag) { pal.tag = sprite(tex, 1.5, 0.47, true); pal.tag.renderOrder = 6; pal.root.add(pal.tag); }
  pal.tag.position.set(0, EAR_TOP[state.pal.ear] + 0.36, 0);
  pal.tag.material.map = tex; pal.tag.visible = !!name && pal.tagOn === true;
}
function showTag(on) { pal.tagOn = on; if (pal.tag) pal.tag.visible = on && !!state.pal.name; }
function refreshPal() {
  if (pal.model) pal.root.remove(pal.model);
  pal.model = buildPal(state.pal);
  pal.root.add(pal.model);
  refreshTag();
}
function faceCam() { const p = pal.root.position; pal.root.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z); }
function hopTo(x, z, speed = 6.6) {
  const p = pal.root.position, sx = p.x, sz = p.z, d = Math.hypot(x - sx, z - sz);
  if (d < 0.05) { faceCam(); return Promise.resolve(); }
  pal.root.rotation.y = Math.atan2(x - sx, z - sz);
  const hops = Math.max(1, Math.round(d / 1.1));
  pal.moving = true;
  return tween(Math.max(0.28, d / speed), (k) => {
    p.x = sx + (x - sx) * k; p.z = sz + (z - sz) * k; p.y = pal.ground + Math.abs(Math.sin(k * Math.PI * hops)) * 0.34;
    if (k >= 1) { pal.moving = false; p.y = pal.ground; faceCam(); }
  }, linear);
}
function happy() {
  const r0 = pal.root.rotation.y; pal.moving = true;
  return tween(0.62, (k) => { pal.root.position.y = pal.ground + Math.sin(k * Math.PI) * 0.7; pal.root.rotation.y = r0 + k * TAU; if (k >= 1) { pal.moving = false; pal.root.position.y = pal.ground; pal.root.rotation.y = r0; } }, linear);
}
function cheer() {
  pal.moving = true;
  return tween(0.28, (k) => { pal.root.position.y = pal.ground + Math.sin(k * Math.PI) * 0.42; if (k >= 1) { pal.moving = false; pal.root.position.y = pal.ground; } }, linear);
}
function unsure() {
  return tween(0.45, (k) => { pal.root.rotation.z = Math.sin(k * Math.PI * 4) * 0.13 * (1 - k); }, linear);
}

// ---------- 十四座岛：同一套玩法，换字母、换颜色 ----------
const ISLES = [
  { name: '苹果岛', letters: ['a', 'o', 'e'], review: [], fruits: 3, reward: 'bell', gift: '一颗金星星', next: '',
    hint: { a: '嘴巴张大，像打哈欠那样。', o: '嘴唇拢成一个圆圈。', e: '嘴巴半开，嘴角往两边拉。' },
    theme: { sky: ['#8fd3ff', '#ffe9d6'], fog: 0xffe9d6, grass: 0x9bd97a, soil: 0xe0a877, soil2: 0xc98d63, hills: [0x8fd9b6, 0xffb3c7, 0xffd58a],
      trees: [0xff9ec1, 0xffb14a, 0xc9a6f5, 0xff9ec1, 0xffb14a, 0x6fd3b4], canopy: [0x7fd6a4, 0x8fe0b0, 0x72cc9a], fruit: 0xff5d73, roof: 0xff7a8a,
      pops: [0xff7a8a, 0x57b8f0, 0xffc93c], board: 0x57b8f0, chip: '#ff7a8a' } },
  { name: '蓝莓岛', letters: ['i', 'u', 'ü'], review: ['a', 'o', 'e'], fruits: 4, reward: 'bow', gift: '一个蓝领结', next: '',
    hint: { i: '嘴角往两边拉开，上下牙对齐，像在微笑。', u: '嘴唇拢圆往前撅，中间留一个小孔。', ü: '嘴唇撅起来像吹口哨，舌尖顶住下牙。' },
    theme: { sky: ['#b3a6ff', '#ffe3ee'], fog: 0xffe3ee, grass: 0x9fe3c9, soil: 0xd3a6dc, soil2: 0xb583c4, hills: [0xa9b8ff, 0xffc6dd, 0xbfe9ff],
      trees: [0x8f8cf5, 0x5fc8e8, 0xff9ec1, 0x8f8cf5, 0x5fc8e8, 0xffc93c], canopy: [0x7fcfd6, 0x90dbe0, 0x6fc3cc], fruit: 0x5b7cfa, roof: 0x7c8cf8,
      pops: [0x9b7fe8, 0xff8fb3, 0x5fc8e8], board: 0xff8fb3, chip: '#7c8cf8' } },
  // 第三座岛开始有声母：多了一站「拼一拼」，把声母和学过的韵母拼成音节
  { name: '柠檬岛', letters: ['b', 'p', 'm', 'f'], review: ['a', 'o', 'i', 'u'], fruits: 4, blend: true, next: '',
    syl: { b: ['a', 'o', 'i', 'u'], p: ['a', 'o', 'i', 'u'], m: ['a', 'o', 'i', 'u'], f: ['a', 'o', 'u'] }, tones: ['ba', 'ma', 'po', 'fu'],
    hint: { b: '双唇闭紧，再突然放开，不送气。读得又轻又短。', p: '双唇闭紧，再用力吹开。手心放在嘴前，能感到一股气。', m: '双唇闭紧，让声音从鼻子里出来。', f: '上牙轻轻碰着下嘴唇，让气从缝里挤出来。' },
    theme: { sky: ['#8fdcf5', '#fff4cf'], fog: 0xfff4cf, grass: 0xb5dd6c, soil: 0xe6b56a, soil2: 0xcc974c, hills: [0xffe08a, 0xa5e3a0, 0xffc7a3],
      trees: [0xffd34d, 0xff9f5c, 0x8fd66a, 0xffd34d, 0xff9f5c, 0x6fd3b4], canopy: [0x8fd070, 0x9cdb7c, 0x80c464], fruit: 0xffd23c, roof: 0xffa94d,
      pops: [0xffa94d, 0x5fc8e8, 0x8fd66a], board: 0x6ccf8f, chip: '#f2b01e' } },
  // 第四座岛：玩法同第三座，多了 n 和 l 的辨音题；过了这座岛，第一片海域的灯塔关就可以闯
  { name: '西瓜岛', letters: ['d', 't', 'n', 'l'], review: ['a', 'e', 'i', 'u'], fruits: 4, blend: true, light: 1, next: '第一片海域学完了，可以去闯灯塔关。',
    syl: { d: ['a', 'e', 'i', 'u'], t: ['a', 'e', 'i', 'u'], n: ['a', 'e', 'i', 'u'], l: ['a', 'e', 'i', 'u'] }, tones: ['da', 'ti', 'ni', 'lu'], pairs: [['n', 'l']],
    hint: { d: '舌尖顶住上牙床，再突然放开，不送气。', t: '舌尖顶住上牙床，再用力吹开，能感到一股气。', n: '舌尖顶住上牙床，声音从鼻子里出来。捏住鼻子就发不出来。', l: '舌尖顶住上牙床，气从舌头两边出来。捏住鼻子也能发。' },
    theme: { sky: ['#93d6ff', '#e6ffe0'], fog: 0xe6ffe0, grass: 0x8edb8a, soil: 0xf08a8f, soil2: 0xd0666f, hills: [0x7ad0a0, 0xffa9ae, 0xc2ea9c],
      trees: [0xff8a94, 0x58c47a, 0xffc93c, 0xff8a94, 0x58c47a, 0x6fd3b4], canopy: [0x67c486, 0x76d093, 0x5bb97a], fruit: 0x3fae5a, roof: 0xff6b7a,
      pops: [0xff6b7a, 0x3fae5a, 0xffc93c], board: 0xff8a94, chip: '#3fae5a' } },
  // 第二片海域。第五座岛起，第二站换成「跑道选门」，拼一拼里加三拼：g、u、a 拼成 gua
  { name: '橘子岛', sea: 1, plan: ['learn', 'gates', 'blend', 'tones', 'catch'], letters: ['g', 'k', 'h'], review: ['a', 'e', 'u'], fruits: 4, blend: true, gates: true, next: '',
    syl: { g: ['a', 'e', 'u'], k: ['a', 'e', 'u'], h: ['a', 'e', 'u'] }, tones: ['ge', 'ku', 'hu'], more: { g: ['gua'], k: ['kua'], h: ['hua'] },
    tri: [['g', 'u', 'a'], ['k', 'u', 'a'], ['h', 'u', 'a'], ['g', 'u', 'o'], ['k', 'u', 'o'], ['h', 'u', 'o']],
    tip: '最后一个小方块是三拼音节：三个字母连着读，中间的 u 读得又轻又快。',
    hint: { g: '舌头后面抬起来顶住上面，再突然放开，不送气。读得又轻又短。', k: '舌头后面顶住上面，再用力吹开。手心放在嘴前，能感到一股气。', h: '舌头后面抬高但不顶住，留一条缝，让气从缝里呼出来。' },
    theme: { sky: ['#8fd0ff', '#ffe9cf'], fog: 0xffe9cf, grass: 0xa9dc78, soil: 0xf2a65a, soil2: 0xd98a3d, hills: [0xffc078, 0x9fdc9a, 0xffe08a],
      trees: [0xff9a3c, 0xffc93c, 0x7fd66a, 0xff9a3c, 0xffc93c, 0x6fd3b4], canopy: [0x7fcf70, 0x8cda7c, 0x70c264], fruit: 0xff9a3c, roof: 0xff8a3c,
      pops: [0xff8a3c, 0x57b8f0, 0x8fd66a], board: 0x57b8f0, chip: '#ff8f2e', sand: 0xffe7b8, sea: 0x6fd3ea } },
  // 第六座岛：ü 碰到 j q x 要摘掉两点
  { name: '葡萄岛', sea: 1, plan: ['learn', 'fish', 'blend', 'tones', 'lanterns'], letters: ['j', 'q', 'x'], review: ['i', 'ü'], fruits: 4, blend: true, gates: true, umlaut: true, next: '',
    syl: { j: ['i', 'ü'], q: ['i', 'ü'], x: ['i', 'ü'] }, tones: ['ji', 'qu', 'xi'], more: { j: ['jia'], q: ['qia'], x: ['xia'] },
    tri: [['j', 'i', 'a'], ['q', 'i', 'a'], ['x', 'i', 'a']],
    tip: '小 ü 碰到 j q x，要摘掉头上的两点，写成 ju qu xu，读音还是 ü。',
    hint: { j: '舌面贴住上面，再松开一条缝，不送气。嘴角往两边拉。', q: '和 j 一样的嘴形，松开的时候用力送一股气。', x: '舌面靠近上面，留一条缝，让气从缝里挤出来。' },
    theme: { sky: ['#b9a8ff', '#ffe6f4'], fog: 0xffe6f4, grass: 0xa8e0b0, soil: 0xc79be0, soil2: 0xa678c8, hills: [0xc5a8f5, 0xffc2e0, 0xa8dcc0],
      trees: [0xa06ee8, 0xff8fc8, 0x6fd3b4, 0xa06ee8, 0xff8fc8, 0xffc93c], canopy: [0x7fd0a0, 0x8cdcae, 0x70c492], fruit: 0x9a5ce0, roof: 0xa06ee8,
      pops: [0xa06ee8, 0xff8fc8, 0x5fc8e8], board: 0xff8fc8, chip: '#9a5ce0', sand: 0xffe9d0, sea: 0x8fb8f5 } },
  // 第七座岛：第四站换成「字母赛道」，照着笔顺把字母开一遍；zi ci si 是整体认读
  { name: '桃子岛', sea: 1, plan: ['learn', 'catch', 'blend', 'trace', 'fish'], letters: ['z', 'c', 's'], review: ['a', 'u'], fruits: 4, blend: true, gates: true, trace: true, next: '',
    syl: { z: ['a', 'u'], c: ['a', 'u'], s: ['a', 'u'] }, tones: ['zi', 'ci', 'si'], more: { z: ['zi'], c: ['ci'], s: ['si'] }, whole: ['zi', 'ci', 'si'],
    tip: '最后一个小方块 zi ci si 是整体认读音节：不用拼，看到就直接读。',
    hint: { z: '舌尖顶住上牙背，再松开一条缝，不送气。', c: '和 z 一样的嘴形，松开的时候用力送一股气。', s: '舌尖靠近上牙背，留一条缝，让气从缝里挤出来。' },
    theme: { sky: ['#9fdcf0', '#ffe4e0'], fog: 0xffe4e0, grass: 0xb0e09a, soil: 0xf5a8a0, soil2: 0xdc8880, hills: [0xffb8b0, 0xb8e6a8, 0xffd8a8],
      trees: [0xff9aa8, 0xffc0a0, 0x8fd88a, 0xff9aa8, 0xffc0a0, 0x6fd3b4], canopy: [0x86d488, 0x94de96, 0x78c87a], fruit: 0xff9aa2, roof: 0xff8a94,
      pops: [0xff8a94, 0x6cc8e0, 0xffc93c], board: 0x6cc8e0, chip: '#ff8898', sand: 0xffeccc, sea: 0x7fdcd0 } },
  // 第八座岛：翘舌音。第二站是新玩法「听音分筐」，专门分平舌和翘舌：z 和 zh、c 和 ch、s 和 sh，再加 l 和 r
  { name: '椰子岛', sea: 1, plan: ['learn', 'sort', 'blend', 'tones', 'lanterns'], letters: ['zh', 'ch', 'sh', 'r'], review: ['a', 'e', 'u'], fruits: 4, blend: true, next: '', packs: [6, 3],
    syl: { zh: ['a', 'e', 'u'], ch: ['a', 'e', 'u'], sh: ['a', 'e', 'u'], r: ['e', 'u'] }, tones: ['zhi', 'chi', 'shi'], more: { zh: ['zhi'], ch: ['chi'], sh: ['shi'], r: ['ri'] },
    sort: [['z', 'zh', ['a', 'u', 'i']], ['c', 'ch', ['a', 'u', 'i']], ['s', 'sh', ['a', 'u', 'i']], ['l', 'r', ['e', 'u']]],
    tip: '最后一个小方块 zhi chi shi ri 是整体认读音节：不用拼，看到就直接读。',
    hint: { zh: '舌尖翘起来，顶住上牙床后面一点，再松开一条缝，不送气。', ch: '和 zh 一样把舌尖翘起来，松开的时候用力送一股气。', sh: '舌尖翘起来靠近上面，留一条缝，让气从缝里挤出来。', r: '和 sh 一样的嘴形，嗓子要出声。手摸着喉咙，能感到在震。' },
    theme: { sky: ['#7fd6dc', '#fff3d2'], fog: 0xfff3d2, grass: 0x9edc8c, soil: 0xc99a6e, soil2: 0xa87a52, hills: [0x8fdcc0, 0xffd89a, 0xc8e6a0],
      trees: [0x5fbf9a, 0xffb14a, 0x8fd66a, 0x5fbf9a, 0xffb14a, 0x6fd3b4], canopy: [0x74cc8c, 0x84d89a, 0x66c07e], fruit: 0xb07a52, roof: 0x4fb8a0,
      pops: [0x4fb8a0, 0xffa94d, 0x57b8f0], board: 0xffa94d, chip: '#b07a4f', sand: 0xfff0c8, sea: 0x5fd0d8 } },
  // 第九座岛：y w 和整体认读 yi wu yu。只有两个新字母，选项里补一个学过的；过了这座岛，第二片海域的灯塔关就可以闯
  { name: '火龙果岛', sea: 1, plan: ['learn', 'gates', 'blend', 'tones', 'fish'], letters: ['y', 'w'], review: ['a', 'e', 'o'], fruits: 4, blend: true, light: 2, next: '第二片海域学完了，可以去闯灯塔关。', packs: [7],
    syl: { y: ['a', 'e'], w: ['a', 'o'] }, tones: ['yi', 'wu', 'yu'], more: { y: ['yi', 'yu'], w: ['wu'] }, whole: ['yi', 'wu', 'yu'],
    sets: [['y0', 'w0', 'r0'], ['yi1', 'wu1', 'yu1'], ['ya1', 'wa1', 'ye1'], ['wo1', 'wa1', 'wu1']], pad: { a: ['l', 'h'], e: ['l', 'h'], o: ['b', 'm'] },
    tip: 'yi wu yu 是整体认读音节：不用拼，看到就直接读，读音和 i u ü 一样。yu 里的 ü 不写两点。',
    hint: { y: 'y 的读音和 i 一样，嘴角往两边拉。它站在韵母前面，当声母用。', w: 'w 的读音和 u 一样，嘴唇拢圆。它站在韵母前面，当声母用。' },
    theme: { sky: ['#ff9f8a', '#ffe9bf'], fog: 0xffe9bf, grass: 0xa6dc8a, soil: 0xe86aa6, soil2: 0xc94a8a, hills: [0xff9ec8, 0xb8e090, 0xffc890],
      trees: [0xe84a9a, 0x8fd66a, 0xffb14a, 0xe84a9a, 0x8fd66a, 0x6fd3b4], canopy: [0x7fd07a, 0x8cdc88, 0x70c46c], fruit: 0xe84a9a, roof: 0xe84a9a,
      pops: [0xe84a9a, 0x57b8f0, 0x8fd66a], board: 0x8fd66a, chip: '#e0408f', sand: 0xffe2c2, sea: 0x8aa0f0 } },
  // 第三片海域：冰雪世界，学复韵母。字母表里放的是韵母，combos 是每个韵母能和哪些声母拼
  // 第十座岛：新玩法「戴声调帽」，先挑对声调的帽子，再戴到对的字母上
  { name: '雪梨岛', sea: 2, finals: true, plan: ['learn', 'hats', 'blend', 'tones', 'catch'], letters: ['ai', 'ei', 'ui'], review: ['a', 'e', 'i', 'u'], fruits: 4, blend: true, next: '',
    combos: { ai: ['b', 'p', 'd', 'k'], ei: ['b', 'f', 'h'], ui: ['d', 'g', 'h'] }, tones: ['ai', 'ei', 'ui'], more: { ai: ['bai', 'kai'], ei: ['bei', 'fei'], ui: ['dui', 'hui'] },
    sets: [['ai0', 'ei0', 'ui0'], ['ai2', 'ei2', 'ui2'], ['kai1', 'hei1', 'gui1']],
    tip: '后面两个小方块是它和声母拼出来的音节。',
    hint: { ai: '先张大嘴巴发 a，再滑到 i，一口气读完，中间不停。', ei: '先发 e，嘴角再往两边拉到 i，读得又短又快。', ui: '先拢圆嘴唇发 u，再滑到 ei。声调标在后面的 i 上。' },
    theme: { sky: ['#a9c4ff', '#fff0f6'], fog: 0xf3f0ff, grass: 0xe8f0fc, soil: 0xbcd0ea, soil2: 0x9fb6d6, hills: [0xd6e8ff, 0xffffff, 0xc6dcf5],
      trees: [0x6f9be8, 0xffb14a, 0x7fd0b0, 0x6f9be8, 0xffb14a, 0x6fd3b4], canopy: [0x5fae8a, 0x6fbb96, 0x4f9f7c], fruit: 0xd3dd62, roof: 0x6f9be8,
      pops: [0x6f9be8, 0xffb14a, 0x5fc0a0], board: 0xffb14a, chip: '#a9bd3e', sand: 0xd6e6f8, sea: 0x5d8fe0 } },
  // 第十一座岛：听音分筐这次分韵母，ao 和 ou、ui 和 iu
  { name: '草莓岛', sea: 2, finals: true, plan: ['learn', 'sort', 'blend', 'tones', 'fish'], letters: ['ao', 'ou', 'iu'], review: ['ai', 'ei', 'ui'], fruits: 4, blend: true, next: '', packs: [9],
    combos: { ao: ['d', 't', 'g', 'h'], ou: ['d', 'g', 'k', 'h'], iu: ['d', 'l', 'n', 'j', 'q'] }, tones: ['ao', 'ou', 'iu'], more: { ao: ['gao', 'dao'], ou: ['gou', 'dou'], iu: ['liu', 'jiu'] },
    sets: [['ao0', 'ou0', 'iu0'], ['ao3', 'ou3', 'iu3'], ['gao1', 'gou1', 'jiu1']],
    sort: [{ bins: ['ao', 'ou'], n: 4, items: [['dao', 0], ['dou', 1], ['gao', 0], ['gou', 1], ['hao', 0], ['hou', 1]] }, { bins: ['ui', 'iu'], n: 4, items: [['dui', 0], ['diu', 1], ['gui', 0], ['jiu', 1], ['hui', 0], ['liu', 1], ['niu', 1]] }],
    tip: '后面两个小方块是它和声母拼出来的音节。',
    hint: { ao: '先张大嘴巴发 a，再把嘴唇拢圆滑到 o。', ou: '先拢圆嘴唇发 o，再收小滑到 u。', iu: '先发 i，再滑到 ou。声调标在后面的 u 上，别和 ui 弄混。' },
    theme: { sky: ['#bfe9ff', '#ffffff'], fog: 0xf4fbff, grass: 0xe9f1fb, soil: 0xc4d6ec, soil2: 0xa6bbd8, hills: [0xffd6e0, 0xffffff, 0xd6ecff],
      trees: [0xf0506e, 0x57b8f0, 0x7fd0b0, 0xf0506e, 0x57b8f0, 0x6fd3b4], canopy: [0x58a888, 0x68b694, 0x4a9a7a], fruit: 0xf0506e, roof: 0xf0506e,
      pops: [0xf0506e, 0x57b8f0, 0x5fc0a0], board: 0x5fc0a0, chip: '#ee4c6c', sand: 0xdcebf8, sea: 0x58a8e8 } },
  // 第十二座岛：ie üe er。第四站是新玩法「读词语」，第一次读带拼音的两字词；过了这座岛可以闯第三座灯塔关
  { name: '柿子岛', sea: 2, finals: true, plan: ['learn', 'gates', 'blend', 'words', 'hats'], letters: ['ie', 'üe', 'er'], review: ['ei', 'ui', 'iu'], fruits: 4, blend: true, light: 3, next: '第三片海域学完了，可以去闯灯塔关。',
    combos: { ie: ['b', 'd', 't', 'j', 'x'], 'üe': ['j', 'q', 'x'] }, tones: ['ie', 'üe', 'er'], more: { ie: ['ye', 'jie'], 'üe': ['yue', 'xue'], er: [] },
    sets: [['ie0', 'üe0', 'er0'], ['ie2', 'üe2', 'er2'], ['jie1', 'jue1', 'xie1'], ['xue1', 'xie1', 'que1']],
    words: [{ s: [['xia', 4], ['xue', 3]], hz: '下雪' }, { s: [['hu', 2], ['die', 2]], hz: '蝴蝶' }, { s: [['shu', 4], ['ye', 4]], hz: '树叶' }, { s: [['er', 4], ['yue', 4]], hz: '二月' }, { s: [['xue', 2], ['xi', 2]], hz: '学习' }, { s: [['fei', 1], ['ji', 1]], hz: '飞机' }],
    tip: 'üe 碰到 j q x 和 y 也要摘掉两点，写成 jue que xue yue。ye yue 是整体认读音节，看到就直接读。er 不和声母拼，自己就是一个音节。',
    hint: { ie: '先发 i，再张开一点滑到 ê，像说“耶”。', 'üe': '先撅起嘴唇发 ü，再滑到 ê，像说“月”。', er: '嘴巴半开，舌尖往上卷，像说“耳”。它是个特别的韵母。' },
    theme: { sky: ['#7a86e0', '#ffd8b0'], fog: 0xffe6d0, grass: 0xe9ebf8, soil: 0xbcc0e4, soil2: 0x9ea2cf, hills: [0xe0dcf8, 0xffffff, 0xffe0c8],
      trees: [0xff8a3c, 0x8f8cf5, 0x7fd0b0, 0xff8a3c, 0x8f8cf5, 0x6fd3b4], canopy: [0x569f86, 0x64ad92, 0x48917a], fruit: 0xff8a3c, roof: 0xff8a3c,
      pops: [0xff8a3c, 0x8f8cf5, 0x5fc0a0], board: 0x8f8cf5, chip: '#ff8a3c', sand: 0xdcdcf4, sea: 0x5a64c8 } },
  // 第四片海域：星空，学鼻韵母。第十三座岛是前鼻韵母，第四站是新玩法「读短句」
  // sents 里一句话写成“音节+声调+汉字”，竖线是可以换行的地方，gap 是空着的第几格，opts 是三个选项。句子里没有轻声，也没有两个三声连着的词，因为读音是一个字一个字接起来放的
  { name: '山竹岛', sea: 3, finals: true, plan: ['learn', 'gates', 'blend', 'sent', 'catch'], letters: ['an', 'en', 'in', 'un', 'ün'], review: ['ei', 'ui', 'ie'], fruits: 4, blend: true, next: '',
    combos: { an: ['b', 'f', 's', 'sh'], en: ['m', 'f', 'g', 'zh'], in: ['b', 'p', 'j', 'x'], un: ['d', 't', 's', 'ch'], 'ün': ['j', 'q', 'x'] }, more: { an: ['shan', 'yuan'], en: ['men', 'fen'], in: ['yin', 'xin'], un: ['chun', 'dun'], 'ün': ['yun', 'jun'] }, whole: ['yuan', 'yin', 'yun'],
    tri: [['g', 'u', 'an'], ['k', 'u', 'an'], ['h', 'u', 'an'], ['t', 'i', 'an'], ['q', 'i', 'an'], ['x', 'i', 'an'], ['j', 'ü', 'an'], ['q', 'ü', 'an'], ['x', 'ü', 'an']], triOpts: ['a', 'en'],
    sets: [['an0', 'en0', 'un0'], ['in0', 'ün0', 'un0'], ['chan1', 'chen1', 'chun1'], ['yuan1', 'yin1', 'yun1']],
    sents: [{ t: 'tian1天 hen3很 lan2蓝， | yun2云 hen3很 bai2白。', gap: 2, opts: ['lan2', 'lin2', 'lun2'] }, { t: 'men2门 qian2前 | you3有 da4大 shu4树。', gap: 0, opts: ['men2', 'min2', 'man2'] },
      { t: 'fei1飞 chuan2船 | zuan1钻 jin4进 bai2白 yun2云。', gap: 3, opts: ['jin4', 'jun4', 'juan4'] }, { t: 'chun1春 tian1天 | bai3百 hua1花 kai1开。', gap: 0, opts: ['chun1', 'chen1', 'chan1'] },
      { t: 'wo3我 zai4在 kan4看 | bai2白 yun2云。', gap: 4, opts: ['yun2', 'yin2', 'yuan2'] }],
    tip: 'yuan yin yun 是整体认读音节：不用拼，看到就直接读。un 单独读像“温”，ün 单独读像“晕”。',
    hint: { an: '先张大嘴巴发 a，舌尖再顶住上牙床，声音从鼻子里出来。', en: '嘴巴半开发 e，舌尖马上顶住上牙床，声音从鼻子里出来。', in: '嘴角拉开发 i，舌尖再顶住上牙床，像说“音”。', un: '先拢圆嘴唇发 u，再滑到 en，像说“温”。', 'ün': '先撅起嘴唇发 ü，舌尖再顶住上牙床，像说“晕”。' },
    theme: { sky: ['#17153f', '#6d55b8'], fog: 0x4a3f92, grass: 0x8f8ae6, soil: 0x6b4fb0, soil2: 0x523a90, hills: [0x7fe0e8, 0xff9ed8, 0xffd98a],
      trees: [0x5fc9c0, 0xb58cf0, 0xff9ed8, 0x5fc9c0, 0xb58cf0, 0xff9ed8], canopy: [0x5fc9b4, 0x6fd6c0, 0x50b8a4], fruit: 0x8a3f78, roof: 0x9a4f9c,
      pops: [0xb0559c, 0x4fb8d8, 0xffb14a], board: 0xffb14a, chip: '#8a3f78', sea: 0x3a3488 } },
  // 第十四座岛：后鼻韵母。听音分筐这次分前鼻音和后鼻音；过了这座岛可以闯终点灯塔关
  // lamps 是点彩灯的六道题：[选项, 前几个可以当答案]，只写一个音节的那道考声调
  { name: '杨桃岛', sea: 3, finals: true, plan: ['learn', 'sort', 'blend', 'words', 'lanterns'], letters: ['ang', 'eng', 'ing', 'ong'], review: ['an', 'en', 'in'], fruits: 4, blend: true, light: 4, next: '第四片海域学完了，可以去闯终点灯塔关。', packs: [12],
    combos: { ang: ['b', 't', 'zh', 'sh'], eng: ['d', 'f', 'zh', 'sh'], ing: ['b', 't', 'q', 'x'], ong: ['d', 'g', 's', 'zh'] }, more: { ang: ['tang', 'zhang'], eng: ['deng', 'feng'], ing: ['ying', 'xing'], ong: ['dong', 'zhong'] }, whole: ['ying'],
    tri: [['g', 'u', 'ang'], ['k', 'u', 'ang'], ['h', 'u', 'ang'], ['j', 'i', 'ang'], ['q', 'i', 'ang'], ['x', 'i', 'ang']], triOpts: ['an', 'a'],
    sort: [{ bins: ['an', 'ang'], n: 2, items: [['ban', 0], ['bang', 1], ['tan', 0], ['tang', 1], ['shan', 0], ['shang', 1]] }, { bins: ['en', 'eng'], n: 3, items: [['fen', 0], ['feng', 1], ['shen', 0], ['sheng', 1], ['zhen', 0], ['zheng', 1]] }, { bins: ['in', 'ing'], n: 3, items: [['bin', 0], ['bing', 1], ['jin', 0], ['jing', 1], ['xin', 0], ['xing', 1], ['qin', 0], ['qing', 1]] }],
    words: [{ s: [['xing', 1], ['kong', 1]], hz: '星空' }, { s: [['chang', 2], ['cheng', 2]], hz: '长城' }, { s: [['xiong', 2], ['mao', 1]], hz: '熊猫' }, { s: [['qing', 1], ['ting', 2]], hz: '蜻蜓' }, { s: [['hong', 2], ['deng', 1]], hz: '红灯' }, { s: [['yue', 4], ['guang', 1]], hz: '月光' }],
    lamps: [[['ang0', 'eng0', 'ong0'], 3], [['in0', 'ing0', 'eng0'], 2], [['dang1', 'deng1', 'dong1'], 3], [['fen1', 'feng1', 'fang1'], 2], [['xin1', 'xing1', 'xiang1'], 2], ['ang', 'ying']],
    tip: '收尾的时候，an en in 的舌尖顶住上牙床，ang eng ing 的舌尖不动，舌头后面抬起来。ying 是整体认读音节。',
    hint: { ang: '先张大嘴巴发 a，舌头后面再抬起来，嘴巴不合上，声音从鼻子里出来。', eng: '嘴巴半开发 e，舌头后面再抬起来，声音从鼻子里出来。', ing: '嘴角拉开发 i，舌头后面再抬起来，像说“英”。', ong: '嘴唇拢成一个小圆圈，舌头后面抬起来，声音从鼻子里出来。' },
    theme: { sky: ['#0f1b45', '#3f7fb0'], fog: 0x2f5a92, grass: 0x6cc4b4, soil: 0x4a6cc0, soil2: 0x38549c, hills: [0xffe08a, 0x8fd8ff, 0xc5a8f5],
      trees: [0xffd34d, 0x57b8f0, 0x8fe0a0, 0xffd34d, 0x57b8f0, 0x8fe0a0], canopy: [0x4fae8c, 0x5fbe9a, 0x429c7c], fruit: 0xf2cf2e, roof: 0x3f8fd0,
      pops: [0x3f8fd0, 0xf0a530, 0x8f7cf0], board: 0x8f7cf0, chip: '#c9a30a', sea: 0x24407c } },
];
const SEAS = ['第一片海域', '第二片海域', '第三片海域', '第四片海域'];
// 每个拼音在哪座岛学：字母看 letters，整体认读音节看 more。声调从第一座岛就有
const HOME = Object.fromEntries(KEYS.map((k) => [k, ISLES.findIndex((it) => it.letters.includes(k) || Object.values(it.more || {}).some((a) => a.includes(k)))]));
const homeOf = (k) => HOME[k] || 0;
const isle = () => ISLES[state.isle];
const L = () => ISLES[state.isle].letters;
const toneWords = () => isle().tones || L();

// ---------- 小岛：软陶果园 ----------
const W = { banners: [], peaches: [], slides: [], lanterns: [], markers: [], mist: [], parts: [], gates: [], dashes: [], fish: [], drops: [], bins: [], run: 0 };
const DEG = Math.PI / 180;
const polar = (r, deg) => [r * Math.sin(deg * DEG), r * Math.cos(deg * DEG)];
// 四个地面站绕着岛边排开，各自朝外；第四站在岛中间的云上
const ANG = { learn: -40, row: 40, tree: -110, house: 110 };
const POS = { learn: polar(6.2, ANG.learn), row: polar(6.3, ANG.row), tree: polar(5.2, ANG.tree), house: polar(5.3, ANG.house), rowHouse: polar(6.6, ANG.house) };
const LIT = [0xff7a8a, 0xffc93c, 0x57b8f0, 0x9be37a, 0xb58cf0, 0xff9f5c];
function lathe(points, seg = 64) { return new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), seg); }
function candyTree(g, x, z, s, c) {
  const trunk = F(0xb07a52), leaf = F(c);
  add(g, new THREE.CapsuleGeometry(0.16 * s, 0.7 * s, 6, 12), trunk, [x, 0.5 * s, z]);
  add(g, new THREE.SphereGeometry(0.72 * s, 24, 18), leaf, [x, 1.45 * s, z]);
  add(g, new THREE.SphereGeometry(0.5 * s, 20, 14), leaf, [x + 0.5 * s, 1.15 * s, z + 0.15 * s]);
  add(g, new THREE.SphereGeometry(0.46 * s, 20, 14), leaf, [x - 0.48 * s, 1.2 * s, z - 0.1 * s]);
}
// 第二片海域的树：弯弯的树干，顶上一圈大叶子，挂两个果子
function palmTree(g, x, z, s, leafC, nutC) {
  const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = (x * 7 + z * 3) % 6; g.add(t);
  const trunk = F(0xc49a6c), leaf = F(leafC);
  for (let i = 0; i < 5; i++) add(t, new THREE.CylinderGeometry(0.13 * s, 0.17 * s, 0.56 * s, 12), trunk, [0.07 * s * i * i * 0.35, (0.28 + 0.5 * i) * s, 0], { rot: [0, 0, -0.07 * i] });
  const top = [0.07 * s * 16 * 0.35 + 0.02, 2.6 * s, 0];
  for (let i = 0; i < 6; i++) { const an = i / 6 * TAU; add(t, new THREE.SphereGeometry(0.62 * s, 16, 10), leaf, [top[0] + Math.cos(an) * 0.52 * s, top[1] - 0.06 * s, Math.sin(an) * 0.52 * s], { scale: [1, 0.16, 0.36], rot: [0, -an, -0.42] }); }
  add(t, new THREE.SphereGeometry(0.2 * s, 12, 10), leaf, top);
  for (const d of [-1, 1]) add(t, new THREE.SphereGeometry(0.15 * s, 12, 10), F(nutC), [top[0] + 0.14 * s * d, top[1] - 0.22 * s, 0.14 * s * d]);
}
// 第三片海域是冰雪世界：松树顶着雪，海上漂着浮冰，浮冰上站着小企鹅
function pineTree(g, x, z, s, leafC) {
  const t = new THREE.Group(); t.position.set(x, 0, z); g.add(t);
  add(t, new THREE.CylinderGeometry(0.16 * s, 0.2 * s, 0.7 * s, 12), F(0xa9744f), [0, 0.35 * s, 0]);
  const leaf = F(leafC), snow = F(0xffffff, { rough: 0.95 });
  [[0.95, 1.1, 1.05], [0.74, 1.0, 1.75], [0.52, 0.9, 2.4]].forEach(([r, h, y]) => {
    add(t, new THREE.ConeGeometry(r * s, h * s, 20), leaf, [0, y * s, 0]);
    add(t, new THREE.ConeGeometry(r * 0.62 * s, h * 0.6 * s, 20), snow, [0, (y + h * 0.22) * s, 0], { cast: false });
  });
}
function penguin(parent, x, y, z, s, turn) {
  const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = turn; p.scale.setScalar(s); parent.add(p);
  const bk = F(0x2f3550, { rough: 0.6 }), wh = F(0xffffff), or = F(0xffa53c);
  add(p, new THREE.SphereGeometry(0.42, 20, 16), bk, [0, 0.5, 0], { scale: [1, 1.25, 0.95] });
  add(p, new THREE.SphereGeometry(0.33, 18, 14), wh, [0, 0.44, 0.16], { scale: [1, 1.2, 0.7], cast: false });
  add(p, new THREE.ConeGeometry(0.07, 0.18, 10), or, [0, 0.72, 0.4], { rot: [Math.PI / 2, 0, 0], cast: false });
  for (const d of [-1, 1]) {
    add(p, new THREE.SphereGeometry(0.045, 8, 6), F(0x16182a), [0.13 * d, 0.82, 0.33], { cast: false });
    add(p, new THREE.SphereGeometry(0.12, 10, 8), bk, [0.42 * d, 0.5, 0], { scale: [0.4, 1.5, 0.8], rot: [0, 0, 0.35 * d] });
    add(p, new THREE.SphereGeometry(0.11, 10, 8), or, [0.16 * d, 0.03, 0.12], { scale: [1, 0.3, 1.5], cast: false });
  }
  return p;
}
function iceFloe(g, x, z, s, turn, withPenguin) {
  const b = new THREE.Group(); b.position.set(x, -0.42, z); b.rotation.y = turn; g.add(b);
  const ice = F(0xeaf6ff, { rough: 0.5 });
  add(b, new THREE.CylinderGeometry(1.5 * s, 1.75 * s, 0.5 * s, 7), ice, [0, 0.12 * s, 0]);
  add(b, new THREE.DodecahedronGeometry(0.8 * s, 0), F(0xcfe9ff, { rough: 0.4 }), [-0.55 * s, 0.72 * s, -0.25 * s], { scale: [1, 1.5, 0.9], rot: [0.2, 0.6, 0.1] });
  if (withPenguin) penguin(b, 0.5 * s, 0.37 * s, 0.3 * s, 0.95 * s, -turn + 0.4);
  return b;
}
function snowman(g, x, z, s, scarfC) {
  const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = 0.5; g.add(t);
  const wh = F(0xffffff, { rough: 0.95 }), dk = F(0x2b2330);
  add(t, new THREE.SphereGeometry(0.62 * s, 22, 16), wh, [0, 0.55 * s, 0]);
  add(t, new THREE.SphereGeometry(0.44 * s, 20, 14), wh, [0, 1.38 * s, 0]);
  add(t, new THREE.TorusGeometry(0.36 * s, 0.09 * s, 8, 20), F(scarfC), [0, 1.06 * s, 0], { rot: [Math.PI / 2, 0, 0] });
  add(t, new THREE.ConeGeometry(0.07 * s, 0.34 * s, 10), F(0xff8a3c), [0, 1.38 * s, 0.56 * s], { rot: [Math.PI / 2, 0, 0], cast: false });
  for (const d of [-1, 1]) add(t, new THREE.SphereGeometry(0.05 * s, 8, 6), dk, [0.15 * s * d, 1.5 * s, 0.4 * s], { cast: false });
  add(t, new THREE.CylinderGeometry(0.3 * s, 0.34 * s, 0.34 * s, 16), F(scarfC), [0, 1.9 * s, 0]);
  add(t, new THREE.CylinderGeometry(0.46 * s, 0.46 * s, 0.05 * s, 18), F(scarfC), [0, 1.74 * s, 0]);
}
function sailBoat(g, x, z, s, hullC, sailC, turn) {
  const b = new THREE.Group(); b.position.set(x, -0.42, z); b.rotation.y = turn; g.add(b);
  add(b, new THREE.SphereGeometry(1, 24, 14), F(hullC), [0, 0, 0], { scale: [1.7 * s, 0.6 * s, 0.75 * s] });
  add(b, new THREE.CylinderGeometry(0.06 * s, 0.06 * s, 2.9 * s, 8), F(0xffffff), [0, 1.6 * s, 0]);
  const tri = new THREE.Shape(); tri.moveTo(0, 0); tri.lineTo(1.5 * s, 0); tri.lineTo(0, 2.2 * s); tri.lineTo(0, 0);
  const sm = F(sailC); sm.side = THREE.DoubleSide;
  add(b, new THREE.ShapeGeometry(tri), sm, [0.1 * s, 0.75 * s, 0]);
  const tri2 = new THREE.Shape(); tri2.moveTo(0, 0); tri2.lineTo(-1.0 * s, 0); tri2.lineTo(0, 1.6 * s); tri2.lineTo(0, 0);
  const sm2 = F(0xffffff); sm2.side = THREE.DoubleSide;
  add(b, new THREE.ShapeGeometry(tri2), sm2, [-0.1 * s, 0.75 * s, 0]);
  add(b, new THREE.SphereGeometry(0.1 * s, 10, 8), F(0xff5d73), [0, 3.1 * s, 0]);
  return b;
}
// 第四片海域是星空：小岛飘在太空里，外面绕着一圈星环，周围有行星、火箭和月兔
const sparkTex = () => makeTex('spark', 64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
function glowing(color, k = 0.5, o) { const m = F(color, o); m.emissive.setHex(color); m.emissiveIntensity = k; return m; }
function starGeo(r) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, q = i % 2 ? r * 0.52 : r; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: r * 0.3, bevelEnabled: true, bevelThickness: r * 0.14, bevelSize: r * 0.14, bevelSegments: 2, steps: 1 }); geo.center();
  return geo;
}
// 一片光点：pts 是坐标，cols 是可以挑的颜色。size 按屏幕像素算
function dots(parent, pts, cols, size, opacity = 1) {
  const pos = new Float32Array(pts.length * 3), col = new Float32Array(pts.length * 3), c = new THREE.Color();
  pts.forEach((p, i) => { pos.set(p, i * 3); c.setHex(pick(cols)); col.set([c.r, c.g, c.b], i * 3); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ map: sparkTex(), size: size * Math.min(devicePixelRatio || 1, 2), sizeAttenuation: false, vertexColors: true, transparent: true, opacity, depthWrite: false, fog: false })); m.frustumCulled = false; parent.add(m);
  return m;
}
function starTree(g, x, z, s, leafC, starC) {
  const t = new THREE.Group(); t.position.set(x, 0, z); g.add(t);
  add(t, new THREE.CylinderGeometry(0.13 * s, 0.2 * s, 1.2 * s, 12), F(0x7b6cc4), [0, 0.6 * s, 0]);
  const leaf = F(leafC), lamp = glowing(starC, 0.6);
  for (const [r, y] of [[0.88, 1.45], [0.66, 2.08], [0.42, 2.62]]) add(t, new THREE.SphereGeometry(r * s, 24, 16), leaf, [0, y * s, 0], { scale: [1, 0.74, 1] });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, up = i % 2; add(t, new THREE.SphereGeometry(0.075 * s, 8, 6), lamp, [Math.sin(a) * (up ? 0.65 : 0.86) * s, (up ? 2.16 : 1.5) * s, Math.cos(a) * (up ? 0.65 : 0.86) * s], { cast: false }); }
  add(t, starGeo(0.3 * s), lamp, [0, 3.14 * s, 0]);
}
function crystals(g, x, z, r, h, c) {
  const t = new THREE.Group(); t.position.set(x, 0, z); g.add(t);
  const m = F(c, { rough: 0.35, flat: true }); m.emissive.setHex(c); m.emissiveIntensity = 0.12;
  for (const [dx, dz, k, tx, tz] of [[0, 0, 1, 0.04, 0.02], [-0.66, 0.12, 0.64, 0.08, 0.24], [0.64, 0.1, 0.74, 0.05, -0.22], [0.1, 0.6, 0.42, 0.24, -0.05]]) {
    const p = new THREE.Group(), w = r * (0.24 + 0.18 * k); p.position.set(dx * r, -0.1, dz * r); p.rotation.set(tx, dx * 2, tz); t.add(p);
    add(p, new THREE.CylinderGeometry(w, w * 1.18, h * k, 6), m, [0, h * k / 2, 0]);
    add(p, new THREE.ConeGeometry(w, h * k * 0.42, 6), m, [0, h * k * 1.21, 0]);
  }
}
function planet(parent, x, y, z, r, c, ringC) {
  const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p);
  const m = F(c), spot = F(new THREE.Color(c).multiplyScalar(0.82)); m.fog = spot.fog = false;
  add(p, new THREE.SphereGeometry(r, 32, 22), m, [0, 0, 0], { cast: false });
  for (const [a, b, k] of [[0.5, 0.35, 0.3], [-0.55, 0.1, 0.22], [0.1, -0.5, 0.26], [-0.2, 0.75, 0.16]]) { const n = new V3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)), d = add(p, new THREE.SphereGeometry(r * k, 16, 10), spot, n.clone().multiplyScalar(r * 0.985).toArray(), { scale: [1, 1, 0.12], cast: false }); d.lookAt(p.localToWorld(n.multiplyScalar(r * 9))); }
  if (ringC) { const rm = F(ringC, { opacity: 0.92 }); rm.side = THREE.DoubleSide; rm.fog = false; add(p, new THREE.RingGeometry(r * 1.4, r * 2.05, 56), rm, [0, 0, 0], { rot: [-1.2, 0.28, 0], cast: false, receive: false }); }
  return p;
}
function rabbit(parent, x, y, z, s, turn) {
  const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = turn; p.scale.setScalar(s); parent.add(p);
  const wh = F(0xffffff, { rough: 0.9 }), pk = F(0xffa9c0), dk = F(0x2b2330, { rough: 0.4 });
  add(p, new THREE.SphereGeometry(0.42, 22, 16), wh, [0, 0.42, 0], { scale: [1, 1.02, 0.92] });
  add(p, new THREE.SphereGeometry(0.37, 22, 16), wh, [0, 1.02, 0.06]);
  add(p, new THREE.SphereGeometry(0.14, 12, 10), wh, [0, 0.34, -0.42]);
  add(p, new THREE.SphereGeometry(0.04, 8, 6), pk, [0, 0.97, 0.43], { cast: false });
  for (const d of [-1, 1]) {
    add(p, new THREE.CapsuleGeometry(0.1, 0.44, 6, 12), wh, [0.16 * d, 1.6, 0], { rot: [-0.06, 0, -0.16 * d] });
    add(p, new THREE.CapsuleGeometry(0.05, 0.36, 4, 8), pk, [0.16 * d, 1.6, 0.075], { rot: [-0.06, 0, -0.16 * d], cast: false });
    add(p, new THREE.SphereGeometry(0.052, 10, 8), dk, [0.14 * d, 1.08, 0.4], { cast: false });
    add(p, new THREE.SphereGeometry(0.075, 10, 8), pk, [0.24 * d, 0.95, 0.35], { scale: [1, 0.6, 0.4], cast: false });
    add(p, new THREE.SphereGeometry(0.15, 12, 10), wh, [0.2 * d, 0.1, 0.26], { scale: [1, 0.65, 1.5] });
    add(p, new THREE.SphereGeometry(0.11, 12, 10), wh, [0.36 * d, 0.56, 0.24], { scale: [0.9, 1.3, 0.9] });
  }
  return p;
}
// 飘在外面的月亮石：一块带坑的石头，上面站着月兔
function moonRock(g, x, z, s, turn, withRabbit) {
  const b = new THREE.Group(); b.position.set(x, -0.42, z); b.rotation.y = turn; g.add(b);
  const rock = F(0xe9e0f8, { rough: 0.95 }), pit = F(0xc9bce6);
  add(b, new THREE.SphereGeometry(1.5 * s, 28, 18), rock, [0, -0.5 * s, 0], { scale: [1, 0.62, 0.92] });
  for (const [px, pz, r] of [[-0.7, 0.5, 0.3], [0.85, -0.3, 0.24], [-0.2, -0.75, 0.2]]) add(b, new THREE.SphereGeometry(r * s, 16, 8), pit, [px * s, 0.27 * s, pz * s], { scale: [1, 0.22, 1], cast: false });
  if (withRabbit) rabbit(b, 0.25 * s, 0.36 * s, 0.15 * s, 0.95 * s, 0.3 - turn);
  return b;
}
function ufo(g, x, z, s, c) {
  const b = new THREE.Group(); b.position.set(x, -0.42, z); g.add(b);
  add(b, new THREE.SphereGeometry(1.1 * s, 28, 16), F(c, { rough: 0.5 }), [0, 0.9 * s, 0], { scale: [1, 0.26, 1] });
  add(b, new THREE.SphereGeometry(0.52 * s, 22, 16), glowing(0xaef0ff, 0.25, { rough: 0.2 }), [0, 1.08 * s, 0]);
  const lamp = glowing(0xffd76a, 0.8);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; add(b, new THREE.SphereGeometry(0.09 * s, 8, 6), lamp, [Math.sin(a) * 0.95 * s, 0.82 * s, Math.cos(a) * 0.95 * s], { cast: false }); }
  return b;
}
// 小火箭：船身上五盏灯，读短句的时候读完一句亮一盏
function makeRocket(trimC) {
  const r = new THREE.Group(), wh = F(0xfffaf3, { rough: 0.6 }), tr = F(trimC, { rough: 0.55 }), dk = F(0x4a3f72, { rough: 0.5 });
  add(r, lathe([[0, 0.42], [0.46, 0.42], [0.66, 0.9], [0.7, 1.5], [0.6, 2.15], [0.44, 2.6]], 40), wh);
  add(r, lathe([[0.46, 2.58], [0.3, 2.98], [0.12, 3.28], [0, 3.36]], 36), tr);
  add(r, new THREE.TorusGeometry(0.45, 0.055, 8, 36), tr, [0, 2.58, 0], { rot: [Math.PI / 2, 0, 0] });
  add(r, new THREE.CylinderGeometry(0.34, 0.47, 0.26, 28), dk, [0, 0.32, 0]);
  add(r, new THREE.TorusGeometry(0.27, 0.07, 10, 28), tr, [0, 1.86, 0.64], { rot: [-0.1, 0, 0] });
  add(r, new THREE.SphereGeometry(0.26, 20, 14), glowing(0x9fe8ff, 0.3, { rough: 0.2 }), [0, 1.86, 0.58], { scale: [1, 1, 0.35], cast: false });
  const fin = new THREE.Shape(); fin.moveTo(0.5, 0.55); fin.lineTo(0.66, 1.3); fin.quadraticCurveTo(1.2, 0.95, 1.18, 0.06); fin.quadraticCurveTo(0.95, 0.3, 0.5, 0.55);
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 }); fg.translate(0, 0, -0.05);
  for (let i = 0; i < 3; i++) add(r, fg, tr, [0, 0, 0], { rot: [0, Math.PI / 2 + i / 3 * TAU, 0] });
  const lamps = [-2, -1, 0, 1, 2].map((i) => { const a = i * 0.36, m = new THREE.MeshStandardMaterial({ color: 0xcfc8dc, roughness: 0.5, emissive: LIT[i + 2], emissiveIntensity: 0 }); add(r, new THREE.SphereGeometry(0.095, 14, 10), m, [Math.sin(a) * 0.7, 1.2, Math.cos(a) * 0.7], { cast: false }); return m; });
  const flame = new THREE.Group(); flame.position.y = 0.2; flame.visible = false; r.add(flame);
  for (const [c, w, h] of [[0xff8a3c, 0.32, 1.15], [0xffe27a, 0.19, 0.75]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 18), new THREE.MeshBasicMaterial({ color: c })); m.rotation.x = Math.PI; m.position.y = -h / 2; flame.add(m); }
  r.userData = { lamps, flame };
  return r;
}
function rocketLamp(i, on) { const m = W.rocket.userData.lamps[i]; m.emissiveIntensity = on ? 0.8 : 0; m.color.setHex(on ? LIT[i] : 0xcfc8dc); }
const ROCKET_HOME = [3.0, 0.1, -4.2];
function starWorld(g, TH, soft) {
  // 岛上：星星树、水晶山、发射台上的火箭
  starTree(g, ...polar(8.0, -75), 0.95, TH.trees[0], 0xffe27a); starTree(g, ...polar(8.0, 75), 0.95, TH.trees[1], 0xffe27a); starTree(g, -2.4, -3.6, 1.1, TH.trees[2], 0xffe27a);
  starTree(g, ...polar(8.2, 152), 0.82, TH.trees[4], 0xffe27a); starTree(g, ...polar(8.2, -152), 0.82, TH.trees[5], 0xffe27a);
  crystals(g, 0, -6.3, 1.7, 2.7, TH.hills[0]); crystals(g, -3.2, -6.0, 1.2, 1.7, TH.hills[1]); crystals(g, 5.4, -5.4, 1.0, 1.4, TH.hills[2]);
  add(g, new THREE.CylinderGeometry(1.15, 1.25, 0.12, 36), soft, [ROCKET_HOME[0], 0.05, ROCKET_HOME[2]]);
  add(g, new THREE.TorusGeometry(0.85, 0.05, 8, 36), glowing(0xffc93c, 0.5), [ROCKET_HOME[0], 0.12, ROCKET_HOME[2]], { rot: [Math.PI / 2, 0, 0], cast: false });
  W.rocket = makeRocket(TH.roof); W.rocket.position.set(...ROCKET_HOME); g.add(W.rocket);
  // 岛外面：一圈星环，四样飘着的东西
  const ring = new THREE.Group(); ring.position.y = -1.0; ring.rotation.set(0.05, 0, -0.05); g.add(ring); W.ring = ring;
  for (const [r0, r1, c, op] of [[10.5, 11.3, TH.hills[0], 0.34], [11.5, 12.8, 0xffffff, 0.16], [13.0, 13.3, TH.hills[1], 0.4]]) { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 120), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; ring.add(m); }
  dots(ring, Array.from({ length: 260 }, () => { const a = Math.random() * TAU, r = rand(10.4, 13.4); return [Math.sin(a) * r, rand(-0.12, 0.16), Math.cos(a) * r]; }), [0xffffff, 0xffe27a, 0xffc2ea, 0xa8f0ff], 4.5);
  W.boats = [planet(g, -13.4, -0.42, 1.6, 1.25, 0xffa9c8, 0xffe9b0), ufo(g, 14.6, 3.4, 0.95, TH.pops[1]), moonRock(g, 4.8, -16.5, 1.35, 0.2, true), planet(g, -10.2, -0.42, -10.4, 0.85, 0x7fe0c8)];
  // 天上：满天星、一个大月亮、一个带环的行星，隔一会儿有一颗流星
  const sky = new THREE.Group(); g.add(sky); W.stars = sky;
  const far = (n) => Array.from({ length: n }, () => { const y = rand(-1, 1), a = Math.random() * TAU, r = Math.sqrt(1 - y * y); return [Math.sin(a) * r * 88, y * 88, Math.cos(a) * r * 88]; });
  dots(sky, far(900), [0xffffff, 0xdfe4ff, 0xffe9c0], 2.6, 0.85);
  W.twinkle = [dots(sky, far(110), [0xffffff, 0xffe27a], 6.5), dots(sky, far(110), [0xffffff, 0xa8e8ff, 0xffc2ea], 6.5)];
  W.moonBall = planet(g, 16, 10.5, -36, 3.3, 0xfff0b8);
  planet(g, -17, 12, -38, 2.0, 0xb58cf0, 0xffc2ea);
  W.meteor = new THREE.Mesh(new THREE.ConeGeometry(0.1, 3.4, 8), new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0, fog: false })); W.meteor.rotation.z = -1.08; g.add(W.meteor);
}
// 月宫：小故事后半段的场景，搭在 x = 400 的地方，读故事的时候才搭。月面是半径 40 的球顶
const MOON_X = 400, moonY = (x, z) => Math.sqrt(1600 - x * x - z * z) - 40;
const plaqueTex = () => makeTex('plaque', 256, 128, (x, w, h) => {
  x.fillStyle = '#3f4fa8'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffd35c'; x.lineWidth = 12; x.strokeRect(6, 6, w - 12, h - 12);
  x.fillStyle = '#ffe9a8'; x.font = '800 80px ui-rounded, "Yuanti SC", "PingFang SC", "Microsoft YaHei", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('月宫', w / 2, h / 2 + 5);
});
function buildMoon() {
  if (W.stage) return;
  const s = new THREE.Group(); s.position.x = MOON_X; s.visible = false; W.g.add(s); W.stage = s;
  const ground = F(0xf4ecd6, { rough: 0.95 }), pit = F(0xdccfae, { rough: 0.95 }), wh = F(0xffffff), wall = F(0xfff3dd), red = F(0xe4506a, { rough: 0.6 }), roof = F(0xffb23e, { rough: 0.6, flat: true }), gold = glowing(0xffd35c, 0.3), trunk = F(0x9a6a4a);
  add(s, new THREE.SphereGeometry(40, 120, 56, 0, TAU, 0, 0.9), ground, [0, -40, 0], { cast: false });
  for (const [x, z, r] of [[-1.4, 3.6, 0.55], [2.6, 4.2, 0.8], [-5.0, 2.2, 0.9], [6.6, 2.2, 0.6], [-2.6, -4.6, 0.9], [6.4, -3.4, 1.1], [0.4, 6.4, 0.7], [-7.4, -1.6, 0.7]]) {
    const c = new THREE.Group(); c.position.set(x, moonY(x, z), z); c.rotation.set(z / 40, 0, -x / 40); s.add(c);
    add(c, new THREE.TorusGeometry(r, r * 0.16, 10, 32), ground, [0, 0, 0], { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.7] }); add(c, new THREE.CircleGeometry(r, 32), pit, [0, 0.02, 0], { rot: [-Math.PI / 2, 0, 0], cast: false });
  }
  // 六角的两层小楼，正面一个圆门
  const h = new THREE.Group(); h.position.set(1.5, moonY(1.5, -3.6), -3.6); h.scale.setScalar(0.84); s.add(h);
  const hex = (pts, m) => add(h, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), 6, Math.PI / 6), m);
  add(h, new THREE.CylinderGeometry(2.75, 2.95, 0.34, 48), wh, [0, 0.1, 0]); add(h, new THREE.CylinderGeometry(2.4, 2.5, 0.28, 48), wall, [0, 0.4, 0]);
  const wallF = F(0xfff3dd, { flat: true }); hex([[1.72, 0.5], [1.72, 2.7]], wallF); hex([[1.0, 3.2], [1.0, 4.0]], wallF);
  hex([[2.62, 2.42], [2.7, 2.56], [2.1, 2.78], [1.5, 3.14], [1.0, 3.6]], roof); hex([[0, 2.44], [2.62, 2.42]], red);
  hex([[1.72, 3.78], [1.8, 3.92], [1.3, 4.14], [0.7, 4.56], [0.12, 5.2]], roof); hex([[0, 3.8], [1.72, 3.78]], red);
  add(h, new THREE.SphereGeometry(0.22, 18, 14), gold, [0, 5.32, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) / 6 * TAU, x = Math.sin(a), z = Math.cos(a);
    add(h, new THREE.CylinderGeometry(0.11, 0.12, 2.0, 14), red, [x * 2.06, 1.5, z * 2.06]);
    add(h, new THREE.SphereGeometry(0.13, 12, 10), gold, [x * 2.68, 2.6, z * 2.68]); add(h, new THREE.SphereGeometry(0.1, 12, 10), gold, [x * 1.79, 3.96, z * 1.79]);
  }
  add(h, new THREE.CircleGeometry(0.72, 40), glowing(0xffdf8a, 0.5), [0, 1.3, 1.5], { cast: false }); add(h, new THREE.TorusGeometry(0.76, 0.1, 12, 40), red, [0, 1.3, 1.51]);
  add(h, new THREE.BoxGeometry(1.06, 0.54, 0.1), gold, [0, 2.36, 2.1], { rot: [0.16, 0, 0] }); const pl = add(h, new THREE.PlaneGeometry(0.98, 0.47), new THREE.MeshStandardMaterial({ map: plaqueTex(), roughness: 0.8 }), [0, 2.35, 2.16], { rot: [0.16, 0, 0], cast: false }); pl.receiveShadow = false;
  const lamp = glowing(0xff6f52, 0.55);
  for (const d of [-1, 1]) { add(h, new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), gold, [d * 1.12, 2.3, 2.18], { cast: false }); add(h, new THREE.SphereGeometry(0.21, 18, 14), lamp, [d * 1.12, 1.98, 2.18], { scale: [1, 0.86, 1] }); for (const k of [-1, 1]) add(h, new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14), gold, [d * 1.12, 1.98 + k * 0.18, 2.18]); }
  // 桂花树
  const t = new THREE.Group(); t.position.set(-3.7, moonY(-3.7, -1.9), -1.9); s.add(t);
  add(t, new THREE.CapsuleGeometry(0.24, 1.5, 8, 14), trunk, [0, 0.9, 0]); add(t, new THREE.CapsuleGeometry(0.12, 0.7, 6, 10), trunk, [0.45, 1.75, 0.1], { rot: [0, 0, -0.8] });
  const leaf = [0x5fb37a, 0x6fc08a, 0x54a46e].map((c) => F(c)), bloom = glowing(0xffc83c, 0.35);
  [[0, 2.7, 0, 1.12], [-0.85, 2.35, 0.25, 0.82], [0.9, 2.45, 0.2, 0.84], [0.1, 3.4, -0.1, 0.74]].forEach(([x, y, z, r], i) => {
    add(t, new THREE.SphereGeometry(r, 26, 18), leaf[i % 3], [x, y, z]);
    for (let k = 0; k < 9; k++) { const a = k * 2.4 + i, u = 0.75 - k * 0.17, q = Math.sqrt(1 - u * u); add(t, new THREE.SphereGeometry(0.07, 8, 6), bloom, [x + Math.sin(a) * q * r, y + u * r, z + Math.cos(a) * q * r], { cast: false }); }
  });
  // 天上的白云，还有远处蓝绿色的家
  for (const [x, y, z, k] of [[4.6, 8.6, 1.4, 1.15], [2.6, 7.7, -0.8, 1.0], [6.2, 7.4, -0.6, 0.95], [3.6, 10.4, 0.2, 0.9]]) puff(s, x, y, z, k, wh);
  const home = planet(s, 12.6, 4.6, -27, 2.0, 0x4fb4f0), green = F(0x86d47c); green.fog = false; home.children.slice(1).forEach((c) => { c.material = green; });
  const rb = rabbit(s, 0, 0, 0, 0.9, 0);
  // 桂花糖：一颗包着糖纸的糖
  const candy = new THREE.Group(), wrap = F(0xff8fb3, { rough: 0.5 }); candy.visible = false; s.add(candy);
  add(candy, new THREE.SphereGeometry(0.2, 18, 14), glowing(0xffc83c, 0.35), [0, 0, 0], { scale: [1.2, 1, 1] });
  for (const d of [-1, 1]) add(candy, new THREE.ConeGeometry(0.17, 0.24, 12), wrap, [d * 0.32, 0, 0], { rot: [0, 0, d * Math.PI / 2] });
  s.userData = { rb, candy, hop: false };
}
function puff(g, x, y, z, s, mat) {
  const c = new THREE.Group();
  add(c, new THREE.SphereGeometry(0.8 * s, 20, 14), mat, [0, 0, 0], { cast: false });
  add(c, new THREE.SphereGeometry(0.6 * s, 20, 14), mat, [0.8 * s, -0.1, 0.1], { cast: false });
  add(c, new THREE.SphereGeometry(0.55 * s, 20, 14), mat, [-0.75 * s, -0.12, -0.1], { cast: false });
  c.position.set(x, y, z); g.add(c);
  return c;
}
// 棒棒糖牌：一根棍子，顶上一个圆片，圆片两面写字母
function makeBanner(i, colors) {
  const b = new THREE.Group();
  add(b, new THREE.CylinderGeometry(0.055, 0.055, 1.3, 12), F(0xffffff), [0, 0.65, 0]);
  const head = new THREE.Group(); head.position.y = 1.9;
  add(head, new THREE.CylinderGeometry(0.66, 0.66, 0.16, 44), F(colors[i], { rough: 0.6 }), [0, 0, 0], { rot: [Math.PI / 2, 0, 0] });
  const mat = new THREE.MeshStandardMaterial({ map: bannerTex(L()[i], 0), roughness: 0.8, emissive: 0xffd76a, emissiveIntensity: 0 });
  for (const s of [1, -1]) { const m = add(head, new THREE.CircleGeometry(0.53, 44), mat, [0, 0, 0.085 * s], { rot: [0, s > 0 ? 0 : Math.PI, 0], cast: false }); m.receiveShadow = false; }
  b.add(head);
  b.userData = { mat, flag: head };
  return b;
}
function setBanner(b, ch, tone) { b.userData.mat.map = bannerTex(ch, tone); b.userData.id = ch + (tone || ''); }

function buildWorld() {
  const TH = isle().theme;
  if (W.g) {   // 换岛：拆掉旧岛
    scene.remove(W.g);
    W.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && !o.material.map) o.material.dispose(); });
    for (const k of ['banners', 'peaches', 'slides', 'lanterns', 'markers', 'mist', 'gates', 'dashes', 'fish', 'drops', 'bins']) W[k] = [];
    W.boats = W.snow = W.ring = W.stars = W.twinkle = W.meteor = W.rocket = W.moonBall = W.stage = null;
  }
  scene.background = skyTexture(TH.sky[0], TH.sky[1]);
  scene.fog = new THREE.Fog(TH.fog, 36, 84);
  if (!W.env) {
    W.env = true;
    W.hemi = new THREE.HemisphereLight(0xffffff, 0xffd9b8, 1.9); scene.add(W.hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2.3);
    sun.position.set(9, 16, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -13; sc.right = 13; sc.top = 13; sc.bottom = -13; sc.near = 1; sc.far = 60;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target); W.sun = sun;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.MeshBasicMaterial({ color: 0xfff0a8, fog: false }));
    disc.position.set(16, 11, -34); scene.add(disc); W.disc = disc;
  }

  const g = new THREE.Group(); scene.add(g); W.g = g;
  const sea = isle().sea || 0, beach = sea === 1 || sea === 2, snow = sea === 2, star = sea === 3;   // 第二、三片海域的岛泡在海里，第一、四片的飘在空中
  W.disc.visible = !star; W.hemi.color.setHex(star ? 0xe4e2ff : 0xffffff); W.hemi.groundColor.setHex(star ? 0x9a8ce8 : 0xffd9b8); W.hemi.intensity = star ? 1.7 : 1.9; W.sun.intensity = star ? 2.1 : 2.3;
  const white = F(0xffffff, { rough: 0.95 }), cream = F(0xfff3dd), trunk = F(0xb07a52);
  const soil = F(TH.soil); soil.side = THREE.DoubleSide;
  const soil2 = F(TH.soil2); soil2.side = THREE.DoubleSide;
  const grass = F(TH.grass); grass.side = THREE.DoubleSide;
  // 浮岛
  add(g, lathe([[0, 0], [8.9, 0], [9.14, -0.1], [9.2, -0.35]]), beach ? F(TH.sand) : grass, [0, 0, 0], { cast: false });
  add(g, lathe([[0, -5.4], [2.2, -5.0], [5.0, -3.6], [7.6, -1.8], [9.0, -0.62], [9.2, -0.35]]), soil);
  add(g, lathe([[0, -5.42], [1.4, -5.3], [3.0, -4.78], [4.0, -4.22]], 40), soil2);
  // 第二片海域的岛不飘在天上，泡在海里：一圈沙滩，四周是海水、帆船和礁石
  if (beach) {
    const sand = F(TH.sand); sand.side = THREE.DoubleSide;
    const lawn = add(g, new THREE.CircleGeometry(7.6, 72), grass, [0, 0.012, 0], { rot: [-Math.PI / 2, 0, 0], cast: false }); lawn.receiveShadow = true;
    for (let i = 0; i < 14; i++) { const [x, z] = polar(7.5, i / 14 * 360 + 8); add(g, new THREE.SphereGeometry(0.8, 14, 8), sand, [x, 0.005, z], { scale: [1, 0.035, 1], cast: false }); }
    const water = add(g, new THREE.CircleGeometry(90, 72), F(TH.sea, { rough: 0.35 }), [0, -0.42, 0], { rot: [-Math.PI / 2, 0, 0], cast: false }); water.receiveShadow = true;
    add(g, new THREE.TorusGeometry(9.32, 0.16, 8, 72), white, [0, -0.42, 0], { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.4], cast: false });
    add(g, new THREE.TorusGeometry(10.3, 0.07, 6, 72), white, [0, -0.41, 0], { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.3], cast: false });
    // 后面的礁石
    for (const [x, z, r, h, c] of [[-1.2, -6.6, 2.0, 2.3, TH.hills[0]], [1.9, -6.4, 1.5, 1.5, TH.hills[1]], [-3.6, -5.6, 1.1, 1.0, TH.hills[2]]])
      add(g, new THREE.DodecahedronGeometry(1, 1), F(c, { rough: 0.9 }), [x, h * 0.3, z], { scale: [r, h, r * 0.9], rot: [0.2, x, 0.1] });
    if (snow) {
      pineTree(g, ...polar(8.0, -75), 1.0, TH.canopy[0]);
      pineTree(g, ...polar(8.0, 75), 1.0, TH.canopy[1]);
      pineTree(g, -2.6, -3.4, 1.2, TH.canopy[2]);
      snowman(g, 3.0, -4.2, 1.05, TH.roof);
      pineTree(g, ...polar(8.2, 152), 0.85, TH.canopy[1]);
      pineTree(g, ...polar(8.2, -152), 0.85, TH.canopy[2]);
      W.boats = [iceFloe(g, -12.6, 2.2, 1.1, 0.5, true), iceFloe(g, 15.0, 4.0, 0.85, -0.7, false), iceFloe(g, 4.5, -17, 1.3, 0.2, true), iceFloe(g, -9.5, -9.5, 0.7, 1.2, false)];
      // 飘雪：两百多片雪花慢慢往下落，落到地面再回到天上
      const n = 240, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 34; pos[i * 3 + 1] = Math.random() * 13; pos[i * 3 + 2] = (Math.random() - 0.5) * 34; }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      W.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.13, transparent: true, opacity: 0.9, depthWrite: false })); W.snow.frustumCulled = false; g.add(W.snow);
    } else {
    palmTree(g, ...polar(8.0, -75), 1.0, TH.canopy[0], TH.fruit);
    palmTree(g, ...polar(8.0, 75), 1.0, TH.canopy[1], TH.fruit);
    palmTree(g, -2.6, -3.4, 1.25, TH.canopy[2], TH.fruit);
    palmTree(g, 3.0, -4.2, 1.1, TH.canopy[0], TH.fruit);
    palmTree(g, ...polar(8.2, 152), 0.9, TH.canopy[1], TH.fruit);
    palmTree(g, ...polar(8.2, -152), 0.9, TH.canopy[2], TH.fruit);
    W.boats = [sailBoat(g, -12.6, 2.2, 1.15, 0xffffff, TH.roof, 0.5), sailBoat(g, 15.0, 4.0, 0.9, TH.hills[0], TH.pops[1], -0.7), sailBoat(g, 4.5, -17, 1.3, 0xffffff, TH.pops[2], 0.2)];
    for (const [x, z, c] of [[11.2, 5.4, 0xff5d73], [-10.6, -4.2, 0xffc93c]]) { add(g, new THREE.TorusGeometry(0.42, 0.16, 10, 20), F(c), [x, -0.36, z], { rot: [Math.PI / 2, 0, 0], cast: false }); }
    }
  } else if (star) starWorld(g, TH, cream);
  else {
  // 后面的三座布丁山
  for (const [x, z, r, h, c] of [[0, -6.4, 2.4, 3.3, TH.hills[0]], [-2.9, -6.3, 1.7, 2.1, TH.hills[1]], [2.8, -6.5, 1.6, 1.9, TH.hills[2]]]) {
    add(g, new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI / 2), F(c), [x, 0, z], { scale: [r, h, r] });
    add(g, new THREE.SphereGeometry(1, 32, 12, 0, TAU, 0, 0.62), cream, [x, 0.02, z], { scale: [r * 1.02, h * 1.02, r * 1.02] });
  }
  // 糖果树
  candyTree(g, ...polar(8.0, -75), 0.9, TH.trees[0]);
  candyTree(g, ...polar(8.0, 75), 0.9, TH.trees[1]);
  candyTree(g, -2.3, -3.6, 1.05, TH.trees[2]);
  candyTree(g, 2.5, -3.9, 1.0, TH.trees[3]);
  candyTree(g, ...polar(8.2, 152), 0.8, TH.trees[4]);
  candyTree(g, ...polar(8.2, -152), 0.8, TH.trees[5]);
  }
  // 从中间通向四站的垫脚石，还有小花
  for (const a of Object.values(ANG)) for (const r of [1.9, 3.0, 4.1]) { const [x, z] = polar(r, a); add(g, new THREE.SphereGeometry(0.34, 18, 12), cream, [x, 0.02, z], { scale: [1, 0.2, 1], cast: false }); }
  for (const r of [2.0, 3.2, 4.4, 5.6]) add(g, new THREE.SphereGeometry(0.34, 18, 12), cream, [0, 0.02, r], { scale: [1, 0.2, 1], cast: false });
  [[1.9, 7.9], [-2.2, 7.6], [7.2, 4.6], [-7.3, 4.4], [8.4, -0.6], [-8.3, -0.9], [5.0, 1.0], [-4.9, 1.2], [0.9, -3.0], [6.6, -5.2], [-6.4, -5.4], [-0.9, 3.6]].forEach(([x, z], i) => {
    if (star) {   // 星空海域的地上长发光的小蘑菇
      const c = [0xffd34d, 0x8ff0ff, 0xffa8e0][i % 3], k = 0.8 + (i % 4) * 0.12;
      add(g, new THREE.CylinderGeometry(0.05 * k, 0.07 * k, 0.26 * k, 8), white, [x, 0.13 * k, z], { cast: false });
      add(g, new THREE.SphereGeometry(0.2 * k, 16, 10, 0, TAU, 0, Math.PI / 2), glowing(c, 0.45), [x, 0.23 * k, z], { cast: false });
      return;
    }
    add(g, new THREE.CapsuleGeometry(0.03, 0.16, 4, 6), F(0x6fcf6a), [x, 0.12, z], { cast: false });
    add(g, new THREE.SphereGeometry(0.11, 10, 8), F([0xff7a8a, 0xffc93c, 0xffffff][i % 3]), [x, 0.3, z], { cast: false });
  });
  // 第五站：小屋和一串彩灯
  const house = new THREE.Group(); house.position.set(POS.house[0], 0, POS.house[1]); house.rotation.y = ANG.house * DEG; g.add(house); W.house = house;
  add(house, new THREE.SphereGeometry(1.25, 32, 16, 0, TAU, 0, Math.PI / 2), cream, [0, 0, 0], { scale: [1, 1.1, 1] });
  add(house, new THREE.ConeGeometry(1.52, 1.1, 36), F(TH.roof), [0, 1.62, 0]);
  add(house, new THREE.SphereGeometry(0.18, 14, 10), cream, [0, 2.22, 0]);
  add(house, new THREE.CapsuleGeometry(0.26, 0.32, 6, 14), F(0x8d5a44), [0, 0.42, 1.16], { scale: [1, 1, 0.3] });
  for (const s of [-1, 1]) {
    add(house, new THREE.SphereGeometry(0.2, 14, 10), F(0xbfe6ff, { rough: 0.3 }), [0.68 * s, 0.82, 0.98], { scale: [1, 1, 0.5] });
    add(house, new THREE.CapsuleGeometry(0.07, 3.7, 6, 12), white, [2.15 * s, 1.92, 1.3]);
    add(house, new THREE.SphereGeometry(0.14, 12, 10), F(0xffc93c), [2.15 * s, 3.9, 1.3]);
  }
  const pts = [];
  for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push(new V3(-2.15 + 4.3 * u, 3.78 - Math.sin(u * Math.PI) * 0.45, 1.3)); }
  add(house, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.02, 5), trunk, [0, 0, 0], { cast: false });
  for (let i = 0; i < 6; i++) {
    const u = (i + 0.5) / 6;
    const mat = new THREE.MeshStandardMaterial({ color: 0xe9e2da, roughness: 0.5, emissive: LIT[i], emissiveIntensity: 0 });
    const m = add(house, new THREE.SphereGeometry(0.22, 16, 12), mat, [-2.15 + 4.3 * u, 3.78 - Math.sin(u * Math.PI) * 0.45 - 0.27, 1.3]);
    W.lanterns.push({ mat, mesh: m });
  }
  // 第一站：圆牌子
  const slab = new THREE.Group(); slab.position.set(POS.learn[0], 0, POS.learn[1]); slab.rotation.y = ANG.learn * DEG; g.add(slab); W.slab = slab;
  add(slab, new THREE.CylinderGeometry(0.55, 0.62, 0.3, 28), cream, [0, 0.15, 0]);
  add(slab, new THREE.CapsuleGeometry(0.09, 0.5, 6, 12), white, [0, 0.55, 0]);
  const tilt = new THREE.Group(); tilt.position.set(0, 1.5, 0); tilt.rotation.x = -0.22; slab.add(tilt);
  add(tilt, new THREE.CylinderGeometry(0.92, 0.92, 0.2, 48), F(TH.board, { rough: 0.6 }), [0, 0, 0], { rot: [Math.PI / 2, 0, 0] });
  W.slabMat = new THREE.MeshStandardMaterial({ map: slabTex(''), roughness: 0.85 });
  const face = add(tilt, new THREE.CircleGeometry(0.76, 48), W.slabMat, [0, 0, 0.105], { cast: false }); face.receiveShadow = false;
  // 第二站、第五站共用的三块棒棒糖牌
  W.row = new THREE.Group();
  [0, 1, 2].forEach((i) => { const b = makeBanner(i, TH.pops); b.position.x = (i - 1) * 1.5; setBanner(b, L()[i % L().length], 0); W.row.add(b); W.banners.push(b); });
  // 第五座岛起第二站用的跑道和三道门，平时收起来
  W.track = new THREE.Group(); W.track.visible = false; W.row.add(W.track);
  W.gateRow = new THREE.Group(); W.track.add(W.gateRow);
  if (isle().sea) {
    const lane = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false });
    const dash = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    [0, 1, 2].forEach((i) => {
      const x = (i - 1) * 2.0;
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 6.4), lane); ln.rotation.x = -Math.PI / 2; ln.position.set(x, 0.03, -0.4); W.track.add(ln);
      for (let k = 0; k < 4; k++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.6), dash); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.04, -3.4 + k * 1.6); W.track.add(d); W.dashes.push(d); }
      const gt = new THREE.Group(); gt.position.x = x;
      const col = F(TH.pops[i], { rough: 0.6 });
      for (const sx of [-0.74, 0.74]) add(gt, new THREE.CapsuleGeometry(0.1, 1.9, 6, 12), col, [sx, 1.05, 0]);
      add(gt, new THREE.TorusGeometry(0.74, 0.1, 12, 28, Math.PI), col, [0, 2.0, 0]);
      const mat = new THREE.MeshStandardMaterial({ map: bannerTex('a', 0), roughness: 0.8, emissive: 0xffd76a, emissiveIntensity: 0 });
      const head = new THREE.Group(); head.position.set(0, 3.0, 0);
      add(head, new THREE.CylinderGeometry(0.62, 0.62, 0.16, 44), col, [0, 0, 0], { rot: [Math.PI / 2, 0, 0] });
      for (const s of [1, -1]) { const m = add(head, new THREE.CircleGeometry(0.5, 44), mat, [0, 0, 0.085 * s], { rot: [0, s > 0 ? 0 : Math.PI, 0], cast: false }); m.receiveShadow = false; }
      gt.add(head); gt.userData = { mat, head };
      W.gateRow.add(gt); W.gates.push(gt);
    });
  }
  W.fishRow = new THREE.Group(); W.fishRow.visible = false; W.row.add(W.fishRow);
  W.dropRow = new THREE.Group(); W.row.add(W.dropRow);
  if (isle().sea) {
    // 钓小鱼：五条鱼在岸边的海里游，头顶一个字母泡泡；岸上一根鱼竿、一个小桶
    const dark = F(0x2b2330, { rough: 0.4 });
    [TH.pops[0], TH.pops[1], TH.pops[2], 0xffc93c, 0xff8fb3].forEach((c, i) => {
      const f = new THREE.Group(), body = new THREE.Group(), col = F(c, { rough: 0.5 }); f.add(body);
      add(body, new THREE.SphereGeometry(0.42, 20, 14), col, [0, 0, 0], { scale: [1.25, 0.8, 0.6] });
      add(body, new THREE.ConeGeometry(0.3, 0.42, 4), col, [-0.68, 0, 0], { rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.3] });
      add(body, new THREE.SphereGeometry(0.16, 10, 8), col, [0, 0.3, 0], { scale: [1.2, 0.7, 0.3] });
      for (const s of [1, -1]) { add(body, new THREE.SphereGeometry(0.075, 10, 8), F(0xffffff), [0.3, 0.08, 0.2 * s], { cast: false }); add(body, new THREE.SphereGeometry(0.04, 8, 6), dark, [0.33, 0.08, 0.25 * s], { cast: false }); }
      const lab = sprite(discTex('a', 0, '#3aa5e8'), 0.95, 0.95); lab.position.set(0, 0.86, 0); f.add(lab);
      f.userData = { body, lab, cx: 0, amp: 1, sp: 0.6, ph: i, z: 3.7 + i * 0.6, out: true }; f.scale.setScalar(0.001);
      W.fishRow.add(f); W.fish.push(f);
    });
    const pail = F(0x57b8f0, { rough: 0.5 }); pail.side = THREE.DoubleSide;
    add(W.fishRow, new THREE.CylinderGeometry(0.46, 0.34, 0.62, 22, 1, true), pail, [1.7, 0.31, 2.0]);
    add(W.fishRow, new THREE.CylinderGeometry(0.34, 0.34, 0.04, 22), pail, [1.7, 0.03, 2.0]);
    add(W.fishRow, new THREE.CylinderGeometry(0.4, 0.4, 0.03, 22), F(TH.sea, { rough: 0.3 }), [1.7, 0.5, 2.0], { cast: false });
    add(W.fishRow, new THREE.CylinderGeometry(0.03, 0.045, 2.5, 8), F(0xb07a52), [0.55, 1.65, 2.95], { rot: [0.81, 0, 0] });
    add(W.fishRow, new THREE.CylinderGeometry(0.01, 0.01, 2.9, 5), F(0xffffff), [0.55, 1.05, 3.86], { cast: false });
    add(W.fishRow, new THREE.SphereGeometry(0.13, 12, 10), F(0xff5d73), [0.55, -0.38, 3.86], { cast: false });
    add(W.fishRow, new THREE.SphereGeometry(0.09, 10, 8), F(0xffffff), [0.55, -0.27, 3.86], { cast: false });
    for (let i = 0; i < 4; i++) {
      const d = new THREE.Group();
      add(d, new THREE.SphereGeometry(0.4, 20, 16), F(TH.fruit, { rough: 0.45 }), [0, 0, 0], { scale: [1.05, 0.95, 1.05] });
      add(d, new THREE.SphereGeometry(0.13, 10, 8), F(0x6fcf6a), [0.16, 0.4, 0], { scale: [1.5, 0.45, 0.8], cast: false });
      const lab = sprite(discTex('a', 0, '#3aa5e8'), 0.66, 0.66); lab.position.set(0, -0.02, 0.48); d.add(lab);
      d.userData = { lab }; d.scale.setScalar(0.001); W.dropRow.add(d); W.drops.push(d);
    }
  }
  // 听音分筐：左右两个筐，筐后面各立一块牌子；中间的小台子上放一个不写字的果子
  W.binRow = new THREE.Group(); W.binRow.visible = false; W.row.add(W.binRow);
  if (isle().sort) {
    [-1, 1].forEach((sd, i) => {
      const b = new THREE.Group(); b.position.set(sd * 1.8, 0, 0);
      const col = F(TH.pops[i ? 1 : 0], { rough: 0.6 }); col.side = THREE.DoubleSide;
      add(b, new THREE.CylinderGeometry(0.84, 0.62, 0.9, 30, 1, true), col, [0, 0.45, 0]);
      add(b, new THREE.CylinderGeometry(0.62, 0.62, 0.06, 30), col, [0, 0.04, 0]);
      add(b, new THREE.TorusGeometry(0.84, 0.075, 10, 36), white, [0, 0.9, 0], { rot: [Math.PI / 2, 0, 0] });
      add(b, new THREE.CapsuleGeometry(0.075, 1.3, 6, 10), white, [0, 1.15, -0.86]);
      const mat = new THREE.MeshStandardMaterial({ map: bannerTex('a', 0), roughness: 0.8, emissive: 0xffd76a, emissiveIntensity: 0 });
      const head = new THREE.Group(); head.position.set(0, 2.3, -0.86);
      add(head, new THREE.CylinderGeometry(0.7, 0.7, 0.16, 44), col, [0, 0, 0], { rot: [Math.PI / 2, 0, 0] });
      for (const s2 of [1, -1]) { const m = add(head, new THREE.CircleGeometry(0.57, 44), mat, [0, 0, 0.085 * s2], { rot: [0, s2 > 0 ? 0 : Math.PI, 0], cast: false }); m.receiveShadow = false; }
      b.add(head);
      // 筐里攒起来的果子，答对一个露出一个
      const stock = [[-0.3, 0.2], [0.3, 0.16], [0, -0.26], [0.02, 0.5], [-0.4, -0.16]].map(([x, z]) => { const m = add(b, new THREE.SphereGeometry(0.3, 16, 12), F(TH.fruit, { rough: 0.5 }), [x, 0.82, z]); m.visible = false; return m; });
      b.userData = { mat, head, stock, n: 0 };
      W.binRow.add(b); W.bins.push(b);
    });
    add(W.binRow, new THREE.CylinderGeometry(0.34, 0.5, 1.5, 24), cream, [0, 0.75, -0.3]);
    add(W.binRow, new THREE.CylinderGeometry(0.52, 0.52, 0.1, 28), white, [0, 1.5, -0.3]);
    const fr = new THREE.Group(); fr.position.set(0, 2.06, -0.3);
    add(fr, new THREE.SphereGeometry(0.56, 24, 18), F(TH.fruit, { rough: 0.5 }), [0, 0, 0], { scale: [1.05, 0.95, 1.05] });
    add(fr, new THREE.SphereGeometry(0.16, 10, 8), F(0x6fcf6a), [0.2, 0.56, 0], { scale: [1.5, 0.45, 0.8], cast: false });
    const lab = sprite(askTex(), 0.86, 0.86); lab.position.set(0, 0, 0.64); fr.add(lab);
    fr.userData = { lab }; fr.scale.setScalar(0.001); W.binRow.add(fr); W.sortFruit = fr;
  }
  W.hatRow = new THREE.Group(); W.hatRow.visible = false; W.row.add(W.hatRow); W.blocks = []; W.hats = [];
  if ((isle().plan || []).includes('hats')) {
    [-1, 1].forEach((sd, i) => {
      const b = new THREE.Group(); b.position.set(sd * 0.82, 0, 0);
      add(b, new THREE.BoxGeometry(1.4, 1.4, 0.7), F(TH.pops[i ? 1 : 0], { rough: 0.6 }), [0, 0.7, 0]);
      const mat = new THREE.MeshStandardMaterial({ map: bannerTex('a', 0), roughness: 0.8, emissive: 0xffd76a, emissiveIntensity: 0 });
      const face = add(b, new THREE.PlaneGeometry(1.16, 1.16), mat, [0, 0.7, 0.36], { cast: false }); face.receiveShadow = false;
      b.userData = { mat }; W.hatRow.add(b); W.blocks.push(b);
    });
    [0xff7a8a, 0xffc93c, 0x57b8f0, 0x9be37a].forEach((c, i) => {
      const h = new THREE.Group(); h.userData = { home: new V3((i - 1.5) * 1.5, 3.25, 0) }; h.position.copy(h.userData.home);
      add(h, new THREE.ConeGeometry(0.46, 0.78, 24), F(c, { rough: 0.5 }), [0, 0.3, 0]);
      add(h, new THREE.TorusGeometry(0.47, 0.085, 8, 24), F(0xffffff), [0, -0.09, 0], { rot: [Math.PI / 2, 0, 0] });
      add(h, new THREE.SphereGeometry(0.11, 10, 8), F(0xffffff), [0, 0.72, 0]);
      const lab = sprite(discTex('', i + 1, '#3aa5e8'), 0.72, 0.72); lab.position.set(0, 0.18, 0.5); h.add(lab);
      h.scale.setScalar(0.001); W.hatRow.add(h); W.hats.push(h);
    });
    W.hatSign = sprite(discTex('a', 1), 1.7, 1.7); W.hatSign.position.set(0, 2.2, 0.9); W.hatSign.visible = false; W.hatRow.add(W.hatSign);
  }
  { const lt = new THREE.Group(); lt.position.set(0, 0, -2.1); lt.visible = false; W.row.add(lt); W.light = lt;
    const wh = F(0xffffff), rd = F(0xff5d73);
    add(lt, new THREE.CylinderGeometry(0.62, 0.74, 0.3, 28), F(0xd8cfc4), [0, 0.15, 0]);
    add(lt, new THREE.CylinderGeometry(0.36, 0.56, 2.6, 28), wh, [0, 1.6, 0]);
    add(lt, new THREE.CylinderGeometry(0.515, 0.555, 0.44, 28), rd, [0, 0.82, 0]);
    add(lt, new THREE.CylinderGeometry(0.435, 0.475, 0.44, 28), rd, [0, 1.9, 0]);
    add(lt, new THREE.CylinderGeometry(0.56, 0.56, 0.1, 28), F(0x3b2a4a, { rough: 0.5 }), [0, 2.95, 0]);
    W.lightMat = new THREE.MeshStandardMaterial({ color: 0xfff1b0, emissive: 0xffc93c, emissiveIntensity: 0.1, roughness: 0.4 });
    add(lt, new THREE.CylinderGeometry(0.3, 0.3, 0.5, 20), W.lightMat, [0, 3.25, 0], { cast: false });
    add(lt, new THREE.ConeGeometry(0.46, 0.5, 24), rd, [0, 3.75, 0]);
    add(lt, new THREE.SphereGeometry(0.08, 10, 8), rd, [0, 4.04, 0]);
    // 过关以后转起来的两道光
    W.beam = new THREE.Group(); W.beam.position.set(0, 3.25, 0); W.beam.visible = false; lt.add(W.beam);
    const fade = document.createElement('canvas'); fade.width = 4; fade.height = 64;
    { const g = fade.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#666666'); gr.addColorStop(1, '#000000'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); }
    const bm = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.75, alphaMap: new THREE.CanvasTexture(fade), depthWrite: false, side: THREE.DoubleSide });
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.8, 5.2, 24, 1, true), bm); c.rotation.z = s * Math.PI / 2; c.position.x = s * 2.6; W.beam.add(c); } }
  g.add(W.row);
  // 第三站：果树
  const tree = new THREE.Group(); tree.position.set(POS.tree[0], 0, POS.tree[1]); tree.rotation.y = ANG.tree * DEG; g.add(tree); W.tree = tree;
  add(tree, new THREE.CapsuleGeometry(0.3, 1.7, 8, 14), trunk, [0, 1.1, 0]);
  for (const [x, y, z, r, c] of [[0, 3.25, 0, 1.35, TH.canopy[0]], [-1.0, 2.9, 0.3, 0.98, TH.canopy[1]], [1.0, 2.95, 0.25, 0.98, TH.canopy[2]], [0.1, 4.0, -0.2, 0.9, TH.canopy[1]]])
    add(tree, new THREE.SphereGeometry(r, 28, 20), F(c), [x, y, z]);
  for (const [x, y, z] of [[-0.6, 3.95, 0.95], [0.75, 3.7, 1.0], [-1.5, 3.1, 0.9], [1.6, 3.2, 0.75], [0.1, 4.7, 0.35]])
    add(tree, new THREE.SphereGeometry(0.13, 10, 8), F(0xffffff), [x, y, z], { cast: false });
  (isle().blend ? [[-1.25, 2.55], [-0.15, 2.3], [0.95, 2.3], [2.05, 2.55]] : isle().fruits === 4 ? [[-1.7, 2.3], [-0.57, 1.95], [0.57, 1.95], [1.7, 2.3]] : [[-1.3, 2.25], [0, 1.95], [1.3, 2.25]]).forEach(([x, y]) => {
    const p = new THREE.Group();
    add(p, new THREE.SphereGeometry(0.34, 20, 16), F(TH.fruit, { rough: 0.45 }), [0, 0, 0], { scale: [1.05, 0.95, 1.05] });
    add(p, new THREE.SphereGeometry(0.12, 10, 8), F(0x6fcf6a), [0.14, 0.34, 0], { scale: [1.5, 0.45, 0.8], cast: false });
    add(p, new THREE.CylinderGeometry(0.018, 0.018, 0.7, 5), trunk, [0, 0.66, 0], { cast: false });
    const lab = sprite(discTex('a', 0, '#3aa5e8'), 0.5, 0.5); lab.position.set(0, -0.02, 0.4); lab.visible = false; p.add(lab);
    p.position.set(x, y, 1.3); p.scale.setScalar(PEACH_S); p.userData = { home: new V3(x, y, 1.3), lab };
    tree.add(p); W.peaches.push(p);
  });
  // 拼一拼用的拼读牌，立在果树前面
  W.sign = null;
  if (isle().blend) {
    const sg = new THREE.Group(); sg.position.set(-1.95, 0, 3.0); sg.rotation.y = 0.22; tree.add(sg); W.sign = sg;
    for (const sx of [-0.75, 0.75]) add(sg, new THREE.CapsuleGeometry(0.07, 0.4, 6, 10), F(0xffffff), [sx, 0.25, 0]);
    add(sg, new THREE.BoxGeometry(2.5, 1.36, 0.16), F(TH.board), [0, 1.08, 0]);
    W.signMat = new THREE.MeshStandardMaterial({ map: signTex(['', '']), roughness: 0.85 });
    const fc = add(sg, new THREE.PlaneGeometry(2.3, 1.15), W.signMat, [0, 1.08, 0.085], { cast: false }); fc.receiveShadow = false;
  }
  // 第四站：云上的四条云梯，平时收起来
  W.slideRow = new THREE.Group(); W.slideRow.position.set(0, SKY, 0); W.slideRow.visible = false; g.add(W.slideRow);
  for (const [x, y, z, sx, sz] of [[0, -0.5, 1.2, 4.6, 2.6], [-3.2, -0.58, 1.0, 2.6, 2.0], [2.7, -0.6, 0.8, 2.4, 1.9], [0.4, -0.7, 2.6, 3.2, 1.5], [-1.2, -0.66, -0.4, 2.6, 1.4], [1.6, -0.68, -0.5, 2.6, 1.4]])
    add(W.slideRow, new THREE.SphereGeometry(1, 24, 14), white, [x, y, z], { scale: [sx, 0.62, sz], cast: false });
  const shapes = [[[-0.72, 1.05], [0.72, 1.05]], [[-0.72, 0.3], [0, 0.62], [0.72, 1.12]], [[-0.72, 0.62], [-0.2, 0.12], [0.72, 1.0]], [[-0.72, 1.14], [0, 0.62], [0.72, 0.14]]];
  shapes.forEach((sh, i) => {
    const s = new THREE.Group(); s.position.x = (i - 1.5) * 1.72;
    const curve = new THREE.CatmullRomCurve3(sh.map(([x, y]) => new V3(x, 0.55 + y, 0)));
    const mat = new THREE.MeshStandardMaterial({ color: [0xff7a8a, 0x57b8f0, 0xffb14a, 0xb58cf0][i], roughness: 0.6, emissive: 0xffe08a, emissiveIntensity: 0 });
    add(s, new THREE.TubeGeometry(curve, 32, 0.16, 12), mat);
    for (const u of [0, 1]) { const p = curve.getPoint(u); add(s, new THREE.SphereGeometry(0.27, 14, 10), white, [p.x, p.y, 0], { scale: [1.25, 0.85, 1.1] }); }
    const lab = sprite(discTex('', i + 1, '#3aa5e8'), 0.8, 0.8); lab.position.set(0, 2.45, 0); s.add(lab);
    const res = sprite(discTex('a', i + 1), 1.0, 1.0); res.position.set(0, 3.45, 0); res.visible = false; s.add(res);
    W.slideRow.add(s); W.slides.push({ g: s, curve, mat, res });
  });
  add(g, new THREE.SphereGeometry(1, 20, 12), white, [0, 0.03, 0], { scale: [1.5, 0.26, 1.2], cast: false });
  add(g, new THREE.SphereGeometry(0.7, 16, 10), white, [0.9, 0.05, 0.4], { scale: [1.2, 0.3, 1], cast: false });
  // 四周的云和远处的小岛
  const cloud = F(0xa598ee, { rough: 0.95 });
  for (const [x, y, z, s] of beach ? [[-17, 6.5, -14, 1.6], [18, 7.5, -16, 1.8], [-6, 9, -22, 2.0], [26, 6, -4, 1.5], [-26, 7, -2, 1.5]] : [[-13, -2.6, 4, 1.5], [13.5, -3.0, 3, 1.7], [0.5, -4.6, 12.5, 1.6], [-12.5, -4.0, -8, 1.8], [13, -4.2, -9, 1.9], [0, -5.2, -14, 1.9], [-6.5, -6.6, 6.5, 1.4], [7, -6.9, 3, 1.5], [-17, 1.5, -12, 1.6], [18, 3.0, -14, 1.8]]) {
    const c = puff(g, x, y, z, s, star ? cloud : white); W.mist.push({ m: c, x, ph: Math.random() * TAU });
  }
  for (const [x, y, z, s, c] of beach ? [[-17.5, -0.2, -9, 1.1, TH.trees[0]], [19, -0.2, -12, 1.3, TH.trees[5]]] : [[-16.5, -1.5, -7, 1, TH.trees[0]], [17.5, -2.6, -9, 1.2, TH.trees[5]]]) {
    add(g, lathe([[0, 0], [1.9 * s, 0], [2.0 * s, -0.2 * s]], 32), beach ? F(TH.sand) : grass, [x, y, z], { cast: false });
    add(g, lathe([[0, -1.9 * s], [1.0 * s, -1.3 * s], [1.8 * s, -0.5 * s], [2.0 * s, -0.2 * s]], 32), soil, [x, y, z], { cast: false });
    const t = new THREE.Group(); t.position.set(x, y, z); g.add(t); if (snow) pineTree(t, 0, 0, 0.9 * s, TH.canopy[0]); else if (star) starTree(t, 0, 0, 0.9 * s, c, 0xffe27a); else if (beach) palmTree(t, 0, 0, 0.9 * s, TH.canopy[0], TH.fruit); else candyTree(t, 0, 0, 0.9 * s, c);
  }
  // 五站的数字牌
  const spots = [[POS.learn[0], 3.3, POS.learn[1]], [POS.row[0], 3.5, POS.row[1]], [POS.tree[0], 5.6, POS.tree[1]], [0, 1.6, 0], [POS.house[0], 5.0, POS.house[1]]];
  spots.forEach((p, i) => { const s = sprite(markTex(i + 1, 'lock'), 0.95, 1.19, true); s.position.set(p[0], p[1], p[2]); s.userData.y = p[1]; s.renderOrder = 5; g.add(s); W.markers.push(s); });
  scene.add(pal.root);
}

function burst(pos, colors = [0xff9ec1, 0xffc93c, 0xffffff, 0x57b8f0], n = 20) {
  const geo = burst.geo || (burst.geo = new THREE.PlaneGeometry(0.13, 0.13));
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: pick(colors), side: THREE.DoubleSide, transparent: true }));
    m.position.copy(pos);
    const a = Math.random() * TAU, sp = rand(1.2, 3.2);
    W.parts.push({ m, v: new V3(Math.cos(a) * sp, rand(2.2, 4.6), Math.sin(a) * sp * 0.6), life: rand(0.8, 1.3), spin: rand(-8, 8) });
    scene.add(m);
  }
}

// ---------- 声音 ----------
const AC = window.AudioContext || window.webkitAudioContext;
let ac = null, master, musicGain, voice = null;
const buffers = {};
const MUSIC_VOL = 0.5;
async function initAudio() {
  if (ac || !AC) return;
  // iPhone 和 iPad 开了静音，网页默认不出声。声明成“播放”类型就照常出声，iOS 17 起有这个接口
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* 老系统没有 */ }
  ac = new AC();
  master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
  musicGain = ac.createGain(); musicGain.gain.value = musicVol(); musicGain.connect(master);
  if (ac.state === 'suspended') ac.resume();
  await ensurePack('base');
}
const fetchClip = (k) => fetch(clipUrl(k)).then((r) => { if (!r.ok) throw new Error(`${r.status} ${r.url}`); return r.arrayBuffer(); });
// 单韵母随页面先取回来，点「开始」以后有了 AudioContext 才能解码
const early = Object.fromEntries(PACKS.base.map((k) => [k, fetchClip(k).catch(() => null)]));
const clips = {};
function loadClip(k) {
  return clips[k] || (clips[k] = (async () => {
    try {
      const bytes = (await early[k]) || (await fetchClip(k)); delete early[k];
      buffers[k] = await new Promise((res, rej) => ac.decodeAudioData(bytes, res, rej));
    } catch (e) { delete clips[k]; }   // 没取到的先不出声，下次进站再取
  })());
}
// 第 n 座岛的读音，连同单韵母。取过的不会再取
function ensurePack(n) {
  if (!ac) return Promise.resolve();
  return Promise.all([...PACKS.base, ...(PACKS[n] || [])].map(loadClip));
}
// 只取一个读音，不取整座岛的
const FILES = new Set(Object.values(PACKS).flat());
const getClip = (key) => { if (!ac || clipOf(key)) return Promise.resolve(); key = ALIAS[key] || key; return loadClip(FILES.has(key) ? key : SAME[baseOf(key)] + toneOf(key)); };
// 声母的教学读音先用整个音节的录音顶替：b 读 bo，p 读 po
const ALIAS = { b1: 'bo1', p1: 'po1', m1: 'mo1', f1: 'fo1', d1: 'de1', t1: 'te1', n1: 'ne1', l1: 'le1', g1: 'ge1', k1: 'ke1', h1: 'he1', j1: 'ji1', q1: 'qi1', x1: 'xi1', z1: 'zi1', c1: 'ci1', s1: 'si1', zh1: 'zhi1', ch1: 'chi1', sh1: 'shi1', r1: 'ri1', y1: 'yi1', w1: 'wu1' };
// 整体认读音节和它的韵母读音一样，录音只存一份：yin 放的是 in，yue 放的是 üe
const SAME = { yin: 'in', yun: 'ün', ying: 'ing', wen: 'un', ye: 'ie', yue: 'üe', wei: 'ui', you: 'iu', yi: 'i', wu: 'u', yu: 'ü' };
// 一段录音里真正有声音的起止时间，整句朗读时用。除了看音量，还单看高频，这样 h s sh 这些声母开头的气流不会被切掉
const spans = {};
function voiced(key) {
  if (spans[key]) return spans[key];
  const b = buffers[key], d = b.getChannelData(0), n = Math.round(b.sampleRate * 0.01), vol = [], air = [];   // 每 10 毫秒一格
  for (let i = 2; i + n < d.length; i += n) { let p = 0, q = 0; for (let j = i; j < i + n; j++) { const e = d[j] - 2 * d[j - 1] + d[j - 2]; p += d[j] * d[j]; q += e * e; } vol.push(Math.sqrt(p / n)); air.push(Math.sqrt(q / n)); }
  const floor = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 12)], tv = Math.max(floor(vol) * 2.2, Math.max(...vol) * 0.11), ta = Math.max(floor(air) * 2, Math.max(...air) * 0.02);
  const loud = (i) => vol[i] > tv, on = (i) => loud(i) || air[i] > ta;   // 连着三格都有声音才算
  let i = 0, j = vol.length - 1; while (i < j - 3 && !(on(i) && on(i + 1) && on(i + 2))) i++; while (j > i + 3 && !(loud(j) && loud(j - 1) && loud(j - 2))) j--;
  return (spans[key] = [Math.max(0, i * 0.01 - 0.03), Math.min(b.duration, j * 0.01 + 0.07)]);
}
// 一个读音实际放哪一段录音。还没取到的返回空
const clipOf = (key) => { key = ALIAS[key] || key; if (!buffers[key] && SAME[baseOf(key)]) key = SAME[baseOf(key)] + toneOf(key); return buffers[key] ? key : ''; };
// 背景音乐现在该多大声：关了音乐、开着家长面板的时候不放
const musicVol = () => (state.music && $('#parent').hidden ? MUSIC_VOL : 0);
function say(key, tight = false) {
  key = clipOf(key);
  if (!ac || !key) return wait(0.6);
  if (voice) { try { voice.onended = null; voice.stop(); } catch (e) {} }
  const t = ac.currentTime;
  musicGain.gain.cancelScheduledValues(t); musicGain.gain.setTargetAtTime(musicVol() * 0.25, t, 0.04);
  const src = ac.createBufferSource(); src.buffer = buffers[key]; src.connect(master); voice = src;
  if (tight) { const [a, b] = voiced(key); src.start(t + 0.02, a, b - a); }
  return new Promise((res) => {
    const done = () => { if (voice === src) { voice = null; musicGain.gain.setTargetAtTime(musicVol(), ac.currentTime, 0.35); } res(); };
    src.onended = done; if (!tight) src.start(t + 0.02);
    setTimeout(done, buffers[key].duration * 1000 + 400);
  });
}
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
function pluck(freq, t, vol, dest, decay = 1.6, soft = false) {
  const g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = soft ? 900 : 2600;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  const o1 = ac.createOscillator(); o1.type = 'triangle'; o1.frequency.setValueAtTime(freq * 1.012, t); o1.frequency.exponentialRampToValueAtTime(freq, t + 0.07);
  o1.connect(lp);
  if (!soft) { const o2 = ac.createOscillator(), g2 = ac.createGain(); o2.type = 'sine'; o2.frequency.value = freq * 2; g2.gain.value = 0.28; o2.connect(g2); g2.connect(lp); o2.start(t); o2.stop(t + decay); }
  lp.connect(g); g.connect(dest); o1.start(t); o1.stop(t + decay);
}
function sfx(kind) {
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  if (kind === 'right') { pluck(midi(76), t, 0.3, master, 0.9); pluck(midi(81), t + 0.11, 0.3, master, 1.1); }
  if (kind === 'star') [72, 76, 79, 84].forEach((n, i) => pluck(midi(n), t + i * 0.1, 0.28, master, 1.2));
  if (kind === 'tap') pluck(midi(69), t, 0.14, master, 0.3);
  if (kind === 'wrong') {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
  }
}
// 背景音乐：五声音阶的拨弦
const BEAT = 60 / 66, SCALE = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81];
const MEL = [[[0, 5], [1, 7], [2, 6], [3, 5]], [[0, 4], [1.5, 5], [2, 3], [3, 4]], [[0, 5], [1, 6], [2, 7], [3, 8]], [[0, 7], [2, 6], [3, 5]],
  [[0, 4], [1, 3], [2, 4], [3, 5]], [[0, 6], [1.5, 5], [2, 4], [3, 3]], [[0, 2], [1, 3], [2, 4], [3, 5]], [[0, 4], [1, 3], [2, 5]]];
const BASS = [48, 45, 48, 43, 45, 50, 43, 48];
let nextBar = 0, barIdx = 0;
setInterval(() => {
  if (!ac || !state.music || ac.state !== 'running') return;
  while (nextBar < ac.currentTime + 0.7) {
    const t0 = Math.max(nextBar, ac.currentTime + 0.06);
    for (const [b, i] of MEL[barIdx % 8]) pluck(midi(SCALE[i]), t0 + b * BEAT, 0.13, musicGain, 2.0);
    pluck(midi(BASS[barIdx % 8]), t0, 0.2, musicGain, 3.4, true);
    pluck(midi(BASS[barIdx % 8] + 7), t0 + 2 * BEAT, 0.1, musicGain, 2.6, true);
    nextBar = t0 + 4 * BEAT; barIdx++;
  }
}, 200);
document.addEventListener('visibilitychange', () => { if (ac) (document.hidden ? ac.suspend() : ac.resume()); });
// 来电、闹钟、Siri 会打断声音，有时不会自己恢复，点一下屏幕就接着放
addEventListener('pointerdown', () => { if (ac && ac.state !== 'running') ac.resume().catch(() => {}); }, true);

// ---------- 状态和界面 ----------
const state = { isle: 0, prog: ISLES.map(() => [0, 0, 0, 0, 0]), pal: { body: 0, ear: 0, gear: [], name: pick(NAMES) }, rec: {}, light: SEAS.map(() => 0), warmDay: 0, days: {}, read: {}, limit: 0, made: false, combo: 0, bad: 0, music: true, at: -1, current: null, finished: false };
Object.defineProperty(state, 'done', { get() { return state.prog[state.isle]; } });   // 每站拿到的星数，0 是还没过
const starCount = () => state.prog.flat().reduce((s, n) => s + n, 0);
const seaStars = (sea) => ISLES.reduce((t, it, n) => t + ((it.sea || 0) === sea ? state.prog[n].reduce((a, b) => a + b, 0) : 0), 0) + state.light[sea];

// ---------- 存进度和复习记录：存在这台设备的浏览器里 ----------
const SAVE_KEY = 'pinyin-island-save-v1', DAY = 86400000;
const now = () => Date.now() + (state.clockShift || 0);
const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const LIMITS = [0, 15, 20, 30, 45];   // 每天最多玩几分钟，0 是不限
// 按天记的账：s 玩了几秒，ok 和 re 是家长按“读对了”“再读一次”的次数，x 是到点以后又给的秒数
const dayKey = (t = now()) => { const d = new Date(t), two = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const today = () => state.days[dayKey()] || (state.days[dayKey()] = { s: 0, ok: 0, re: 0, x: 0 });
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, t: now(), isle: state.isle, prog: state.prog, pal: state.pal, rec: state.rec, light: state.light, warmDay: state.warmDay, days: state.days, read: state.read, limit: state.limit, made: state.made ? 1 : 0 })); } catch (e) { /* 浏览器不让存就算了 */ }
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!s || s.v !== 1 || !s.pal || !Array.isArray(s.prog)) return false;
    state.prog = ISLES.map((_, n) => [0, 1, 2, 3, 4].map((i) => Math.max(0, Math.min(3, +((s.prog[n] || [])[i]) || 0))));
    state.isle = Math.max(0, Math.min(ISLES.length - 1, s.isle | 0));
    state.pal = { body: Math.max(0, Math.min(BODY.length - 1, s.pal.body | 0)), ear: Math.max(0, Math.min(EARS.length - 1, s.pal.ear | 0)),
      gear: (Array.isArray(s.pal.gear) ? s.pal.gear : []).filter((id) => GEAR.some((x) => x.id === id)), name: String(s.pal.name || '').replace(/[<>"&]/g, '').slice(0, 6) || pick(NAMES) };
    state.rec = {};
    for (const [k, r] of Object.entries(s.rec || {})) if (r && typeof r === 'object') state.rec[k] = { lv: Math.max(0, Math.min(5, r.lv | 0)), ok: r.ok | 0, bad: r.bad | 0, last: +r.last || 0, due: +r.due || 0, mix: r.mix && typeof r.mix === 'object' ? r.mix : {}, ...(r.own ? { own: 1 } : {}) };
    state.warmDay = +s.warmDay || 0;
    // 下面几项是后来加的，旧存档里没有
    const cnt = (v) => Math.max(0, Math.round(+v) || 0);
    state.days = {}; for (const [k, d] of Object.entries(s.days || {}).sort().slice(-30)) if (/^\d{4}-\d\d-\d\d$/.test(k) && d) state.days[k] = { s: cnt(d.s), ok: cnt(d.ok), re: cnt(d.re), x: cnt(d.x) };
    state.read = {}; for (const [k, r] of Object.entries(s.read || {})) if (Array.isArray(r)) state.read[k] = [cnt(r[0]), cnt(r[1])];
    state.limit = LIMITS.includes(+s.limit) ? +s.limit : 0; state.made = s.made !== 0;
    state.light = SEAS.map((_, i) => Math.max(0, Math.min(3, +((s.light || [])[i]) || 0)));
    return true;
  } catch (e) { return false; }
}
function wipe() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 没存过 */ }
  state.prog = ISLES.map(() => [0, 0, 0, 0, 0]); state.rec = {}; state.light = SEAS.map(() => 0); state.warmDay = 0; state.pal = { body: 0, ear: 0, gear: [], name: pick(NAMES) };
  state.read = {}; state.made = false; for (const d of Object.values(state.days)) d.ok = d.re = 0;   // 玩了多久和每天上限不清，免得孩子点“重新开始”绕过去
}
// 每个拼音、每个声调各记一个熟练度：答对一次，下次隔得更久；答错退一档，隔一会儿再考。当场补考不算复习，不升档
const recOf = (k) => state.rec[k] || (state.rec[k] = { lv: 0, ok: 0, bad: 0, last: 0, due: 0, mix: {} });
const GAP = [0, 0, 1, 2, 3, 7];   // 升到第 n 档后隔几天：第 2、4、7、14 天，之后每 30 天
const SOON = 90000;   // 刚学会的、刚答错的，当天至少隔这么久再考，差不多隔开一站
function record(k, firstTry, missed) {
  const r = recOf(k), t = now();
  if (firstTry) {
    r.ok++;
    if (r.lv === 0 || t >= r.due) { const was = r.lv; r.lv = Math.min(5, was + 1); r.due = r.lv === 1 ? t + SOON : dayStart(t) + (was === 5 ? 30 : GAP[r.lv]) * DAY; }
  } else {
    r.bad++; r.lv = Math.max(1, r.lv - 1); r.due = t + SOON;
    for (const m of missed) r.mix[m] = (r.mix[m] || 0) + 1;
  }
  r.last = t; save();
}
const learnedLetters = () => ISLES.flatMap((it, n) => (state.prog[n][0] ? it.letters : []));
// 学过没有：那座岛的认一认过了，或者家长在面板里挑它练过
const known = (k) => (isToneKey(k) ? learnedLetters().length > 0 : state.prog[homeOf(k)][0] > 0) || !!(state.rec[k] && state.rec[k].own);
// 拼音表涂哪种颜色：0 还没学，1 在学，2 快记牢，3 记牢。记牢是隔了一天、两天、三天再考都答对
const gradeOf = (k) => { const r = state.rec[k]; return r && r.lv >= 5 ? 3 : r && r.lv >= 3 ? 2 : r || known(k) ? 1 : 0; };
// 家长判断读得对不对。k 是字母、词语或者整句话
function logRead(k, good) { const r = state.read[k] || (state.read[k] = [0, 0]); r[good ? 0 : 1]++; today()[good ? 'ok' : 're']++; save(); }
function dueItems() { const t = now(); return [...KEYS, ...TONES].filter((k) => state.rec[k] && known(k) && state.rec[k].lv >= 1 && state.rec[k].due <= t).sort((x, y) => state.rec[x].due - state.rec[y].due); }
// 教过、一次都没考过的整体认读音节，刚教的排前面。有几座岛只在认一认里教它们，没有专门考的站
const unasked = () => shuffle(WHOLE.filter((k) => known(k) && !state.rec[k])).sort((x, y) => homeOf(y) - homeOf(x));
// 一站里先考哪个：没考过的最先，再是到期的。asked 记着这一站已经挑过的，挑过的排到最后
const needOf = (k) => { const r = state.rec[k]; return !r || !r.lv ? 3 : r.due <= now() ? 2 : r.lv === 1 ? 1 : 0; };
const needIn = (id, asked) => (asked.has(recKey(id)) ? -1 : needOf(recKey(id)));
function choose(ids, asked, n = 1) {
  const out = shuffle(ids).sort((x, y) => needIn(y, asked) - needIn(x, asked)).slice(0, n);
  out.forEach((id) => asked.add(recKey(id))); return out;
}
const warmNeeded = () => state.warmDay !== dayStart(now()) && learnedLetters().length >= 3 && dueItems().length > 0;
const ui = { prompt: $('#prompt'), bar: $('#bar'), back: $('#back'), toast: $('#toast'), starn: $('#starn') };
const setPrompt = (t) => { ui.prompt.textContent = t; };
function toast(t) { ui.toast.textContent = t; ui.toast.classList.remove('show'); void ui.toast.offsetWidth; ui.toast.classList.add('show'); }
const SPEAKER = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 010 7"/><path d="M19 6a8.5 8.5 0 010 12"/></svg>';
function playBar(done, total) {
  ui.bar.innerHTML = `<div class="panel play"><button id="hear" class="big primary">${SPEAKER}再听一遍</button>${total > 9 ? `<b class="cnt" aria-label="进度">${done} / ${total}</b>` : `<div class="pips" aria-label="进度">${Array.from({ length: total }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('')}</div>`}</div>`;
  $('#hear').onclick = () => { if (state.current) say(state.current); };
}
$('#music').onclick = () => {
  state.music = !state.music;
  $('#music').classList.toggle('off', !state.music); $('#music').setAttribute('aria-pressed', String(state.music));
  if (ac) musicGain.gain.setTargetAtTime(musicVol(), ac.currentTime, 0.1);
};
ui.back.onclick = () => { sfx('tap'); goHome(); };

// 镜头
const cam = { pos: new V3(0, 15, 25), tgt: new V3(0, 0.2, 0.6), seq: 0, need: 10.4, k: 0.4586 };
const CAM_MAP = [[0, 15, 25], [0, 0.2, 0.6]];
function camTo(pos, tgt, dur = 1.0, need = 10.4) {
  cam.need = need;
  const seq = ++cam.seq, p0 = cam.pos.clone(), t0 = cam.tgt.clone(), p1 = new V3(...pos), t1 = new V3(...tgt);
  return tween(dur, (k) => { if (seq !== cam.seq) return; cam.pos.lerpVectors(p0, p1, k); cam.tgt.lerpVectors(t0, t1, k); }, easeInOut, true);
}
function resize() {
  const w = innerWidth, h = innerHeight, aspect = w / h;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false);
  const th = Math.tan(34 / 2 * Math.PI / 180) * 1.5;            // 设计时的横向视野
  const v = Math.min(60, Math.max(34, 2 * Math.atan(th / aspect) * 180 / Math.PI));
  camera.fov = v; camera.aspect = aspect; camera.updateProjectionMatrix();
  cam.k = Math.tan(v / 2 * Math.PI / 180) * aspect;      // 每单位距离能看到的横向半宽
  cam.lo = aspect >= 1 ? 1 : 0.62;
  fitLine();
}
addEventListener('resize', resize);

// 点选：离手指最近的那个目标
let pickTargets = [], pickResolve = null;
function waitPick(targets) { pickTargets = targets; return new Promise((res) => { pickResolve = res; }); }
const tmpV = new V3();
function toScreen(v) { tmpV.copy(v).project(camera); return { x: (tmpV.x * 0.5 + 0.5) * innerWidth, y: (-tmpV.y * 0.5 + 0.5) * innerHeight }; }
canvas.addEventListener('click', (e) => {
  if (!pickResolve) return;
  let best = null, bd = 1e9;
  for (const t of pickTargets) { if (!t.at) continue; const s = toScreen(t.at()); const d = Math.hypot(s.x - e.clientX, s.y - e.clientY) / (t.r || 1); if (d < bd) { bd = d; best = t; } }
  if (best && bd < Math.max(58, Math.min(innerWidth, innerHeight) * 0.12)) { const r = pickResolve; pickResolve = null; pickTargets = []; r(best); }
});
// 答案是页面上的按钮时，按钮点了走这里
function pickEl(t) { if (!pickResolve || !pickTargets.includes(t)) return; const r = pickResolve; pickResolve = null; pickTargets = []; r(t); }
const worldOf = (obj, dy = 0) => () => obj.getWorldPosition(new V3()).add(new V3(0, dy, 0));

// 一道题：放声音，等孩子点；点错了不扣分，再听再点
async function quiz(tok, { sound, targets, correct, onRight, onWrong, hint, mark, item, miss, play = () => say(sound) }) {
  let wrong = 0; const missed = [];
  state.current = sound; state.correct = correct; play();
  for (;;) {
    const t = await T(tok, waitPick(targets));
    if (t.id === correct) {
      sfx('right'); if (mark) mark();
      if (item) record(item, wrong === 0, missed);
      if (wrong === 0) { state.combo++; if (state.combo >= 3) toast(`连对 ${state.combo} 题`); }
      state.bad += wrong;
      await T(tok, onRight(t)); return wrong;
    }
    wrong++; state.combo = 0; missed.push(miss ? miss(t.id) : String(t.id)); sfx('wrong'); toast('再听听'); unsure();
    await T(tok, onWrong(t));
    if (wrong >= 2 && hint) hint();
    play();
  }
}
function glow(mat, on) { return tween(0.25, (k) => { mat.emissiveIntensity = on ? k * 0.55 : (1 - k) * 0.55; }); }
function wobble(obj, axis = 'z') { return tween(0.45, (k) => { obj.rotation[axis] = Math.sin(k * Math.PI * 5) * 0.16 * (1 - k); }, linear); }
function pop(obj, to = 1) { return tween(0.4, (k) => { obj.scale.setScalar(Math.max(0.001, k * to)); }, backOut); }

// ---------- 五站 ----------
function radial(deg, r, d, h, ty) { const [x, z] = polar(r, deg), [cx, cz] = polar(r + d, deg); return [[cx, h, cz], [x, ty, z]]; }
const tangent = (deg, k) => [Math.cos(deg * DEG) * k, -Math.sin(deg * DEG) * k];
const LEARN_STAND = [POS.learn[0] + tangent(ANG.learn, 1.7)[0] + polar(0.5, ANG.learn)[0], POS.learn[1] + tangent(ANG.learn, 1.7)[1] + polar(0.5, ANG.learn)[1]];
const LEARN_CAM = radial(ANG.learn, 6.2, 10.5, 4.8, -0.3).map((p) => [p[0] + tangent(ANG.learn, 0.8)[0], p[1], p[2] + tangent(ANG.learn, 0.8)[1]]);
const GAME = {
  learn: { name: '认一认', run: (t) => runLearn(t) }, banners: { name: '找棒棒糖', run: (t) => runBanners(t) }, gates: { name: '跑道选门', run: (t) => runGates(t) },
  peach: { name: '摘果子', run: (t) => runPeach(t) }, blend: { name: '拼一拼', run: (t) => runBlend(t) }, tones: { name: '滑云梯', run: (t) => runTones(t) },
  trace: { name: '字母赛道', run: (t) => runTrace(t) }, lanterns: { name: '点彩灯', run: (t) => runLanterns(t) }, catch: { name: '接果子', run: (t) => runCatch(t) }, fish: { name: '钓小鱼', run: (t) => runFish(t) }, sort: { name: '听音分筐', run: (t) => runSort(t) }, hats: { name: '戴声调帽', run: (t) => runHats(t) }, words: { name: '读词语', run: (t) => runWords(t) }, sent: { name: '读短句', run: (t) => runSent(t) },
};
// 没写 plan 的岛按老样子：第一、二座摘果子，第三、四座拼一拼
const gameAt = (i) => (isle().plan ? isle().plan[i] : ['learn', 'banners', isle().blend ? 'blend' : 'peach', 'tones', 'lanterns'][i]);
const wideGame = (i) => ['gates', 'catch', 'fish'].includes(gameAt(i));
const ST = [
  { stand: LEARN_STAND, cam: LEARN_CAM, need: 3.0 },
  { stand: polar(8.3, ANG.row), get cam() { return wideGame(1) ? radial(ANG.row, 6.3, 12.2, 6.2, 1.8) : gameAt(1) === 'hats' ? radial(ANG.row, 6.4, 12.0, 6.0, 2.1) : radial(ANG.row, 6.3, 10.5, 5.2, 1.0); }, get need() { return wideGame(1) ? 4.0 : gameAt(1) === 'sort' ? 3.5 : gameAt(1) === 'hats' ? 4.0 : 3.0; } },
  { stand: polar(8.3, ANG.tree), cam: radial(ANG.tree, 6.5, 12.5, 6.0, 1.9), get need() { return isle().blend ? 4.0 : 3.6; } },
  { stand: [-3.8, 1.3], get cam() { return gameAt(3) === 'sent' ? [[-10.3, 4.4, 9.6], [-3.1, 0.35, 1.95]] : gameAt(3) === 'words' ? [[-10.9, 4.4, 9.1], [-3.8, -0.9, 1.3]] : gameAt(3) === 'trace' ? [[-11.6, 4.6, 4.0], [-3.8, 1.5, 1.3]] : [[-0.3, SKY + 2.3, 13.6], [-0.3, SKY + 1.15, 0]]; }, get need() { return gameAt(3) === 'sent' ? 4.0 : ['trace', 'words'].includes(gameAt(3)) ? 3.2 : 5.0; } },
  { stand: polar(8.3, ANG.house), get cam() { return wideGame(4) ? radial(ANG.house, 6.6, 12.2, 6.2, 1.8) : radial(ANG.house, 6.4, 12.0, 6.0, 2.1); }, get need() { return wideGame(4) ? 4.0 : gameAt(4) === 'hats' ? 4.1 : 3.5; } },
];
ST.forEach((s, i) => { Object.defineProperty(s, 'name', { get: () => GAME[gameAt(i)].name }); s.run = (tok) => GAME[gameAt(i)].run(tok); });
const rowFront = (b, d = 1.25) => { const p = W.row.localToWorld(new V3(b.position.x, 0, d)); return [p.x, p.z]; };

function placeRow(p, deg) { W.row.visible = true; W.row.position.set(p[0], 0, p[1]); W.row.rotation.y = deg * DEG; W.row.updateMatrixWorld(true); }
function resetProps() {
  pal.moving = false; pal.ground = 0; pal.root.visible = true; pal.root.scale.setScalar(PAL_S); pal.root.position.y = 0; pal.root.rotation.x = pal.root.rotation.z = 0;
  W.sun.position.set(9, 16, 10); W.sun.target.position.set(0, 0, 0); if (W.stage) W.stage.visible = false; reading++;
  if (cam.pos.x > 100) { cam.seq++; cam.pos.set(...CAM_MAP[0]); cam.tgt.set(...CAM_MAP[1]); }   // 从月亮上回来，镜头和伙伴直接切回小岛
  if (pal.root.position.x > 100) pal.root.position.set(0, 0, 7.3);
  if (W.rocket) { const r = W.rocket; r.position.set(...ROCKET_HOME); r.rotation.set(0, 0, 0); r.scale.setScalar(0.92); r.userData.flame.visible = false; for (let i = 0; i < 5; i++) rocketLamp(i, gameAt(3) === 'sent' && state.done[3] > 0); }
  placeRow(POS.row, ANG.row);
  W.banners.forEach((b, i) => { setBanner(b, L()[i % L().length], 0); b.scale.setScalar(1); b.userData.mat.emissiveIntensity = 0; b.rotation.z = 0; b.userData.flag.scale.set(1, 1, 1); });
  W.slideRow.visible = false; W.slides.forEach((s) => { s.mat.emissiveIntensity = 0; s.res.visible = false; s.g.rotation.z = 0; });
  W.peaches.forEach((p, i) => { p.position.copy(p.userData.home); p.scale.setScalar(PEACH_S); p.rotation.z = 0; p.userData.lab.material.map = discTex(L()[i % L().length], 0, '#3aa5e8'); p.userData.lab.visible = false; });
  if (W.sign) W.signMat.map = signTex(['', '']);
  W.light.visible = false; W.beam.visible = false; W.lightMat.emissiveIntensity = 0.1;
  W.track.visible = false; W.run = 0; W.gates.forEach((g) => { g.userData.mat.emissiveIntensity = 0; g.rotation.z = 0; });
  $('#trace').hidden = true; tracing = null; gameInfo = null;
  W.fishRow.visible = false; W.gateRow.scale.setScalar(1); W.drops.forEach((d) => d.scale.setScalar(0.001));
  W.hatRow.visible = false; W.hats.forEach((h) => { h.scale.setScalar(0.001); h.position.copy(h.userData.home); h.rotation.z = 0; }); W.blocks.forEach((b) => { b.userData.mat.emissiveIntensity = 0; b.rotation.z = 0; }); if (W.hatSign) W.hatSign.visible = false;
  W.binRow.visible = false; W.bins.forEach((b) => { b.userData.mat.emissiveIntensity = 0; b.rotation.z = 0; b.userData.n = 0; b.userData.stock.forEach((m) => { m.visible = false; }); });
  W.slabMat.map = slabTex(''); W.slab.visible = true;
  W.lanterns.forEach((l, i) => lightLantern(i, state.done[4]));
}
function lightLantern(i, on) { const l = W.lanterns[i]; l.mat.emissiveIntensity = on ? 0.75 : 0; l.mat.color.setHex(on ? LIT[i] : 0xe9e2da); }
function refreshMarkers() {
  W.markers.forEach((m, i) => { const st = state.done[i] ? 'done' : (i === 0 || state.done[i - 1]) ? 'open' : 'lock'; m.material.map = markTex(i + 1, st); m.userData.st = st; m.visible = true; });
}
const unlocked = (i) => i === 0 || state.done[i - 1];
// 家长设了每天上限：到点以后，玩完手上这一站回到小岛，就提醒休息
const needRest = () => state.limit > 0 && today().s >= state.limit * 60 + today().x;
// 离开练习：伙伴还没造过的，先去造伙伴
const goHome = () => (state.made ? goMap() : goCreate());

async function goMap(first = false) {
  const tok = ++session; pickResolve = null; state.current = null;
  resetProps(); refreshMarkers(); showTag(true);
  ui.back.hidden = true; $('#pick').hidden = false; $('#pick .isn').textContent = isle().name; $('#finish').hidden = true; $('#lcard').hidden = true; $('#rest').hidden = true;
  if (needRest()) {
    $('#pick').hidden = true; ui.bar.innerHTML = ''; setPrompt(''); camTo(CAM_MAP[0], CAM_MAP[1], 1.1);
    $('#restline').textContent = `今天玩了 ${Math.round(today().s / 60)} 分钟，${state.pal.name || '伙伴'}明天再陪你玩`; $('#rest').hidden = false; return;
  }
  setPrompt(state.done.every(Boolean) ? (state.done.every((n) => n === 3) ? '五站全是三星' : '五站都过了，再玩一次能拿三星') : `点红色的数字牌，带${state.pal.name || '伙伴'}出发`);
  const next = state.done.findIndex((d) => !d);
  ui.bar.innerHTML = `<div class="panel stops">${ST.map((s, i) => `<button class="stop ${state.done[i] ? 'done' : ''} ${unlocked(i) ? '' : 'locked'} ${i === next ? 'next' : ''}" data-i="${i}" ${unlocked(i) ? '' : 'disabled'}><b>${i + 1}</b><span>${s.name}${state.done[i] ? `<i class="st">${'★'.repeat(state.done[i])}${'☆'.repeat(3 - state.done[i])}</i>` : ''}</span></button>`).join('')}</div>`;
  ui.bar.querySelectorAll('.stop').forEach((b) => { b.onclick = () => { sfx('tap'); enter(+b.dataset.i); }; });
  camTo(CAM_MAP[0], CAM_MAP[1], first ? 1.6 : 1.1);
  try {
    for (;;) {
      const t = await T(tok, waitPick(W.markers.map((m, i) => ({ id: i, at: () => m.position, r: 1.1 })).filter((t) => unlocked(t.id))));
      sfx('tap'); enter(t.id); return;
    }
  } catch (e) { if (!(e instanceof Cancel)) throw e; }
}
async function enter(i) {
  const tok = ++session; pickResolve = null; state.at = i; state.bad = 0;
  const s = ST[i];
  ui.back.hidden = false; $('#pick').hidden = true; ui.bar.innerHTML = ''; setPrompt(s.name); showTag(false);
  W.markers.forEach((m) => { m.visible = false; });
  try {
    camTo(s.cam[0], s.cam[1], 1.2, s.need);
    await T(tok, hopTo(s.stand[0], s.stand[1]));
    await T(tok, Promise.all([state.isle, ...(isle().packs || [])].map((n) => ensurePack(n))));
    await T(tok, s.run(tok));
    // 过站
    const firstTime = !state.done[i];
    const got = state.bad === 0 ? 3 : state.bad <= 2 ? 2 : 1;   // 没出错三星，错一两次两星
    state.done[i] = Math.max(state.done[i], got);
    ui.starn.textContent = starCount(); save();
    state.current = null;
    await T(tok, wait(0.3));
    sfx('star'); toast('过关'); burst(pal.root.position.clone().add(new V3(0, 1.6, 0)), [0xffc93c, 0xffffff, 0xff5d73], 36);
    ui.bar.innerHTML = `<div class="panel fin"><b>${'★'.repeat(got)}<u>${'★'.repeat(3 - got)}</u></b><span>${s.name}过关${got === 3 ? '，三星' : '，一次都不错就是三星'}</span></div>`;
    await T(tok, happy()); await T(tok, wait(1.5));
    if (i === 4 && firstTime) return finish(tok);
    goMap();
  } catch (e) { if (!(e instanceof Cancel)) throw e; }
}
// 过岛奖励：三件装备里挑一件，点一下就能看到伙伴戴上的样子
function chooseGear(offers) {
  return new Promise((res) => {
    const base = state.pal.gear.slice(); let sel = offers[0];
    const show = () => {
      state.pal.gear = base.concat(sel.id); refreshPal();
      ui.bar.innerHTML = `<div class="panel make"><div class="row"><span>装备</span>${offers.map((x) => `<button class="opt" data-g="${x.id}" aria-pressed="${x.id === sel.id}">${x.name}</button>`).join('')}</div><button id="take" class="big primary go">就要这件</button></div>`;
      ui.bar.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { sel = offers.find((x) => x.id === b.dataset.g); sfx('tap'); show(); cheer(); }; });
      $('#take').onclick = () => { sfx('star'); save(); res(sel); };
    };
    show();
  });
}
async function finish(tok) {
  state.finished = true; showTag(false);
  { const [sx, sz] = ST[4].stand, [cx, cz] = polar(8.3 + 7.6, ANG.house); camTo([cx, 3.0, cz], [sx, 0.8, sz], 1.2, 2.6); }
  await T(tok, wait(0.5)); await T(tok, happy());
  ui.back.hidden = true; ui.bar.innerHTML = '';
  const offers = gearOffers(); let picked = null;
  if (offers.length) { setPrompt(`过岛奖励：给${state.pal.name || '伙伴'}挑一件装备`); picked = await T(tok, chooseGear(offers)); await T(tok, happy()); }
  setPrompt(''); ui.bar.innerHTML = '';
  $('#fintitle').textContent = `${isle().name}点亮了`;
  $('#finline').textContent = `这座岛拿到 ${state.done.reduce((s, n) => s + n, 0)} 颗星${picked ? `，${state.pal.name || '伙伴'}有了${picked.name}` : ''}`;
  const nx = isle().light ? null : ISLES[state.isle + 1];
  $('#next').hidden = !nx && !isle().light; $('#next').textContent = nx ? `去${nx.name}` : '去灯塔关';
  $('#finnote').hidden = !isle().next; $('#finnote').textContent = isle().next;
  $('#finish').hidden = false;
}
$('#next').onclick = () => { sfx('tap'); if (isle().light) goLight(isle().light - 1); else if (ISLES[state.isle + 1]) goIsle(state.isle + 1); };
// 换岛
function goIsle(n) {
  ++session; pickResolve = null;
  state.isle = n; save(); ensurePack(n);
  buildWorld();
  pal.root.position.set(0, 0, 7.3);
  $('#isles').hidden = true; $('#finish').hidden = true;
  toast(isle().name);
  goMap(true);
}
function openIsles() {
  const box = $('#isles .seas');
  const card = (it, n) => `<button class="card ${n === state.isle ? 'here' : ''}" data-n="${n}"><span class="ball" style="background:${it.theme.chip}"><canvas class="row"></canvas></span><b>${it.name}</b><small>★ ${state.prog[n].reduce((s, x) => s + x, 0)} / 15</small></button>`;
  const seaOf = (s) => ISLES.map((it, n) => ((it.sea || 0) === s ? card(it, n) : '')).join('');
  const lightCard = (sea) => `<button class="card light" data-light="${sea}"><span class="ball"><canvas class="lh"></canvas></span><b>${LIGHTS[sea].story ? '终点灯塔' : '灯塔关'}</b><small>★ ${state.light[sea]} / 3</small></button>`;
  const storyCard = `<button class="card story"><span class="ball"><canvas class="bk"></canvas></span><b>小故事</b><small>${STORY.name}</small></button>`;
  box.innerHTML = SEAS.map((nm, i) => `<div class="sea"><i>${nm}</i><div class="cards">${seaOf(i)}${lightCard(i)}${LIGHTS[i].story ? storyCard : ''}</div></div>`).join('');
  $('#isles').hidden = false;
  { const here = box.querySelector('.card.here'); if (here && here.scrollIntoView) here.scrollIntoView({ block: 'center' }); }   // 手机上四片海域一屏放不下，先滚到现在这座岛
  for (const cv of box.querySelectorAll('canvas.lh')) { const d = Math.min(devicePixelRatio || 1, 2), w = cv.width = Math.round((cv.clientWidth || 60) * d), h = cv.height = Math.round((cv.clientHeight || 58) * d), x = cv.getContext('2d'), u = h / 58;
    x.translate(w / 2, 0); x.scale(u, u);
    x.fillStyle = '#ffe9a8'; x.beginPath(); x.moveTo(0, 13); x.lineTo(-30, 4); x.lineTo(-30, 22); x.fill(); x.beginPath(); x.moveTo(0, 13); x.lineTo(30, 4); x.lineTo(30, 22); x.fill();
    x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(-7, 20); x.lineTo(7, 20); x.lineTo(11, 54); x.lineTo(-11, 54); x.fill();
    x.fillStyle = '#ff5d73'; x.fillRect(-8.5, 28, 17, 7); x.fillRect(-10, 42, 20, 7); x.beginPath(); x.moveTo(-8, 8); x.lineTo(0, 1); x.lineTo(8, 8); x.fill();
    x.fillStyle = '#ffc93c'; x.fillRect(-6, 8, 12, 11); x.fillStyle = '#ffffff'; x.fillRect(-9, 18, 18, 3); }
  box.querySelectorAll('.card.light').forEach((c) => { c.onclick = () => { sfx('tap'); goLight(+c.dataset.light); }; });
  { const cv = box.querySelector('canvas.bk'), d = Math.min(devicePixelRatio || 1, 2), w = cv.width = Math.round((cv.clientWidth || 60) * d), h = cv.height = Math.round((cv.clientHeight || 48) * d), x = cv.getContext('2d'), u = h / 48;   // 一本翻开的书，上面一弯月亮
    x.translate(w / 2, 0); x.scale(u, u);
    x.fillStyle = '#ffe27a'; x.beginPath(); x.arc(0, 11, 8.5, 0, TAU); x.fill(); x.fillStyle = '#6d55b8'; x.beginPath(); x.arc(4.2, 8.4, 7.4, 0, TAU); x.fill();
    for (const sd of [-1, 1]) { x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(0, 26); x.quadraticCurveTo(sd * 12, 19, sd * 25, 24); x.lineTo(sd * 25, 43); x.quadraticCurveTo(sd * 12, 38, 0, 45); x.fill(); x.strokeStyle = '#c9b8f0'; x.lineWidth = 2; x.beginPath(); for (const y of [30, 36]) { x.moveTo(sd * 5, y); x.quadraticCurveTo(sd * 12, y - 4, sd * 20, y - 2); } x.stroke(); } }
  box.querySelector('.card.story').onclick = () => { sfx('tap'); goStory(); };
  box.querySelectorAll('.card[data-n]').forEach((c) => {
    const it = ISLES[+c.dataset.n];
    c.querySelectorAll('canvas').forEach((cv) => {
      const d = Math.min(devicePixelRatio || 1, 2), w = cv.width = Math.round((cv.clientWidth || 130) * d), h = cv.height = Math.round((cv.clientHeight || 58) * d);
      const half = Math.ceil(it.letters.length / 2), rows = rowWidth(it.letters) > 7 ? [it.letters.slice(0, half), it.letters.slice(half)] : [it.letters];   // 鼻韵母太长，分两行写
      const tall = [...it.letters.join('')].some((ch) => 'bpfdtlkhgjqy'.includes(ch)), size = Math.min(...rows.map((r) => w * 0.9 / rowWidth(r)), h / rows.length * 0.94 / (tall ? 1.3 : 0.8));
      rows.forEach((r, i) => letterRow(cv.getContext('2d'), r, w / 2, h * (i + 0.5) / rows.length, size, '#ffffff'));
    });
    c.onclick = () => { sfx('tap'); if (+c.dataset.n === state.isle) { $('#isles').hidden = true; } else goIsle(+c.dataset.n); };
  });
}
$('#pick').onclick = () => { sfx('tap'); openIsles(); };
$('#toisland').onclick = () => { sfx('tap'); goMap(); };

// 第一站：认一认。听、看、跟读，家长来判断
function drawGlyph(cv, ch, tone) {
  const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth || 120;
  cv.width = cv.height = Math.round(w * d);
  const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height);
  glyph(x, ch, tone, cv.width / 2, cv.height / 2, cv.width * 0.9, INK);
}
async function runLearn(tok) {
  const list = L();
  for (let n = 0; n < list.length; n++) {
    const ch = list[n];
    W.slabMat.map = slabTex(ch); W.row.visible = false;
    setPrompt('听一听，跟着读');
    ui.bar.innerHTML = `<div class="panel learn">
      <canvas class="glyph" aria-label="字母 ${ch}"></canvas>
      <div><p class="hint">${isle().hint[ch]}</p><div class="tones${isle().finals ? ' many' : ''}">${(isle().syl ? [...isle().syl[ch].map((v) => spell(ch, v) + '1'), ...((isle().more || {})[ch] || []).map((w) => w + '1')] : [...[1, 2, 3, 4].map((t) => ch + t), ...((isle().more || {})[ch] || []).map((w) => w + '1')]).map((k, i) => `<button data-t="${i + 1}" data-k="${k}" aria-label="听一听"><canvas></canvas></button>`).join('')}</div></div>
      <div class="acts three"><button id="hear" class="big ghost">${SPEAKER}再听一遍</button><button id="redo" class="big ghost">再读一次</button><button id="ok" class="big primary">读对了</button></div>
      <small>家长判断读得对不对。${isle().syl ? '小方块是它和学过的韵母拼出来的音，点一下能听。' : '四个小方块是四个声调，点一下能听。'}${isle().tip || ''}</small></div>`;
    drawGlyph(ui.bar.querySelector('canvas.glyph'), ch, 0);
    ui.bar.querySelectorAll('.tones button').forEach((b) => { drawGlyph(b.querySelector('canvas'), baseOf(b.dataset.k), toneOf(b.dataset.k)); b.onclick = () => say(b.dataset.k); });
    $('#hear').onclick = () => say(ch + '1');
    $('#redo').onclick = () => { logRead(ch, false); toast('听一遍，再读一次'); say(ch + '1'); };
    state.current = ch + '1';
    const ok = new Promise((res) => { $('#ok').onclick = res; });
    burst(W.slab.getWorldPosition(new V3()).add(new V3(0, 1.6, 0)), [0xffffff, 0xffc93c], 10);
    await T(tok, say(ch + '1')); await T(tok, wait(0.45)); say(ch + '1');
    await T(tok, ok); logRead(ch, true);
    sfx('right'); toast(n < list.length - 1 ? '读得好' : '都认识了'); await T(tok, happy());
  }
}

// 第二站：找棒棒糖。听声音，点对的那块棒棒糖牌
async function flipBanners(ids) {
  await tween(0.16, (k) => W.banners.forEach((b) => { b.userData.flag.scale.x = 1 - k; }));
  W.banners.forEach((b, i) => setBanner(b, baseOf(ids[i]), toneOf(ids[i])));
  await tween(0.2, (k) => W.banners.forEach((b) => { b.userData.flag.scale.x = k; }), easeOut);
}
const bannerTargets = () => W.banners.map((b) => ({ id: b.userData.id, b, at: worldOf(b, 1.88) }));
async function runBanners(tok) {
  setPrompt('听声音，找到它的棒棒糖');
  const pr = isle().pairs;
  const queue = shuffle(L()).concat(pr ? [] : shuffle(L()).slice(0, L().length > 3 ? 2 : 3));
  // 辨音题：同一个韵母，换一个声母，牌子上写整个音节
  if (pr) for (const [x, y] of pr) for (const v of shuffle(isle().syl[x].filter((c) => isle().syl[y].includes(c))).slice(0, 3)) queue.push(pick([x, y]) + v + '1');
  weave(queue, await T(tok, oldOnes(L(), 9 - queue.length)));
  let done = 0, extra = 0;
  while (queue.length) {
    playBar(done, done + queue.length);
    const q = queue.shift(), isSyl = !q.k && q.length > 1, right = q.k ? q.correct : q;   // 混进来的旧拼音是 ask 出的题，有 k
    let order;
    if (q.k) { setPrompt('还记得吗？找到它的棒棒糖'); order = shuffle(q.ids); } else if (isSyl) {
      const [x, y] = pr.find((p) => p.includes(q[0])), v = baseOf(q).slice(1);
      setPrompt(`听清楚，是 ${x} 还是 ${y}`);
      order = shuffle([x + v + '1', y + v + '1', pick(L().filter((c) => c !== x && c !== y && isle().syl[c].includes(v))) + v + '1']);
    } else { setPrompt('听声音，找到它的棒棒糖'); order = shuffle([q, ...shuffle(L().filter((c) => c !== q)).slice(0, 2)]).map((c) => c + '0'); }
    // 牌子上只写字母时，读的是它的教学读音
    await T(tok, flipBanners(order));
    const wrong = await quiz(tok, {
      mark: () => playBar(done + 1, done + 1 + queue.length),
      sound: q.k ? q.sound : isSyl ? q : q + '1', targets: bannerTargets(), correct: right, item: q.k || initialOf(q), miss: q.miss || initialOf,
      onRight: async (t) => { glow(t.b.userData.mat, true); await T(tok, hopTo(...rowFront(t.b))); burst(worldOf(t.b, 1.9)()); await T(tok, cheer()); await T(tok, glow(t.b.userData.mat, false)); await T(tok, hopTo(ST[1].stand[0], ST[1].stand[1])); },
      onWrong: async (t) => { await T(tok, wobble(t.b)); },
      hint: () => { const b = W.banners.find((x) => x.userData.id === right); glow(b.userData.mat, true).then(() => glow(b.userData.mat, false)); },
    });
    done++;
    if (wrong && extra < 2) { queue.splice(Math.min(2, queue.length), 0, q); extra++; }
  }
  playBar(done, done);
}

// 第五座岛起的第二站：跑道选门。三道门迎面过来，听到读音，带伙伴从对的那道门跑过去
async function runGates(tok) {
  const name = state.pal.name || '伙伴', Ls = L(), S = isle().syl, home = ST[1].stand;
  W.banners.forEach((b) => b.scale.setScalar(0.001)); W.track.visible = true; W.gateRow.scale.setScalar(0.001);
  const ahead = () => { pal.root.rotation.y = Math.atan2(POS.row[0] - home[0], POS.row[1] - home[1]); };
  // 先考三个字母，再考三组音节：同一个韵母，换声母；整体认读的那组放在最后
  const vs = S ? S[Ls[0]].filter((v) => Ls.every((c) => S[c].includes(v))) : [];
  // 岛上自己写了 sets 的（只有两个新字母的岛），照着 sets 出题：前两组各考两道，后面每组一道
  const asked = new Set(), queue = isle().sets ? isle().sets.flatMap((ids, n) => choose(ownIds(ids), asked, n < 2 ? 2 : 1).map((k) => ({ ids, correct: showId(k), sound: toneOf(k) ? k : baseOf(k) + '1', whole: ids.every((x) => (isle().whole || []).includes(baseOf(x))) }))) : shuffle(Ls).map((c) => ({ ids: Ls.map((x) => x + '0'), correct: c, sound: c + '1' }))
    .concat(shuffle(vs).slice(0, isle().whole ? 1 : 2).map((v) => { const c = pick(Ls); return { ids: Ls.map((x) => spell(x, v) + '1'), correct: spell(c, v) + '1', sound: spell(c, v) + '1' }; }))
    .concat(isle().whole ? [(() => { const w = pick(isle().whole); return { ids: isle().whole.map((x) => x + '1'), correct: w + '1', sound: w + '1', whole: true }; })()] : [])
    .concat([(() => { const c = pick(Ls), v = pick(vs); return { ids: Ls.map((x) => spell(x, v) + '1'), correct: spell(c, v) + '1', sound: spell(c, v) + '1' }; })()]).slice(0, 6);
  weave(queue, await T(tok, oldOnes(queue.map((q) => recKey(q.correct)), 9 - queue.length)));
  let done = 0, extra = 0;
  const bob = (dur, hops) => tween(dur, (k) => { pal.root.position.y = Math.abs(Math.sin(k * Math.PI * hops)) * 0.3; }, linear);
  while (queue.length) {
    playBar(done, done + queue.length);
    const q = queue.shift(), order = shuffle(q.ids);
    setPrompt(q.whole ? '整体认读：听到就跑进它的门' : q.k ? '还记得吗？跑进对的门' : `听声音，带${name}跑进对的门`);
    W.gates.forEach((g, i) => { g.userData.id = baseOf(order[i]) + (toneOf(order[i]) || ''); g.userData.mat.map = bannerTex(baseOf(order[i]), toneOf(order[i])); });
    // 门从远处迎面过来
    ahead(); pal.moving = true; W.run = 1;
    await T(tok, Promise.all([bob(0.8, 3), tween(0.8, (k) => { W.gateRow.position.z = -3.2 + 2.3 * k; W.gateRow.scale.setScalar(0.45 + 0.55 * k); }, easeOut)]));
    W.run = 0; pal.moving = false; faceCam();
    const wrong = await quiz(tok, {
      mark: () => playBar(done + 1, done + 1 + queue.length),
      sound: q.sound, targets: W.gates.map((g) => ({ id: g.userData.id, g, at: worldOf(g.userData.head) })), correct: q.correct, item: q.k || recKey(q.correct), miss: q.miss || recKey,
      onRight: async (t) => {
        glow(t.g.userData.mat, true);
        const p = W.row.localToWorld(new V3(t.g.position.x, 0, 2.0));
        await T(tok, hopTo(p.x, p.z));
        ahead(); pal.moving = true; W.run = 1.6;
        await T(tok, Promise.all([bob(0.9, 4), tween(0.9, (k) => { W.gateRow.position.z = -0.9 + 4.4 * k; W.gateRow.scale.setScalar(k < 0.62 ? 1 : Math.max(0.001, 1 - (k - 0.62) / 0.38)); if (k > 0.6 && !t.hit) { t.hit = true; burst(pal.root.position.clone().add(new V3(0, 1.4, 0)), [0xffc93c, 0xffffff, 0xff5d73], 18); } }, linear)]));
        W.run = 0; pal.moving = false; pal.root.position.y = 0; t.g.userData.mat.emissiveIntensity = 0;
        faceCam(); await T(tok, cheer());
        await T(tok, hopTo(home[0], home[1]));
      },
      onWrong: async (t) => { await T(tok, wobble(t.g)); },
      hint: () => { const g = W.gates.find((x) => x.userData.id === q.correct); glow(g.userData.mat, true).then(() => glow(g.userData.mat, false)); },
    });
    done++;
    if (wrong && extra < 2) { queue.splice(Math.min(2, queue.length), 0, q); extra++; }
  }
  playBar(done, done);
}

// 接果子、钓小鱼共用：三轮各有哪几个选项，写了四组以上的，第三轮从后面几组里挑。岛上自己写了 sets 就用它，否则前两轮考字母，最后一轮考音节
function roundSets() {
  const Ls = L(), S = isle().syl;
  if (isle().sets) return isle().sets;
  const v = pick(S[Ls[0]].filter((x) => Ls.every((c) => S[c].includes(x))));
  return [Ls.map((c) => c + '0'), Ls.map((c) => c + '0'), isle().whole ? isle().whole.map((w) => w + '1') : Ls.map((c) => spell(c, v) + '1')];
}
// 一组选项里能当答案的：这座岛自己的字母和音节。补进来的旧字母只当干扰项
const ownIds = (ids) => { const o = ids.filter((k) => toneOf(k) || L().includes(baseOf(k))); return o.length ? o : ids; };
// 每一轮的选项、答案、成绩记在谁头上。有到期的旧拼音就多加一轮，放在倒数第二
async function roundList(tok) {
  const asked = new Set(), one = (ids) => { const [target] = choose(ownIds(ids), asked); return { ids, target, item: recKey(target), miss: recKey }; };
  const sets = roundSets(), rounds = [one(sets[0]), one(sets[1])], top = (ids) => Math.max(...ownIds(ids).map((k) => needIn(k, asked)));
  rounds.push(one(shuffle(sets.slice(2)).sort((x, y) => top(y) - top(x))[0]));   // 前两轮考过的不算，免得同一个考两轮
  const old = await T(tok, oldOnes(rounds.map((r) => r.item), 1));
  rounds.splice(2, 0, ...old.map((q) => ({ ids: q.ids, target: q.ids[0], item: q.k, miss: q.miss, old: true })));
  return rounds.map((r) => ({ ...r, sound: toneOf(r.target) ? r.target : baseOf(r.target) + '1', toned: isToneKey(r.item) || (FINALS.includes(baseOf(r.target)) && toneOf(r.target) > 0) }));
}
// 接果子：果子一个一个往下掉，听到的那个音才接，别的让它掉下去。点哪条跑道，伙伴就跑到哪条
let gameInfo = null;
async function runCatch(tok) {
  if (state.at === 4) placeRow(POS.rowHouse, ANG.house);
  W.banners.forEach((b) => b.scale.setScalar(0.001)); W.track.visible = true; W.gateRow.scale.setScalar(0.001);
  const Ls = L(), S = isle().syl, LX = [-2, 0, 2], Z = 1.5, name = state.pal.name || '伙伴';
  const at = (x, y = 0) => W.row.localToWorld(new V3(x, y, Z));
  let lane = 1, px = 0, mv = 0, playing = true, done = 0;
  { const p = at(0); await T(tok, hopTo(p.x, p.z)); }
  const moveTo = (n) => {
    lane = n; const seq = ++mv, x0 = px, x1 = LX[n]; pal.moving = true;
    tween(0.24, (k) => { if (seq !== mv) return; px = x0 + (x1 - x0) * k; const p = at(px); pal.root.position.set(p.x, Math.sin(k * Math.PI) * 0.25, p.z); if (k >= 1) pal.moving = false; }, easeOut);
  };
  const lanes = LX.map((x, i) => ({ id: i, r: 9, at: () => at(x, 0.8) }));
  (async () => { try { while (playing) { const t = await T(tok, waitPick(lanes)); if (!playing) break; sfx('tap'); moveTo(t.id); } } catch (e) { /* 换了场景 */ } })();
  // 三轮：前两轮接字母，最后一轮接音节（有整体认读的岛接 zi ci si）
  const rounds = await T(tok, roundList(tok)), total = rounds.length * 2;
  const live = [];
  gameInfo = () => ({ kind: 'catch', target: gameInfo.target, lane, drops: live.map((d) => ({ id: d.userData.id, lane: d.userData.lane, y: d.position.y })) });
  for (let r = 0; r < rounds.length; r++) {
    const { ids, target, sound, item, miss, toned, old } = rounds[r];
    gameInfo.target = showId(target);
    setPrompt(toned ? '这一轮带着声调：听到的那个才接' : old ? '还记得吗？只接听到的那个音' : toneOf(target) ? '这一轮接音节：听到的那个才接' : '只接听到的那个音，别的让它掉下去');
    state.current = sound; playBar(done, total);
    await T(tok, say(sound)); await T(tok, wait(0.3));
    let need = 2, since = 0, lastLane = -1; const flying = [];
    while (need > 0) {
      const d = W.drops.find((x) => !live.includes(x));
      if (d) {
        const isT = since >= 1 || Math.random() < 0.5; since = isT ? 0 : since + 1;
        const id = isT ? target : pick(ids.filter((k) => k !== target));
        let ln = pick([0, 1, 2].filter((n) => n !== lastLane)); lastLane = ln;
        d.userData.id = showId(id); d.userData.lane = ln; d.userData.lab.material.map = discTex(baseOf(id), toneOf(id), '#3aa5e8');
        d.position.set(LX[ln], 4.7, Z); d.rotation.z = 0; live.push(d);
        flying.push((async () => {
          await T(tok, tween(3.3, (k) => { d.position.y = 4.7 - 3.7 * k; d.scale.setScalar(Math.min(1, k * 8)); d.rotation.z = Math.sin(k * 9) * 0.12; }, linear));
          const mine = lane === ln, good = id === target;
          if (mine && good) { need--; done = Math.min(total, done + 1); sfx('right'); playBar(done, total); record(item, true, []); burst(at(LX[ln], 1.5), [0xffc93c, 0xffffff, 0xff5d73], 16); state.combo++; }
          else if (mine) { state.bad++; state.combo = 0; sfx('wrong'); toast('这个不是'); unsure(); record(item, false, [miss(id)]); }
          else if (good && need > 0) toast('漏掉了一个');
          await T(tok, tween(0.22, (k) => { d.scale.setScalar(Math.max(0.001, 1 - k)); if (!mine) d.position.y = 1.0 - 0.7 * k; }));
          live.splice(live.indexOf(d), 1);
        })());
      }
      await T(tok, wait(1.9));
    }
    await T(tok, Promise.all(flying));
    await T(tok, wait(0.3)); toast(r < rounds.length - 1 ? '换一个音' : '都接住了');
  }
  playing = false; pickResolve = null; gameInfo = null; mv++; pal.moving = false; pal.root.position.y = 0; faceCam();
  playBar(total, total);
}

// 钓小鱼：五条鱼带着字母在海里游，听到读音，把读这个音的鱼都点上来，一轮两条
async function runFish(tok) {
  const house = state.at === 4;
  if (house) placeRow(POS.rowHouse, ANG.house);
  W.banners.forEach((b) => b.scale.setScalar(0.001)); W.track.visible = false; W.fishRow.visible = true;
  { const c = radial(house ? ANG.house : ANG.row, 9.8, 11.0, 9.2, 0.2); camTo(c[0], c[1], 1.1, 3.9); }
  { const p = W.row.localToWorld(new V3(-0.5, 0, 1.9)); await T(tok, hopTo(p.x, p.z)); }
  const rounds = await T(tok, roundList(tok)), total = rounds.length * 2;
  const pail = () => W.row.localToWorld(new V3(1.7, 0.75, 2.0));
  let done = 0;
  gameInfo = () => ({ kind: 'fish', target: gameInfo.target, fish: W.fish.map((f, i) => ({ i, id: f.userData.id, out: f.userData.out })) });
  for (let r = 0; r < rounds.length; r++) {
    const { ids, target, sound, item, miss, toned, old } = rounds[r], others = ids.filter((k) => k !== target);
    const wide = innerWidth > innerHeight;   // 横屏时横着排开，排得太靠前会被底栏挡住；竖屏左右窄，往前排
    const labs = shuffle([target, target, others[0], others[1 % others.length], pick(others)]), zs = shuffle(wide ? [3.7, 4.0, 4.4, 4.7, 5.1] : [3.7, 4.5, 5.3, 6.1, 6.9]), xs = shuffle([-2, -1, 0, 1, 2].map((x) => x * (wide ? 1.8 : 1.05)));
    gameInfo.target = showId(target);
    W.fish.forEach((f, i) => {
      const u = f.userData, amp = wide ? 0.3 + Math.random() * 0.3 : 0.5 + Math.random() * 0.4;
      Object.assign(u, { id: showId(labs[i]), out: false, amp, cx: xs[i], sp: (0.5 + Math.random() * 0.4) * (Math.random() < 0.5 ? 1 : -1), ph: Math.random() * TAU, z: zs[i] });
      u.lab.material.map = discTex(baseOf(labs[i]), toneOf(labs[i]), '#3aa5e8'); f.rotation.set(0, 0, 0); pop(f);
    });
    setPrompt(toned ? '这一轮带着声调，对的小鱼有两条' : old ? '还记得吗？对的小鱼有两条' : toneOf(target) ? '这一轮钓音节，对的小鱼有两条' : '把读这个音的小鱼钓上来，有两条');
    state.current = sound; playBar(done, total);
    await T(tok, say(sound));
    let left = 2;
    while (left) {
      const t = await T(tok, waitPick(W.fish.filter((f) => !f.userData.out).map((f) => ({ id: W.fish.indexOf(f), f, r: 1.25, at: () => f.getWorldPosition(new V3()).add(new V3(0, 0.4, 0)) }))));
      const f = t.f, u = f.userData;
      if (u.id === showId(target)) {
        u.out = true; left--; done++; sfx('right'); playBar(done, total); record(item, true, []); state.combo++;
        const a = f.position.clone(), b = W.row.worldToLocal(pail());
        burst(f.getWorldPosition(new V3()), [0xffffff, 0xbfe9ff, 0x8fd8f5], 18);
        await T(tok, tween(0.62, (k) => { f.position.lerpVectors(a, b, k); f.position.y += Math.sin(k * Math.PI) * 2.4; f.rotation.z = k * TAU; f.scale.setScalar(1 - 0.45 * k); }));
        f.scale.setScalar(0.001); burst(pail(), [0xffc93c, 0xffffff, 0xff5d73], 12); cheer();
      } else {
        state.bad++; state.combo = 0; sfx('wrong'); toast('这条不是'); unsure(); record(item, false, [miss(u.id)]);
        await T(tok, wobble(f));
      }
    }
    await T(tok, wait(0.6));
    if (r < rounds.length - 1) toast('换一个音');
    await T(tok, tween(0.3, (k) => W.fish.forEach((f) => { if (!f.userData.out) f.scale.setScalar(Math.max(0.001, 1 - k)); })));
    W.fish.forEach((f) => { f.userData.out = true; });
  }
  gameInfo = null; playBar(total, total);
}

// 第八座岛的第二站：听音分筐。两个筐，一个平舌一个翘舌；果子上不写字，听它读什么，送进对的筐
async function runSort(tok) {
  W.banners.forEach((b) => b.scale.setScalar(0.001)); W.track.visible = false; W.binRow.visible = true;
  const fr = W.sortFruit, rest = new V3(0, 2.06, -0.3);
  { const p = W.row.localToWorld(new V3(0, 0, 2.9)); await T(tok, hopTo(p.x, p.z)); }
  // 每一组两道题，韵母不重复；答错了马上补一道同组的
  // 老写法 [平舌, 翘舌, 韵母们] 和新写法 { bins, items, n } 都认：items 里每个音节后面的数字是它该进第几个筐
  const groups = isle().sort.map((g) => (Array.isArray(g) ? { bins: [g[0], g[1]], n: 2, items: g[2].flatMap((v) => [[g[0] + v, 0], [g[1] + v, 1]]) } : g));
  const queue = groups.flatMap((g) => shuffle(g.items).slice(0, g.n).map(([syl, k]) => ({ pair: g.bins, g, syl, k })));
  let done = 0, extra = 0, cur = '';
  W.bins.forEach((b) => { b.userData.head.scale.x = 0.001; });
  const setBins = async (pair) => {
    if (cur) await T(tok, tween(0.16, (k) => W.bins.forEach((b) => { b.userData.head.scale.x = Math.max(0.001, 1 - k); })));
    W.bins.forEach((b, i) => { b.userData.id = pair[i]; b.userData.mat.map = bannerTex(pair[i], 0); });
    await T(tok, tween(0.22, (k) => W.bins.forEach((b) => { b.userData.head.scale.x = Math.max(0.001, k); }), easeOut));
    cur = pair.join();
  };
  while (queue.length) {
    playBar(done, done + queue.length);
    const q = queue.shift(), [x, y] = q.pair, want = q.pair[q.k];
    setPrompt(`是 ${x} 还是 ${y}？送进对的筐`);
    if (cur !== q.pair.join()) await setBins(q.pair);
    fr.userData.lab.material.map = askTex(); fr.rotation.z = 0;
    await T(tok, tween(0.45, (k) => { fr.scale.setScalar(Math.max(0.001, Math.min(1, k * 1.6))); fr.position.set(rest.x, rest.y + (1 - k) * 1.8, rest.z); }, backOut));
    const wrong = await quiz(tok, {
      mark: () => playBar(done + 1, done + 1 + queue.length),
      sound: q.syl + '1', targets: W.bins.flatMap((b) => [{ id: b.userData.id, b, at: worldOf(b.userData.head) }, { id: b.userData.id, b, at: worldOf(b, 0.6) }]), correct: want, item: want,
      onRight: async (t) => {
        const b = t.b; glow(b.userData.mat, true);
        // 先把音节亮出来再读一遍，再滚进筐里
        fr.userData.lab.material.map = discTex(q.syl, 1, '#3aa5e8');
        await T(tok, say(q.syl + '1'));
        const a = fr.position.clone(), e = new V3(b.position.x, 1.0, 0);
        await T(tok, tween(0.55, (k) => { fr.position.lerpVectors(a, e, k); fr.position.y += Math.sin(k * Math.PI) * 1.5; fr.scale.setScalar(1 - 0.5 * k); }));
        fr.scale.setScalar(0.001);
        const u = b.userData; u.stock[u.n % u.stock.length].visible = true; u.n++;
        burst(b.getWorldPosition(new V3()).add(new V3(0, 1.2, 0)), [0xffc93c, 0xffffff, 0xff5d73], 16);
        await T(tok, cheer()); await T(tok, glow(b.userData.mat, false));
      },
      onWrong: async (t) => { await T(tok, wobble(t.b)); },
      hint: () => { const b = W.bins.find((z) => z.userData.id === want); glow(b.userData.mat, true).then(() => glow(b.userData.mat, false)); },
    });
    done++;
    if (wrong && extra < 2) { const [syl, k] = pick(q.g.items.filter((it) => it[0] !== q.syl)); queue.unshift({ pair: q.pair, g: q.g, syl, k }); extra++; }
  }
  playBar(done, done);
}

// 第三片海域的新玩法：戴声调帽。听一个带声调的复韵母，先挑对声调的帽子，再把帽子戴到对的字母上
async function runHats(tok) {
  const house = state.at === 4;
  if (house) placeRow(POS.rowHouse, ANG.house);
  W.banners.forEach((b) => b.scale.setScalar(0.001)); W.track.visible = false; W.hatRow.visible = true;
  { const p = W.row.localToWorld(new V3(-2.75, 0, 1.3)); await T(tok, hopTo(p.x, p.z)); }   // 伙伴站到字母砖左边，别挡住砖
  // 每个韵母两道，声调不重样；er 没有第一声
  const ts = shuffle([1, 2, 3, 4, 2, 3, 4]);
  const queue = shuffle([...L(), ...L()]).map((f, i) => ({ f, tone: f === 'er' && ts[i] === 1 ? 4 : ts[i] }));
  let done = 0;
  while (queue.length) {
    playBar(done, done + queue.length);
    const q = queue.shift(), cs = [...q.f], at = markAt(q.f);
    W.hatSign.visible = false;
    W.blocks.forEach((b, i) => { b.userData.mat.map = bannerTex(cs[i], 0); b.userData.mat.emissiveIntensity = 0; });
    W.hats.forEach((h) => { h.position.copy(h.userData.home); h.rotation.z = 0; pop(h); });
    setPrompt('听一听，是第几声？挑一顶帽子');
    await T(tok, wait(0.4));
    let hat = null;
    await quiz(tok, {
      sound: q.f + q.tone, targets: W.hats.map((h, i) => ({ id: i + 1, h, at: worldOf(h, 0.2) })), correct: q.tone, item: 't' + q.tone, miss: (id) => 't' + id,
      onRight: async (t) => {
        hat = t.h; const a = hat.position.clone(), e = new V3(0, 2.3, 0.3);
        tween(0.3, (k) => W.hats.forEach((h) => { if (h !== hat) h.scale.setScalar(Math.max(0.001, 1 - k)); }));
        await T(tok, tween(0.45, (k) => { hat.position.lerpVectors(a, e, k); }, easeOut));
      },
      onWrong: async (t) => { await T(tok, wobble(t.h)); },
    });
    setPrompt(`帽子戴在哪个字母上？点 ${cs[0]} 或者 ${cs[1]}`);
    await quiz(tok, {
      mark: () => playBar(done + 1, done + 1 + queue.length),
      sound: q.f + q.tone, targets: W.blocks.map((b, i) => ({ id: 'L' + i, b, at: worldOf(b, 0.7) })), correct: 'L' + at, item: q.f, miss: () => 'hat',
      onRight: async (t) => {
        const a = hat.position.clone(), e = new V3(t.b.position.x, 1.5, 0.05);
        glow(t.b.userData.mat, true);
        await T(tok, tween(0.4, (k) => { hat.position.lerpVectors(a, e, k); hat.position.y += Math.sin(k * Math.PI) * 0.5; }));
        setPrompt(markRule(q.f));
        W.hatSign.material.map = discTex(q.f, q.tone); W.hatSign.visible = true; pop(W.hatSign, 1.7); W.hatSign.scale.set(0.001, 0.001, 1);
        burst(W.row.localToWorld(new V3(0, 2.4, 0.9)), [0xffc93c, 0xffffff, 0xff5d73], 16);
        cheer(); await T(tok, say(q.f + q.tone)); await T(tok, wait(0.5));
        await T(tok, tween(0.25, (k) => { hat.scale.setScalar(Math.max(0.001, 1 - k)); }));
        W.hatSign.visible = false; glow(t.b.userData.mat, false);
      },
      onWrong: async (t) => { toast(markRule(q.f)); await T(tok, wobble(t.b)); },
    });
    done++;
  }
  playBar(done, done);
}

// 第十二、十四座岛的第四站：读词语。孩子自己先读带拼音的两字词，再点「听一听」对一对，家长来判断
const wordSnd = (b, t) => (SAME[b] || b) + t;
async function runWords(tok) {
  W.row.visible = false; W.slab.visible = false;   // 第一站的圆牌子在镜头前面，先收起来
  const list = shuffle(isle().words);
  for (let n = 0; n < list.length; n++) {
    const w = list[n];
    setPrompt(`读词语：第 ${n + 1} 个，一共 ${list.length} 个`);
    ui.bar.innerHTML = `<div class="panel learn words">
      <canvas class="glyph wordcv" aria-label="词语 ${w.hz}"></canvas>
      <div class="acts three"><button id="hear" class="big ghost">${SPEAKER}听一听</button><button id="redo" class="big ghost">再读一次</button><button id="ok" class="big primary">读对了</button></div>
      <small>让孩子自己先把两个音节读出来，再点“听一听”对一对。家长判断读得对不对。</small></div>`;
    { const cv = ui.bar.querySelector('canvas'), d = Math.min(devicePixelRatio || 1, 2), wd = cv.width = Math.round((cv.clientWidth || 360) * d), ht = cv.height = Math.round(wd * 0.56), x = cv.getContext('2d');
      // 两个音节画成一样大：按最宽的那个定字号
      const fit = (b) => Math.min(1, 0.94 / Math.max(0.94, advOf(b))), small = Math.min(...w.s.map(([b]) => fit(b)), 0.62);
      w.s.forEach(([b, t], i) => { glyph(x, b, t, wd * (0.27 + 0.46 * i), ht * 0.36, ht * 0.95 * small / fit(b), INK); });
      x.fillStyle = INK; x.font = `700 ${Math.round(ht * 0.24)}px "Kaiti SC", "STKaiti", "KaiTi", "PingFang SC", "Microsoft YaHei", serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      [...w.hz].forEach((c, i) => x.fillText(c, wd * (0.27 + 0.46 * i), ht * 0.84)); }
    const read = async () => { for (const [b, t] of w.s) { await say(wordSnd(b, t)); } };
    $('#hear').onclick = read; state.current = null;
    $('#redo').onclick = () => { logRead(w.hz, false); toast('听一遍，再读一次'); read(); };
    await T(tok, new Promise((res) => { $('#ok').onclick = res; })); logRead(w.hz, true);
    sfx('right'); toast(n < list.length - 1 ? '读得好' : '都会读了'); await T(tok, happy());
  }
}

// 一句话排成一格一格：上面拼音，下面汉字，点哪一格就读哪一格。gap 是空着的那一格
const parseLine = (t) => t.split('|').map((g) => g.trim().split(' ').map((k) => { const m = /^(.+)([1-4])(.)(.?)$/u.exec(k); return { b: m[1], t: +m[2], hz: m[3], p: m[4] }; }));
function lineHtml(gs, gap = -1) {
  let i = 0;
  return `<div class="line">${gs.map((g) => `<span class="grp">${g.map((c) => { const n = i++; return `<button class="syl${n === gap ? ' gap' : ''}" aria-label="${n === gap ? '空着的音节' : c.hz}"><canvas></canvas><b>${c.hz}${c.p ? `<u>${c.p}</u>` : ''}</b></button>`; }).join('')}</span>`).join('')}</div>`;
}
// 每一格的字母画成一样大，按最长的音节留宽度
function drawSyl(cv, b, t) {
  const d = Math.min(devicePixelRatio || 1, 2), w = cv.width = Math.round(cv.clientWidth * d), h = cv.height = Math.round(cv.clientHeight * d);
  word(cv.getContext('2d'), b, t, w / 2, h * 0.53, sizeFor(b, Math.min(w / 3.25, h / 1.34)), INK);
}
let fitLine = () => {};
function setLine(gs) {
  const box = ui.bar.querySelector('.line'), cells = gs.flat(), els = [...box.querySelectorAll('.syl')];
  fitLine = () => {   // 按屏幕算每格多宽，一行放不下就按竖线分两行；转屏以后再算一次
    if (!box.isConnected) return;
    const room = Math.min(innerWidth * 0.96, 720) - 36, one = room / cells.length >= 74, per = one ? cells.length : Math.max(...gs.map((g) => g.length));
    box.classList.toggle('two', !one); box.style.setProperty('--cell', Math.floor(Math.min(104, Math.max(64, innerHeight * 0.19), room / per - 7)) + 'px');
    els.forEach((e, i) => { if (!e.classList.contains('gap')) drawSyl(e.querySelector('canvas'), cells[i].b, cells[i].t); });
  };
  fitLine();
  els.forEach((e, i) => { e.onclick = () => { if (e.classList.contains('gap')) return; reading++; els.forEach((x) => x.classList.remove('on')); say(wordSnd(cells[i].b, cells[i].t)); }; });
  return box;
}
// 一个字接一个字地读，读到哪格哪格亮。点了别的、换了场景就停
let reading = 0;
async function readLine(gs, box) {
  const my = ++reading, tok = session, els = [...box.querySelectorAll('.syl')]; let i = 0;
  for (const g of gs) {
    for (const c of g) {
      els.forEach((e, n) => e.classList.toggle('on', n === i)); i++;
      await say(wordSnd(c.b, c.t), true);
      if (my !== reading || tok !== session) return;
    }
    if (g !== gs[gs.length - 1] && g[g.length - 1].p) await wait(0.28);
    if (my !== reading || tok !== session) return;
  }
  els.forEach((e) => e.classList.remove('on'));
}
// 第十三座岛的第四站：读短句。先听整句，把空着的音节补上，再自己把整句读出来，家长来判断。读完一句火箭亮一盏灯，五句读完伙伴坐火箭飞一圈
async function runSent(tok) {
  W.row.visible = false; W.slab.visible = false;
  const list = isle().sents, r = W.rocket, size = 1.0;
  await T(tok, tween(0.25, (k) => r.scale.setScalar(Math.max(0.001, 0.92 * (1 - k)))));
  r.position.set(-2.4, 0.02, 2.6); r.rotation.y = -0.85; for (let i = 0; i < 5; i++) rocketLamp(i, false);
  await T(tok, pop(r, size));
  for (let n = 0; n < list.length; n++) {
    const q = list[n], gs = parseLine(q.t), c = gs.flat()[q.gap], want = c.b + c.t;
    setPrompt(`第 ${n + 1} 句，缺了哪个音节？`);
    ui.bar.innerHTML = `<div class="panel sent">${lineHtml(gs, q.gap)}<div class="picks">${shuffle(q.opts).map((k) => `<button data-k="${k}" aria-label="${baseOf(k)} 第 ${toneOf(k)} 声"><canvas></canvas></button>`).join('')}</div>
      <div class="acts"><button id="hear" class="big ghost">${SPEAKER}再听一遍</button></div></div>`;
    const box = setLine(gs), hole = box.querySelector('.gap'), read = () => readLine(gs, box);
    $('#hear').onclick = read;
    const targets = [...ui.bar.querySelectorAll('.picks button')].map((el) => ({ id: el.dataset.k, el }));
    targets.forEach((t) => { drawSyl(t.el.querySelector('canvas'), baseOf(t.id), toneOf(t.id)); t.el.onclick = () => pickEl(t); });
    await quiz(tok, {
      play: read, targets, correct: want, item: recKey(want), miss: (id) => recKey(id), mark: () => { reading++; },
      onRight: async () => { box.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); hole.classList.remove('gap'); hole.classList.add('put'); hole.setAttribute('aria-label', c.hz); drawSyl(hole.querySelector('canvas'), c.b, c.t); await T(tok, say(wordSnd(c.b, c.t))); },
      onWrong: async (t) => { reading++; t.el.classList.add('no'); await T(tok, wait(0.5)); t.el.classList.remove('no'); },
      hint: () => { const e = targets.find((t) => t.id === want).el; e.classList.add('yes'); },
    });
    setPrompt('现在自己把整句话读出来');
    ui.bar.querySelector('.picks').remove();
    const acts = ui.bar.querySelector('.acts'); acts.classList.add('three');
    acts.innerHTML = `<button id="hear" class="big ghost">${SPEAKER}听一听</button><button id="redo" class="big ghost">再读一次</button><button id="ok" class="big primary">读对了</button>`;
    ui.bar.querySelector('.panel').insertAdjacentHTML('beforeend', '<small>让孩子先自己读，再点“听一听”对一对。点一个字，只听这个字。家长判断读得对不对。</small>');
    $('#hear').onclick = read;
    const text = gs.flat().map((x) => x.hz).join('');
    $('#redo').onclick = () => { logRead(text, false); toast('听一遍，再读一次'); read(); };
    await T(tok, new Promise((res) => { $('#ok').onclick = res; })); logRead(text, true);
    reading++; rocketLamp(n, true); burst(r.position.clone().add(new V3(0, 1.4, 0)), [LIT[n], 0xffffff, 0xffc93c], 18);
    sfx('right'); toast(n < list.length - 1 ? '火箭亮了一盏灯' : '灯全亮了'); await T(tok, happy());
  }
  ui.bar.innerHTML = ''; setPrompt('火箭出发');
  await flyOnce(tok, 13);
}
// 伙伴钻进火箭、从火箭里出来
const hatch = () => W.rocket.localToWorld(new V3(0, 1.7, 0.5));
async function board(tok) {
  const a = pal.root.position.clone(), b = hatch(); pal.moving = true;
  await T(tok, tween(0.5, (k) => { pal.root.position.lerpVectors(a, b, k); pal.root.position.y += Math.sin(k * Math.PI) * 0.9; pal.root.scale.setScalar(PAL_S * (1 - 0.85 * k)); }));
  pal.root.visible = false; pal.moving = false;
}
async function alight(tok, x, z) {
  const a = hatch(), b = new V3(x, pal.ground, z); pal.root.visible = true; pal.moving = true;
  await T(tok, tween(0.55, (k) => { pal.root.position.lerpVectors(a, b, k); pal.root.position.y += Math.sin(k * Math.PI) * 0.9; pal.root.scale.setScalar(PAL_S * (0.15 + 0.85 * k)); }));
  pal.moving = false; faceCam();
}
async function flyOnce(tok, high) {
  const r = W.rocket, p = r.position.clone(), home = pal.root.position.clone(), flame = r.userData.flame;
  await board(tok);
  flame.visible = true; sfx('star'); toast('出发');
  await T(tok, tween(0.6, (k) => { r.position.x = p.x + Math.sin(k * 60) * 0.035; }, linear));
  burst(p.clone().add(new V3(0, 0.3, 0)), [0xffffff, 0xffd98a, 0xff8a3c], 30);
  await T(tok, tween(1.3, (k) => { r.position.set(p.x, p.y + high * k * k, p.z); }, linear)); await T(tok, wait(0.35));
  await T(tok, tween(1.2, (k) => { r.position.y = p.y + high * (1 - k) * (1 - k); }, linear));
  flame.visible = false; r.position.copy(p);
  await alight(tok, home.x, home.z);
}

// 第三站：摘果子。后三题换了声调，字母还是那个字母
async function runPeach(tok) {
  W.peaches.forEach((p) => { p.userData.lab.visible = true; }); W.row.visible = false;
  setPrompt('听声音，摘下它的果子');
  const Ls = L(), rv = isle().review;
  const queue = shuffle(Ls).map((c) => c + '1').concat(shuffle(Ls).slice(0, rv.length ? 2 : 3).map((c) => c + pick([2, 3, 4])));
  const old = await T(tok, oldOnes(Ls, 9 - queue.length));
  if (old.length) weave(queue, old); else if (rv.length) queue.push(pick(rv) + '1');   // 没有到期的，就混进一题上一座岛的字母
  let done = 0, extra = 0;
  const mouth = () => pal.root.position.clone().add(new V3(0, 1.1 * PAL_S, 0));
  while (queue.length) {
    playBar(done, done + queue.length);
    const q = queue.shift(), ch = q.k ? q.correct : q[0];
    setPrompt(q.k ? '还记得吗？摘下它的果子' : '听声音，摘下它的果子');
    const order = shuffle(q.k ? q.ids : rv.includes(ch) ? [ch, ...Ls] : W.peaches.length > 3 ? [...Ls, pick(rv)] : Ls);
    W.peaches.forEach((p, i) => {
      p.position.copy(p.userData.home); p.userData.id = order[i] ? showId(order[i]) : null;
      if (order[i]) { p.userData.lab.material.map = discTex(baseOf(order[i]), toneOf(order[i]), '#3aa5e8'); pop(p, PEACH_S); } else p.scale.setScalar(0.001);
    });
    await T(tok, wait(0.42));
    const wrong = await quiz(tok, {
      mark: () => playBar(done + 1, done + 1 + queue.length),
      sound: q.k ? q.sound : q, targets: W.peaches.filter((p) => p.userData.id).map((p) => ({ id: p.userData.id, p, at: worldOf(p) })), correct: ch, item: q.k || ch, miss: q.miss,
      onRight: async (t) => {
        const p = t.p, a = p.position.clone(), b = W.tree.worldToLocal(mouth());
        await T(tok, tween(0.5, (k) => { p.position.lerpVectors(a, b, k); p.position.y += Math.sin(k * Math.PI) * 0.6; p.scale.setScalar(PEACH_S * (1 - k * 0.75)); }));
        p.scale.setScalar(0.001); burst(mouth(), [0xff5d73, 0xff9ec1, 0xffffff], 14);
        await T(tok, cheer());
      },
      onWrong: async (t) => { await T(tok, wobble(t.p)); },
      hint: () => { const p = W.peaches.find((x) => x.userData.id === ch); tween(0.7, (k) => { p.scale.setScalar(PEACH_S * (1 + Math.sin(k * Math.PI * 3) * 0.18)); }); },
    });
    done++;
    if (wrong && extra < 2) { queue.splice(Math.min(2, queue.length), 0, q); extra++; }
  }
  playBar(done, done);
}

// 第三座岛起的第三站：拼一拼。听一个音节，把缺的那块从树上摘下来，拼到牌子上。第五座岛起有三拼
async function runBlend(tok) {
  W.peaches.forEach((p) => { p.userData.lab.visible = true; }); W.row.visible = false;
  const S = isle().syl, Ls = L(), tri = isle().tri || [], C = isle().combos;
  const stand = W.tree.localToWorld(new V3(0.9, 0, 3.4));
  await T(tok, hopTo(stand.x, stand.z));
  // 一道题：parts 是拼起来的几块，miss 是缺的那块排第几，out 是拼好以后怎么写
  const asked = new Set(), one = (list) => choose(list, asked)[0];
  const two = (c, miss, v = miss ? one(S[c]) : pick(S[c])) => ({ parts: [c, v], miss, out: spell(c, v) });
  const [a1, a2, a3] = choose(Ls, asked, 3), [b1, b2, b3] = shuffle(Ls);
  let queue;
  const triQ = () => { const [t1, t2] = shuffle(tri), out = (t) => spell(t[0], t[1] + t[2]); return [{ parts: t1, miss: 2, out: out(t1) }, { parts: t2, miss: 0, out: out(t2) }]; };
  if (C) {   // 复韵母、鼻韵母的岛：三道缺韵母，三道缺声母，每个韵母轮着来；有三拼的再加两道三拼
    const fs = choose(Ls.filter((f) => C[f]), new Set(), 9), at = (i) => fs[i % fs.length], from = fs.length > 3 ? 3 : 1;
    queue = [0, 1, 2].map((i) => two(pick(C[at(i)]), 1, at(i))).concat([0, 1, 2].map((i) => two(one(C[at(i + from)]), 0, at(i + from))), tri.length ? triQ() : []);
  } else if (Ls.length < 3) {   // 字母少：把能拼的音节全列出来，三道缺声母，三道缺韵母
    const all = shuffle(Ls.flatMap((c) => S[c].map((v) => [c, v])));
    queue = [...all.slice(0, 3).map(([c, v]) => two(c, 0, v)), ...shuffle(all).slice(0, 3).map(([c, v]) => two(c, 1, v))];
  } else queue = [two(a1, 0), two(a2, 0, isle().umlaut ? 'ü' : undefined), two(a3, 0), two(b1, 1, isle().umlaut ? 'ü' : undefined), two(b2, 1)];
  if (C || Ls.length < 3) { /* 上面已经排好 */ } else if (tri.length) queue.push(...triQ()); else queue.push(two(b3, 1));
  weave(queue, await T(tok, oldOnes(queue.map((q) => q.parts[q.miss]), 9 - queue.length, askBlend)));
  let done = 0, extra = 0, told = false;
  const slot = (i, n) => W.sign.localToWorld(new V3(n === 3 ? (i - 1) * 0.86 : (i ? 0.6 : -0.6), 1.08, 0.3));
  // 树上挂哪几个：按教这个音节的岛来配。混进来的旧拼音带着 it，是它原来那座岛
  const optsOf = (q) => {
    const it = q.it || isle(), S = it.syl, Ls = it.letters, C = it.combos, tri = it.tri || [], n = q.parts.length, want = q.parts[q.miss];
    if (C && n === 3) return q.miss ? [want, ...it.triOpts] : tri.filter((t) => t[1] === q.parts[1] && t[2] === q.parts[2]).map((t) => t[0]);
    if (C) return q.miss ? [want, ...shuffle(Ls.filter((f) => f !== want))].slice(0, 4) : [want, ...shuffle(C[q.parts[1]].filter((c) => c !== want))].slice(0, 3);
    if (q.miss === 0) return n === 3 ? Ls.filter((c) => tri.some((t) => t[0] === c && t[1] === q.parts[1] && t[2] === q.parts[2])) : [...Ls.filter((c) => S[c].includes(q.parts[1])), ...((it.pad || {})[q.parts[1]] || [])].slice(0, 4);
    if (n === 3) return [...new Set([want, ...tri.filter((t) => t[0] === q.parts[0] && t[1] === q.parts[1]).map((t) => t[2]), 'a', 'o', 'e'])].slice(0, 3);
    return S[q.parts[0]].length > 2 ? S[q.parts[0]] : [...new Set([...S[q.parts[0]], ...shuffle(['a', 'o', 'e'])])].slice(0, 3);
  };
  while (queue.length) {
    playBar(done, done + queue.length);
    const q = queue.shift(), n = q.parts.length, want = q.parts[q.miss], opts = shuffle(optsOf(q));
    setPrompt(n === 3 ? (q.miss ? '三拼：听一听，最后缺的是哪个韵母' : '三拼：听一听，前面缺的是哪个声母') : q.miss ? '听一听，后面缺的是哪个韵母' : '听一听，前面缺的是哪个声母');
    W.signMat.map = signTex(q.parts.map((p, i) => (i === q.miss ? '' : p)));
    W.peaches.forEach((p, i) => {
      p.position.copy(p.userData.home); p.userData.id = opts[i] || null;
      if (opts[i]) { p.userData.lab.material.map = discTex(opts[i], 0, '#3aa5e8'); pop(p, PEACH_S); } else p.scale.setScalar(0.001);
    });
    await T(tok, wait(0.42));
    const wrong = await quiz(tok, {
      mark: () => playBar(done + 1, done + 1 + queue.length),
      sound: q.out + '1', targets: W.peaches.filter((p) => p.userData.id).map((p) => ({ id: p.userData.id, p, at: worldOf(p) })), correct: want, item: want,
      onRight: async (t) => {
        const p = t.p, a = p.position.clone(), b = W.tree.worldToLocal(slot(q.miss, n));
        await T(tok, tween(0.5, (k) => { p.position.lerpVectors(a, b, k); p.position.y += Math.sin(k * Math.PI) * 0.5; p.scale.setScalar(PEACH_S * (1 - k * 0.6)); }));
        p.scale.setScalar(0.001);
        // 先一块一块分开读，再合起来读
        W.signMat.map = signTex(q.parts);
        for (const part of q.parts) { await T(tok, say(part + '1')); await T(tok, wait(0.08)); }
        if (q.out !== q.parts.join('') && !told) { told = true; toast('ü 碰到 j q x，摘掉两点'); await T(tok, wait(0.5)); }
        W.signMat.map = signTex(q.parts, q.out); burst(W.sign.localToWorld(new V3(0, 1.2, 0.3)), [0xffd23c, 0xffffff, 0xff5d73], 16);
        cheer(); await T(tok, say(q.out + '1'));
      },
      onWrong: async (t) => { await T(tok, wobble(t.p)); },
      hint: () => { const p = W.peaches.find((x) => x.userData.id === want); tween(0.7, (k) => { p.scale.setScalar(PEACH_S * (1 + Math.sin(k * Math.PI * 3) * 0.18)); }); },
    });
    done++;
    if (wrong && extra < 2) { queue.splice(Math.min(2, queue.length), 0, q); extra++; }
  }
  playBar(done, done);
}

// 第四站：滑云梯。云梯的形状就是声调的走向
function slidePoint(i, u) { const s = W.slides[i]; return s.curve.getPoint(u).add(s.g.position).add(W.slideRow.position); }
async function runTones(tok) {
  W.row.visible = false;
  W.slideRow.visible = true; W.slideRow.scale.setScalar(0.001);
  pop(W.slideRow);
  pal.moving = true; pal.ground = SKY + 0.02;
  await T(tok, tween(1.1, (k) => { pal.root.position.y = pal.ground * k; pal.root.rotation.y += 0.12; if (k >= 1) { pal.moving = false; faceCam(); } }));
  setPrompt('先听四个声调'); ui.bar.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    glow(W.slides[i].mat, true); state.current = toneWords()[0] + (i + 1);
    await T(tok, say(toneWords()[0] + (i + 1))); await T(tok, wait(0.25));
    await T(tok, glow(W.slides[i].mat, false));
  }
  setPrompt('听声音怎么走，选一条云梯');
  const queue = [1, 4, 2, 3].map((t) => pick(toneWords()) + t).concat(shuffle([1, 2, 3, 4]).slice(0, 2).map((t) => pick(toneWords()) + t));
  let done = 0, extra = 0;
  const targets = W.slides.map((s, i) => ({ id: i + 1, i, r: 1.35, at: () => slidePoint(i, 0.5).add(new V3(0, 0.45, 0)) }));
  while (queue.length) {
    playBar(done, done + queue.length);
    const q = queue.shift(), tone = toneOf(q);
    const wrong = await quiz(tok, {
      mark: () => playBar(done + 1, done + 1 + queue.length),
      sound: q, targets, correct: tone, item: 't' + tone, miss: (id) => 't' + id,
      onRight: async (t) => {
        const s = W.slides[t.i], a = slidePoint(t.i, 0);
        glow(s.mat, true);
        await T(tok, hopTo(a.x - 0.2, a.z + 0.7));
        await T(tok, tween(0.3, (k) => { pal.root.scale.setScalar(PAL_S * (1 - 0.45 * k)); pal.root.position.lerpVectors(new V3(a.x - 0.2, pal.ground, a.z + 0.7), new V3(a.x, a.y + 0.12, a.z + 0.05), k); }));
        pal.root.rotation.y = Math.PI / 2; say(q);
        await T(tok, tween(Math.max(0.8, (buffers[q]?.duration || 0.8)), (k) => { const p = slidePoint(t.i, k); pal.root.position.set(p.x, p.y + 0.12, p.z + 0.05); }, linear));
        s.res.material.map = discTex(baseOf(q), tone); s.res.visible = true; burst(slidePoint(t.i, 1).add(new V3(0, 0.6, 0)));
        const e = slidePoint(t.i, 1);
        await T(tok, tween(0.3, (k) => { pal.root.scale.setScalar(PAL_S * (0.55 + 0.45 * k)); pal.root.position.lerpVectors(new V3(e.x, e.y + 0.12, e.z), new V3(e.x + 0.1, pal.ground, e.z + 0.8), k); }));
        await T(tok, cheer()); await T(tok, glow(s.mat, false));
        s.res.visible = false;
        await T(tok, hopTo(ST[3].stand[0], ST[3].stand[1]));
      },
      onWrong: async (t) => { await T(tok, wobble(W.slides[t.i].g)); },
      hint: () => { const s = W.slides[tone - 1]; glow(s.mat, true).then(() => glow(s.mat, false)); },
    });
    done++;
    if (wrong && extra < 2) { queue.splice(Math.min(2, queue.length), 0, q); extra++; }
  }
  playBar(done, done);
}

// 第七座岛起的第四站：字母赛道。照着笔顺，把小车从绿点开到小旗，一笔写完一个字母
let tracing = null;
async function runTrace(tok) {
  W.row.visible = false;
  const box = $('#trace'), cv = box.querySelector('canvas'); box.hidden = false;
  const d = Math.min(devicePixelRatio || 1, 2), wd = cv.width = cv.height = Math.round((cv.clientWidth || 320) * d);
  const x = cv.getContext('2d'), S = wd * 0.72, cx = wd / 2, y0 = wd * 0.49, lw = S * 0.13;
  const laps = [...L().map((ch) => ({ ch, guide: true })), ...shuffle(L()).map((ch) => ({ ch, guide: false }))];
  const body = '#' + new THREE.Color(BODY[state.pal.body]).getHexString();
  let done = 0;
  for (const lap of laps) {
    playBar(done, laps.length);
    // 路线拆成很密的小段，小车一段一段往前开
    const raw = strokeOf(lap.ch).map((p) => [cx + p[0] * S, y0 + p[1] * S]), pts = [];
    for (let i = 0; i < raw.length - 1; i++) { const n = Math.max(1, Math.ceil(Math.hypot(raw[i + 1][0] - raw[i][0], raw[i + 1][1] - raw[i][1]) / (S * 0.012))); for (let j = 0; j < n; j++) pts.push([raw[i][0] + (raw[i + 1][0] - raw[i][0]) * j / n, raw[i][1] + (raw[i + 1][1] - raw[i][1]) * j / n]); }
    pts.push(raw[raw.length - 1]);
    const tr = tracing = { cv, pts, head: 0, ch: lap.ch, gold: false };
    const path = (to) => { x.beginPath(); for (let i = 0; i <= to; i++) x[i ? 'lineTo' : 'moveTo'](pts[i][0], pts[i][1]); };
    const draw = () => {
      x.clearRect(0, 0, wd, wd); x.lineCap = 'round'; x.lineJoin = 'round';
      x.strokeStyle = 'rgba(59,42,74,.16)'; x.lineWidth = Math.max(2, wd * 0.005); x.beginPath();
      for (const k of [-0.58, -0.24, 0.29, 0.62]) { const y = y0 + k * S; x.moveTo(wd * 0.07, y); x.lineTo(wd * 0.93, y); } x.stroke();
      x.strokeStyle = '#e7dfd2'; x.lineWidth = lw; path(pts.length - 1); x.stroke();
      if (lap.guide && !tr.gold) {   // 路中间的虚线和箭头，告诉孩子往哪边开
        x.strokeStyle = '#ffffff'; x.lineWidth = lw * 0.12; x.setLineDash([lw * 0.3, lw * 0.3]); path(pts.length - 1); x.stroke(); x.setLineDash([]);
        for (const f of [0.22, 0.5, 0.78]) { const i = Math.round(f * (pts.length - 2)), an = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]); if (i <= tr.head) continue;
          x.save(); x.translate(pts[i][0], pts[i][1]); x.rotate(an); x.fillStyle = '#b9aea0'; x.beginPath(); x.moveTo(lw * 0.3, 0); x.lineTo(-lw * 0.2, -lw * 0.26); x.lineTo(-lw * 0.2, lw * 0.26); x.fill(); x.restore(); }
      }
      if (tr.head > 0) { x.strokeStyle = tr.gold ? '#ffc93c' : RED; x.lineWidth = lw; path(tr.head); x.stroke(); }
      if (!tr.gold) {
        const e = pts[pts.length - 1];   // 终点的小旗
        x.strokeStyle = INK; x.lineWidth = lw * 0.09; x.beginPath(); x.moveTo(e[0], e[1]); x.lineTo(e[0], e[1] - lw * 0.95); x.stroke();
        x.fillStyle = '#ffc93c'; x.beginPath(); x.moveTo(e[0], e[1] - lw * 0.95); x.lineTo(e[0] + lw * 0.6, e[1] - lw * 0.72); x.lineTo(e[0], e[1] - lw * 0.5); x.fill();
        if (tr.head === 0) { x.fillStyle = 'rgba(63,174,90,.28)'; x.beginPath(); x.arc(pts[0][0], pts[0][1], lw * (0.78 + 0.1 * Math.sin(clock * 5)), 0, TAU); x.fill(); }
        const h = pts[tr.head];          // 小车就是伙伴的脸
        x.fillStyle = tr.head === 0 ? '#3fae5a' : body; x.beginPath(); x.arc(h[0], h[1], lw * 0.46, 0, TAU); x.fill();
        x.strokeStyle = '#ffffff'; x.lineWidth = lw * 0.09; x.stroke();
        x.fillStyle = INK; for (const s of [-1, 1]) { x.beginPath(); x.arc(h[0] + s * lw * 0.16, h[1] - lw * 0.04, lw * 0.06, 0, TAU); x.fill(); }
      }
    };
    setPrompt(lap.guide ? `按住绿点，沿着路把 ${lap.ch} 开到小旗` : `再开一遍 ${lap.ch}，这次路上没有箭头`);
    state.current = lap.ch + '1'; say(lap.ch + '1');
    const finished = new Promise((res) => {
      const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * wd / r.width, (e.clientY - r.top) * wd / r.height]; };
      const move = (e) => {
        if (tracing !== tr || tr.gold || (e.type === 'pointermove' && e.pointerType === 'mouse' && !(e.buttons & 1))) return;
        const p = at(e), far = (i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]);
        if (far(tr.head) > lw * 1.5) return;   // 手指离小车太远不算，得从小车那里接着开
        let best = tr.head; for (let i = tr.head + 1; i < Math.min(pts.length, tr.head + 14); i++) if (far(i) < far(best)) best = i;
        if (best > tr.head) { tr.head = best; draw(); }
        if (tr.head >= pts.length - 1) res();
      };
      cv.onpointerdown = (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) { /* 有的浏览器不让 */ } move(e); };
      cv.onpointermove = move;
    });
    draw();
    const pulse = setInterval(() => { if (tracing === tr && tr.head === 0) draw(); else clearInterval(pulse); }, 80);
    await T(tok, finished);
    clearInterval(pulse); tr.gold = true; draw(); done++; playBar(done, laps.length);
    sfx('right'); toast(lap.guide ? '写对了' : '自己也会写了'); cheer();
    await T(tok, say(lap.ch + '1')); await T(tok, wait(0.5));
  }
  tracing = null; box.hidden = true;
}

// 第五站：点彩灯。字母和声调混在一起，答对一题亮一盏灯
async function runLanterns(tok) {
  placeRow(POS.rowHouse, ANG.house);
  W.lanterns.forEach((l, i) => lightLantern(i, false));
  setPrompt('听声音，找对了就点亮一盏彩灯');
  // 一道题：三块牌子上写什么、哪块对、放什么声音、算在哪个拼音或声调头上
  const asked = new Set();
  const mk = (ids, o = {}) => {
    const sameBase = ids.every((x) => baseOf(x) === baseOf(ids[0])), correct = o.correct || (sameBase ? pick(ids) : choose(ids, asked)[0]);
    return { ids: shuffle(ids), correct, sound: o.sound || correct, ...(sameBase ? { item: 't' + toneOf(correct), miss: (id) => 't' + toneOf(id) } : { item: o.item || recKey(correct), miss: (id) => recKey(id) }) };
  };
  const t2 = pick([2, 3, 4]), t3 = pick([2, 3, 4]);
  const tonesOf = (ch) => shuffle([1, 2, 3, 4]).slice(0, 3).map((t) => ch + t);
  const Ls = L(), rv = isle().review;
  let queue;
  if (isle().lamps) {
    queue = isle().lamps.map(([ids, n], i, all) => { if (!Array.isArray(ids)) return mk(tonesOf(pick(all[i]))); const [k] = choose(ids.slice(0, n), asked); return mk(ids, { correct: showId(k), sound: toneOf(k) ? k : baseOf(k) + '1' }); });
  } else if (isle().syl) {
    const three = (c) => [c, ...shuffle(Ls.filter((x) => x !== c)).slice(0, 2)];
    const vs = isle().syl[Ls[0]].filter((v) => Ls.every((c) => isle().syl[c].includes(v)));
    // 四道题把这座岛的声母都考到：c4 先挑，前三道轮着考别的
    const v1 = pick(vs), v2 = pick(vs), pr = isle().pairs && isle().pairs[0], [c4] = choose(pr || Ls, asked), [c1, c2, c3] = shuffle([...Ls.filter((c) => c !== c4), c4].slice(0, 3)), sy = (c, v) => spell(c, v) + '1';
    const V = ['a', 'o', 'e', 'i', 'u', 'ü'], [vw] = choose(V, asked);
    queue = [
      mk(three(c1).map((c) => c + '0'), { correct: c1, sound: c1 + '1' }),
      mk(three(c2).map((c) => c + '0'), { correct: c2, sound: c2 + '1' }),
      mk([vw, ...shuffle(V.filter((c) => c !== vw)).slice(0, 2)].map((c) => c + '1'), { correct: vw + '1' }),
      mk(three(c3).map((c) => sy(c, v1)), { correct: sy(c3, v1) }),
      mk((pr ? [...pr, pick(Ls.filter((c) => !pr.includes(c)))] : three(c4)).map((c) => sy(c, v2)), { correct: sy(c4, v2) }),
      mk(tonesOf(pick(isle().tones))),
    ];
  } else {
    const [o] = choose(rv, asked);   // 第二座岛的第二道考上一座岛的字母
    queue = [mk(Ls.map((c) => c + '1')), o ? mk([o, ...shuffle(Ls).slice(0, 2)].map((c) => c + '1'), { correct: o + '1' }) : mk(Ls.map((c) => c + '1')), mk(Ls.map((c) => c + t2)), mk(Ls.map((c) => c + t3)), mk(tonesOf(Ls[0])), mk(tonesOf(Ls[2]))];
  }
  // 六盏灯就是六道题，不加题。考旧拼音的那一道让给最该考的；六道里没有旧拼音，就让出重复考的那道
  const past = queue.findIndex((q) => !isToneKey(q.item) && !Ls.includes(q.item)), at = past >= 0 ? past : queue.findIndex((q, i) => queue.findIndex((x) => x.item === q.item) < i);
  const [old] = at < 0 ? [] : await T(tok, oldOnes(queue.filter((_, i) => i !== at).map((q) => q.item), 1));
  if (old) queue[at] = { ...old, ids: shuffle(old.ids), item: old.k };
  let lit = 0;
  while (queue.length) {
    playBar(lit, 6);
    const q = queue.shift();
    await T(tok, flipBanners(q.ids));
    await quiz(tok, {
      mark: () => playBar(Math.min(6, lit + 1), 6),
      sound: q.sound, targets: bannerTargets(), correct: q.correct, item: q.item, miss: q.miss,
      onRight: async (t) => {
        glow(t.b.userData.mat, true);
        await T(tok, hopTo(...rowFront(t.b)));
        if (lit < 6) { lightLantern(lit, true); burst(W.lanterns[lit].mesh.getWorldPosition(new V3()), [0xffc93c, 0xffffff, LIT[lit]], 16); lit++; playBar(lit, 6); }
        await T(tok, cheer()); await T(tok, glow(t.b.userData.mat, false));
        await T(tok, hopTo(ST[4].stand[0], ST[4].stand[1]));
      },
      onWrong: async (t) => { await T(tok, wobble(t.b)); },
      hint: () => { const b = W.banners.find((x) => x.userData.id === q.correct); glow(b.userData.mat, true).then(() => glow(b.userData.mat, false)); },
    });
  }
  for (let i = lit; i < 6; i++) lightLantern(i, true);
}

// 换场景用的一层幕：先盖住画面，镜头和伙伴在幕后就位，再揭开，免得镜头从树和房子中间穿过去
let veilTimer = 0;
function veil(on) {
  const v = $('#veil'); clearTimeout(veilTimer); v.classList.toggle('on', on);
  if (on) veilTimer = setTimeout(() => v.classList.remove('on'), 2500);
  return wait(0.36);
}
// 灯塔关进场和收尾用的大卡片，两个按钮，等孩子点一个
function bigCard(o) {
  $('#lseal').textContent = o.seal; $('#ltitle').textContent = o.title; $('#lline').textContent = o.line; $('#lnote').textContent = o.note;
  $('#lgo').textContent = o.go; $('#lghost').textContent = o.ghost; $('#lcard').hidden = false;
  return new Promise((res) => {
    $('#lgo').onclick = () => { sfx('tap'); $('#lcard').hidden = true; res('go'); };
    $('#lghost').onclick = () => { sfx('tap'); $('#lcard').hidden = true; res('ghost'); };
  });
}
// ---------- 灯塔关：一片海域学过的拼音混在一起考，没有提示，答对一题灯亮一点 ----------
// 每片海域一座灯塔：考哪些声母、最容易混的是哪个、哪些音节和整体认读、要哪几包读音
const LIGHTS = [
  { packs: [2, 3], line: '第一片海域的四座岛，一起考', prompt: '灯塔关：四座岛一起考，没有提示', title: '第一片海域点亮了', max: 63, note: '第二片海域有五座岛：从橘子岛 g k h 到火龙果岛 y w。',
    C: ['b', 'p', 'm', 'f', 'd', 't', 'n', 'l'], mate: { b: 'p', p: 'b', d: 't', t: 'd', n: 'l', l: 'n', m: 'n', f: 't' },
    syl: [['b', 'p', 'a', 'm'], ['d', 't', 'u', 'n'], ['n', 'l', 'i', 'd'], ['m', 'f', 'a', 'b'], ['b', 'p', 'o', 'm'], ['n', 'l', 'a', 't']], words: ['ba', 'ma', 'po', 'fu', 'da', 'ti', 'ni', 'lu'] },
  { packs: [4, 5, 6, 7, 8], line: '第二片海域的五座岛，一起考', prompt: '灯塔关：五座岛一起考，没有提示', title: '第二片海域点亮了', max: 78, note: '第三片海域是冰雪世界，学复韵母，从雪梨岛 ai ei ui 开始。',
    C: ['g', 'k', 'h', 'j', 'q', 'x', 'z', 'c', 's', 'zh', 'ch', 'sh', 'r', 'y', 'w'], mate: { g: 'k', k: 'g', h: 'k', j: 'q', q: 'j', x: 's', z: 'zh', c: 'ch', s: 'sh', zh: 'z', ch: 'c', sh: 's', r: 'l', y: 'w', w: 'y' },
    syl: [['g', 'k', 'u', 'h'], ['k', 'h', 'e', 'g'], ['j', 'q', 'i', 'x'], ['q', 'x', 'ü', 'j'], ['z', 'zh', 'a', 'c'], ['c', 'ch', 'u', 's'], ['s', 'sh', 'a', 'z'], ['zh', 'ch', 'e', 'sh']],
    whole: [['zi', 'zhi'], ['ci', 'chi'], ['si', 'shi'], ['zhi', 'zi'], ['chi', 'ci'], ['shi', 'si'], ['ri', 'shi'], ['yi', 'yu'], ['wu', 'yu'], ['yu', 'yi']],
    words: ['ge', 'ku', 'hu', 'ji', 'qu', 'xi', 'zi', 'ci', 'si', 'zhi', 'chi', 'shi', 'yi', 'wu', 'yu'] },
  // 第三片海域考的是韵母：C 里放九个复韵母，whole 那四道换成只差一个韵母的两个音节
  { packs: [9, 10, 11], line: '第三片海域的三座岛，一起考', prompt: '灯塔关：三座岛一起考，没有提示', title: '第三片海域点亮了', max: 48, note: '第四片海域是星空，学鼻韵母，从山竹岛 an en in un ün 开始。', key: (k) => finalOf(k),
    C: FINALS.slice(0, 9), mate: { ai: 'ei', ei: 'ie', ui: 'iu', ao: 'ou', ou: 'ao', iu: 'ui', ie: 'ei', 'üe': 'ie', er: 'ei' },
    syl: [['b', 'p', 'ai', 'm'], ['d', 't', 'ui', 'g'], ['g', 'k', 'ai', 'h'], ['d', 't', 'ao', 'g'], ['g', 'k', 'ou', 'h'], ['j', 'q', 'iu', 'x'], ['j', 'q', 'ie', 'x'], ['j', 'x', 'üe', 'q']],
    whole: [['dao', 'dou'], ['gou', 'gao'], ['dui', 'diu'], ['bei', 'bie'], ['hou', 'hao'], ['xue', 'xie'], ['jie', 'jue'], ['diu', 'dui'], ['bie', 'bei']],
    words: ['ai', 'ei', 'ui', 'ao', 'ou', 'iu', 'ie', 'üe'] },
  // 终点灯塔关：十四道考鼻韵母，再从 recap 的三组里各抽两道复习前面的。C 九个、recap 里声母 23 个、别的韵母 15 个、整体认读 16 个，合起来是全部 63 个
  { packs: [12, 13, 'end'], name: '终点灯塔关', total: 20, line: '63 个拼音的最后一关', prompt: '终点灯塔关：学过的都可能考，没有提示', title: '第四片海域点亮了', max: 33, note: '最后有一个小故事，试着自己读一读。', key: (k) => finalOf(k), story: true,
    C: FINALS.slice(9), mate: { an: 'ang', ang: 'an', en: 'eng', eng: 'en', in: 'ing', ing: 'in', un: 'ün', 'ün': 'un', ong: 'eng' }, nSyl: 2,
    syl: [['b', 'p', 'an', 'f'], ['zh', 'ch', 'en', 'sh'], ['j', 'q', 'in', 'x'], ['d', 't', 'un', 's'], ['d', 't', 'ang', 'g'], ['zh', 'sh', 'eng', 'ch'], ['b', 'p', 'ing', 'd'], ['zh', 'z', 'ong', 'ch']],
    whole: [['ban', 'bang'], ['bang', 'ban'], ['shan', 'shang'], ['tang', 'tan'], ['fen', 'feng'], ['feng', 'fen'], ['zhen', 'zheng'], ['sheng', 'shen'], ['xin', 'xing'], ['xing', 'xin'], ['jin', 'jing'], ['qing', 'qin']],
    words: FINALS.slice(9),
    recap: ['b0 p0 d0, p0 b0 q0, m0 n0 f0, f0 h0 p0, d0 t0 b0, t0 d0 k0, n0 l0 m0, l0 n0 r0, g0 k0 h0, k0 g0 t0, h0 f0 k0, j0 q0 x0, q0 j0 p0, x0 s0 q0, z0 zh0 c0, c0 ch0 z0, s0 sh0 x0, zh0 z0 ch0, ch0 c0 sh0, sh0 s0 ch0, r0 l0 n0, y0 w0 r0, w0 y0 m0',
      'a0 o0 e0, o0 e0 ou0, e0 o0 er0, i0 ü0 in0, u0 ü0 un0, ü0 u0 i0, ai0 ei0 an0, ei0 ie0 en0, ui0 iu0 ei0, ao0 ou0 ang0, ou0 ao0 ong0, iu0 ui0 ou0, ie0 ei0 üe0, üe0 ie0 ün0, er0 e0 en0',
      'zhi1 zi1 chi1, chi1 ci1 zhi1, shi1 si1 ri1, ri1 shi1 zhi1, zi1 zhi1 ci1, ci1 chi1 zi1, si1 shi1 ci1, yi1 yu1 ye1, wu1 yu1 yi1, yu1 yi1 yue1, ye1 yue1 yi1, yue1 ye1 yuan1, yuan1 yun1 yin1, yin1 ying1 yun1, yun1 yuan1 yin1, ying1 yin1 yun1'].map((x) => x.split(', ').map((y) => y.split(' '))) },
];
async function goLight(n = 0) {
  const cfg = LIGHTS[n], key = (k) => (WHOLE.includes(baseOf(k)) ? baseOf(k) : (cfg.key || initialOf)(k));
  const tok = ++session; pickResolve = null; state.at = -1; state.bad = 0; state.combo = 0;
  const wide = radial(ANG.row, 4.9, 15.6, 6.4, 2.9);
  const sizeB = (v) => W.banners.forEach((b) => b.scale.setScalar(Math.max(0.001, v)));
  const s = ST[1], V = ['a', 'o', 'e', 'i', 'u', 'ü'], C = cfg.C, mate = cfg.mate;
  try {
    // 进场：先落幕，镜头和伙伴在幕后就位；揭幕以后灯塔从地里升起来，再出一张进场卡
    await T(tok, veil(true));
    $('#isles').hidden = true; $('#finish').hidden = true; $('#lcard').hidden = true;
    // 灯塔立在这片海域最后一座岛上：人在别的海域就先换过去
    if ((isle().sea || 0) !== n) { state.isle = ISLES.findIndex((it) => it.light === n + 1); save(); buildWorld(); }
    resetProps(); showTag(false);
    ui.back.hidden = true; $('#pick').hidden = true; ui.bar.innerHTML = ''; setPrompt('');
    W.markers.forEach((m) => { m.visible = false; });
    W.light.visible = true; W.light.scale.setScalar(0.001); sizeB(0);
    cam.seq++; cam.need = 3.8; cam.pos.set(...wide[0]); cam.tgt.set(...wide[1]);
    pal.root.position.set(s.stand[0], 0, s.stand[1]); pal.root.rotation.y = Math.atan2(wide[0][0] - s.stand[0], wide[0][2] - s.stand[1]);
    const packsReady = Promise.all(cfg.packs.map((k) => ensurePack(k)));   // 只要这片海域的读音
    await T(tok, wait(0.12)); await T(tok, veil(false));
    sfx('star');
    await T(tok, tween(1.1, (k) => { W.light.scale.setScalar(Math.max(0.001, 1.3 * k)); }, backOut));
    await T(tok, cheer());
    if (await T(tok, bigCard({ seal: '灯塔', title: cfg.name || '灯塔关', line: cfg.line, note: `一共 ${cfg.total || 16} 题，没有提示。最多错一题拿三星。`, go: '开始闯关', ghost: '回航海图' })) === 'ghost') { await T(tok, veil(true)); goMap(); openIsles(); veil(false); return; }
    ui.back.hidden = false;
    { const c = radial(ANG.row, 6.3, 12.4, 6.4, 1.9); camTo(c[0], c[1], 1.2, 3.3); }
    setPrompt('灯塔关：正在准备');
    await T(tok, packsReady);
    setPrompt(cfg.prompt);
    let shown = false;
    const queue = shuffle([
      // 六道声母：干扰项里一定有最容易混的那个
      ...shuffle(C).slice(0, 6).map((c) => ({ ids: [c, mate[c], pick(C.filter((x) => x !== c && x !== mate[c]))].map((x) => x + '0'), correct: c, sound: c + '1', item: c, miss: (id) => key(id) })),
      // 第一片海域四道韵母，带声调；第二片海域换成四道整体认读，干扰项里有最像的那个
      ...(cfg.whole ? shuffle(cfg.whole).slice(0, 4).map(([w, m]) => ({ ids: [w, m, pick(cfg.whole.map((x) => x[0]).filter((x) => x !== w && x !== m))].map((x) => x + '1'), correct: w + '1', sound: w + '1', item: key(w), miss: (id) => key(id) })) : shuffle(V).slice(0, 4).map((v) => { const t = pick([1, 2, 3, 4]); return { ids: [v, ...shuffle(V.filter((x) => x !== v)).slice(0, 2)].map((x) => x + t), correct: v + t, sound: v + t, item: v, miss: (id) => id[0] }; })),
      // 四道音节：同一个韵母，分清前面的声母
      ...shuffle(cfg.syl).slice(0, cfg.nSyl || 4).map(([x, y, v, z]) => { const c = pick([x, y]); return { ids: [x, y, z].map((k) => spell(k, v) + '1'), correct: spell(c, v) + '1', sound: spell(c, v) + '1', item: c, miss: (id) => initialOf(id) }; }),
      // 两道声调
      ...shuffle(cfg.words).slice(0, 2).map((w) => { const t = pick([1, 2, 3, 4]); return { ids: [t, ...shuffle([1, 2, 3, 4].filter((k) => k !== t)).slice(0, 2)].map((k) => w + k), correct: w + t, sound: w + t, item: 't' + t, miss: (id) => 't' + toneOf(id) }; }),
      // 终点灯塔关再加六道：声母、别的韵母、整体认读各两道，第一个是答案
      ...(cfg.recap || []).flatMap((list) => shuffle(list).slice(0, 2).map((ids) => ({ ids, correct: showId(ids[0]), sound: baseOf(ids[0]) + '1', item: baseOf(ids[0]), miss: baseOf }))),
    ]);
    const total = queue.length; let done = 0;
    while (queue.length) {
      playBar(done, total);
      const q = queue.shift();
      await T(tok, flipBanners(shuffle(q.ids)));
      if (!shown) { shown = true; sfx('tap'); await T(tok, tween(0.4, (k) => sizeB(k), backOut)); }
      await quiz(tok, {
        mark: () => playBar(done + 1, total),
        sound: q.sound, targets: bannerTargets(), correct: q.correct, item: q.item, miss: q.miss,
        onRight: async (t) => { glow(t.b.userData.mat, true); W.lightMat.emissiveIntensity = 0.1 + 0.9 * (done + 1) / total; burst(worldOf(t.b, 1.9)()); await T(tok, cheer()); await T(tok, glow(t.b.userData.mat, false)); },
        onWrong: async (t) => { await T(tok, wobble(t.b)); },
      });
      done++;
    }
    playBar(done, total); state.current = null;
    const got = state.bad <= 1 ? 3 : state.bad <= 4 ? 2 : 1, first = !state.light[n];
    state.light[n] = Math.max(state.light[n], got); save();
    // 收尾：灯全亮，两道光转起来，镜头拉远看整座灯塔，再给奖励，最后出一张收尾卡
    ui.back.hidden = true; setPrompt('');
    await T(tok, tween(0.3, (k) => sizeB(1 - k)));
    W.lightMat.emissiveIntensity = 1.2; W.beam.visible = true;
    camTo(wide[0], wide[1], 1.6, 3.8);
    sfx('star'); toast('灯塔亮了'); burst(W.light.localToWorld(new V3(0, 3.3, 0)), [0xffc93c, 0xffffff, 0xff5d73], 60);
    ui.bar.innerHTML = `<div class="panel fin"><b>${'★'.repeat(got)}<u>${'★'.repeat(3 - got)}</u></b><span>灯塔亮了${got === 3 ? '，三星' : '，最多错一题就是三星'}</span></div>`;
    await T(tok, happy()); await T(tok, wait(2.2));
    const offers = first ? gearOffers() : [];
    if (offers.length) { { const p = pal.root.position; camTo([p.x * 1.9, 3.0, p.z * 1.9], [p.x, 0.8, p.z], 1.0, 2.6); } setPrompt(`灯塔关的奖励：给${state.pal.name || '伙伴'}挑一件装备`); await T(tok, chooseGear(offers)); await T(tok, happy()); camTo(wide[0], wide[1], 1.2, 3.8); }
    ui.bar.innerHTML = ''; setPrompt('');
    const sum = seaStars(n);
    const pickd = await T(tok, bigCard({ seal: '过关', title: cfg.story && state.light.every(Boolean) ? '四片海域全点亮了' : cfg.title, line: `灯塔关 ${got} 星，这片海域一共拿到 ${sum} / ${cfg.max} 颗星`, note: cfg.note, go: cfg.story ? '读小故事' : '回航海图', ghost: cfg.story ? '回航海图' : '再闯一次' }));
    if (cfg.story ? pickd === 'go' : pickd === 'ghost') return cfg.story ? goStory() : goLight(n);
    await T(tok, veil(true)); goMap(); openIsles(); veil(false);
  } catch (e) { if (!(e instanceof Cancel)) throw e; }
}

// ---------- 小故事：学完全部拼音以后读，写法和 sents 一样，每页一句 ----------
// 九个鼻韵母都在里面。没有轻声，也没有两个三声连着
const STORY = { name: '月宫白兔', pages: ['yue4月 er2儿 yuan2圆， | xing1星 er2儿 liang4亮。', 'fei1飞 chuan2船 cheng2乘 feng1风 | shang4上 tian1天 kong1空。', 'chuan1穿 guo4过 bai2白 yun2云 | jin4进 yue4月 gong1宫。',
  'men2门 qian2前 bai2白 tu4兔 | beng4蹦 beng4蹦 tiao4跳。', 'bai2白 tu4兔 song4送 wo3我 | gui4桂 hua1花 tang2糖。', 'wan3晚 an1安， | bai2白 tu4兔！', 'fei1飞 chuan2船 shun4顺 feng1风 | hui2回 dao4到 jia1家。'] };
async function goStory() {
  const tok = ++session; pickResolve = null; state.at = -1; state.current = null;
  const p = pal.root.position, cut = (pos, tgt, need) => { cam.seq++; cam.pos.set(...pos); cam.tgt.set(...tgt); cam.need = need; cam.s = undefined; pal.root.rotation.y = Math.atan2(pos[0] - p.x, pos[2] - p.z); };
  const M = (x, y, z) => [MOON_X + x, y, z], LAUNCH = [2.5, 0.02, 5.2], LAND = [4.3, 0.3], HOME = [[-3.2, 1.1, 15.8], [0.6, 0.95, 5.9]], SEAT = [-0.95, 1.5];
  try {
    await T(tok, veil(true));
    $('#isles').hidden = true; $('#finish').hidden = true; $('#lcard').hidden = true;
    if (isle().sea !== 3) { state.isle = ISLES.findIndex((it) => it.light === 4); save(); buildWorld(); }   // 故事从星空海域开始讲
    resetProps(); showTag(false); buildMoon();
    ui.back.hidden = false; $('#pick').hidden = true; ui.bar.innerHTML = ''; setPrompt('');
    W.markers.forEach((m) => { m.visible = false; }); W.row.visible = false;
    const r = W.rocket, flame = r.userData.flame, { rb, candy } = W.stage.userData, packs = ensurePack('story');
    W.stage.userData.hop = candy.visible = false; rb.position.set(1.3, moonY(1.3, -0.5), -0.5); rb.rotation.set(0, -0.1, 0);   // 再读一遍的时候，白兔回到门前
    // 火箭升降的时候镜头跟着走。to 是镜头最后停的地方，不写就跟火箭移动一样多
    const ride = (y1, dur, o = {}) => { cam.seq++; const y0 = r.position.y, z0 = r.rotation.z, d = new V3(0, y1 - y0, 0), c0 = cam.pos.clone(), t0 = cam.tgt.clone(), c1 = o.to ? new V3(...o.to[0]) : c0.clone().add(d), t1 = o.to ? new V3(...o.to[1]) : t0.clone().add(d); return tween(dur, (k) => { r.position.y = y0 + d.y * k; r.rotation.z = z0 + ((o.tilt || 0) - z0) * k; cam.pos.lerpVectors(c0, c1, k); cam.tgt.lerpVectors(t0, t1, k); }, o.ease || easeInOut); };
    const rabbitTo = (x, z, dur = 0.8) => { const a = rb.position.clone(), n = Math.max(1, Math.round(Math.hypot(x - a.x, z - a.z) / 0.8)); return tween(dur, (k) => { rb.position.set(a.x + (x - a.x) * k, 0, a.z + (z - a.z) * k); rb.position.y = moonY(rb.position.x, rb.position.z) + Math.abs(Math.sin(k * Math.PI * n)) * 0.45; }, linear); };
    const acts = [
      async () => {   // 岛上看月亮
        p.set(-0.9, 0, 7.5); r.position.set(...LAUNCH); r.rotation.y = -0.5; for (let i = 0; i < 5; i++) rocketLamp(i, true);
        cut(...HOME, 3.0);
        await T(tok, veil(false)); await T(tok, happy());
      },
      async () => {   // 坐火箭上天
        await T(tok, hopTo(1.3, 6.9)); await board(tok);
        flame.visible = true; sfx('star'); await T(tok, tween(0.5, (k) => { r.position.x = LAUNCH[0] + Math.sin(k * 50) * 0.035; }, linear)); r.position.x = LAUNCH[0];
        burst(r.position.clone(), [0xffffff, 0xffd98a, 0xff8a3c], 30);
        await T(tok, ride(8, 2.4, { tilt: 0.3, to: [[-5.5, 8.6, 15.8], [0.8, 8.15, 5.2]] }));   // 停在月亮旁边
      },
      async () => {   // 穿过白云，落到月宫前面
        await T(tok, veil(true));
        W.stage.visible = true; W.sun.position.set(MOON_X + 7, 16, 11); W.sun.target.position.set(MOON_X, 0, 0);
        r.position.set(MOON_X + LAND[0], 14, LAND[1]); r.rotation.set(0, -0.5, 0); p.x = MOON_X;
        const y = moonY(...LAND); cut(M(0.2, 3.4 + 14 - y, 14), M(0.9, 0.7 + 14 - y, 0), 4.9);
        await T(tok, veil(false)); await T(tok, ride(y, 2.8, { ease: easeOut }));
        flame.visible = false; pal.ground = moonY(2.6, 1.9); await alight(tok, MOON_X + 2.6, 1.9);
        pal.ground = moonY(...SEAT); await T(tok, hopTo(MOON_X + SEAT[0], SEAT[1]));
      },
      async () => { W.stage.userData.hop = true; await T(tok, camTo(M(0.3, 2.5, 10.6), M(0.3, 0.55, 0), 1.2, 3.2)); },   // 白兔在门前蹦
      async () => {   // 白兔跳过来送糖
        W.stage.userData.hop = false; camTo(M(-0.1, 2.3, 9.8), M(-0.1, 0.5, 1), 1.1, 2.7);
        await T(tok, rabbitTo(0.95, 1.35)); await T(tok, tween(0.25, (k) => { rb.rotation.y = -0.1 - 0.75 * k; }));
        const a = new V3(0.62, 1.15, 1.75), b = new V3(SEAT[0] + 0.1, 1.95, SEAT[1] + 0.35); candy.visible = true; sfx('star');
        await T(tok, tween(0.9, (k) => { candy.position.lerpVectors(a, b, k); candy.position.y += Math.sin(k * Math.PI) * 0.7; candy.scale.setScalar(0.4 + 0.8 * k); candy.rotation.y = k * TAU; }));
        burst(b.clone().add(new V3(MOON_X, 0, 0)), [0xffc83c, 0xff8fb3, 0xffffff], 22); await T(tok, happy());
      },
      async () => {   // 说晚安
        const y = moonY(rb.position.x, rb.position.z); pal.root.rotation.y = 0.75;
        await T(tok, Promise.all([cheer(), tween(0.9, (k) => { rb.position.y = y + Math.abs(Math.sin(k * Math.PI * 2)) * 0.4; }, linear)]));
        await T(tok, tween(0.8, (k) => { rb.rotation.x = Math.sin(k * Math.PI) * 0.32; pal.root.rotation.x = Math.sin(k * Math.PI) * 0.22; }, linear));
      },
      async () => {   // 坐火箭回家
        W.stage.userData.hop = true;
        camTo(M(0.2, 3.4, 14), M(0.9, 0.7, 0), 1.0, 4.9); candy.visible = false;
        pal.ground = moonY(3.0, 1.6); await T(tok, hopTo(MOON_X + 3.0, 1.6)); await board(tok);
        flame.visible = true; sfx('star'); burst(r.position.clone(), [0xffffff, 0xffd98a, 0xff8a3c], 30);
        await T(tok, ride(13, 1.6, { ease: (k) => k * k })); await T(tok, veil(true));
        W.stage.visible = false; W.sun.position.set(9, 16, 10); W.sun.target.position.set(0, 0, 0); pal.ground = 0; p.set(...LAUNCH);
        r.position.set(LAUNCH[0], 13, LAUNCH[2]); cut([HOME[0][0], HOME[0][1] + 13, HOME[0][2]], [HOME[1][0], HOME[1][1] + 13, HOME[1][2]], 3.0);
        await T(tok, veil(false)); await T(tok, ride(LAUNCH[1], 2.4, { ease: easeOut }));
        flame.visible = false; await alight(tok, -0.9, 7.5);
        sfx('star'); burst(p.clone().add(new V3(0, 1.6, 0)), [0xffc93c, 0xffffff, 0xff5d73], 40); await T(tok, happy());
      },
    ];
    for (let n = 0; n < acts.length; n++) {
      const gs = parseLine(STORY.pages[n]), act = acts[n]().catch((e) => { if (!(e instanceof Cancel)) throw e; });
      if (n === 0) await T(tok, act);   // 第一页等揭幕以后再出字
      await T(tok, packs);
      setPrompt(`《${STORY.name}》 ${n + 1} / ${acts.length}`);
      ui.bar.innerHTML = `<div class="panel sent">${lineHtml(gs)}<div class="acts"><button id="hear" class="big ghost">${SPEAKER}听一听</button><button id="ok" class="big primary">读好了</button></div>${n ? '' : '<small>先自己读，再点“听一听”对一对。</small>'}</div>`;
      const box = setLine(gs); $('#hear').onclick = () => readLine(gs, box);
      await T(tok, new Promise((res) => { $('#ok').onclick = res; }));
      reading++; sfx('right'); $('#ok').disabled = true;
      await T(tok, act);   // 动画没演完就等它演完再翻页
    }
    ui.back.hidden = true; ui.bar.innerHTML = ''; setPrompt('');
    const again = await T(tok, bigCard({ seal: '读完', title: `《${STORY.name}》`, line: `${state.pal.name || '伙伴'}和你读完了一个拼音小故事`, note: '以后看到带拼音的书，也可以这样一个字一个字读。', go: '回航海图', ghost: '再读一遍' }));
    if (again === 'ghost') return goStory();
    await T(tok, veil(true)); goMap(); openIsles(); veil(false);
  } catch (e) { if (!(e instanceof Cancel)) throw e; }
}

// ---------- 考一组拼音：每天的热身，和家长在面板里挑的练习。听读音，从三块棒棒糖牌里找 ----------
const nameOf = (k) => (isToneKey(k) ? `第${'一二三四'[k[1] - 1]}声` : k);
// 每个拼音最容易混的两个，练习时放在另外两块牌子上。声母和整体认读音节用终点灯塔关的那两张表
const LOOK = Object.fromEntries([...('a o e, o e u, e o a, i ü u, u ü o, ü u i, ai ei ui, ei ie ai, ui iu ei, ao ou ai, ou ao iu, iu ui ou, ie ei üe, üe ie ui, er e ei, '
  + 'an ang en, ang an eng, en eng an, eng en ang, in ing un, ing in eng, un ün en, ün un in, ong eng ang').split(', ').map((x) => x.split(' ')),
...[...LIGHTS[3].recap[0], ...LIGHTS[3].recap[2]].map((x) => x.map(baseOf))].map(([k, ...o]) => [k, o]));
// 换个问法：声母放进音节里考，复韵母和鼻韵母跟最像的那个比，剩下的加上声调
const SYLS = [...LIGHTS[0].syl, ...LIGHTS[1].syl, ['y', 'w', 'a', 'l'], ['r', 'l', 'u', 'n'], ['r', 'l', 'e', 'n']], NEAR = [LIGHTS[2].whole, LIGHTS[3].whole];
function askSyl(k) {
  if (INITIALS.includes(k)) { const [x, y, v, z] = pick(SYLS.filter((q) => q[0] === k || q[1] === k)); return { ids: [x, y, z].map((c) => spell(c, v) + '1'), correct: spell(k, v) + '1', miss: initialOf }; }
  const list = NEAR.find((l) => l.some(([w]) => finalOf(w) === k));
  if (list) { const [w, m] = pick(list.filter((q) => finalOf(q[0]) === k)); return { ids: [w, m, pick(list.map((q) => q[0]).filter((o) => o !== m && finalOf(o) !== k))].map((x) => x + '1'), correct: w + '1', miss: finalOf }; }
  const t = pick([1, 2, 3, 4].filter((n) => clipOf(k + n))) || 1;
  return { ids: [k, ...LOOK[k]].map((c) => c + t), correct: k + t, miss: baseOf };
}
// 出一道题。热身传 letters，另外两块只用学过的字母；练习传 mates，就是家长这次一起挑的那几个
const kindOf = (k) => (INITIALS.includes(k) ? 1 : WHOLE.includes(k) ? 3 : 2);
const TWIN = { y: 'i', i: 'y', w: 'u', u: 'w' };   // 读音一样的，不能放进同一道题
function ask(k, { letters = null, mates = [], alt = false } = {}) {
  if (isToneKey(k)) {   // 考声调：同一个字母，三个声调。还没学过单韵母的，用 a o e
    const vs = learnedLetters().filter(isVowel), ch = pick(vs.length ? vs : ['a', 'o', 'e']), tone = +k[1];
    return { k, ids: [tone, ...shuffle([1, 2, 3, 4].filter((x) => x !== tone)).slice(0, 2)].map((t) => ch + t), correct: ch + tone, sound: ch + tone, miss: (id) => 't' + toneOf(id) };
  }
  if (alt) { const q = askSyl(k); return { k, sound: q.correct, ...q }; }
  // 另外两块牌子：以前混过的排最前面，再放同一类里别的
  const kind = kindOf(k), same = (c) => kindOf(c) === kind;
  const mixed = Object.entries((state.rec[k] || { mix: {} }).mix).sort((x, y) => y[1] - x[1]).map((x) => x[0]).filter((c) => c !== k && c !== TWIN[k] && KEYS.includes(c));
  let near;
  if (letters && kind < 3) {
    const old = mixed.filter((c) => letters.includes(c)), rest = shuffle(letters.filter((c) => c !== k && c !== TWIN[k] && !old.includes(c)));
    near = [...old, ...rest.filter(same), ...rest.filter((c) => !same(c)), ...LOOK[k]];
  } else near = [mixed.find(same) || LOOK[k][0], ...shuffle([...mixed.filter(same).slice(0, 2), ...LOOK[k], ...mates.filter(same)])];
  const t = kind === 3 ? '1' : '0';   // 整体认读音节带着第一声写
  return { k, ids: [...new Set([k, ...near])].slice(0, 3).map((c) => c + t), correct: showId(k + t), sound: k + '1', miss: baseOf };
}
// 拼一拼里考学过的：声母缺前面那块，韵母缺后面那块，音节从教过它的岛上拿。整体认读音节、er 和声调拼不了，留给别的站
function askBlend(k) {
  const home = ISLES[homeOf(k)], learnt = (it) => state.prog[ISLES.indexOf(it)][0] > 0;
  if (isToneKey(k) || WHOLE.includes(k) || !learnt(home)) return null;
  const mk = (it, c, v, miss) => ({ k, it, parts: [c, v], miss, out: spell(c, v), clips: [c, v, spell(c, v)].map((x) => x + '1') });
  if (INITIALS.includes(k)) return mk(home, k, pick(home.syl[k]), 0);
  const it = home.combos ? home : pick(ISLES.filter((x) => x.syl && learnt(x) && x.letters.some((c) => x.syl[c].includes(k))));   // 单韵母那两座岛没有音节，从后面教声母的岛上找
  const cs = !it ? [] : it.combos ? it.combos[k] || [] : it.letters.filter((c) => it.syl[c].includes(k));
  return cs.length ? mk(it, pick(cs), k, 1) : null;
}
// 到期的旧拼音混进这一站：今天刚学的、刚答错的排最前，再是教过没考过的，剩下的先到期先考，最多两个。
// own 是这一站自己会考的，不用混；岛上有专门考声调的站，声调也不用混；读音没取到的不混
async function oldOnes(own, most, make = (k) => ask(k, { letters: learnedLetters() })) {
  const day = dayStart(now()), toned = ST.some((_, i) => ['tones', 'hats'].includes(gameAt(i)));
  const free = (k) => !own.includes(k) && !(toned && isToneKey(k)), due = dueItems().filter(free), late = (k) => state.rec[k].last < day;
  const list = [...due.filter((k) => !late(k)), ...unasked().filter(free), ...due.filter(late)].map(make).filter(Boolean).slice(0, Math.max(0, Math.min(2, most))), clips = (q) => q.clips || [q.sound];
  await Promise.race([Promise.all(list.flatMap(clips).map(getClip)), wait(4)]);
  return list.filter((q) => clips(q).every(clipOf));
}
// 插在第三题、第六题的位置，前后都是这一站自己的题
const weave = (queue, old) => old.forEach((q, i) => queue.splice(Math.min(2 + i * 3, queue.length), 0, q));
// 一场练习的题：挑得少就多考几遍，第二遍换个问法。同一个拼音不连着考
function drillList(keys) {
  const times = keys.length > 6 ? 1 : Math.max(2, Math.ceil(6 / keys.length)), out = [];
  for (let i = 0; i < times; i++) { const r = shuffle(keys); if (r.length > 1 && out.length && out[out.length - 1].k === r[0]) r.push(r.shift()); out.push(...r.map((k) => ask(k, { mates: keys, alt: i % 2 === 1 }))); }
  return out;
}
// 热身考哪些：最多八个，先放到期的，有空位再放教过没考过的，最多两个；到期的超过八个时，也给没考过的留一个位置。不够四个，从最不熟的里面补
function warmItems() {
  const due = dueItems(), extra = unasked().slice(0, due.length > 8 ? 1 : Math.min(2, 8 - due.length)), items = [...due.slice(0, 8 - extra.length), ...extra], lv = (k) => (state.rec[k] ? state.rec[k].lv : 0);
  return items.length >= 4 ? items : items.concat([...new Set([...Object.keys(state.rec), ...WHOLE])].filter((k) => known(k) && !items.includes(k)).sort((x, y) => lv(x) - lv(y)).slice(0, 4 - items.length));
}
const goWarm = () => { state.warmDay = dayStart(now()); save(); return goDrill(warmItems(), true); };
async function goDrill(keys, warm = false) {
  const tok = ++session; pickResolve = null; state.at = -1; state.bad = 0; state.current = null;
  for (const id of ['#isles', '#finish', '#lcard', '#rest']) $(id).hidden = true;
  resetProps(); showTag(false);
  ui.back.hidden = false; $('#pick').hidden = true; ui.bar.innerHTML = '';
  W.markers.forEach((m) => { m.visible = false; });
  const s = ST[1];
  try {
    camTo(s.cam[0], s.cam[1], 1.2, s.need);
    await T(tok, hopTo(s.stand[0], s.stand[1]));
    await T(tok, Promise.all([...new Set(keys.map(homeOf))].map((n) => ensurePack(n))));
    setPrompt(warm ? '热身：考考前几天学的' : '练一练：听声音，找到它的棒棒糖');
    const letters = learnedLetters(), queue = warm ? shuffle(keys).map((k) => ask(k, { letters })) : drillList(keys), slip = new Set();
    let done = 0, extra = 0, clean = 0;
    while (queue.length) {
      playBar(done, done + queue.length);
      const q = queue.shift();
      await T(tok, flipBanners(shuffle(q.ids)));
      const wrong = await quiz(tok, {
        mark: () => playBar(done + 1, done + 1 + queue.length),
        sound: q.sound, targets: bannerTargets(), correct: q.correct, item: q.k, miss: q.miss,
        onRight: async (t) => { glow(t.b.userData.mat, true); await T(tok, hopTo(...rowFront(t.b))); burst(worldOf(t.b, 1.9)()); await T(tok, cheer()); await T(tok, glow(t.b.userData.mat, false)); await T(tok, hopTo(s.stand[0], s.stand[1])); },
        onWrong: async (t) => { await T(tok, wobble(t.b)); },
        hint: () => { const b = W.banners.find((x) => x.userData.id === q.correct); glow(b.userData.mat, true).then(() => glow(b.userData.mat, false)); },
      });
      if (!known(q.k)) { recOf(q.k).own = 1; save(); }   // 岛上还没学到、家长先挑来练的，以后也跟着复习
      done++; if (wrong) slip.add(q.k); else clean++;
      if (wrong && extra < 2) { queue.splice(Math.min(2, queue.length), 0, q); extra++; }
    }
    playBar(done, done); state.current = null;
    sfx('star'); toast(warm ? '热身完成' : '练完了');
    if (warm) {
      ui.bar.innerHTML = `<div class="panel fin"><b>★</b><span>热身完成，${state.bad ? '错过的等会儿再考' : '全对'}</span></div>`;
      await T(tok, happy()); await T(tok, wait(1.3));
      return goHome();
    }
    await T(tok, happy());
    ui.back.hidden = true; ui.bar.innerHTML = ''; setPrompt('');
    const next = await T(tok, bigCard({ seal: '练习', title: '练完了', line: `一共 ${done} 题，${clean === done ? '全都一次就对' : `${clean} 题一次就对`}`,
      note: slip.size ? `还要再练：${[...slip].map(nameOf).join('、')}` : '成绩记在家长面板里了。', go: '再练一遍', ghost: '回小岛' }));
    if (next === 'go' && !needRest()) return goDrill(keys);
    goHome();
  } catch (e) { if (!(e instanceof Cancel)) throw e; }
}

// ---------- 造伙伴 ----------
function goCreate() {
  ++session;
  showTag(false); refreshPal(); pal.root.position.set(0, 0, 7.3); pal.root.rotation.y = 0.3;
  W.markers.forEach((m) => { m.visible = false; });
  camTo([0, 3.6, 16.6], [0, 0.5, 7.3], 1.4, 2.7);
  $('#pick').hidden = true;
  setPrompt('造一个你的伙伴');
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  const render = () => {
    ui.bar.innerHTML = `<div class="panel make">
      <div class="row"><span>身体</span>${BODY.map((c, i) => `<button class="sw" data-k="body" data-v="${i}" aria-label="身体颜色 ${i + 1}" aria-pressed="${state.pal.body === i}" style="background:${hex(c)}"></button>`).join('')}</div>
      <div class="row"><span>耳朵</span>${EARS.map((t, i) => `<button class="opt" data-k="ear" data-v="${i}" aria-pressed="${state.pal.ear === i}">${t}</button>`).join('')}</div>
      <div class="row"><span>名字</span><input id="nm" type="text" maxlength="6" autocomplete="off" aria-label="伙伴的名字" value="${(state.pal.name || '').replace(/[<>"&]/g, '')}"><button class="opt" id="dice">换一个</button></div>
      <button id="go" class="big primary go">就是它了</button></div>`;
    ui.bar.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { state.pal[b.dataset.k] = +b.dataset.v; sfx('tap'); refreshPal(); render(); tween(0.5, (k) => { pal.root.position.y = Math.sin(k * Math.PI) * 0.3; if (k >= 1) pal.root.position.y = 0; }, linear); }; });
    $('#nm').oninput = (e) => { state.pal.name = e.target.value.replace(/[<>"&]/g, '').trim().slice(0, 6); refreshTag(); };
    $('#dice').onclick = () => { let n; do { n = pick(NAMES); } while (n === state.pal.name); state.pal.name = n; $('#nm').value = n; sfx('tap'); refreshTag(); };
    $('#go').onclick = () => { if (!state.pal.name) { state.pal.name = pick(NAMES); refreshTag(); } sfx('star'); state.made = true; save(); happy().then(() => { goMap(true); openIsles(); }); };
  };
  render();
}

// ---------- 开场 ----------
state.spinTitle = true;
const hadSave = load();
buildWorld(); resetProps(); refreshPal(); W.markers.forEach((m) => { m.visible = false; });
pal.root.position.set(0, 0, 7.3);
resize();
const enterUi = () => { state.spinTitle = false; $('#title').hidden = true; $('#ui').hidden = false; ui.starn.textContent = starCount(); };
async function begin(fresh) {
  $('#start').disabled = true; $('#fresh').disabled = true;
  await initAudio();
  enterUi();
  ensurePack(state.isle);
  if (fresh) return goCreate();
  if (warmNeeded() && !needRest()) goWarm(); else goMap(true);
}
if (hadSave && state.made) { $('#start').textContent = `接着玩，${state.pal.name}在等你`; $('#fresh').hidden = false; }
$('#start').onclick = () => begin(!(hadSave && state.made));
$('#fresh').onclick = () => {
  if (!$('#fresh').dataset.sure) { $('#fresh').dataset.sure = '1'; $('#fresh').textContent = '再点一次，清空进度从头来'; return; }
  wipe(); if (state.isle !== 0) { state.isle = 0; buildWorld(); resetProps(); }
  refreshPal(); pal.root.position.set(0, 0, 7.3); begin(true);
};

// ---------- 今天玩了多久 ----------
// 页面开着、不在标题页也没开着家长面板、两分钟内有人动过，才算在玩
let touched = 0, ticked = performance.now(), unsaved = 0;
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { touched = performance.now(); }, true);
const playing = () => !document.hidden && $('#title').hidden && $('#parent').hidden && $('#rest').hidden && performance.now() - touched < 120000;
setInterval(() => {
  const t = performance.now(), d = Math.min(2, (t - ticked) / 1000); ticked = t;
  if (!playing()) return;
  today().s += d; unsaved += d;
  if (unsaved >= 10) { unsaved = 0; save(); }
}, 1000);
const keep = () => { if (unsaved) { unsaved = 0; save(); } };
addEventListener('pagehide', keep); document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });

// ---------- 家长面板 ----------
// 触屏上按满以后松手，浏览器会补发一次点击，落在刚露出来的东西上，要吞掉它
function eatClick() {
  const eat = (e) => { e.preventDefault(); e.stopPropagation(); }, off = () => removeEventListener('click', eat, true);
  addEventListener('click', eat, { capture: true, once: true });
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, off, { capture: true, once: true });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => setTimeout(off, 400), { capture: true, once: true });   // 补发的点击紧跟在松手后面，过了就不再拦
}
// 要按住三秒的按钮，免得孩子误点。按着的时候底色从左往右涨满，提前松手就提示一下
function hold(btn, run) {
  let timer = 0;
  const stop = () => { if (!timer) return; clearTimeout(timer); timer = 0; btn.classList.remove('holding'); };
  const start = (finger) => { if (timer) return; btn.classList.remove('tip'); btn.classList.add('holding'); timer = setTimeout(() => { stop(); if (finger) eatClick(); run(); }, 3000); };
  const early = () => { if (!timer) return; stop(); btn.classList.add('tip'); };
  btn.addEventListener('pointerdown', (e) => { if (!e.button) start(true); });
  btn.addEventListener('pointerup', early);
  for (const ev of ['pointercancel', 'pointerleave', 'blur']) btn.addEventListener(ev, stop);
  btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start(false); } });
  btn.addEventListener('keyup', early);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
const quiet = () => { if (ac) musicGain.gain.setTargetAtTime(musicVol(), ac.currentTime, 0.2); };
const parent = makeParent({
  state, ISLES, SEAS, LIGHTS, INITIALS, VOWELS: [...'aoeiuü', ...FINALS], WHOLE, TONES, KEYS, LIMITS, SPEAKER,
  isToneKey, nameOf, homeOf, known, gradeOf, dueItems, dayKey, today, now, save, advOf, drawTile,
  opened: () => { keep(); quiet(); },
  closed: () => { quiet(); if ($('#title').hidden && needRest() === $('#rest').hidden) { $('#isles').hidden = true; goMap(); } },   // 上限改过以后，该休息就马上提醒，不用休息了就回小岛
  hear: async (k) => { await initAudio(); await ensurePack(homeOf(k)); say(isToneKey(k) ? 'a' + k[1] : k + '1'); },
  drill: async (keys, warm) => { if (!$('#title').hidden) enterUi(); await initAudio(); if (warm) goWarm(); else goDrill(keys); },
});
document.querySelectorAll('[data-open="parent"]').forEach((b) => hold(b, () => parent.open(b)));
hold($('#more'), () => { today().x = today().s - state.limit * 60 + 600; save(); goMap(); });

let last = performance.now(), clock = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; clock += dt;
  for (const tw of [...tweens]) {
    if (tw.tok !== session && !tw.keep) { tweens.delete(tw); continue; }
    tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(tw.ease(k));
    if (k >= 1) { tweens.delete(tw); tw.res(); }
  }
  // 镜头：竖屏时往后退，保证横向都看得见
  const sway = still ? 0 : Math.sin(clock * 0.25) * (state.spinTitle ? 1.6 : 0.18);
  const want = Math.min(2.4, Math.max(cam.lo, cam.need / (cam.k * cam.pos.distanceTo(cam.tgt))));
  cam.s = cam.s === undefined ? want : cam.s + (want - cam.s) * Math.min(1, dt * 3);
  camera.position.copy(cam.tgt).add(tmpV.copy(cam.pos).sub(cam.tgt).multiplyScalar(cam.s)); camera.position.x += sway;
  camera.lookAt(cam.tgt);
  if (W.stars) W.stars.position.copy(camera.position);   // 星星离得很远，镜头走到哪都看着一样
  if (!pal.moving && pal.model) pal.model.position.y = still ? 0 : Math.abs(Math.sin(clock * 2.4)) * 0.05;
  W.markers.forEach((m, i) => { if (m.visible) m.position.y = m.userData.y + (still ? 0 : Math.sin(clock * 2 + i) * 0.08) + (m.userData.st === 'open' && !still ? Math.abs(Math.sin(clock * 3 + i)) * 0.1 : 0); });
  // 鱼的位置只在这里算，所以关了动画也要执行，只是停在原地不游；否则五条鱼叠在一起，这一站过不去
  if (W.fishRow && W.fishRow.visible) W.fish.forEach((f) => { const u = f.userData, t = still ? 0 : clock; if (u.out) return; const a = t * u.sp + u.ph; f.position.set(u.cx + u.amp * Math.sin(a), -0.3 + Math.sin(t * 2 + u.ph) * 0.05, u.z); u.body.rotation.y = Math.cos(a) >= 0 ? 0 : Math.PI; u.body.rotation.z = Math.sin(t * 7 + u.ph) * 0.07; });
  if (!still) {
    W.mist.forEach((c) => { c.m.position.x = c.x + Math.sin(clock * 0.12 + c.ph) * 0.6; });
    if (W.beam && W.beam.visible) W.beam.rotation.y = clock * 1.1;
    if (W.snow) { const a = W.snow.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * (0.7 + (i % 5) * 0.12); if (y < 0) y += 13; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(clock * 0.8 + i) * dt * 0.25); } a.needsUpdate = true; }
    if (W.ring) {
      W.ring.children[3].rotation.y = clock * 0.03; W.twinkle.forEach((p, i) => { p.material.opacity = 0.55 + 0.45 * Math.sin(clock * 1.7 + i * 3.1); });
      const k = (clock % 7) / 0.9; W.meteor.material.opacity = k < 1 ? Math.sin(k * Math.PI) : 0; W.meteor.position.set(20 - 27 * k, 9 - 14.5 * k, -31);
    }
    if (W.rocket && W.rocket.userData.flame.visible) W.rocket.userData.flame.scale.y = 0.85 + 0.3 * Math.abs(Math.sin(clock * 19));
    if (W.stage && W.stage.visible) { const { rb, candy, hop } = W.stage.userData; if (hop) rb.position.y = moonY(rb.position.x, rb.position.z) + Math.abs(Math.sin(clock * 4)) * 0.6; if (candy.visible) candy.rotation.y = Math.sin(clock * 1.5) * 0.5; }
    if (W.boats) W.boats.forEach((b, i) => { b.rotation.z = Math.sin(clock * 0.9 + i * 2) * 0.05; b.position.y = -0.42 + Math.sin(clock * 1.1 + i) * 0.05; });
    if (W.track && W.track.visible && W.run) W.dashes.forEach((d) => { d.position.z += dt * 7 * W.run; if (d.position.z > 2.8) d.position.z -= 6.4; });
    W.peaches.forEach((p, i) => { p.rotation.z = Math.sin(clock * 1.3 + i * 2) * 0.06; });
  }
  for (let i = W.parts.length - 1; i >= 0; i--) {
    const p = W.parts[i]; p.life -= dt; p.v.y -= 7 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += p.spin * dt; p.m.rotation.z += p.spin * 0.7 * dt;
    p.m.material.opacity = Math.max(0, Math.min(1, p.life * 2));
    if (p.life <= 0) { scene.remove(p.m); p.m.material.dispose(); W.parts.splice(i, 1); }
  }
  if (!parent.isOpen()) renderer.render(scene, camera);   // 家长面板盖住整个屏幕，后面的小岛不用画
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 自动试玩用的小钩子，只在地址带 ?t=1 时打开
if (location.search.includes('t=1')) {
  window.__t = { glyph, letterRow, light: (n) => goLight(n), story: () => goStory(), game: () => (gameInfo ? gameInfo() : null), enter: (i) => enter(i), wear: (ids, turn) => { state.pal.gear = ids; refreshPal(); if (turn !== undefined) pal.root.rotation.y = turn; }, shift: (days) => { state.clockShift = days * DAY; }, due: () => dueItems(), state, KEYS, TONES, homeOf, gradeOf, today, needRest, ask, drillList, warmItems, clipOf, ensurePack, drill: (keys) => goDrill(keys), warm: () => goWarm(), record, askBlend, FILES, ALIAS, SAME, panel: () => parent.open(), trace: () => { if (!tracing) return null; const r = tracing.cv.getBoundingClientRect(), k = r.width / tracing.cv.width; return { ch: tracing.ch, head: tracing.head, gold: tracing.gold, pts: tracing.pts.filter((_, i) => i % 3 === 0 || i === tracing.pts.length - 1).map((p) => [r.left + p[0] * k, r.top + p[1] * k]) }; }, where: () => pickTargets.map((t) => { if (!t.el) return { id: t.id, ...toScreen(t.at()) }; const r = t.el.getBoundingClientRect(); return { id: t.id, x: r.left + r.width / 2, y: r.top + r.height / 2, el: true }; }), waiting: () => !!pickResolve, cur: () => state.current, correct: () => state.correct, bufs: () => Object.values(buffers).filter(Boolean).length + '/' + PACKS.base.length + ' ' + (ac && ac.state) };
}
