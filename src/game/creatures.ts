import { Group, ShaderMaterial, Vector3 } from 'three';
import { MAT, Globals, worldMaterial } from '../engine/materials';
import { RNG, TAU } from '../engine/math';
import type { EnemyKind } from './content';
import { mesh, pivot, o } from './models';

/** A rigged creature: pivots the AI and the field guide can pose. */
export interface CreatureModel {
  root: Group;
  body: Group;
  /** flesh material: flash and dissolve */
  mat: ShaderMaterial;
  /** emissive bits (eyes, sacs, embers) */
  glow: ShaderMaterial;
  limbs: Group[];
  parts: Record<string, Group>;
}

/** Everything a pose needs; the AI fills it from the enemy, the field guide fakes it. */
export interface Pose {
  t: number;
  /** gait phase */
  anim: number;
  /** ground speed in m/s */
  speed: number;
  aggro: boolean;
  /** 0..1 melee windup */
  lunge: number;
  /** 0..1 special telegraph: spit, fuse, roar, eruption, aim */
  charge: number;
  /** flyers: height of the body; lamprey: how far it has surfaced; tick: leap height */
  alt: number;
  /** kind-specific behavior mode */
  mode: number;
}

/** How fast each kind's gait phase advances per meter moved. */
export const GAIT: Record<EnemyKind, number> = {
  hound: 2.6,
  husk: 3.2,
  tick: 6,
  kite: 1,
  spitter: 2,
  bloater: 2.4,
  raider: 3.2,
  lamprey: 1,
  shade: 1.6,
  brute: 1.5,
};

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

function rig(G: Globals, selfLit = 0.45) {
  const mat = worldMaterial(G, { selfLit });
  const glow = worldMaterial(G);
  const root = new Group();
  const body = new Group();
  root.add(body);
  return { mat, glow, root, body };
}

// ------------------------------------------------------------------ the two originals

function hound(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G);
  body.add(
    mesh(
      mat,
      (b) => {
        b.box(0, 0.64, 0, 0.44, 0.42, 1.1, o(0x8e5a44, MAT.ENEMY, 0, 0.15));
        b.box(0, 0.8, 0.66, 0.32, 0.3, 0.44, o(0x9a6650, MAT.ENEMY));
        b.box(0, 0.68, 0.8, 0.24, 0.1, 0.34, o(0x6a3a2c, MAT.ENEMY));
        b.beam(V(-0.1, 0.95, 0.6), V(-0.18, 1.18, 0.5), 0.05, o(0x6a3a2c, MAT.ENEMY));
        b.beam(V(0.1, 0.95, 0.6), V(0.18, 1.18, 0.5), 0.05, o(0x6a3a2c, MAT.ENEMY));
        for (let i = 0; i < 4; i++) b.box(0, 0.9, 0.35 - i * 0.24, 0.06, 0.14, 0.06, o(0xd8d0bc, MAT.BONE));
        b.beam(V(0, 0.7, -0.55), V(0, 0.95, -0.95), 0.06, o(0x6a3a2c, MAT.ENEMY));
      },
      seed,
    ),
  );
  body.add(
    mesh(glow, (b) => {
      b.box(-0.08, 0.86, 0.89, 0.06, 0.05, 0.03, o(0xff5a3a, MAT.GLOW, 3.5));
      b.box(0.08, 0.86, 0.89, 0.06, 0.05, 0.03, o(0xff5a3a, MAT.GLOW, 3.5));
    }),
  );
  const limbs: Group[] = [];
  for (const [x, z] of [[-0.17, 0.4], [0.17, 0.4], [-0.17, -0.4], [0.17, -0.4]]) {
    limbs.push(pivot(root, x, 0.5, z, mesh(mat, (b) => b.box(0, -0.25, 0, 0.11, 0.5, 0.12, o(0x6e4434, MAT.ENEMY)))));
  }
  return { root, body, mat, glow, limbs, parts: {} };
}

