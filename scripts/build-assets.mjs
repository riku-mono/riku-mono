// assets/ の SVG を作る（ヘッダー 2 種・リンクのカード 3 種 × 2 サイズと、それぞれの止め絵）
//   node scripts/build-assets.mjs
// tiles.json は名刺の表のタイルの並び（[行][列]）。k = 図形、rot = 角度、c = 図形の色、b = 地の色
import { readFileSync, writeFileSync } from 'node:fs';
const TILES = JSON.parse(readFileSync(new URL('./tiles.json', import.meta.url), 'utf8'));
// 画像として埋め込んだ SVG の中では prefers-reduced-motion が効かないので、止め絵を別に出して <picture> で選ばせる
const out = (name, s) => {
  writeFileSync(new URL(`../assets/${name}.svg`, import.meta.url), s);
  writeFileSync(new URL(`../assets/${name}-still.svg`, import.meta.url), s.replace(/<animateTransform[^>]*>/g, ''));
};
const PATHS = {
  quarter: 'M0 100V0A100 100 0 0 1 100 100Z',
  half: 'M0 100A50 50 0 0 1 100 100Z',
  circle: 'M5 50A45 45 0 1 1 95 50A45 45 0 1 1 5 50Z',
  tri: 'M0 100H100L0 0Z',
  square: 'M0 0H100V100H0Z',
};
const [AMBER, CORAL, TEAL, BLUE, INK] = [0, 1, 2, 3, 4];
const COLORS = `.c0{fill:#fbbf24;stroke:#fbbf24}.c1{fill:#fb5c47;stroke:#fb5c47}.c2{fill:#20888b;stroke:#20888b}.c3{fill:#60a5fa;stroke:#60a5fa}.c4{fill:#1e1e1e;stroke:#1e1e1e}path{stroke-width:0;stroke-linejoin:round}.g{stroke-width:3}.e{stroke-width:2}.w{stroke-width:4}.dot{fill:#d1d1d1}@media(prefers-color-scheme:dark){.c2{fill:#57a2a0;stroke:#57a2a0}.c4{fill:#fcf2e6;stroke:#fcf2e6}.dot{fill:#3a3d42}}`;

// 文字の設計図。# = 四角 / 丸い角 ( ) { } = 左上・右上・左下・右下 / 斜め の直角の位置 a = 左下 b = 左上 c = 右上 d = 右下
const GLYPH = {
  '#': ['square', 0], ')': ['quarter', 0], '}': ['quarter', 90], '{': ['quarter', 180], '(': ['quarter', 270],
  a: ['tri', 0], b: ['tri', 90], c: ['tri', 180], d: ['tri', 270],
};
const FONT = {
  R: ['##)', '#.#', '##}', '#.)'],
  I: ['#', '#', '#', '#'],
  K: ['#.#', '##}', '##)', '#.#'],
  U: ['#.#', '#.#', '#.#', '{#}'],
  '-': ['..', '..', '##', '..'],
  M: ['#a.d#', '#c#b#', '#...#', '#...#'],
  O: ['(#)', '#.#', '#.#', '{#}'],
  N: ['#a.#', '##a#', '#c##', '#.c#'],
};
const LETTER_COLORS = { RIKU: [CORAL, INK, TEAL, BLUE], '-': [AMBER], MONO: [INK, CORAL, TEAL, BLUE] };

function layout(words, x, y, cells) {
  for (const word of words)
    [...word].forEach((ch, i) => {
      FONT[ch].forEach((line, r) =>
        [...line].forEach((g, c) => g !== '.' && cells.set(`${x + c},${y + r}`, { g: GLYPH[g], color: LETTER_COLORS[word][i] }))
      );
      x += FONT[ch][0].length + 1;
    });
}

// CSS の無限アニメーションは止まって見える間も描画し続ける（メインスレッドの約 2 割）。
// SMIL なら動く瞬間だけ描画されるので、短い動きを begin で繰り返す
const EASE = '.22 1 .36 1';
const anim = (type, values, keyTimes, dur, begin, extra = '') =>
  `<animateTransform attributeName="transform" type="${type}" values="${values.join(';')}" keyTimes="${keyTimes}" calcMode="spline" keySplines="${Array(values.length - 1).fill(EASE).join(';')}" dur="${dur}s" begin="${begin}"${extra}/>`;

