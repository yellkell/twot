/**
 * THE UNDERPASS — the backstreet night court that replaced the old Lakeside
 * Sports Pavilion when the game went gritty. Same bones, new city:
 *
 *  - the glazed hall, lake, sailboats and mountains are GONE — the court is
 *    an asphalt lot under a concrete flyover, walled in graffiti brick, with
 *    a huge chrome-and-neon TWOT mural on the wall the whole arc faces;
 *  - sodium floods hang off the flyover deck, street lamps line the lot,
 *    neon signs buzz on the walls (one letter always dead), and a lit city
 *    skyline rings the dark past the perimeter;
 *  - the LED scoreboard still runs the live TWOT feed (redrawn by
 *    PavilionSystem) — down here the stats are the whole point;
 *  - everything hangs off ONE root group parented into arena-root, so the
 *    lot re-anchors with the court when the rotation law moves you;
 *  - `setPavilionView` toggles the whole thing against passthrough:
 *    visibility, fog, tone mapping and a one-shot static shadow re-bake.
 *
 * Fully procedural, except the menu theme: every texture is painted into a
 * canvas at load.
 */

import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type Object3D,
  type Texture,
  type ToneMapping,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { World } from '@iwsdk/core';
import { applyRealismRenderer, bakeEnvironment, onTick, runTicks, skyDome, type SkySpec } from './realism.js';
import {
  asphalt,
  cityscape,
  concreteTexture,
  glowSprite,
  graffitiBrick,
  neonSign,
  paintedMetal,
  srand,
  twotMural,
} from './textures.js';

// ----------------------------------------------------------------------------
// Layout & palette
// ----------------------------------------------------------------------------

/** The lot: same envelope the old hall filled — 26 m wide, 34 m deep. */
const LOT = { hx: 13, hz: 17 };
/** Flyover deck: underside height and the z-band it covers (court end). */
const DECK = { y: 8.0, thick: 1.2, zFrom: -17.5, zTo: -3.5 };

/**
 * Arena-local z of the lot centre. The lot is 34 m deep; this offset parks
 * the WHOLE court setup at the far end of it — the fence stands ~5 m in
 * front of the mural wall, with the scoreboard filling the gap behind the
 * cage — and the rest of the asphalt opens out behind the attackers.
 */
export const PAVILION_OFFSET_Z = 10.5;

let seed = 77;
const rand = (min: number, max: number) => {
  seed = (seed * 16807) % 2147483647;
  return min + ((seed & 0xffff) / 0x10000) * (max - min);
};

function mergeInto(material: MeshStandardMaterial, meshes: Mesh[], shadows = true): Mesh {
  const geoms = meshes.map((m) => {
    m.updateMatrix();
    return m.geometry.applyMatrix4(m.matrix);
  });
  const merged = new Mesh(mergeGeometries(geoms, false)!, material);
  merged.castShadow = shadows;
  merged.receiveShadow = true;
  return merged;
}

/** Light-polluted city night: smog-sodium horizon, a cold high moon. */
const SKY: SkySpec = {
  top: '#03040a',
  mid: '#0a1024',
  horizon: '#38222e',
  sunDirection: new Vector3(-0.35, 0.72, -0.45),
  sunColor: '#cdd8f6',
  sunSize: 0.99985,
  haloPower: 160,
  haloStrength: 0.22,
};

// ----------------------------------------------------------------------------
// Public surface
// ----------------------------------------------------------------------------

export interface PavilionRig {
  /** Everything — parent into arena-root and toggle visible. */
  root: Group;
  /** The live scoreboard canvas: redraw + set scoreTexture.needsUpdate. */
  scoreCanvas: HTMLCanvasElement;
  scoreTexture: CanvasTexture;
  /** Ambient drifters (drones, lamp glows) animated by tickPavilion. */
  drifters: Object3D[];
}

let rig: PavilionRig | null = null;
let envMap: Texture | null = null;
let priorToneMapping: ToneMapping | null = null;
let priorExposure = 1;
let priorEnvironment: Texture | null = null;

