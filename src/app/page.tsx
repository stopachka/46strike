"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { db } from "@/lib/db";
import type { MapData } from "@/lib/mapData";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const WALL_HEIGHT = 5;
const WALL_THICKNESS = 0.5;
const PLAYER_HEIGHT = 1.6;
const MOVE_SPEED = 10;
const MOUSE_SENS = 0.002;
const MAX_HP = 100;
const SHOT_DAMAGE = 34;
const RESPAWN_DELAY = 3;
const PLAYER_RADIUS = 0.35;
const PRESENCE_INTERVAL = 0.05; // 50ms = 20fps

const PLAYER_COLORS = [
  0xcc3333, 0x3366cc, 0x33cc33, 0xcccc33, 0x9933cc, 0xcc6633, 0x33cccc,
  0xcc33cc,
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function randRange(a: number, b: number) {
  return Math.random() * (b - a) + a;
}
function randomSpawn(
  arenaSize: number,
  collidables?: THREE.Box3[]
): THREE.Vector3 {
  const half = arenaSize / 2;
  for (let i = 0; i < 100; i++) {
    const x = randRange(-half + 4, half - 4);
    const z = randRange(-half + 4, half - 4);
    if (!collidables || !collidesAt(x, z, collidables)) {
      return new THREE.Vector3(x, 0, z);
    }
  }
  // Fallback: return center (should always be clear on well-designed maps)
  return new THREE.Vector3(0, 0, 0);
}

// ---------------------------------------------------------------------------
// Chiptune Audio
// ---------------------------------------------------------------------------
function createAudio() {
  const ctx = new AudioContext();
  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  function resume() {
    if (ctx.state === "suspended") ctx.resume();
  }

  function playShoot() {
    resume();
    const t = ctx.currentTime;
    const o1 = ctx.createOscillator();
    o1.type = "square";
    o1.frequency.setValueAtTime(600, t);
    o1.frequency.exponentialRampToValueAtTime(80, t + 0.1);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.22, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o1.connect(g1).connect(ctx.destination);
    o1.start(t);
    o1.stop(t + 0.12);
    const ns = ctx.createBufferSource();
    ns.buffer = noiseBuf;
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0.18, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    ns.connect(gn).connect(ctx.destination);
    ns.start(t);
    ns.stop(t + 0.06);
    const o2 = ctx.createOscillator();
    o2.type = "sawtooth";
    o2.frequency.setValueAtTime(2400, t);
    o2.frequency.exponentialRampToValueAtTime(150, t + 0.04);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.09, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o2.connect(g2).connect(ctx.destination);
    o2.start(t);
    o2.stop(t + 0.05);
  }

  function playHit() {
    resume();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.setValueAtTime(1800, t);
    o.frequency.setValueAtTime(2400, t + 0.015);
    o.frequency.setValueAtTime(1600, t + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.13, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.06);
  }

  function playKill() {
    resume();
    const t = ctx.currentTime;
    const o1 = ctx.createOscillator();
    o1.type = "square";
    o1.frequency.setValueAtTime(500, t);
    o1.frequency.exponentialRampToValueAtTime(30, t + 0.5);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.28, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    o1.connect(g1).connect(ctx.destination);
    o1.start(t);
    o1.stop(t + 0.55);
    const ns = ctx.createBufferSource();
    ns.buffer = noiseBuf;
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0.22, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(2000, t);
    lp.frequency.exponentialRampToValueAtTime(200, t + 0.3);
    ns.connect(lp).connect(gn).connect(ctx.destination);
    ns.start(t);
    ns.stop(t + 0.3);
    [0, 0.08, 0.16].forEach((off, i) => {
      const o = ctx.createOscillator();
      o.type = "square";
      o.frequency.setValueAtTime([520, 660, 780][i], t + 0.15 + off);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + 0.15 + off);
      g.gain.linearRampToValueAtTime(0.08, t + 0.15 + off + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15 + off + 0.07);
      o.connect(g).connect(ctx.destination);
      o.start(t + 0.15 + off);
      o.stop(t + 0.15 + off + 0.07);
    });
  }

  function playDistantShot() {
    resume();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.setValueAtTime(300, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.1);
  }

  function playGotHit() {
    resume();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(200, t);
    o.frequency.exponentialRampToValueAtTime(80, t + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.2);
  }

  function playFootstep() {
    resume();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(60 + Math.random() * 20, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 200;
    o.connect(lp).connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.1);
  }

  return { ctx, playShoot, playHit, playKill, playDistantShot, playGotHit, playFootstep };
}

// ---------------------------------------------------------------------------
// Lobby Audio
// ---------------------------------------------------------------------------
function createLobbyAudio() {
  let ctx: AudioContext | null = null;
  let drone: OscillatorNode | null = null;
  let droneGain: GainNode | null = null;
  let started = false;

  function ensureCtx() {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function startDrone() {
    if (started) return;
    const c = ensureCtx();
    drone = c.createOscillator();
    drone.type = "sine";
    drone.frequency.value = 55;
    droneGain = c.createGain();
    droneGain.gain.value = 0.04;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 100;
    drone.connect(lp).connect(droneGain).connect(c.destination);
    drone.start();
    started = true;
  }

  function playHoverBlip() {
    const c = ensureCtx();
    startDrone();
    const t = c.currentTime;
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(1200, t);
    o.frequency.exponentialRampToValueAtTime(800, t + 0.04);
    const g = c.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.05);
  }

  function playSelectSound() {
    const c = ensureCtx();
    startDrone();
    const t = c.currentTime;
    [400, 600, 800].forEach((freq, i) => {
      const o = c.createOscillator();
      o.type = "square";
      o.frequency.value = freq;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t + i * 0.06);
      g.gain.linearRampToValueAtTime(0.08, t + i * 0.06 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.08);
      o.connect(g).connect(c.destination);
      o.start(t + i * 0.06);
      o.stop(t + i * 0.06 + 0.08);
    });
  }

  function stop() {
    if (drone) { try { drone.stop(); } catch {} drone = null; }
    if (droneGain) { droneGain.disconnect(); droneGain = null; }
    if (ctx) { ctx.close(); ctx = null; }
    started = false;
  }

  return { startDrone, playHoverBlip, playSelectSound, stop };
}

// ---------------------------------------------------------------------------
// HP Bar + Name sprite
// ---------------------------------------------------------------------------
function createHPBar(): { sprite: THREE.Sprite; canvas: HTMLCanvasElement } {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 8;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#333";
  c.fillRect(0, 0, 64, 8);
  c.fillStyle = "#0f0";
  c.fillRect(0, 0, 64, 8);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.2, 0.12, 1);
  return { sprite, canvas };
}

function refreshHPBar(
  sprite: THREE.Sprite,
  canvas: HTMLCanvasElement,
  hp: number
) {
  const c = canvas.getContext("2d")!;
  const pct = hp / MAX_HP;
  c.clearRect(0, 0, 64, 8);
  c.fillStyle = "#333";
  c.fillRect(0, 0, 64, 8);
  c.fillStyle = pct > 0.5 ? "#4f4" : pct > 0.25 ? "#ff0" : "#f44";
  c.fillRect(0, 0, Math.round(64 * pct), 8);
  (
    (sprite.material as THREE.SpriteMaterial).map as THREE.CanvasTexture
  ).needsUpdate = true;
}

function createNameSprite(name: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 40;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "rgba(0,0,0,0.55)";
  c.beginPath();
  c.roundRect(4, 4, 248, 32, 6);
  c.fill();
  c.fillStyle = "#fff";
  c.font = "bold 20px monospace";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(name.slice(0, 16), 128, 20);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.6, 0.25, 1);
  return sprite;
}