// 文字 → タイル → 文字の 1 往復（秒）。FALL はタイルが縮み始める時刻
const [CYCLE, BURST, RISE, FALL] = [12, 2.88, 0.84, 1.92];
const TIMES = `0;${(RISE / BURST).toFixed(4)};${(FALL / BURST).toFixed(4)};1`;

function hero(name, cols, rows, place, stagger) {
  const letters = new Map();
  place(letters);
  // 文字は下の層に置き、タイルがその上で伸び縮みする。文字の継ぎ目を埋める stroke は、伸びたタイルに隠れる
  let dots = '', base = '', tiles = '';
  for (let c = 0; c < cols; c++) {
    // 開いた瞬間は全列がタイルで埋まっているよう、最初の 1 回は途中から始める
    let first = true;
    const move = (type, values) => {
      const id = first ? ` id="c${c}"` : '';
      first = false;
      return anim(type, values, TIMES, BURST, `${(c * stagger - FALL).toFixed(2)}s;c${c}.end+${(CYCLE - BURST).toFixed(2)}s`, id);
    };
    // 1 より少し大きくして、隣のタイルとの間に地の色が透けないようにする
    const grow = (inner) => `<g transform="translate(50 50)"><g transform="scale(0)">${move('scale', [0, 1.012, 1.012, 0])}<g transform="translate(-50 -50)">${inner}</g></g></g>`;
    for (let r = 0; r < rows; r++) {
      const t = TILES[r % TILES.length][c % TILES[0].length];
      const l = letters.get(`${c},${r}`);
      const at = `transform="translate(${c * 100} ${r * 100})"`;
      if (!l) {
        dots += `<circle class="dot" cx="${c * 100 + 50}" cy="${r * 100 + 50}" r="7"/>`;
        tiles += `<g ${at}>${grow(`<path class="c${t.b}" d="${PATHS.square}"/><path class="e c${t.c}" transform="rotate(${t.rot} 50 50)" d="${PATHS[t.k]}"/>`)}</g>`;
        continue;
      }
      const [k, rot] = l.g;
      const ground = t.b === l.color ? (t.c === l.color ? AMBER : t.c) : t.b;
      base += `<g ${at}><path class="g c${l.color}" transform="rotate(${rot} 50 50)" d="${PATHS[k]}"/></g>`;
      if (k === 'square') {
        const shape = t.k === 'square' ? 'circle' : t.k;
        tiles += `<g ${at}>${grow(`<path class="c${l.color}" d="${PATHS.square}"/><path class="e c${ground}" d="${PATHS[shape]}"/>`)}</g>`;
      } else {
        // 回る図形は入れ子の svg で切り抜き、隣のマスへはみ出させない
        const turn = move('rotate', [0, 180, 180, 360].map((a) => `${rot + a} 50 50`));
        tiles += `<g ${at}>${grow(`<path class="c${ground}" d="${PATHS.square}"/>`)}<svg width="100" height="100"><path class="c${l.color}" transform="rotate(${rot} 50 50)" d="${PATHS[k]}">${turn}</path></svg></g>`;
      }
    }
  }
  // Safari は端数の幅で画像を内側に縮めるので、縦横比を固定せず枠いっぱいに描く
  out(name, `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * 32}" height="${rows * 32}" viewBox="0 0 ${cols * 100} ${rows * 100}" preserveAspectRatio="none"><style>${COLORS}</style>${dots}${base}${tiles}</svg>\n`);
}
hero('hero-wide', 37, 8, (m) => { layout(['RIKU'], 1, 2, m); layout(['-'], 15, 2, m); layout(['MONO'], 18, 2, m); }, 0.03);
hero('hero-narrow', 20, 13, (m) => { layout(['RIKU'], 1, 2, m); layout(['-'], 15, 2, m); layout(['MONO'], 1, 7, m); }, 0.05);

