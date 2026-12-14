<!-- generated from experiment.json -->
# Dots Dots Dots

<img src="animation.webp" width="640" alt="Dots Dots Dots">

I like the magic of economical linework, and this is the same thing with dots.

[Live](https://samjackson.org/experiments/dots-dots-dots/) · [Blog](https://samjackson.org/writing/particles-from-prints/)
<!-- /generated -->

| print | dots |
|---|---|
| <img src="docs/print.webp" width="400" alt="Piranesi's Tempio di Giove Tonante, the museum print"> | <img src="docs/dots.webp" width="400" alt="The same print drawn as halftone dots"> |
| **pointer** | **ink** |
| <img src="docs/pointer.webp" width="400" alt="The dots swirling around the pointer"> | <img src="docs/ink.webp" width="400" alt="Vector Ink lines drawn over the print"> |

```mermaid
flowchart LR
  print[museum print] --> grid[tone grid] --> dots[halftone / stipple dots]
  dots --> pair[pair dots A to B] --> gpu[GPU moves every dot]
  pointer[your pointer] --> gpu
  ink[ink drawing] --> lines[Vector Ink]
  gpu --> screen[screen]
  lines --> screen
```

`stage.js` dots and motion · `vector-layer.js` ink · `plates/` the eight prints · [SOURCES.md](SOURCES.md) credits

## License

Code is [MIT licensed](./LICENSE). Some assets have other terms, see [NOTICE.md](./NOTICE.md).
