# TYPOGRAPHS — Sketch to TrueType Foundry

**TYPOGRAPHS** is a local browser-based typography studio that takes a sketch of a **single letter** or a **full alphabet sheet** (image upload or drawn directly on canvas), extracts its typographic DNA, constructs a complete 95-character typography system with real-time parametric sliders, and compiles it into a **real, installable TrueType (`.ttf`) font**.

Everything runs locally in your browser with zero backend required.

---

## Features

- **Two Sketch Input Modes**
  - **Single Letter Seed**: Upload an image of a single sketched letter (or draw one in the built-in calligraphy/marker **Draw Pad**). Typographs analyzes its stroke weight, contrast, slant, width proportion, serif flare, tension, and organic roughness, then synthesizes a cohesive full alphabet (`A–Z`, `a–z`, `0–9`, punctuation).
  - **Alphabet Sheet**: Upload a photo or scan of multiple sketched letters. Automatic connected-component segmentation detects each glyph, sorts them in reading order, traces every sketched character into clean vector outlines, and synthesizes any missing characters in the matching style.
- **17 Real-Time Construction Sliders**
  - **Proportions & Metrics**: Stem Weight, Width/Proportion, Cap Height, x-Height Ratio, Crossbar/Waist Shift.
  - **Calligraphic Stroke**: Stroke Contrast, Pen Nib Angle, Italic Slant, Squircle Tension ($n$).
  - **Serifs & Optical Details**: Serif Length, Serif Bracket Flare (slab to calligraphic), Terminal Roundness, Ink Traps, Optical Overshoot.
  - **Organic & Spacing**: Deterministic Hand-Inked Wobble, Letter Spacing/Tracking, Bézier Curve Fit.
- **Three Studio Views**
  - **Construction Blueprint**: Inspect any glyph with toggleable metric guides (`ASC`, `CAP`, `X-H`, `BASELINE`, `DESC`, sidebearings), live calligraphic pen-nib indicator, parametric skeleton, **actual compiled TrueType nodes** (parsed live via `opentype.js`), and original sketch ghost overlay.
  - **Live Specimen**: Interactive headline, paragraph, optical size waterfall, and full character set rendered directly using the **real compiled `.ttf` binary** injected via the browser's `FontFace` API.
  - **Glyph Matrix**: Overview of all 94 visible glyphs with `TRACE` vs. parametric indicators, advance widths, and one-click bulk switching.
- **Real `.ttf` & CSS Export**
  - Compiles a spec-compliant SFNT TrueType binary (`glyf`, `loca`, `head`, `hhea`, `hmtx`, `maxp`, `OS/2`, `cmap`, `name`, `post`, plus optical `<hkern>` kerning pairs) ready to install in macOS Font Book, Windows Fonts, or Linux.
  - Includes a one-click `@font-face` CSS stylesheet export.

---

## How It Works

```
Uploaded Image / Draw Pad
  │
  ▼
[1] Sketch Analyzer (src/engine/sketchAnalyzer.ts)
    • Auto light/dark background detection + Otsu thresholding + denoise
    • 8-connected component segmentation & row-ordered sorting
    • Exact 2D Euclidean Distance Transform + Sobel gradients → Typographic DNA
    • Raster-to-vector tracing via imagetracerjs + boolean counter extraction
  │
  ▼
[2] Parametric Construction Engine (src/engine/geometry.ts & glyphDefinitions.ts)
    • 95-glyph skeleton system with superellipse bowls & directional calligraphic nib expansion
    • Bracketed/slab serif generation & acute-vertex ink-trap wedges
    • Boolean union/difference & TrueType winding normalization via polygon-clipping
    • Corner-preserving cubic Bézier fitting via fit-curve
  │
  ▼
[3] TrueType Compiler & Verifier (src/engine/fontCompiler.ts)
    • Assembles 1000 UPM SVG Font XML + optical kerning pairs
    • Compiles real TrueType binary (.ttf) via svg2ttf
    • Parses & validates SFNT tables and quadratic nodes via opentype.js
    • Injects live binary into document.fonts via browser FontFace API
```

---

## Tech Stack & Libraries

- **Runtime & Package Manager**: [Bun](https://bun.sh/)
- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons
- **Vectorization & Geometry**:
  - [`imagetracerjs`](https://www.npmjs.com/package/imagetracerjs) — raster sketch to vector path tracing
  - [`polygon-clipping`](https://www.npmjs.com/package/polygon-clipping) — 2D boolean union/difference and contour winding cleanup
  - [`fit-curve`](https://www.npmjs.com/package/fit-curve) — Philip Schneider cubic Bézier curve fitting
- **Font Compilation & Inspection**:
  - [`svg2ttf`](https://www.npmjs.com/package/svg2ttf) — compiles SVG font outlines into installable `.ttf` binaries
  - [`opentype.js`](https://www.npmjs.com/package/opentype.js) — parses and verifies compiled `.ttf` tables and quadratic control nodes

---

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) (`>= 1.1`)

### Installation & Running Locally

```bash
# Install dependencies
bun install

# Start the local development server
bun run dev
```

Open **http://localhost:5173** in your browser. The app loads with a built-in sample sketch so you can explore the sliders, live specimen, and `.ttf` export immediately—or drop in your own sketch image.

### Available Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start the Vite development server |
| `bun run build` | Run TypeScript typechecking (`tsc --noEmit`) and build production assets |
| `bun run preview` | Preview the production build locally |
| `bun test` | Run unit tests (verifies TrueType compilation, SFNT tables, and geometry edge cases) |

---

## Project Structure

```
src/
├── components/
│   ├── HeaderBar.tsx           # Top studio bar, tab navigation, TTF status & download
│   ├── SketchPanel.tsx         # Upload dropzone, mode switcher, trace cleanup, DNA card, presets
│   ├── SketchPadModal.tsx      # Interactive calligraphy/marker drawing canvas
│   ├── ConstructionCanvas.tsx  # Interactive glyph blueprint with guides, skeleton & TTF nodes
│   ├── TypeTester.tsx          # Live editable specimen rendered via FontFace API
│   ├── GlyphGrid.tsx           # Full 95-glyph matrix overview
│   └── SliderPanel.tsx         # Real-time construction sliders, archetypes, metadata & export
├── engine/
│   ├── sketchAnalyzer.ts       # Thresholding, EDT/Sobel DNA extraction, segmentation & tracing
│   ├── geometry.ts             # Calligraphic stroke expansion, superellipses, serifs, boolean ops
│   ├── glyphDefinitions.ts     # Parametric skeleton recipes for all 95 printable ASCII glyphs
│   ├── fontCompiler.ts         # svg2ttf compilation, opentype.js verification & FontFace loader
│   ├── sampleSketches.ts       # Built-in procedural sample sketches (single letters & A–Z sheet)
│   └── fontCompiler.test.ts    # Bun unit tests for geometry & TrueType binary compilation
└── types/
    ├── typography.ts           # Shared TypeScript interfaces and defaults
    └── declarations.d.ts       # Module declarations for untyped geometry/tracing libraries
```

---

## License

MIT
