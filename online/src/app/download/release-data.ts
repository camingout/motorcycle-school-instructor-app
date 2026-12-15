export type AndroidRelease = {
  appName: string;
  packageName: string;
  version: string;
  versionCode: number;
  buildNumber: number;
  commit: string;
  channel: "testing" | "stable";
  publishedAt: string;
  fileName: string;
  downloadUrl: string;
  metadataUrl: string;
  sha256: string;
  sizeBytes: number;
};

type ReleaseIndex = { releases?: AndroidRelease[] };

const STORAGE_BASE = "https://br-square-river-bgv22u34.storage.c-9.eu-central-1.aws.neon.tech/android-releases";
const LATEST_STABLE_URL = `${STORAGE_BASE}/android/stable/latest.json`;
const RELEASE_INDEX_URL = `${STORAGE_BASE}/android/releases/index.json`;

async function readJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { next: { revalidate: 60 } });
    if (!response.ok) return null;
    return await response.json() as T;
  } catch {
    return null;
  }
}

function isPublicStableRelease(value: AndroidRelease): boolean {
  return value.channel === "stable"
    && value.packageName === "com.motoinstructor.app"
    && value.downloadUrl.startsWith(`${STORAGE_BASE}/android/releases/`)
    && Number.isFinite(value.versionCode)
    && Number.isFinite(value.sizeBytes);
}

export async function getAndroidReleases(): Promise<{ latest: AndroidRelease | null; history: AndroidRelease[] }> {
  const [latestCandidate, index] = await Promise.all([
    readJson<AndroidRelease>(LATEST_STABLE_URL),
    readJson<ReleaseIndex>(RELEASE_INDEX_URL),
  ]);

  const history = (Array.isArray(index?.releases) ? index.releases : [])
    .filter(isPublicStableRelease)
    .sort((a, b) => b.versionCode - a.versionCode);

  const latest = latestCandidate && isPublicStableRelease(latestCandidate)
    ? latestCandidate
    : null;

  if (latest && !history.some((release) => release.metadataUrl === latest.metadataUrl)) {
    history.unshift(latest);
  }

  return { latest, history };
}
