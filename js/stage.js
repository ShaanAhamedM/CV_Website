import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { BlockAvatar } from "./avatar/avatar.js";

/*
 * One fixed, transparent WebGL canvas sits over the page. Block Shaan lives
 * in it and follows "slots": empty elements in the page (data-slot) that say
 * where he should stand, how big he is and what he is doing. When the slot in
 * view changes, he hops to the next one.
 */

const PX = 1 / 16; // one skin pixel in world units
const SLAB = 3; // platform thickness in pixels
const TAU = Math.PI * 2;

/*
 * The canvas is only as big as Block Shaan, not the whole window: each frame
 * we project a box around him (body space, in skin pixels: arms out, jumps
 * and the platform included) and render just that part of the full-window
 * view with camera.setViewOffset. Same picture, a fraction of the pixels.
 */
const BOUNDS = [];
for (const x of [-22, 22]) for (const y of [-3, 50]) for (const z of [-22, 22]) BOUNDS.push(new THREE.Vector3(x, y, z));
const _v = new THREE.Vector3();
const STEP = 64; // canvas sizes snap to this many css px, so it rarely reallocates

const QUIPS = [
  "Hey! That tickles.",
  "I'm 64 by 64 pixels of pure engineer.",
  "Rendered in real time, just for you.",
  "Every voxel placed by hand. Well, by code.",
  "Zero cloud. All local. Like my firmware.",
  "Careful, my glasses are 0.45 voxels thick.",
  "Try ↑ ↑ ↓ ↓ ← → ← → B A",
  "I also exist as a downloadable skin.",
];

export class Stage {
  constructor({ canvas, lines = {}, reduced = false }) {
    this.canvas = canvas;
    this.lines = lines;
    this.reduced = reduced;
    this.said = new Set();
    this.mouse = { x: innerWidth * 0.5, y: innerHeight * 0.4, at: -1e9, active: false };
    this.velocity = 0;
    this.time = 0;
    this.started = false;
    this.playYaw = 0.35;
    this.playVel = 0;
    this.listeners = [];

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" }));
    r.setClearColor(0x000000, 0);
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;

    const scene = (this.scene = new THREE.Scene());
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.42;
    pm.dispose();

    // full-window camera for all the maths (slots, projection, picking) ...
    this.camera = new THREE.PerspectiveCamera(18, 1, 1, 500);
    this.camera.position.set(0, 0, 60);
    // ... and a twin that renders only the window region around him
    this.rcam = this.camera.clone();
    this.view = { w: 0, h: 0, x: null, y: null, roomy: 0, hidden: false };

    scene.add(new THREE.HemisphereLight(0xfff6ea, 0x7d6c5a, 1.25));
    const key = (this.key = new THREE.DirectionalLight(0xfff0dc, 2.5));
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3;
    scene.add(key, key.target);
    const rim = (this.rim = new THREE.DirectionalLight(0xc6d8ff, 1.4));
    scene.add(rim, rim.target);

    this.anchor = new THREE.Group();
    this.figure = new THREE.Group();
    this.figure.rotation.x = 0.16; // a touch of camera elevation
    this.body = new THREE.Group();
    this.body.scale.setScalar(PX);
    this.figure.add(this.body);
    this.anchor.add(this.figure);
    this.anchor.visible = false;
    scene.add(this.anchor);

    this.avatar = new BlockAvatar();
    this.avatar.root.position.z = 2;
    this.body.add(this.avatar.root);

    this.platform = buildPlatform();
    this.body.add(this.platform.group);
    this.platformVis = 0;

    this.blob = buildBlob();
    this.body.add(this.blob);
    this.blobVis = 1;

    this.pos = { x: 0, y: 0, s: 1 };
    this.travel = null;
    this.active = null;
    this.raycaster = new THREE.Raycaster();
    this.hover = false;

    this.bubble = document.getElementById("bubble");
    this.bubbleUntil = 0;
    this.bubbleSize = null; // measured once per line, not every frame
    this.bubbleAt = "";

    this.#readSlots();
    this.#bindInput();
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  /* ------------------------------------------------------------ setup -- */

  #readSlots() {
    this.slots = [...document.querySelectorAll("[data-slot]")].map((el) => ({
      el,
      name: el.dataset.slot,
      pose: el.dataset.pose || "idle",
      yaw: ((+el.dataset.yaw || 0) * Math.PI) / 180,
      platform: el.hasAttribute("data-platform"),
      arrive: el.dataset.arrive || null,
      section: el.closest("[data-section]") || el.closest("section") || el,
    }));
  }