// ---------------------------------------------------------------------------
// Arena (parameterized by MapData)
// ---------------------------------------------------------------------------
function buildArena(
  scene: THREE.Scene,
  collidables: THREE.Box3[],
  mapData: MapData
) {
  const arenaHalf = mapData.arenaSize / 2;

  // Floor
  const floorGeo = new THREE.PlaneGeometry(
    mapData.arenaSize,
    mapData.arenaSize
  );
  const floorMat = new THREE.MeshStandardMaterial({
    color: mapData.floorColor,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const gridColor = (mapData.floorColor & 0xfefefe) >> 1; // darken
  const grid = new THREE.GridHelper(
    mapData.arenaSize,
    Math.round(mapData.arenaSize / 2),
    gridColor,
    gridColor
  );
  grid.position.y = 0.01;
  scene.add(grid);

  // Walls
  const wallMat = new THREE.MeshStandardMaterial({ color: mapData.wallColor });
  function addWall(
    x: number,
    z: number,
    w: number,
    d: number,
    h = WALL_HEIGHT
  ) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    m.position.set(x, h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    collidables.push(new THREE.Box3().setFromObject(m));
  }

  // Boundary walls
  addWall(0, -arenaHalf, mapData.arenaSize, WALL_THICKNESS);
  addWall(0, arenaHalf, mapData.arenaSize, WALL_THICKNESS);
  addWall(-arenaHalf, 0, WALL_THICKNESS, mapData.arenaSize);
  addWall(arenaHalf, 0, WALL_THICKNESS, mapData.arenaSize);

  // Map-specific walls
  for (const w of mapData.walls) {
    addWall(w.x, w.z, w.w, w.d, w.h ?? WALL_HEIGHT);
  }

  // Crates
  const crateMat = new THREE.MeshStandardMaterial({
    color: mapData.crateColor,
  });
  function addCrate(x: number, z: number, s = 1.5) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
    m.position.set(x, s / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    collidables.push(new THREE.Box3().setFromObject(m));
  }
  for (const c of mapData.crates) {
    addCrate(c.x, c.z, c.s ?? 1.5);
  }

  // Platforms (flat collidable boxes)
  const platMat = new THREE.MeshStandardMaterial({
    color: ((mapData.wallColor & 0xfefefe) >> 1) + 0x222222,
  });
  for (const p of mapData.platforms) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(p.w, p.h, p.d),
      platMat
    );
    m.position.set(p.x, p.h / 2, p.z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    collidables.push(new THREE.Box3().setFromObject(m));
  }
}

// ---------------------------------------------------------------------------
// Player model (blocky humanoid, parameterised color)
// ---------------------------------------------------------------------------
interface PlayerModel {
  group: THREE.Group;
  headMesh: THREE.Mesh;
  allMeshes: THREE.Mesh[];
  originalPositions: THREE.Vector3[];
  originalRotations: THREE.Euler[];
  hpSprite: THREE.Sprite;
  hpCanvas: HTMLCanvasElement;
}

function createPlayerModel(
  pos: THREE.Vector3,
  shirtColor: number
): PlayerModel {
  const group = new THREE.Group();
  const allMeshes: THREE.Mesh[] = [];

  const skin = new THREE.MeshStandardMaterial({ color: 0xd4a574 });
  const shirt = new THREE.MeshStandardMaterial({ color: shirtColor });
  const pants = new THREE.MeshStandardMaterial({ color: 0x3b3b3b });
  const bootz = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
  const beltM = new THREE.MeshStandardMaterial({ color: 0x5c3a1e });
  const mask = new THREE.MeshStandardMaterial({ color: 0x2a2a2a });

  function p(
    geo: THREE.BoxGeometry,
    mat: THREE.MeshStandardMaterial,
    x: number,
    y: number,
    z: number
  ) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    group.add(m);
    allMeshes.push(m);
    return m;
  }

  // Head
  const headMesh = p(
    new THREE.BoxGeometry(0.32, 0.36, 0.32),
    mask,
    0,
    1.7,
    0
  );
  p(new THREE.BoxGeometry(0.24, 0.1, 0.02), skin, 0, 1.72, 0.16);
  const eye = new THREE.MeshStandardMaterial({ color: 0xffffff });
  p(new THREE.BoxGeometry(0.06, 0.05, 0.02), eye, -0.07, 1.73, 0.17);
  p(new THREE.BoxGeometry(0.06, 0.05, 0.02), eye, 0.07, 1.73, 0.17);
  const pup = new THREE.MeshStandardMaterial({ color: 0x111111 });
  p(new THREE.BoxGeometry(0.03, 0.04, 0.02), pup, -0.07, 1.73, 0.18);
  p(new THREE.BoxGeometry(0.03, 0.04, 0.02), pup, 0.07, 1.73, 0.18);
  p(new THREE.BoxGeometry(0.36, 0.08, 0.36), mask, 0, 1.92, 0);
  p(
    new THREE.BoxGeometry(0.3, 0.06, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x8b0000 }),
    0.06,
    1.96,
    0
  );

  // Neck
  p(new THREE.BoxGeometry(0.16, 0.08, 0.16), skin, 0, 1.5, 0);

  // Torso
  p(new THREE.BoxGeometry(0.52, 0.55, 0.28), shirt, 0, 1.18, 0);
  p(new THREE.BoxGeometry(0.62, 0.1, 0.3), shirt, 0, 1.42, 0);
  const pkt = new THREE.MeshStandardMaterial({ color: 0x4e5a40 });
  p(new THREE.BoxGeometry(0.12, 0.1, 0.02), pkt, -0.13, 1.25, 0.15);
  p(new THREE.BoxGeometry(0.12, 0.1, 0.02), pkt, 0.13, 1.25, 0.15);
  p(new THREE.BoxGeometry(0.54, 0.07, 0.3), beltM, 0, 0.88, 0);
  p(
    new THREE.BoxGeometry(0.06, 0.06, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xaaa060 }),
    0,
    0.88,
    0.16
  );

  // Arms
  p(new THREE.BoxGeometry(0.16, 0.3, 0.18), shirt, -0.35, 1.3, 0);
  p(new THREE.BoxGeometry(0.16, 0.3, 0.18), shirt, 0.35, 1.3, 0);
  p(new THREE.BoxGeometry(0.14, 0.06, 0.16), shirt, -0.35, 1.12, 0);
  p(new THREE.BoxGeometry(0.14, 0.06, 0.16), shirt, 0.35, 1.12, 0);
  p(new THREE.BoxGeometry(0.14, 0.28, 0.16), skin, -0.35, 0.95, 0);
  p(new THREE.BoxGeometry(0.14, 0.28, 0.16), skin, 0.35, 0.95, 0);
  p(new THREE.BoxGeometry(0.1, 0.1, 0.12), skin, -0.35, 0.76, 0);
  p(new THREE.BoxGeometry(0.1, 0.1, 0.12), skin, 0.35, 0.76, 0);

  // Legs
  p(new THREE.BoxGeometry(0.2, 0.38, 0.22), pants, -0.14, 0.62, 0);
  p(new THREE.BoxGeometry(0.2, 0.38, 0.22), pants, 0.14, 0.62, 0);
  p(new THREE.BoxGeometry(0.18, 0.06, 0.2), pants, -0.14, 0.42, 0);
  p(new THREE.BoxGeometry(0.18, 0.06, 0.2), pants, 0.14, 0.42, 0);
  p(new THREE.BoxGeometry(0.17, 0.32, 0.19), pants, -0.14, 0.23, 0);
  p(new THREE.BoxGeometry(0.17, 0.32, 0.19), pants, 0.14, 0.23, 0);
  p(new THREE.BoxGeometry(0.2, 0.1, 0.28), bootz, -0.14, 0.05, 0.02);
  p(new THREE.BoxGeometry(0.2, 0.1, 0.28), bootz, 0.14, 0.05, 0.02);

  // HP bar
  const { sprite, canvas } = createHPBar();
  sprite.position.y = 2.2;
  group.add(sprite);

  group.position.copy(pos);

  return {
    group,
    headMesh,
    allMeshes,
    originalPositions: allMeshes.map((m) => m.position.clone()),
    originalRotations: allMeshes.map((m) => m.rotation.clone()),
    hpSprite: sprite,
    hpCanvas: canvas,
  };
}

