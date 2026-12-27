// Turns app/icon.svg into the PNG icons. Run after changing the SVG: node scripts/make-icons.mjs
// The drawing stays inside the middle 80% circle, so the same art works for the maskable icon.
import sharp from "sharp";
const files = { "public/icon-192.png": 192, "public/icon-512.png": 512, "public/icon-maskable-512.png": 512, "app/apple-icon.png": 180 };
for (const [file, size] of Object.entries(files)) {
  await sharp("app/icon.svg", { density: 300 }).resize(size, size).flatten({ background: "#150b2e" }).png().toFile(file);
  console.log(file);
}
