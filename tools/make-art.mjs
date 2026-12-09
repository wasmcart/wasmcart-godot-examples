#!/usr/bin/env node
/**
 * make-art.mjs: build each cart's launcher art (<cart>/art/) from frames of
 * the running cart (tools/capture-art.mjs) and the game's own fonts.
 *
 * Usage:
 *   node tools/make-art.mjs [cart ...] [--work dir] [--sheet dir]
 *
 * Per cart it writes icon.png (512 x 512, no text), cover.png (1200 x 1800,
 * the name on it), background.jpg (16:9, no text), logo.png (the name,
 * transparent), title.png and screenshot-N.png (frames of the cart, untouched)
 * and art.json (the list wasmcart-pack reads, with the screenshot labels).
 * --sheet also writes one contact sheet per cart with every picture at its
 * real size.
 *
 * Needs ImageMagick 7 (`magick`) and, for the carts with no font of their
 * own, fontconfig (`fc-match`) to find a Noto font.
 */

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const opt = { work: path.join(ROOT, '.art-work'), sheet: null };
const wanted = [];
{
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--work') opt.work = path.resolve(argv[++i]);
    else if (argv[i] === '--sheet') opt.sheet = path.resolve(argv[++i]);
    else wanted.push(argv[i]);
  }
}
const TMP = path.join(opt.work, `tmp-${process.pid}`);
fs.mkdirSync(TMP, { recursive: true });

const magick = (...args) => execFileSync('magick', args.flat().map(String), { stdio: ['ignore', 'pipe', 'inherit'] }).toString();
const size = (file) => magick('identify', '-format', '%w %h', file).trim().split(' ').map(Number);
const systemFont = (pattern) => execFileSync('fc-match', ['-f', '%{file}', pattern]).toString().trim();
const tmp = (name) => path.join(TMP, name);

/**
 * The game's name as a transparent picture: a vertical gradient fill, a dark
 * outline and a soft shadow, so it reads over any picture.
 * @param {string} out
 * @param {{text: string, font: string, top: string, bottom: string, outline: string, width: number,
 *   pointsize?: number, stroke?: number, kerning?: number, spacing?: number}} o
 */
function lettering(out, o) {
  const ps = o.pointsize ?? 360;
  const stroke = o.stroke ?? Math.round(ps * 0.045);
  const pad = stroke * 4;
  const t = tmp('lettering-text.png'), fill = tmp('lettering-fill.png'), edge = tmp('lettering-edge.png');
  magick('-background', 'none', '-fill', 'white', '-font', o.font, '-pointsize', ps, '-gravity', 'center',
    '-kerning', o.kerning ?? 0, '-interline-spacing', o.spacing ?? 0, `label:${o.text}`,
    '-bordercolor', 'none', '-border', pad, '+repage', t);
  const [w, h] = size(t);
  magick('-size', `${w}x${h}`, `gradient:${o.top}-${o.bottom}`, '(', t, '-alpha', 'extract', ')',
    '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', fill);
  magick(t, '-alpha', 'extract', '-morphology', 'Dilate', `Disk:${stroke}`, '-background', o.outline, '-alpha', 'shape', edge);
  magick('(', edge, '-background', 'black', '-shadow', `75x${Math.round(stroke * 0.8)}+0+${Math.round(stroke * 0.9)}`, ')',
    edge, fill, '-background', 'none', '-layers', 'merge', '+repage', '-trim', '+repage',
    '-resize', `${o.width}x`, '-bordercolor', 'none', '-border', 24, `PNG32:${out}`);
}

/** Copy the chosen frames in as the title and the screenshots, and write art.json. */
function frames(cart, art, { title, shots, extra = {} }) {
  const from = (f) => path.join(opt.work, cart, f);
  fs.copyFileSync(from(title), path.join(art, 'title.png'));
  const screenshots = shots.map(([file, label], i) => {
    const name = `screenshot-${i + 1}.png`;
    fs.copyFileSync(from(file), path.join(art, name));
    return { path: name, label };
  });
  const json = { icon: 'icon.png', cover: 'cover.png', background: 'background.jpg', logo: 'logo.png', title: 'title.png', screenshots, ...extra };
  fs.writeFileSync(path.join(art, 'art.json'), JSON.stringify(json, null, 2) + '\n');
}

