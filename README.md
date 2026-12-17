# wasmcart-godot-examples

Example carts for [wasmcart-godot](https://github.com/wasmcart/wasmcart-godot)
— Godot 4 games running as [wasmcart](https://github.com/wasmcart/wasmcart)
cartridges. [Download the five playable carts](https://github.com/wasmcart/wasmcart-godot-examples/releases/latest).

```bash
npx wasmcart roboblast/roboblast.wasc
```

## The examples

| Example | Resolution | What it shows |
|---|---|---|
| [`roboblast`](roboblast) | 1920x1080 | a 3D action game: third-person controller, enemies, terrain, foliage |
| [`kenney_platformer`](kenney_platformer) | 1280x720 | 3D platformer — Kenney's starter kit, unmodified |
| [`shiny_orbits`](shiny_orbits) | 640x480 | 3D scene: reflective floor, lit geometry, orbiting bodies |
| [`warring_lords`](warring_lords) | 640x360 | four-player castle-defence arcade game, gamepad-driven |
| [`hello_godot`](hello_godot) | 640x480 | hold the indicated button to boost |

## Renderer and WebGPU support

Each of the five v0.3.0 carts uses Godot’s **Compatibility** renderer
(GLES3 on native hosts, WebGL 2 in browsers). **WebGPU rendering is
unavailable in this release.** A host that supports both APIs runs these
carts through GL. A WebGPU-only host cannot run them.

The [runtime](https://github.com/wasmcart/wasmcart-godot/blob/v0.3.0/platform/wasmcart/wasmcart_main.cpp)
requests `opengl3` and reports `gpu_api = 1`. A WebGPU cart would need
a renderer that calls wasmcart’s WebGPU imports and reports `gpu_api = 2`.
Changing a launcher setting or repacking the same runtime cannot switch APIs.

## Building a cart

Each example has a `pack.sh` that builds its `.pck` and packs a `.wasc`:

```bash
export GODOT_EDITOR=/path/to/godot-4.8
bash roboblast/prepare.sh
bash roboblast/pack.sh
```

Run `prepare.sh` for RoboBlast and Kenney Platformer after upgrading the editor or changing assets. The other examples pack directly.

Each script expects a built runtime in a sibling
[wasmcart-godot](https://github.com/wasmcart/wasmcart-godot) checkout and the
packer in a sibling [wasmcart](https://github.com/wasmcart/wasmcart) checkout.
Point elsewhere with environment variables:

```bash
GODOT_WASMCART=/path/to/wasmcart-godot bash roboblast/pack.sh
WASMCART_REPO=/path/to/wasmcart bash roboblast/pack.sh
```

Each script names the cart's title, description and author at its top, and
packs the example's `art/` directory (icon, cover, screenshots) when there is
one. After a pack, wasmcart-pack lists what the cart still lacks.

Alternatively, set `GODOT_WASM` to the absolute path of the released
[godot.wasm](https://github.com/wasmcart/wasmcart-godot/releases/download/v0.3.0/godot.wasm).
Use a current ABI v4 host with action imports. To import, test and package
the whole collection, run `bash tools/build-all.sh` with the editor and
runtime configured as above.

## Optional controller prompts

[Hello Godot](hello_godot/make_pck.mjs) shows how to display the position
of a face button and use the same action for a speed boost. Copy
[the helper](addons/wasmcart/prompt.gd) if useful. See the
[API and fallback behavior](https://github.com/wasmcart/wasmcart-godot#optional-controller-prompts).
Games can keep using raw input and their existing text.

![Hello Godot showing the south face button and Hold to boost](hello_godot/art/screenshot-1.png)

## make_pck.mjs

A pure-JS Godot 4.8 `.pck` builder. It walks a project directory and packs
it, so **no Godot editor is needed** to produce a cart from a project that is
already authored:

```bash
node make_pck.mjs my_project/ game.pck --patch-renderer
```

`--patch-renderer` rewrites `project.godot` from Forward+ to
`gl_compatibility`, which is what a cart needs — Forward+ and Mobile are
Vulkan renderers and a cart has no path to Vulkan.

## Making your own

1. Author in Godot 4.8 with **Rendering > Renderer** set to **Compatibility**.
2. Build a `.pck`, either by exporting from the editor or with `make_pck.mjs`.
3. Make the cart's art in an `art/` directory outside the project: an
   `icon.png` (square, 512 x 512), a `cover.png` (portrait 2:3, 600 x 900 or
   more, with the game's name on it) and three to six `screenshot-N.png` of
   real play. A cart carries its own pictures, and without them it is a blank
   tile in every launcher. Sizes and the rest of the set are in wasmcart's
   [art guide](https://github.com/wasmcart/wasmcart/blob/main/docs/art.md).
4. Pack it, with the art, the words a launcher shows and the viewport size
   your project uses, then check it:

```bash
npx wasmcart pack --wasm godot.wasm --assets assets --art art/ \
  --name my-game --title "My Game" --description "What the game is, in a sentence." \
  --author "Your Name" --width 1280 --height 720 -o my-game.wasc
npx wasmcart check my-game.wasc     # lists what the cart still lacks
```

`assets` holds the one file `game.pck`. Take the screenshots from the cart
itself (`npx wasmcart my-game.wasc --frames 600 --shot art/screenshot-1.png`)
and pack again. [AGENTS.md](AGENTS.md) is the whole loop as a checklist, for
an agent making a cart.

Design for **gamepad**: d-pad, face buttons and sticks. Godot's `Input` reads
the host pad directly, and on a desktop the keyboard maps onto pad 1 so you
can test without a controller.

## Credits and licensing

Every example is freely redistributable.

| Example | Source | License |
|---|---|---|
| `roboblast` | [GDQuest 3D third-person controller](https://github.com/gdquest-demos/godot-4-3d-third-person-controller) | code MIT, art CC-BY 4.0 — *"Additional assets CC-By 4.0 [GDQuest](https://www.gdquest.com/)"* |
| `kenney_platformer` | [Kenney Starter Kit 3D Platformer](https://github.com/KenneyNL/Starter-Kit-3D-Platformer) | MIT, © 2023 Kenney |
| `warring_lords`, `shiny_orbits`, `hello_godot` | written for this repo | MIT |

Godot itself is MIT, © Juan Linietsky, Ariel Manzur and contributors.

This repository is [MIT](LICENSE). The vendored upstream terms, including
roboblast's CC BY 4.0 art and the attribution it requires, are in
[THIRD-PARTY.md](THIRD-PARTY.md).