function husk(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G);
  body.add(
    mesh(
      mat,
      (b) => {
        b.box(0, 1.15, 0.08, 0.6, 0.72, 0.42, o(0x8c8264, MAT.ENEMY, 0, 0.14), { x: 0.38 });
        b.box(0, 1.5, 0.36, 0.34, 0.34, 0.34, o(0x9a8e6a, MAT.ENEMY), { x: 0.2 });
        b.rock(0.18, 1.4, -0.12, 0.2, o(0x9fcf4a, MAT.TOXIC, 0.9));
        b.rock(-0.15, 1.2, -0.18, 0.15, o(0x9fcf4a, MAT.TOXIC, 0.9));
        b.box(0, 0.85, 0.02, 0.62, 0.3, 0.44, o(0x4e3e2e, MAT.CLOTH, 0, 0.15));
      },
      seed,
    ),
  );
  body.add(
    mesh(glow, (b) => {
      b.box(-0.08, 1.52, 0.54, 0.07, 0.05, 0.03, o(0x9dff6a, MAT.GLOW, 3.5));
      b.box(0.08, 1.52, 0.54, 0.07, 0.05, 0.03, o(0x9dff6a, MAT.GLOW, 3.5));
    }),
  );
  const leg = () => mesh(mat, (b) => b.box(0, -0.4, 0, 0.18, 0.8, 0.2, o(0x6e6450, MAT.ENEMY)));
  const arm = () =>
    mesh(mat, (b) => {
      b.box(0, -0.45, 0, 0.15, 0.9, 0.15, o(0x8c8264, MAT.ENEMY));
      b.box(0, -0.95, 0.05, 0.2, 0.14, 0.2, o(0x6e6450, MAT.ENEMY));
    });
  const legL = pivot(root, -0.15, 0.82, 0, leg());
  const legR = pivot(root, 0.15, 0.82, 0, leg());
  const armL = pivot(body, -0.38, 1.4, 0.25, arm());
  const armR = pivot(body, 0.38, 1.4, 0.25, arm());
  return { root, body, mat, glow, limbs: [legL, legR, armL, armR], parts: {} };
}

// ------------------------------------------------------------------ the new eight

function tick(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G, 0.55);
  body.add(
    mesh(
      mat,
      (b) => {
        b.rock(0, 0.22, -0.04, 0.22, o(0x6a3a26, MAT.ENEMY, 0, 0.15), 1.25, 0.62, 1.55);
        b.box(0, 0.3, -0.06, 0.38, 0.08, 0.5, o(0x3e2a22, MAT.ENEMY, 0, 0.12));
        b.box(0, 0.22, 0.3, 0.22, 0.13, 0.18, o(0x5a3020, MAT.ENEMY));
        b.beam(V(-0.05, 0.19, 0.38), V(-0.12, 0.15, 0.52), 0.04, o(0xd8c8a8, MAT.BONE));
        b.beam(V(0.05, 0.19, 0.38), V(0.12, 0.15, 0.52), 0.04, o(0xd8c8a8, MAT.BONE));
      },
      seed,
    ),
  );
  body.add(
    mesh(glow, (b) => {
      b.box(0, 0.36, -0.14, 0.1, 0.05, 0.1, o(0xff7a2a, MAT.GLOW, 2.6));
      b.box(-0.1, 0.35, 0.03, 0.08, 0.05, 0.08, o(0xff9a3a, MAT.GLOW, 2.2));
      b.box(0.1, 0.35, 0.03, 0.08, 0.05, 0.08, o(0xff9a3a, MAT.GLOW, 2.2));
      b.box(-0.06, 0.26, 0.39, 0.04, 0.04, 0.03, o(0xff4a2a, MAT.GLOW, 3));
      b.box(0.06, 0.26, 0.39, 0.04, 0.04, 0.03, o(0xff4a2a, MAT.GLOW, 3));
    }),
  );
  const limbs: Group[] = [];
  for (const side of [-1, 1]) {
    for (const z of [0.16, 0, -0.16]) {
      limbs.push(
        pivot(
          body,
          side * 0.15,
          0.22,
          z,
          mesh(mat, (b) => {
            b.beam(V(0, 0, 0), V(side * 0.28, 0.04, z * 0.7), 0.04, o(0x4a2a1e, MAT.ENEMY));
            b.beam(V(side * 0.28, 0.04, z * 0.7), V(side * 0.38, -0.21, z * 0.9), 0.035, o(0x4a2a1e, MAT.ENEMY));
          }),
        ),
      );
    }
  }
  return { root, body, mat, glow, limbs, parts: {} };
}

