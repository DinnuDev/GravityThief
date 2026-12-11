// Procedural canvas textures (no image assets). Cached per key.
import * as THREE from '../../vendor/three.module.js';

const cache = new Map();
let seed = 1337;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

function speckle(g, w, h, n, colors, size = [1, 3]) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[Math.floor(rnd() * colors.length)];
    g.globalAlpha = 0.08 + rnd() * 0.25;
    const s = size[0] + rnd() * (size[1] - size[0]);
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
  g.globalAlpha = 1;
}

function stains(g, w, h, n, color) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h * 0.6, len = 20 + rnd() * 120;
    const gr = g.createLinearGradient(x, y, x, y + len);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.globalAlpha = 0.25 + rnd() * 0.3;
    g.fillRect(x, y, 2 + rnd() * 6, len);
  }
  g.globalAlpha = 1;
}

const PAINTERS = {
  concrete(g, w, h) {
    g.fillStyle = '#6b6862'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 4000, ['#4e4b46', '#85827a', '#5a5650', '#7a756c']);
    stains(g, w, h, 18, 'rgba(40,30,20,0.7)');
    g.strokeStyle = 'rgba(30,28,25,0.5)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let x = 0; x < w; x += 256) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  },
  rust(g, w, h) {
    g.fillStyle = '#5b3a29'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 5000, ['#8a4d2a', '#3c261b', '#a5623a', '#6e4632'], [1, 5]);
    stains(g, w, h, 25, 'rgba(20,10,5,0.8)');
    g.fillStyle = 'rgba(20,14,10,0.6)';
    for (let x = 16; x < w; x += 64) for (let y = 16; y < h; y += 64) { g.beginPath(); g.arc(x, y, 3, 0, 6.3); g.fill(); }
    g.strokeStyle = 'rgba(15,10,8,0.6)'; g.lineWidth = 3;
    for (let x = 0; x < w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  },
  brick(g, w, h) {
    g.fillStyle = '#3a2a24'; g.fillRect(0, 0, w, h);
    const bw = 64, bh = 24;
    for (let y = 0; y < h; y += bh) for (let x = -(y / bh % 2) * bw / 2; x < w; x += bw) {
      const l = 30 + rnd() * 18;
      g.fillStyle = `hsl(${12 + rnd() * 10},${30 + rnd() * 15}%,${l}%)`;
      g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
    speckle(g, w, h, 2500, ['#000', '#5c4136'], [1, 3]);
    stains(g, w, h, 14, 'rgba(10,8,6,0.8)');
  },
  cabin(g, w, h) {
    g.fillStyle = '#2f4a45'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 2500, ['#1e302d', '#46645d', '#6b4a35'], [1, 4]);
    g.strokeStyle = 'rgba(10,20,18,0.7)'; g.lineWidth = 3;
    for (let x = 0; x < w; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    stains(g, w, h, 20, 'rgba(90,50,25,0.8)');
  },
  crate(g, w, h) {
    g.fillStyle = '#7a5b33'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) { g.fillStyle = `hsl(32,${35 + rnd() * 10}%,${30 + rnd() * 8}%)`; g.fillRect(0, y + 1, w, 30); }
    speckle(g, w, h, 1500, ['#3b2a16', '#a07a48'], [1, 3]);
    g.strokeStyle = '#2b2017'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
    g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, h - 10); g.stroke();
    g.fillStyle = 'rgba(230,220,200,0.75)'; g.font = 'bold 34px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center';
    g.fillText('HSG·04', w / 2, h / 2 + 12);
  },
  steel(g, w, h) {
    g.fillStyle = '#4a5358'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 2500, ['#2b3236', '#6a757b', '#7d5232'], [1, 4]);
    g.strokeStyle = '#22292c'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#d9a23a';
    for (let i = -h; i < w; i += 48) { g.save(); g.beginPath(); g.rect(0, h - 40, w, 28); g.clip(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + 24, h - 52); g.lineTo(i + 48, h - 52); g.lineTo(i + 24, h); g.fill(); g.restore(); }
    stains(g, w, h, 10, 'rgba(120,60,20,0.8)');
  },
  slab(g, w, h) {
    PAINTERS.concrete(g, w, h);
    g.fillStyle = 'rgba(200,190,170,0.6)'; g.font = 'bold 40px "Arial Narrow", Arial'; g.fillText('L-YARD 12', 30, h / 2 + 14);
  },
  ingot(g, w, h) {
    g.fillStyle = '#3d3a3a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 2000, ['#211f1f', '#5d5755', '#8a5a3b'], [1, 5]);
  },
  hazard(g, w, h) {
    g.fillStyle = '#1d1d1d'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c8962e';
    for (let i = -h; i < w + h; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 32, 0); g.lineTo(i + 32 - h, h); g.lineTo(i - h, h); g.fill(); }
    speckle(g, w, h, 1500, ['#000', '#5a4520'], [1, 4]);
  },
  window(g, w, h) {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h; y += 16) for (let x = 4; x < w; x += 12) {
      if (rnd() < 0.28) { g.fillStyle = rnd() < 0.8 ? `hsl(${32 + rnd() * 12},90%,${45 + rnd() * 25}%)` : '#9fd7d9'; g.fillRect(x, y, 6, 8); }
    }
  },
};

