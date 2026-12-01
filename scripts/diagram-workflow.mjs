export const diagramWorkflow = `
## Step 1 — Author the diagram

Write Mermaid source as \`<slug>.mmd\`, and keep it next to the rendered files.
Use \`./diagrams/\` in the current repository or a user-selected output folder.
Derive the kebab-case slug from the subject. Keep labels short and diagrams
readable (roughly 5–15 nodes); split larger diagrams logically. Prefer
\`graph LR\` for pipelines and \`graph TD\` for hierarchies. Flowcharts and
sequence diagrams convert to editable Excalidraw elements. Other Mermaid
types may convert to a single image in the scene; inspect the actual result.
For an edited \`.excalidraw\` input, skip source authoring and preserve it as-is.

## Step 2 — Stage the bundled offline renderer

The installed, self-contained renderer is exactly
\`.opencode/skills/local-gstack/.runtime/lib/diagram-render/dist/diagram-render.html\`
from the Git root. Verify the file exists. If it is missing, report that
rendering is blocked and repair the pinned project install with
\`bun run local-gstack\` before retrying. Do not use a CDN renderer.

For each render, make a fresh mode-700 staging directory with
\`mktemp -d\`. Copy only the authored Mermaid or edited Excalidraw file there
as \`source.txt\`. Write the following as \`serve.mjs\` in that directory.
It serves only the exact installed HTML bundle and staged UTF-8 input on a
random loopback port. The temporary receiver lets the owned browser write
complete artifacts without returning multi-megabyte SVG, JSON or base64
through tool output. Never point this server at an unrelated site.

\`\`\`js
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";

const [bundle, stage] = process.argv.slice(2);
const input = Bun.file(join(stage, "source.txt"));
const page = Bun.file(bundle);
if (!(await input.exists()) || !(await page.exists())) {
  throw new Error("Diagram input or renderer is missing");
}
const prefix = "/" + randomUUID();
const output = new Map([
  [prefix + "/svg", "diagram.svg"],
  [prefix + "/png", "diagram.png"],
  [prefix + "/scene", "diagram.excalidraw"],
]);
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  maxRequestBodySize: 32 * 1024 * 1024,
  async fetch(request) {
    const origin = "http://127.0.0.1:" + server.port;
    const url = new URL(request.url);
    if (url.origin !== origin) return new Response(null, { status: 403 });
    if (request.method === "GET" && url.pathname === prefix + "/render") {
      return new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    if (request.method === "GET" && url.pathname === prefix + "/source") {
      return new Response(input, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    const name = output.get(url.pathname);
    if (request.method !== "POST" || !name) return new Response(null, { status: 404 });
    if (request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
    const data = new Uint8Array(await request.arrayBuffer());
    if (data.length === 0) return new Response(null, { status: 400 });
    await writeFile(join(stage, name), data, { flag: "wx", mode: 0o600 });
    return new Response(null, { status: 201 });
  },
});
console.log("Render URL:", "http://127.0.0.1:" + server.port + prefix + "/render");
setTimeout(() => server.stop(true), 5 * 60 * 1000).unref();
\`\`\`

In a background shell call, with \`STAGE\` set to the actual private directory:

\`\`\`bash
ROOT="$(git rev-parse --show-toplevel)" || exit 1
bun --no-env-file --config=/dev/null "$STAGE/serve.mjs" "$ROOT/.opencode/skills/local-gstack/.runtime/lib/diagram-render/dist/diagram-render.html" "$STAGE"
\`\`\`

## Step 3 — Render the triplet through OpenCode Browse

Open the printed render URL in an owned Browse tab with that one exact
loopback origin allowed. Wait for \`#done\` to be attached (or check
\`#status\` text is \`ready\`). Use \`browse.eval\` with **\`world: "main"\`**:
the bundle defines its functions on the page's window, which the default
isolated world cannot access. Pass \`arg: { editedScene: false }\` for Mermaid
or \`arg: { editedScene: true }\` for an Excalidraw round trip. Use this as
the expression with a bounded timeout (for example 60 seconds):

\`\`\`js
async (_element, { editedScene }) => {
  const endpoint = name => new URL(name, location.href);
  const input = await fetch(endpoint("source"));
  if (!input.ok) throw new Error("Could not read staged source: " + input.status);
  const source = await input.text();
  const stored = [];
  const failures = [];
  async function save(name, render) {
    try {
      const body = await render();
      const response = await fetch(endpoint(name), { method: "POST", body });
      if (response.status !== 201) throw new Error("Write failed: HTTP " + response.status);
      stored.push(name);
    } catch (error) {
      failures.push({ name, reason: String(error) });
    }
  }
  const svg = editedScene
    ? await window.__excalidrawToSvg(source)
    : await window.__renderMermaid("diagram-1", source);
  await save("svg", () => svg);
  if (!editedScene) await save("scene", () => window.__mermaidToExcalidraw(source));
  await save("png", async () => {
    const data = await window.__rasterize(svg, 1950);
    return (await fetch(data)).blob();
  });
  if (!stored.includes("png")) {
    try {
      await window.__mountForScreenshot(svg, 1950);
    } catch (error) {
      failures.push({ name: "preview", reason: String(error) });
    }
  }
  return { stored, failures, errors: window.__errors ?? [] };
}
\`\`\`

Verify the actual staged files: SVG markup, a PNG image 1950 pixels wide
(300 DPI at 6.5 inches), and, for Mermaid, an Excalidraw scene with an
\`elements\` array. Inspect \`window.__errors\`. A Mermaid parse error means
fix the source and re-render in a fresh stage. If the scene contains only
an image, disclose that limitation; \`Error processing Mermaid diagram\`
can be the converter falling back to that scene. A
\`WorkerInTheMainChunkError\` during an edited-scene export can be a benign
font subsetting fallback if the verified SVG/PNG are correct. If rasterizing
fails but the SVG is mounted, optionally save a screenshot of
\`#raster-stage\` as preview evidence. Do not call it the 1950px raster
export. Use a fresh stage for retries after a partial transfer.

## Step 4 — Show and deliver

Inspect the PNG for visible labels, arrow direction, and clipping. Move
verified artifacts to \`<slug>.svg\`, \`<slug>.png\` and, when generated,
\`<slug>.excalidraw\` next to the source. Show the PNG and list the actual
files. Explain whether the scene is element-editable. For authoring changes
edit the Mermaid; for user edits made in Excalidraw render from their scene
without overwriting the Mermaid or edited scene. Close the owned tab,
stop the temporary server and remove private staging after verification.

**DONE** when the verified triplet (source, editable scene, and SVG/PNG
render pair) is delivered; disclose any image-only scene. **BLOCKED** when
the renderer or Browse is unavailable: share verified files that exist and
state which requested formats could not be produced.
`;
