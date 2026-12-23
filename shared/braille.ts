/**
 * Uncontracted (letter-by-letter) English braille, following UEB symbols.
 * A cell is a list of raised dots, numbered 1-3 down the left column and 4-6 down the right.
 * Contracted braille and Hindi (Bharati) braille are NOT supported; `unsupportedChars` says so up front.
 */
export type Cell = readonly number[];

const d = (s: string): Cell => [...s].map(Number);
const LETTERS: Record<string, Cell> = Object.fromEntries(
  ("a1 b12 c14 d145 e15 f124 g1245 h125 i24 j245 k13 l123 m134 n1345 o135 p1234 q12345 r1235 s234 t2345 " +
    "u136 v1236 w2456 x1346 y13456 z1356").split(" ").map((t) => [t[0], d(t.slice(1))]),
);
const PUNCT: Record<string, Cell[]> = {
  ".": [d("256")], ",": [d("2")], ";": [d("23")], ":": [d("25")], "?": [d("236")], "!": [d("235")],
  "'": [d("3")], "-": [d("36")], "(": [d("5"), d("126")], ")": [d("5"), d("345")],
  "/": [d("456"), d("34")], "&": [d("4"), d("12346")], "%": [d("46"), d("356")],
  "+": [d("5"), d("235")], "=": [d("5"), d("2356")],
};
const SPACE: Cell = [];
const CAPITAL = d("6"), NUMBER = d("3456"), GRADE1 = d("56"), OPEN_QUOTE = d("236"), CLOSE_QUOTE = d("356");

/** Fold accents, curly quotes and long dashes to characters we can write. */
export function simplify(text: string): string {
  return text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim();
}

