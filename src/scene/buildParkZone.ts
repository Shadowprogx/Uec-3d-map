import * as THREE from 'three';
import {
  ParkAssets,
  ParkPlacement,
  computeParkPlacement,
} from '../utils/campusModel';

function createParkSeededRandom(seed: number): () => number {
  let sd = seed;
  return () => {
    sd = (sd * 16807) % 2147483647;
    return sd / 2147483647;
  };
}

function createWireCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(60,70,70,0.9)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(16, 16);
  g.moveTo(16, 0);
  g.lineTo(0, 16);
  g.stroke();
  return c;
}

function createPatioTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const x = c.getContext('2d')!;
  const gr = [
    ['#a08373', '#98796a', '#a78b7b'],
    ['#8d7263', '#836859', '#957a6b'],
  ];
  for (let cy = 0; cy < 4; cy++) {
    for (let cx = 0; cx < 4; cx++) {
      const dk = (cx + cy) % 2;
      const sx = cx * 64;
      const sy = cy * 64;
      const hz = dk === 0;
      for (let i = 0; i < 4; i++) {
        const rx = hz ? sx : sx + i * 16;
        const ry = hz ? sy + i * 16 : sy;
        const rw = hz ? 64 : 16;
        const rh = hz ? 16 : 64;
        x.fillStyle = gr[dk][(i + cx + cy) % 3];
        x.fillRect(rx, ry, rw, rh);
        x.strokeStyle = '#6e5a4d';
        x.lineWidth = 1.2;
        x.strokeRect(rx + 0.75, ry + 0.75, rw - 1.5, rh - 1.5);
      }
    }
  }
  x.strokeStyle = '#5f4d42';
  x.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) {
    x.beginPath();
    x.moveTo(i * 64, 0);
    x.lineTo(i * 64, 256);
    x.moveTo(0, i * 64);
    x.lineTo(256, i * 64);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAnisotropy;
  return t;
}

/**
 * Creates a seamless textured ground strip along the west side of the Park
 * (`x = -330 .. placement.minX`, `z = placement.minZ .. placement.maxZ`)
 * continuing UEC's West Avenue, green verge, horizontal T-junction cross-road,
 * and paved access apron beside the sports courts.
 */
