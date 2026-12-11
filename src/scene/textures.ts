import * as THREE from 'three';

function createSeededRandom(seed: number): () => number {
  let sd = seed | 0;
  return () => {
    sd = (sd + 0x6d2b79f5) | 0;
    let t = Math.imul(sd ^ (sd >>> 15), 1 | sd);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function applyWeathering(canvas: HTMLCanvasElement, seed = 42): void {
  const w = canvas.width;
  const h = canvas.height;
  const g = canvas.getContext('2d');
  if (!g) return;

  const rnd = createSeededRandom(seed + w * 13 + h * 7);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);

  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(70,55,40,.10)');
  gr.addColorStop(0.12, 'rgba(70,55,40,0)');
  gr.addColorStop(0.8, 'rgba(60,45,30,0)');
  gr.addColorStop(1, 'rgba(55,42,28,.24)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < w / 14; i++) {
    const x = rnd() * w;
    const l = h * (0.15 + rnd() * 0.5);
    const y = rnd() * h * 0.5;
    const s = g.createLinearGradient(0, y, 0, y + l);
    s.addColorStop(0, 'rgba(60,45,30,0)');
    s.addColorStop(0.3, 'rgba(60,45,30,.08)');
    s.addColorStop(1, 'rgba(60,45,30,0)');
    g.fillStyle = s;
    g.fillRect(x, y, 1 + rnd() * 3, l);
  }

  const stainCount = Math.min(900, (w * h) / 9000);
  for (let i = 0; i < stainCount; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 6 + rnd() * 26;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(
      0,
      rnd() < 0.6 ? 'rgba(70,55,40,.08)' : 'rgba(255,248,225,.07)',
    );
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  const id = g.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    const n = (rnd() - 0.5) * 18;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(id, 0, 0);
  g.restore();
}

export function createCanvasTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBasicMaterial(
  options: THREE.MeshBasicMaterialParameters,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
    ...options,
  });
}

export function createCanvasMaterial(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  maxAnisotropy: number,
  options: { transparent?: boolean; seed?: number } = {},
): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    draw(ctx);
    if (w > 1000) applyWeathering(c, options.seed ?? 101);
  }
  const tex = createCanvasTexture(c, maxAnisotropy);
  return createBasicMaterial({
    map: tex,
    transparent: options.transparent ?? true,
  });
}

export function createWallMaterial(
  len: number,
  h: number,
  color: string,
  maxAnisotropy: number,
): THREE.MeshBasicMaterial {
  const W = Math.max(32, (len * 4) | 0);
  const H = Math.max(8, (h * 4) | 0);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  if (!x) return createBasicMaterial({ color });

  const rnd = createSeededRandom((len * 131 + h * 17) | 0);
  x.fillStyle = color;
  x.fillRect(0, 0, W, H);

  if (H < 60) {
    x.fillStyle = '#f3e6c8';
    x.fillRect(0, 0, W, Math.min(5, H));
    applyWeathering(c, (len * 31 + h) | 0);
    return createBasicMaterial({ map: createCanvasTexture(c, maxAnisotropy) });
  }

  for (let i = 0; i < (W * H) / 3500; i++) {
    x.fillStyle =
      rnd() < 0.5 ? 'rgba(0,0,0,.03)' : 'rgba(255,255,255,.035)';
    x.fillRect(rnd() * W, rnd() * H, 20 + rnd() * 70, 10 + rnd() * 40);
  }

  const pl = Math.min(30, H * 0.12);
  x.fillStyle = 'rgba(75,58,40,.30)';
  x.fillRect(0, H - pl, W, pl);
  x.fillStyle = 'rgba(255,250,230,.18)';
  x.fillRect(0, H - pl, W, 3);
  x.fillStyle = 'rgba(40,30,20,.25)';
  x.fillRect(0, H - pl + 3, W, 3);

  x.fillStyle = 'rgba(60,45,30,.20)';
  for (let i = 140 + rnd() * 60; i < W - 40; i += 230) {
    x.fillRect(i, 0, 2, H - pl);
  }

  x.fillStyle = '#f3e6c8';
  x.fillRect(0, 0, W, 12);
  x.fillStyle = 'rgba(60,45,30,.28)';
  x.fillRect(0, 12, W, 10);

  if (h > 25) {
    const fl = Math.max(2, Math.round(h / 15));
    const fh = (H - pl - 24) / fl;
    for (let f = 1; f < fl; f++) {
      x.fillStyle = 'rgba(255,250,230,.35)';
      x.fillRect(0, 24 + f * fh - 4, W, 4);
      x.fillStyle = 'rgba(60,45,30,.22)';
      x.fillRect(0, 24 + f * fh, W, 4);
    }

    const ww = 34;
    const wh = Math.min(54, fh * 0.5);
    const n = Math.max(1, Math.floor((W - 120) / 190));

    const win = (wx: number, wy: number) => {
      x.fillStyle = 'rgba(255,250,235,.5)';
      x.fillRect(wx - 8, wy - 12, ww + 16, 8);
      x.fillStyle = '#e7dbbd';
      x.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      x.fillStyle = '#252d35';
      x.fillRect(wx, wy, ww, wh);
      const g = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
      g.addColorStop(0, 'rgba(165,190,210,.6)');
      g.addColorStop(0.5, 'rgba(120,150,170,.1)');
      g.addColorStop(1, 'rgba(10,15,20,0)');
      x.fillStyle = g;
      x.fillRect(wx, wy, ww, wh);
      x.fillStyle = '#d6caac';
      x.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      x.fillRect(wx, wy + wh * 0.4, ww, 2);
      x.fillStyle = '#efe3c4';
      x.fillRect(wx - 8, wy + wh + 3, ww + 16, 4);
      x.fillStyle = 'rgba(50,38,25,.45)';
      x.fillRect(wx - 8, wy + wh + 7, ww + 16, 5);
    };

    for (let f = 0; f < fl; f++) {
      for (let i = 0; i < n; i++) {
        if (rnd() < 0.5) continue;
        const wx = 60 + ((i + 0.5) * (W - 120)) / n - ww / 2;
        const wy = 24 + f * fh + (fh - wh) / 2 - 4;
        win(wx, wy);
      }
    }

    const px = W * (0.08 + rnd() * 0.1);
    x.fillStyle = '#9a9288';
    x.fillRect(px, 26, 7, H - pl - 26);
    x.fillStyle = 'rgba(255,255,255,.2)';
    x.fillRect(px, 26, 2, H - pl - 26);
  }

  applyWeathering(c, (len * 53 + h * 11) | 0);
  return createBasicMaterial({ map: createCanvasTexture(c, maxAnisotropy) });
}