function kite(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G, 0.5);
  const flesh = 0x8e5248;
  const membrane = 0x4e2c2a;
  body.add(
    mesh(
      mat,
      (b) => {
        b.box(0, 0, 0, 0.26, 0.2, 0.72, o(flesh, MAT.ENEMY, 0, 0.14));
        for (let i = 0; i < 3; i++) b.box(0, 0.11, 0.18 - i * 0.16, 0.2, 0.04, 0.05, o(0xd8d0bc, MAT.BONE));
        b.beam(V(0, 0.04, 0.3), V(0, 0.13, 0.62), 0.09, o(flesh, MAT.ENEMY));
        b.box(0, 0.14, 0.68, 0.16, 0.14, 0.2, o(0x7a4038, MAT.ENEMY));
        b.cone(0, 0.11, 0.88, 0.06, 0.3, 4, o(0xd8d0bc, MAT.BONE), { x: Math.PI / 2 });
        b.beam(V(0, 0, -0.35), V(0, -0.05, -0.78), 0.05, o(flesh, MAT.ENEMY));
        b.box(0, -0.05, -0.84, 0.34, 0.02, 0.16, o(membrane, MAT.ENEMY));
        b.beam(V(-0.06, -0.08, 0.05), V(-0.08, -0.3, -0.08), 0.03, o(0xd8d0bc, MAT.BONE));
        b.beam(V(0.06, -0.08, 0.05), V(0.08, -0.3, -0.08), 0.03, o(0xd8d0bc, MAT.BONE));
      },
      seed,
    ),
  );
  body.add(
    mesh(glow, (b) => {
      b.box(-0.07, 0.18, 0.76, 0.04, 0.04, 0.04, o(0xffd84a, MAT.GLOW, 3.4));
      b.box(0.07, 0.18, 0.76, 0.04, 0.04, 0.04, o(0xffd84a, MAT.GLOW, 3.4));
    }),
  );
  const wing = (s: number) =>
    mesh(mat, (b) => {
      b.beam(V(0, 0, 0), V(s * 0.58, 0.1, -0.04), 0.05, o(0xd8d0bc, MAT.BONE));
      b.beam(V(s * 0.58, 0.1, -0.04), V(s * 1.2, 0.0, -0.3), 0.04, o(0xd8d0bc, MAT.BONE));
      b.box(s * 0.56, 0.02, -0.22, 1.08, 0.025, 0.44, o(membrane, MAT.ENEMY, 0, 0.18));
      b.box(s * 1.05, 0.0, -0.4, 0.4, 0.02, 0.3, o(membrane, MAT.ENEMY, 0, 0.18));
    });
  const wingL = pivot(body, -0.13, 0.06, 0.05, wing(-1));
  const wingR = pivot(body, 0.13, 0.06, 0.05, wing(1));
  return { root, body, mat, glow, limbs: [wingL, wingR], parts: {} };
}

function spitter(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G);
  const flesh = 0x6f7a50;
  const belly = 0x9a9a6a;
  const dark = 0x3a4030;
  body.add(
    mesh(
      mat,
      (b) => {
        b.rock(0, 0.58, -0.12, 0.5, o(flesh, MAT.ENEMY, 0, 0.14), 1.15, 0.75, 1.3);
        for (let i = 0; i < 4; i++) b.beam(V(0, 0.86, -0.34 + i * 0.18), V(0, 1.12, -0.5 + i * 0.18), 0.05, o(0xd0c8a8, MAT.BONE));
        b.rock(0.24, 0.8, -0.3, 0.14, o(0x9fcf4a, MAT.TOXIC, 0.7));
      },
      seed,
    ),
  );
  const head = new Group();
  head.position.set(0, 0.7, 0.42);
  head.add(
    mesh(mat, (b) => {
      b.box(0, 0.08, 0.14, 0.6, 0.3, 0.5, o(flesh, MAT.ENEMY, 0, 0.1));
      b.box(0, 0.22, 0.2, 0.5, 0.08, 0.32, o(dark, MAT.ENEMY));
      b.box(0, -0.1, 0.17, 0.56, 0.1, 0.46, o(belly, MAT.ENEMY));
    }),
  );
  head.add(
    mesh(glow, (b) => {
      b.box(-0.17, 0.2, 0.38, 0.08, 0.06, 0.04, o(0xd8ff5a, MAT.GLOW, 3));
      b.box(0.17, 0.2, 0.38, 0.08, 0.06, 0.04, o(0xd8ff5a, MAT.GLOW, 3));
    }),
  );
  body.add(head);
  const sac = pivot(body, 0, 0.5, 0.62, mesh(glow, (b) => b.rock(0, 0, 0, 0.2, o(0x9fe04a, MAT.TOXIC, 1.0), 1.1, 0.9, 1)));
  const limbs: Group[] = [];
  for (const [x, z] of [[-0.38, 0.3], [0.38, 0.3], [-0.4, -0.34], [0.4, -0.34]]) {
    const s = Math.sign(x);
    limbs.push(
      pivot(
        root,
        x,
        0.48,
        z,
        mesh(mat, (b) => {
          b.beam(V(0, 0, 0), V(s * 0.18, -0.24, 0.06), 0.12, o(flesh, MAT.ENEMY));
          b.beam(V(s * 0.18, -0.24, 0.06), V(s * 0.22, -0.46, 0.14), 0.09, o(dark, MAT.ENEMY));
          b.box(s * 0.22, -0.46, 0.2, 0.16, 0.05, 0.2, o(dark, MAT.ENEMY));
        }),
      ),
    );
  }
  return { root, body, mat, glow, limbs, parts: { head, sac } };
}

