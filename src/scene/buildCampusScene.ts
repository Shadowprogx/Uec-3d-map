import * as THREE from 'three';
import {
  CampusAssets,
  ParkAssets,
  computeBuildingD1Passage,
  getBuildingDisplayName,
  isGarageBuilding,
} from '../utils/campusModel';
import { buildParkZone } from './buildParkZone';
import {
  createBasicMaterial,
  createBuildingCFacadeMaterial,
  createCanvasMaterial,
  createCanvasTexture,
  createCrownMaterial,
  createFacade1617Canvas,
  createNumberSpriteTexture,
  createWallMaterial,
} from './textures';

export interface BuiltCampusScene {
  hitMeshes: THREE.Object3D[];
  numberSprites: THREE.Sprite[];
  setNumbersVisible: (visible: boolean) => void;
  setSelectedBuilding: (buildingIndex: number | null) => void;
  dispose: () => void;
}

const FULL_UV: [number, number][] = [
  [0, 1],
  [1, 1],
  [1, 0],
  [0, 0],
];

const ROOF_OVERLAYS: Record<string, [number, number, number, number]> = {
  'الهنجر الأزرق': [237, 207, 1040, 400],
  'غرفة خدمات': [200, 410, 290, 505],
  'مبنى خدمات 1': [1153, 178, 1340, 548],
  'مبنى خدمات 2': [1377, 320, 1595, 545],
  'مبنى A': [515, 632, 1005, 1045],
  'مبنى B': [1126, 618, 1612, 1035],
  'المبنى الصغير': [203, 905, 412, 1130],
};

