// Prints the notes for releasing package.json's version: its CHANGELOG.md
// section, then each upstream gstack release it picks up since the previous
// release, which was built from <since-tag>. Usage:
//   bun scripts/release-notes.mjs [since-tag]
// GH_TOKEN, if set, authenticates the GitHub API call.
import { readFileSync } from "node:fs";

const upstream = "garrytan/gstack";
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const { version } = JSON.parse(read("package.json"));
const { tag, commit } = JSON.parse(read("upstream.json"));
const since = process.argv[2] || "";

function compareTags(a, b) {
  const [x, y] = [a, b].map((t) => t.replace(/^v/, "").split(".").map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

const notes = [];
const section = read("CHANGELOG.md").split(/^## /m).find((part) => part.startsWith(`${version}\n`));
if (section) notes.push(section.slice(version.length).trim());
const tagLink = `[${tag}](https://github.com/${upstream}/releases/tag/${tag}) (\`${commit.slice(0, 7)}\`)`;
notes.push(since === tag ? `Still built from gstack ${tagLink}.` : `Built from gstack ${tagLink}.`);

if (since !== tag) {
  // The upstream releases after `since` up to `tag`, or just `tag` on a first release.
  let releases = [];
  try {
    const response = await fetch(`https://api.github.com/repos/${upstream}/releases?per_page=100`, {
      headers: {
        accept: "application/vnd.github+json",
        ...(process.env.GH_TOKEN ? { authorization: `Bearer ${process.env.GH_TOKEN}` } : {}),
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    releases = await response.json();
  } catch (error) {
    console.error(`Couldn't list upstream releases (${error.message}); linking the pinned one instead.`);
  }
  const picked = releases
    .filter((release) => !release.draft && !release.prerelease && /^v\d+(\.\d+)+$/.test(release.tag_name) &&
      typeof release.body === "string" && compareTags(release.tag_name, tag) <= 0 &&
      (since ? compareTags(release.tag_name, since) > 0 : release.tag_name === tag))
    .sort((a, b) => compareTags(b.tag_name, a.tag_name));
  let length = notes.join("").length;
  for (const release of picked) {
    const body = release.body.trim();
    const entry = body.startsWith("## ") ? body : `## gstack ${release.tag_name}\n\n${body}`;
    // GitHub caps release notes at 125,000 characters.
    if ((length += entry.length) > 100_000) {
      notes.push(`Older gstack changes: https://github.com/${upstream}/compare/${since}...${release.tag_name}`);
      break;
    }
    notes.push(entry);
  }
}
console.log(notes.join("\n\n"));
