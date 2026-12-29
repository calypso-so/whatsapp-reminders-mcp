// Builds the cards: each one HTML file with its script, styles and logo
// inside, beside the code that serves it in dist/. A card loads nothing from
// outside, so everything it needs has to be in its one file.
//
// The plan faces are drawn on every page: their markup and styles are kept
// once (card/plan.html, card/plan.css) and put into each page here.
//
// With --preview it also builds dist/preview/: the same pages driven by a
// stand-in host (card/dev/), to look at in a browser.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import QRCode from "qrcode";

const server = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const preview = process.argv.includes("--preview");

const logo = `data:image/png;base64,${readFileSync(
  path.join(server, "..", "assets", "icon.png"),
).toString("base64")}`;

const planFaces = readFileSync(path.join(server, "card", "plan.html"), "utf8");
const planStyles = readFileSync(path.join(server, "card", "plan.css"), "utf8");

/** A sample of the message to send, for the stand-in host only. */
const SAMPLE_LINK =
  "https://wa.me/17542879136?text=Send%20my%20reminders%20to%20this%20number%20%28RM-7K2M9Q%29";

async function page(html, entry, define = {}) {
  const bundle = await build({
    entryPoints: [path.join(server, "card", entry)],
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2020",
    legalComments: "none",
    write: false,
    define,
    // The card's client (@modelcontextprotocol/ext-apps 1.x) is built with
    // the zod it has always shipped with, pinned in devDependencies. The
    // server is on zod 4; bundled into a page it adds about 200 KB for
    // nothing a card uses.
    alias: { zod: "zod-for-card" },
  });
  // Inside a <script>, the one sequence that must not appear as it is.
  const script = bundle.outputFiles[0].text.replace(
    /<\/script/gi,
    "<\\/script",
  );
  return readFileSync(path.join(server, "card", html), "utf8")
    .replace("  /* __PLAN_STYLES__ */", () => planStyles.trimEnd())
    .replace("__PLAN_FACES__", () => planFaces.trimEnd())
    .replace("__CARD_LOGO__", () => logo)
    .replace("__CARD_SCRIPT__", () => script);
}

function write(folder, file, html) {
  mkdirSync(path.join(server, "dist", folder), { recursive: true });
  const out = path.join(server, "dist", folder, file);
  writeFileSync(out, html);
  console.log(
    `${file}: ${(html.length / 1024).toFixed(0)} KB → ${path.relative(server, out)}`,
  );
}

write(
  "firstRun",
  "first-run.html",
  await page("first-run.html", "firstRun.ts"),
);
write("listCard", "list.html", await page("list.html", "list.ts"));
if (preview) {
  const svg = await QRCode.toString(SAMPLE_LINK, { type: "svg", margin: 2 });
  write(
    "preview",
    "first-run.html",
    await page("first-run.html", "dev/preview.ts", {
      __SAMPLE_LINK__: JSON.stringify(SAMPLE_LINK),
      __SAMPLE_CODE__: JSON.stringify(svg),
    }),
  );
  write("preview", "list.html", await page("list.html", "dev/list-preview.ts"));
}