/** One PNG with every picture of a cart at its real size, labelled. */
function sheet(cart, art) {
  if (!opt.sheet) return;
  fs.mkdirSync(opt.sheet, { recursive: true });
  const json = JSON.parse(fs.readFileSync(path.join(art, 'art.json'), 'utf8'));
  const items = [['icon', json.icon], ['cover', json.cover], ['background', json.background], ['logo', json.logo], ['title', json.title],
    ...json.screenshots.map((s, i) => [`screenshot ${i + 1}: ${s.label}`, s.path])];
  const font = systemFont('Noto Sans:bold');
  const args = ['-background', '#2a2a2e'];
  for (const [label, file] of items) {
    const [w, h] = size(path.join(art, file));
    args.push('(', '-background', '#2a2a2e', '-fill', 'white', '-font', font, '-pointsize', 28, `label:${label}  (${file}, ${w} x ${h})`,
      '(', path.join(art, file), '-background', '#55555c', '-alpha', 'remove', ')', '-append', '-bordercolor', '#2a2a2e', '-border', 16, ')');
  }
  magick(args, '-append', path.join(opt.sheet, `${cart}.png`));
}

// ─── Hello Godot ─────────────────────────────────────────────────────────
// The cart is one blue square bouncing over Godot's grey. The key art is that
// square with the path it has just travelled: frames of one run laid over
// each other, older ones fainter.

const HELLO_BLUE = '#3399ff';

/** Lay the square of each frame over the last frame, fading with age. */
function trail(out, files, { crop, scale = 1 }) {
  const args = [files[files.length - 1]];
  files.slice(0, -1).forEach((f, i) => {
    const alpha = 0.06 + 0.5 * ((i + 1) / files.length) ** 2;
    args.push('(', f, '-fuzz', '12%', '-transparent', '#4d4d4d', '-channel', 'A', '-evaluate', 'multiply', alpha.toFixed(3), '+channel', ')', '-composite');
  });
  // the newest square on top, whole
  args.push('(', files[files.length - 1], '-fuzz', '12%', '-transparent', '#4d4d4d', ')', '-composite');
  if (crop) args.push('-crop', crop, '+repage');
  if (scale !== 1) args.push('-filter', 'point', '-resize', `${scale * 100}%`);
  magick(args, out);
}

function hello_godot(art) {
  const dir = path.join(opt.work, 'hello_godot');
  const seq = (run, from, to, step) => { const a = []; for (let f = from; f <= to; f += step) a.push(path.join(dir, `${run}-${String(f).padStart(6, '0')}.png`)); return a; };
  const font = systemFont('Noto Sans:bold');

  // background: the square's path across a 1280 x 720 view (two bounces), three times the size
  trail(tmp('hello-wide.png'), seq('wide', 198, 396, 6), { scale: 3 });
  magick(tmp('hello-wide.png'), '(', '-size', '3840x2160', 'radial-gradient:white-#c4c4c4', ')', '-compose', 'multiply', '-composite',
    '-quality', 92, path.join(art, 'background.jpg'));

  // logo: Godot's blue over its editor grey
  lettering(path.join(art, 'logo.png'), { text: 'Hello Godot', font, top: '#8cc8ff', bottom: HELLO_BLUE, outline: '#1b2a3d', width: 1600 });

  // cover: the path down a portrait view, the name above it
  trail(tmp('hello-tall.png'), seq('tall', 402, 642, 6), {});
  lettering(tmp('hello-cover-name.png'), { text: 'Hello\nGodot', font, top: '#ffffff', bottom: '#b8dcff', outline: '#1b2a3d', width: 880, spacing: -60 });
  magick(tmp('hello-tall.png'),
    '(', '-size', '1200x900', 'gradient:#2b2b2bE6-#2b2b2b00', ')', '-gravity', 'north', '-composite',
    tmp('hello-cover-name.png'), '-gravity', 'north', '-geometry', '+0+110', '-composite', path.join(art, 'cover.png'));

  // icon: the square, centred, with a short trail behind it
  trail(path.join(art, 'icon.png'), seq('wide', 150, 210, 6), { crop: '256x256+622+412', scale: 2 });

  frames('hello_godot', art, {
    title: 'play-000020.png',
    shots: [
      ['play-000260.png', 'The blue square crossing the screen'],
      ['play-000120.png', 'The square bouncing off the bottom edge'],
      ['play-000440.png', 'The square heading for a corner'],
    ],
  });
}

// ─── Shiny Orbits ────────────────────────────────────────────────────────