/** Build once (hidden); returns the rig. */
export function buildPavilion(world: World): PavilionRig {
  if (rig) return rig;
  srand(0x51ab);
  envMap = bakeEnvironment(world, SKY);

  const root = new Group();
  root.name = 'pavilion';
  root.position.z = PAVILION_OFFSET_Z;

  const drifters: Object3D[] = [];
  buildFloor(root);
  buildWalls(root);
  buildFlyover(root);
  buildNeon(root);
  buildStreetFurniture(root, drifters);
  const score = buildScoreboard(root);
  buildSkyline(root);
  buildDrones(root, drifters);
  root.add(skyDome(SKY));
  buildLights(root);

  // Per-material environment map: reflections work regardless of who owns
  // scene.environment, and passthrough materials are never touched.
  root.traverse((o) => {
    const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
    if (mat && mat.isMeshStandardMaterial) mat.envMap = envMap;
  });

  root.visible = false;
  rig = { root, scoreCanvas: score.canvas, scoreTexture: score.texture, drifters };
  return rig;
}

/**
 * Flip between the underpass backdrop and passthrough. Captures the
 * renderer/scene state the first time it takes over so passthrough gets
 * back exactly what it had.
 */
export function setPavilionView(world: World, view: 'pavilion' | 'passthrough'): void {
  if (!rig) return;
  const renderer = world.renderer;
  const scene = world.scene;
  if (view === 'pavilion') {
    if (priorToneMapping === null) {
      priorToneMapping = renderer.toneMapping;
      priorExposure = renderer.toneMappingExposure;
      priorEnvironment = (scene.environment as Texture | null) ?? null;
    }
    applyRealismRenderer(world, 1.0);
    renderer.shadowMap.needsUpdate = true; // one-shot bake now we're visible
    scene.fog = new Fog('#0a0c14', 45, 420);
    rig.root.visible = true;
  } else {
    rig.root.visible = false;
    scene.fog = null;
    if (priorToneMapping !== null) {
      renderer.toneMapping = priorToneMapping ?? NoToneMapping;
      renderer.toneMappingExposure = priorExposure;
      scene.environment = priorEnvironment;
    }
  }
}

const _head = new Vector3();

/** Ambient life: neon buzz, drones drifting, lamp glows billboarding. */
export function tickPavilion(delta: number, time: number, headWorld: Vector3 | null): void {
  if (!rig || !rig.root.visible) return;
  runTicks(delta, time);
  if (headWorld) _head.copy(headWorld);
  for (const obj of rig.drifters) {
    const d = obj.userData;
    if (d.baseX === undefined) {
      d.baseX = obj.position.x;
      d.baseY = obj.position.y;
      d.baseZ = obj.position.z;
    }
    const phase = (d.phase as number) ?? 0;
    obj.position.y = d.baseY + Math.sin(time * ((d.bobSpeed as number) ?? 0.25) + phase) * ((d.bobAmp as number) ?? 0.4);
    const driftAmp = (d.driftAmp as number) ?? 0;
    if (driftAmp > 0) {
      const driftSpeed = (d.driftSpeed as number) ?? 0.04;
      obj.position.x = d.baseX + Math.sin(time * driftSpeed + phase) * driftAmp;
      obj.position.z = d.baseZ + Math.cos(time * driftSpeed * 0.7 + phase) * driftAmp;
    }
    if (d.swayAmp) {
      obj.rotation.z = Math.sin(time * ((d.swaySpeed as number) ?? 0.4) + phase) * (d.swayAmp as number);
    }
    if (d.billboard && headWorld) {
      obj.rotation.y = Math.atan2(_head.x - obj.position.x, _head.z - obj.position.z);
    }
  }
}

// ----------------------------------------------------------------------------
// Floor: one big rained-on asphalt lot + the spray-marked play pad
// ----------------------------------------------------------------------------