  #bindInput() {
    addEventListener("pointermove", (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.at = this.time;
      this.mouse.active = e.pointerType === "mouse";
    }, { passive: true });

    let down = null;
    addEventListener("pointerdown", (e) => {
      down = { x: e.clientX, y: e.clientY };
    }, { passive: true });
    addEventListener("click", (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      // ...nor clicks on an overlay (drawer scrim, menu) that happen to be over him
      if (e.target.closest("a,button,input,label,[data-no-poke],.drawer,.menu")) return;
      if (this.#hit(e.clientX, e.clientY)) this.poke();
    });

    // drag to spin in the playground
    const play = document.querySelector('[data-slot="play"]');
    if (play) {
      let drag = null;
      play.addEventListener("pointerdown", (e) => {
        drag = { x: e.clientX, id: e.pointerId };
        play.setPointerCapture(e.pointerId);
        play.classList.add("is-dragging");
      });
      play.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x;
        drag.x = e.clientX;
        this.playYaw += dx * 0.012;
        this.playVel = dx * 0.012 * 60;
      });
      const end = () => {
        drag = null;
        play.classList.remove("is-dragging");
      };
      play.addEventListener("pointerup", end);
      play.addEventListener("pointercancel", end);
      this.isDragging = () => !!drag;
    } else this.isDragging = () => false;
  }

  #hit(x, y) {
    if (!this.anchor.visible) return false;
    const ndc = new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.intersectObjects(this.avatar.meshes, false).length > 0;
  }

  resize() {
    // the window minus its scrollbar gutter: what fixed elements and slot rects
    // actually span. (body, not <html>: Chrome's html.clientWidth ignores the
    // reserved gutter while scrolling is locked.)
    this.w = document.body.clientWidth || innerWidth;
    this.h = innerHeight;
    this.camera.aspect = this.rcam.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true); // it never renders, so keep its matrices fresh ourselves
    this.view.w = this.view.h = 0; // re-fit the canvas on the next frame
    this.bubbleSize = null;
    this.wpp = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.position.z) / this.h;
  }

  /** Render only the part of the window Block Shaan occupies. */
  #render() {
    const V = this.view;
    const c = this.canvas;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    if (this.anchor.visible) {
      this.anchor.updateMatrixWorld(true);
      for (const b of BOUNDS) {
        _v.copy(b);
        this.body.localToWorld(_v).project(this.camera);
        const sx = (_v.x * 0.5 + 0.5) * this.w;
        const sy = (-_v.y * 0.5 + 0.5) * this.h;
        if (sx < x0) x0 = sx;
        if (sx > x1) x1 = sx;
        if (sy < y0) y0 = sy;
        if (sy > y1) y1 = sy;
      }
      x0 = Math.max(0, x0 - 12);
      y0 = Math.max(0, y0 - 12);
      x1 = Math.min(this.w, x1 + 12);
      y1 = Math.min(this.h, y1 + 12);
    }
    if (!(x1 > x0 && y1 > y0)) {
      // nothing on screen: skip the GPU work entirely
      if (!V.hidden) (c.style.visibility = "hidden"), (V.hidden = true);
      return;
    }
    if (V.hidden) (c.style.visibility = ""), (V.hidden = false);

    // canvas size: grow at once, shrink only after it has been far too big for a while
    const fit = (n, max) => Math.min(max, Math.ceil((n * 1.15) / STEP) * STEP);
    const needW = x1 - x0, needH = y1 - y0;
    let { w, h } = V;
    if (needW > w || needH > h) (w = fit(needW, this.w)), (h = fit(needH, this.h)), (V.roomy = 0);
    else if (w * h > 2.2 * needW * needH) {
      V.roomy += 1;
      if (V.roomy > 30) (w = fit(needW, this.w)), (h = fit(needH, this.h)), (V.roomy = 0);
    } else V.roomy = 0;
    if (w !== V.w || h !== V.h) {
      this.renderer.setSize(w, h, true);
      V.w = w;
      V.h = h;
    }

    // centre it on him, kept inside the window
    const x = Math.round(clamp((x0 + x1) / 2 - w / 2, 0, this.w - w));
    const y = Math.round(clamp((y0 + y1) / 2 - h / 2, 0, this.h - h));
    if (x !== V.x || y !== V.y) {
      c.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      V.x = x;
      V.y = y;
    }
    this.rcam.setViewOffset(this.w, this.h, x, y, w, h);
    this.renderer.render(this.scene, this.rcam);
  }

  /* ------------------------------------------------------------ public -- */

  on(fn) {
    this.listeners.push(fn);
  }

  setVelocity(v) {
    this.velocity = v;
  }

  /** Drop in from above the hero. */
  start() {
    this.started = true;
    this.anchor.visible = true;
    const slot = this.#pick();
    if (!slot) return;
    this.active = slot;
    const t = this.#target(slot);
    this.pos = { x: t.x, y: t.y + this.h * this.wpp * 0.75, s: t.s };
    this.travel = { from: { ...this.pos }, t0: this.time, dur: this.reduced ? 0.01 : 1.15, arc: 0, drop: true };
  }

  play(name) {
    this.avatar.play(name);
  }

  setOutfit(id) {
    this.avatar.setOutfit(id);
  }

  poke() {
    const moves = ["spin", "jump", "wave", "dance", "nod", "cheer"];
    this.avatar.play(moves[Math.floor(Math.random() * moves.length)]);
    this.say(QUIPS[Math.floor(Math.random() * QUIPS.length)]);
  }

  say(text, ms = 3200) {
    if (!this.bubble) return;
    this.bubble.textContent = text;
    this.bubbleSize = null;
    this.bubble.classList.add("is-on");
    this.bubbleUntil = this.time + ms / 1000;
  }

  /** Screen position (px) of a named anchor on the avatar. */
  project(name) {
    const o = this.avatar.anchors[name];
    const v = new THREE.Vector3();
    o.getWorldPosition(v);
    v.project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, visible: this.anchor.visible };
  }

  get slotName() {
    return this.active ? this.active.name : null;
  }

  /* ------------------------------------------------------------ slots -- */

  #pick() {
    const mid = this.h * 0.5;
    let best = null, bestD = Infinity;
    for (const s of this.slots) {
      if (!s.el.getClientRects().length) continue; // display: none
      const r = s.section.getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) return s;
      const d = Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
      if (d < bestD) (bestD = d), (best = s);
    }
    return best;
  }

  #target(slot) {
    const r = slot.el.getBoundingClientRect();
    const pv = slot.platform ? 1 : 0;
    const units = (32 + SLAB * pv + 1) * PX;
    return {
      x: (r.left + r.width / 2 - this.w / 2) * this.wpp,
      y: -(r.bottom - this.h / 2) * this.wpp,
      s: Math.max(0.05, (r.height * this.wpp) / units),
    };
  }

  #arrive(slot) {
    if (slot.arrive && !this.avatar.busy) this.avatar.play(slot.arrive);
    const line = slot.el.dataset.line || this.lines[slot.name];
    if (line && !this.said.has(slot.name)) {
      this.said.add(slot.name);
      this.say(line);
    }
    for (const fn of this.listeners) fn({ type: "arrive", slot: slot.name });
  }

  /* ------------------------------------------------------------- tick -- */

  tick(dt) {
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    if (!this.started) return this.#render();

    const slot = this.#pick();
    if (slot && slot !== this.active) {
      const prev = this.active;
      this.active = slot;
      const far = !prev || Math.abs(prev.section.getBoundingClientRect().top - slot.section.getBoundingClientRect().top) > this.h * 3;
      this.travel = {
        from: { ...this.pos },
        t0: this.time,
        dur: this.reduced ? 0.25 : far ? 0.7 : 0.85,
        arc: this.reduced ? 0 : 1,
      };
    }
    if (!this.active) return this.#render();

    const S = this.active;
    const tgt = this.#target(S);
    let pose = S.pose;
    let yaw = S.yaw;
    let k = 9;

    if (this.travel) {
      const T = this.travel;
      const p = Math.min(1, (this.time - T.t0) / T.dur);
      const e = T.drop ? p * p : easeInOut(p);
      this.pos.x = lerp(T.from.x, tgt.x, e);
      this.pos.y = lerp(T.from.y, tgt.y, e) + Math.sin(Math.PI * p) * T.arc * Math.max(T.from.s, tgt.s) * 1.4;
      this.pos.s = lerp(T.from.s, tgt.s, e);
      pose = "jump";
      const dx = tgt.x - T.from.x;
      yaw = Math.abs(dx) > 0.6 * tgt.s ? Math.sign(dx) * 1.1 : 0;
      k = 14;
      if (p >= 1) {
        this.travel = null;
        this.#arrive(S);
      }
    } else {
      this.pos.x = tgt.x;
      this.pos.y = tgt.y;
      this.pos.s = tgt.s;
    }

    // per-slot behaviour
    if (!this.travel) {
      if (S.pose === "rail") {
        const v = this.velocity;
        if (Math.abs(v) > 0.4) {
          pose = "walk";
          yaw = Math.sign(v) * 1.35;
        } else {
          pose = "idle";
          yaw = 0.25;
        }
      }
      if (S.name === "play") {
        if (!this.isDragging()) {
          this.playYaw += this.playVel * dt;
          this.playVel *= Math.exp(-dt * 3.2);
        }
        yaw = this.playYaw;
        this.avatar.yaw = this.playYaw; // drag is direct, no easing lag
      }
    }

    // head follows the cursor, or wanders when nobody is moving the mouse
    const look = { yaw: 0, pitch: 0 };
    if (!this.travel) {
      const head = this.project("head");
      const recent = this.mouse.active && this.time - this.mouse.at < 5;
      if (recent) {
        const dx = (this.mouse.x - head.x) / (this.w * 0.45);
        const dy = (this.mouse.y - head.y) / (this.h * 0.6);
        look.yaw = clamp(dx, -1, 1) * 0.95 - this.avatar.yaw * 0.85;
        look.pitch = clamp(dy, -1, 1) * 0.42;
      } else {
        look.yaw = Math.sin(this.time * 0.37) * 0.35 - this.avatar.yaw * 0.5;
        look.pitch = Math.sin(this.time * 0.23) * 0.08;
      }
      look.yaw = clamp(look.yaw, -0.95, 0.95);
    }

    this.avatar.update(dt, { pose, look, yaw: wrapNear(yaw, this.avatar.yaw), k });

    // platform + contact shadow
    const wantPlatform = S.platform && !this.travel ? 1 : this.travel && S.platform && (this.time - this.travel.t0) / this.travel.dur > 0.5 ? 1 : 0;
    this.platformVis += (wantPlatform - this.platformVis) * (1 - Math.exp(-dt * 7));
    const pv = this.platformVis;
    const bob = Math.sin(this.time * 1.3) * 0.5 * pv;
    this.platform.group.scale.setScalar(Math.max(0.0001, pv));
    this.platform.group.visible = pv > 0.01;
    this.platform.group.position.y = bob;
    this.avatar.root.position.y = SLAB * pv + bob;
    this.platform.tick(this.time);

    const wantBlob = this.travel ? 0 : 1;
    this.blobVis += (wantBlob - this.blobVis) * (1 - Math.exp(-dt * 10));
    const lift = this.avatar.state.yOff;
    this.blob.position.y = SLAB * pv + bob + 0.06;
    this.blob.material.opacity = this.blobVis * clamp(1 - Math.max(0, lift) / 14, 0, 1) * 0.55;

    // place the figure
    this.anchor.position.set(this.pos.x, this.pos.y, 0);
    this.anchor.scale.setScalar(this.pos.s);

    // lights follow him so he is always lit the same way
    const s = this.pos.s;
    this.key.position.set(this.pos.x + 5 * s, this.pos.y + 9 * s, 12 * s);
    this.key.target.position.set(this.pos.x, this.pos.y + s, 0);
    this.rim.position.set(this.pos.x - 6 * s, this.pos.y + 6 * s, -8 * s);
    this.rim.target.position.set(this.pos.x, this.pos.y + s, 0);
    const sc = this.key.shadow.camera;
    const half = 2.4 * s;
    if (Math.abs(sc.right - half) > half * 0.01) {
      sc.left = -half;
      sc.right = half;
      sc.top = half;
      sc.bottom = -half;
      sc.near = 0.1;
      sc.far = 40 * s;
      sc.updateProjectionMatrix();
    }

    // hover cursor
    if (this.mouse.active && (Math.round(this.time * 60) & 1)) {
      const h = this.#hit(this.mouse.x, this.mouse.y);
      if (h !== this.hover) {
        this.hover = h;
        document.documentElement.classList.toggle("is-avatar-hover", h);
      }
    }

    // speech bubble
    if (this.bubble) {
      const p = this.project("head");
      const onScreen = p.y > 40 && p.y < this.h && p.x > 0 && p.x < this.w;
      const on = this.time <= this.bubbleUntil && onScreen;
      this.bubble.classList.toggle("is-on", on);
      if (on) {
        if (!this.bubbleSize) this.bubbleSize = { w: this.bubble.offsetWidth || 200, h: this.bubble.offsetHeight || 40 };
        const half = this.bubbleSize.w / 2;
        const x = Math.round(clamp(p.x, half + 10, this.w - half - 10));
        const y = Math.round(Math.max(p.y - 10, this.bubbleSize.h + 70));
        const at = x + "," + y;
        if (at !== this.bubbleAt) {
          this.bubble.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
          this.bubbleAt = at;
        }
      }
    }

    this.#render();
    for (const fn of this.listeners) fn({ type: "frame" });
  }

}