export function createFacade1617Canvas(
  w: number,
  h: number,
  num: number,
): HTMLCanvasElement {
  const W = Math.round(w * 8);
  const H = Math.round(h * 8);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  if (!g) return c;

  const r = (x: number, y: number, a: number, b: number, k: string) => {
    g.fillStyle = k;
    g.fillRect(x, y, a, b);
  };

  const BW = 216;
  const bx = (W - BW) / 2;
  const cx = W / 2;
  const top = 44;
  const base = H - 26;
  const fl = 3;
  const fh = (base - top) / fl;
  const ww = 56;
  const wh = 68;
  const pw = 44;
  const m = (bx - pw) / 2;

  r(0, 0, W, H, '#ebdfb6');
  r(0, 0, W, 16, '#f4ead0');
  r(0, 16, W, 6, '#c9b27c');
  r(0, 22, W, 16, '#f1e6c0');
  r(0, 38, W, 6, '#cdb887');
  r(0, base, W, 26, '#d3bd86');
  r(0, base, W, 4, '#e9dcae');

  for (let f = 1; f < fl; f++) {
    const y = top + f * fh;
    r(0, y - 3, W, 3, '#f7eecb');
    r(0, y, W, 4, 'rgba(120,95,50,.28)');
  }

  const pil = (x: number) => {
    r(x, top, pw, base - top, '#d6bd88');
    r(x, top, 3, base - top, '#e8d6a5');
    r(x + pw - 4, top, 4, base - top, '#b79f6a');
  };
  for (const x of [0, m, bx - pw, bx + BW, bx + BW + m, W - pw]) pil(x);

  const win = (x: number, y: number, a: number, b: number) => {
    r(x - 6, y - 6, a + 12, b + 12, '#dccd9c');
    r(x - 3, y - 3, a + 6, b + 6, '#b9b3a1');
    r(x, y, a, b, '#252c32');
    r(x + a / 2, y + 2, a / 2 - 2, b - 4, '#70828f');
    r(x + a / 2 - 1, y, 3, b, '#cbc6b4');
    r(x, y + b * 0.42, a, 2, '#cbc6b4');
    r(x - 7, y + b + 6, a + 14, 5, '#bba777');
  };

  const wy = (f: number) => top + f * fh + (fh - wh) / 2;
  for (const [a, b] of [
    [pw, m],
    [m + pw, bx - pw],
    [bx + BW + pw, bx + BW + m],
    [bx + BW + m + pw, W - pw],
  ]) {
    for (let f = 0; f < fl; f++) {
      win(a + (b - a) * 0.5 - ww / 2, wy(f), ww, wh);
    }
  }

  r(bx, top, BW, base - top, '#f3ebcb');
  r(bx, top, 6, base - top, '#dcc994');
  r(bx + BW - 6, top, 6, base - top, '#dcc994');

  g.fillStyle = '#2a241d';
  g.font = '900 27px Georgia,serif';
  g.textAlign = 'center';
  g.fillText(`BUILDING ${num}`, cx, top + 58, 176);

  const ly = H - 176;
  g.save();
  g.beginPath();
  g.moveTo(cx - 64, ly);
  g.lineTo(cx - 64, ly - 60);
  g.arc(cx, ly - 60, 64, Math.PI, 0);
  g.lineTo(cx + 64, ly);
  g.closePath();
  g.fillStyle = '#e8dcb1';
  g.fill();
  g.clip();
  r(cx - 64, ly - 124, 24, 130, 'rgba(100,80,40,.32)');
  r(cx - 64, ly - 124, 128, 14, 'rgba(100,80,40,.26)');
  g.restore();

  g.strokeStyle = '#bba670';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx - 64, ly);
  g.lineTo(cx - 64, ly - 60);
  g.arc(cx, ly - 60, 64, Math.PI, 0);
  g.lineTo(cx + 64, ly);
  g.stroke();

  for (const s of [-1, 1]) {
    win(cx + s * 84 - 11, wy(1), 22, wh);
  }

  r(cx - 72, ly - 4, 144, 10, '#cfba84');
  r(cx - 64, ly + 6, 128, base - ly - 6, '#e1d4a6');
  r(cx - 50, ly + 22, 100, base - ly - 22, '#1b2227');
  r(cx - 46, ly + 26, 44, base - ly - 26, '#2c3a44');
  r(cx + 2, ly + 26, 44, base - ly - 26, '#2c3a44');
  r(cx - 1, ly + 22, 3, base - ly - 22, '#c9c4b2');
  r(cx - 50, ly + 22, 100, 4, '#d9c9a0');

  applyWeathering(c, num * 97);
  return c;
}