function bloater(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G, 0.5);
  const skin = 0x8a7c5c;
  const rng = new RNG(seed);
  const belly = pivot(body, 0, 1.05, 0, mesh(mat, (b) => b.rock(0, 0, 0, 0.75, o(skin, MAT.ENEMY, 0, 0.12), 1.12, 1.02, 1.0), seed));
  belly.add(
    mesh(glow, (b) => {
      for (let i = 0; i < 9; i++) {
        const a = rng.range(0, TAU);
        const e = rng.range(-0.2, 0.9);
        const r = 0.74;
        const x = Math.cos(a) * Math.cos(e) * r * 1.1;
        const y = Math.sin(e) * r;
        const z = Math.sin(a) * Math.cos(e) * r;
        const orange = i % 4 === 0;
        b.rock(x, y, z, rng.range(0.09, 0.17), o(orange ? 0xffa040 : 0xc8e04a, orange ? MAT.GLOW : MAT.TOXIC, orange ? 1.6 : 1.3));
      }
    }),
  );
  body.add(
    mesh(mat, (b) => {
      b.box(0, 1.86, 0.2, 0.34, 0.3, 0.32, o(0x9a8c68, MAT.ENEMY));
      b.box(0, 1.77, 0.37, 0.16, 0.05, 0.02, o(0x2a2420, MAT.ENEMY));
    }),
  );
  body.add(
    mesh(glow, (b) => {
      b.box(-0.08, 1.9, 0.37, 0.05, 0.04, 0.02, o(0xe0ff8a, MAT.GLOW, 2.2));
      b.box(0.08, 1.9, 0.37, 0.05, 0.04, 0.02, o(0xe0ff8a, MAT.GLOW, 2.2));
    }),
  );
  const legL = pivot(root, -0.3, 0.46, 0, mesh(mat, (b) => b.box(0, -0.22, 0, 0.26, 0.46, 0.28, o(0x6a5a48, MAT.ENEMY))));
  const legR = pivot(root, 0.3, 0.46, 0, mesh(mat, (b) => b.box(0, -0.22, 0, 0.26, 0.46, 0.28, o(0x6a5a48, MAT.ENEMY))));
  const armL = pivot(body, -0.82, 1.25, 0.1, mesh(mat, (b) => b.box(0, -0.25, 0, 0.16, 0.5, 0.16, o(skin, MAT.ENEMY))));
  const armR = pivot(body, 0.82, 1.25, 0.1, mesh(mat, (b) => b.box(0, -0.25, 0, 0.16, 0.5, 0.16, o(skin, MAT.ENEMY))));
  return { root, body, mat, glow, limbs: [legL, legR, armL, armR], parts: { belly } };
}

