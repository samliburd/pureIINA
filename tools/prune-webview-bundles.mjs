// Removes webview bundles that dist/ui/<webview>/index.html never loads.
//
// The webview HTML uses <script type="module">, and the build targets safari >= 9, so Parcel
// emits a modern module bundle plus an ES5 nomodule bundle. parcel-optimizer-webview deletes the
// module <script> tag, so only the ES5 bundle is ever loaded; the modern one is dead weight.
//
// Run by `pnpm build` after Parcel. Only .js, .css and .map files directly inside
// dist/ui/<webview>/ are considered. A file is kept when index.html references it (or, for a
// .map, when it references the file the map belongs to). Nothing is deleted if an index.html
// doesn't reference exactly one script, because the HTML no longer looks like the expected
// optimizer output.
import { readdirSync, readFileSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const UI_DIR = "dist/ui";
const ASSET_EXTENSION = /\.(js|css|map)$/;
const REFERENCE = /\b(?:src|href)="([^"]+\.(?:js|css))"/g;

const webviewDirs = readdirSync(UI_DIR)
  .map((name) => join(UI_DIR, name))
  .filter((dir) => statSync(dir).isDirectory());

const removals = [];
for (const dir of webviewDirs) {
  const html = readFileSync(join(dir, "index.html"), "utf8");
  const referenced = new Set([...html.matchAll(REFERENCE)].map((match) => match[1]));
  const scripts = [...referenced].filter((file) => file.endsWith(".js"));
  if (scripts.length !== 1) {
    console.error(`prune-webview-bundles: ${dir}/index.html references ${scripts.length} scripts, expected 1. Nothing removed.`);
    process.exit(1);
  }
  for (const file of readdirSync(dir)) {
    if (!ASSET_EXTENSION.test(file)) continue;
    const owner = file.endsWith(".map") ? file.slice(0, -".map".length) : file;
    if (!referenced.has(owner)) removals.push(join(dir, file));
  }
}

for (const file of removals) {
  unlinkSync(file);
  console.log(`prune-webview-bundles: removed ${file}`);
}
if (removals.length === 0) console.log("prune-webview-bundles: nothing to remove");
