<h1 align="center">Graficador 3D</h1>

<p align="center">
  Plot any function z = f(x, y) in 3D in the browser: rotate it, zoom in, change the range and colours, and animate it over time.<br>
  <a href="https://darkatov.github.io/plot3d/"><strong>Live demo »</strong></a>
</p>

<p align="center">
  <a href="https://github.com/DARKATOV/plot3d/actions/workflows/ci.yml"><img src="https://github.com/DARKATOV/plot3d/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/canvas-2D%20renderer-21918c" alt="Canvas renderer">
  <img src="https://img.shields.io/badge/dependencies-0-2ea44f" alt="No dependencies">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license">
</p>

| Sinc ("sombrero") | MATLAB's *peaks* in Magma | Phone |
|:---:|:---:|:---:|
| <img src="docs/screenshots/desktop-sombrero.webp" width="380" alt="sin(r)/r plotted in 3D with the Viridis colour map"> | <img src="docs/screenshots/desktop-peaks.webp" width="380" alt="The peaks function with the Magma colour map"> | <img src="docs/screenshots/mobile.webp" width="170" alt="The plotter on a phone"> |

## What it does

- **Write the function the way you would on paper**: `sin(r)/r`, `x^2 - y^2`, `3sin(x)cos(y)`, `xy`, `x²`. Implicit multiplication, `r` for the distance to the origin, `t` for time, `pi` and `e`, and Spanish names such as `sen` and `raiz`.
- **Safe parser, no `eval`**: the expression is tokenised, parsed into a syntax tree and compiled into a closure. Errors are explained in plain Spanish with their position ("Falta cerrar el paréntesis de sin( )").
- **Own 3D renderer** on a 2D canvas: painter's algorithm, Lambert shading from each face's normal, light perspective, floor grid and axis ticks that move to the visible side as you rotate.
- **Rotate, zoom and pinch** with mouse, touch or keyboard; reset the view and download the image as PNG.
- **Range and height**: choose the x and y range, and let the z range adapt (poles such as `1/x` are trimmed automatically) or fix it yourself.
- **Colour maps**: Viridis, Magma, Terreno and Frío–calor, with a legend, plus an optional mesh.
- **Animation**: functions that use `t` play in real time, for example `sin(2r - 3t)/(1 + r)`.
- **Shareable links** with the function, range and colours.

## Architecture

```text
index.html        Canvas stage and control panel
styles.css        Layout; the formula is set in a math typeface
src/
├── parser.js     Tokenizer, recursive-descent parser and compiler for z = f(x, y, t)
├── surface.js    Grid sampling, automatic z range, camera projection, colour maps, ticks
├── render.js     Painter's algorithm, shading, floor grid and axes on <canvas>
└── main.js       Controls, pointer/keyboard interaction, animation and shareable URL
tests/unit/       node:test suites for the parser and the maths
```

No framework, no WebGL library, no build step and no runtime dependencies.

## Run it

```bash
npm start   # http://localhost:8080
npm test
```

Requires Node.js 22 or later for the tests and the local server.

## License

[MIT](LICENSE) © 2026 Antonio L. Pérez Pereira (Ato Pérez)
