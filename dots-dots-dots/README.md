<!-- generated from experiment.json -->
# Dots Dots Dots

<img src="animation.webp" width="640" alt="Dots Dots Dots">

Eight public-domain drawings and prints of ruins, rendered as interactive halftone dots. Move the pointer to disturb the dots, switch between artworks, or add your own photograph.

| Status | Version | Date | Public |
|---|---|---|---|
| published | 0.3.0 | 2026-12-13 | yes |

[Live](https://samjackson.org/experiments/dots-dots-dots/) · [Code](./) · [Blog](https://samjackson.org/writing/particles-from-prints/)
<!-- /generated -->

Eight public-domain drawings and prints of ruins, drawn as halftone dots. The dots fly from one artwork to the next and react to the pointer. Credits and museum records for each artwork are in [SOURCES.md](./SOURCES.md).

- Run locally: `python3 -m http.server` in this folder, open `/`. No build step, no dependencies.
- Keys: `→` / `Space` next plate, `←` previous, `K` controls, `1` halftone, `2` vector ink, `3` source.
- Next/previous cycle through the artworks whose shape matches the window (landscape or portrait); the list in the controls shows all eight.
- Pointer: Magnet, Repel, Orbital halo or Swirl (Controls → Pointer). Hold the button down for a stronger field.
- Your photo: Controls → "Your photo…", or drop an image on the page. It is converted in the browser and added to the list for this tab only (no vector ink for it).
- URL options: `?plate=<id>` · `?pointer=magnet|repel|halo|swirl` · `?surface=dark` · `?edges=full` · `?pitch=2|2.5|3|4` · `?entry=drop|storm|vortex|scatter|fountain|weave` (or `0` for no entrance) · `?shift=silk|cascade|gust|vortex|ripple|burst` · `?mode=vec|src` · `?auto=1` · `?k=1` · `?debug=1` (log WebGL setup errors)

## How it works

1. Each artwork is a ~260 px darkness grid, turned into halftone dots with weathered scroll edges.
2. WebGL2 transform feedback updates the particles when available: entrances, transitions between artworks and the pointer fields. A Canvas 2D implementation provides a fallback.
3. Vector Ink uses line drawings generated from the museum images with Qwen-Image-Edit-2511, then traced into filled polygons. The browser animates those polygons. The model does not run in the browser.

## Data files

| | |
|---|---|
| `index.html` | the page, with the artwork list as JSON (title, artist, date, museum, rights, record URL) |
| `plates/<id>.t.js` | `__HV_TONE(id, {w, h, b64})`: a darkness grid, one byte per cell (0 light, 255 dark), base64 |
| `plates/<id>.vec.js` | `__HV_VEC(id, {w, h, shapes})`: traced ink shapes, each `[role, darkness, width hint, centre path, rings]` with delta-encoded coordinates |
| `plates/<id>.src.webp` | the museum image, used by Source mode and as a fallback for the tone grid |

## License

Code is [MIT licensed](./LICENSE). Some assets have other terms, see [NOTICE.md](./NOTICE.md).
