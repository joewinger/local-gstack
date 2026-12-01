// A stand-in for GitHub's release URLs, served at the same paths, so tests
// can run any release's own lookup code against it. Usage: bun release-server.mjs <dir>
// <dir>/latest holds the latest version; <dir>/local-gstack-X.Y.Z.tgz are the
// published tarballs; each lookup is appended to <dir>/lookups.log.
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
const latest = () => readFileSync(join(dir, "latest"), "utf8").trim();
const release = (version) => ({ tag_name: `v${version}`, draft: false, prerelease: false, body: `Notes for ${version}.` });

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (!path.includes("/releases/download/")) appendFileSync(join(dir, "lookups.log"), `${request.method} ${path}\n`);
    let match = path.match(/^\/([^/]+\/[^/]+)\/releases\/latest$/);
    if (match) return Response.redirect(`${url.origin}/${match[1]}/releases/tag/v${latest()}`, 302);
    match = path.match(/^\/api\/v3\/repos\/[^/]+\/[^/]+\/releases(?:\/latest|\/tags\/v(\d+\.\d+\.\d+))?$/);
    if (match && path.endsWith("/releases")) {
      const versions = readdirSync(dir).flatMap((name) => name.match(/^local-gstack-(\d+\.\d+\.\d+)\.tgz$/)?.[1] ?? []);
      return Response.json(versions.map(release));
    }
    if (match) return Response.json(release(match[1] ?? latest()));
    match = path.match(/^\/[^/]+\/[^/]+\/releases\/download\/v[\d.]+\/(local-gstack-[\d.]+\.tgz)$/);
    if (match && existsSync(join(dir, match[1]))) return new Response(Bun.file(join(dir, match[1])));
    return new Response("Not Found", { status: 404 });
  },
});
console.log(server.port);