// ---- リンクのカード
const CARDS = [
  { id: 'blog', label: 'Blog', tiles: [['quarter', 0, CORAL, AMBER], ['circle', 0, TEAL, CORAL], ['tri', 90, AMBER, TEAL], ['quarter', 180, TEAL, AMBER]] },
  { id: 'works', label: 'Works', tiles: [['half', 0, INK, AMBER], ['quarter', 90, BLUE, INK], ['quarter', 270, AMBER, BLUE], ['tri', 0, INK, AMBER]] },
  { id: 'tools', label: 'Tools', tiles: [['tri', 180, BLUE, TEAL], ['quarter', 270, CORAL, BLUE], ['circle', 0, TEAL, CORAL], ['half', 180, CORAL, TEAL]] },
];
function card({ id, label, tiles }, n, narrow) {
  // 1 枚ずつ順に 90° 回る。カードごとにずらして同時に動かさない
  const [STEP, TURN] = [4, 0.8];
  const grounds = tiles.map(([, , , b], i) => `<path class="g c${b}" transform="translate(${(i % 2) * 100} ${Math.floor(i / 2) * 100})" d="${PATHS.square}"/>`).join('');
  const shapes = tiles.map(([k, rot, c], i) => {
    const turns = [0, 1, 2, 3].map((q) => {
      const wait = `t${i}${(q + 3) % 4}.end+${STEP - TURN}s`;
      const begin = q ? wait : `${(n * 0.6 + i * 0.15 + 2).toFixed(2)}s;${wait}`;
      return anim('rotate', [`${q * 90} 50 50`, `${(q + 1) * 90} 50 50`], '0;1', TURN, begin, ` fill="freeze" id="t${i}${q}"`);
    }).join('');
    // 図形を下地の stroke（外へ 1.5）より広い 2 だけ太らせ、マスの境目に地の色の細い線を出さない
    return `<svg x="${(i % 2) * 100 - 2}" y="${Math.floor(i / 2) * 100 - 2}" width="104" height="104" viewBox="-2 -2 104 104"><g transform="rotate(${rot} 50 50)"><path class="w c${c}" d="${PATHS[k]}">${turns}</path></g></svg>`;
  }).join('');
  const art = `<svg width="200" height="200">${grounds}${shapes}</svg>`;
  const [w, h, s, tx, ty, anchor, fs] = narrow ? [96, 134, 0.48, 48, 120, 'middle', 15] : [270, 80, 0.4, 100, 47, 'start', 18];
  // 3 枚で行の幅をちょうど埋める。隙間は画像の中に持たせる（文字の空白だと幅が決まらず、右端が揃わない）
  const gap = narrow ? 2 : 4;
  const slot = w + gap * 2;
  const arrow = narrow ? '' : `<path class="a" d="M236 34l6 6-6 6"/>`;
  out(`link-${id}${narrow ? '-narrow' : ''}`, `<svg xmlns="http://www.w3.org/2000/svg" width="${slot}" height="${h}" viewBox="${-gap * n} 0 ${slot} ${h}"><style>${COLORS}
.f{fill:#fff}.b{fill:none;stroke:#1f2328;stroke-opacity:.15}.x{fill:#1f2328;font:600 ${fs}px -apple-system,BlinkMacSystemFont,"Hiragino Sans",Meiryo,sans-serif}.a{fill:none;stroke:#59636e;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
@media(prefers-color-scheme:dark){.f{fill:#0d1117}.b{stroke:#f0f6fc;stroke-opacity:.2}.x{fill:#f0f6fc}.a{stroke:#9198a1}}
</style><defs><clipPath id="r"><rect width="${w}" height="${h}" rx="6"/></clipPath></defs><rect class="f" x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="6"/><g clip-path="url(#r)"><g transform="scale(${s})">${art}</g></g><rect class="b" x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="6"/><text class="x" x="${tx}" y="${ty}" text-anchor="${anchor}">${label}</text>${arrow}</svg>\n`);
}
CARDS.forEach((c, n) => { card(c, n, false); card(c, n, true); });