function createWestAvenueExtensionTexture(
  widthWorld: number,
  depthWorld: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const cw = 512;
  const ch = 2048;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d')!;

  const wxToPx = (worldX: number) => ((worldX - -330) / widthWorld) * cw;
  const dzToPy = (dz: number) => (dz / depthWorld) * ch;

  // Base warm desert / concrete shoulder matching UEC west margin
  g.fillStyle = '#c49675';
  g.fillRect(0, 0, cw, ch);

  // Far-west landscaped verge aligned directly with UEC's west median (-322..-295)
  g.fillStyle = '#b49e88';
  g.fillRect(wxToPx(-326), 0, wxToPx(-292) - wxToPx(-326), ch);
  g.fillStyle = '#536836';
  g.fillRect(wxToPx(-318), dzToPy(26), wxToPx(-297) - wxToPx(-318), ch - dzToPy(44));
  // Crisp pale curb beside green median
  g.fillStyle = '#d8ccb8';
  g.fillRect(wxToPx(-297), 0, wxToPx(-292) - wxToPx(-297), ch);

  // Main West Avenue asphalt continuing razor-straight from UEC (-292..-238)
  const roadL = wxToPx(-292);
  const roadR = wxToPx(-238);
  g.fillStyle = '#7a6c62';
  g.fillRect(roadL, 0, roadR - roadL, ch);

  // Subtle worn lane tracks matching UEC aerial road tone
  g.fillStyle = 'rgba(255,244,232,0.06)';
  g.fillRect(wxToPx(-285), 0, wxToPx(-269) - wxToPx(-285), ch);
  g.fillRect(wxToPx(-261), 0, wxToPx(-245) - wxToPx(-261), ch);

  // Dashed white vertical centerline on West Avenue
  const roadMid = (roadL + roadR) / 2;
  g.fillStyle = 'rgba(242,237,226,0.74)';
  for (let py = dzToPy(26); py < ch - 20; py += 58) {
    g.fillRect(roadMid - 2.2, py, 4.4, 26);
  }

  // East sidewalk of West Avenue (-238..-224)
  g.fillStyle = '#c8baa5';
  g.fillRect(roadR, dzToPy(20), wxToPx(-224) - roadR, ch - dzToPy(20));
  g.fillStyle = '#e0d6c4';
  g.fillRect(roadR, dzToPy(20), 4, ch - dzToPy(20));

  // Paved access apron & parking bays between West Avenue and Sports Courts (dz = 20..350)
  const apronL = wxToPx(-224);
  const apronW = cw - apronL;
  g.fillStyle = '#9b8b7e';
  g.fillRect(apronL, dzToPy(20), apronW, dzToPy(350) - dzToPy(20));

  // Concrete ramp / rectangular light pad west of Padel courts matching satellite photo
  g.fillStyle = '#d3c2ab';
  g.fillRect(wxToPx(-222), dzToPy(28), wxToPx(-196) - wxToPx(-222), dzToPy(98) - dzToPy(28));
  g.fillStyle = '#cdbca4';
  g.fillRect(wxToPx(-222), dzToPy(220), wxToPx(-196) - wxToPx(-222), dzToPy(320) - dzToPy(220));

  // South sandy service strip west of the plaza (dz = 350..depthWorld)
  g.fillStyle = '#8b7e74';
  g.fillRect(apronL, dzToPy(350), wxToPx(-202) - apronL, ch - dzToPy(350));
  g.fillStyle = '#b4947a';
  g.fillRect(wxToPx(-202), dzToPy(350), cw - wxToPx(-202), ch - dzToPy(350));

  // Horizontal T-junction cross-road connecting West Avenue to Park's north road (dz = 0..20)
  const crossH = dzToPy(20);
  g.fillStyle = '#7c6e64';
  g.fillRect(roadL, 0, cw - roadL, crossH);
  // Subtle crosswalk & dashed centerline on cross-road
  g.fillStyle = 'rgba(242,237,226,0.72)';
  for (let px = wxToPx(-230); px < cw - 10; px += 46) {
    g.fillRect(px, crossH * 0.46, 22, 3.5);
  }
  // Southern curb along cross-road
  g.fillStyle = '#d8ccb8';
  g.fillRect(roadR, crossH - 3, cw - roadR, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildParkZone(
  scene: THREE.Scene,
  parkAssets: ParkAssets,
  loader: THREE.TextureLoader,
  maxAnisotropy: number,
  onTextureLoaded: () => void,
  hitMeshes: THREE.Object3D[],
): ParkPlacement {
  const W = parkAssets.width;
  const H = parkAssets.height;
  const placement = computeParkPlacement(W, H);

  const parkGroup = new THREE.Group();
  parkGroup.name = 'ParkAndSportsZone';
  parkGroup.position.set(placement.offsetX, 0.12, placement.offsetZ);
  parkGroup.scale.setScalar(placement.scale);
  scene.add(parkGroup);

  const X = (x: number) => x - W / 2;
  const Z = (y: number) => y - H / 2;

  const lamCache: Record<string, THREE.MeshLambertMaterial> = {};
  const lam = (c: string) =>
    lamCache[c] ||
    (lamCache[c] = new THREE.MeshLambertMaterial({
      color: c,
      side: THREE.DoubleSide,
    }));

  const rnd = createParkSeededRandom(11);
  const crownGeo = new THREE.IcosahedronGeometry(1, 1);
  const leafMats = ['#3d5a30', '#4d6d38', '#324a28'].map(
    (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true }),
  );
  const wood = lam('#b5651d');
  const woodD = lam('#8f4f16');
  const dark = lam('#2d2f33');
  const grey = lam('#9b9a98');
  const hedgeM = lam('#3c5a2e');
  const glassM = new THREE.MeshPhongMaterial({
    color: '#a9d3e6',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    shininess: 100,
  });
  const invisMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const wireCv = createWireCanvas();
  const wireMat = (len: number, hh: number) => {
    const t = new THREE.CanvasTexture(wireCv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(len / 9, hh / 9);
    return new THREE.MeshBasicMaterial({
      map: t,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  };

  const groundTex = loader.load(parkAssets.groundTextureUrl, () => onTextureLoaded());
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.anisotropy = maxAnisotropy;

  const gm = new THREE.MeshBasicMaterial({ map: groundTex });
  const rm = new THREE.MeshBasicMaterial({
    map: groundTex,
    side: THREE.DoubleSide,
  });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), gm);
  ground.rotation.x = -Math.PI / 2;
  parkGroup.add(ground);

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.ShadowMaterial({ opacity: 0.2 }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.3;
  shadowPlane.receiveShadow = true;
  parkGroup.add(shadowPlane);

  const tagParkHit = (obj: THREE.Object3D, label?: string) => {
    if (!label) return;
    obj.userData.parkName = label;
    obj.userData.n = label;
    hitMeshes.push(obj);
  };

  const mk = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    n?: string,
  ) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parkGroup.add(o);
    tagParkHit(o, n);
    return o;
  };

  const box = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    h: number,
    mat: THREE.Material,
    base = 0,
    n?: string,
  ) =>
    mk(
      new THREE.BoxGeometry(x1 - x0, h, y1 - y0),
      mat,
      X((x0 + x1) / 2),
      base + h / 2,
      Z((y0 + y1) / 2),
      n,
    );

  const top = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    h: number,
    n?: string,
  ) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          X(x0), h, Z(y0),
          X(x1), h, Z(y0),
          X(x1), h, Z(y1),
          X(x0), h, Z(y1),
        ],
        3,
      ),
    );
    geo.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute(
        [
          x0 / W, 1 - y0 / H,
          x1 / W, 1 - y0 / H,
          x1 / W, 1 - y1 / H,
          x0 / W, 1 - y1 / H,
        ],
        2,
      ),
    );
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    const o = new THREE.Mesh(geo, rm);
    parkGroup.add(o);
    tagParkHit(o, n);
    return o;
  };

  const block = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    h: number,
    col: string,
    n?: string,
  ) => {
    box(x0, y0, x1, y1, h, lam(col), 0, n);
    top(x0, y0, x1, y1, h + 0.3, n);
  };

  const ring = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    h: number,
    k: number,
    mat: THREE.Material,
    n?: string,
  ) => {
    box(x0, y0, x1, y0 + k, h, mat, 0, n);
    box(x0, y1 - k, x1, y1, h, mat, 0, n);
    box(x0, y0, x0 + k, y1, h, mat, 0, n);
    box(x1 - k, y0, x1, y1, h, mat, 0, n);
  };

  const area = (x0: number, y0: number, x1: number, y1: number, n: string) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), invisMat);
    o.rotation.x = -Math.PI / 2;
    o.position.set(X((x0 + x1) / 2), 0.6, Z((y0 + y1) / 2));
    parkGroup.add(o);
    tagParkHit(o, n);
  };

  const tree = (x: number, y: number, r: number) => {
    const hh = r * 0.9;
    mk(
      new THREE.CylinderGeometry(r * 0.07, r * 0.1, hh, 6),
      lam('#5b4330'),
      X(x),
      hh / 2,
      Z(y),
    );
    for (let j = 0; j < 6; j++) {
      const o = mk(
        crownGeo,
        leafMats[j % 3],
        X(x) + (rnd() - 0.5) * r * 0.9,
        hh + r * 0.25 + j * r * 0.18,
        Z(y) + (rnd() - 0.5) * r * 0.9,
      );
      o.scale.setScalar(r * (0.55 - j * 0.03));
    }
  };

  const table = (cx: number, cy: number, k = 1, rot = true) => {
    const B = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      h: number,
      mat: THREE.Material,
      base = 0,
      n?: string,
    ) =>
      rot
        ? box(cx + (y0 - cy), cy + (x0 - cx), cx + (y1 - cy), cy + (x1 - cx), h, mat, base, n)
        : box(x0, y0, x1, y1, h, mat, base, n);

    B(cx - 8 * k, cy - 18 * k, cx + 8 * k, cy + 18 * k, 1.6 * k, wood, 10 * k, 'طاولة جلوس');
    for (const s of [-1, 1]) {
      B(cx + s * 14 * k - 4 * k, cy - 18 * k, cx + s * 14 * k + 4 * k, cy + 18 * k, 1.2 * k, woodD, 6 * k);
      B(cx + s * 14 * k - 0.6, cy - 16 * k, cx + s * 14 * k + 0.6, cy - 14 * k, 6 * k, dark);
      B(cx + s * 14 * k - 0.6, cy + 14 * k, cx + s * 14 * k + 0.6, cy + 16 * k, 6 * k, dark);
    }
    B(cx - 0.8, cy - 14 * k, cx + 0.8, cy - 12 * k, 10 * k, dark);
    B(cx - 0.8, cy + 12 * k, cx + 0.8, cy + 14 * k, 10 * k, dark);
  };

  const baseFloorTex = createPatioTileTexture(maxAnisotropy);
  const floor = (x0: number, y0: number, x1: number, y1: number, n?: string) => {
    const t = baseFloorTex.clone();
    t.needsUpdate = true;
    t.repeat.set((x1 - x0) / 64, (y1 - y0) / 64);
    const o = new THREE.Mesh(
      new THREE.PlaneGeometry(x1 - x0, y1 - y0),
      new THREE.MeshBasicMaterial({ map: t }),
    );
    o.rotation.x = -Math.PI / 2;
    o.position.set(X((x0 + x1) / 2), 0.14, Z((y0 + y1) / 2));
    parkGroup.add(o);
    tagParkHit(o, n);
    return o;
  };

  const hedge = (x0: number, y0: number, x1: number, y1: number, h = 14) =>
    box(x0, y0, x1, y1, h, hedgeM);

  const pole = (x: number, y: number, h: number, head = false) => {
    mk(new THREE.CylinderGeometry(1.4, 1.8, h, 8), grey, X(x), h / 2, Z(y));
    if (head) mk(new THREE.BoxGeometry(12, 3, 6), dark, X(x), h + 1, Z(y));
  };

  const fence = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    hh: number,
    isGlass: boolean,
  ) => {
    const sideX = (xa: number, xb: number, y: number) => {
      const len = xb - xa;
      const m = isGlass ? glassM : wireMat(len, hh);
      const o = new THREE.Mesh(new THREE.PlaneGeometry(len, hh), m);
      o.position.set(X((xa + xb) / 2), hh / 2, Z(y));
      parkGroup.add(o);
    };
    const sideZ = (ya: number, yb: number, x: number) => {
      const len = yb - ya;
      const m = isGlass ? glassM : wireMat(len, hh);
      const o = new THREE.Mesh(new THREE.PlaneGeometry(len, hh), m);
      o.rotation.y = Math.PI / 2;
      o.position.set(X(x), hh / 2, Z((ya + yb) / 2));
      parkGroup.add(o);
    };
    sideX(x0, x1, y0);
    sideX(x0, x1, y1);
    sideZ(y0, y1, x0);
    sideZ(y0, y1, x1);

    const nx = Math.max(1, Math.round((x1 - x0) / 70));
    const nz = Math.max(1, Math.round((y1 - y0) / 70));
    for (let i = 0; i <= nx; i++) {
      for (const y of [y0, y1]) {
        mk(new THREE.BoxGeometry(2, hh, 2), grey, X(x0 + ((x1 - x0) * i) / nx), hh / 2, Z(y));
      }
    }
    for (let j = 1; j < nz; j++) {
      for (const x of [x0, x1]) {
        mk(new THREE.BoxGeometry(2, hh, 2), grey, X(x), hh / 2, Z(y0 + ((y1 - y0) * j) / nz));
      }
    }
    mk(new THREE.BoxGeometry(x1 - x0, 1.6, 1.6), grey, X((x0 + x1) / 2), hh, Z(y0));
    mk(new THREE.BoxGeometry(x1 - x0, 1.6, 1.6), grey, X((x0 + x1) / 2), hh, Z(y1));
    mk(new THREE.BoxGeometry(1.6, 1.6, y1 - y0), grey, X(x0), hh, Z((y0 + y1) / 2));
    mk(new THREE.BoxGeometry(1.6, 1.6, y1 - y0), grey, X(x1), hh, Z((y0 + y1) / 2));
  };

  const goal = (cx: number, cy: number, w: number, dir: number) => {
    const gh = 30;
    const d = 22;
    const netMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const s of [-1, 1]) {
      mk(new THREE.BoxGeometry(2, gh, 2), lam('#f2f2f2'), X(cx + (s * w) / 2), gh / 2, Z(cy));
      mk(new THREE.BoxGeometry(2, 2, d), lam('#f2f2f2'), X(cx + (s * w) / 2), 1, Z(cy + (dir * d) / 2));
    }
    mk(new THREE.BoxGeometry(w + 2, 2, 2), lam('#f2f2f2'), X(cx), gh, Z(cy));
    mk(new THREE.BoxGeometry(w, gh, 1), netMat, X(cx), gh / 2, Z(cy + dir * d));
    mk(new THREE.BoxGeometry(w, 1, d), netMat, X(cx), gh, Z(cy + (dir * d) / 2));
  };

  const sail = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    c: [number, number, number, number],
  ) => {
    const nx = 14;
    const nz = 8;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const u = i / nx;
        const v = j / nz;
        pos.push(
          X(x0 + (x1 - x0) * u),
          c[0] * (1 - u) * (1 - v) +
            c[1] * u * (1 - v) +
            c[2] * (1 - u) * v +
            c[3] * u * v,
          Z(y0 + (y1 - y0) * v),
        );
      }
    }
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const o = new THREE.Mesh(
      geo,
      new THREE.MeshLambertMaterial({ color: '#efe6cf', side: THREE.DoubleSide }),
    );
    o.castShadow = true;
    o.receiveShadow = true;
    parkGroup.add(o);
    tagParkHit(o, 'ظلة جلوس');
  };

  // === Build Site A: Sports Courts, Green Lawn, Cafes, Sail Canopies, Plaza ===
  area(435, 100, 900, 1075, 'المسطح الأخضر');
  area(215, 1150, 1210, 2480, 'الساحة الأسفلتية الكبيرة');

  // 2 Padel Courts
  for (const [x0, x1] of [
    [68, 222],
    [240, 388],
  ]) {
    fence(x0, 65, x1, 395, 56, true);
    area(x0, 65, x1, 395, 'ملعب بادل');
    box(x0 + 12, 244, x1 - 12, 246, 14, dark, 0, 'ملعب بادل');
  }

  // Five-a-side Football Court
  fence(62, 420, 398, 1040, 60, false);
  area(62, 420, 398, 1040, 'ملعب كرة قدم خماسي');
  goal(238, 462, 45, -1);
  goal(238, 1024, 45, 1);
  for (const [px, py] of [
    [45, 548],
    [385, 548],
    [45, 880],
    [385, 878],
  ]) {
    pole(px, py, 105, true);
  }

  // Park Lawn & Perimeter Trees
  const lawnTrees: [number, number, number][] = [
    [505, 125, 62],
    [630, 120, 34],
    [722, 118, 40],
    [840, 128, 60],
    [470, 1030, 22],
    [860, 1022, 55],
    [375, 1070, 18],
  ];
  lawnTrees.forEach(([x, y, r]) => tree(x, y, r));

  const eastParkTrees: [number, number, number][] = [
    [1320, 640, 45],
    [1316, 1230, 40],
    [1310, 1450, 40],
    [1310, 1700, 45],
    [1320, 2000, 48],
    [1320, 2150, 40],
    [1310, 2310, 55],
  ];
  eastParkTrees.forEach(([x, y, r]) => tree(x, y, r));
  for (let y = 1790; y < 2400; y += 95) tree(22, y, 24);

  // Side hedges & wire fence along the plaza
  hedge(150, 1110, 176, 2500, 28);
  const sideWire = new THREE.Mesh(
    new THREE.PlaneGeometry(1390, 45),
    wireMat(1390, 45),
  );
  sideWire.rotation.y = Math.PI / 2;
  sideWire.position.set(X(190), 22, Z(1790));
  parkGroup.add(sideWire);
  hedge(215, 2500, 1240, 2535, 10);

  // Entrance Kiosk & Service Area
  block(1065, 100, 1190, 215, 50, '#ddd0ae', 'كشك المدخل');
  ring(1063, 98, 1192, 217, 54, 3, lam('#e3b04b'), 'كشك المدخل');
  const orderGlassMat = new THREE.MeshPhongMaterial({
    color: '#1d2a33',
    shininess: 90,
    side: THREE.DoubleSide,
  });
  mk(
    new THREE.PlaneGeometry(62, 20),
    orderGlassMat,
    X(1127),
    26,
    Z(215.6),
    'شباك طلبات',
  );
  box(1094, 215, 1160, 225, 2, wood, 16, 'شباك طلبات');
  box(1090, 215, 1164, 230, 1.6, lam('#e3b04b'), 38, 'شباك طلبات');
  for (const sx of [-1, 1]) {
    box(1127 + sx * 34, 215, 1127 + sx * 34 + 1.6, 216.6, 22, dark, 15);
  }
  box(1100, 98, 1118, 99.6, 34, dark, 0, 'كشك المدخل');
  ring(1196, 110, 1276, 216, 17, 3, lam('#9a968d'), 'منطقة الخدمة');
  [1214, 1234, 1254].forEach((x) =>
    box(x - 7, 118, x + 7, 132, 16, lam('#3f5a46'), 0, 'حاويات نفايات'),
  );
  box(1210, 172, 1262, 206, 22, lam('#6f7479'), 0, 'وحدة خدمة');
  box(1218, 176, 1236, 186, 3, dark, 22);

  // Hyperbolic Sail Canopy + Support Columns
  const sy = [262, 460, 655];
  sail(1000, 262, 1254, 655, [104, 96, 96, 104]);
  for (const y of sy) {
    for (const x of [1000, 1254]) {
      mk(new THREE.CylinderGeometry(1.8, 2.2, 105, 8), grey, X(x), 52, Z(y));
    }
  }
  block(940, 388, 993, 435, 1.5, '#9fb8bd', 'بلاطة مفروشة');

  // 3 Colorful Food Kiosks with Order Windows
  const kioskRects: [number, number, number, number][] = [
    [1165, 725, 1262, 835],
    [1162, 865, 1262, 965],
    [1160, 1000, 1262, 1100],
  ];
  const kioskColors = ['#e0a93b', '#d9534f', '#e08a3c'];
  kioskRects.forEach((r, i) => {
    const nm = `كشك أكل ${i + 1}`;
    const col = kioskColors[i];
    const cy = (r[1] + r[3]) / 2;
    ring(r[0], r[1], r[2], r[3], 38, 4, lam('#cfc8b6'), nm);
    block(r[0], r[1] + 4, r[0] + 24, r[3] - 6, 38, col, nm);
    box(r[0] + 24, r[1], r[2] + 1, r[3], 3, lam('#d6cfbd'), 38, nm);
    const gl = mk(
      new THREE.PlaneGeometry(56, 17),
      orderGlassMat,
      X(r[0] - 0.4),
      22,
      Z(cy),
      'شباك طلبات',
    );
    gl.rotation.y = Math.PI / 2;
    box(r[0] - 9, cy - 32, r[0], cy + 32, 2, wood, 13, 'شباك طلبات');
    box(r[0] - 13, cy - 34, r[0] + 1, cy + 34, 1.6, lam(col), 33, 'شباك طلبات');
    for (const sg of [-1, 1]) {
      box(r[0] - 1.5, cy + sg * 30 - 1, r[0] + 0.5, cy + sg * 30 + 1, 17, dark, 13);
    }
  });

  // Tiled Floors & 15 Picnic Tables
  floor(1004, 262, 1250, 655, 'أرضية بلاط رمادي');
  floor(1066, 724, 1158, 1126, 'أرضية بلاط رمادي');
  [292, 355, 418, 481, 544, 607].forEach((y) => {
    [1046, 1150].forEach((x) => table(x, y, 1, true));
  });
  [795, 918, 1048].forEach((y) => table(1095, y, 1, true));

  // Decorative Hedges & Plaza Lamp Pole
  hedge(1050, 1128, 1270, 1150, 14);
  hedge(1264, 960, 1282, 1150, 22);
  hedge(1052, 712, 1130, 724, 8);
  hedge(1052, 737, 1064, 775, 8);
  hedge(1052, 860, 1064, 892, 8);
  hedge(1052, 1090, 1064, 1122, 8);
  pole(918, 620, 95, true);

  // === Seamless Map Stitching Extensions (World Space) ===
  // 1. West Avenue road, T-junction cross-road & access apron (x = -330 .. placement.minX)
  const westWidth = placement.minX - -330 + 1.5;
  const westTex = createWestAvenueExtensionTexture(
    westWidth,
    placement.worldDepth,
    maxAnisotropy,
  );
  const westStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(westWidth, placement.worldDepth),
    new THREE.MeshBasicMaterial({ map: westTex }),
  );
  westStrip.rotation.x = -Math.PI / 2;
  westStrip.position.set(
    -330 + westWidth / 2,
    0.05,
    placement.offsetZ,
  );
  scene.add(westStrip);

  // 2. Continue West Avenue Street Lamps south along the Park
  const lampPostMat = lam('#9b9a98');
  const lampHeadMat = lam('#2c2c30');
  for (let z = 610; z < placement.maxZ - 40; z += 110) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.5, 34, 1.5), lampPostMat);
    post.position.set(-240, 17, z);
    post.castShadow = true;
    scene.add(post);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(11, 1.5, 2.5), lampHeadMat);
    arm.position.set(-235, 34.75, z);
    arm.castShadow = true;
    scene.add(arm);
  }

  // 3. East Tree Belt Ground & Dense Green Trees continuing seamlessly from UEC (+244..+294)
  const eastWidth = 294 - placement.maxX + 2;
  const eastStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(eastWidth, placement.worldDepth),
    new THREE.MeshBasicMaterial({ color: '#ba9172' }),
  );
  eastStrip.rotation.x = -Math.PI / 2;
  eastStrip.position.set(
    placement.maxX - 1 + eastWidth / 2,
    0.04,
    placement.offsetZ,
  );
  scene.add(eastStrip);

  const beltCrownGeo = new THREE.IcosahedronGeometry(6, 1);
  const beltTrunkGeo = new THREE.CylinderGeometry(1, 1.6, 9, 6);
  const beltTrunkMat = lam('#5b4330');
  const beltRnd = createParkSeededRandom(4242);

  const addWorldBeltTree = (wx: number, wz: number, idx: number) => {
    const g = new THREE.Group();
    const tr = new THREE.Mesh(beltTrunkGeo, beltTrunkMat);
    tr.position.y = 4;
    g.add(tr);
    for (let j = 0; j < 6; j++) {
      const t = new THREE.Mesh(beltCrownGeo, leafMats[(idx + j) % 3]);
      t.position.set(
        (beltRnd() - 0.5) * 9,
        10 + j * 2.4,
        (beltRnd() - 0.5) * 9,
      );
      t.scale.setScalar(1.15 - j * 0.12);
      t.castShadow = true;
      g.add(t);
    }
    g.position.set(wx, 0, wz);
    scene.add(g);
  };

  for (let z = 530, i = 0; z < placement.maxZ - 10; z += 17, i++) {
    addWorldBeltTree(252, z, i);
    addWorldBeltTree(268, z + 8, i + 1);
  }

  // Western bottom tree row along the west verge beside the plaza (matching satellite photo)
  for (let z = 910, i = 0; z < placement.maxZ - 15; z += 18, i++) {
    addWorldBeltTree(-215, z, i + 2);
  }

  return placement;
}
