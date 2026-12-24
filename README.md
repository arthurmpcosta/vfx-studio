# VFX Studio

**Simple to start. Deep enough to master.**
Democratizing visual effects creation for games.

**English** · [Português (Brasil)](README.pt-BR.md)

![The preset library, with an animated preview of the Awakening Aura preset](docs/evidence/v0.2a/chrome-biblioteca.png)

VFX Studio is an independent editor for 2D particles and visual effects. It runs locally in your browser, needs no account or server, and is not tied to any game engine.

> **Early development.** The MVP (V0.1C) and the starter library (V0.2A) are complete: you can start from a preset, compose, animate, save and export effects as PNG images, frame sequences and spritesheets. There is no direct export to game engines, and the interface is currently in Brazilian Portuguese only.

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
- **A library of 30 original presets**, searchable, all fully editable. See the [starter library](#starter-library) below.
- **Portable projects:** save everything, images included, in one `.vfxproj` file, or as plain JSON.
- **Export:** the current frame, a PNG sequence or a spritesheet, with transparency, any frame rate from 1 to 120 fps and a JSON file with positions, timing and anchors. A live preview shows the result over dark and light backgrounds.
- **Effect recipes:** a documented JSON description of layers, curves and seed, for programmers who want to rebuild the particles in real time. It needs an adapter that draws; none is included. JavaScript programs can [copy the reader and the simulation](docs/interop.md) (guide in Portuguese).
- **Publications:** recipe, editable project and images in one package with identity, revision and hashes, for a program that plays the effect.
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

## Starter library

24 presets in 12 families, added to the six that came with the MVP. Each family has two variations that behave differently, not one effect in two colours.

| Heavy Slash | Crushing Impact | Lightning Strike | Ice Shards |
|---|---|---|---|
| ![Heavy Slash](docs/evidence/v0.2a/animacoes/corte-pesado.webp) | ![Crushing Impact](docs/evidence/v0.2a/animacoes/impacto-esmagador.webp) | ![Lightning Strike](docs/evidence/v0.2a/animacoes/queda-de-raio.webp) | ![Ice Shards](docs/evidence/v0.2a/animacoes/estacas-de-gelo.webp) |

| Inferno Pillar | Cyclone | Ultimate Beam | Power Aura |
|---|---|---|---|
| ![Inferno Pillar](docs/evidence/v0.2a/animacoes/pilar-infernal.webp) | ![Cyclone](docs/evidence/v0.2a/animacoes/ciclone.webp) | ![Ultimate Beam](docs/evidence/v0.2a/animacoes/feixe-supremo.webp) | ![Power Aura](docs/evidence/v0.2a/animacoes/aura-de-poder.webp) |

| Category | Families |
|---|---|
| Strikes (**Golpes**) | Slashes, hits, sparks, shatters |
| Elements (**Elementos**) | Fire, pillars, ice, wind, electricity |
| Energy (**Energia**) | Energy waves, beams, auras |
| **Base** | The six MVP presets |

These animations were exported by the editor itself. The [full gallery](docs/galeria-v0.2a.md) (in Portuguese, with English names) shows all 24 side by side.

- Search by name in English or Portuguese, by kind of effect or by keyword.
- **Abrir preset** opens an independent copy. **Adicionar ao projeto** adds the preset to the effect you already have open.
- Every preset explains how it was built and has named layers, so you can take it apart and learn from it.
- The images are original, drawn by formulas in [`scripts/library-drawings.mjs`](scripts/library-drawings.mjs).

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

1. Open **Biblioteca…** (Library), choose a preset and click **Abrir preset**, or start blank with **Em branco**.
2. Select a layer (**Camadas**) to see its settings on the right, or add one with **+ Emissor**, **+ Halo** or **+ Sprite…** (choose a PNG).
3. In **Básico** (Basic), change colour, speed, lifetime or size and watch the effect update as it plays.
4. Drag the bars on the timeline to decide when each layer starts and ends.
5. Open **Avançado** (Advanced) for curves, trails, rotation and transforms.
6. Pin the current state with **Fixar atual como B**, keep editing, and compare both versions.
7. Save the editable project with **Salvar** and reopen it any time with **Abrir…**.
8. Click **Exportar…** (Export), choose the current frame, a sequence, a spritesheet, a recipe or a publication, check the preview and export.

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
| `src/interop` | Contract with other programs: recipe reader, manifest and conformance |
| `src/presets` | Original presets |
| `src/persistence` | Project packages, JSON and file access |
| `src/renderer` | PixiJS / WebGL drawing |
| `src/export` | Frames, sheets, metadata, recipes, publications and PNG encoding |
| `src/editor` | Commands, history, playback and interface |

Detailed documents are in [`docs/`](docs/), in Portuguese, including the [file formats](docs/formats/).

## Roadmap

| Version | Goal | Status |
|---|---|---|
| V0.1A | Deterministic simulation, WebGL preview, editable presets, JSON projects | Done |
| V0.1B | Layer composition, sprites, curves, trails, timeline, A/B comparison | Done |
| V0.1C | Project packages, PNG and spritesheet export, effect recipes | Done |
| V0.2A | Starter library: 24 presets, search and gallery | Done |
| P01.A | Contract for other programs to play the effects | Awaiting approval |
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
- Most presets glow with additive blending and lose contrast over light backgrounds.
- Preset names, descriptions and construction notes are in Portuguese; the English name appears next to it.
- The interface needs a window at least 960 px wide.

## Contributing

Bug reports, ideas and feedback from artists are welcome in [Issues](https://github.com/arthurmpcosta/vfx-studio/issues), in English or Portuguese. Please open an issue before writing code: the project moves in small reviewed stages.

Contributions are accepted under the MIT licence, and everything you send must be your own work. [CONTRIBUTING.md](CONTRIBUTING.md) has the details.

## License

The software is released under the [MIT License](LICENSE).

**Your effects are yours.** The project claims no rights over what you create or export, and asks for no credit, even when you start from the included presets and their images.

Third-party material keeps its own licence: images you import remain subject to their authors' terms, and the packages used by the editor are listed in [THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).
