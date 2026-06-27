import fs from "node:fs";
import path from "node:path";

const apiBase = process.argv[2] || "/api";
const candidates = [
  path.resolve("dist/commerceops/index.html"),
  path.resolve("dist/commerceops/browser/index.html")
];
const indexPath = candidates.find(fs.existsSync);

if (!indexPath) {
  throw new Error("Build index not found. Run npm run build first.");
}

const source = fs.readFileSync(indexPath, "utf8");
const updated = source.replace(
  /window\.__API_BASE__\s*=\s*["'][^"']*["'];?/,
  `window.__API_BASE__ = ${JSON.stringify(apiBase)};`
);

if (updated === source) {
  throw new Error("window.__API_BASE__ assignment not found.");
}

fs.writeFileSync(indexPath, updated);
console.log(`API base set to ${apiBase} in ${path.relative(process.cwd(), indexPath)}`);
