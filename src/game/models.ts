import { Group, Mesh, Object3D, ShaderMaterial, Vector3 } from 'three';
import { GeometryBuilder, PartOpts } from './builder';
import { MAT, Globals, worldMaterial } from '../engine/materials';
import { TIERS, type PickupKind, type ThrowId, type WeaponId } from './content';
import type { CoatDef } from './profile';

export const o = (color: number, mat: number, emit = 0, jitter = 0.06): PartOpts => ({ color, mat, emit, jitter });

export function mesh(mat: ShaderMaterial, fn: (b: GeometryBuilder) => void, seed = 1): Mesh {
  const b = new GeometryBuilder(seed);
  fn(b);
  const m = new Mesh(b.build(), mat);
  m.frustumCulled = false;
  return m;
}

export function pivot(parent: Object3D, x: number, y: number, z: number, child: Object3D) {
  const g = new Group();
  g.position.set(x, y, z);
  g.add(child);
  parent.add(g);
  return g;
}

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

export interface PlayerModel {
  root: Group;
  body: Group;
  legL: Group;
  legR: Group;
  armL: Group;
  armR: Group;
  mat: ShaderMaterial;
  tip: Mesh;
  /** held weapons; only the selected one is visible */
  held: Record<WeaponId, Object3D>;
  /** the pipe slung across the back while a gun is out */
  pipeBack: Object3D;
  /** a glowing strip on the held gun, tinted by how well it was made */
  markMat: ShaderMaterial;
  /** scrap vest; heavy plate adds shoulders and a helmet */
  vest: Object3D;
  plate: Object3D;
  /** a grenade or a bottle in the off hand while aiming a throw */
  inHand: Record<ThrowId, Object3D>;
}

// ------------------------------------------------------------------ weapon geometry

function rifleParts(b: GeometryBuilder, x: number, y: number, z: number) {
  b.box(x, y, z + 0.1, 0.08, 0.1, 0.92, o(0x3d3a37, MAT.STEEL));
  b.box(x, y - 0.08, z - 0.1, 0.06, 0.16, 0.12, o(0x6b4a32, MAT.WOOD));
  b.box(x, y + 0.07, z + 0.05, 0.04, 0.05, 0.16, o(0x55595c, MAT.STEEL));
}

function carbineParts(b: GeometryBuilder, x: number, y: number, z: number) {
  b.box(x, y, z + 0.06, 0.07, 0.09, 0.72, o(0x2e2c2a, MAT.STEEL));
  b.box(x, y - 0.12, z + 0.1, 0.05, 0.18, 0.08, o(0x5a5048, MAT.STEEL), { x: 0.2 });
  b.box(x, y - 0.06, z - 0.26, 0.06, 0.12, 0.2, o(0x4a3a2a, MAT.WOOD));
  b.box(x, y + 0.07, z + 0.02, 0.05, 0.04, 0.1, o(0x55595c, MAT.STEEL));
}

function shotgunParts(b: GeometryBuilder, x: number, y: number, z: number) {
  b.box(x - 0.035, y + 0.01, z + 0.18, 0.06, 0.06, 0.62, o(0x34312e, MAT.STEEL));
  b.box(x + 0.035, y + 0.01, z + 0.18, 0.06, 0.06, 0.62, o(0x34312e, MAT.STEEL));
  b.box(x, y - 0.07, z + 0.2, 0.1, 0.07, 0.24, o(0x7a4a2a, MAT.WOOD));
  b.box(x, y - 0.06, z - 0.2, 0.09, 0.15, 0.3, o(0x5a3a26, MAT.WOOD));
  b.box(x, y + 0.04, z + 0.5, 0.05, 0.03, 0.03, o(0xc8c0a8, MAT.STEEL));
}

function lancerParts(b: GeometryBuilder, x: number, y: number, z: number) {
  b.box(x, y, z + 0.14, 0.07, 0.1, 0.88, o(0x3a4030, MAT.STEEL));
  b.box(x, y + 0.01, z + 0.66, 0.04, 0.04, 0.2, o(0x2a2c2e, MAT.STEEL));
  b.box(x, y - 0.14, z + 0.12, 0.05, 0.2, 0.09, o(0x2a2c2e, MAT.STEEL), { x: 0.15 });
  b.box(x, y - 0.06, z - 0.32, 0.06, 0.14, 0.26, o(0x2e3426, MAT.STEEL));
  b.cyl(x, y + 0.11, z + 0.08, 0.035, 0.035, 0.22, 6, o(0x1e2022, MAT.STEEL), { x: Math.PI / 2 });
}

