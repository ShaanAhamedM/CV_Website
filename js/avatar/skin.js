/**
 * Block Shaan's skin: a classic 64x64 block-character skin, painted pixel by
 * pixel in code from a reference photo. The same canvas textures the 3D model,
 * draws the loading screen and is what visitors download.
 *
 * Layout (classic 64x64): each part is a box (w x h x d) unwrapped at (u, v):
 *   top (u+d, v)  bottom (u+d+w, v)
 *   right (u, v+d)  front (u+d, v+d)  left (u+d+w, v+d)  back (u+2d+w, v+d)
 * "right" is the character's right side (-x), "left" is +x.
 */

export const SIZE = 64;

export const PARTS = {
  head: { u: 0, v: 0, w: 8, h: 8, d: 8 },
  hat: { u: 32, v: 0, w: 8, h: 8, d: 8 },
  body: { u: 16, v: 16, w: 8, h: 12, d: 4 },
  jacket: { u: 16, v: 32, w: 8, h: 12, d: 4 },
  rArm: { u: 40, v: 16, w: 4, h: 12, d: 4 },
  rSleeve: { u: 40, v: 32, w: 4, h: 12, d: 4 },
  lArm: { u: 32, v: 48, w: 4, h: 12, d: 4 },
  lSleeve: { u: 48, v: 48, w: 4, h: 12, d: 4 },
  rLeg: { u: 0, v: 16, w: 4, h: 12, d: 4 },
  rPants: { u: 0, v: 32, w: 4, h: 12, d: 4 },
  lLeg: { u: 16, v: 48, w: 4, h: 12, d: 4 },
  lPants: { u: 0, v: 48, w: 4, h: 12, d: 4 },
};

export function regions({ u, v, w, h, d }) {
  return {
    top: [u + d, v, w, d],
    bottom: [u + d + w, v, w, d],
    right: [u, v + d, d, h],
    front: [u + d, v + d, w, h],
    left: [u + d + w, v + d, d, h],
    back: [u + 2 * d + w, v + d, w, h],
  };
}

/** Exact colour of the glasses frames: the 3D model renders these pixels as metal. */
export const FRAME = "#cfcac2";

const SKIN = {
  s: { c: "#8a5a3c", j: 0.035 }, // skin
  d: { c: "#75492f", j: 0.03 }, // skin shade
  n: { c: "#7d4f33", j: 0 }, // nose shade
  H: { c: "#18110e", j: 0.05 }, // hair
  h: { c: "#2c211c", j: 0.04 }, // hair highlight
  b: { c: "#1d1411", j: 0 }, // brow
  w: { c: "#f2efe9", j: 0 }, // eye white
  p: { c: "#2b1a13", j: 0 }, // pupil
  m: { c: "#33231a", j: 0.03 }, // moustache
  t: { c: "#f3efe6", j: 0 }, // teeth
  l: { c: "#6a3a2a", j: 0 }, // lip / mouth corner
  F: { c: FRAME, j: 0 }, // glasses frame
  ".": null,
};

/* --- seeded randomness so every visitor sees the same pixels --- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function jitter(hex, amt, rand) {
  if (!amt) return hex;
  const k = 1 + (rand() - 0.5) * 2 * amt;
  const [r, g, b] = hexToRgb(hex).map((x) => Math.max(0, Math.min(255, Math.round(x * k))));
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

class Painter {
  constructor(seed = 7) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext("2d");
    this.rand = rng(seed);
  }
  px(x, y, entry) {
    if (!entry) return;
    this.ctx.fillStyle = jitter(entry.c, entry.j, this.rand);
    this.ctx.fillRect(x, y, 1, 1);
  }
  /** Paint a face from a grid of legend characters. */
  grid(part, face, rows, legend) {
    const [x0, y0, w, h] = regions(part)[face];
    for (let r = 0; r < h; r++) {
      const row = rows[Math.min(r, rows.length - 1)];
      for (let c = 0; c < w; c++) {
        const ch = row[Math.min(c, row.length - 1)];
        this.px(x0 + c, y0 + r, legend[ch]);
      }
    }
  }
  /** Fill every pixel of one face with a legend entry. */
  fill(part, face, entry) {
    const [x0, y0, w, h] = regions(part)[face];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) this.px(x0 + c, y0 + r, entry);
  }
  /**
   * Paint both side faces from rows written front-to-back (index 0 = nearest
   * the face), mirroring correctly for the right (-x) and left (+x) sides.
   */
  sides(part, rows, legend) {
    const R = regions(part);
    const d = part.d;
    for (const side of ["right", "left"]) {
      const [x0, y0, , h] = R[side];
      for (let r = 0; r < h; r++) {
        const row = rows[Math.min(r, rows.length - 1)];
        for (let k = 0; k < d; k++) {
          const col = side === "right" ? d - 1 - k : k;
          this.px(x0 + col, y0 + r, legend[row[Math.min(k, row.length - 1)]]);
        }
      }
    }
  }
  /** Same rows on front, back and both sides (limbs). */
  around(part, rows, legend) {
    for (const f of ["front", "back", "right", "left"]) this.grid(part, f, rows, legend);
  }
}