function createSeededRandom(seed: number): () => number {
  let sd = seed | 0;
  return () => {
    sd = (sd + 0x6d2b79f5) | 0;
    let t = Math.imul(sd ^ (sd >>> 15), 1 | sd);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildCampusScene(
  scene: THREE.Scene,
  assets: CampusAssets,
  parkAssets: ParkAssets,
  maxAnisotropy: number,
  onTextureLoaded: () => void,
  onAllTexturesLoaded?: () => void,
): BuiltCampusScene {
  const { buildings: D, groundTextureUrl, aerialDetailTextureUrl } = assets;
  let allLoadedCalled = false;
  const loadingManager = new THREE.LoadingManager(() => {
    if (!allLoadedCalled) {
      allLoadedCalled = true;
      onTextureLoaded();
      onAllTexturesLoaded?.();
    }
  });
  const loader = new THREE.TextureLoader(loadingManager);

  const loadTex = (url: string): THREE.Texture => {
    const t = loader.load(url, () => onTextureLoaded());
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAnisotropy;
    return t;
  };

  const lam = (color: string) =>
    new THREE.MeshLambertMaterial({ color });

  const poly = (
    pts: [number, number, number][],
    uvs: [number, number][],
    material: THREE.Material,
  ): THREE.Mesh => {
    const g = new THREE.BufferGeometry();
    const indices = pts.length === 4 ? [0, 3, 2, 0, 2, 1] : [0, 1, 2];
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        indices.flatMap((k) => pts[k]),
        3,
      ),
    );
    g.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute(
        indices.flatMap((k) => uvs[k]),
        2,
      ),
    );
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    scene.add(mesh);
    return mesh;
  };

  const cube = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  const hitMeshes: THREE.Object3D[] = [];
  const facade1617Canvases: Record<number, HTMLCanvasElement> = {};

  const tagHit = (
    mesh: THREE.Object3D,
    buildingIndex: number,
    displayName: string,
  ): THREE.Object3D => {
    mesh.userData.buildingIndex = buildingIndex;
    mesh.userData.n = displayName;
    hitMeshes.push(mesh);
    return mesh;
  };

  // 1. Core 18 Buildings (Walls, Roofs, Parapets, Gables)
  D.forEach((b, idx) => {
    const x0 = b.f[0] - 300;
    const x1 = b.f[2] - 300;
    const z0 = b.f[1] - 557;
    const z1 = b.f[3] - 557;
    const h = b.h;
    const w = x1 - x0;
    const d = z1 - z0;
    const roof = createBasicMaterial({ map: loadTex(b.r) });
    const made: THREE.Mesh[] = [];
    const displayName = getBuildingDisplayName(b.n, idx);
    const garage = isGarageBuilding(b.n);

    const side = (
      a: [number, number],
      c: [number, number],
      m: THREE.Material,
    ) => {
      made.push(
        poly(
          [
            [a[0], h, a[1]],
            [c[0], h, c[1]],
            [c[0], 0, c[1]],
            [a[0], 0, a[1]],
          ],
          FULL_UV,
          m,
        ),
      );
    };

    if (idx === 2) {
      side([x1, z1], [x1, z0], createWallMaterial(d, h, '#ead9a4', maxAnisotropy));
      side([x0, z0], [x0, z1], createWallMaterial(d, h, '#ead9a4', maxAnisotropy));
    } else if (idx === 11) {
      side([x1, z1], [x1, z0], createWallMaterial(d, h, '#ead9a4', maxAnisotropy));
    } else if (idx === 3) {
      const librarySides: [[number, number], [number, number]][] = [
        [[x0, z1], [x1, z1]],
        [[x1, z0], [x0, z0]],
        [[x1, z1], [x1, z0]],
        [[x0, z0], [x0, z1]],
      ];
      for (const [p, q] of librarySides) {
        side(
          p,
          q,
          createWallMaterial(
            Math.abs(q[0] - p[0]) || d,
            h,
            '#e6d3a3',
            maxAnisotropy,
          ),
        );
      }
    } else if (idx === 1) {
      side([x0, z1], [x1, z1], createWallMaterial(w, h, '#efe3b4', maxAnisotropy));
      side([x1, z0], [x0, z0], createWallMaterial(w, h, '#efe3b4', maxAnisotropy));
    } else if (!garage) {
      const is1617 = idx > 14;
      let front: THREE.Material;
      if (is1617) {
        const canvas = createFacade1617Canvas(w, h, idx + 1);
        facade1617Canvases[idx + 1] = canvas;
        front = createBasicMaterial({
          map: createCanvasTexture(canvas, maxAnisotropy),
        });
      } else if (b.s) {
        front = createBasicMaterial({ map: loadTex(b.s) });
      } else {
        front = createWallMaterial(w, h, '#cdb693', maxAnisotropy);
      }

      side([x0, z1], [x1, z1], front);
      side(
        [x1, z0],
        [x0, z0],
        createWallMaterial(w, h, is1617 ? '#ecdfb8' : '#cdb693', maxAnisotropy),
      );
      side(
        [x1, z1],
        [x1, z0],
        createWallMaterial(d, h, is1617 ? '#ecdfb8' : '#e3cfa9', maxAnisotropy),
      );
      side(
        [x0, z0],
        [x0, z1],
        createWallMaterial(d, h, is1617 ? '#e2d3a8' : '#a8916f', maxAnisotropy),
      );
    }

    if (!b.g) {
      made.push(
        poly(
          [
            [x0, h, z0],
            [x1, h, z0],
            [x1, h, z1],
            [x0, h, z1],
          ],
          FULL_UV,
          roof,
        ),
      );
      const pMat = createWallMaterial(w, 4, '#eadbbb', maxAnisotropy);
      const qMat = createWallMaterial(d, 4, '#eadbbb', maxAnisotropy);
      const parapets: [number, number, number, number, THREE.Material][] = [
        [x0, z1, x1, z1, pMat],
        [x1, z0, x0, z0, pMat],
        [x1, z1, x1, z0, qMat],
        [x0, z0, x0, z1, qMat],
      ];
      for (const [a, c, e, f, m] of parapets) {
        poly(
          [
            [a, h + 3, c],
            [e, h + 3, f],
            [e, h, f],
            [a, h, c],
          ],
          FULL_UV,
          m,
        );
      }
    } else {
      const topY = h + b.g;
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      const endMat = createBasicMaterial({ color: '#bda887' });
      if (d >= w) {
        made.push(
          poly(
            [
              [x0, h, z0],
              [mx, topY, z0],
              [mx, topY, z1],
              [x0, h, z1],
            ],
            [
              [0, 1],
              [0.5, 1],
              [0.5, 0],
              [0, 0],
            ],
            roof,
          ),
          poly(
            [
              [mx, topY, z0],
              [x1, h, z0],
              [x1, h, z1],
              [mx, topY, z1],
            ],
            [
              [0.5, 1],
              [1, 1],
              [1, 0],
              [0.5, 0],
            ],
            roof,
          ),
        );
        for (const z of [z0, z1]) {
          poly(
            [
              [x0, h, z],
              [x1, h, z],
              [mx, topY, z],
            ],
            FULL_UV,
            endMat,
          );
        }
      } else {
        made.push(
          poly(
            [
              [x0, h, z0],
              [x1, h, z0],
              [x1, topY, mz],
              [x0, topY, mz],
            ],
            [
              [0, 1],
              [1, 1],
              [1, 0.5],
              [0, 0.5],
            ],
            roof,
          ),
          poly(
            [
              [x0, topY, mz],
              [x1, topY, mz],
              [x1, h, z1],
              [x0, h, z1],
            ],
            [
              [0, 0.5],
              [1, 0.5],
              [1, 0],
              [0, 0],
            ],
            roof,
          ),
        );
        for (const x of [x0, x1]) {
          if (x !== x0 || idx !== 11) {
            poly(
              [
                [x, h, z0],
                [x, h, z1],
                [x, topY, mz],
              ],
              FULL_UV,
              endMat,
            );
          }
        }
      }
    }

    made.forEach((m) => tagHit(m, idx, displayName));
  });

  // 2. Ground & Horizon Sand
  poly(
    [
      [-330, 0, -587],
      [294, 0, -587],
      [294, 0, 557],
      [-330, 0, 557],
    ],
    FULL_UV,
    createBasicMaterial({ map: loadTex(groundTextureUrl) }),
  );

  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(10000, 10000),
    createBasicMaterial({ color: '#c99774' }),
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -2, 340);
  scene.add(sand);

  // 3. Perimeter Tree Groves (deterministic seeded placement)
  const treeRnd = createSeededRandom(1337);
  const crownGeo = new THREE.IcosahedronGeometry(6, 1);
  const leafMats = ['#3d5a30', '#4d6d38', '#324a28'].map(
    (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true }),
  );
  const trunkGeo = new THREE.CylinderGeometry(1, 1.6, 9, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#5b4330' });

  const addTree = (x: number, z: number, i: number) => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 4;
    g.add(trunk);
    for (let j = 0; j < 6; j++) {
      const t = new THREE.Mesh(crownGeo, leafMats[(i + j) % 3]);
      t.position.set(
        (treeRnd() - 0.5) * 9,
        10 + j * 2.4,
        (treeRnd() - 0.5) * 9,
      );
      t.scale.setScalar(1.15 - j * 0.12);
      t.castShadow = true;
      g.add(t);
    }
    g.position.set(x - 300, 0, z - 557);
    scene.add(g);
  };

  for (let z = 30, i = 0; z < 1070; z += 15, i++) {
    addTree(540, z, i);
    addTree(556, z + 7, i + 1);
  }
  for (let x = 80, i = 0; x < 540; x += 15, i++) {
    addTree(x, 18, i);
  }

  // 4. Lighting & Atmospheric Horizon
  scene.background = new THREE.Color('#cfd9e2');
  scene.fog = new THREE.Fog('#cfd9e2', 3200, 8200);
  scene.add(new THREE.HemisphereLight('#dfeaff', '#8a6e50', 0.85));

  const sun = new THREE.DirectionalLight('#ffe3b0', 0.9);
  sun.position.set(620, 860, 600);
  sun.target.position.set(0, 0, 340);
  scene.add(sun.target);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -760,
    right: 760,
    top: 1180,
    bottom: -1180,
    near: 50,
    far: 3200,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  // 5. High-Res Aerial Detail Overlays & Rooftop Equipment
  const detailTex = loadTex(aerialDetailTextureUrl);
  const hiMat = createBasicMaterial({ map: detailTex });
  const cream = lam('#eadcbc');
  const grey = lam('#9b9a98');
  const dark = lam('#2c2c30');
  const glass = new THREE.MeshPhongMaterial({
    color: '#233b4a',
    shininess: 120,
    specular: '#bbccdd',
  });

  const P = (x: number, y: number): [number, number] => [
    185 + (x - 515) * 0.278 - 300,
    886 + (y - 632) * 0.278 - 557,
  ];
  const uv = (x: number, y: number): [number, number] => [
    x / 1712,
    1 - y / 1376,
  ];
  const topq = (a: number, b: number, c: number, d: number, h: number) => {
    const [x0, z0] = P(a, b);
    const [x1, z1] = P(c, d);
    poly(
      [
        [x0, h, z0],
        [x1, h, z0],
        [x1, h, z1],
        [x0, h, z1],
      ],
      [uv(a, b), uv(c, b), uv(c, d), uv(a, d)],
      hiMat,
    );
  };

  // Shadow catcher on ground
  const shadeMat = new THREE.ShadowMaterial({ opacity: 0.25 });
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(700, 1100), shadeMat);
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.set(0, 0.5, 0);
  catcher.receiveShadow = true;
  scene.add(catcher);

  // Rooftop penthouses
  const pent = (
    a: number,
    b: number,
    c: number,
    d: number,
    base: number,
    h: number,
  ) => {
    const [x0, z0] = P(a, b);
    const [x1, z1] = P(c, d);
    cube((x0 + x1) / 2, base, (z0 + z1) / 2, x1 - x0, h, z1 - z0, cream);
    topq(a, b, c, d, base + h + 0.2);
  };

  const pentRooms: [number, number, number, number, number][] = [
    [515, 685, 615, 745, 9],
    [863, 680, 962, 740, 9],
    [703, 753, 740, 790, 6],
    [765, 752, 803, 790, 6],
    [1128, 675, 1230, 735, 9],
    [1320, 614, 1385, 680, 10],
    [1474, 668, 1575, 725, 9],
    [1318, 740, 1353, 778, 6],
    [1379, 740, 1414, 778, 6],
    [1212, 906, 1275, 968, 3],
    [1462, 899, 1525, 963, 3],
  ];
  pentRooms.forEach((r) => pent(r[0], r[1], r[2], r[3], 56, r[4]));
  pent(290, 818, 412, 905, 28, 5);

  for (const [a, b, c, d] of [
    [708, 796, 797, 862],
    [1322, 782, 1410, 850],
  ]) {
    const [x0, z0] = P(a, b);
    const [x1, z1] = P(c, d);
    for (const z of [z0, z1]) cube((x0 + x1) / 2, 56, z, x1 - x0 + 2, 4, 2, cream);
    for (const x of [x0, x1]) cube(x, 56, (z0 + z1) / 2, 2, 4, z1 - z0, cream);
  }

  // Rooftop HVAC pipes
  const pipe = (pts: [number, number][]) => {
    for (let i = 1; i < pts.length; i++) {
      const a = P(pts[i - 1][0], pts[i - 1][1]);
      const b = P(pts[i][0], pts[i][1]);
      cube(
        (a[0] + b[0]) / 2,
        57.2,
        (a[1] + b[1]) / 2,
        Math.abs(b[0] - a[0]) + 1.4,
        1.4,
        Math.abs(b[1] - a[1]) + 1.4,
        grey,
      );
    }
  };
  const pipeRuns: [number, number][][] = [
    [[630, 712], [672, 712], [672, 935], [715, 935], [715, 872]],
    [[545, 790], [650, 790], [650, 935]],
    [[800, 800], [870, 800], [870, 912], [775, 912]],
    [[545, 790], [545, 955]],
    [[955, 775], [955, 950]],
    [[1260, 720], [1260, 895], [1465, 895], [1465, 750]],
    [[1295, 720], [1295, 860], [1322, 860]],
    [[1160, 790], [1160, 945]],
    [[1572, 760], [1572, 935]],
  ];
  pipeRuns.forEach(pipe);

  const acMat = lam('#d8d8d4');
  for (const [x, y] of [
    [600, 985],
    [880, 1005],
    [900, 1000],
    [920, 980],
    [1220, 975],
    [1465, 1000],
    [1490, 1000],
    [285, 960],
    [270, 1085],
    [575, 760],
    [1535, 745],
  ]) {
    const [a, b] = P(x, y);
    cube(a, x < 450 ? 28 : 56, b, 4, 2.5, 3, acMat);
  }

  // Admin building rooftop AC units
  [
    [0.15, 0.15, 18, 14],
    [0.45, 0.12, 12, 12],
    [0.78, 0.18, 22, 10],
    [0.2, 0.45, 14, 24],
    [0.5, 0.4, 26, 18],
    [0.8, 0.5, 16, 22],
    [0.3, 0.75, 22, 12],
    [0.65, 0.78, 28, 14],
    [0.12, 0.88, 12, 10],
  ].forEach(([u, v, w, d], i) => {
    const x = 38 + 127 * u;
    const z = -274 + 132 * v;
    cube(x, 50, z, w, 4 + (i % 3) * 2, d, i % 2 ? grey : cream);
    cube(x, 54 + (i % 3) * 2, z, w * 0.5, 1.5, d * 0.5, dark);
  });

  // Building entrances
  const addDoor = (cx: number, z: number, h: number) => {
    cube(cx, 0, z + 1, 26, h, 2, cream);
    cube(cx, 13, z + 2.2, 18, h - 18, 1, glass);
    for (let i = -9; i <= 9; i += 6) {
      cube(cx + i, 13, z + 2.8, 0.8, h - 18, 0.8, cream);
    }
    cube(cx, 11, z + 8, 28, 2.5, 14, cream);
    for (const i of [-12, 12]) cube(cx + i, 0, z + 13, 2, 11, 2, cream);
    cube(cx, 0, z + 3, 12, 10, 1, dark);
  };
  D.forEach((b, idx) => {
    if (b.h > 45 && b.s && idx !== 3 && idx < 15) {
      addDoor((b.f[0] + b.f[2]) / 2 - 300, b.f[3] - 557, b.h - 6);
    }
  });

  // Parked cars
  const wheelGeo = new THREE.CylinderGeometry(2, 2, 1.4, 10);
  const addCar = (px: number, py: number, color: string, turn = 0) => {
    const g = new THREE.Group();
    const addPart = (
      w: number,
      h: number,
      d: number,
      y: number,
      m: THREE.Material,
    ) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.y = y;
      o.castShadow = true;
      g.add(o);
    };
    addPart(18, 4, 8.5, 3.5, new THREE.MeshPhongMaterial({ color, shininess: 90 }));
    addPart(10, 3.5, 8, 7, glass);
    addPart(8, 0.8, 8.2, 9, lam(color));
    for (const x of [-6, 6]) {
      for (const z of [-4, 4]) {
        const t = new THREE.Mesh(wheelGeo, dark);
        t.rotation.x = Math.PI / 2;
        t.position.set(x, 2, z);
        g.add(t);
      }
    }
    g.position.set(px - 300, 0.4, py - 557);
    g.rotation.y = turn;
    scene.add(g);
  };
  [
    '#15151a',
    '#e8e8e8',
    '#9a9da2',
    '#222228',
    '#b9bcc0',
    '#2a2d33',
    '#f4f4f4',
    '#8d9096',
    '#1b1b20',
  ].forEach((c, i) => addCar(286, 142 + i * 12, c));
  addCar(326, 130, '#111111', 0);
  addCar(466, 251, '#111111', 0);
  addCar(515, 935, '#eeeeee', Math.PI / 2);

  // Avenue street lamps
  for (let y = 80; y < 1060; y += 110) {
    cube(-240, 0, y - 557, 1.5, 34, 1.5, grey);
    cube(-235, 34, y - 557, 11, 1.5, 2.5, dark);
  }

  // 6. Covered Parking Garages (5-11)
  const garageFloorMat = lam('#77706a');
  D.forEach((b) => {
    if (!isGarageBuilding(b.n)) return;
    const x0 = b.f[0] - 300;
    const x1 = b.f[2] - 300;
    const z0 = b.f[1] - 557;
    const z1 = b.f[3] - 557;
    const w = x1 - x0;
    const d = z1 - z0;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 2, d + 2), garageFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((x0 + x1) / 2, 0.42, (z0 + z1) / 2);
    scene.add(floor);

    const nx = Math.max(1, Math.round(w / 18));
    const nz = Math.max(1, Math.round(d / 18));
    for (let i = 0; i <= nx; i++) {
      for (let j = 0; j <= nz; j++) {
        if (i > 0 && i < nx && j > 0 && j < nz) continue;
        cube(
          x0 + 1 + ((w - 2) * i) / nx,
          0,
          z0 + 1 + ((d - 2) * j) / nz,
          1.6,
          b.h,
          1.6,
          grey,
        );
      }
    }
    for (const x of [x0 + 1, x1 - 1]) cube(x, b.h - 2, (z0 + z1) / 2, 1.4, 2, d, cream);
    for (const z of [z0 + 1, z1 - 1]) cube((x0 + x1) / 2, b.h - 2, z, w, 2, 1.4, cream);
  });

  // 7. Building C (No. 2)
  {
    const CF = D[1].f;
    const CX = CF[2] - 300;
    const CZ0 = CF[1] - 557;
    const CZ1 = CF[3] - 557;
    const CD = CZ1 - CZ0;
    const CH = 55;
    const CZ = (px: number) => CZ1 - ((px - 22) / 1019) * CD;
    const CY = (py: number) => ((525 - py) / 263) * CH;

    for (const [x, front] of [
      [CX + 0.4, true],
      [CF[0] - 300 - 0.4, false],
    ] as [number, boolean][]) {
      const a = front ? CZ1 : CZ0;
      const e = front ? CZ0 : CZ1;
      const m = poly(
        [
          [x, CH, a],
          [x, CH, e],
          [x, 0, e],
          [x, 0, a],
        ],
        FULL_UV,
        createBuildingCFacadeMaterial(front, maxAnisotropy),
      );
      tagHit(m, 1, '2 - Building C');
    }

    const trim = lam('#f3e9bf');
    for (const py of [262, 303, 372]) {
      cube(CX + 1, CY(py) - 1, (CZ0 + CZ1) / 2, 2.4, 1.4, CD + 2, trim);
    }
    for (const px of [
      33, 121, 210, 298, 386, 470, 556, 640, 722, 802, 880, 958, 1032,
    ]) {
      cube(CX + 0.9, 0, CZ(px), 1, CY(376), 2.2, trim);
    }

    const dz = CZ(602);
    cube(CX + 0.8, CY(512), CZ(594), 0.6, CY(474) - CY(512), 7.6, dark);
    cube(CX + 5, CY(450), dz, 10, 3, CZ(545) - CZ(660), trim);
    for (const px of [553, 653]) cube(CX + 9, 0, CZ(px), 2, CY(450), 2, trim);
    for (let i = 0; i < 5; i++) {
      cube(
        CX + 2 + i * 2.4,
        0,
        CZ(598),
        2.4,
        CY(512) * (1 - i / 5),
        9,
        lam('#b9b3a4'),
      );
    }
    for (const px of [574, 620]) cube(CX + 7, 0, CZ(px), 12, CY(500), 1, lam('#d9c689'));

    const bushMat = lam('#6f8650');
    for (const px of [92, 422, 760]) {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(5, 1), bushMat);
      s.position.set(CX + 9, 10, CZ(px));
      s.castShadow = true;
      scene.add(s);
      cube(CX + 9, 0, CZ(px), 1, 7, 1, dark);
    }
    for (const px of [55, 464, 785]) {
      cube(CX + 16, 0, CZ(px), 0.9, 58, 0.9, dark);
      cube(CX + 18, 57, CZ(px), 5, 1.4, 2, grey);
    }
  }

  // 8. Library (No. 4)
  {
    const n0 = scene.children.length;
    const LF = D[3].f;
    const LX0 = LF[0] - 300;
    const LW = LF[2] - LF[0];
    const LZ = LF[3] - 557;
    const LX = (px: number) => LX0 + ((px - 58) / 757) * LW;
    const LY = (py: number) => ((375 - py) / 285) * 50;

    const addLibFace = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      z: number,
      m: THREE.Material,
    ) => {
      const o = poly(
        [
          [x0, y1, z],
          [x1, y1, z],
          [x1, y0, z],
          [x0, y0, z],
        ],
        FULL_UV,
        m,
      );
      tagHit(o, 3, '4 - Library');
      return o;
    };

    addLibFace(
      LX0,
      LX0 + LW,
      0,
      50,
      LZ + 0.4,
      createCanvasMaterial(
        1514,
        570,
        (g) => {
          g.scale(2, 2);
          g.translate(-58, -90);
          const r = (x: number, y: number, w: number, h: number, c: string) => {
            g.fillStyle = c;
            g.fillRect(x, y, w, h);
          };
          r(58, 90, 757, 285, '#e8d5a6');
          r(58, 90, 757, 42, '#efdfb4');
          r(58, 90, 757, 5, '#d2bb88');
          r(58, 132, 757, 5, '#c3aa78');
          r(58, 348, 757, 27, '#c9b186');
          for (const x of [70, 214, 645, 800]) r(x, 137, 4, 211, '#cfb884');
          r(332, 140, 20, 208, '#c4aa7a');
          r(524, 140, 20, 208, '#c4aa7a');
          r(430, 130, 4, 218, '#cfb884');

          const win = (x: number, y: number, h: number) => {
            r(x - 10, y - 3, 20, h + 6, '#f3e6c0');
            r(x - 8, y, 16, h, '#2c3036');
            r(x - 1, y, 2, h, '#b7ab8c');
            if (h > 40) {
              for (let i = 1; i < 4; i++) r(x - 8, y + (h * i) / 4, 16, 2, '#b7ab8c');
            }
          };

          for (const x of [128, 167, 254, 292, 363, 401, 472, 510, 582, 620, 706, 744])
            win(x, 168, 29);
          for (const x of [122, 162, 253, 291, 590, 628, 716, 757]) win(x, 261, 52);

          for (const x of [142, 272, 605, 732]) {
            r(x - 28, 213, 56, 30, '#d8c291');
            r(x - 26, 215, 52, 26, '#ead8aa');
            g.strokeStyle = '#b59a68';
            g.lineWidth = 2;
            for (let i = -2; i <= 2; i++) {
              g.beginPath();
              g.arc(x + i * 8, 232, 7 - Math.abs(i), Math.PI, 0);
              g.stroke();
            }
            r(x - 20, 234, 40, 2, '#b59a68');
          }

          for (const x of [359, 471]) {
            r(x - 3, 281, 58, 59, '#f3e6c0');
            r(x, 284, 52, 56, '#1f262c');
            r(x + 25, 284, 3, 56, '#d9d4c4');
            r(x, 300, 52, 2, '#d9d4c4');
            r(x + 12, 284, 1, 56, '#d9d4c4');
            r(x + 39, 284, 1, 56, '#d9d4c4');
          }

          for (const x of [110, 718]) {
            r(x, 350, 56, 15, '#9d9788');
            for (let i = 4; i < 56; i += 6) r(x + i, 352, 2, 11, '#6f6a5e');
          }
        },
        maxAnisotropy,
        { seed: 404 },
      ),
    );

    const sh = new THREE.Shape();
    sh.moveTo(LX(275), LY(120));
    sh.lineTo(LX(275), LY(14));
    sh.lineTo(LX(591), LY(14));
    sh.lineTo(LX(591), LY(120));
    sh.lineTo(LX(525), LY(135));
    sh.bezierCurveTo(LX(510), LY(62), LX(358), LY(62), LX(343), LY(135));
    sh.lineTo(LX(275), LY(120));

    const arch = new THREE.Mesh(
      new THREE.ExtrudeGeometry(sh, { depth: 12, bevelEnabled: false }),
      lam('#ecdcae'),
    );
    arch.position.z = LZ;
    arch.castShadow = true;
    scene.add(arch);
    tagHit(arch, 3, '4 - Library');

    const lt = lam('#f3e6bd');
    cube((LX(275) + LX(591)) / 2, LY(16), LZ + 6.5, LX(591) - LX(268), 1.4, 14, lt);
    for (const [a, b] of [
      [50, 275],
      [591, 815],
    ]) {
      cube((LX(a) + LX(b)) / 2, LY(94), LZ + 1.5, LX(b) - LX(a), 1.2, 3, lt);
      cube((LX(a) + LX(b)) / 2, LY(136), LZ + 1, LX(b) - LX(a), 1, 2, lt);
    }

    addLibFace(
      LX(360),
      LX(500),
      LY(70),
      LY(28),
      LZ + 12.2,
      createCanvasMaterial(
        560,
        168,
        (g) => {
          g.fillStyle = '#3a2420';
          g.textAlign = 'center';
          g.font = 'bold 80px Georgia,serif';
          g.fillText('-LIBRARY-', 280, 82, 550);
          g.fillRect(250, 112, 60, 32);
        },
        maxAnisotropy,
      ),
    );

    for (const px of [314, 565]) {
      const x = LX(px);
      const y0 = LY(342);
      const y1 = LY(122);
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(1.9, 2.3, y1 - y0, 20),
        lt,
      );
      col.position.set(x, (y0 + y1) / 2, LZ + 9);
      col.castShadow = true;
      scene.add(col);
      cube(x, y0, LZ + 9, 5.6, 1.8, 5.6, lt);
      cube(x, y1 - 2, LZ + 9, 5.8, 2.4, 5.8, lt);
    }

    for (let i = 0; i < 7; i++) {
      const h = (LY(342) * (7 - i)) / 7;
      const a = LX(255 - i * 12);
      const b = LX(615 + i * 14);
      cube(
        (a + b) / 2,
        0,
        LZ + 7 + i * 1.8 + (i ? 0 : -3),
        b - a,
        h,
        i ? 1.8 : 8,
        lam(i % 2 ? '#6b4038' : '#7a4b41'),
      );
    }

    // Rotate Library facade 180° toward Building 1
    const libGroup = new THREE.Group();
    scene.children.slice(n0).forEach((o) => libGroup.add(o));
    libGroup.rotation.y = Math.PI;
    libGroup.position.set(2 * (LX0 + LW / 2), 0, LF[1] + LF[3] - 1114);
    scene.add(libGroup);
  }

  // 9. Building B (No. 1)
  {
    const BF = D[0].f;
    const BC = (BF[0] + BF[2]) / 2 - 300;
    const BZ = BF[3] - 557;
    const BS = 45 / 432;
    const BX = (px: number) => BC + (px - 648) * BS;
    const BY = (py: number) => (1432 - py) * BS;

    const bm = poly(
      [
        [BX(-417), 45, BZ + 0.4],
        [BX(1714), 45, BZ + 0.4],
        [BX(1714), 0, BZ + 0.4],
        [BX(-417), 0, BZ + 0.4],
      ],
      FULL_UV,
      createCanvasMaterial(
        2131,
        432,
        (g) => {
          g.translate(417, -1000);
          const r = (x: number, y: number, w: number, h: number, c: string) => {
            g.fillStyle = c;
            g.fillRect(x, y, w, h);
          };
          r(-417, 1000, 2131, 432, '#f0e2ad');
          r(-417, 1000, 2131, 8, '#c9ad78');
          r(-417, 1064, 2131, 8, '#d6bd84');
          r(-417, 1390, 2131, 42, '#e4d29c');

          for (const x of [
            -345, -165, 15, 208, 390, 570, 724, 894, 1055, 1235, 1415, 1595,
          ]) {
            r(x - 9, 1072, 18, 318, '#f7ecc0');
            r(x + 9, 1072, 5, 318, '#cbb37a');
          }
          for (const x of [
            -253, -68, 117, 302, 480, 646, 810, 973, 1155, 1337, 1520,
          ]) {
            for (const y of [1125, 1280]) {
              if (x === 646 && y === 1280) continue;
              r(x - 42, y - 4, 84, 50, '#d9c68f');
              r(x - 38, y, 76, 42, '#d8d6cc');
              r(x - 35, y + 3, 34, 36, '#2e343a');
              r(x + 2, y + 3, 33, 36, '#8795a0');
            }
          }
          for (const x of [117, 302, 810, 973]) r(x - 38, 1396, 76, 12, '#4a4438');
          r(612, 1280, 74, 85, '#15181b');
          r(648, 1283, 3, 82, '#8a8f94');
          g.fillStyle = '#2b2118';
          g.font = '900 26px Georgia,serif';
          g.textAlign = 'center';
          g.fillText('BUILDING B', 656, 1054);
        },
        maxAnisotropy,
        { seed: 101 },
      ),
    );
    tagHit(bm, 0, '1 - Building B');

    const bt = lam('#f4e9bc');
    for (const py of [1004, 1068]) {
      cube(BC, BY(py) - 0.4, BZ + 1, BF[2] - BF[0] + 2, 0.9, 2, bt);
    }
    for (const x of [
      -345, -165, 15, 208, 390, 570, 724, 894, 1055, 1235, 1415, 1595,
    ]) {
      cube(BX(x), 0, BZ + 0.9, 1.8, BY(1072), 1.8, bt);
    }
    cube(BX(619), 45, BZ - 6, 16.5, 5, 12, bt);
    cube(BX(654), BY(1232), BZ + 4, 23, 2, 8, bt);
    for (const x of [596, 706]) {
      cube(BX(x), BY(1363), BZ + 6, 1.4, BY(1232) - BY(1363), 1.4, bt);
    }
    for (let i = 0; i < 6; i++) {
      cube(
        BX(685),
        0,
        BZ + 1 + i * 2 + (i ? 0 : 1),
        15,
        (BY(1365) * (6 - i)) / 6,
        i ? 2 : 4,
        lam(i % 2 ? '#8f918f' : '#a5a7a4'),
      );
    }
    for (const x of [587, 757]) cube(BX(x), 0, BZ + 6, 3, BY(1330), 12, lam('#dcc78e'));
    for (let i = 0; i < 8; i++) {
      cube(BX(790 + i * 40), 0, BZ + 7, 40 * BS, BY(1340 + i * 7), 1, lam('#dcc78e'));
    }
    const shrubMat = lam('#5f7a42');
    const shrubGeo = new THREE.IcosahedronGeometry(2.6, 1);
    for (let px = -380; px < 1700; px += 62) {
      if (px > 540 && px < 1080) continue;
      const s = new THREE.Mesh(shrubGeo, shrubMat);
      s.position.set(BX(px), 2, BZ + 4);
      s.castShadow = true;
      scene.add(s);
    }
  }

  // 10. Garage Courtyard Fence & Gate
  {
    const x0 = -164;
    const x1 = 194;
    const z0 = -101;
    const z1 = 156;
    const wm = lam('#e3d0a4');
    const cap = lam('#f4e9c4');
    const run = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      const flat = az === bz;
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      cube(mx, 0, mz, flat ? len : 2, 11, flat ? 2 : len, wm);
      cube(mx, 11, mz, flat ? len + 2.8 : 2.8, 1.2, flat ? 2.8 : len + 2.8, cap);
      const n = Math.round(len / 18);
      for (let i = 0; i <= n; i++) {
        cube(ax + ((bx - ax) * i) / n, 0, az + ((bz - az) * i) / n, 4, 14, 4, cap);
      }
    };
    run(x0, z0, x1, z0);
    run(x0, z0, x0, z1);
    run(x1, z0, x1, 80);
    run(x1, 120, x1, z1);
    run(x0, z1, x1, z1);
    for (const z of [80, 120]) cube(x1, 0, z, 6, 20, 6, cap);
    for (let z = 84; z < 118; z += 3) cube(x1, 1, z, 0.8, 12, 0.8, dark);
    for (const y of [3, 11]) cube(x1, y, 100, 1, 0.9, 34, dark);
  }

  // 11. Building D1 (No. 3) + Under-Roof Pedestrian Passage (منطقة عبور من تحت السقف)
  const white = lam('#e9e9e4');
  {
    const passage = computeBuildingD1Passage(D[2]);
    const MX0 = passage.x0;
    const MX1 = passage.x1;
    const MZ0 = passage.z0;
    const MZ1 = passage.z1;
    const MW = MX1 - MX0;
    const MD = passage.depth;
    const { passX0, passX1, clearHeight, facadeHeight } = passage;
    const MX = (px: number) => MX0 + (px / 1080) * MW;
    const MY = (py: number) => ((192 - py) / 147) * facadeHeight;
    const vCut = clearHeight / facadeHeight;

    const backMat = createCanvasMaterial(
      2160,
      294,
      (g) => {
        g.scale(2, 2);
        g.translate(0, -45);
        const r = (x: number, y: number, w: number, h: number, c: string) => {
          g.fillStyle = c;
          g.fillRect(x, y, w, h);
        };
        r(0, 45, 1080, 147, '#efe0a8');
        r(0, 45, 1080, 4, '#a89a72');
        [137, 165, 173, 159].forEach((e, i) => {
          const x = [5, 110, 218, 326][i];
          r(x, 85, 98, 107, '#2a251f');
          r(x, 85, 98, e - 85, '#a9a59a');
          for (let y = 89; y < e; y += 4) r(x, y, 98, 1, '#77736a');
          r(x + 98, 85, 10, 107, '#dcd8cc');
        });
        r(430, 173, 428, 19, '#cdb272');
        for (let x = 430; x < 858; x += 14) r(x, 173, 1, 19, '#a8915a');
        r(430, 182, 428, 1, '#a8915a');
        for (const x of [432, 540, 646, 755, 852, 972, 1074]) {
          r(x - 6, 52, 12, 140, '#e6d398');
          r(x + 5, 52, 2, 140, '#bca86c');
        }
        for (const [x, y, w] of [
          [448, 86, 77],
          [762, 90, 78],
          [995, 92, 71],
        ]) {
          r(x - 3, y - 3, w + 6, 28, '#d6c183');
          r(x, y, w, 22, '#8f9a9c');
          for (let i = 0; i <= 4; i++) r(x + (i * (w - 2)) / 4, y, 2, 22, '#e8e4d4');
        }
        r(631, 52, 3, 140, '#8d8366');
        r(866, 60, 100, 22, '#f2e6b6');
      },
      maxAnisotropy,
      { seed: 301 },
    );

    const frontMat = createCanvasMaterial(
      2210,
      250,
      (g) => {
        const r = (x: number, y: number, w: number, h: number, c: string) => {
          g.fillStyle = c;
          g.fillRect(x, y, w, h);
        };
        r(0, 0, 2210, 250, '#d9c47e');
        r(0, 0, 2210, 12, '#f1e7bc');
        r(0, 55, 2210, 6, '#8e2f28');
        for (let i = 0; i < 4; i++) {
          const o = i * 552;
          r(o + 8, 55, 6, 195, '#8e2f28');
          r(o + 60, 80, 100, 95, '#eee6c8');
          r(o + 68, 87, 84, 81, '#5c6b6e');
          r(o + 108, 87, 4, 81, '#eee6c8');
          r(o + 68, 122, 84, 4, '#eee6c8');
          r(o + 250, 110, 120, 140, '#f1efe8');
          r(o + 308, 110, 3, 140, '#b9b6ad');
          r(o + 385, 150, 40, 52, '#a52a22');
        }
        g.fillStyle = '#1d1712';
        g.font = '900 34px Georgia,serif';
        g.fillText('BUILDING D1', 40, 45);
      },
      maxAnisotropy,
      { seed: 302 },
    );

    // Split back facade (South, MZ1) around [passX0, passX1] with overhead lintel
    const uBack = (x: number) => (x - MX0) / MW;
    const backSegments: [number, number, number, number][] = [
      [MX0, passX0, 0, facadeHeight],
      [passX0, passX1, clearHeight, facadeHeight],
      [passX1, MX1, 0, facadeHeight],
    ];
    for (const [xa, xb, ya, yb] of backSegments) {
      const ua = uBack(xa);
      const ub = uBack(xb);
      const va = ya / facadeHeight;
      const vb = yb / facadeHeight;
      const m = poly(
        [
          [xa, yb, MZ1 + 0.4],
          [xb, yb, MZ1 + 0.4],
          [xb, ya, MZ1 + 0.4],
          [xa, ya, MZ1 + 0.4],
        ],
        [
          [ua, vb],
          [ub, vb],
          [ub, va],
          [ua, va],
        ],
        backMat,
      );
      tagHit(m, 2, '3 - Building D1');
    }

    // Split front facade (North, MZ0) around [passX0, passX1] with overhead lintel
    const uFront = (x: number) => (MX1 - x) / MW;
    const frontSegments: [number, number, number, number][] = [
      [MX1, passX1, 0, facadeHeight],
      [passX1, passX0, clearHeight, facadeHeight],
      [passX0, MX0, 0, facadeHeight],
    ];
    for (const [xa, xb, ya, yb] of frontSegments) {
      const ua = uFront(xa);
      const ub = uFront(xb);
      const va = ya / facadeHeight;
      const vb = yb / facadeHeight;
      const m = poly(
        [
          [xa, yb, MZ0 - 0.4],
          [xb, yb, MZ0 - 0.4],
          [xb, ya, MZ0 - 0.4],
          [xa, ya, MZ0 - 0.4],
        ],
        [
          [ua, vb],
          [ub, vb],
          [ub, va],
          [ua, va],
        ],
        frontMat,
      );
      tagHit(m, 2, '3 - Building D1');
    }

    // Solid cream backing behind the upper front parapet (y = 20..25) so rear views never show mirrored front text
    cube(
      (MX0 + MX1) / 2,
      20,
      MZ0 - 0.12,
      MW,
      facadeHeight - 20,
      0.45,
      lam('#e7d8a8'),
    );

    // Under-Roof Covered Passage Interior (x = passX0..passX1, z = MZ0..MZ1)
    {
      const pcx = (passX0 + passX1) / 2;
      const pcz = (MZ0 + MZ1) / 2;
      const pw = passX1 - passX0;
      const trimMat = lam('#f1e7bc');
      const beamMat = lam('#cfc093');
      const curbMat = lam('#b7aa8f');
      const lightPanelMat = createBasicMaterial({ color: '#fff8df' });

      // Interior side tunnel walls (textured warm sandstone plaster with dado & red accent band)
      const innerWallMat = createCanvasMaterial(
        530,
        190,
        (g) => {
          const r = (x: number, y: number, w: number, h: number, c: string) => {
            g.fillStyle = c;
            g.fillRect(x, y, w, h);
          };
          r(0, 0, 530, 190, '#e3d29b');
          r(0, 0, 530, 12, '#cbb67d');
          r(0, 18, 530, 5, '#8e2f28');
          r(0, 138, 530, 52, '#c8b684');
          r(0, 136, 530, 4, '#f1e6bd');
          // Subtle vertical architectural pilasters inside the passage
          for (const px of [12, 175, 345, 508]) {
            r(px, 12, 12, 178, '#eadbb0');
            r(px + 12, 12, 3, 178, '#b5a26d');
          }
          // Subtle overhead shading gradient for depth under the roof
          const gr = g.createLinearGradient(0, 0, 0, 190);
          gr.addColorStop(0, 'rgba(35,28,18,0.22)');
          gr.addColorStop(0.35, 'rgba(35,28,18,0.06)');
          gr.addColorStop(1, 'rgba(35,28,18,0.14)');
          g.fillStyle = gr;
          g.fillRect(0, 0, 530, 190);
        },
        maxAnisotropy,
        { transparent: false, seed: 309 },
      );

      // West interior wall (x = passX0)
      const westInner = poly(
        [
          [passX0, clearHeight, MZ0],
          [passX0, clearHeight, MZ1],
          [passX0, 0, MZ1],
          [passX0, 0, MZ0],
        ],
        FULL_UV,
        innerWallMat,
      );
      tagHit(westInner, 2, '3 - Building D1');

      // East interior wall (x = passX1)
      const eastInner = poly(
        [
          [passX1, clearHeight, MZ1],
          [passX1, clearHeight, MZ0],
          [passX1, 0, MZ0],
          [passX1, 0, MZ1],
        ],
        FULL_UV,
        innerWallMat,
      );
      tagHit(eastInner, 2, '3 - Building D1');

      // Paved walkway floor running straight through under the roof & linking front/back paths
      const walkwayLength = MD + 18;
      const paverMat = createCanvasMaterial(
        320,
        700,
        (g) => {
          const r = (x: number, y: number, w: number, h: number, c: string) => {
            g.fillStyle = c;
            g.fillRect(x, y, w, h);
          };
          r(0, 0, 320, 700, '#c4b89f');
          // Sidewalk edge stone strips
          r(0, 0, 26, 700, '#a69a82');
          r(294, 0, 26, 700, '#a69a82');
          // Center guiding band
          r(148, 0, 24, 700, '#d5c9b0');
          // Interlock stone tile joints
          g.strokeStyle = 'rgba(72,62,48,0.22)';
          g.lineWidth = 2;
          for (let y = 0; y <= 700; y += 28) {
            g.beginPath();
            g.moveTo(0, y);
            g.lineTo(320, y);
            g.stroke();
          }
          for (let x = 26; x <= 294; x += 34) {
            g.beginPath();
            g.moveTo(x, 0);
            g.lineTo(x, 700);
            g.stroke();
          }
          // Subtle under-roof floor shadow in the covered central zone
          const sg = g.createLinearGradient(0, 60, 0, 640);
          sg.addColorStop(0, 'rgba(30,24,18,0)');
          sg.addColorStop(0.15, 'rgba(30,24,18,0.16)');
          sg.addColorStop(0.85, 'rgba(30,24,18,0.16)');
          sg.addColorStop(1, 'rgba(30,24,18,0)');
          g.fillStyle = sg;
          g.fillRect(0, 60, 320, 580);
        },
        maxAnisotropy,
        { transparent: false, seed: 310 },
      );

      const floorMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(pw - 0.4, walkwayLength),
        paverMat,
      );
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.set(pcx, 0.62, pcz);
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);

      // Raised protective stone curbs along both interior tunnel walls
      for (const sx of [passX0 + 0.9, passX1 - 0.9]) {
        cube(sx, 0.55, pcz, 1.6, 0.85, MD + 1.2, curbMat);
      }

      // Covered ceiling soffit directly beneath Building D1's gable roof
      const soffit = new THREE.Mesh(
        new THREE.PlaneGeometry(pw + 0.4, MD + 0.8),
        lam('#d8cba0'),
      );
      soffit.rotation.x = Math.PI / 2;
      soffit.position.set(pcx, clearHeight + 0.1, pcz);
      scene.add(soffit);

      // Structural transverse ceiling beams + recessed warm LED strips
      for (let k = 0; k < 4; k++) {
        const bz = MZ0 + 4 + ((MD - 8) * k) / 3;
        cube(pcx, clearHeight - 1.1, bz, pw - 0.4, 1.2, 1.6, beamMat);
      }
      for (let k = 0; k < 3; k++) {
        const lz = MZ0 + 11 + ((MD - 22) * k) / 2;
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(pw * 0.48, 0.35, 1.6),
          lightPanelMat,
        );
        lamp.position.set(pcx, clearHeight - 0.15, lz);
        scene.add(lamp);
      }

      // Framed architectural portal pilasters, capitals & overhead lintel trim at North & South openings
      for (const pz of [MZ0 - 0.5, MZ1 + 0.5]) {
        cube(pcx, clearHeight - 0.4, pz, pw + 2.6, 1.4, 1.8, trimMat);
        for (const px of [passX0 + 0.8, passX1 - 0.8]) {
          cube(px, 0, pz, 2.0, clearHeight, 2.0, trimMat);
          cube(px, 0, pz, 2.7, 1.4, 2.7, curbMat);
          cube(px, clearHeight - 1.6, pz, 2.6, 1.2, 2.6, trimMat);
        }
        // Threshold pedestrian bollards at entrance edges
        const bOffset = pz < pcz ? -2.8 : 2.8;
        for (const bx of [passX0 + 3.2, passX1 - 3.2]) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.45, 0.55, 3.6, 10),
            dark,
          );
          post.position.set(bx, 2.4, pz + bOffset);
          post.castShadow = true;
          scene.add(post);
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.48, 0.48, 0.5, 10),
            trimMat,
          );
          cap.position.set(bx, 4.35, pz + bOffset);
          scene.add(cap);
        }
      }

      // Keep vCut referenced for clean lintel alignment
      void vCut;
    }

    const sandC = lam('#e0cb8e');
    for (const px of [568, 699]) {
      cube(MX(px), MY(95), MZ1 + 1.6, 5, 3.8, 2.4, white);
      cube(MX(px), MY(91), MZ1 + 2.9, 2.6, 2.6, 0.3, dark);
    }
    cube(MX(617), 25, MZ1 - 7, MX(692) - MX(542), 6, 12, sandC);
    cube(MX(617), 31, MZ1 - 7, MX(692) - MX(540), 0.8, 13, white);
    for (const px of [572, 630, 667]) cube(MX(px), 26, MZ1 - 0.8, 3.5, 2, 0.5, dark);
    // Keep only the eastern back buttress outside the open passage
    for (const [a, b] of [[978, 1062]]) {
      cube((MX(a) + MX(b)) / 2, 0, MZ1 + 4, MX(b) - MX(a), MY(168), 8, sandC);
    }

    // Front AC units & ornamental trees (skipping anything obstructing the passage opening)
    for (let i = 0; i < 4; i++) {
      const o = i * 55.25;
      const ac1X = MX1 - o - 19;
      const ac2X = MX1 - o - 47;
      const treeX = MX1 - o - 45;
      const inPassage = (x: number) => x > passX0 - 6 && x < passX1 + 6;

      if (!inPassage(ac1X)) {
        cube(ac1X, 17, MZ0 - 1.6, 5, 3.6, 2.4, white);
      }
      if (!inPassage(ac2X)) {
        cube(ac2X, 17, MZ0 - 1.6, 5, 3.6, 2.4, white);
      }
      if (!inPassage(treeX)) {
        const t = new THREE.Mesh(
          new THREE.IcosahedronGeometry(6, 1),
          lam(i % 2 ? '#7d8446' : '#566f3a'),
        );
        t.scale.y = 1.4;
        t.position.set(treeX, 10, MZ0 - 8);
        t.castShadow = true;
        scene.add(t);
        cube(treeX, 0, MZ0 - 8, 1, 5, 1, dark);
      }
    }
  }

  // 12. Campus Outer Perimeter Wall & Western Corner Stairs
  {
    const body = lam('#e6d4a9');
    const base = lam('#cdb88a');
    const cap = lam('#f4e9c4');
    const pil = lam('#ecdcb2');
    const grv = lam('#b9a273');

    const run = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      const fx = az === bz;
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const T = (t: number): [number, number] => (fx ? [len, t] : [t, len]);

      let s = T(3);
      cube(mx, 0, mz, s[0], 2.4, s[1], base);
      s = T(2.2);
      cube(mx, 2.4, mz, s[0], 9, s[1], body);
      s = T(2.5);
      cube(mx, 6.2, mz, s[0], 0.5, s[1], grv);
      s = T(3.2);
      cube(mx, 11.4, mz, s[0], 1.2, s[1], cap);

      const n = Math.max(1, Math.round(len / 16));
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n;
        const z = az + ((bz - az) * i) / n;
        cube(x, 0, z, 4.2, 13.5, 4.2, pil);
        cube(x, 13.5, z, 5.4, 1.1, 5.4, cap);
        cube(x, 14.6, z, 3, 0.9, 3, cap);
      }
    };
    run(-224, -515, -224, 483);
    run(-224, 505, -224, 517);
    run(-224, 517, 222, 517);
    run(-224, -515, 222, -515);

    const st = lam('#cdbf94');
    const zc = 1051 - 557;
    [
      [-230, 3, 1],
      [-227, 3, 2],
      [-224, 4, 3],
      [-221, 3, 2],
      [-218, 3, 1],
    ].forEach(([x, ww, hh]) => cube(x, 0, zc, ww, hh, 17, st));
  }

  // 13. Building E (No. 12) + Western Open Canopy
  {
    const b = D[11];
    const x0 = b.f[0] - 300;
    const x1 = b.f[2] - 300;
    const z0 = b.f[1] - 557;
    const z1 = b.f[3] - 557;
    const d = z1 - z0;
    const h = b.h;
    const FH = 25;
    const xs = x0 + Math.round((x1 - x0) * 0.304);
    const W = Math.round((x1 - xs) * 10);
    const H = FH * 10;
    const nm = '12 - Building E';

    const drawE = (g: CanvasRenderingContext2D) => {
      const r = (x: number, y: number, a: number, c: number, k: string) => {
        g.fillStyle = k;
        g.fillRect(x, y, a, c);
      };
      r(0, 0, W, H, '#dccb86');
      r(0, 0, W, 10, '#ebdca4');
      r(0, 10, W, 4, '#b9a566');
      r(0, H - 22, W, 22, '#c5b16e');
      r(0, 86, W, 5, '#8b3a2b');
      r(0, 91, W, 2, 'rgba(60,30,20,.25)');
      for (const x of [470, 985]) r(x, 86, 5, H - 108, '#8b3a2b');

      const win = (x: number, y: number, a: number, c: number) => {
        r(x - 5, y - 5, a + 10, c + 10, '#b8a36a');
        r(x, y, a, c, '#e6e0c6');
        r(x, y, a, c * 0.38, 'rgba(70,85,95,.38)');
        for (let i = 1; i < 4; i++) r(x + (a * i) / 4 - 1, y, 2, c, '#9d8a52');
        r(x, y + c / 2 - 1, a, 2, '#9d8a52');
        r(x - 6, y + c + 5, a + 12, 5, '#a8935a');
      };
      for (const x of [70, 560, 1200]) win(x, 104, 190, 52);

      const door = (x: number) => {
        r(x - 3, H - 123, 106, 123, '#b9b5a4');
        r(x, H - 120, 100, 120, '#eeece4');
        r(x + 49, H - 120, 2, 120, '#b5b2a6');
        for (const px of [8, 57]) {
          for (const py of [-110, -58]) {
            r(x + px, H + py, 35, py < -60 ? 45 : 50, '#e2dfd4');
          }
        }
      };
      for (const x of [300, 800, 1050]) door(x);

      for (const x of [415, 1450]) {
        r(x, H - 100, 32, 56, '#9d2a26');
        r(x + 4, H - 96, 24, 46, '#862019');
        r(x + 6, H - 90, 20, 3, '#e8d0c8');
      }
      g.fillStyle = '#3a2f1c';
      g.font = '900 38px Georgia,serif';
      g.textAlign = 'left';
      for (const x of [50, 1010]) g.fillText('BUILDING E', x, 68);
    };

    const eSouth = poly(
      [
        [xs, FH, z1 + 0.4],
        [x1, FH, z1 + 0.4],
        [x1, 0, z1 + 0.4],
        [xs, 0, z1 + 0.4],
      ],
      FULL_UV,
      createCanvasMaterial(W, H, drawE, maxAnisotropy, { seed: 1201 }),
    );
    const eNorth = poly(
      [
        [x1, FH, z0 - 0.4],
        [xs, FH, z0 - 0.4],
        [xs, 0, z0 - 0.4],
        [x1, 0, z0 - 0.4],
      ],
      FULL_UV,
      createCanvasMaterial(W, H, drawE, maxAnisotropy, { seed: 1202 }),
    );
    const eWest = poly(
      [
        [xs, h, z1],
        [xs, h, z0],
        [xs, 0, z0],
        [xs, 0, z1],
      ],
      FULL_UV,
      createWallMaterial(d, h, '#ead9a4', maxAnisotropy),
    );
    tagHit(eSouth, 11, nm);
    tagHit(eNorth, 11, nm);
    tagHit(eWest, 11, nm);

    // Open steel canopy
    const fl = new THREE.Mesh(
      new THREE.PlaneGeometry(xs - x0 + 2, d + 2),
      lam('#8a8478'),
    );
    fl.rotation.x = -Math.PI / 2;
    fl.position.set((x0 + xs) / 2, 0.42, (z0 + z1) / 2);
    fl.receiveShadow = true;
    scene.add(fl);

    const n = Math.max(2, Math.round((xs - x0) / 17));
    for (let i = 0; i <= n; i++) {
      const x = x0 + 1 + ((xs - x0 - 2) * i) / n;
      for (const z of [z0 + 1, z1 - 1]) cube(x, 0, z, 1.6, h, 1.6, grey);
      cube(x, h - 2, (z0 + z1) / 2, 1.4, 2, d, cream);
    }
    for (const z of [z0 + 1, z1 - 1]) cube((x0 + xs) / 2, h - 2, z, xs - x0, 2, 1.4, cream);

    for (const s of [1, -1]) {
      const zf = s > 0 ? z1 : z0;
      const wx = (px: number) => (s > 0 ? xs + px / 10 : x1 - px / 10);
      for (const px of [300, 700, 1150, 1500]) {
        const x = wx(px);
        cube(x, 17.2, zf + s * 1.6, 5.2, 3.6, 2.4, white);
        cube(x, 18, zf + s * 2.9, 2.6, 2.2, 0.3, dark);
      }
      [380, 900, 1380].forEach((px, i) => {
        const x = wx(px);
        const t = new THREE.Mesh(
          new THREE.IcosahedronGeometry(6, 1),
          lam(i % 2 ? '#7d8446' : '#566f3a'),
        );
        t.scale.y = 1.4;
        t.position.set(x, 10, zf + s * 9);
        t.castShadow = true;
        scene.add(t);
        cube(x, 0, zf + s * 9, 1, 5, 1, dark);
      });
    }
  }

  // 14. Buildings 16 & 17 Architectural Details
  {
    const sideMat = lam('#e6d9ad');
    const topMat = lam('#dccd9a');
    const corMat = lam('#f1e6c0');
    const dishMat = new THREE.MeshLambertMaterial({
      color: '#e9e9e6',
      side: THREE.DoubleSide,
    });
    const crownM = createCrownMaterial(maxAnisotropy);

    for (const i of [15, 16]) {
      const b = D[i];
      const x0 = b.f[0] - 300;
      const x1 = b.f[2] - 300;
      const z1 = b.f[3] - 557;
      const h = b.h;
      const w = x1 - x0;
      const cx = (x0 + x1) / 2;
      const bw = 27;
      const nm = getBuildingDisplayName(b.n, i);
      const W = Math.round(w * 8);
      const gh = 22;

      const facCanvas = facade1617Canvases[i + 1];
      const bayTex = createCanvasTexture(facCanvas, maxAnisotropy);
      bayTex.repeat.set(216 / W, 1);
      bayTex.offset.set((W - 216) / 2 / W, 0);

      const bm = new THREE.Mesh(new THREE.BoxGeometry(bw, h, 3), [
        sideMat,
        sideMat,
        topMat,
        sideMat,
        createBasicMaterial({ map: bayTex }),
        sideMat,
      ]);
      bm.position.set(cx, h / 2, z1 + 1.5);
      bm.castShadow = true;
      scene.add(bm);
      tagHit(bm, i, nm);

      const cr = new THREE.Mesh(new THREE.BoxGeometry(bw + 2, 12, 9), [
        sideMat,
        sideMat,
        topMat,
        sideMat,
        crownM,
        sideMat,
      ]);
      cr.position.set(cx, h + 6, z1 + 0.5);
      cr.castShadow = true;
      scene.add(cr);
      tagHit(cr, i, nm);

      tagHit(cube(cx, h + 12, z1 + 0.5, bw + 5, 1.8, 11.8, corMat), i, nm);
      tagHit(cube(cx, h - 1, z1 + 1.2, w + 1.6, 2.2, 2.8, corMat), i, nm);
      tagHit(cube(cx, gh, z1 + 5.5, 19, 1.8, 5, corMat), i, nm);

      for (const s of [-8, 8]) {
        const x = cx + s;
        const z = z1 + 7.2;
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 1.25, gh, 14),
          corMat,
        );
        col.position.set(x, gh / 2, z);
        col.castShadow = true;
        scene.add(col);
        cube(x, 0, z, 3.2, 1, 3.2, corMat);
        cube(x, gh - 1.2, z, 3.2, 1.2, 3.2, corMat);
      }

      const stepMat = lam('#cdbf94');
      [
        [3, 5, z1 + 3.5],
        [2, 2.6, z1 + 5.9],
        [1, 1.6, z1 + 7.5],
      ].forEach(([sh, sd, sz]) => cube(cx, 0, sz, 24, sh, sd, stepMat));

      for (let k = 0; k < 3; k++) {
        const dx = cx + bw / 2 + 9 + k * 6.5;
        const dz = z1 - 7 + (k % 2) * 3;
        const st = new THREE.Mesh(
          new THREE.CylinderGeometry(0.25, 0.25, 2.6, 6),
          grey,
        );
        st.position.set(dx, h + 1.7, dz);
        scene.add(st);

        const ds = new THREE.Mesh(
          new THREE.SphereGeometry(2.6, 14, 8, 0, Math.PI * 2, 0, 0.85),
          dishMat,
        );
        ds.position.set(dx, h + 1, dz - 1.7);
        ds.rotation.x = 0.69;
        ds.rotation.z = (k - 1) * 0.18;
        ds.castShadow = true;
        scene.add(ds);
      }

      for (const x of [x0 + 15, x1 - 15]) {
        cube(x, 0, z1 + 16, 0.9, 34, 0.9, dark);
        cube(x, 34, z1 + 18.6, 0.7, 0.7, 5.5, dark);
        cube(x, 33.4, z1 + 21, 2.2, 0.7, 1.4, grey);
      }
    }
  }

  // 15. High-Res Aerial Roof Overlays (R3)
  for (const b of D) {
    const r = ROOF_OVERLAYS[b.n];
    if (r && !b.g) {
      topq(r[0], r[1], r[2], r[3], b.h + 0.4);
    }
  }

  // 15b. Stitched South Park & Sports Courts Zone (Site A + Seamless Road/Tree Connectors)
  buildParkZone(
    scene,
    parkAssets,
    loader,
    maxAnisotropy,
    onTextureLoaded,
    hitMeshes,
  );

  // 16. Floating Building Number Badges (1..18)
  const normalBadgeTextures = D.map((_, i) => createNumberSpriteTexture(i + 1, false));
  const activeBadgeTextures = D.map((_, i) => createNumberSpriteTexture(i + 1, true));

  const numberSprites = D.map((b, i) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: normalBadgeTextures[i],
        depthTest: false,
        fog: false,
      }),
    );
    s.scale.set(20, 20, 1);
    s.position.set(
      (b.f[0] + b.f[2]) / 2 - 300,
      b.h + b.g + 22,
      (b.f[1] + b.f[3]) / 2 - 557,
    );
    s.renderOrder = 10;
    scene.add(s);
    return s;
  });

  // 17. Selection Highlight Outline Frame
  let highlightLine: THREE.LineSegments | null = null;
  let currentSelectedIndex: number | null = null;

  const setSelectedBuilding = (buildingIndex: number | null) => {
    if (currentSelectedIndex !== null && numberSprites[currentSelectedIndex]) {
      const mat = numberSprites[currentSelectedIndex].material as THREE.SpriteMaterial;
      mat.map = normalBadgeTextures[currentSelectedIndex];
      mat.needsUpdate = true;
      numberSprites[currentSelectedIndex].scale.set(20, 20, 1);
    }
    if (highlightLine) {
      scene.remove(highlightLine);
      highlightLine.geometry.dispose();
      (highlightLine.material as THREE.Material).dispose();
      highlightLine = null;
    }

    currentSelectedIndex = buildingIndex;
    if (buildingIndex === null || !D[buildingIndex]) return;

    const b = D[buildingIndex];
    const x0 = b.f[0] - 300;
    const x1 = b.f[2] - 300;
    const z0 = b.f[1] - 557;
    const z1 = b.f[3] - 557;
    const w = x1 - x0 + 6;
    const d = z1 - z0 + 6;
    const h = b.h + b.g + 4;

    const boxGeo = new THREE.BoxGeometry(w, h, d);
    const edges = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    const lineMat = new THREE.LineBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.95,
    });
    highlightLine = new THREE.LineSegments(edges, lineMat);
    highlightLine.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    highlightLine.renderOrder = 9;
    scene.add(highlightLine);

    if (numberSprites[buildingIndex]) {
      const mat = numberSprites[buildingIndex].material as THREE.SpriteMaterial;
      mat.map = activeBadgeTextures[buildingIndex];
      mat.needsUpdate = true;
      numberSprites[buildingIndex].scale.set(22, 22, 1);
    }
  };

  const setNumbersVisible = (visible: boolean) => {
    numberSprites.forEach((s) => {
      s.visible = visible;
    });
  };

  const dispose = () => {
    setSelectedBuilding(null);
    normalBadgeTextures.forEach((t) => t.dispose());
    activeBadgeTextures.forEach((t) => t.dispose());
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (!m) return;
          if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
          m.dispose();
        });
      }
      if (obj instanceof THREE.Sprite) {
        obj.material.map?.dispose();
        obj.material.dispose();
      }
    });
  };

  return {
    hitMeshes,
    numberSprites,
    setNumbersVisible,
    setSelectedBuilding,
    dispose,
  };
}