function grenadeParts(b: GeometryBuilder, s = 1) {
  b.cyl(0, 0, 0, 0.07 * s, 0.07 * s, 0.2 * s, 8, o(0x6a7050, MAT.STEEL));
  b.cyl(0, 0.11 * s, 0, 0.08 * s, 0.08 * s, 0.03 * s, 8, o(0x8c9196, MAT.STEEL));
  b.cyl(0, -0.11 * s, 0, 0.08 * s, 0.08 * s, 0.03 * s, 8, o(0x8c9196, MAT.STEEL));
  b.box(0.02 * s, 0.16 * s, 0, 0.02 * s, 0.08 * s, 0.02 * s, o(0xd0c090, MAT.CLOTH));
}

function molotovParts(b: GeometryBuilder, s = 1) {
  b.cyl(0, 0, 0, 0.07 * s, 0.08 * s, 0.2 * s, 8, o(0x5a8a50, MAT.GLOW, 0.4));
  b.cyl(0, 0.14 * s, 0, 0.03 * s, 0.05 * s, 0.1 * s, 6, o(0x5a8a50, MAT.GLOW, 0.4));
  b.box(0, 0.22 * s, 0, 0.05 * s, 0.08 * s, 0.05 * s, o(0xd8c8a0, MAT.CLOTH));
  b.cone(0, 0.3 * s, 0, 0.04 * s, 0.1 * s, 5, o(0xffa040, MAT.FIRE, 3));
}

function pipeParts(b: GeometryBuilder, len: number) {
  b.box(0, 0, 0, 0.065, len, 0.065, o(0x8a9094, MAT.STEEL, 0, 0.12));
  b.box(0, -len * 0.38, 0, 0.08, len * 0.22, 0.08, o(0x3a3633, MAT.CLOTH));
  b.box(0, len * 0.47, 0, 0.09, 0.07, 0.09, o(0x6e7378, MAT.STEEL));
}

const shade = (c: number, k: number) => {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((c >> 8) & 255) * k));
  const bl = Math.min(255, Math.round((c & 255) * k));
  return (r << 16) | (g << 8) | bl;
};

const DEFAULT_COAT = { coat: 0x8a6f50, pack: 0x5d5a3c, scarf: 0xa8402c };

