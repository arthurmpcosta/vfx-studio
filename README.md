# VFX Studio

**Simple to start. Deep enough to master.**
Democratizing visual effects creation for games.

**English** · [Português (Brasil)](README.pt-BR.md)

![VFX Studio with the six-layer Plasma Reactor preset](docs/evidence/v0.1b/chrome-reator-de-plasma.png)

VFX Studio is an independent editor for 2D particles and visual effects. It runs locally in your browser, needs no account or server, and is not tied to any game engine.

> **Early development (V0.1B, under review).** You can compose, animate, save and reopen effects. The editor cannot export images or spritesheets yet, and its interface is currently in Brazilian Portuguese only.

## Why

Good game effects usually demand either an engine-specific tool or years of practice. We want a beginner to get a meaningful effect in minutes, without putting a ceiling on what an experienced artist can build. Simple controls come first, and the deeper ones stay one step away.

It is meant for:

- solo developers and small teams who need effects without a dedicated VFX artist;
- pixel artists and 2D artists who want to add motion and energy to their work;
- students and hobbyists learning how effects are put together;
- experienced VFX artists who want a light, engine-independent sketchpad.

## What works today

- **Layers:** up to 16 per project. Add, rename, duplicate, reorder, hide and remove particle emitters, halos and sprites, each with its own position, rotation, scale and blending (normal or additive).
- **Your own images:** import PNG files, slice a sheet into frames, and use them as sprites or as particles, with crisp or smooth scaling. Images are stored inside the project file.
- **Change over life:** size and opacity curves and colour ramps with up to eight points.
- **Trails:** length, persistence, opacity, thickness, taper and fade.
- **Timeline:** drag layers to change when they start and how long they last, scrub, or step frame by frame. The same seed always gives the same result.
- **A/B comparison:** pin a version, or open another file, and switch between both at the same instant.
- **Six original presets**, all fully editable, plus a blank start.
- **Safe editing:** undo and redo, unsaved-changes warnings, and invalid files refused without touching your open project. V0.1A projects still open.

| Animated pixel art and its frames | Trails |
|---|---|
| ![Arcane Flame preset with its sheet sliced into eight frames](docs/evidence/v0.1b/chrome-chama-arcana-frames.png) | ![Directional Sparks preset with the trail settings](docs/evidence/v0.1b/chrome-faiscas-direcionais-rastro.png) |

| Curves over particle life | A/B comparison |
|---|---|
| ![Energy Explosion preset with size and opacity curves](docs/evidence/v0.1b/chrome-explosao-energetica.png) | ![Preview showing the pinned reference B](docs/evidence/v0.1b/chrome-comparacao-b.png) |

## Install and run

You need [Node.js](https://nodejs.org) 22.12 or later, and Chrome or Edge with graphics acceleration.

```sh
git clone https://github.com/arthurmpcosta/vfx-studio.git
cd vfx-studio
npm ci
npm run dev
```

Then open http://127.0.0.1:5176.

## Basic workflow

1. Pick a preset on the left, or start blank with **Em branco**.
2. Select a layer (**Camadas**) to see its settings on the right, or add one with **+ Emissor**, **+ Halo** or **+ Sprite…** (choose a PNG).
3. In **Básico** (Basic), change colour, speed, lifetime or size and watch the effect update as it plays.
4. Drag the bars on the timeline to decide when each layer starts and ends.
5. Open **Avançado** (Advanced) for curves, trails, rotation and transforms.
6. Pin the current state with **Fixar atual como B**, keep editing, and compare both versions.
7. Save with **Salvar JSON** and reopen the file any time with **Abrir JSON…**.

Space plays and pauses, B switches A/B, Ctrl+Z undoes, Ctrl+S saves.

## How it is built

TypeScript, React, [PixiJS 8](https://pixijs.com) on WebGL, and Vite. Tests use Vitest and Playwright.

```text
Editor (React) → commands and undo → validated project → deterministic simulation (120 Hz)
                                                                   ↓ snapshots
                                                          PixiJS / WebGL preview
```

The project model and the simulation are plain TypeScript, with no dependency on React, PixiJS or the browser. The renderer only draws what the simulation reports.

| Folder | Contents |
|---|---|
| `src/model` | Project format, limits and validation |
| `src/core` | Deterministic simulation |
| `src/presets` | Original presets |
| `src/persistence` | JSON and file access |
| `src/renderer` | PixiJS / WebGL drawing |
| `src/editor` | Commands, history, playback and interface |

Detailed documents are in [`docs/`](docs/), in Portuguese.

## Roadmap

| Version | Goal | Status |
|---|---|---|
| V0.1A | Deterministic simulation, WebGL preview, editable presets, JSON projects | Done |
| V0.1B | Layer composition, sprites, curves, trails, timeline, A/B comparison | Implemented, under review |
| V0.1C | Project packages, PNG and spritesheet export, effect recipes | Planned |
| V0.2+ | General keyframes, masks, sub-emitters, shaders, engine adapters | Being explored |

## Current limitations

- No image, spritesheet or engine export yet: effects can only be saved as editable projects.
- An animation comes from a single PNG sheet with a regular grid. Separate files are not combined into a sequence.
- A/B shows one version at a time, not side by side, and the reference is lost when the page is reloaded.
- Layers are reordered with buttons, and the preview cannot be panned.
- With smooth scaling, neighbouring frames may bleed into each other at the edges.
- Tested only on Windows, in Chrome and Edge, on one machine with a dedicated GPU. Firefox, Safari and integrated GPUs are untested.
- The interface needs a window at least 960 px wide.

## Contributing

Bug reports, ideas and feedback from artists are welcome in [Issues](https://github.com/arthurmpcosta/vfx-studio/issues), in English or Portuguese. Please open an issue before writing code: the project moves in small reviewed stages, and there is no licence yet (see below).

Before proposing a change, run `npm run validate`. Browser tests run without opening windows, using temporary profiles. Never include assets taken from commercial games.

## License

**No licence has been chosen yet.** The code is public to read, but until a licence is published no permission to reuse, modify or redistribute it is granted. Third-party packages keep their own licences.