/* ------------------------------------------------------------ helpers -- */

function lerp(a, b, t) {
  return a + (b - a) * t;
}
function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function easeInOut(p) {
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}
/** Pick the equivalent of angle a nearest to b, so turning never goes the long way round. */
function wrapNear(a, b) {
  return a + Math.round((b - a) / TAU) * TAU;
}

function buildBlob() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(20,16,12,0.75)");
  grd.addColorStop(0.55, "rgba(20,16,12,0.25)");
  grd.addColorStop(1, "rgba(20,16,12,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 9),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.5 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.z = 2;
  m.renderOrder = -1;
  return m;
}

/** A little circuit board for him to stand on. Built in skin-pixel units, top at y = SLAB. */
function buildPlatform() {
  const group = new THREE.Group();
  const W = 30, D = 16;

  // top texture at 2x resolution so traces can be half a pixel wide
  const c = document.createElement("canvas");
  c.width = W * 2;
  c.height = D * 2;
  const g = c.getContext("2d");
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const k = 0.92 + rnd() * 0.12;
      g.fillStyle = `rgb(${Math.round(30 * k)},${Math.round(76 * k)},${Math.round(58 * k)})`;
      g.fillRect(x, y, 1, 1);
    }
  const gold = "#c9a35a", silk = "#e8e4da";
  const line = (pts, col = gold) => {
    g.fillStyle = col;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let s = 0; s <= n; s++) g.fillRect(Math.round(x0 + ((x1 - x0) * s) / n), Math.round(y0 + ((y1 - y0) * s) / n), 1, 1);
    }
  };
  const pad = (x, y) => {
    g.fillStyle = gold;
    g.fillRect(x - 1, y - 1, 3, 3);
    g.fillStyle = "#14261f";
    g.fillRect(x, y, 1, 1);
  };
  g.globalAlpha = 0.5;
  g.strokeStyle = silk;
  g.strokeRect(2.5, 2.5, c.width - 5, c.height - 5);
  g.globalAlpha = 1;
  // traces (canvas is 60 x 32; board centre is 30, 16)
  const routes = [
    [[44, 8], [50, 8], [54, 12], [54, 20]],
    [[40, 12], [36, 16], [36, 24], [44, 24]],
    [[16, 8], [10, 8], [6, 12], [6, 22]],
    [[20, 12], [24, 16], [24, 26], [14, 26]],
    [[30, 6], [30, 10], [34, 14]],
    [[8, 28], [20, 28]],
    [[40, 28], [52, 28]],
  ];
  for (const r of routes) line(r);
  for (const r of routes) pad(...r[r.length - 1]);
  for (const [x, y] of [[5, 5], [c.width - 6, 5], [5, c.height - 6], [c.width - 6, c.height - 6]]) {
    g.fillStyle = gold;
    g.fillRect(x - 2, y - 2, 5, 5);
    g.fillStyle = "#0f1d17";
    g.fillRect(x - 1, y - 1, 3, 3);
  }
  const top = new THREE.CanvasTexture(c);
  top.colorSpace = THREE.SRGBColorSpace;
  top.magFilter = THREE.NearestFilter;
  top.minFilter = THREE.NearestFilter;
  top.generateMipmaps = false;

  const side = new THREE.MeshStandardMaterial({ color: 0x163a2c, roughness: 0.6 });
  const topMat = new THREE.MeshStandardMaterial({ map: top, roughness: 0.55, metalness: 0.05 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, SLAB, D), [side, side, topMat, side, side, side]);
  slab.position.y = SLAB / 2;
  slab.receiveShadow = true;
  slab.castShadow = true;
  group.add(slab);

  // copper edge line
  const edge = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.35, D + 0.1), new THREE.MeshStandardMaterial({ color: 0xb98b47, metalness: 0.8, roughness: 0.35 }));
  edge.position.y = SLAB - 0.55;
  group.add(edge);

  const box = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const chip = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45 });
  const pin = new THREE.MeshStandardMaterial({ color: 0xd4d4d0, metalness: 0.9, roughness: 0.3 });
  const goldM = new THREE.MeshStandardMaterial({ color: 0xd9b469, metalness: 0.9, roughness: 0.3 });
  const can = new THREE.MeshStandardMaterial({ color: 0xc9c9c6, metalness: 0.92, roughness: 0.26 });

  // microcontroller (back right)
  box(6, 1.3, 4.5, 10, SLAB + 0.65, -3.8, chip);
  for (let i = 0; i < 3; i++) {
    const x = 8.2 + i * 1.8;
    box(0.7, 0.6, 1, x, SLAB + 0.3, -6.6, pin);
    box(0.7, 0.6, 1, x, SLAB + 0.3, -1, pin);
  }
  box(0.7, 0.06, 0.7, 7.8, SLAB + 1.33, -5.3, new THREE.MeshStandardMaterial({ color: 0x55555a }));

  // wifi module with a metal can (back left)
  box(6.5, 1.1, 4.5, -10, SLAB + 0.55, -3.8, can);
  box(6.5, 0.35, 1.6, -10, SLAB + 0.18, -6.9, new THREE.MeshStandardMaterial({ color: 0x10251c, roughness: 0.6 }));

  // header pins (front right)
  for (let i = 0; i < 4; i++) {
    box(1.5, 1.5, 1.5, 7.2 + i * 1.7, SLAB + 0.75, 5.6, chip);
    box(0.45, 2.6, 0.45, 7.2 + i * 1.7, SLAB + 2.2, 5.6, goldM);
  }

  // capacitor (back, centre right)
  box(2.2, 2.6, 2.2, 4.8, SLAB + 1.3, -4.6, new THREE.MeshStandardMaterial({ color: 0x1d2b55, roughness: 0.5 }));
  box(2.2, 0.2, 2.2, 4.8, SLAB + 2.7, -4.6, can);

  // resistors (front left)
  for (const [x, z] of [[-7, 5.4], [-7, 3.6]]) {
    box(1.6, 0.55, 0.75, x, SLAB + 0.28, z, new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5 }));
  }

  // status LEDs (front left corner)
  const led1 = new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff5a1f, emissiveIntensity: 1.5 });
  const led2 = new THREE.MeshStandardMaterial({ color: 0x47e08a, emissive: 0x47e08a, emissiveIntensity: 0.9 });
  box(1.3, 0.9, 1.3, -12.2, SLAB + 0.45, 5.2, led1);
  box(1.3, 0.9, 1.3, -10.2, SLAB + 0.45, 5.2, led2);

  return {
    group,
    tick(t) {
      led1.emissiveIntensity = Math.sin(t * 3.2) > 0.2 ? 2.2 : 0.25;
      led2.emissiveIntensity = 0.7 + Math.sin(t * 1.1) * 0.3;
    },
  };
}