export function playerModel(G: Globals, coat: Pick<CoatDef, 'coat' | 'pack' | 'scarf'> = DEFAULT_COAT): PlayerModel {
  const mat = worldMaterial(G, { selfLit: 0.75 });
  const root = new Group();
  const body = new Group();
  root.add(body);
  const torso = shade(coat.coat, 0.9);
  body.add(
    mesh(mat, (b) => {
      // duster coat + torso
      b.cyl(0, 0.78, 0, 0.27, 0.42, 0.78, 8, o(coat.coat, MAT.CLOTH, 0, 0.1));
      b.box(0, 1.2, 0, 0.52, 0.56, 0.32, o(torso, MAT.CLOTH));
      // scarf
      b.box(0, 1.46, 0.02, 0.42, 0.14, 0.36, o(coat.scarf, MAT.CLOTH));
      // head, hood and goggles
      b.box(0, 1.64, 0, 0.3, 0.3, 0.3, o(0x6a5a46, MAT.PLAYER));
      b.box(0, 1.73, -0.02, 0.38, 0.24, 0.38, o(0x5e4c3a, MAT.CLOTH));
      b.box(-0.08, 1.64, 0.16, 0.09, 0.07, 0.04, o(0xffb14a, MAT.GLOW, 3));
      b.box(0.08, 1.64, 0.16, 0.09, 0.07, 0.04, o(0xffb14a, MAT.GLOW, 3));
      b.box(0, 1.55, 0.17, 0.16, 0.08, 0.06, o(0x3a3633, MAT.STEEL));
      // backpack with the signal antenna
      b.box(0, 1.16, -0.27, 0.42, 0.52, 0.22, o(coat.pack, MAT.CLOTH));
      b.box(0.13, 1.7, -0.3, 0.03, 0.7, 0.03, o(0x9aa0a4, MAT.STEEL));
    }),
  );
  const tip = mesh(worldMaterial(G), (b) => b.box(0.13, 2.08, -0.3, 0.07, 0.07, 0.07, o(0x63ecff, MAT.GLOW, 3)));
  body.add(tip);
  const markMat = worldMaterial(G);
  const gun = (fn: (b: GeometryBuilder) => void, mx: number, my: number, mz: number) => {
    const g = new Group();
    g.add(mesh(mat, fn));
    g.add(mesh(markMat, (b) => b.box(mx, my, mz, 0.075, 0.025, 0.18, o(0xffffff, MAT.GLOW, 1.6))));
    return g;
  };
  const rifle = gun((b) => rifleParts(b, 0.12, 1.08, 0.2), 0.12, 1.15, 0.36);
  const carbine = gun((b) => carbineParts(b, 0.12, 1.1, 0.22), 0.12, 1.16, 0.32);
  const shotgun = gun((b) => shotgunParts(b, 0.12, 1.08, 0.2), 0.12, 1.13, 0.16);
  const lancer = gun((b) => lancerParts(b, 0.12, 1.08, 0.2), 0.12, 1.15, 0.42);
  body.add(rifle, carbine, shotgun, lancer);
  // armour
  const vest = mesh(mat, (b) => {
    b.box(0, 1.2, 0.17, 0.5, 0.46, 0.06, o(0x7a8088, MAT.STEEL, 0, 0.12));
    b.box(0, 1.2, -0.17, 0.48, 0.44, 0.05, o(0x6a7078, MAT.STEEL, 0, 0.12));
    b.box(0.12, 1.08, 0.21, 0.12, 0.12, 0.04, o(0x5a5048, MAT.CLOTH));
    b.box(-0.12, 1.08, 0.21, 0.12, 0.12, 0.04, o(0x5a5048, MAT.CLOTH));
  });
  const plate = mesh(mat, (b) => {
    b.box(0.31, 1.42, 0, 0.18, 0.12, 0.3, o(0x4a5a70, MAT.STEEL, 0, 0.08), { z: -0.25 });
    b.box(-0.31, 1.42, 0, 0.18, 0.12, 0.3, o(0x4a5a70, MAT.STEEL, 0, 0.08), { z: 0.25 });
    b.box(0, 1.84, -0.02, 0.4, 0.12, 0.4, o(0x3e4a5a, MAT.STEEL, 0, 0.08));
    b.box(0, 1.2, 0.21, 0.44, 0.36, 0.04, o(0x4a5a70, MAT.STEEL, 0, 0.08));
  });
  vest.visible = false;
  plate.visible = false;
  body.add(vest, plate);
  const pipeBack = new Group();
  pipeBack.position.set(-0.05, 1.2, -0.41);
  pipeBack.rotation.z = 0.6;
  pipeBack.add(mesh(mat, (b) => pipeParts(b, 0.95)));
  body.add(pipeBack);

  const leg = () =>
    mesh(mat, (b) => {
      b.box(0, -0.38, 0, 0.17, 0.74, 0.19, o(0x4f4436, MAT.CLOTH));
      b.box(0, -0.74, 0.04, 0.2, 0.12, 0.28, o(0x2f2a25, MAT.PLAYER));
    });
  const arm = () => mesh(mat, (b) => b.box(0, -0.28, 0.06, 0.13, 0.58, 0.14, o(0x7b664c, MAT.CLOTH)));
  const legL = pivot(root, -0.12, 0.8, 0, leg());
  const legR = pivot(root, 0.12, 0.8, 0, leg());
  const armL = pivot(body, -0.33, 1.42, 0, arm());
  const armR = pivot(body, 0.33, 1.42, 0, arm());
  armL.rotation.x = -0.9;
  armR.rotation.x = -1.1;
  // the pipe in hand continues along the right forearm
  const pipe = new Group();
  pipe.position.set(0, -0.9, 0.08);
  pipe.add(mesh(mat, (b) => pipeParts(b, 0.85)));
  armR.add(pipe);
  const inHand = {
    grenade: mesh(mat, (b) => grenadeParts(b, 1)),
    molotov: mesh(mat, (b) => molotovParts(b, 1)),
  };
  for (const m of Object.values(inHand)) {
    m.position.set(0, -0.6, 0.08);
    m.visible = false;
    armL.add(m);
  }
  return { root, body, legL, legR, armL, armR, mat, tip, held: { pipe, rifle, carbine, shotgun, lancer }, pipeBack, markMat, vest, plate, inHand };
}