// ---------------------------------------------------------------------------
// Collision
// ---------------------------------------------------------------------------
function collidesAt(x: number, z: number, collidables: THREE.Box3[]) {
  const r = PLAYER_RADIUS;
  const box = new THREE.Box3(
    new THREE.Vector3(x - r, 0, z - r),
    new THREE.Vector3(x + r, PLAYER_HEIGHT, z + r)
  );
  return collidables.some((b) => b.intersectsBox(box));
}

// ---------------------------------------------------------------------------
// Gun (tactical rifle)
// ---------------------------------------------------------------------------
function createGun(camera: THREE.PerspectiveCamera): THREE.Group {
  const gun = new THREE.Group();
  const bk = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
  const dg = new THREE.MeshStandardMaterial({ color: 0x2d2d2d });
  const gm = new THREE.MeshStandardMaterial({
    color: 0x3a3a3a,
    metalness: 0.7,
    roughness: 0.3,
  });
  const ac = new THREE.MeshStandardMaterial({
    color: 0x555555,
    metalness: 0.5,
    roughness: 0.4,
  });
  const or_ = new THREE.MeshStandardMaterial({
    color: 0xff6600,
    emissive: 0xff3300,
    emissiveIntensity: 0.15,
  });
  function p(
    g: THREE.BoxGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
    gun.add(mesh);
  }
  p(new THREE.BoxGeometry(0.05, 0.065, 0.22), gm, 0, 0, 0);
  p(new THREE.BoxGeometry(0.035, 0.012, 0.24), ac, 0, 0.038, -0.01);
  for (let i = 0; i < 7; i++)
    p(
      new THREE.BoxGeometry(0.037, 0.006, 0.008),
      dg,
      0,
      0.047,
      -0.1 + i * 0.032
    );
  p(new THREE.BoxGeometry(0.01, 0.03, 0.05), dg, 0.026, 0.005, 0.02);
  p(new THREE.BoxGeometry(0.03, 0.03, 0.32), gm, 0, 0.01, -0.27);
  p(new THREE.BoxGeometry(0.048, 0.05, 0.18), dg, 0, 0.005, -0.2);
  p(new THREE.BoxGeometry(0.025, 0.01, 0.16), ac, 0, -0.025, -0.19);
  p(new THREE.BoxGeometry(0.01, 0.015, 0.14), ac, 0.03, 0.005, -0.2);
  p(new THREE.BoxGeometry(0.01, 0.015, 0.14), ac, -0.03, 0.005, -0.2);
  p(new THREE.BoxGeometry(0.04, 0.04, 0.02), bk, 0, 0.015, -0.32);
  p(new THREE.BoxGeometry(0.038, 0.038, 0.04), gm, 0, 0.01, -0.44);
  p(new THREE.BoxGeometry(0.042, 0.042, 0.008), ac, 0, 0.01, -0.45);
  p(new THREE.BoxGeometry(0.044, 0.01, 0.025), bk, 0, 0.028, -0.44);
  p(new THREE.BoxGeometry(0.044, 0.01, 0.025), bk, 0, -0.008, -0.44);
  p(new THREE.BoxGeometry(0.008, 0.03, 0.008), bk, 0, 0.048, -0.35);
  p(new THREE.BoxGeometry(0.025, 0.008, 0.015), bk, 0, 0.035, -0.35);
  p(new THREE.BoxGeometry(0.04, 0.04, 0.06), dg, 0, 0.06, 0.02);
  p(
    new THREE.BoxGeometry(0.03, 0.025, 0.003),
    new THREE.MeshStandardMaterial({
      color: 0x003322,
      transparent: true,
      opacity: 0.4,
    }),
    0,
    0.062,
    -0.007
  );
  p(new THREE.BoxGeometry(0.004, 0.004, 0.002), or_, 0, 0.062, -0.008);
  p(
    new THREE.BoxGeometry(0.035, 0.12, 0.04),
    dg,
    0,
    -0.085,
    0.06,
    0.2,
    0,
    0
  );
  p(
    new THREE.BoxGeometry(0.038, 0.012, 0.043),
    ac,
    0,
    -0.14,
    0.075,
    0.2,
    0,
    0
  );
  p(new THREE.BoxGeometry(0.015, 0.015, 0.008), bk, 0.03, -0.02, 0.04);
  p(
    new THREE.BoxGeometry(0.035, 0.09, 0.04),
    bk,
    0,
    -0.07,
    0.1,
    0.25,
    0,
    0
  );
  p(
    new THREE.BoxGeometry(0.037, 0.008, 0.042),
    dg,
    0,
    -0.05,
    0.095,
    0.25,
    0,
    0
  );
  p(
    new THREE.BoxGeometry(0.037, 0.008, 0.042),
    dg,
    0,
    -0.07,
    0.1,
    0.25,
    0,
    0
  );
  p(
    new THREE.BoxGeometry(0.037, 0.008, 0.042),
    dg,
    0,
    -0.09,
    0.105,
    0.25,
    0,
    0
  );
  p(
    new THREE.BoxGeometry(0.038, 0.015, 0.05),
    ac,
    0,
    -0.115,
    0.115,
    0.25,
    0,
    0
  );
  p(new THREE.BoxGeometry(0.03, 0.006, 0.06), bk, 0, -0.04, 0.06);
  p(new THREE.BoxGeometry(0.006, 0.03, 0.006), bk, 0, -0.025, 0.03);
  p(
    new THREE.BoxGeometry(0.006, 0.02, 0.008),
    ac,
    0,
    -0.02,
    0.05,
    0.3,
    0,
    0
  );
  p(new THREE.BoxGeometry(0.032, 0.035, 0.14), dg, 0, 0.005, 0.18);
  p(new THREE.BoxGeometry(0.04, 0.07, 0.1), bk, 0, 0, 0.3);
  p(new THREE.BoxGeometry(0.042, 0.075, 0.01), ac, 0, 0, 0.355);
  p(new THREE.BoxGeometry(0.035, 0.02, 0.07), dg, 0, 0.04, 0.28);
  p(
    new THREE.BoxGeometry(0.022, 0.045, 0.025),
    bk,
    0,
    -0.05,
    -0.18,
    0.15,
    0,
    0
  );
  p(
    new THREE.BoxGeometry(0.026, 0.015, 0.028),
    ac,
    0,
    -0.07,
    -0.177,
    0.15,
    0,
    0
  );
  p(new THREE.BoxGeometry(0.01, 0.015, 0.01), ac, -0.028, -0.01, 0.08);
  gun.position.set(0.22, -0.2, -0.38);
  camera.add(gun);
  return gun;
}

// ---------------------------------------------------------------------------
// Death explosion helpers
// ---------------------------------------------------------------------------
interface Explodable {
  allMeshes: THREE.Mesh[];
  originalPositions: THREE.Vector3[];
  originalRotations: THREE.Euler[];
  deathVelocities: THREE.Vector3[];
  deathSpins: THREE.Vector3[];
}
function initExplosion(e: Explodable) {
  e.deathVelocities = e.allMeshes.map((m) => {
    const dx = m.position.x + (Math.random() - 0.5) * 0.5;
    const dz = m.position.z + (Math.random() - 0.5) * 0.5;
    return new THREE.Vector3(
      dx * 6 + (Math.random() - 0.5) * 3,
      Math.random() * 7 + 3,
      dz * 6 + (Math.random() - 0.5) * 3
    );
  });
  e.deathSpins = e.allMeshes.map(
    () =>
      new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      )
  );
}
function restoreModel(e: Explodable) {
  for (let i = 0; i < e.allMeshes.length; i++) {
    e.allMeshes[i].position.copy(e.originalPositions[i]);
    e.allMeshes[i].rotation.copy(e.originalRotations[i]);
    (
      e.allMeshes[i].material as THREE.MeshStandardMaterial
    ).emissiveIntensity = 0;
  }
}
function tickExplosion(e: Explodable, dt: number) {
  for (let i = 0; i < e.allMeshes.length; i++) {
    const m = e.allMeshes[i];
    const v = e.deathVelocities[i];
    if (!v) continue;
    v.y -= 18 * dt;
    m.position.x += v.x * dt;
    m.position.y += v.y * dt;
    m.position.z += v.z * dt;
    const s = e.deathSpins[i];
    m.rotation.x += s.x * dt;
    m.rotation.y += s.y * dt;
    m.rotation.z += s.z * dt;
    if (m.position.y < 0.05) {
      m.position.y = 0.05;
      v.y = Math.abs(v.y) * 0.3;
      v.x *= 0.7;
      v.z *= 0.7;
      s.multiplyScalar(0.7);
      if (Math.abs(v.y) < 0.5) v.y = 0;
    }
  }
}