export function unsupportedChars(text: string): string[] {
  return [...new Set([...simplify(text)].filter((c) => !/[a-z0-9 "]/i.test(c) && !PUNCT[c]))];
}

export function toBraille(text: string): Cell[] {
  const s = simplify(text);
  const out: Cell[] = [];
  let numeric = false, quoteOpen = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (/[0-9]/.test(c)) {
      if (!numeric) out.push(NUMBER);
      numeric = true;
      out.push(LETTERS["jabcdefghi"[Number(c)]]);
      continue;
    }
    if (numeric && (c === "." || c === ",") && /[0-9]/.test(s[i + 1] ?? "")) { out.push(...PUNCT[c]); continue; }
    if (/[a-z]/i.test(c)) {
      const word = /^[A-Z]+/.exec(s.slice(i))?.[0] ?? "";
      const startsWord = !/[a-z]/i.test(s[i - 1] ?? "");
      const wholeWordCaps = startsWord && word.length > 1 && !/[a-z]/.test(s[i + word.length] ?? "");
      if (numeric && /[a-j]/.test(c)) out.push(GRADE1); // otherwise "2a" would read as "21"
      numeric = false;
      if (wholeWordCaps) {
        out.push(CAPITAL, CAPITAL, ...[...word].map((l) => LETTERS[l.toLowerCase()]));
        i += word.length - 1;
        continue;
      }
      if (/[A-Z]/.test(c)) out.push(CAPITAL);
      out.push(LETTERS[c.toLowerCase()]);
      continue;
    }
    numeric = false;
    if (c === " ") out.push(SPACE);
    else if (c === '"') { out.push(quoteOpen ? CLOSE_QUOTE : OPEN_QUOTE); quoteOpen = !quoteOpen; }
    else if (PUNCT[c]) out.push(...PUNCT[c]);
  }
  return out;
}

/** Break into lines of at most `width` cells, at spaces. Later lines start with `indent` blank cells. */
export function wrapBraille(text: string, width: number, indent = 2): Cell[][] {
  const lines: Cell[][] = [];
  let line: Cell[] = [];
  const blank = () => Array<Cell>(indent).fill(SPACE);
  for (const word of simplify(text).split(" ").map(toBraille)) {
    let w = word;
    if (line.some((c) => c.length) && line.length + 1 + w.length > width) { lines.push(line); line = blank(); }
    else if (line.some((c) => c.length)) line.push(SPACE);
    while (line.length + w.length > width) { const n = width - line.length; lines.push([...line, ...w.slice(0, n)]); w = w.slice(n); line = blank(); }
    line.push(...w);
  }
  lines.push(line);
  return lines;
}

/** Unicode braille, handy for tests and debugging. */
export const toUnicode = (cells: readonly Cell[]) =>
  cells.map((c) => String.fromCharCode(0x2800 + c.reduce((s, dot) => s + (1 << (dot - 1)), 0))).join("");

const cellKey = (cell: Cell) => [...cell].sort((a, b) => a - b).join("");
/**
 * North American Braille ASCII: the character a .brf file uses for each cell. It looks like print
 * but isn't: a full stop (dots 256) is written "4", a comma (dot 2) is "1".
 */
const ASCII_BRAILLE = new Map<string, string>(
  ("a1 b12 c14 d145 e15 f124 g1245 h125 i24 j245 k13 l123 m134 n1345 o135 p1234 q12345 r1235 s234 t2345 " +
    "u136 v1236 w2456 x1346 y13456 z1356 0356 12 223 325 4256 526 6235 72356 8236 935 !2346 \"5 #3456 $1246 " +
    "%146 &12346 '3 (12356 )23456 *16 +346 ,6 -36 .46 /34 :156 ;56 <126 =123456 >345 ?1456 @4 [246 \\1256 ]12456 ^45 _456")
    .split(" ").map((t) => [t.slice(1), t[0]]),
);

/** Encode simplified English as six-dot ASCII Braille cells for a .brf file. */
export function toBrf(text: string): string {
  return toBraille(simplify(text).toLowerCase()).map((cell) => ASCII_BRAILLE.get(cellKey(cell)) ?? " ").join("");
}

export function brfLines(text: string, width = 40): string[] {
  return wrapBraille(simplify(text).toLowerCase(), width).map((line) =>
    line.map((cell) => ASCII_BRAILLE.get(cellKey(cell)) ?? " ").join(""),
  );
}

export function brfBlocker(lesson: { title: string; parts: readonly { name: string }[] }): string | null {
  if (lesson.parts.length > 8) return "A one-sheet Braille diagram supports up to 8 parts. Remove extra parts or split the lesson.";
  const unsupported = unsupportedChars([lesson.title, ...lesson.parts.map((p) => p.name)].join(" "));
  return unsupported.length ? `BRF currently supports English only. It can't write: ${unsupported.slice(0, 6).join(" ")}` : null;
}

/** A single-page BRF: distinct Braille letters map the outlined regions to a short key. */
export function lessonToBrf(lesson: { title: string; width: number; height: number; parts: readonly { name: string; info: string; points: readonly (readonly [number, number])[] }[] }): string {
  const ymax = 100 * lesson.height / lesson.width;
  const cols = 24, rows = Math.max(5, Math.min(10, Math.round(cols * ymax / 100)));
  const inside = (x: number, y: number, points: readonly (readonly [number, number])[]) => {
    let hit = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const cells = Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) => {
    const x = (col + 0.5) * 100 / cols, y = (row + 0.5) * ymax / rows;
    // Later parts sit on top, so look from the end. Otherwise a cell wall hides everything inside it.
    for (let i = lesson.parts.length - 1; i >= 0; i--) if (inside(x, y, lesson.parts[i].points)) return "abcdefgh"[i];
    return " ";
  }));
  // A part too small to catch any cell still gets one, so no letter in the key is missing from the map.
  lesson.parts.forEach((part, i) => {
    const letter = "abcdefgh"[i];
    if (cells.some((row) => row.includes(letter))) return;
    const mean = (axis: 0 | 1) => part.points.reduce((sum, p) => sum + p[axis], 0) / part.points.length;
    const at = (value: number, size: number, count: number) => Math.min(count - 1, Math.max(0, Math.floor((value / size) * count)));
    cells[at(mean(1), ymax, rows)][at(mean(0), 100, cols)] = letter;
  });
  const map = cells.map((row) => row.join(""));
  const heading = brfLines(lesson.title);
  const description = brfLines("Braille letters mark each part.");
  const key = lesson.parts.flatMap((part, index) => brfLines(`${"abcdefgh"[index]} ${part.name.slice(0, 35)}`));
  return `${heading.join("\n")}\n${description.join("\n")}\n${map.join("\n")}\n\n${key.join("\n")}\n`;
}

/**
 * Two-letter labels for the diagram, taken from the part's own name ("Left ventricle" -> "lv").
 * Tactile-graphics practice wants at least one letter with dot 3 or 6, so the label can't be
 * mistaken for one sitting higher or lower on the page.
 */
export function labelSymbols(names: readonly string[]): string[] {
  const used = new Set<string>();
  const ok = (s: string) => /^[a-z]{2}$/.test(s) && !used.has(s) && [...s].some((c) => LETTERS[c].includes(3) || LETTERS[c].includes(6));
  return names.map((name) => {
    const words = simplify(name).toLowerCase().replace(/[^a-z ]/g, "").split(" ").filter(Boolean);
    const all = words.join("");
    const options = [
      ...(words.length > 1 ? [words[0][0] + words[words.length - 1][0]] : []),
      ...[...all.slice(1)].map((c) => all[0] + c),
      ...[..."klmnopqrstuvxyz"].flatMap((a) => [...(all[0] ?? "x")].map((f) => f + a)),
      ...[..."klmnopqrstuvxyz"].flatMap((a) => [..."abcdefghijklmnopqrstuvwxyz"].map((b) => a + b)),
    ];
    const pick = options.find(ok)!;
    used.add(pick);
    return pick;
  });
}