/** A thrown grenade or bottle in flight. */
export function throwMesh(mat: ShaderMaterial, id: ThrowId): Mesh {
  return mesh(mat, (b) => (id === 'grenade' ? grenadeParts(b, 1.3) : molotovParts(b, 1.3)));
}

/** Bigger, standalone weapon models for the field guide. Origin at the grip, pointing +z. */
export function weaponModel(G: Globals, id: WeaponId | ThrowId): Group {
  const g = new Group();
  const mat = worldMaterial(G, { selfLit: 1.1 });
  // display copies are lit like museum pieces, so the dark steel still reads
  mat.uniforms.uTint.value.set(1.9, 1.85, 1.8);
  if (id === 'pipe') {
    const m = mesh(mat, (b) => pipeParts(b, 0.95));
    m.rotation.x = Math.PI / 2;
    g.add(m);
  } else if (id === 'rifle') {
    g.add(mesh(mat, (b) => rifleParts(b, 0, 0, 0)));
  } else if (id === 'shotgun') {
    g.add(mesh(mat, (b) => shotgunParts(b, 0, 0, 0)));
  } else if (id === 'lancer') {
    g.add(mesh(mat, (b) => lancerParts(b, 0, 0, 0)));
  } else if (id === 'grenade') {
    const m = mesh(mat, (b) => grenadeParts(b, 2.2));
    m.rotation.x = Math.PI / 2;
    g.add(m);
  } else if (id === 'molotov') {
    const m = mesh(mat, (b) => molotovParts(b, 2.2));
    m.rotation.x = Math.PI / 2;
    g.add(m);
  } else {
    g.add(mesh(mat, (b) => carbineParts(b, 0, 0, 0)));
  }
  return g;
}

// --------------------------------------------------------------------- relays

export interface RelayModel {
  root: Group;
  dish: Group;
  light: Mesh;
  lightMat: ShaderMaterial;
}

export function relayModel(G: Globals): RelayModel {
  const mat = worldMaterial(G);
  const root = new Group();
  root.add(
    mesh(mat, (b) => {
      b.box(0, 0.45, 0, 0.7, 0.9, 0.5, o(0x8a5232, MAT.RUST, 0, 0.12));
      b.box(0, 0.62, 0.26, 0.4, 0.2, 0.03, o(0x2a2e30, MAT.STEEL));
      b.cyl(0, 1.7, 0, 0.07, 0.1, 2.6, 6, o(0x8c9196, MAT.STEEL));
      b.beam(V(0, 2.6, 0), V(0.8, 0.9, 0.5), 0.03, o(0x55595c, MAT.STEEL));
      b.beam(V(0, 2.6, 0), V(-0.7, 0.9, -0.6), 0.03, o(0x55595c, MAT.STEEL));
    }),
  );
  const dish = new Group();
  dish.position.set(0, 2.25, 0);
  dish.add(
    mesh(mat, (b) => {
      b.cyl(0, 0, 0.32, 0.62, 0.45, 0.14, 12, o(0xd0cabb, MAT.STEEL), { x: Math.PI / 2 });
      b.box(0, 0, 0.15, 0.06, 0.06, 0.3, o(0x8c9196, MAT.STEEL));
    }),
  );
  root.add(dish);
  const lightMat = worldMaterial(G);
  const light = mesh(lightMat, (b) => b.box(0, 3.08, 0, 0.2, 0.2, 0.2, o(0x63ecff, MAT.GLOW, 2)));
  root.add(light);
  return { root, dish, light, lightMat };
}

// -------------------------------------------------------------------- pickups

