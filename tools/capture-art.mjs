#!/usr/bin/env node
/**
 * capture-art.mjs: play each packed cart on a romdev server and save the
 * frames the art is made from (tools/make-art.mjs turns them into art/).
 *
 * Usage:
 *   node tools/capture-art.mjs [cart ...] [--run name] [--work dir] [--url http://127.0.0.1:7331]
 *
 * With no cart named it captures all five. Each cart is played by an input
 * policy (a small function that picks the pads every few frames), once at its
 * own resolution for the title and the screenshots, and again at larger sizes
 * for the key art. Frames land in <work>/<cart>/<run>-<frame>.png; the work
 * directory (default .art-work/, ignored by git) can be deleted afterwards.
 *
 * Needs a running romdev (ROMDEV_URL or --url) and the packed carts
 * (bash <cart>/pack.sh).
 */

import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ─── The runs ────────────────────────────────────────────────────────────
// A run: {name, size?, frames, every?, at:[frames to shoot], script}.
// `script` is the policy's source: (fields, history, t) => ({ports:[...]}).
// Pad names: a b x y l r start select up down left right, axes lx ly rx ry lt rt.

/* Warring Lords: four pads. A pad that moves takes its castle over from the
   computer, so every pad sweeps its shield, holds A to catch the fireball and
   taps B to fire rockets it has picked up. */
const WARRING = `(() => {
  const dir = [1, -1, 1, -1], next = [0, 0, 0, 0];
  return (f, h, t) => {
    const ports = [];
    for (let i = 0; i < 4; i++) {
      if (t.frame >= next[i]) { dir[i] = -dir[i]; next[i] = t.frame + 10 + Math.floor(rng() * 34); }
      ports.push({ left: dir[i] < 0, right: dir[i] > 0, a: rng() < 0.5, b: rng() < 0.15 });
    }
    return { ports };
  };
})()`;

/* RoboBlast: run a loop around the clearing, jump, keep the camera turning
   toward the robots and fire (right trigger); swap to grenades now and then. */
const ROBOBLAST = `(() => {
  return (f, h, t) => {
    const s = t.frame / 60;
    const phase = Math.floor(s / 2.5) % 6;
    const lx = [0, 0.7, 0, -0.7, 0.4, -0.4][phase];
    const ly = [-1, -0.6, -1, -0.6, -1, -0.8][phase];
    const rx = [0.25, 0, -0.3, 0, 0.35, -0.2][phase];
    const fire = (t.look % 6) < 4;
    return { ports: [{ a: (t.look % 14) === 0, y: (t.look % 90) === 45, axes: { lx, ly, rx, ry: 0, rt: fire ? 1 : 0 } }] };
  };
})()`;

/* Kenney platformer: a fixed route over the first islands. The view is turned
   45 degrees, so "west" in the level is up-left on the stick. Each leg is
   [last frame, world dx, world dz, frames to press jump (B) on]. */
const KENNEY = `(() => {
  const legs = [
    [24, 0, 0, []],
    [95, -1, 0, []],                  // across the first platforms, through a coin
    [140, -0.997, -0.08, [96, 112]],  // double jump up to the grass island
    [180, 0, -1, []],                 // along its row of coins
    [204, 0, 0, [184, 198]],          // up into the brick above
    [270, -1, 0, [240, 256]],         // double jump west to the falling platform
    [335, -0.8, 0.6, [278, 294]],     // and on to the next island
    [9999, 0, 0, []],
  ];
  const c = Math.SQRT1_2;
  const pad = (t, last) => {
    const [, dx, dz, jumps] = t.frame < last ? legs.find((l) => t.frame < l[0]) : [0, 0, 0, []];
    return { b: jumps.includes(t.frame), a: jumps.includes(t.frame), axes: { lx: c * (dx - dz), ly: c * (dx + dz), rx: 0, ry: 0 } };
  };
  return (f, h, t) => ({ ports: [KEYART(pad, t)] });
})()`;
const KENNEY_PLAY = KENNEY.replace('KEYART(pad, t)', 'pad(t, 9999)');
/* The key art: stop on the grass island beside its coins, then bring the
   camera down and in (right stick, right trigger) and let it settle. */
const KENNEY_KEY = KENNEY.replace('KEYART(pad, t)',
  '(() => { const p = pad(t, 140); if (t.frame >= 140 && t.frame < 152) p.axes.ry = 1; if (t.frame >= 140 && t.frame < 160) p.axes.rt = 1; return p; })()');

/* Shiny Orbits: orbit the camera, pull back and in, trigger the pulses. */
const ORBITS = `(() => {
  return (f, h, t) => {
    const s = t.frame / 60;
    const phase = Math.floor(s / 2) % 6;
    return { ports: [{
      a: phase === 1, b: phase === 3, x: phase === 4, y: phase === 5,
      up: phase === 2, down: phase === 4,
      axes: { lx: [0.6, 0.6, 0.3, -0.6, -0.4, 0.5][phase], ly: [0, -0.5, 0, 0.5, 0, -0.3][phase], rx: 0, ry: 0 },
    }] };
  };
})()`;