function raider(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G, 0.5);
  const coat = 0x4e4636;
  body.add(
    mesh(
      mat,
      (b) => {
        b.cyl(0, 0.78, 0, 0.26, 0.4, 0.78, 8, o(coat, MAT.CLOTH, 0, 0.1));
        b.box(0, 1.2, 0, 0.5, 0.55, 0.3, o(0x564c3a, MAT.CLOTH));
        b.beam(V(-0.22, 1.44, 0.17), V(0.22, 0.98, 0.17), 0.06, o(0xb08a40, MAT.STEEL));
        b.box(-0.3, 1.46, 0, 0.22, 0.1, 0.34, o(0x7a4a2a, MAT.RUST), { z: 0.3 });
        b.box(0, 1.64, 0, 0.3, 0.3, 0.3, o(0x5a4a3a, MAT.ENEMY));
        b.box(0, 1.77, -0.01, 0.36, 0.14, 0.36, o(0x7a4a2a, MAT.RUST));
        b.box(0, 1.57, 0.16, 0.2, 0.14, 0.08, o(0x55554c, MAT.STEEL));
        b.cyl(0, 1.53, 0.25, 0.06, 0.07, 0.1, 8, o(0x3e3e38, MAT.STEEL), { x: Math.PI / 2 });
        b.box(0, 1.15, -0.25, 0.38, 0.45, 0.2, o(0x4a4a3a, MAT.CLOTH));
        b.box(0.1, 1.12, 0.38, 0.07, 0.1, 0.74, o(0x2e2c2a, MAT.STEEL));
        b.box(0.1, 0.99, 0.38, 0.05, 0.17, 0.08, o(0x2e2c2a, MAT.STEEL));
      },
      seed,
    ),
  );
  body.add(
    mesh(glow, (b) => {
      b.box(-0.08, 1.67, 0.16, 0.09, 0.07, 0.04, o(0xff3a2a, MAT.GLOW, 3));
      b.box(0.08, 1.67, 0.16, 0.09, 0.07, 0.04, o(0xff3a2a, MAT.GLOW, 3));
    }),
  );
  const leg = () =>
    mesh(mat, (b) => {
      b.box(0, -0.38, 0, 0.17, 0.74, 0.19, o(0x3a352c, MAT.CLOTH));
      b.box(0, -0.74, 0.04, 0.2, 0.12, 0.28, o(0x2a2622, MAT.ENEMY));
    });
  const arm = () => mesh(mat, (b) => b.box(0, -0.28, 0.06, 0.13, 0.58, 0.14, o(coat, MAT.CLOTH)));
  const legL = pivot(root, -0.12, 0.8, 0, leg());
  const legR = pivot(root, 0.12, 0.8, 0, leg());
  const armL = pivot(body, -0.33, 1.42, 0, arm());
  const armR = pivot(body, 0.33, 1.42, 0, arm());
  return { root, body, mat, glow, limbs: [legL, legR, armL, armR], parts: {} };
}

function lamprey(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G, 0.5);
  const flesh = 0x9a7466;
  const ring = 0x5e4038;
  const segs: Group[] = [];
  let parent: Group = body;
  for (let i = 0; i < 6; i++) {
    const r = 0.46 - i * 0.028;
    const seg = new Group();
    seg.position.set(0, i === 0 ? 0 : 0.46, 0);
    seg.add(
      mesh(
        mat,
        (b) => {
          b.cyl(0, 0.23, 0, r, r * 1.06, 0.48, 9, o(flesh, MAT.ENEMY, 0, 0.12));
          b.cyl(0, 0.03, 0, r * 1.1, r * 1.1, 0.07, 9, o(ring, MAT.ENEMY));
        },
        seed + i,
      ),
    );
    parent.add(seg);
    segs.push(seg);
    parent = seg;
  }
  const head = new Group();
  head.position.set(0, 0.46, 0);
  head.add(
    mesh(mat, (b) => {
      b.cyl(0, 0.05, 0, 0.42, 0.34, 0.12, 10, o(flesh, MAT.ENEMY));
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        const x = Math.cos(a) * 0.3;
        const z = Math.sin(a) * 0.3;
        b.cone(x, 0.2, z, 0.055, 0.2, 4, o(0xe8e0c8, MAT.BONE), { y: Math.atan2(-x, -z), x: 0.45 });
      }
    }),
  );
  head.add(mesh(glow, (b) => b.cyl(0, 0.12, 0, 0.21, 0.21, 0.04, 10, o(0xff4a6a, MAT.GLOW, 2.2))));
  parent.add(head);
  return { root, body, mat, glow, limbs: segs, parts: { head } };
}

