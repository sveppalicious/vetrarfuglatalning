// Bundle src/app.js (with ExcelJS and the species list) into public/app.js, and copy the template.
import { build } from "esbuild";
import { copyFileSync } from "node:fs";
import { TEMPLATE_FILE } from "../src/core.js";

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
copyFileSync(`template/${TEMPLATE_FILE}`, `public/${TEMPLATE_FILE}`);
console.log("built public/app.js");
