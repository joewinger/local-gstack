// Where local-gstack releases are published and how to look one up. Shared by
// the installer's upgrade command and the runtime's skill-start update check.
// Every installed release keeps using its own copy of this file to find newer
// ones, so it relies only on GitHub's plain release URLs, which have no API
// rate limit. The API is a fallback, and the source of release notes.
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

// LOCAL_GSTACK_RELEASES_BASE stands in for https://github.com in tests, with
// the API under /api/v3 as on GitHub Enterprise.
function endpoints(source) {
  const base = process.env.LOCAL_GSTACK_RELEASES_BASE;
  return {
    web: `${base ?? "https://github.com"}/${source}/releases`,
    api: base ? `${base}/api/v3/repos/${source}/releases` : `https://api.github.com/repos/${source}/releases`,
  };
}

function request(url, timeoutMs, method = "GET") {
  return fetch(url, {
    method,
    redirect: "manual",
    headers: { accept: "application/vnd.github+json", "user-agent": "local-gstack" },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

async function apiRelease(api, suffix, timeoutMs) {
  const response = await request(api + suffix, timeoutMs);
  if (!response.ok) throw new Error(`The release lookup failed: HTTP ${response.status}.`);
  return response.json();
}

// releases/latest redirects to the newest published release's tag page.
export async function latestVersion(source, timeoutMs = 15_000) {
  const { web, api } = endpoints(source);
  const response = await request(`${web}/latest`, timeoutMs, "HEAD");
  let version = response.headers.get("location")?.match(/\/releases\/tag\/v(\d+\.\d+\.\d+)$/)?.[1];
  if (!version && response.status !== 404) {
    version = (await apiRelease(api, "/latest", timeoutMs).catch(() => null))?.tag_name?.match(/^v(\d+\.\d+\.\d+)$/)?.[1];
  }
  if (!version) throw new Error("No published local-gstack release was found.");
  return version;
}

// A published release, the latest unless `version` is given: its tarball URL
// and release page.
export async function findRelease(source, version, timeoutMs = 15_000) {
  const { web } = endpoints(source);
  const found = version ?? await latestVersion(source, timeoutMs);
  const url = `${web}/download/v${found}/local-gstack-${found}.tgz`;
  const asset = await request(url, timeoutMs, "HEAD");
  if (asset.status === 404) throw new Error(`local-gstack v${found} is not a published release.`);
  if (asset.status >= 400) throw new Error(`The release download check failed: HTTP ${asset.status}.`);
  return { version: found, url, page: `${web}/tag/v${found}` };
}

// The notes of every release after `from` up to `to`, newest first, or "" if
// GitHub's API doesn't answer.
export async function releaseNotes(source, from, to, timeoutMs = 15_000) {
  const releases = await apiRelease(endpoints(source).api, "?per_page=100", timeoutMs).catch(() => []);
  return (Array.isArray(releases) ? releases : [])
    .map((release) => ({ ...release, version: release?.tag_name?.match(/^v(\d+\.\d+\.\d+)$/)?.[1] }))
    .filter(({ version, draft, prerelease, body }) => version && !draft && !prerelease && typeof body === "string" &&
      compareVersions(version, from) > 0 && compareVersions(version, to) <= 0)
    .sort((a, b) => compareVersions(b.version, a.version))
    .map(({ version, body }) => `# local-gstack v${version}\n\n${body.trim()}`)
    .join("\n\n");
}