function buildFloor(root: Group): void {
  const tarmac = asphalt();
  for (const t of [tarmac.map, tarmac.normalMap!, tarmac.roughnessMap!]) t.repeat.set(4.2, 5.5);
  const lotMat = new MeshStandardMaterial({
    map: tarmac.map,
    normalMap: tarmac.normalMap,
    roughnessMap: tarmac.roughnessMap,
    roughness: 1,
    envMapIntensity: 0.6, // the puddles borrow the night for their shine
  });
  const g = new PlaneGeometry(LOT.hx * 2, LOT.hz * 2);
  g.rotateX(-Math.PI / 2);
  const lot = new Mesh(g, lotMat);
  // Sits nearly a full pedestal below the game's floor plane so the octagon
  // platforms (tops at y = 0, the real floor you stand on) rise almost their
  // whole height out of it — same law the old deck obeyed.
  lot.position.y = -0.125;
  lot.receiveShadow = true;
  root.add(lot);

  // The play pad: a spray-painted boundary burning faint cyan on the tar,
  // with the game's name stencilled at centre. Covers goal, fence, arc.
  const pad = document.createElement('canvas');
  pad.width = 1024;
  pad.height = 640;
  const ctx = pad.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 640);
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#2fd9ff';
  ctx.shadowBlur = 26;
  ctx.strokeStyle = 'rgba(47,217,255,0.85)';
  ctx.lineWidth = 10;
  ctx.strokeRect(28, 28, 1024 - 56, 640 - 56);
  ctx.shadowBlur = 0;
  // Corner ticks, hand-sprayed heavier.
  ctx.lineWidth = 16;
  for (const [cx, cy, sx, sy] of [
    [28, 28, 1, 1], [996, 28, -1, 1], [28, 612, 1, -1], [996, 612, -1, -1],
  ] as Array<[number, number, number, number]>) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 90, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * 90);
    ctx.stroke();
  }
  ctx.font = `900 130px 'Bahnschrift', 'Arial Narrow', sans-serif-condensed, 'Impact', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(238,246,250,0.08)';
  ctx.fillText('T W O T', 512, 330);
  const padTex = new CanvasTexture(pad);
  padTex.minFilter = LinearFilter;
  padTex.colorSpace = SRGBColorSpace;
  const padMesh = new Mesh(
    new PlaneGeometry(17, 10.5),
    new MeshBasicMaterial({ map: padTex, transparent: true, depthWrite: false }),
  );
  padMesh.rotation.x = -Math.PI / 2;
  // Covers arena-local z −3.5…+7 (goal, fence, whole arc) → lot-local.
  padMesh.position.set(0, -0.11, -8.75);
  root.add(padMesh);
}

// ----------------------------------------------------------------------------
// Walls: the hero mural behind the cage + graffiti brick down both sides
// ----------------------------------------------------------------------------

function buildWalls(root: Group): void {
  const conc = concreteTexture('#55534e');
  conc.map.repeat.set(8, 1.6);
  const concMat = new MeshStandardMaterial({
    map: conc.map,
    normalMap: conc.normalMap,
    roughness: 0.95,
  });

  // Far wall: a concrete slab wearing the TWOT mural, the wall every
  // attacker stares at past the goal.
  const backer = new Mesh(new BoxGeometry(LOT.hx * 2 + 0.8, 7.2, 0.5), concMat);
  backer.position.set(0, 3.35, -LOT.hz + 0.05);
  backer.receiveShadow = true;
  root.add(backer);
  const mural = twotMural();
  const muralMesh = new Mesh(
    new PlaneGeometry(LOT.hx * 2, 6.6),
    new MeshStandardMaterial({
      map: mural.map,
      roughnessMap: mural.roughnessMap,
      roughness: 1,
      // The piece reads under its own pride at night — faint self-light.
      emissiveMap: mural.map,
      emissive: new Color('#ffffff'),
      emissiveIntensity: 0.22,
    }),
  );
  muralMesh.position.set(0, 3.3, -LOT.hz + 0.31);
  root.add(muralMesh);

  // Side walls + the low back wall: bombed brick, city behind it.
  const brick = graffitiBrick();
  for (const t of [brick.map, brick.normalMap!, brick.roughnessMap!]) t.repeat.set(2.6, 1);
  const brickMat = new MeshStandardMaterial({
    map: brick.map,
    normalMap: brick.normalMap,
    roughnessMap: brick.roughnessMap,
    roughness: 1,
  });
  for (const sx of [-1, 1]) {
    const wall = new Mesh(new PlaneGeometry(LOT.hz * 2, 4.6), brickMat);
    wall.rotation.y = (sx * -Math.PI) / 2;
    wall.position.set(sx * (LOT.hx - 0.05), 2.18, 0);
    wall.receiveShadow = true;
    root.add(wall);
    const cap = new Mesh(new BoxGeometry(0.5, 0.18, LOT.hz * 2), concMat);
    cap.position.set(sx * LOT.hx, 4.55, 0);
    root.add(cap);
  }
  // Near end: a waist-high kerb wall — the lot bleeds out to the skyline.
  const kerb = new Mesh(new BoxGeometry(LOT.hx * 2, 1.1, 0.4), concMat);
  kerb.position.set(0, 0.42, LOT.hz - 0.2);
  kerb.receiveShadow = true;
  root.add(kerb);
}

// ----------------------------------------------------------------------------
// The flyover: a concrete deck on fat pillars, floods bolted underneath
// ----------------------------------------------------------------------------

function buildFlyover(root: Group): void {
  const conc = concreteTexture('#4c4a46');
  conc.map.repeat.set(6, 2);
  const deckMat = new MeshStandardMaterial({
    map: conc.map,
    normalMap: conc.normalMap,
    roughness: 0.95,
  });
  const zMid = (DECK.zFrom + DECK.zTo) / 2;
  const zLen = DECK.zTo - DECK.zFrom;

  const deck = new Mesh(new BoxGeometry(LOT.hx * 2 + 6, DECK.thick, zLen), deckMat);
  deck.position.set(0, DECK.y + DECK.thick / 2, zMid);
  deck.castShadow = true;
  deck.receiveShadow = true;
  root.add(deck);
  // Edge girders + a crash barrier lip on the open edge.
  const girders: Mesh[] = [];
  for (const dz of [DECK.zFrom + 0.3, DECK.zTo - 0.3]) {
    const g = new Mesh(new BoxGeometry(LOT.hx * 2 + 6, 0.9, 0.6), deckMat);
    g.position.set(0, DECK.y - 0.35, dz);
    girders.push(g);
  }
  const lip = new Mesh(new BoxGeometry(LOT.hx * 2 + 6, 0.8, 0.35), deckMat);
  lip.position.set(0, DECK.y + DECK.thick + 0.4, DECK.zTo - 0.2);
  girders.push(lip);
  root.add(mergeInto(deckMat, girders));

  // Pillars: two rows, clear of the court arc.
  const pillars: Mesh[] = [];
  for (const sx of [-1, 1]) {
    for (const z of [-6.2, -15.2]) {
      const p = new Mesh(new CylinderGeometry(0.62, 0.72, DECK.y + 0.4, 14), deckMat);
      p.position.set(sx * 8.6, DECK.y / 2 - 0.1, z);
      pillars.push(p);
    }
  }
  root.add(mergeInto(deckMat, pillars));

  // Sodium floods bolted under the deck — emissive heads + a hot halo.
  const headMat = new MeshBasicMaterial({ color: '#ffd9a0' });
  const halo = glowSprite('#ffb15c', 256);
  const haloMat = new MeshBasicMaterial({
    map: halo,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  for (const z of [-5.5, -10.5, -15.5]) {
    for (const sx of [-1, 1]) {
      const head = new Mesh(new SphereGeometry(0.16, 10, 8), headMat);
      head.position.set(sx * 4.6, DECK.y - 0.28, z);
      root.add(head);
      const glow = new Mesh(new PlaneGeometry(2.6, 2.6), haloMat);
      glow.position.set(sx * 4.6, DECK.y - 0.55, z);
      glow.rotation.x = Math.PI / 2;
      root.add(glow);
    }
  }
}

// ----------------------------------------------------------------------------
// Neon: signs on the walls, one letter dead, one of them breathing
// ----------------------------------------------------------------------------

function neonMesh(tex: Texture, w: number, h: number): Mesh {
  const mat = new MeshBasicMaterial({ map: tex, transparent: false });
  const m = new Mesh(new PlaneGeometry(w, h), mat);
  return m;
}

function buildNeon(root: Group): void {
  // RESURFACE — the theme tune gets its sign, cyan, and it breathes.
  const resurface = neonMesh(neonSign('RESURFACE', '#2fd9ff', 1024, true), 6.4, 1.6);
  resurface.position.set(-LOT.hx + 0.12, 3.4, 6.5);
  resurface.rotation.y = Math.PI / 2;
  root.add(resurface);
  const resurfaceMat = resurface.material as MeshBasicMaterial;
  onTick((_, time) => {
    // Mains hum flicker: mostly steady, the odd brown-out stutter.
    const buzz = 0.86 + Math.sin(time * 31) * 0.05 + Math.sin(time * 7.3) * 0.05;
    const drop = Math.sin(time * 1.7) > 0.985 ? 0.4 : 1;
    resurfaceMat.color.setScalar(Math.max(0.25, buzz * drop));
  });

  // KEEP IT UP — magenta, over the right wall, keeps the old gospel alive.
  const keepItUp = neonMesh(neonSign('KEEP IT UP', '#ff3fa4', 1024), 6.4, 1.6);
  keepItUp.position.set(LOT.hx - 0.12, 3.4, -1.5);
  keepItUp.rotation.y = -Math.PI / 2;
  root.add(keepItUp);

  // NO BOUNCE — sodium, small and stern, on the flyover's open girder.
  const noBounce = neonMesh(neonSign('NO BOUNCE', '#ffa41c', 512), 3.6, 0.9);
  noBounce.position.set(5.5, DECK.y + 0.15, DECK.zTo - 0.58);
  root.add(noBounce);
}

// ----------------------------------------------------------------------------
// Street furniture: lamps, dumpsters, drums, tyres, cones
// ----------------------------------------------------------------------------

function buildStreetFurniture(root: Group, drifters: Object3D[]): void {
  const steel = paintedMetal('#23262b');
  const poleMat = new MeshStandardMaterial({
    map: steel.map,
    roughnessMap: steel.roughnessMap,
    roughness: 1,
    metalness: 0.55,
  });
  const lampHeadMat = new MeshBasicMaterial({ color: '#ffc372' });
  const lampGlow = glowSprite('#ffb15c', 256);

  // Street lamps down the open half of the lot, leaning in over the tar.
  const poles: Mesh[] = [];
  for (const [sx, z] of [
    [-1, 1.5], [-1, 9.5], [1, 5.5], [1, 13.5],
  ] as Array<[number, number]>) {
    const pole = new Mesh(new CylinderGeometry(0.06, 0.09, 5.2, 10), poleMat);
    pole.position.set(sx * (LOT.hx - 0.6), 2.6, z);
    poles.push(pole);
    const arm = new Mesh(new BoxGeometry(1.15, 0.07, 0.07), poleMat);
    arm.position.set(sx * (LOT.hx - 1.15), 5.12, z);
    poles.push(arm);
    const head = new Mesh(new SphereGeometry(0.13, 10, 8), lampHeadMat);
    head.position.set(sx * (LOT.hx - 1.7), 5.04, z);
    root.add(head);
    const glow = new Mesh(
      new PlaneGeometry(1.9, 1.9),
      new MeshBasicMaterial({ map: lampGlow, transparent: true, depthWrite: false, side: DoubleSide }),
    );
    glow.position.copy(head.position);
    glow.userData = { bobAmp: 0, billboard: true };
    root.add(glow);
    drifters.push(glow);
  }
  root.add(mergeInto(poleMat, poles));

  // Dumpsters against the brick.
  const dumpPaint = paintedMetal('#2c4436');
  const dumpMat = new MeshStandardMaterial({
    map: dumpPaint.map,
    roughnessMap: dumpPaint.roughnessMap,
    roughness: 0.9,
    metalness: 0.35,
  });
  const dumpsterAt = (x: number, z: number, ry: number): void => {
    const g = new Group();
    const body = new Mesh(new BoxGeometry(2.2, 1.15, 1.2), dumpMat);
    body.position.y = 0.62;
    body.castShadow = true;
    g.add(body);
    const lid = new Mesh(new BoxGeometry(2.24, 0.09, 1.24), dumpMat);
    lid.position.set(0, 1.24, -0.09);
    lid.rotation.x = -0.16; // never quite shut
    g.add(lid);
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    root.add(g);
  };
  dumpsterAt(-11.4, -2.2, 0.12);
  dumpsterAt(11.3, 8.6, -0.2);

  // Steel drums, tyre stacks, cones — the lot's still life.
  const drumPaint = paintedMetal('#5a3a26');
  const drumMat = new MeshStandardMaterial({
    map: drumPaint.map,
    roughnessMap: drumPaint.roughnessMap,
    roughness: 1,
    metalness: 0.3,
  });
  const drums: Mesh[] = [];
  for (const [x, z] of [[-10.8, 4.4], [-10.2, 4.9], [10.9, -4.6]] as Array<[number, number]>) {
    const d = new Mesh(new CylinderGeometry(0.3, 0.3, 0.88, 14), drumMat);
    d.position.set(x, 0.44 - 0.12, z);
    drums.push(d);
  }
  root.add(mergeInto(drumMat, drums));

  const tyreMat = new MeshStandardMaterial({ color: '#141519', roughness: 1 });
  const tyres: Mesh[] = [];
  for (const [x, z, n] of [[-11.6, 12.2, 3], [11.6, 1.8, 2]] as Array<[number, number, number]>) {
    for (let i = 0; i < n; i++) {
      const t = new Mesh(new TorusGeometry(0.31, 0.13, 10, 20), tyreMat);
      t.rotation.x = Math.PI / 2;
      t.position.set(x + rand(-0.05, 0.05), 0.13 + i * 0.26 - 0.12, z + rand(-0.05, 0.05));
      tyres.push(t);
    }
  }
  root.add(mergeInto(tyreMat, tyres));

  const coneMat = new MeshStandardMaterial({ color: '#e8641c', roughness: 0.8 });
  const cones: Mesh[] = [];
  for (const [x, z] of [[-6.5, 14.2], [7.8, 11.4], [9.2, 15.1]] as Array<[number, number]>) {
    const cone = new Mesh(new CylinderGeometry(0.025, 0.16, 0.52, 10), coneMat);
    cone.position.set(x, 0.14, z);
    cone.rotation.z = rand(-0.08, 0.08);
    cones.push(cone);
    const base = new Mesh(new BoxGeometry(0.4, 0.04, 0.4), coneMat);
    base.position.set(x, -0.1, z);
    cones.push(base);
  }
  root.add(mergeInto(coneMat, cones));
}

// ----------------------------------------------------------------------------
// The scoreboard — the ledger on the wall. PavilionSystem redraws it.
// ----------------------------------------------------------------------------

function buildScoreboard(root: Group): { canvas: HTMLCanvasElement; texture: CanvasTexture } {
  const frameMat = new MeshStandardMaterial({ color: '#1a2126', roughness: 0.45, metalness: 0.7 });

  const canvas = document.createElement('canvas');
  // 2× supersample (logical 640×320) so the feed reads from the arc.
  canvas.width = 1280;
  canvas.height = 640;
  canvas.getContext('2d')!.scale(2, 2);
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  // Canvas pixels are sRGB — sampled as linear they gamma-lift, washing the
  // dark board face out to pale blue.
  texture.colorSpace = SRGBColorSpace;
  // A true LED face: black diffuse + emissive-only, no env reflections —
  // otherwise the sky env map washes the dark panel out.
  const screenMat = new MeshStandardMaterial({
    color: '#000000',
    emissiveMap: texture,
    emissive: new Color('#ffffff'),
    emissiveIntensity: 1.15,
    roughness: 1,
    envMapIntensity: 0,
  });
  const screen = new Mesh(new PlaneGeometry(3.2, 1.6), screenMat);
  const sg = new Group();
  sg.position.set(-8.6, 0, -14.6);
  sg.rotation.y = 0.35;
  sg.scale.setScalar(1.5);
  const frame = new Mesh(new BoxGeometry(3.44, 1.84, 0.12), frameMat);
  frame.position.set(0, 2.5, 0);
  frame.castShadow = true;
  sg.add(frame);
  screen.position.set(0, 2.5, 0.065);
  sg.add(screen);
  for (const sx of [-1.4, 1.4]) {
    const leg = new Mesh(new CylinderGeometry(0.05, 0.06, 3.3, 10), frameMat);
    leg.position.set(sx, 1.65, 0);
    sg.add(leg);
  }
  // The house creed, in acid neon over the numbers.
  const creed = neonMesh(neonSign("STATS DON'T LIE", '#b4ff2e', 1024), 3.3, 0.82);
  creed.position.set(0, 3.85, 0);
  sg.add(creed);
  root.add(sg);
  return { canvas, texture };
}

// ----------------------------------------------------------------------------
// Backdrop: the city ringing the dark
// ----------------------------------------------------------------------------

function buildSkyline(root: Group): void {
  const city = cityscape();
  city.repeat.set(6, 1);
  const ring = new Mesh(
    new CylinderGeometry(150, 150, 42, 48, 1, true),
    new MeshBasicMaterial({
      map: city,
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  ring.position.y = 18.6; // towers rise from just below the lot's horizon
  root.add(ring);
}

/** Courier drones working the night shift, lights blinking city colours. */
function buildDrones(root: Group, drifters: Object3D[]): void {
  const bodyMat = new MeshStandardMaterial({ color: '#181c22', roughness: 0.6, metalness: 0.5 });
  const rotorMat = new MeshStandardMaterial({ color: '#0c0e12', roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const g = new Group();
    const body = new Mesh(new BoxGeometry(0.52, 0.14, 0.52), bodyMat);
    g.add(body);
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as Array<[number, number]>) {
      const rotor = new Mesh(new CylinderGeometry(0.16, 0.16, 0.02, 12), rotorMat);
      rotor.position.set(sx * 0.3, 0.09, sz * 0.3);
      g.add(rotor);
    }
    const lamp = new Mesh(
      new SphereGeometry(0.035, 8, 6),
      new MeshBasicMaterial({ color: i % 2 ? '#ff3b30' : '#2fd9ff' }),
    );
    lamp.position.set(0, -0.09, 0.2);
    g.add(lamp);
    const a = rand(0, Math.PI * 2);
    const r = rand(16, 34);
    g.position.set(Math.sin(a) * r, rand(11, 20), Math.cos(a) * r);
    g.rotation.y = rand(0, Math.PI * 2);
    g.userData = {
      bobAmp: rand(0.3, 0.7),
      bobSpeed: rand(0.3, 0.5),
      driftAmp: rand(5, 11),
      driftSpeed: rand(0.015, 0.03),
      phase: rand(0, 6),
    };
    root.add(g);
    drifters.push(g);
  }
}

function buildLights(root: Group): void {
  // The moon does the shadows — cold, thin, from behind the mural wall.
  const moon = new DirectionalLight('#9db8e8', 1.4);
  moon.position.set(SKY.sunDirection.x * 90, SKY.sunDirection.y * 90, SKY.sunDirection.z * 90);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.left = -45;
  moon.shadow.camera.right = 45;
  moon.shadow.camera.top = 45;
  moon.shadow.camera.bottom = -45;
  moon.shadow.camera.near = 20;
  moon.shadow.camera.far = 220;
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.02;
  // Soft shadows: the flyover throws a big band across the court, and at
  // full darkness it reads as a hard "everything is darker past this line"
  // edge instead of night shading.
  moon.shadow.intensity = 0.5;
  root.add(moon);
  root.add(moon.target);

  // The sodium floods pour real warm light over the court under the deck…
  for (const z of [-6.5, -13.5]) {
    const flood = new PointLight('#ffb15c', 5.5, 16, 1.6);
    flood.position.set(0, DECK.y - 0.6, z);
    root.add(flood);
  }
  // …and the open half of the lot gets the street lamps' pooled spill.
  const spill = new PointLight('#ffc372', 3, 20, 1.8);
  spill.position.set(0, 5, 8);
  root.add(spill);
}
