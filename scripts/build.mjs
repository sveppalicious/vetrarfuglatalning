// Bundle src/app.js (with ExcelJS and the species list) into public/app.js, and copy the template.
import { build } from "esbuild";
import { copyFileSync } from "node:fs";

await build({
  entryPoints: ["src/app.js"],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  outdir: "public",
  splitting: true,
  chunkNames: "chunks/[name]-[hash]",
  legalComments: "linked",
});
copyFileSync("template/eydublad-2025.xlsx", "public/eydublad-2025.xlsx");
console.log("built public/app.js");