export function tex(kind, size = 256) {
  const key = kind + size;
  if (cache.has(key)) return cache.get(key);
  seed = [...kind].reduce((a, c) => a + c.charCodeAt(0) * 97, 1);
  const [c, g] = canvas(size, size);
  PAINTERS[kind](g, size, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

export function skyTexture(top, mid, bottom) {
  const [c, g] = canvas(4, 512);
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bottom);
  g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Chalk text on transparent background.
export function chalkTexture(text, { color = 'rgba(236,230,214,0.85)', size = 64, witness = false } = {}) {
  const font = `${witness ? 'italic ' : ''}600 ${size}px "Bahnschrift", "DIN Alternate", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  const [m, mg] = canvas(4, 4); mg.font = font;
  const w = Math.ceil(mg.measureText(text).width + size), h = Math.ceil(size * 1.6);
  const [c, g] = canvas(w, h);
  g.font = font; g.textBaseline = 'middle';
  g.fillStyle = witness ? 'rgba(200,236,240,0.9)' : color;
  // rough chalk: draw several jittered passes
  seed = text.length * 31;
  for (let i = 0; i < 4; i++) { g.globalAlpha = 0.3; g.fillText(text, size / 2 + (rnd() - 0.5) * 2, h / 2 + (rnd() - 0.5) * 2); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < w * h / 60; i++) g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { tex: t, aspect: w / h };
}

// Heft pip label: filled squares = current heft, hollow = missing base heft, diamonds = overweight.
export function drawPips(g, w, h, { heft, base, label, extra, highlight }) {
  g.clearRect(0, 0, w, h);
  const n = Math.max(heft, base, 0);
  const pip = 22, gap = 6;
  const pipsW = Math.min(n, 10) * (pip + gap) - gap;
  const numW = 54;
  const totalW = Math.max(pipsW, 0) + numW + 20;
  const x0 = (w - totalW) / 2;
  g.fillStyle = highlight ? 'rgba(14,24,28,0.88)' : 'rgba(14,18,20,0.66)';
  roundRect(g, x0 - 10, 8, totalW + 20, 44, 6); g.fill();
  g.font = '700 30px "Bahnschrift","DIN Alternate","Roboto Condensed","Arial Narrow",sans-serif';
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = heft === 0 ? '#9fe3e6' : heft > base ? '#f0b54a' : '#ece6d8';
  g.fillText(heft < 0 ? String(heft) : String(heft), x0, 31);
  let x = x0 + numW;
  for (let i = 0; i < Math.min(n, 10); i++) {
    const y = 19;
    if (i < heft && i >= base) { // overweight: diamond
      g.fillStyle = '#f0b54a';
      g.beginPath(); g.moveTo(x + pip / 2, y - 2); g.lineTo(x + pip + 2, y + pip / 2); g.lineTo(x + pip / 2, y + pip + 2); g.lineTo(x - 2, y + pip / 2); g.fill();
    } else if (i < heft) { g.fillStyle = '#ece6d8'; g.fillRect(x, y, pip, pip); }
    else { g.strokeStyle = '#9fe3e6'; g.lineWidth = 3; g.setLineDash([5, 4]); g.strokeRect(x + 1.5, y + 1.5, pip - 3, pip - 3); g.setLineDash([]); }
    x += pip + gap;
  }
  if (label) {
    g.font = '600 22px "Bahnschrift","Roboto Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center';
    g.fillStyle = extra === 'warn' ? '#f0b54a' : 'rgba(236,230,216,0.85)';
    g.fillText(label, w / 2, 72);
  }
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export { canvas };