function shade(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G, 0.55);
  const cloth = 0x3a3a46;
  const rng = new RNG(seed);
  body.add(
    mesh(
      mat,
      (b) => {
        b.cyl(0, 0.95, 0, 0.2, 0.46, 1.5, 7, o(cloth, MAT.CLOTH, 0, 0.16));
        b.box(0, 1.86, 0, 0.38, 0.56, 0.24, o(0x30303a, MAT.CLOTH));
        b.box(0, 2.24, 0.02, 0.34, 0.38, 0.36, o(cloth, MAT.CLOTH));
        b.cone(0, 2.52, -0.04, 0.18, 0.32, 4, o(cloth, MAT.CLOTH));
        b.box(0, 2.2, 0.18, 0.22, 0.22, 0.04, o(0x121216, MAT.ENEMY));
        for (let i = 0; i < 7; i++) {
          const a = rng.range(0, TAU);
          b.box(Math.cos(a) * 0.38, 0.28, Math.sin(a) * 0.38, 0.12, 0.5, 0.03, o(0x2a2a34, MAT.CLOTH), { y: -a, z: rng.range(-0.3, 0.3) });
        }
        b.beam(V(-0.18, 2.02, -0.1), V(-0.4, 1.4, -0.7), 0.05, o(0x2a2a34, MAT.CLOTH));
        b.beam(V(0.18, 2.02, -0.1), V(0.45, 1.5, -0.75), 0.05, o(0x2a2a34, MAT.CLOTH));
      },
      seed,
    ),
  );
  body.add(
    mesh(glow, (b) => {
      b.box(-0.06, 2.24, 0.21, 0.05, 0.04, 0.02, o(0xbff4ff, MAT.GLOW, 3.5));
      b.box(0.06, 2.24, 0.21, 0.05, 0.04, 0.02, o(0xbff4ff, MAT.GLOW, 3.5));
    }),
  );
  const arm = () =>
    mesh(mat, (b) => {
      b.box(0, -0.5, 0, 0.08, 1.0, 0.08, o(cloth, MAT.CLOTH));
      b.beam(V(0, -0.98, 0), V(0, -1.55, 0.16), 0.05, o(0xcfcab8, MAT.BONE));
    });
  const armL = pivot(body, -0.27, 2.02, 0, arm());
  const armR = pivot(body, 0.27, 2.02, 0, arm());
  return { root, body, mat, glow, limbs: [armL, armR], parts: {} };
}

function brute(G: Globals, seed: number): CreatureModel {
  const { mat, glow, root, body } = rig(G, 0.45);
  const skin = 0x7c6a58;
  const dark = 0x4e4034;
  const steel = 0x6e7378;
  body.add(
    mesh(
      mat,
      (b) => {
        b.box(0, 1.85, -0.05, 1.15, 1.0, 0.8, o(skin, MAT.ENEMY, 0, 0.12), { x: 0.35 });
        b.box(0, 1.25, 0.05, 0.95, 0.55, 0.7, o(skin, MAT.ENEMY, 0, 0.12));
        b.rock(0, 2.35, -0.28, 0.6, o(0x6e5c4a, MAT.ENEMY), 1.2, 0.8, 1);
        b.box(0, 2.25, 0.58, 0.42, 0.38, 0.42, o(0x8a7660, MAT.ENEMY));
        b.box(0, 2.07, 0.7, 0.36, 0.12, 0.2, o(dark, MAT.ENEMY));
        for (let i = 0; i < 4; i++) b.box(-0.12 + i * 0.08, 2.13, 0.8, 0.04, 0.06, 0.03, o(0xe0d8c0, MAT.BONE));
        b.box(-0.62, 2.32, 0.05, 0.5, 0.15, 0.62, o(steel, MAT.STEEL), { z: 0.3 });
        b.box(0.62, 2.32, 0.05, 0.5, 0.15, 0.62, o(steel, MAT.STEEL), { z: -0.3 });
        b.beam(V(-0.55, 2.3, 0.4), V(0.5, 1.2, 0.45), 0.06, o(0x55595c, MAT.STEEL));
        b.beam(V(0.55, 2.3, 0.4), V(-0.5, 1.2, 0.45), 0.06, o(0x55595c, MAT.STEEL));
      },
      seed,
    ),
  );
  // the car door strapped across its chest
  body.add(
    mesh(mat, (b) => {
      b.box(0, 1.66, 0.52, 0.98, 0.88, 0.08, o(0x7a3426, MAT.RUST, 0, 0.18), { x: 0.25 });
      b.box(0, 1.88, 0.58, 0.62, 0.3, 0.02, o(0x1a1d20, MAT.STEEL), { x: 0.25 });
      b.box(0.32, 1.6, 0.6, 0.14, 0.04, 0.04, o(0x9aa0a4, MAT.STEEL), { x: 0.25 });
    }),
  );
  body.add(
    mesh(glow, (b) => {
      b.box(-0.11, 2.3, 0.79, 0.07, 0.05, 0.03, o(0xff5030, MAT.GLOW, 3.5));
      b.box(0.11, 2.3, 0.79, 0.07, 0.05, 0.03, o(0xff5030, MAT.GLOW, 3.5));
    }),
  );
  const arm = (s: number) =>
    mesh(mat, (b) => {
      b.box(0, -0.55, 0, 0.36, 1.1, 0.38, o(skin, MAT.ENEMY, 0, 0.12));
      b.box(0, -1.2, 0.05, 0.48, 0.42, 0.48, o(dark, MAT.ENEMY));
      if (s < 0) for (let i = 0; i < 3; i++) b.beam(V(-0.18, -0.6 - i * 0.18, 0), V(-0.45, -0.55 - i * 0.2, 0.1), 0.04, o(0x8c9196, MAT.STEEL));
    });
  const leg = () =>
    mesh(mat, (b) => {
      b.box(0, -0.5, 0, 0.42, 1.0, 0.44, o(skin, MAT.ENEMY, 0, 0.12));
      b.box(0, -0.96, 0.1, 0.48, 0.14, 0.62, o(dark, MAT.ENEMY));
    });
  const legL = pivot(root, -0.36, 1.0, -0.1, leg());
  const legR = pivot(root, 0.36, 1.0, -0.1, leg());
  const armL = pivot(body, -0.78, 2.2, 0.15, arm(-1));
  const armR = pivot(body, 0.78, 2.2, 0.15, arm(1));
  return { root, body, mat, glow, limbs: [legL, legR, armL, armR], parts: {} };
}