// ---------------------------------------------------------------------------
// Remote player data
// ---------------------------------------------------------------------------
interface RemotePlayer extends PlayerModel, Explodable {
  nameSprite: THREE.Sprite;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  hp: number;
  alive: boolean;
  wasAlive: boolean;
  deathVelocities: THREE.Vector3[];
  deathSpins: THREE.Vector3[];
}

// ===========================================================================
// Particle Background
// ===========================================================================
function ParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let animId = 0;

    const particles: { x: number; y: number; vx: number; vy: number }[] = [];
    const cv = canvas; // narrow for closures
    function resize() {
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    for (let i = 0; i < 60; i++) {
      particles.push({
        x: Math.random() * cv.width,
        y: Math.random() * cv.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
      });
    }

    function draw() {
      animId = requestAnimationFrame(draw);
      ctx.clearRect(0, 0, cv.width, cv.height);

      // Draw connecting lines
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 150) {
            ctx.strokeStyle = `rgba(245,158,11,${0.08 * (1 - dist / 150)})`;
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }

      // Draw particles
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = cv.width;
        if (p.x > cv.width) p.x = 0;
        if (p.y < 0) p.y = cv.height;
        if (p.y > cv.height) p.y = 0;

        ctx.fillStyle = "rgba(245,158,11,0.4)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    draw();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
}

// ===========================================================================
// CRT Scanline Overlay
// ===========================================================================
function CRTOverlay() {
  return (
    <div
      className="fixed inset-0 pointer-events-none z-[1]"
      style={{
        background:
          "repeating-linear-gradient(0deg, rgba(0,0,0,0.06) 0px, rgba(0,0,0,0.06) 1px, transparent 1px, transparent 3px)",
        animation: "scanline-scroll 0.3s linear infinite",
      }}
    />
  );
}

// ===========================================================================
// Typewriter Title
// ===========================================================================
function TypewriterTitle() {
  const text = "46 STRIKE";
  const [displayed, setDisplayed] = useState("");
  const [showCursor, setShowCursor] = useState(true);

  useEffect(() => {
    let i = 0;
    const interval = setInterval(() => {
      i++;
      setDisplayed(text.slice(0, i));
      if (i >= text.length) clearInterval(interval);
    }, 100);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const blink = setInterval(() => setShowCursor((v) => !v), 500);
    return () => clearInterval(blink);
  }, []);

  return (
    <h1 className="text-5xl font-bold tracking-[0.3em] text-white font-mono">
      {displayed}
      <span
        className="inline-block w-[3px] h-[1em] bg-amber-500 ml-1 align-middle"
        style={{ opacity: showCursor ? 1 : 0 }}
      />
    </h1>
  );
}

// ===========================================================================
// Mini Map Preview (canvas-based top-down view for map cards)
// ===========================================================================
function MiniMapPreview({ mapData }: { mapData: MapData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const w = canvas.width;
    const h = canvas.height;
    const half = mapData.arenaSize / 2;
    const scale = w / mapData.arenaSize;

    function toX(x: number) {
      return (x + half) * scale;
    }
    function toZ(z: number) {
      return (z + half) * scale;
    }

    // Draw static map
    ctx.fillStyle = `#${mapData.floorColor.toString(16).padStart(6, "0")}`;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 0.5;
    const step = mapData.arenaSize / 10;
    for (let i = 0; i <= 10; i++) {
      const pos = i * step * scale;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(w, pos);
      ctx.stroke();
    }

    ctx.strokeStyle = `#${mapData.wallColor.toString(16).padStart(6, "0")}`;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    ctx.fillStyle = `#${mapData.wallColor.toString(16).padStart(6, "0")}`;
    for (const wall of mapData.walls) {
      const wx = toX(wall.x) - (wall.w * scale) / 2;
      const wz = toZ(wall.z) - (wall.d * scale) / 2;
      ctx.fillRect(wx, wz, wall.w * scale, wall.d * scale);
    }

    ctx.fillStyle = "rgba(255,255,255,0.15)";
    for (const plat of mapData.platforms) {
      const px = toX(plat.x) - (plat.w * scale) / 2;
      const pz = toZ(plat.z) - (plat.d * scale) / 2;
      ctx.fillRect(px, pz, plat.w * scale, plat.d * scale);
    }

    ctx.fillStyle = `#${mapData.crateColor.toString(16).padStart(6, "0")}`;
    for (const crate of mapData.crates) {
      const s = (crate.s ?? 1.5) * scale;
      const cx = toX(crate.x) - s / 2;
      const cz = toZ(crate.z) - s / 2;
      ctx.fillRect(cx, cz, s, s);
    }

    // Save static map as ImageData, then animate radar sweep
    const staticImg = ctx.getImageData(0, 0, w, h);
    let angle = 0;
    let animId = 0;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.sqrt(cx * cx + cy * cy);

    function drawRadar() {
      animId = requestAnimationFrame(drawRadar);
      ctx.putImageData(staticImg, 0, 0);

      // Radar sweep line
      angle += 0.02;
      const endX = cx + Math.cos(angle) * radius;
      const endY = cy + Math.sin(angle) * radius;

      const grad = ctx.createLinearGradient(cx, cy, endX, endY);
      grad.addColorStop(0, "rgba(0,255,0,0.5)");
      grad.addColorStop(1, "rgba(0,255,0,0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // Faint trailing arc
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius * 0.7, angle - 0.4, angle);
      ctx.closePath();
      const arcGrad = ctx.createConicGradient(angle - 0.4, cx, cy);
      arcGrad.addColorStop(0, "rgba(0,255,0,0)");
      arcGrad.addColorStop(1, "rgba(0,255,0,0.06)");
      ctx.fillStyle = arcGrad;
      ctx.fill();
    }
    drawRadar();

    return () => cancelAnimationFrame(animId);
  }, [mapData]);

  return (
    <canvas
      ref={canvasRef}
      width={200}
      height={200}
      className="w-full aspect-square rounded"
    />
  );
}

