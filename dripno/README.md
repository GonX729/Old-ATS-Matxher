# DRIPNO

A scroll-driven 3D film and working shop for DRIPNO. Next.js App Router, TypeScript, Tailwind CSS, React Three Fiber, GSAP ScrollTrigger, Lenis.

## Run it

Needs Node 20.9 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. For production, `npm run build` then `npm start`.

Test against a running server (`npx playwright-core install chromium` once if you have no browser for it, or set `CHROME_PATH`):

```bash
npm run test:e2e
```

## Before launch

| What | Where |
| --- | --- |
| **Prices, sizes and stock are samples.** Replace them, then set `SAMPLE_COMMERCE_DATA` to `false` to drop the notices. | `src/data/products.ts` |
| **No payment is connected.** The order form validates and produces a summary; it sends nothing. Connect your provider in `submit`. | `src/components/shop/CheckoutSheet.tsx` |
| **Construction is illustrative.** Cushioning, insole and tread were modelled from the launch artwork, not factory drawings. The interface says so. | `src/data/components.ts` |

## The film

Scroll length is `.film { height }` in `src/app/globals.css`. Everything else is a fraction of it.

| Scroll | Scene |
| --- | --- |
| 0 to 18% | Arrival: the figure, AFTER HOURS, push in to the shoe |
| 18 to 36% | Footwear: studio orbit, VECTOR, macro |
| 36 to 66% | Deconstruction: seven parts, annotations, part focus, reassembly |
| 66 to 82% | Apparel: red suede cuts to the red sleeve patch, then the jacket |
| 82 to 100% | Collection, then the shop |

- `src/animations/shots.ts` is the camera shot list: target, orbit, lens, roll, focus and depth of field per key, with separate portrait values under `m`.
- `src/animations/timeline.ts` is the GSAP timeline: light set-ups (`LOOKS`), headline cues, the exploded view and scene swaps.
- `src/animations/film.ts` is the plain object GSAP writes and the render loop reads.
- `src/components/film/` holds the set, figure, sneaker, lights, lens and annotations.

Headlines are real letter meshes standing in the set (`Word.tsx`), so they catch light and are hidden by what stands in front.

## Performance and access

- Two model tiers, chosen by device. Force one with `?q=high` or `?q=low`.
- Meshopt-compressed GLB, WebP textures, adaptive pixel ratio, shaders compiled before the first frame. Rendering stops once the shop covers the stage.
- Reduced motion, missing WebGL 2 or a lost GPU context shows the same story as stills. Preview it with `?stills`.

## Rebuilding the 3D assets

Only needed to change the models. The sneaker is parametric, the outfit is cloth-simulated, the textures are generated; there are no third-party assets apart from the fonts (Anton, DM Sans and Courgette, all SIL OFL).

```bash
pip install bpy numpy scipy scikit-image shapely pillow fonttools brotli
```

| Script in `assets-src/` | Makes |
| --- | --- |
| `textures.py <out> <courgette.ttf> <png-dir>` | material textures and decals |
| `blender/garments.py jacket\|pants <cache>.npz` | draped cloth |
| `blender/export.py sneaker\|figure\|type <out.glb> <cache-dir or anton.ttf>` | raw GLB with baked ambient occlusion |
| `compress.mjs <raw-dir> public/models` | shipped models, both tiers |
| `blender/products.py <shot> <out.png> <png-dir> <cache-dir>` | shop photography |

`node tests/shoot.mjs <out> 1920x1080 high 0,0.2,0.44` captures film frames, which is how `public/stills` was made (`PLAIN=1` hides the interface).