export function createCrownMaterial(
  maxAnisotropy: number,
): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 232;
  c.height = 96;
  const g = c.getContext('2d');
  if (g) {
    const r = (x: number, y: number, a: number, b: number, k: string) => {
      g.fillStyle = k;
      g.fillRect(x, y, a, b);
    };
    r(0, 0, 232, 96, '#efe4bd');
    r(0, 0, 232, 8, '#fbf3d4');
    r(0, 8, 232, 5, '#c8b17b');
    g.strokeStyle = '#bfa874';
    g.lineWidth = 2;
    for (let x = 10; x < 222; x += 10) {
      g.beginPath();
      g.arc(x, 34, 5, Math.PI, 0);
      g.stroke();
      g.beginPath();
      g.moveTo(x - 5, 34);
      g.lineTo(x - 5, 46);
      g.stroke();
    }
    r(0, 48, 232, 4, '#c8b17b');
    r(0, 52, 232, 3, 'rgba(120,95,50,.25)');
    r(16, 62, 200, 26, '#e6d9ae');
    r(16, 62, 200, 2, '#c8b17b');
    r(0, 88, 232, 8, '#d3bd86');
  }
  return createBasicMaterial({ map: createCanvasTexture(c, maxAnisotropy) });
}

export function createBuildingCFacadeMaterial(
  front: boolean,
  maxAnisotropy: number,
): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 2038;
  c.height = 526;
  const g = c.getContext('2d');
  if (g) {
    g.scale(2, 2);
    g.translate(-22, -262);
    const r = (x: number, y: number, w: number, h: number, col: string) => {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
    };
    r(22, 262, 1019, 263, '#f1e6b6');
    r(22, 505, 1019, 20, '#d9c689');
    for (const x of [
      33, 121, 210, 298, 386, 470, 556, 640, 722, 802, 880, 958, 1032,
    ]) {
      r(x - 6, 376, 12, 149, '#f6ecc2');
      r(x + 6, 376, 2, 149, '#cbb97f');
    }
    r(22, 262, 1019, 5, '#d8c58a');
    r(22, 298, 1019, 5, '#fbf3d0');
    r(22, 303, 1019, 4, '#c7b377');
    r(22, 368, 1019, 5, '#fbf3d0');
    r(22, 373, 1019, 4, '#c7b377');

    const win = (x: number, y: number) => {
      r(x - 20, y - 3, 40, 29, '#fff6d6');
      r(x - 17, y, 34, 23, '#4a4a48');
      r(x - 15, y + 2, 14, 19, '#27313a');
      r(x + 2, y + 2, 13, 19, '#6d7c88');
      r(x - 20, y + 26, 40, 3, '#bba86f');
    };

    for (const x of [83, 172, 260, 346, 431, 515, 597, 677, 756, 835, 911, 986])
      win(x, 320);
    for (const x of [76, 166, 255, 340, 429, 514, 598, 679, 758, 840, 917, 993])
      win(x, 396);
    for (const x of [70, 158, 249, 337, 426, 513, 681, 758, 844, 922, 1000])
      win(x, 473);

    if (front) {
      g.fillStyle = '#2b2620';
      g.font = 'bold 15px Georgia,serif';
      g.textAlign = 'center';
      g.fillText('BUILDING C', 601, 289);
    } else {
      win(598, 473);
    }
    applyWeathering(c, front ? 211 : 212);
  }
  return createBasicMaterial({ map: createCanvasTexture(c, maxAnisotropy) });
}

export function createNumberSpriteTexture(
  num: number,
  highlighted = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = highlighted ? '#d97706' : '#14213d';
    g.strokeStyle = '#f7f1e3';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(64, 64, 56, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = 'bold 58px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(num), 64, 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