// ===========================================================================
// Map Card (with live player count via presence)
// ===========================================================================
function MapCard({
  map,
  onSelect,
  isMostActive,
  lobbyAudio,
  onPlayerCount,
}: {
  map: { id: string; name: string; mapData: string };
  onSelect: (mapId: string, mapData: MapData) => void;
  isMostActive: boolean;
  lobbyAudio: ReturnType<typeof createLobbyAudio>;
  onPlayerCount: (mapId: string, count: number) => void;
}) {
  const room = db.room("game", map.id);
  const { peers } = db.rooms.usePresence(room, {});
  const playerCount = Object.keys(peers).length;
  const parsedMapData: MapData = JSON.parse(map.mapData);

  useEffect(() => {
    onPlayerCount(map.id, playerCount);
  }, [playerCount, map.id, onPlayerCount]);

  return (
    <button
      onClick={() => {
        lobbyAudio.playSelectSound();
        onSelect(map.id, parsedMapData);
      }}
      onMouseEnter={() => lobbyAudio.playHoverBlip()}
      className={`group relative bg-[#252525] hover:bg-[#2f2f2f] border rounded overflow-hidden text-left
        transition-all duration-200
        hover:scale-[1.03] hover:shadow-[0_0_20px_rgba(245,158,11,0.25)]
        ${isMostActive ? "border-amber-400/80 shadow-[0_0_15px_rgba(245,158,11,0.2)]" : "border-[#3a3a3a] hover:border-amber-500/60"}`}
    >
      {/* HOT badge */}
      {playerCount > 0 && (
        <div className="absolute top-2 left-2 z-10 bg-gradient-to-r from-red-600 to-orange-500 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold text-white uppercase tracking-wider">
          HOT
        </div>
      )}

      {/* MOST ACTIVE label */}
      {isMostActive && playerCount > 0 && (
        <div className="absolute top-0 left-0 right-0 z-10 bg-gradient-to-r from-amber-600/90 to-yellow-500/90 text-center py-0.5 text-[9px] font-mono font-bold text-black uppercase tracking-widest">
          MOST ACTIVE
        </div>
      )}

      {/* Player count badge */}
      <div className="absolute top-2 right-2 z-10 bg-black/70 px-2 py-0.5 rounded text-xs font-mono text-amber-400 flex items-center gap-1">
        <span
          className={`inline-block w-1.5 h-1.5 rounded-full ${playerCount > 0 ? "bg-green-400 animate-pulse" : "bg-gray-500"}`}
        />
        {playerCount}
      </div>

      {/* Mini preview */}
      <div className="p-3 pb-0">
        <MiniMapPreview mapData={parsedMapData} />
      </div>

      {/* Map name */}
      <div className="p-3 pt-2">
        <h3 className="font-mono text-sm text-white group-hover:text-amber-400 tracking-wide uppercase transition-colors">
          {map.name}
        </h3>
        <p className="font-mono text-[10px] text-gray-500 mt-0.5">
          {parsedMapData.arenaSize}x{parsedMapData.arenaSize} •{" "}
          {parsedMapData.walls.length} walls •{" "}
          {parsedMapData.crates.length} crates
        </p>
      </div>
    </button>
  );
}

// ===========================================================================
// Map Select Lobby
// ===========================================================================
function MapSelect({
  onSelect,
}: {
  onSelect: (mapId: string, mapData: MapData) => void;
}) {
  const { isLoading, error, data } = db.useQuery({ maps: {} });
  const [playerCounts, setPlayerCounts] = useState<Record<string, number>>({});
  const [deploying, setDeploying] = useState<{ mapId: string; mapData: MapData; mapName: string } | null>(null);

  const lobbyAudioRef = useRef<ReturnType<typeof createLobbyAudio> | null>(null);
  if (!lobbyAudioRef.current) lobbyAudioRef.current = createLobbyAudio();
  const lobbyAudio = lobbyAudioRef.current;

  useEffect(() => {
    return () => lobbyAudio.stop();
  }, [lobbyAudio]);

  const handlePlayerCount = useCallback((mapId: string, count: number) => {
    setPlayerCounts((prev) => {
      if (prev[mapId] === count) return prev;
      return { ...prev, [mapId]: count };
    });
  }, []);

  const handleSelect = useCallback(
    (mapId: string, mapData: MapData) => {
      const mapName = data?.maps.find((m) => m.id === mapId)?.name ?? "UNKNOWN";
      setDeploying({ mapId, mapData, mapName });
      setTimeout(() => {
        lobbyAudio.stop();
        onSelect(mapId, mapData);
      }, 600);
    },
    [data, onSelect, lobbyAudio]
  );

  // Sort maps by player count (most active first)
  const sortedMaps = data
    ? [...data.maps].sort(
        (a, b) => (playerCounts[b.id] ?? 0) - (playerCounts[a.id] ?? 0)
      )
    : [];

  // Find most active map id
  const mostActiveId =
    sortedMaps.length > 0 && (playerCounts[sortedMaps[0].id] ?? 0) > 0
      ? sortedMaps[0].id
      : null;

  const totalOnline = Object.values(playerCounts).reduce((a, b) => a + b, 0);

  // Deploy transition overlay
  if (deploying) {
    return (
      <div className="fixed inset-0 bg-black z-50 flex flex-col items-center justify-center">
        <ParticleBackground />
        <CRTOverlay />
        <div className="relative z-10 text-center">
          <h2 className="text-4xl font-bold font-mono text-amber-400 tracking-[0.2em] mb-4">
            {deploying.mapName.toUpperCase()}
          </h2>
          <p className="text-lg font-mono text-amber-500/80 animate-pulse tracking-widest">
            DEPLOYING...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1a1a1a] flex flex-col items-center justify-center p-8 relative overflow-hidden">
      <ParticleBackground />
      <CRTOverlay />

      {/* Header */}
      <div className="text-center mb-10 relative z-10">
        <TypewriterTitle />
        <div className="w-32 h-0.5 bg-amber-500 mx-auto mt-3" />
        <p className="text-gray-500 text-sm font-mono mt-3 tracking-widest uppercase">
          Select Map
        </p>
        {totalOnline > 0 && (
          <p className="text-amber-400/70 text-xs font-mono mt-1">
            {totalOnline} player{totalOnline !== 1 ? "s" : ""} online
          </p>
        )}
      </div>

      {/* Loading / Error */}
      {isLoading && (
        <div className="text-gray-400 font-mono text-sm animate-pulse relative z-10">
          Loading maps...
        </div>
      )}
      {error && (
        <div className="text-red-400 font-mono text-sm relative z-10">
          Error loading maps: {error.message}
        </div>
      )}

      {/* Map grid */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 max-w-6xl w-full relative z-10">
          {sortedMaps.map((map) => (
            <MapCard
              key={map.id}
              map={map}
              onSelect={handleSelect}
              isMostActive={map.id === mostActiveId}
              lobbyAudio={lobbyAudio}
              onPlayerCount={handlePlayerCount}
            />
          ))}
        </div>
      )}

      {/* Footer */}
      <div className="mt-10 text-center relative z-10">
        <p className="text-gray-600 text-xs font-mono">
          WASD Move • Mouse Aim • Left Click Shoot • Headshots 2x Damage
        </p>
      </div>
    </div>
  );
}

