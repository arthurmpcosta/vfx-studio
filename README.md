# VFX Studio

**Simple to start. Deep enough to master.**
Democratizing visual effects creation for games.

**English** · [Português (Brasil)](README.pt-BR.md)

![VFX Studio with the six-layer Plasma Reactor preset](docs/evidence/v0.1c/chrome-reator-de-plasma.png)

VFX Studio is an independent editor for 2D particles and visual effects. It runs locally in your browser, needs no account or server, and is not tied to any game engine.

> **Early development (V0.1C, under review).** You can compose, animate, save and export effects as PNG images, frame sequences and spritesheets. There is no direct export to game engines, and the interface is currently in Brazilian Portuguese only.

## Why

Making visual effects should not depend on budget, on one engine or on years of training. VFX Studio is free and open source, and the effects you make with it are yours.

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
- **Portable projects:** save everything, images included, in one `.vfxproj` file, or as plain JSON.
- **Export:** the current frame, a PNG sequence or a spritesheet, with transparency, any frame rate from 1 to 120 fps and a JSON file with positions, timing and anchors. A live preview shows the result over dark and light backgrounds.
- **Effect recipes:** a documented JSON description of layers, curves and seed, for programmers who want to rebuild the particles in real time. It needs an adapter; none is included.
- **Safe editing:** undo and redo, unsaved-changes warnings, and invalid files refused without touching your open project. Projects from earlier versions still open.

| Animated pixel art and its frames | Trails |
|---|---|
| ![Arcane Flame preset with its sheet sliced into eight frames](docs/evidence/v0.1c/chrome-chama-arcana-frames.png) | ![Directional Sparks preset with the trail settings](docs/evidence/v0.1c/chrome-faiscas-direcionais-rastro.png) |

| Curves over particle life | A/B comparison |
|---|---|
| ![Energy Explosion preset with size and opacity curves](docs/evidence/v0.1c/chrome-explosao-energetica.png) | ![Preview showing the pinned reference B](docs/evidence/v0.1c/chrome-comparacao-b.png) |

| Spritesheet export |
|---|
| ![Export dialog with the frame preview, sheet settings and size estimates](docs/evidence/v0.1c/chrome-exportar-spritesheet.png) |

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
7. Save the editable project with **Salvar** and reopen it any time with **Abrir…**.
8. Click **Exportar…** (Export), choose the current frame, a sequence, a spritesheet or a recipe, check the preview and export.

Space plays and pauses, B switches A/B, Ctrl+Z undoes, Ctrl+S saves.

Images with additive glow need care over light backgrounds. The [export guide](docs/guia-exportacao.md) (in Portuguese) explains how to draw them, with measurements, and [`examples/`](examples/) has a real file of each kind.

## How it is built

TypeScript, React, [PixiJS 8](https://pixijs.com) on WebGL, and Vite. Tests use Vitest and Playwright.

```text
Editor (React) → commands and undo → validated project → deterministic simulation (120 Hz)
                                                                   ↓ snapshots
                                                    PixiJS / WebGL scene → preview
                                                                         → PNG, sequence, spritesheet
```

The project model and the simulation are plain TypeScript, with no dependency on React, PixiJS or the browser. The renderer only draws what the simulation reports, and the preview and the exports share the same scene.

| Folder | Contents |
|---|---|
| `src/model` | Project format, limits and validation |
| `src/core` | Deterministic simulation |
| `src/presets` | Original presets |
| `src/persistence` | Project packages, JSON and file access |
| `src/renderer` | PixiJS / WebGL drawing |
| `src/export` | Frames, sheets, metadata, recipes and PNG encoding |
| `src/editor` | Commands, history, playback and interface |

Detailed documents are in [`docs/`](docs/), in Portuguese, including the [file formats](docs/formats/).

## Roadmap

| Version | Goal | Status |
|---|---|---|
| V0.1A | Deterministic simulation, WebGL preview, editable presets, JSON projects | Done |
| V0.1B | Layer composition, sprites, curves, trails, timeline, A/B comparison | Done |
| V0.1C | Project packages, PNG and spritesheet export, effect recipes | Implemented, under review |
| V0.2+ | General keyframes, masks, sub-emitters, shaders, engine adapters | Being explored |

## Current limitations

- No direct export to game engines, GIF or video. Spritesheets have not been tested inside specific engines.
- A PNG cannot fully represent effects that mix normal and additive layers: over light backgrounds they look different from the preview.
- Continuous effects start empty, so a looping export may show a seam.
- Enlarged exports scale the finished image; they do not add detail.
- `.vfxproj` files do not open in V0.1B or earlier. Plain JSON opens in V0.1B.
- An animation comes from a single PNG sheet with a regular grid. Separate files are not combined into a sequence.
- A/B shows one version at a time, not side by side, and the reference is lost when the page is reloaded.
- Layers are reordered with buttons, and the preview cannot be panned.
- With smooth scaling, neighbouring frames may bleed into each other at the edges.
- Tested only on Windows, in Chrome and Edge, on one machine with a dedicated GPU. Firefox, Safari and integrated GPUs are untested.
- The interface needs a window at least 960 px wide.

## Contributing

Bug reports, ideas and feedback from artists are welcome in [Issues](https://github.com/arthurmpcosta/vfx-studio/issues), in English or Portuguese. Please open an issue before writing code: the project moves in small reviewed stages. Contributions are accepted under the MIT licence.

Before proposing a change, run `npm run validate`. Browser tests run without opening windows, using temporary profiles. Never include assets taken from commercial games.

## License

The software is released under the [MIT License](LICENSE).

**Your effects are yours.** The project claims no rights over what you create or export, and asks for no credit, even when you start from the included presets and their images.

Third-party material keeps its own licence: images you import remain subject to their authors' terms, and the packages used by the editor are listed in [THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).
