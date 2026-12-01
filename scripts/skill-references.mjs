import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The pinned generator chooses lazy sections in one place. Enable them for
// these OpenCode skills so the same render produces the section index, read
// instructions, and host-adapted section files together.
export function withOpenCodeSections(upstream, renderSync) {
  const file = join(upstream, "scripts/resolvers/sections.ts");
  const original = readFileSync(file, "utf8");
  const anchor = "return host === 'claude' || CARVED_ON_EVERY_HOST.includes(skill);";
  if (original.split(anchor).length !== 2) {
    throw new Error("Upstream lazy-section selector changed; recheck OpenCode section generation.");
  }
  const local = "(host === 'opencode' && ['autoplan', 'plan-design-review', 'plan-devex-review', 'plan-eng-review', 'spec'].includes(skill))";
  writeFileSync(file, original.replace(anchor, `return ${local} || ${anchor.slice("return ".length)}`));
  try {
    return renderSync();
  } finally {
    writeFileSync(file, original);
  }
}

// Match standalone slash names, excluding path components and wildcards.
const invocation = /(?<![\w./~$@#\\=-])\/([a-z][a-z0-9-]*)(?=$|[\s`'",;:!)\]}(]|\*{1,3}(?=$|[\s.,;:!?)\]}])|[.?](?![\w./-]))/g;
const fenceMarker = /^\s*(?:>\s*)*(`{3,}|~{3,})(.*)$/;

export function namespaceSkillInvocations(markdown, aliases) {
  let fence;
  return markdown.split("\n").map((line) => {
    const fenceMatch = line.match(fenceMarker);
    if (fenceMatch) {
      const [, marker, info] = fenceMatch;
      if (!fence) fence = { marker, language: info.trim() };
      else if (marker.startsWith(fence.marker) && !info.trim()) {
        fence = undefined;
      }
      return line;
    }
    // Plain-text usage examples can start with a slash command. Shell,
    // source code, and structured data may contain literal paths or values.
    if (fence && (!/^(?:text|plaintext|md|markdown)?$/i.test(fence.language) || !/^\s*(?:>\s*)*\//.test(line))) {
      return line;
    }
    return line.replace(invocation, (token, id, index) => {
      if (!aliases.has(id)) return token;
      const before = line.slice(0, index);
      if (/\]\(\s*$|\b(?:GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\s+`?$/.test(before)) return token;
      if (id === "health" && !/^\s*(?:#+\s*)?$|\b(?:run|invoke|use)\s+`?$/i.test(before)) {
        return token; // Upstream also uses /health as a literal HTTP endpoint.
      }
      return `/gstack-${id}`;
    });
  }).join("\n");
}

// A bare section path uses the owning SKILL.md directory, even inside a
// section file. Only qualified sibling paths can move out of that directory.
const localSection = /(?<![\w./~$\\{}%?&#=-])(?:\.\/)?(?:(?<parent>(?:\.\.\/)+)|(?<installed>\.opencode\/skills\/local-gstack\/))?(?:(?<skill>gstack(?:-[a-z0-9]+)*)\/)?(?<section>sections\/(?:[\w.-]+\/)*[\w.-]+\.md)(?![\w/-]|\.[\w./-])/g;

function* markdownFiles(bundle, directory) {
  const children = readdirSync(join(bundle, directory), { withFileTypes: true });
  for (const child of children) {
    const file = `${directory}/${child.name}`;
    if (child.isDirectory()) yield* markdownFiles(bundle, file);
    else if (child.isFile() && child.name.endsWith(".md")) yield file;
  }
}

function sectionOwner(file, line, nextLine, match) {
  if (match.groups.skill) return match.groups.skill;
  const following = line.slice(match.index + match[0].length) + "\n" + (nextLine ?? "");
  const namedSkill = following.match(/^`?\s+relative to the installed `?(gstack(?:-[a-z0-9]+)*)`?\s+(?:SKILL\.md\b|skill\b)/i);
  if (namedSkill) return namedSkill[1];
  if (/\bQA['’]s (?:`|\[)?$/i.test(line.slice(0, match.index))) return "gstack-qa";
  // The shared exploration text groups these two reads and declares their
  // base in the final sentence: "Both surface methods are relative to … QA".
  if (file === "gstack-qa-only/sections/exploratory.md" &&
      /^sections\/(?:system-functional|qa-patterns)\.md$/.test(match.groups.section)) {
    return "gstack-qa";
  }
  return file.split("/", 1)[0];
}

export function assertSkillSectionReferences(bundle, inventory) {
  const files = new Set([...inventory].flatMap((skill) => [...markdownFiles(bundle, skill)]).sort());
  const errors = [];
  for (const file of files) {
    const lines = readFileSync(join(bundle, file), "utf8").split("\n");
    for (const [index, line] of lines.entries()) {
      for (const match of line.matchAll(localSection)) {
        const target = `${sectionOwner(file, line, lines[index + 1], match)}/${match.groups.section}`;
        const { parent, installed, skill } = match.groups;
        const invalidBase = (parent && parent !== "../") || ((parent || installed) && !skill);
        if (invalidBase) {
          errors.push(`${file}:${index + 1}: ${match[0]} (invalid skill-relative base)`);
        } else if (!files.has(target)) {
          errors.push(`${file}:${index + 1}: ${match[0]} (expected ${target})`);
        }
      }
    }
  }
  if (errors.length) throw new Error(`Unresolved skill section references:\n${errors.join("\n")}`);
}
