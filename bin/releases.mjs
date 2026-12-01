// Where local-gstack releases are published and how to look one up. Shared by
// the installer's upgrade command and the runtime's skill-start update check.
export const releaseVersion = /^\d+\.\d+\.\d+$/;

export function releaseSource(repository) {
  const url = typeof repository === "string" ? repository : repository?.url;
  const match = typeof url === "string" && url.match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
  if (!match) throw new Error("package.json names no GitHub repository to check for releases.");
  return `${match[1]}/${match[2]}`;
}

export function compareVersions(a, b) {
  const [x, y] = [a, b].map((version) => version.split(".").map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

// LOCAL_GSTACK_RELEASES_BASE points both lookups at a test server.
function endpoints(source) {
  const base = process.env.LOCAL_GSTACK_RELEASES_BASE;
  return base
    ? { api: `${base}/api/releases`, download: `${base}/download`, page: `${base}/tag` }
    : {
      api: `https://api.github.com/repos/${source}/releases`,
      download: `https://github.com/${source}/releases/download`,
      page: `https://github.com/${source}/releases/tag`,
    };
}

// The latest published release, or an exact one. The tarball URL is built
// from the tag rather than taken from the response.
export async function findRelease(source, version, timeoutMs = 15_000) {
  const { api, download, page } = endpoints(source);
  const response = await fetch(version ? `${api}/tags/v${version}` : `${api}/latest`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "local-gstack" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status === 404) {
    throw new Error(version ? `local-gstack v${version} is not a published release.` : "No published local-gstack release was found.");
  }
  if (!response.ok) throw new Error(`The release lookup failed: HTTP ${response.status}.`);
  const release = await response.json();
  const found = typeof release?.tag_name === "string" ? release.tag_name.replace(/^v/, "") : "";
  if (!releaseVersion.test(found) || release.tag_name !== `v${found}` || (version && found !== version)) {
    throw new Error("The release lookup returned an unexpected tag.");
  }
  if (release.draft || release.prerelease) throw new Error(`local-gstack v${found} is not a published release.`);
  const asset = `local-gstack-${found}.tgz`;
  if (!Array.isArray(release.assets) || !release.assets.some((item) => item?.name === asset)) {
    throw new Error(`Release v${found} has no ${asset} attached.`);
  }
  return {
    version: found,
    url: `${download}/v${found}/${asset}`,
    page: `${page}/v${found}`,
    notes: typeof release.body === "string" ? release.body.trim() : "",
  };
}
