import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function bundleSha256(directory, commandManifest) {
  const bundle = createHash("sha256");
  const addFile = (relative, path) => {
    const digest = createHash("sha256").update(readFileSync(path)).digest("hex");
    bundle.update(JSON.stringify([relative, digest]) + "\n");
  };

  function walk(folder, prefix = "") {
    const entries = readdirSync(folder, { withFileTypes: true });
    entries.sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name));
    for (const entry of entries) {
      const { name } = entry;
      if (!prefix && name === ".local-gstack.json") continue;
      const relative = prefix + name;
      const path = join(folder, name);
      if (entry.isDirectory()) walk(path, `${relative}/`);
      else if (entry.isFile()) addFile(`bundle/${relative}`, path);
      else throw new Error(`Unsupported entry in bundle: ${relative}`);
    }
  }

  addFile("commands.json", commandManifest);
  walk(directory);
  return bundle.digest("hex");
}
