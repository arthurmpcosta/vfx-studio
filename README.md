# VFX Studio

**Simple to start. Deep enough to master.**
Democratizing visual effects creation for games.

**English** · [Português (Brasil)](README.pt-BR.md)

![VFX Studio playing the Plasma preset](docs/evidence/chrome-plasma.png)

VFX Studio is an independent editor for 2D particles and visual effects. It runs locally in your browser, needs no account or server, and is not tied to any game engine.

> **Early development (V0.1A).** The foundation works and has been reviewed. The editor cannot export images or spritesheets yet, and its interface is currently in Brazilian Portuguese only.

## Why

Good game effects usually demand either an engine-specific tool or years of practice. We want a beginner to get a meaningful effect in minutes, without putting a ceiling on what an experienced artist can build. Simple controls come first, and the deeper ones stay one step away.

It is meant for:

- solo developers and small teams who need effects without a dedicated VFX artist;
- pixel artists and 2D artists who want to add motion and energy to their work;
- students and hobbyists learning how effects are put together;
- experienced VFX artists who want a light, engine-independent sketchpad.

## What works today

- Two original presets, Plasma and Impact, with every layer editable.
- Particle emitters (continuous or burst), six procedural shapes and glowing halos.
- Normal and additive blending.
- Play, pause, restart and frame-by-frame stepping. The same seed always gives the same result.
- Basic, Advanced and Project settings, with undo, redo and unsaved-changes warnings.
- Save and open projects as JSON. Invalid files are refused without touching your open project.
- Preview zoom from 25% to 800%, with crisp or smoothed pixels.

| Impact preset | 300% zoom, crisp pixels |
|---|---|
| ![Impact preset](docs/evidence/chrome-impacto-117ms.png) | ![Plasma at 300% zoom](docs/evidence/chrome-plasma-zoom-300-nearest.png) |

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

1. Pick a preset on the left.
2. Select a layer (**Camadas**) to see its settings on the right.
3. Change colour, speed, lifetime or size and watch the effect update as it plays.
4. Open **Avançado** (Advanced) for direction, acceleration and variation.
5. Save with **Salvar JSON** and reopen the file any time with **Abrir JSON…**.

Space plays and pauses, Ctrl+Z undoes, Ctrl+S saves.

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
| V0.1B | Layer composition, sprites, curves, trails, timeline, A/B comparison | In development |
| V0.1C | Project packages, PNG and spritesheet export, effect recipes | Planned |
| V0.2+ | General keyframes, masks, sub-emitters, shaders, engine adapters | Being explored |

## Current limitations

- Layers can be edited but not added, removed, duplicated, reordered or hidden.
- No image import, curves, timeline scrubbing or image export.
- Tested only on Windows, in Chrome and Edge, on one machine with a dedicated GPU. Firefox, Safari and integrated GPUs are untested.
- The interface needs a window at least 960 px wide.

## Contributing

Bug reports, ideas and feedback from artists are welcome in [Issues](https://github.com/arthurmpcosta/vfx-studio/issues), in English or Portuguese. Please open an issue before writing code: the project moves in small reviewed stages, and there is no licence yet (see below).

Before proposing a change, run `npm run validate`. Browser tests run without opening windows, using temporary profiles. Never include assets taken from commercial games.

## License

**No licence has been chosen yet.** The code is public to read, but until a licence is published no permission to reuse, modify or redistribute it is granted. Third-party packages keep their own licences.