const BUILDERS: Record<EnemyKind, (G: Globals, seed: number) => CreatureModel> = {
  hound,
  husk,
  tick,
  kite,
  spitter,
  bloater,
  raider,
  lamprey,
  shade,
  brute,
};

export function buildCreature(kind: EnemyKind, G: Globals, seed: number): CreatureModel {
  return BUILDERS[kind](G, seed);
}

// ---------------------------------------------------------------------- posing

export function poseCreature(kind: EnemyKind, m: CreatureModel, p: Pose) {
  const L = m.limbs;
  switch (kind) {
    case 'hound': {
      const sw = Math.sin(p.anim * 2.2) * Math.min(1, p.speed / 3) * 0.8;
      L[0].rotation.x = sw;
      L[3].rotation.x = sw;
      L[1].rotation.x = -sw;
      L[2].rotation.x = -sw;
      m.body.position.z = p.lunge * 0.45;
      m.body.rotation.x = -p.lunge * 0.25 + Math.sin(p.anim * 4.4) * 0.03;
      break;
    }
    case 'husk': {
      const sw = Math.sin(p.anim * 2) * Math.min(1, p.speed / 2) * 0.6;
      L[0].rotation.x = sw;
      L[1].rotation.x = -sw;
      L[2].rotation.x = p.aggro ? -1.2 - p.lunge * 1.2 : -sw * 0.5;
      L[3].rotation.x = p.aggro ? -1.0 - p.lunge * 1.4 : sw * 0.5;
      m.body.rotation.x = p.lunge * 0.3;
      break;
    }
    case 'tick': {
      const sc = Math.min(1, p.speed / 2.5);
      L.forEach((g, i) => {
        const ph = p.anim * 3 + (i % 2 === (i < 3 ? 0 : 1) ? 0 : Math.PI);
        g.rotation.y = Math.sin(ph) * 0.5 * sc;
        g.rotation.z = (i < 3 ? 1 : -1) * (p.alt > 0.05 ? 0.5 : Math.max(0, Math.cos(ph)) * 0.25 * sc);
      });
      m.body.position.y = p.alt + Math.abs(Math.sin(p.anim * 6)) * 0.025 * sc;
      m.body.rotation.x = p.alt > 0.05 ? -0.45 : -p.lunge * 0.3;
      m.body.position.z = p.lunge * 0.12;
      break;
    }
    case 'kite': {
      const diving = p.mode === 2;
      const fold = diving ? 1 : p.mode === 1 ? p.charge * 0.6 : 0;
      const flap = Math.sin(p.t * (diving ? 3 : 9) + p.anim) * (1 - fold * 0.85);
      // a shallow V even mid-flap, so the wings show their surface
      const dihedral = 0.28 * (1 - fold);
      L[0].rotation.z = flap * 0.65 - dihedral;
      L[1].rotation.z = -flap * 0.65 + dihedral;
      L[0].rotation.y = -fold * 0.9;
      L[1].rotation.y = fold * 0.9;
      m.body.position.y = p.alt + Math.sin(p.t * 9 + p.anim) * 0.05 * (1 - fold);
      m.body.rotation.x = diving ? 0.55 : p.mode === 3 ? -0.35 : Math.sin(p.t * 1.3) * 0.08;
      m.body.rotation.z = Math.sin(p.t * 0.9 + p.anim) * 0.2 * (1 - fold);
      break;
    }
    case 'spitter': {
      const sc = Math.min(1, p.speed / 2.5);
      const ph = Math.sin(p.anim * 2.4);
      L[0].rotation.x = ph * 0.5 * sc;
      L[3].rotation.x = ph * 0.5 * sc;
      L[1].rotation.x = -ph * 0.5 * sc;
      L[2].rotation.x = -ph * 0.5 * sc;
      m.body.position.y = Math.abs(ph) * 0.1 * sc;
      m.parts.sac.scale.setScalar(1 + p.charge * 0.9 + Math.sin(p.t * 3) * 0.05);
      m.parts.head.rotation.x = -p.charge * 0.4;
      m.glow.uniforms.uEmitBoost.value = 1 + p.charge * 2.4;
      break;
    }
    case 'bloater': {
      const sc = Math.min(1, p.speed / 1.5);
      const w = Math.sin(p.anim * 2) * sc;
      m.body.rotation.z = w * 0.12;
      L[0].rotation.x = w * 0.5;
      L[1].rotation.x = -w * 0.5;
      L[2].rotation.z = -0.3 - Math.abs(w) * 0.2;
      L[3].rotation.z = 0.3 + Math.abs(w) * 0.2;
      const swell = 1 + p.charge * 0.35 + (p.charge > 0 ? Math.sin(p.t * 34) * 0.04 * p.charge : 0) + Math.sin(p.t * 1.5) * 0.03;
      m.parts.belly.scale.setScalar(swell);
      m.glow.uniforms.uEmitBoost.value = 1 + p.charge * (2 + 2 * Math.sin(p.t * 20));
      break;
    }
    case 'raider': {
      const sw = Math.sin(p.anim * 2) * Math.min(1, p.speed / 3) * 0.7;
      L[0].rotation.x = sw;
      L[1].rotation.x = -sw;
      const aiming = p.charge > 0 || p.mode === 2;
      L[2].rotation.x = aiming ? -1.3 : -0.9;
      L[3].rotation.x = aiming ? -1.45 : -1.1;
      m.body.position.y = Math.abs(Math.sin(p.anim * 2)) * 0.04 * Math.min(1, p.speed / 3);
      m.body.position.z = p.mode === 2 ? -0.05 * Math.abs(Math.sin(p.t * 40)) : 0;
      m.body.rotation.x = p.lunge * 0.3;
      break;
    }
    case 'lamprey': {
      const up = p.alt;
      m.body.position.y = -3.2 * (1 - up);
      L.forEach((g, i) => {
        const k = i / L.length;
        // a lazy S-curve that sways, and coils forward to bite
        g.rotation.x = Math.sin(p.t * 2.1 + i * 0.7) * 0.07 + Math.sin(i * 1.1 + 0.6) * 0.12 + p.lunge * 0.22 + p.charge * 0.05 * k;
        g.rotation.z = Math.sin(p.t * 1.6 + i * 0.9) * 0.09;
      });
      m.parts.head.rotation.x = 0.3 + p.lunge * 0.4;
      m.glow.uniforms.uEmitBoost.value = 1 + p.lunge * 1.5;
      break;
    }
    case 'shade': {
      const fast = Math.min(1, p.speed / 6);
      m.body.position.y = Math.sin(p.t * 2 + p.anim) * 0.05;
      m.body.rotation.x = 0.08 + fast * 0.3;
      const strike = p.lunge;
      L[0].rotation.x = 0.2 + fast * 0.9 - strike * 2.4;
      L[1].rotation.x = 0.25 + fast * 0.9 - strike * 2.0;
      L[0].rotation.z = -0.15 - strike * 0.4;
      L[1].rotation.z = 0.15 + strike * 0.4;
      break;
    }
    case 'brute': {
      const sc = Math.min(1, p.speed / 2);
      const sw = Math.sin(p.anim * 1.6) * sc * 0.45;
      const charging = p.mode === 2;
      L[0].rotation.x = charging ? Math.sin(p.anim * 3) * 0.8 : sw;
      L[1].rotation.x = charging ? -Math.sin(p.anim * 3) * 0.8 : -sw;
      const slam = p.lunge;
      L[2].rotation.x = charging ? 0.7 : -sw * 0.6 - slam * 2.6;
      L[3].rotation.x = charging ? 0.7 : sw * 0.6 - slam * 2.6;
      L[2].rotation.z = -p.charge * 0.7;
      L[3].rotation.z = p.charge * 0.7;
      m.body.rotation.x = charging ? 0.35 : -p.charge * 0.18 + slam * 0.15;
      m.body.rotation.z = Math.sin(p.anim * 1.6) * 0.05 * sc;
      m.body.position.y = p.mode === 4 ? -0.15 : 0;
      break;
    }
  }
}