/* RoboBlast's title page is its pause page: press Start. */
const ROBOBLAST_PAUSE = `(f, h, t) => ({ ports: [{ start: t.frame >= 30 && t.frame < 36 }] })`;

const IDLE = `(f, h, t) => ({ ports: [{}] })`;

const every = (n, from, to) => { const a = []; for (let f = from; f <= to; f += n) a.push(f); return a; };

export const CARTS = {
  hello_godot: [
    { name: 'play', frames: 600, at: every(20, 20, 600), script: IDLE },
    // the square's path, a frame every tenth of a second, for the key art
    { name: 'wide', size: [1280, 720], frames: 396, at: every(6, 12, 396), script: IDLE },
    { name: 'tall', size: [1200, 1800], frames: 642, at: every(6, 12, 642), script: IDLE },
  ],
  shiny_orbits: [
    { name: 'play', frames: 900, at: every(60, 60, 900), script: ORBITS },
    { name: 'wide', size: [3840, 2160], frames: 240, at: [120, 180, 240], script: IDLE },
    { name: 'tall', size: [1200, 1800], frames: 240, at: [120, 180, 240], script: IDLE },
  ],
  warring_lords: [
    { name: 'play', frames: 2400, at: every(50, 50, 2400), script: WARRING },
    { name: 'wide', size: [3840, 2160], frames: 1000, at: every(50, 300, 1000), script: WARRING },
  ],
  kenney_platformer: [
    { name: 'play', every: 2, frames: 400, at: every(10, 10, 400), script: KENNEY_PLAY },
    // wider than the picture needs: the coin counter in the top-left corner is cropped off
    { name: 'wide', size: [4480, 2160], every: 2, frames: 240, at: [240], script: KENNEY_KEY },
    { name: 'tall', size: [1400, 1800], every: 2, frames: 240, at: [240], script: KENNEY_KEY },
  ],
  roboblast: [
    { name: 'play', frames: 900, at: every(45, 45, 900), script: ROBOBLAST },
    { name: 'title', frames: 90, at: [60, 90], script: ROBOBLAST_PAUSE },
    // larger than the pictures need: the weapon icons in the bottom-left corner are cropped off;
    // the cover is a portrait slice of this one too
    { name: 'wide', size: [4480, 2520], frames: 40, at: [40], script: IDLE },
  ],
};

// ─── romdev over plain HTTP ──────────────────────────────────────────────

function makeClient(url, session) {
  const u = new URL(url);
  return (tool, args) => new Promise((resolve, reject) => {
    const body = JSON.stringify(args);
    const req = http.request({
      host: u.hostname, port: u.port, path: `/tool/${tool}`, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'x-romdev-session': session },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let out;
        try { out = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { return reject(new Error(`${tool}: not JSON: ${e.message}`)); }
        if (out && out.error) return reject(new Error(`${tool}: ${out.error}`));
        resolve(out);
      });
    });
    req.setTimeout(0); // a software-rendered 4K run takes minutes
    req.on('error', reject);
    req.end(body);
  });
}

async function main() {
  const argv = process.argv.slice(2);
  const opt = { url: process.env.ROMDEV_URL || 'http://127.0.0.1:7331', work: path.join(ROOT, '.art-work'), run: null };
  const carts = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--url') opt.url = argv[++i];
    else if (argv[i] === '--work') opt.work = path.resolve(argv[++i]);
    else if (argv[i] === '--run') opt.run = argv[++i];
    else carts.push(argv[i]);
  }
  for (const cart of carts.length ? carts : Object.keys(CARTS)) {
    const runs = CARTS[cart];
    if (!runs) throw new Error(`unknown cart '${cart}' (one of ${Object.keys(CARTS).join(', ')})`);
    const wasc = path.join(ROOT, cart, `${cart}.wasc`);
    if (!fs.existsSync(wasc)) throw new Error(`${wasc} is missing: bash ${cart}/pack.sh first`);
    const dir = path.join(opt.work, cart);
    fs.mkdirSync(dir, { recursive: true });
    for (const run of runs) {
      if (opt.run && run.name !== opt.run) continue;
      const call = makeClient(opt.url, `capture-art-${cart}-${run.name}-${process.pid}`);
      const t0 = Date.now();
      try {
        const loaded = await call('loadMedia', {
          platform: 'wasmcart', path: wasc,
          ...(run.size ? { preferredSize: { width: run.size[0], height: run.size[1] } } : {}),
        });
        const r = await call('input', {
          op: 'policy', maxFrames: run.frames, every: run.every ?? 6, seed: run.seed ?? 1, script: run.script,
          shots: { dir, at: run.at, prefix: run.name },
        });
        console.log(`${cart} ${run.name}: ${loaded.fbWidth}x${loaded.fbHeight}, ${r.framesRun} frames, ${r.shots?.length ?? 0} shots, ${Math.round((Date.now() - t0) / 1000)} s`);
      } finally {
        await call('host', { op: 'shutdown' }).catch(() => {});
      }
    }
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
