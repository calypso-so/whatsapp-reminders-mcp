// Draws the PLACEHOLDER icon and logo: a white bell on a flat green ground.
// They stand in until the real artwork exists; replace assets/icon.png (512)
// and assets/logo.png (1024) and delete this script.
//
//   node scripts/placeholder-assets.mjs
import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";

const GROUND = [0x0b, 0x5d, 0x4b];
const BELL = [0xff, 0xff, 0xff];
/** Samples per pixel side: 4 × 4 soften every edge. */
const SAMPLES = 4;

const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

/** Whether a point of the unit square is part of the bell. */
function bell(x, y) {
  const off = Math.abs(x - 0.5);
  // The knob the bell hangs from.
  if (inCircle(x, y, 0.5, 0.235, 0.032)) return true;
  // The dome, then the body flaring out towards the rim.
  if (inCircle(x, y, 0.5, 0.43, 0.175)) return true;
  if (y >= 0.43 && y <= 0.665) {
    const down = (y - 0.43) / 0.235;
    return off <= 0.175 + 0.075 * down * down;
  }
  // The rim: a bar with round ends.
  if (y >= 0.665 && y <= 0.72) {
    return (
      off <= 0.25 ||
      inCircle(x, y, 0.25, 0.6925, 0.0275) ||
      inCircle(x, y, 0.75, 0.6925, 0.0275)
    );
  }
  // The clapper.
  return inCircle(x, y, 0.5, 0.765, 0.048);
}

function draw(size) {
  const png = new PNG({ width: size, height: size });
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      let covered = 0;
      for (let dy = 0; dy < SAMPLES; dy += 1) {
        for (let dx = 0; dx < SAMPLES; dx += 1) {
          const x = (column + (dx + 0.5) / SAMPLES) / size;
          const y = (row + (dy + 0.5) / SAMPLES) / size;
          if (bell(x, y)) covered += 1;
        }
      }
      const share = covered / SAMPLES ** 2;
      const at = (row * size + column) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        png.data[at + channel] = Math.round(
          GROUND[channel] + (BELL[channel] - GROUND[channel]) * share,
        );
      }
      png.data[at + 3] = 0xff;
    }
  }
  return PNG.sync.write(png);
}

for (const [name, size] of [
  ["icon.png", 512],
  ["logo.png", 1024],
]) {
  const file = new URL(`../../assets/${name}`, import.meta.url);
  writeFileSync(file, draw(size));
  console.log(`wrote assets/${name} (${size}×${size})`);
}