/* ---------------------------------------------------------------- head -- */
function paintHead(P) {
  const L = SKIN;
  P.grid(PARTS.head, "top", ["HHHHHHHH", "HHhHHHHH", "HhhHHHHH", "HHHHHHHH", "HHHHHhHH", "HHHHHHHH", "HHHHHHHH", "HHHHHHHH"], L);
  P.fill(PARTS.head, "bottom", L.d);
  P.grid(
    PARTS.head,
    "front",
    [
      "HHHHHHHH",
      "HHHhhHHH",
      "HsssshHH",
      "HbbssbbH",
      "swpsspws",
      "sssnnsss",
      "ssmmmmss",
      "slttttls",
    ],
    L
  );
  // front -> back
  P.sides(
    PARTS.head,
    ["HHHHHHHH", "HHHHHHHH", "HHHHHHHH", "ssHHHHHH", "ssHsdHHH", "ssssdsHH", "sssssssH", "dddddddd"],
    L
  );
  P.grid(PARTS.head, "back", ["HHHHHHHH", "HHhHHHHH", "HHHHHhHH", "HHHHHHHH", "HHHHHHHH", "HHHHHHHH", "sHHHHHHs", "dssssssd"], L);

  // second layer: hair volume + glasses
  P.grid(PARTS.hat, "top", [".HHHHHH.", "HHHhhHHH", "HHhhHHHH", "HHHHHHHH", "HHHHHhHH", "HHHHHHHH", "HHHHHHHH", ".HHHHHH."], L);
  P.grid(
    PARTS.hat,
    "front",
    [".HHHHHH.", "....hHH.", "........", ".FF..FF.", "F..FF..F", ".FF..FF.", "........", "........"],
    L
  );
  P.sides(PARTS.hat, ["HHHHHHHH", "HHHHHHHH", "..HHHHHH", "...HHHHH", "FFFF....", "........", "........", "........"], L);
  P.grid(PARTS.hat, "back", ["HHHHHHHH", "HHHHHHHH", "HHhHHHHH", "HHHHHHHH", ".HHHHHH.", "........", "........", "........"], L);
}

/* ------------------------------------------------------------- outfits -- */