function shiny_orbits(art) {
  const dir = path.join(opt.work, 'shiny_orbits');
  const font = systemFont('Noto Sans:bold');
  // the lavender of the scene's ring, over the dark violet of its outline
  const name = { font, top: '#f0dcff', bottom: '#a070ff', outline: '#1c0b3a' };

  magick(path.join(dir, 'wide-000180.png'), '-quality', 92, path.join(art, 'background.jpg'));
  lettering(path.join(art, 'logo.png'), { ...name, text: 'SHINY ORBITS', width: 1600, kerning: 12 });

  lettering(tmp('orbits-cover-name.png'), { ...name, text: 'SHINY\nORBITS', width: 940, kerning: 12, spacing: -50 });
  magick(path.join(dir, 'tall-000240.png'), tmp('orbits-cover-name.png'), '-gravity', 'north', '-geometry', '+0+70', '-composite', path.join(art, 'cover.png'));

  // icon: the ring and the sphere in it
  magick(path.join(dir, 'wide-000180.png'), '-crop', '1100x1100+1370+600', '+repage', '-resize', '512x512', path.join(art, 'icon.png'));

  frames('shiny_orbits', art, {
    title: 'play-000120.png',
    shots: [
      ['play-000360.png', 'Close on the rainbow-rimmed sphere inside its glass ring'],
      ['play-000300.png', 'Orbiting shapes circling the ring over the lit floor'],
      ['play-000660.png', 'The camera pulled back, sparks trailing the orbiters'],
      ['play-000540.png', 'Looking through the ring from below'],
    ],
  });
}

// ─── Warring Lords ───────────────────────────────────────────────────────

function warring_lords(art) {
  const dir = path.join(opt.work, 'warring_lords');
  const key = path.join(dir, 'wide-000500.png'); // 3840 x 2160: a molotov at the red wall, the fireball heading for blue
  const font = systemFont('Lato:black');
  // the gold of the fireball, over the dark of the arena floor
  const name = { font, top: '#fff3b0', bottom: '#f29a1f', outline: '#2a1206' };

  magick(key, '-quality', 92, path.join(art, 'background.jpg'));
  lettering(path.join(art, 'logo.png'), { ...name, text: 'WARRING LORDS', width: 1700, kerning: 10 });

  // cover: the arena turned portrait. The middle of the floor at full size,
  // the four castles at half size along the top and bottom, the fireball
  // enlarged under the name.
  const band = (y) => ['(', key, '-crop', `1200x660+0+${y}`, '+repage', '-resize', '600x330', ')',
    '(', key, '-crop', `1200x660+2640+${y}`, '+repage', '-resize', '600x330', ')', '+append'];
  magick('(', band(0), ')', '(', '-size', '1200x330', 'gradient:white-black', '-level', '0,25%', ')',
    '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', tmp('lords-top.png'));
  magick('(', band(1500), ')', '(', '-size', '1200x330', 'gradient:black-white', '-level', '0,25%', ')',
    '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', tmp('lords-bottom.png'));
  lettering(tmp('lords-cover-name.png'), { ...name, text: 'WARRING\nLORDS', width: 1040, kerning: 10, spacing: -40 });
  magick('(', key, '-crop', '1200x1800+1320+180', '+repage', ')',
    '(', key, '-crop', '700x440+2870+630', '+repage', '-resize', '170%', ')', '-gravity', 'center', '-geometry', '+0+330', '-compose', 'Screen', '-composite',
    '-compose', 'Over',
    tmp('lords-top.png'), '-gravity', 'north', '-geometry', '+0+0', '-composite',
    tmp('lords-bottom.png'), '-gravity', 'south', '-geometry', '+0+0', '-composite',
    tmp('lords-cover-name.png'), '-gravity', 'north', '-geometry', '+0+400', '-composite',
    path.join(art, 'cover.png'));

  // icon: the fireball closing on the blue castle
  magick(key, '-crop', '1200x1200+2560+120', '+repage', '-resize', '512x512', path.join(art, 'icon.png'));

  frames('warring_lords', art, {
    title: 'play-000050.png',
    shots: [
      ['play-001350.png', 'Two fireballs loose while the yellow castle burns'],
      ['play-000950.png', 'A molotov lights up the red wall'],
      ['play-001100.png', 'Bricks blown out of the yellow castle'],
      ['play-001900.png', 'The blue fireball breaks into the blue castle'],
      ['play-002300.png', 'Green deflects a fireball at its own gate'],
    ],
  });
}

// ─── Kenney 3D Platformer ────────────────────────────────────────────────

