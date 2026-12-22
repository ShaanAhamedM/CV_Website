import * as THREE from "three";
import { PARTS, SIZE, regions, paintSkin, FRAME } from "./skin.js";

/*
 * Block Shaan, built in "pixel" units (1 unit = 1 skin pixel, feet at y = 0,
 * 32 units tall). The stage scales the whole thing down to world size.
 */

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

function faceFrames(w, h, d) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  return {
    front: { o: [-hw, hh, hd], col: [1, 0, 0], row: [0, -1, 0] },
    back: { o: [hw, hh, -hd], col: [-1, 0, 0], row: [0, -1, 0] },
    right: { o: [-hw, hh, -hd], col: [0, 0, 1], row: [0, -1, 0] },
    left: { o: [hw, hh, hd], col: [0, 0, -1], row: [0, -1, 0] },
    top: { o: [-hw, hh, -hd], col: [1, 0, 0], row: [0, 0, 1] },
    bottom: { o: [-hw, -hh, hd], col: [1, 0, 0], row: [0, 0, -1] },
  };
}

/** A box whose six faces sample the skin exactly where the 64x64 layout says. */
function skinnedBox(part) {
  const { w, h, d } = part;
  const R = regions(part);
  const F = faceFrames(w, h, d);
  const pos = [], nor = [], uv = [], idx = [];
  const e = 0.002; // keep samples off region edges
  for (const name of Object.keys(F)) {
    const f = F[name];
    const [rx, ry, rw, rh] = R[name];
    const o = V(f.o), col = V(f.col), row = V(f.row);
    const n = new THREE.Vector3().crossVectors(col, row).negate().normalize();
    const TL = o.clone();
    const TR = o.clone().addScaledVector(col, rw);
    const BL = o.clone().addScaledVector(row, rh);
    const BR = TR.clone().addScaledVector(row, rh);
    const base = pos.length / 3;
    for (const p of [TL, TR, BL, BR]) pos.push(p.x, p.y, p.z), nor.push(n.x, n.y, n.z);
    const u0 = (rx + e) / SIZE, u1 = (rx + rw - e) / SIZE;
    const v0 = 1 - (ry + e) / SIZE, v1 = 1 - (ry + rh - e) / SIZE;
    uv.push(u0, v0, u1, v0, u0, v1, u1, v1);
    idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Every opaque pixel of a second-layer region becomes a real 1x1x1 voxel. */
function overlayVoxels(layer, size, data) {
  const R = regions({ ...layer, w: size.w, h: size.h, d: size.d });
  const F = faceFrames(size.w, size.h, size.d);
  const out = [];
  for (const name of Object.keys(F)) {
    const f = F[name];
    const [rx, ry, rw, rh] = R[name];
    const o = V(f.o), col = V(f.col), row = V(f.row);
    const n = new THREE.Vector3().crossVectors(col, row).negate().normalize();
    for (let r = 0; r < rh; r++) {
      for (let c = 0; c < rw; c++) {
        const i = ((ry + r) * SIZE + rx + c) * 4;
        if (data[i + 3] < 128) continue;
        const p = o.clone().addScaledVector(col, c + 0.5).addScaledVector(row, r + 0.5).addScaledVector(n, 0.5);
        const color = new THREE.Color().setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, THREE.SRGBColorSpace);
        const hex = "#" + [data[i], data[i + 1], data[i + 2]].map((x) => x.toString(16).padStart(2, "0")).join("");
        out.push({ p, n, color, metal: hex === FRAME.toLowerCase() });
      }
    }
  }
  return out;
}

const UNIT = new THREE.BoxGeometry(1, 1, 1);

/* ------------------------------------------------------------- poses -- */

const KEYS = ["headX", "headY", "headZ", "torsoX", "torsoY", "torsoZ", "bob", "rArmX", "rArmZ", "lArmX", "lArmZ", "rLegX", "rLegZ", "lLegX", "lLegZ", "yOff"];

function neutral() {
  const o = {};
  for (const k of KEYS) o[k] = 0;
  return o;
}

const POSES = {
  idle(o, t) {
    const b = Math.sin(t * 1.7);
    o.bob = b * 0.18;
    o.rArmZ = -0.06 - b * 0.02;
    o.lArmZ = 0.06 + b * 0.02;
    o.rArmX = Math.sin(t * 0.9) * 0.04;
    o.lArmX = -Math.sin(t * 0.9) * 0.04;
  },
  present(o, t) {
    POSES.idle(o, t);
    o.rArmZ = -0.16;
    o.lArmZ = 0.16;
  },
  wave(o, t) {
    POSES.idle(o, t);
    o.rArmZ = -2.65 + Math.sin(t * 10) * 0.32;
    o.rArmX = -0.12;
    o.headZ = 0.07;
    o.torsoZ = -0.03;
  },
  think(o, t) {
    POSES.idle(o, t);
    o.rArmX = -2.05;
    o.rArmZ = 0.62;
    o.lArmX = -0.95;
    o.lArmZ = -0.75;
    o.headZ = 0.12 + Math.sin(t * 0.8) * 0.03;
    o.headX = -0.1;
  },
  point(o, t) {
    POSES.idle(o, t);
    o.lArmX = -1.5 + Math.sin(t * 2) * 0.04;
    o.lArmZ = -0.12;
    o.headY = 0.25;
  },
  sit(o, t) {
    o.yOff = -12;
    o.rLegX = -1.48 + Math.sin(t * 2.1) * 0.14;
    o.lLegX = -1.48 + Math.sin(t * 2.1 + 2.1) * 0.14;
    o.rLegZ = 0.06;
    o.lLegZ = -0.06;
    o.rArmX = -0.5;
    o.lArmX = -0.5;
    o.rArmZ = -0.12;
    o.lArmZ = 0.12;
    o.torsoX = 0.06;
    o.bob = Math.sin(t * 1.7) * 0.15;
  },
  walk(o, t) {
    const s = Math.sin(t * 9);
    o.rLegX = s * 0.65;
    o.lLegX = -s * 0.65;
    o.rArmX = -s * 0.55;
    o.lArmX = s * 0.55;
    o.rArmZ = -0.05;
    o.lArmZ = 0.05;
    o.bob = Math.abs(Math.cos(t * 9)) * 0.7;
    o.torsoX = 0.05;
  },
  jump(o, t) {
    o.rArmZ = -2.0 + Math.sin(t * 16) * 0.1;
    o.lArmZ = 2.0 - Math.sin(t * 16) * 0.1;
    o.rArmX = -0.3;
    o.lArmX = -0.3;
    o.rLegX = -0.45;
    o.lLegX = 0.3;
    o.torsoX = 0.12;
    o.headX = -0.15;
  },
  cheer(o, t) {
    o.rArmZ = -2.8 + Math.sin(t * 9) * 0.16;
    o.lArmZ = 2.8 - Math.sin(t * 9 + 1) * 0.16;
    o.yOff = Math.abs(Math.sin(t * 6)) * 2.2;
    o.headX = -0.12;
    o.rLegX = Math.sin(t * 6) * 0.15;
    o.lLegX = -Math.sin(t * 6) * 0.15;
  },
  dance(o, t) {
    const s = Math.sin(t * 7);
    o.rArmZ = -1.4 - s * 1.2;
    o.lArmZ = 1.4 - s * 1.2;
    o.rArmX = -0.3;
    o.lArmX = -0.3;
    o.torsoZ = s * 0.12;
    o.headZ = -s * 0.15;
    o.headX = Math.sin(t * 14) * 0.08;
    o.yOff = Math.abs(Math.sin(t * 7)) * 1.6;
    o.rLegZ = Math.max(0, s) * 0.35;
    o.lLegZ = Math.min(0, s) * 0.35;
  },
  nod(o, t) {
    POSES.idle(o, t);
    o.headX = Math.sin(t * 10) * 0.28 + 0.1;
  },
  facepalm(o, t) {
    POSES.idle(o, t);
    o.rArmX = -2.35;
    o.rArmZ = 0.5;
    o.headX = 0.25;
    o.headZ = 0.05;
  },
};

const EMOTES = {
  wave: { pose: "wave", dur: 2.4 },
  dance: { pose: "dance", dur: 4.2 },
  cheer: { pose: "cheer", dur: 2.4 },
  think: { pose: "think", dur: 2.8 },
  nod: { pose: "nod", dur: 1.4 },
  facepalm: { pose: "facepalm", dur: 1.8 },
  jump: { pose: "jump", dur: 0.9, hop: 9 },
  spin: { pose: "jump", dur: 1.0, spin: true, hop: 6 },
};

/* ------------------------------------------------------------- avatar -- */

export class BlockAvatar {
  constructor({ outfit = "casual" } = {}) {
    this.outfit = outfit;
    this.root = new THREE.Group();
    this.root.name = "block-shaan";
    this.t = 0;
    this.state = neutral();
    this.yaw = 0;
    this.spin = 0;
    this.emote = null;
    this.blinkAt = 2;
    this.meshes = [];
    this.voxelMeshes = [];

    this.canvas = paintSkin(outfit);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;

    this.skinMat = new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.92, metalness: 0 });
    this.voxelMat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 });
    this.metalMat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.85 });

    this.#buildRig();
    this.#buildVoxels();
  }

  #part(part, parent, offset) {
    const mesh = new THREE.Mesh(skinnedBox(part), this.skinMat);
    mesh.position.set(...offset);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    this.meshes.push(mesh);
    return mesh;
  }

  #buildRig() {
    const j = (this.j = {});
    j.lift = new THREE.Group();
    this.root.add(j.lift);

    j.torso = new THREE.Group();
    j.torso.position.set(0, 12, 0);
    j.lift.add(j.torso);
    this.#part(PARTS.body, j.torso, [0, 6, 0]);

    j.head = new THREE.Group();
    j.head.position.set(0, 12, 0);
    j.torso.add(j.head);
    this.#part(PARTS.head, j.head, [0, 4, 0]);

    j.rArm = new THREE.Group();
    j.rArm.position.set(-6, 10, 0);
    j.torso.add(j.rArm);
    this.#part(PARTS.rArm, j.rArm, [0, -4, 0]);

    j.lArm = new THREE.Group();
    j.lArm.position.set(6, 10, 0);
    j.torso.add(j.lArm);
    this.#part(PARTS.lArm, j.lArm, [0, -4, 0]);

    j.rLeg = new THREE.Group();
    j.rLeg.position.set(-2, 12, 0);
    j.lift.add(j.rLeg);
    this.#part(PARTS.rLeg, j.rLeg, [0, -6, 0]);

    j.lLeg = new THREE.Group();
    j.lLeg.position.set(2, 12, 0);
    j.lift.add(j.lLeg);
    this.#part(PARTS.lLeg, j.lLeg, [0, -6, 0]);

    // eyelids for blinking (head-box space: face at z = 4, eye row spans y -1..0)
    const lidMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0x7f / 255, 0x52 / 255, 0x36 / 255, THREE.SRGBColorSpace), roughness: 0.9 });
    this.lids = new THREE.Group();
    for (const x of [-2, 2]) {
      const lid = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), lidMat);
      lid.position.set(x, 3.5, 4.03);
      this.lids.add(lid);
    }
    this.lids.visible = false;
    j.head.add(this.lids);

    // faint lens tint inside the frames
    const lensMat = new THREE.MeshStandardMaterial({ color: 0xd9ceff, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.2, depthWrite: false });
    for (const x of [-2, 2]) {
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), lensMat);
      lens.position.set(x, 3.5, 4.3);
      j.head.add(lens);
    }

    // anchors the page can point labels at
    this.anchors = {
      glasses: new THREE.Object3D(),
      head: new THREE.Object3D(),
      chest: new THREE.Object3D(),
      hand: new THREE.Object3D(),
      feet: new THREE.Object3D(),
    };
    this.anchors.glasses.position.set(3, 3.5, 5);
    this.anchors.head.position.set(0, 9.5, 0);
    this.anchors.chest.position.set(3, 8, 2.5);
    this.anchors.hand.position.set(0, -10, 0);
    this.anchors.feet.position.set(0, 0, 0);
    j.head.add(this.anchors.glasses, this.anchors.head);
    j.torso.add(this.anchors.chest);
    j.lArm.add(this.anchors.hand);
    this.root.add(this.anchors.feet);
  }

  #buildVoxels() {
    for (const m of this.voxelMeshes) {
      m.parent.remove(m);
      m.dispose();
    }
    this.voxelMeshes = [];
    const data = this.canvas.getContext("2d").getImageData(0, 0, SIZE, SIZE).data;
    const layers = [
      [PARTS.hat, PARTS.head, this.j.head, [0, 4, 0]],
      [PARTS.jacket, PARTS.body, this.j.torso, [0, 6, 0]],
      [PARTS.rSleeve, PARTS.rArm, this.j.rArm, [0, -4, 0]],
      [PARTS.lSleeve, PARTS.lArm, this.j.lArm, [0, -4, 0]],
      [PARTS.rPants, PARTS.rLeg, this.j.rLeg, [0, -6, 0]],
      [PARTS.lPants, PARTS.lLeg, this.j.lLeg, [0, -6, 0]],
    ];
    const m4 = new THREE.Matrix4();
    for (const [layer, size, parent, off] of layers) {
      const vox = overlayVoxels(layer, size, data);
      for (const metal of [false, true]) {
        const list = vox.filter((v) => v.metal === metal);
        if (!list.length) continue;
        const mesh = new THREE.InstancedMesh(UNIT, metal ? this.metalMat : this.voxelMat, list.length);
        list.forEach((v, i) => {
          // metal frames are thinner off the face so the glasses read as wire
          const t = metal ? 0.45 : 1;
          const sx = 1 - Math.abs(v.n.x) * (1 - t), sy = 1 - Math.abs(v.n.y) * (1 - t), sz = 1 - Math.abs(v.n.z) * (1 - t);
          const shift = metal ? -(1 - t) / 2 : 0; // keep thin voxels touching the face
          m4.makeScale(sx, sy, sz).setPosition(v.p.x + v.n.x * shift + off[0], v.p.y + v.n.y * shift + off[1], v.p.z + v.n.z * shift + off[2]);
          mesh.setMatrixAt(i, m4);
          mesh.setColorAt(i, v.color);
        });
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        parent.add(mesh);
        this.voxelMeshes.push(mesh);
      }
    }
  }

  setOutfit(id) {
    if (id === this.outfit) return;
    this.outfit = id;
    const fresh = paintSkin(id);
    const ctx = this.canvas.getContext("2d");
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(fresh, 0, 0);
    this.texture.needsUpdate = true;
    this.#buildVoxels();
  }

  play(name) {
    const e = EMOTES[name];
    if (!e) return;
    this.emote = { name, ...e, t0: this.t };
  }

  get busy() {
    return !!this.emote;
  }

  /**
   * pose: base pose name; look: {yaw, pitch} in radians for the head;
   * yaw: body facing in radians; speed: multiplier for responsiveness.
   */
  update(dt, { pose = "idle", look = { yaw: 0, pitch: 0 }, yaw = 0, k = 9 } = {}) {
    this.t += dt;
    const t = this.t;

    let name = pose;
    let hop = 0;
    let spin = 0;
    if (this.emote) {
      const e = this.emote;
      const p = (t - e.t0) / e.dur;
      if (p >= 1) this.emote = null;
      else {
        name = e.pose;
        if (e.hop) hop = Math.sin(Math.PI * p) * e.hop;
        if (e.spin) spin = easeInOut(p) * Math.PI * 2;
      }
    }

    const target = neutral();
    (POSES[name] || POSES.idle)(target, t);
    target.yOff += hop;

    const lookable = name !== "dance" && name !== "jump";
    if (lookable) {
      target.headY += look.yaw;
      target.headX += look.pitch;
    }

    const a = 1 - Math.exp(-dt * k);
    const S = this.state;
    for (const key of KEYS) S[key] += (target[key] - S[key]) * a;
    this.yaw += (yaw - this.yaw) * (1 - Math.exp(-dt * 6));

    const j = this.j;
    j.head.rotation.set(clamp(S.headX, -0.6, 0.5), clamp(S.headY, -1.1, 1.1), S.headZ);
    j.torso.rotation.set(S.torsoX, S.torsoY, S.torsoZ);
    j.torso.position.y = 12 + S.bob * 0.5;
    j.rArm.rotation.set(S.rArmX, 0, S.rArmZ);
    j.lArm.rotation.set(S.lArmX, 0, S.lArmZ);
    j.rLeg.rotation.set(S.rLegX, 0, S.rLegZ);
    j.lLeg.rotation.set(S.lLegX, 0, S.lLegZ);
    j.lift.position.y = S.yOff;
    this.root.rotation.y = this.yaw + spin;

    // blink
    if (t > this.blinkAt) {
      this.lids.visible = true;
      if (t > this.blinkAt + 0.11) {
        this.lids.visible = false;
        this.blinkAt = t + (Math.random() < 0.18 ? 0.22 : 2.2 + Math.random() * 3.4);
      }
    }
  }
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function easeInOut(p) {
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

export const EMOTE_NAMES = Object.keys(EMOTES);
