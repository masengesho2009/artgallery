const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
process.chdir(root);
const out = path.join(root, "dist");
fs.rmSync(out, { force: true, recursive: true });
fs.mkdirSync(out);
// Publish only the website, not database migrations, tests or dev dependencies.
for (const file of [
  "index.html",
  "admin-login.html",
  "admin-dashboard.html",
  "admin",
  "assets",
  "shared",
  "gallery",
]) {
  fs.cpSync(file, path.join(out, file), { recursive: true });
}
fs.copyFileSync(
  "node_modules/@supabase/supabase-js/dist/umd/supabase.js",
  "dist/shared/supabase.js",
);
for (const file of ["index.html", "admin/index.html", "admin/dashboard.html"]) {
  const dest = path.join(out, file);
  const source = fs.readFileSync(dest, "utf8");
  const prefix = file.startsWith("admin/") ? "../" : "";
  const html = source.replace(
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js",
    prefix + "shared/supabase.js",
  );
  if (html === source) throw Error("Missing SDK reference: " + file);
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (
      !/^(?:#|https:|mailto:|tel:)/.test(ref) &&
      !fs.existsSync(path.resolve(path.dirname(dest), ref.split("?")[0]))
    )
      throw Error("Missing asset: " + ref);
  }
  fs.writeFileSync(dest, html);
}