export function pickupMesh(mat: ShaderMaterial, kind: PickupKind, weapon: WeaponId = 'carbine', tier = 1): Mesh {
  return mesh(mat, (b) => {
    switch (kind) {
      case 'rifleAmmo':
        b.box(0, 0.18, 0, 0.55, 0.32, 0.34, o(0x5f6b3a, MAT.RUST));
        b.box(0, 0.3, 0.175, 0.4, 0.06, 0.01, o(0xffd060, MAT.GLOW, 1.5));
        break;
      case 'carbineAmmo':
        b.box(0, 0.14, 0, 0.44, 0.26, 0.3, o(0x667a82, MAT.STEEL));
        b.box(0, 0.22, 0.155, 0.32, 0.05, 0.01, o(0x60e0ff, MAT.GLOW, 1.6));
        b.box(-0.09, 0.34, 0, 0.06, 0.16, 0.1, o(0x2a2c2e, MAT.STEEL), { x: 0.2 });
        b.box(0.07, 0.34, 0.02, 0.06, 0.16, 0.1, o(0x2a2c2e, MAT.STEEL), { x: -0.15 });
        break;
      case 'med':
        b.box(0, 0.17, 0, 0.44, 0.3, 0.32, o(0xd8d4c8, MAT.BONE));
        b.box(0, 0.33, 0, 0.26, 0.03, 0.08, o(0xff4a3a, MAT.GLOW, 2.2));
        b.box(0, 0.33, 0, 0.08, 0.03, 0.26, o(0xff4a3a, MAT.GLOW, 2.2));
        break;
      case 'beans':
        b.cyl(0, 0.16, 0, 0.13, 0.13, 0.3, 10, o(0xb8b8b0, MAT.STEEL));
        b.cyl(0, 0.16, 0, 0.136, 0.136, 0.15, 10, o(0xc04030, MAT.RUST));
        b.box(0, 0.32, 0, 0.09, 0.02, 0.09, o(0xffd890, MAT.GLOW, 1.3));
        break;
      case 'jerky':
        b.box(0, 0.02, 0, 0.38, 0.03, 0.42, o(0x8a7a5a, MAT.CLOTH));
        for (let i = 0; i < 3; i++) b.box(-0.1 + i * 0.1, 0.07, 0, 0.07, 0.05, 0.34, o(0x7a3a22, MAT.WOOD), { y: (i - 1) * 0.2 });
        b.box(0.12, 0.1, 0.15, 0.05, 0.03, 0.05, o(0xffa860, MAT.GLOW, 1.1));
        break;
      case 'water':
        b.cyl(0, 0.2, 0, 0.09, 0.1, 0.34, 8, o(0x6ac8ff, MAT.GLOW, 0.9));
        b.cyl(0, 0.4, 0, 0.045, 0.045, 0.07, 6, o(0x2a5aa0, MAT.STEEL));
        break;
      case 'iodine':
        b.cyl(0, 0.2, 0, 0.11, 0.11, 0.36, 8, o(0xffd84a, MAT.GLOW, 1.6));
        b.box(0, 0.42, 0, 0.12, 0.08, 0.12, o(0xd8d4c8, MAT.BONE));
        break;
      case 'radshield':
        b.box(0, 0.06, 0, 0.36, 0.06, 0.26, o(0x9a9aa4, MAT.STEEL));
        for (let i = 0; i < 4; i++) b.box(-0.12 + (i % 2) * 0.24, 0.11, -0.06 + Math.floor(i / 2) * 0.12, 0.07, 0.04, 0.07, o(0xc080ff, MAT.GLOW, 1.8));
        break;
      case 'scrap':
        b.box(0, 0.08, 0, 0.36, 0.12, 0.2, o(0x9aa0a4, MAT.STEEL), { y: 0.4 });
        b.box(0.12, 0.18, 0.05, 0.16, 0.1, 0.24, o(0xb07040, MAT.RUST), { y: -0.5, z: 0.3 });
        b.cyl(-0.1, 0.12, -0.1, 0.1, 0.1, 0.06, 8, o(0xc8c0a8, MAT.STEEL));
        break;
      case 'shells':
        b.box(0, 0.12, 0, 0.42, 0.22, 0.3, o(0x8a2a22, MAT.RUST));
        for (let i = 0; i < 4; i++) b.cyl(-0.12 + i * 0.08, 0.3, 0, 0.03, 0.03, 0.14, 6, o(0xd04030, MAT.GLOW, 0.9));
        break;
      case 'milAmmo':
        b.box(0, 0.16, 0, 0.5, 0.3, 0.26, o(0x4f5a3a, MAT.STEEL));
        b.box(0, 0.33, 0, 0.12, 0.04, 0.2, o(0x3a4030, MAT.STEEL));
        b.box(0, 0.2, 0.135, 0.36, 0.05, 0.01, o(0x80ff70, MAT.GLOW, 1.6));
        break;
      case 'grenade':
        b.box(0, 0.05, 0, 0.36, 0.1, 0.3, o(0x5a5038, MAT.WOOD));
        for (const [x, z] of [[-0.08, 0], [0.08, 0.03]]) {
          b.cyl(x, 0.22, z, 0.07, 0.07, 0.2, 8, o(0x6a7050, MAT.STEEL));
          b.cyl(x, 0.34, z, 0.08, 0.08, 0.03, 8, o(0xc0ff80, MAT.GLOW, 1.2));
        }
        break;
      case 'molotov':
        b.cyl(0, 0.16, 0, 0.08, 0.09, 0.26, 8, o(0x5a8a50, MAT.GLOW, 0.5));
        b.cyl(0, 0.34, 0, 0.035, 0.05, 0.1, 6, o(0x5a8a50, MAT.GLOW, 0.5));
        b.box(0, 0.43, 0, 0.06, 0.08, 0.06, o(0xd8c8a0, MAT.CLOTH));
        b.cone(0, 0.52, 0, 0.05, 0.12, 5, o(0xffa040, MAT.FIRE, 3));
        break;
      case 'vest':
        b.box(0, 0.06, 0, 0.5, 0.1, 0.44, o(0x7a8088, MAT.STEEL, 0, 0.14), { y: 0.3 });
        b.box(0, 0.13, 0, 0.42, 0.05, 0.36, o(0x6a7078, MAT.STEEL, 0, 0.14), { y: 0.3 });
        b.box(0, 0.17, 0, 0.2, 0.02, 0.06, o(0x9ac0ff, MAT.GLOW, 1.4), { y: 0.3 });
        break;
      case 'plate':
        b.box(0, 0.07, 0, 0.56, 0.12, 0.46, o(0x4a5a70, MAT.STEEL, 0, 0.1), { y: -0.2 });
        b.cyl(0.05, 0.24, 0, 0.17, 0.2, 0.18, 8, o(0x3e4a5a, MAT.STEEL));
        b.box(0, 0.15, 0.24, 0.34, 0.03, 0.02, o(0x80b0ff, MAT.GLOW, 1.8), { y: -0.2 });
        break;
      case 'weapon': {
        const tc = TIERS[tier]?.col ?? [0.4, 0.9, 1];
        const hex = (Math.round(tc[0] * 255) << 16) | (Math.round(tc[1] * 255) << 8) | Math.round(tc[2] * 255);
        b.box(0, 0.08, 0, 0.8, 0.14, 0.44, o(0x4a3a2a, MAT.WOOD));
        const parts = { pipe: () => pipeParts(b, 0.8), rifle: () => rifleParts(b, 0, 0.25, -0.05), carbine: () => carbineParts(b, 0, 0.25, -0.05), shotgun: () => shotgunParts(b, 0, 0.24, -0.05), lancer: () => lancerParts(b, 0, 0.25, -0.08) };
        parts[weapon]();
        b.box(0, 0.16, 0.225, 0.6, 0.04, 0.01, o(hex, MAT.GLOW, 2.2));
        b.box(0, 0.16, -0.225, 0.6, 0.04, 0.01, o(hex, MAT.GLOW, 2.2));
        break;
      }
    }
  });
}

export function bulletMesh(mat: ShaderMaterial, color = 0xffe9a8): Mesh {
  return mesh(mat, (b) => b.box(0, 0, 0, 0.07, 0.07, 0.7, o(color, MAT.GLOW, 4)));
}

export function globMesh(mat: ShaderMaterial): Mesh {
  return mesh(mat, (b) => b.rock(0, 0, 0, 0.2, o(0x9fe04a, MAT.TOXIC, 2.2)));
}

export function beaconMesh(mat: ShaderMaterial): Mesh {
  return mesh(mat, (b) => {
    b.box(0, 0, 0, 0.45, 0.45, 0.45, o(0xff4a3a, MAT.GLOW, 2.5));
  });
}