function kenney_platformer(art) {
  const dir = path.join(opt.work, 'kenney_platformer');
  const font = path.join(ROOT, 'kenney_platformer/project/fonts/lilita_one_regular.ttf'); // the game's HUD font
  // the yellow of the coins and platform rims, over the purple of the islands
  const name = { font, top: '#fff7c2', bottom: '#ffc531', outline: '#3b1f7a' };

  // the captures are wider than needed: the coin counter in the top-left corner is cropped off
  magick(path.join(dir, 'wide-000240.png'), '-crop', '3840x2160+640+0', '+repage', '-quality', 92, path.join(art, 'background.jpg'));
  lettering(path.join(art, 'logo.png'), { ...name, text: 'Kenney 3D Platformer', width: 1800 });

  lettering(tmp('kenney-cover-name.png'), { ...name, text: 'Kenney\n3D Platformer', width: 1080, spacing: -30 });
  magick(path.join(dir, 'tall-000240.png'), '-crop', '1200x1800+200+0', '+repage',
    tmp('kenney-cover-name.png'), '-gravity', 'south', '-geometry', '+0+150', '-composite', path.join(art, 'cover.png'));

  // icon: the character on its island
  magick(path.join(dir, 'wide-000240.png'), '-crop', '760x760+1870+420', '+repage', '-resize', '512x512', path.join(art, 'icon.png'));

  frames('kenney_platformer', art, {
    title: 'play-000020.png',
    shots: [
      ['play-000150.png', 'On the grass island, between a row of coins and a brick block'],
      ['play-000210.png', 'A double jump up into the brick block'],
      ['play-000280.png', 'Leaping from the island to a falling platform'],
      ['play-000330.png', 'Landing on the next platform beside a coin'],
    ],
  });
}

// ─── RoboBlast TPS ───────────────────────────────────────────────────────

function roboblast(art) {
  const dir = path.join(opt.work, 'roboblast');
  const font = path.join(ROOT, 'roboblast/project/demo_page/fonts/Montserrat-Bold.ttf'); // the game's menu font
  // the white and cyan of the robot, over a deep navy
  const name = { font, top: '#ffffff', bottom: '#79e0ff', outline: '#0e2440' };

  // the captures are larger than needed: the weapon icons in the bottom-left corner are cropped off
  magick(path.join(dir, 'wide-000040.png'), '-crop', '3840x2160+640+0', '+repage', '-quality', 92, path.join(art, 'background.jpg'));
  lettering(path.join(art, 'logo.png'), { ...name, text: 'RoboBlast TPS', width: 1700 });

  lettering(tmp('robo-cover-name.png'), { ...name, text: 'RoboBlast\nTPS', width: 1060, spacing: -40 });
  // cover: a portrait slice of the wide capture around the robot (the cart keeps 16:9 at any size, so a tall
  // capture comes back letterboxed), the cliff behind it darkened under the name
  magick(path.join(dir, 'wide-000040.png'), '-crop', '1680x2520+1365+0', '+repage', '-resize', '1200x1800',
    '(', '-size', '1200x760', 'gradient:#0e2440d0-#0e244000', ')', '-gravity', 'north', '-composite',
    tmp('robo-cover-name.png'), '-gravity', 'north', '-geometry', '+0+70', '-composite', path.join(art, 'cover.png'));

  // icon: the robot
  magick(path.join(dir, 'wide-000040.png'), '-crop', '900x900+1755+1040', '+repage', '-resize', '512x512', path.join(art, 'icon.png'));

  frames('roboblast', art, {
    title: 'title-000090.png',
    shots: [
      ['play-000315.png', 'Five coins on the sandy path while a bee bot hovers by the cliff'],
      ['play-000450.png', 'Close behind the robot as a bee bot dives in'],
      ['play-000090.png', 'Face to face with a beetle bot among the pines'],
      ['play-000135.png', 'The beetle bot charging across the clearing'],
      ['play-000540.png', 'A bee bot circling past the tall pine'],
    ],
  });
}

// ─── run ─────────────────────────────────────────────────────────────────

const CARTS = { hello_godot, shiny_orbits, warring_lords, kenney_platformer, roboblast };

for (const cart of wanted.length ? wanted : Object.keys(CARTS)) {
  if (!CARTS[cart]) throw new Error(`unknown cart '${cart}' (one of ${Object.keys(CARTS).join(', ')})`);
  const art = path.join(ROOT, cart, 'art');
  fs.mkdirSync(art, { recursive: true });
  CARTS[cart](art);
  sheet(cart, art);
  console.log(`${cart}: art/ written`);
}
fs.rmSync(TMP, { recursive: true, force: true });