const CASUAL = {
  id: "casual",
  name: "Camp shirt",
  note: "The embroidered one from the photo.",
  paint(P) {
    const L = {
      ...SKIN,
      c: { c: "#eee6d4", j: 0.025 },
      k: { c: "#d9cfb9", j: 0.02 },
      e: { c: "#e3d9c3", j: 0.015 },
      E: { c: "#f5efe2", j: 0.01 },
      o: { c: "#cbbfa4", j: 0 },
      p: { c: "#e4dbc6", j: 0.01 },
      P: { c: "#2d3341", j: 0.03 }, // trousers
      Q: { c: "#252a36", j: 0.02 },
      W: { c: "#eceae4", j: 0.015 }, // sneaker
      X: { c: "#b9b3a7", j: 0.02 }, // sole
      Y: { c: "#c9c3b8", j: 0 }, // laces
    };
    // body front: open camp collar, placket, embroidered leaves
    P.grid(
      PARTS.body,
      "front",
      [
        "ccsssscc",
        "cEcsscEc",
        "ecckoceE",
        "cEccpcEc",
        "ceccpcec",
        "eEccocEe",
        "ceccpcec",
        "cEccpcEc",
        "ceccpcec",
        "ecccocce",
        "cEccpcEc",
        "kkkkkkkk",
      ],
      L
    );
    P.grid(PARTS.body, "back", ["cccccccc", "cccccccc", "kkkkkkkk", "cccccccc", "ccEccEcc", "cccccccc", "cccccccc", "cceccecc", "cccccccc", "cccccccc", "cccccccc", "kkkkkkkk"], L);
    P.sides(PARTS.body, ["cccc", "cccc", "cccc", "cccc", "cccc", "cccc", "cccc", "cccc", "cccc", "cccc", "cccc", "kkkk"], L);
    P.grid(PARTS.body, "top", ["cccccccc", "cccssccc", "cccssccc", "cccccccc"], L);
    P.fill(PARTS.body, "bottom", L.k);
    // second layer: collar ring, collar points, untucked hem
    P.grid(PARTS.jacket, "top", [".EEEEEE.", ".E....E.", ".E....E.", "........"], L);
    P.grid(PARTS.jacket, "front", [".EE..EE.", "..E..E..", "........", "........", "........", "........", "........", "........", "........", "........", "........", "kkkkkkkk"], L);
    P.grid(PARTS.jacket, "back", [".EEEEEE.", "........", "........", "........", "........", "........", "........", "........", "........", "........", "........", "kkkkkkkk"], L);
    P.sides(PARTS.jacket, ["....", "....", "....", "....", "....", "....", "....", "....", "....", "....", "....", "kkkk"], L);

    // arms: short sleeves to just above the elbow
    const arm = ["cccc", "cEcc", "ccec", "cccc", "kkkk", "ssss", "ssss", "ssss", "ssss", "ssss", "ssss", "dssd"];
    for (const a of [PARTS.rArm, PARTS.lArm]) {
      P.around(a, arm, L);
      P.fill(a, "top", L.c);
      P.fill(a, "bottom", L.d);
    }
    const sleeve = ["cccc", "cEcc", "ccec", "cccc", "kkkk", "....", "....", "....", "....", "....", "....", "...."];
    for (const s of [PARTS.rSleeve, PARTS.lSleeve]) {
      P.around(s, sleeve, L);
      P.fill(s, "top", L.c);
    }
    // legs: charcoal chinos, white sneakers
    const leg = ["PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "QQQQ", "WWWW", "XXXX"];
    for (const g of [PARTS.rLeg, PARTS.lLeg]) {
      P.around(g, leg, L);
      P.grid(g, "front", [...leg.slice(0, 10), "WYYW", "XXXX"], L);
      P.fill(g, "top", L.P);
      P.fill(g, "bottom", L.X);
    }
    for (const g of [PARTS.rPants, PARTS.lPants]) {
      P.grid(g, "front", ["....", "....", "....", "....", "....", "....", "....", "....", "....", "....", "....", "XXXX"], L);
    }
  },
};

const FORMAL = {
  id: "formal",
  name: "Interview suit",
  note: "Straight off the résumé photo.",
  paint(P) {
    const L = {
      ...SKIN,
      j: { c: "#1d1d22", j: 0.03 },
      J: { c: "#151519", j: 0.02 },
      a: { c: "#2c2c34", j: 0.01 }, // lapel satin
      w: { c: "#f4f4f1", j: 0.01 },
      x: { c: "#dcdcd8", j: 0 },
      o: { c: "#3a3a42", j: 0 },
      P: { c: "#17171b", j: 0.03 },
      S: { c: "#0f0f11", j: 0.02 },
      X: { c: "#2a2a2d", j: 0 },
      Z: { c: "#3d3d44", j: 0 }, // shoe shine
    };
    P.grid(
      PARTS.body,
      "front",
      ["jwwsswwj", "jawwwwaj", "jjawwajj", "jjawwajj", "jjjaajjj", "jjjjjjwj", "jjjjjjjj", "jjjjojjj", "jjjjjjjj", "jjjjojjj", "jjjjjjjj", "JJJJJJJJ"],
      L
    );
    P.grid(PARTS.body, "back", ["jjjjjjjj", "jjjjjjjj", "jjjjjjjj", "jjjjjjjj", "jjjjjjjj", "jjjjjjjj", "jjjjjjjj", "jjjjjjjj", "jjjjjjjj", "jjjJjjjj", "jjjJjjjj", "JJJJJJJJ"], L);
    P.sides(PARTS.body, ["jjjj"], L);
    P.grid(PARTS.body, "top", ["jjjjjjjj", "jjjwwjjj", "jjjwwjjj", "jjjjjjjj"], L);
    P.fill(PARTS.body, "bottom", L.J);
    P.grid(PARTS.jacket, "front", ["..w..w..", ".a....a.", "..a..a..", "........", "........", "........", "........", "........", "........", "........", "........", "JJJJJJJJ"], L);
    P.grid(PARTS.jacket, "top", [".wwwwww.", "........", "........", "........"], L);
    const arm = ["jjjj", "jjjj", "jjjj", "jjjj", "jjjj", "jjjj", "jjjj", "jjjj", "JJJJ", "wwww", "ssss", "dssd"];
    for (const a of [PARTS.rArm, PARTS.lArm]) {
      P.around(a, arm, L);
      P.fill(a, "top", L.j);
      P.fill(a, "bottom", L.d);
    }
    const leg = ["PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "PPPP", "SZSS", "XXXX"];
    for (const g of [PARTS.rLeg, PARTS.lLeg]) {
      P.around(g, leg, L);
      P.fill(g, "top", L.P);
      P.fill(g, "bottom", L.X);
    }
    for (const g of [PARTS.rPants, PARTS.lPants]) {
      P.grid(g, "front", ["....", "....", "....", "....", "....", "....", "....", "....", "....", "....", "....", "SSSS"], L);
    }
  },
};

const HACKATHON = {
  id: "hackathon",
  name: "Hackathon mode",
  note: "Hour 30 of 36. Still shipping.",
  paint(P) {
    const L = {
      ...SKIN,
      g: { c: "#24272e", j: 0.03 },
      G: { c: "#1b1d23", j: 0.02 },
      y: { c: "#ff5a1f", j: 0 }, // lanyard
      B: { c: "#f2f1ec", j: 0 }, // badge
      i: { c: "#e9e5dc", j: 0 }, // drawstring
      J: { c: "#3b5b86", j: 0.04 }, // jeans
      K: { c: "#314d73", j: 0.03 },
      W: { c: "#eceae4", j: 0.015 },
      X: { c: "#b9b3a7", j: 0.02 },
    };
    P.grid(
      PARTS.body,
      "front",
      ["gGssssGg", "gGiyyiGg", "ggiyyigg", "ggiyyigg", "gggBBggg", "gggBBggg", "gggggggg", "gggggggg", "gGGGGGGg", "gGggggGg", "gGGGGGGg", "GGGGGGGG"],
      L
    );
    P.grid(PARTS.body, "back", ["gGGGGGGg", "ggGGGGgg", "gggGGggg", "gggggggg", "gggggggg", "gggggggg", "gggggggg", "gggggggg", "gggggggg", "gggggggg", "gggggggg", "GGGGGGGG"], L);
    P.sides(PARTS.body, ["gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "GGGG"], L);
    P.grid(PARTS.body, "top", ["gggggggg", "gggssggg", "gggssggg", "gggggggg"], L);
    P.fill(PARTS.body, "bottom", L.G);
    // hood bunched on the back, badge that sticks out, ribbed hem
    P.grid(PARTS.jacket, "top", [".GGGGGG.", ".G....G.", "........", "........"], L);
    P.grid(PARTS.jacket, "back", [".GGGGGG.", ".GggggG.", "..GGGG..", "........", "........", "........", "........", "........", "........", "........", "........", "GGGGGGGG"], L);
    P.grid(PARTS.jacket, "front", ["........", "........", "........", "........", "...yy...", "...BB...", "........", "........", "........", "........", "........", "GGGGGGGG"], L);
    const arm = ["gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "gggg", "GGGG", "dssd"];
    for (const a of [PARTS.rArm, PARTS.lArm]) {
      P.around(a, arm, L);
      P.fill(a, "top", L.g);
      P.fill(a, "bottom", L.d);
    }
    const leg = ["JJJJ", "JJJJ", "JJKJ", "JJJJ", "JKJJ", "JJJJ", "JJJJ", "JJKJ", "JJJJ", "KKKK", "WWWW", "XXXX"];
    for (const g of [PARTS.rLeg, PARTS.lLeg]) {
      P.around(g, leg, L);
      P.fill(g, "top", L.J);
      P.fill(g, "bottom", L.X);
    }
    for (const g of [PARTS.rPants, PARTS.lPants]) {
      P.grid(g, "front", ["....", "....", "....", "....", "....", "....", "....", "....", "....", "....", "....", "XXXX"], L);
    }
  },
};

export const OUTFITS = [CASUAL, FORMAL, HACKATHON];

/** Paint a complete 64x64 skin for an outfit. Returns the canvas. */
export function paintSkin(outfitId = "casual") {
  const outfit = OUTFITS.find((o) => o.id === outfitId) || CASUAL;
  const P = new Painter(11);
  paintHead(P);
  outfit.paint(P);
  return P.canvas;
}

/**
 * The 8x8 face as hex colours (base layer with the second layer on top),
 * for the loading screen.
 */
export function faceColors(canvas) {
  const ctx = canvas.getContext("2d");
  const base = ctx.getImageData(8, 8, 8, 8).data;
  const over = ctx.getImageData(40, 8, 8, 8).data;
  const out = [];
  for (let i = 0; i < 64; i++) {
    const src = over[i * 4 + 3] > 128 ? over : base;
    const r = src[i * 4], g = src[i * 4 + 1], b = src[i * 4 + 2];
    out.push(`rgb(${r},${g},${b})`);
  }
  return out;
}