// ===========================================================================
// Game Component (parameterized by map)
// ===========================================================================
function Game({
  mapId,
  mapData,
  onBack,
}: {
  mapId: string;
  mapData: MapData;
  onBack: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [locked, setLocked] = useState(false);
  const [kills, setKills] = useState(0);
  const [hitMarker, setHitMarker] = useState(false);
  const [myHp, setMyHp] = useState(MAX_HP);
  const [myAlive, setMyAlive] = useState(true);
  const [killFeed, setKillFeed] = useState<
    { id: number; headshot: boolean }[]
  >([]);
  const killIdRef = useRef(0);
  const [killStreak, setKillStreak] = useState<{ label: string; id: number } | null>(null);
  const killStreakIdRef = useRef(0);
  const killTimestampsRef = useRef<number[]>([]);

  // Stable player identity
  const [myColor] = useState(
    () => PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)]
  );
  const [myName] = useState(
    () =>
      `Player-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
  );
  const arenaHalf = mapData.arenaSize / 2;
  const [spawnX] = useState(() =>
    randRange(-arenaHalf + 5, arenaHalf - 5)
  );
  const [spawnZ] = useState(() =>
    randRange(-arenaHalf + 5, arenaHalf - 5)
  );

  // -------------------------------------------------------------------------
  // Instant: room scoped to mapId
  // -------------------------------------------------------------------------
  const room = db.room("game", mapId);
  const {
    peers,
    user: myPresence,
    publishPresence,
  } = db.rooms.usePresence(room, {
    initialPresence: {
      x: spawnX,
      z: spawnZ,
      yaw: 0,
      hp: MAX_HP,
      alive: true,
      color: myColor,
      name: myName,
    },
  });
  const publishDamage = db.rooms.usePublishTopic(room, "damage");
  const publishShotFired = db.rooms.usePublishTopic(room, "shotFired");

  // Refs for bridging React hooks <-> Three.js game loop
  const peersRef = useRef(peers);
  const publishPresenceRef = useRef(publishPresence);
  const publishDamageRef = useRef(publishDamage);
  const publishShotFiredRef = useRef(publishShotFired);
  const myHpRef = useRef(myHp);
  const myAliveRef = useRef(myAlive);
  const myPeerIdRef = useRef<string | null>(null);
  const shakeTimerRef = useRef(0);
  const respawnFlagRef = useRef(false);
  const audioRef = useRef<ReturnType<typeof createAudio> | null>(null);

  useEffect(() => {
    peersRef.current = peers;
  }, [peers]);
  useEffect(() => {
    publishPresenceRef.current = publishPresence;
  }, [publishPresence]);
  useEffect(() => {
    publishDamageRef.current = publishDamage;
  }, [publishDamage]);
  useEffect(() => {
    publishShotFiredRef.current = publishShotFired;
  }, [publishShotFired]);
  useEffect(() => {
    if (myPresence?.peerId) myPeerIdRef.current = myPresence.peerId;
  }, [myPresence]);

  // ---- incoming damage topic ----
  db.rooms.useTopicEffect(room, "damage", (data) => {
    if (!myPeerIdRef.current) return;
    if (data.targetPeerId !== myPeerIdRef.current) return;
    if (!myAliveRef.current) return;

    const newHp = Math.max(0, myHpRef.current - data.amount);
    myHpRef.current = newHp;
    setMyHp(newHp);
    shakeTimerRef.current = 0.15;
    audioRef.current?.playGotHit();

    if (newHp <= 0) {
      myAliveRef.current = false;
      setMyAlive(false);
      setTimeout(() => {
        myHpRef.current = MAX_HP;
        myAliveRef.current = true;
        setMyHp(MAX_HP);
        setMyAlive(true);
        respawnFlagRef.current = true;
      }, RESPAWN_DELAY * 1000);
    }
  });

  // ---- distant shot sound ----
  db.rooms.useTopicEffect(room, "shotFired", () => {
    audioRef.current?.playDistantShot();
  });

  // =========================================================================
  // Three.js (one-time setup)
  // =========================================================================
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const audio = createAudio();
    audioRef.current = audio;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(mapData.skyColor);
    scene.fog = new THREE.FogExp2(
      mapData.skyColor,
      mapData.fogDensity ?? 0.012
    );
    const camera = new THREE.PerspectiveCamera(
      80,
      window.innerWidth / window.innerHeight,
      0.1,
      200
    );
    camera.position.set(spawnX, PLAYER_HEIGHT, spawnZ);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    scene.add(new THREE.HemisphereLight(0x87ceeb, 0x556655, 0.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.0);
    sun.position.set(15, 30, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.left = -40;
    sun.shadow.camera.right = 40;
    sun.shadow.camera.top = 40;
    sun.shadow.camera.bottom = -40;
    scene.add(sun);

    // Arena (parameterized)
    const collidables: THREE.Box3[] = [];
    buildArena(scene, collidables, mapData);

    // Validate initial spawn — teleport if stuck inside an obstacle
    if (collidesAt(camera.position.x, camera.position.z, collidables)) {
      const safe = randomSpawn(mapData.arenaSize, collidables);
      camera.position.set(safe.x, PLAYER_HEIGHT, safe.z);
    }

    // Gun + muzzle flash
    const gun = createGun(camera);
    scene.add(camera);
    const muzzleFlash = new THREE.PointLight(0xffaa33, 0, 3);
    muzzleFlash.position.set(0.22, -0.18, -0.82);
    camera.add(muzzleFlash);

    // Remote players map
    const remotePlayers = new Map<string, RemotePlayer>();

    // Input
    const keys: Record<string, boolean> = {};
    let pitch = 0;
    let yaw = 0;
    let recoilTimer = 0;
    let muzzleTimer = 0;
    let presenceTimer = 0;

    function onPointerLockChange() {
      setLocked(document.pointerLockElement === renderer.domElement);
    }
    document.addEventListener("pointerlockchange", onPointerLockChange);
    function onMouseMove(e: MouseEvent) {
      if (document.pointerLockElement !== renderer.domElement) return;
      yaw -= e.movementX * MOUSE_SENS;
      pitch -= e.movementY * MOUSE_SENS;
      pitch = Math.max(
        -Math.PI / 2 + 0.01,
        Math.min(Math.PI / 2 - 0.01, pitch)
      );
    }
    document.addEventListener("mousemove", onMouseMove);
    function onKeyDown(e: KeyboardEvent) {
      keys[e.code] = true;
    }
    function onKeyUp(e: KeyboardEvent) {
      keys[e.code] = false;
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    // Raycaster
    const raycaster = new THREE.Raycaster();
    raycaster.far = 100;

    // Fire rate cooldown
    let lastShotTime = 0;

    // Footstep timer
    let stepTimer = 0;

    // Bullet tracers
    const tracers: { line: THREE.Line; age: number; maxAge: number }[] = [];

    // Floating damage numbers
    const dmgNumbers: { sprite: THREE.Sprite; age: number; vy: number }[] = [];

    function createDamageNumber(
      position: THREE.Vector3,
      amount: number,
      headshot: boolean
    ) {
      const canvas = document.createElement("canvas");
      canvas.width = 128;
      canvas.height = 48;
      const c = canvas.getContext("2d")!;
      c.font = "bold 32px monospace";
      c.textAlign = "center";
      c.textBaseline = "middle";
      if (headshot) {
        c.fillStyle = "#ff3333";
        c.fillText(`+${amount} HEADSHOT!`, 64, 24);
      } else {
        c.fillStyle = "#ffdd00";
        c.fillText(`+${amount}`, 64, 24);
      }
      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthTest: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(position);
      sprite.position.y += 2.2;
      sprite.scale.set(1.5, 0.6, 1);
      scene.add(sprite);
      dmgNumbers.push({ sprite, age: 0, vy: 2.5 });
    }

    function createTracer(from: THREE.Vector3, to: THREE.Vector3) {
      const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
      const mat = new THREE.LineBasicMaterial({
        color: 0xffdd00,
        transparent: true,
        opacity: 0.8,
      });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      tracers.push({ line, age: 0, maxAge: 0.15 });
    }

    function shoot() {
      if (document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock();
        return;
      }
      if (!myAliveRef.current) return;

      // Fire rate cooldown
      const now = performance.now();
      if (now - lastShotTime < 250) return;
      lastShotTime = now;

      audio.playShoot();
      publishShotFiredRef.current({});
      recoilTimer = 0.1;
      muzzleTimer = 0.05;
      muzzleFlash.intensity = 3;

      raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      const hitTargets: THREE.Object3D[] = [];
      const meshOwner = new Map<THREE.Object3D, string>();
      for (const [pid, rp] of remotePlayers) {
        if (rp.alive) {
          for (const m of rp.allMeshes) {
            hitTargets.push(m);
            meshOwner.set(m, pid);
          }
        }
      }
      const hits = raycaster.intersectObjects(hitTargets);

      // Tracer: from gun tip to hit point or max range
      const tracerFrom = camera.position.clone();
      const tracerDir = raycaster.ray.direction.clone();
      const tracerTo =
        hits.length > 0
          ? hits[0].point.clone()
          : tracerFrom.clone().add(tracerDir.multiplyScalar(100));
      createTracer(tracerFrom, tracerTo);

      if (hits.length > 0) {
        const obj = hits[0].object;
        const pid = meshOwner.get(obj);
        if (pid) {
          const rp = remotePlayers.get(pid)!;
          const headshot = obj === rp.headMesh;
          const dmg = headshot ? SHOT_DAMAGE * 2 : SHOT_DAMAGE;
          publishDamageRef.current({
            targetPeerId: pid,
            amount: dmg,
            headshot,
          });
          audio.playHit();
          setHitMarker(true);
          setTimeout(() => setHitMarker(false), 100);

          // Floating damage number
          createDamageNumber(hits[0].point, dmg, headshot);

          // Estimate kill from stale HP
          if (rp.hp - dmg <= 0) {
            audio.playKill();
            setKills((k) => k + 1);
            const fid = killIdRef.current++;
            setKillFeed((f) => [...f, { id: fid, headshot }]);
            setTimeout(
              () =>
                setKillFeed((f) => f.filter((x) => x.id !== fid)),
              2000
            );

            // Kill streak tracking
            const now2 = performance.now();
            killTimestampsRef.current.push(now2);
            killTimestampsRef.current = killTimestampsRef.current.filter(
              (t) => now2 - t < 4000
            );
            const streakCount = killTimestampsRef.current.length;
            if (streakCount >= 2) {
              const labels = [
                "",
                "",
                "DOUBLE KILL",
                "TRIPLE KILL",
                "ULTRA KILL",
                "RAMPAGE",
              ];
              const label =
                streakCount < labels.length
                  ? labels[streakCount]
                  : "GODLIKE";
              const sid = killStreakIdRef.current++;
              setKillStreak({ label, id: sid });
              setTimeout(() => {
                setKillStreak((cur) =>
                  cur && cur.id === sid ? null : cur
                );
              }, 2000);
            }
          }
        }
      }
    }

    function onMouseDown(e: MouseEvent) {
      if (e.button === 0) shoot();
    }
    document.addEventListener("mousedown", onMouseDown);
    function onCtx(e: MouseEvent) {
      e.preventDefault();
    }
    renderer.domElement.addEventListener("contextmenu", onCtx);
    function onResize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
    window.addEventListener("resize", onResize);

    // -----------------------------------------------------------------------
    // Game loop
    // -----------------------------------------------------------------------
    const clock = new THREE.Clock();
    let animId = 0;

    function gameLoop() {
      animId = requestAnimationFrame(gameLoop);
      const dt = Math.min(clock.getDelta(), 0.05);

      // Camera rotation
      camera.rotation.order = "YXZ";
      camera.rotation.set(pitch, yaw, 0);

      // Screen shake
      if (shakeTimerRef.current > 0) {
        const si = (shakeTimerRef.current / 0.15) * 0.025;
        camera.rotation.x += (Math.random() - 0.5) * si;
        camera.rotation.y += (Math.random() - 0.5) * si;
        shakeTimerRef.current -= dt;
      }

      // Respawn teleport
      if (respawnFlagRef.current) {
        const sp = randomSpawn(mapData.arenaSize, collidables);
        camera.position.set(sp.x, PLAYER_HEIGHT, sp.z);
        respawnFlagRef.current = false;
      }

      // Movement (only when alive)
      if (
        document.pointerLockElement === renderer.domElement &&
        myAliveRef.current
      ) {
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(0, yaw, 0)
        );
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
        const rgt = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
        const mv = new THREE.Vector3();
        if (keys["KeyW"]) mv.add(fwd);
        if (keys["KeyS"]) mv.sub(fwd);
        if (keys["KeyD"]) mv.add(rgt);
        if (keys["KeyA"]) mv.sub(rgt);
        if (mv.lengthSq() > 0) {
          mv.normalize().multiplyScalar(MOVE_SPEED * dt);
          const nx = camera.position.x + mv.x;
          const nz = camera.position.z + mv.z;
          if (!collidesAt(nx, camera.position.z, collidables))
            camera.position.x = nx;
          if (!collidesAt(camera.position.x, nz, collidables))
            camera.position.z = nz;

          // Footstep sounds
          stepTimer += dt;
          if (stepTimer >= 0.35) {
            stepTimer = 0;
            audio.playFootstep();
          }
        } else {
          stepTimer = 0;
        }
      }

      // Gun recoil
      if (recoilTimer > 0) {
        recoilTimer -= dt;
        const t = Math.max(0, recoilTimer) / 0.1;
        gun.position.z = -0.38 + t * 0.06;
        gun.rotation.x = -t * 0.12;
      } else {
        gun.position.z = -0.38;
        gun.rotation.x = 0;
      }
      if (muzzleTimer > 0) muzzleTimer -= dt;
      else muzzleFlash.intensity = 0;

      // -------------------------------------------------------------------
      // Sync remote players with presence
      // -------------------------------------------------------------------
      const peerData = peersRef.current;
      const livePids = new Set(Object.keys(peerData));

      // Remove departed
      for (const [pid, rp] of remotePlayers) {
        if (!livePids.has(pid)) {
          scene.remove(rp.group);
          remotePlayers.delete(pid);
        }
      }

      // Add / update
      for (const pid of livePids) {
        const pd = peerData[pid];
        let rp = remotePlayers.get(pid);

        if (!rp) {
          const color = pd.color ?? 0xcc3333;
          const pos = new THREE.Vector3(pd.x ?? 0, 0, pd.z ?? 0);
          const model = createPlayerModel(pos, color);
          scene.add(model.group);
          const ns = createNameSprite(pd.name ?? "Player");
          ns.position.y = 2.45;
          model.group.add(ns);

          rp = {
            ...model,
            nameSprite: ns,
            targetX: pd.x ?? 0,
            targetZ: pd.z ?? 0,
            targetYaw: pd.yaw ?? 0,
            hp: pd.hp ?? MAX_HP,
            alive: pd.alive !== false,
            wasAlive: pd.alive !== false,
            deathVelocities: [],
            deathSpins: [],
          };
          remotePlayers.set(pid, rp);
        }

        // Update targets
        rp.targetX = pd.x ?? rp.targetX;
        rp.targetZ = pd.z ?? rp.targetZ;
        rp.targetYaw = pd.yaw ?? rp.targetYaw;
        rp.hp = pd.hp ?? rp.hp;
        rp.alive = pd.alive !== false;

        // Death transition
        if (!rp.alive && rp.wasAlive) {
          initExplosion(rp);
        }
        // Respawn transition
        if (rp.alive && !rp.wasAlive) {
          restoreModel(rp);
          rp.hpSprite.visible = true;
          rp.nameSprite.visible = true;
        }
        rp.wasAlive = rp.alive;

        // Refresh HP bar
        refreshHPBar(rp.hpSprite, rp.hpCanvas, rp.hp);
      }

      // -------------------------------------------------------------------
      // Animate remote players
      // -------------------------------------------------------------------
      for (const [, rp] of remotePlayers) {
        if (rp.alive) {
          const lf = 1 - Math.pow(0.00001, dt);
          rp.group.position.x = THREE.MathUtils.lerp(
            rp.group.position.x,
            rp.targetX,
            lf
          );
          rp.group.position.z = THREE.MathUtils.lerp(
            rp.group.position.z,
            rp.targetZ,
            lf
          );
          // Shortest-arc yaw interpolation
          let yd = rp.targetYaw - rp.group.rotation.y;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          rp.group.rotation.y += yd * lf;
        } else {
          tickExplosion(rp, dt);
          rp.hpSprite.visible = false;
          rp.nameSprite.visible = false;
        }
      }

      // -------------------------------------------------------------------
      // Publish own presence
      // -------------------------------------------------------------------
      presenceTimer += dt;
      if (presenceTimer >= PRESENCE_INTERVAL) {
        presenceTimer = 0;
        publishPresenceRef.current({
          x: camera.position.x,
          z: camera.position.z,
          yaw,
          hp: myHpRef.current,
          alive: myAliveRef.current,
          color: myColor,
          name: myName,
        });
      }

      // -------------------------------------------------------------------
      // Update bullet tracers
      // -------------------------------------------------------------------
      for (let i = tracers.length - 1; i >= 0; i--) {
        const tr = tracers[i];
        tr.age += dt;
        const opacity = 1 - tr.age / tr.maxAge;
        (tr.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, opacity);
        if (tr.age >= tr.maxAge) {
          scene.remove(tr.line);
          tr.line.geometry.dispose();
          (tr.line.material as THREE.LineBasicMaterial).dispose();
          tracers.splice(i, 1);
        }
      }

      // -------------------------------------------------------------------
      // Update floating damage numbers
      // -------------------------------------------------------------------
      for (let i = dmgNumbers.length - 1; i >= 0; i--) {
        const dn = dmgNumbers[i];
        dn.age += dt;
        dn.vy -= 3 * dt; // gravity
        dn.sprite.position.y += dn.vy * dt;
        const alpha = 1 - dn.age / 1.0;
        (dn.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, alpha);
        if (dn.age >= 1.0) {
          scene.remove(dn.sprite);
          (dn.sprite.material as THREE.SpriteMaterial).map?.dispose();
          (dn.sprite.material as THREE.SpriteMaterial).dispose();
          dmgNumbers.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    }
    gameLoop();

    return () => {
      cancelAnimationFrame(animId);
      document.removeEventListener(
        "pointerlockchange",
        onPointerLockChange
      );
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("mousedown", onMouseDown);
      renderer.domElement.removeEventListener("contextmenu", onCtx);
      window.removeEventListener("resize", onResize);
      for (const tr of tracers) {
        scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.LineBasicMaterial).dispose();
      }
      for (const dn of dmgNumbers) {
        scene.remove(dn.sprite);
        (dn.sprite.material as THREE.SpriteMaterial).map?.dispose();
        (dn.sprite.material as THREE.SpriteMaterial).dispose();
      }
      renderer.dispose();
      container.removeChild(renderer.domElement);
      audio.ctx.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // =========================================================================
  // UI
  // =========================================================================
  const playerCount = Object.keys(peers).length + 1;

  return (
    <div ref={containerRef} className="w-screen h-screen relative">
      {/* Crosshair */}
      {locked && myAlive && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center z-10">
          <div className="relative w-8 h-8">
            <div
              className={`absolute left-1/2 -translate-x-1/2 w-[2px] h-[10px] ${hitMarker ? "bg-red-500" : "bg-[#00ff00]"}`}
              style={{ top: 0 }}
            />
            <div
              className={`absolute left-1/2 -translate-x-1/2 w-[2px] h-[10px] ${hitMarker ? "bg-red-500" : "bg-[#00ff00]"}`}
              style={{ bottom: 0 }}
            />
            <div
              className={`absolute top-1/2 -translate-y-1/2 h-[2px] w-[10px] ${hitMarker ? "bg-red-500" : "bg-[#00ff00]"}`}
              style={{ left: 0 }}
            />
            <div
              className={`absolute top-1/2 -translate-y-1/2 h-[2px] w-[10px] ${hitMarker ? "bg-red-500" : "bg-[#00ff00]"}`}
              style={{ right: 0 }}
            />
            <div
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[2px] h-[2px] ${hitMarker ? "bg-red-500" : "bg-[#00ff00]"}`}
            />
          </div>
        </div>
      )}

      {/* Hit marker X */}
      {hitMarker && locked && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center z-20">
          <div className="relative w-5 h-5 opacity-80">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[18px] h-[2px] bg-white rotate-45" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[18px] h-[2px] bg-white -rotate-45" />
          </div>
        </div>
      )}

      {/* HUD: players */}
      {locked && (
        <div className="fixed top-6 left-6 pointer-events-none z-10">
          <div className="bg-black/60 px-4 py-2 font-mono text-sm text-white rounded">
            PLAYERS: {playerCount}
          </div>
        </div>
      )}

      {/* HUD: kills */}
      {locked && (
        <div className="fixed top-6 right-6 pointer-events-none z-10">
          <div className="bg-black/60 px-4 py-2 font-mono text-sm text-white rounded">
            KILLS: {kills}
          </div>
        </div>
      )}

      {/* Kill feed */}
      {locked && killFeed.length > 0 && (
        <div className="fixed top-16 right-6 pointer-events-none z-10 space-y-1">
          {killFeed.map((item) => (
            <div
              key={item.id}
              className={`px-3 py-1 font-mono text-xs rounded animate-pulse ${
                item.headshot
                  ? "bg-red-600/80 text-yellow-200"
                  : "bg-black/60 text-white"
              }`}
            >
              {item.headshot ? "HEADSHOT KILL" : "ENEMY KILLED"}
            </div>
          ))}
        </div>
      )}

      {/* Own HP bar */}
      {locked && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 pointer-events-none z-10">
          <div className="bg-black/60 px-4 py-2 rounded">
            <div className="w-64 h-3 bg-gray-700 rounded overflow-hidden">
              <div
                className="h-full rounded transition-all duration-150"
                style={{
                  width: `${myHp}%`,
                  backgroundColor:
                    myHp > 50
                      ? "#4f4"
                      : myHp > 25
                        ? "#ff0"
                        : "#f44",
                }}
              />
            </div>
            <div className="text-white text-xs font-mono text-center mt-1">
              {myHp} HP
            </div>
          </div>
        </div>
      )}

      {/* Kill streak announcement */}
      {killStreak && locked && (
        <div className="fixed inset-0 pointer-events-none z-20 flex items-center justify-center">
          <div
            className="text-center animate-pulse"
            style={{
              textShadow: "0 0 30px rgba(245,158,11,0.8), 0 0 60px rgba(245,158,11,0.4)",
            }}
          >
            <span className="text-5xl font-bold font-mono text-amber-400 tracking-widest">
              {killStreak.label}
            </span>
          </div>
        </div>
      )}

      {/* Death screen */}
      {!myAlive && locked && (
        <div className="fixed inset-0 pointer-events-none z-25 flex items-center justify-center">
          <div className="absolute inset-0 bg-red-900/50" />
          <div className="relative text-center">
            <h2 className="text-5xl font-bold text-red-400 mb-4">
              YOU DIED
            </h2>
            <p className="text-white/80 text-lg">Respawning...</p>
          </div>
        </div>
      )}

      {/* Start Screen / Pause */}
      {!locked && (
        <div
          className="fixed inset-0 flex flex-col items-center justify-center bg-black/70 z-30 cursor-pointer"
          onClick={() =>
            containerRef.current
              ?.querySelector("canvas")
              ?.requestPointerLock()
          }
        >
          <h1 className="text-6xl font-bold tracking-widest text-white mb-2">
            46 STRIKE
          </h1>
          <p className="text-gray-400 text-lg mb-2">
            MULTIPLAYER EDITION
          </p>
          <p className="text-gray-500 text-sm mb-8">
            {playerCount} player{playerCount !== 1 ? "s" : ""} online
          </p>
          <div className="text-white text-lg animate-pulse">
            Click to Play
          </div>
          <div className="mt-8 text-gray-500 text-sm space-y-1 text-center">
            <p>WASD - Move</p>
            <p>Mouse - Aim</p>
            <p>Left Click - Shoot</p>
            <p>Headshots deal 2x damage</p>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onBack();
            }}
            className="mt-6 px-6 py-2 bg-amber-600 hover:bg-amber-500 text-black font-mono text-sm tracking-wider uppercase rounded transition-colors"
          >
            Back to Maps
          </button>
        </div>
      )}
    </div>
  );
}

// ===========================================================================
// Top-level App: routes between MapSelect and Game
// ===========================================================================
export default function App() {
  const [selected, setSelected] = useState<{
    mapId: string;
    mapData: MapData;
  } | null>(null);

  const handleSelect = useCallback(
    (mapId: string, mapData: MapData) => {
      setSelected({ mapId, mapData });
    },
    []
  );

  const handleBack = useCallback(() => {
    setSelected(null);
  }, []);

  if (selected) {
    return (
      <Game
        key={selected.mapId}
        mapId={selected.mapId}
        mapData={selected.mapData}
        onBack={handleBack}
      />
    );
  }

  return <MapSelect onSelect={handleSelect} />;
}
