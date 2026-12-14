type ResourceChangeEvent = { kind: "resource_updated"; uri: string };

type Fingerprint = { value: string; observedAt: number };

const MAX_TRACKED_RESOURCES = 500;
const TRACKED_RESOURCE_TTL_MS = 5 * 60 * 1000;

/**
 * Detects content changes only when the same public resource URI is read again.
 * It retains fingerprints, never resource content, and emits only the resource URI.
 */
export class ResourceChangeTracker {
  private readonly fingerprints = new Map<string, Fingerprint>();

  async observe(uri: string, content: unknown, publish: (event: ResourceChangeEvent) => void, now = Date.now()): Promise<boolean> {
    const serialized = JSON.stringify(content);
    const encoder = new TextEncoder();
    const [uriDigest, contentDigest] = await Promise.all([
      crypto.subtle.digest("SHA-256", encoder.encode(uri)),
      crypto.subtle.digest("SHA-256", encoder.encode(serialized)),
    ]);
    const key = Array.from(new Uint8Array(uriDigest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const value = Array.from(new Uint8Array(contentDigest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    this.prune(now);

    const previous = this.fingerprints.get(key);
    this.fingerprints.delete(key);
    this.fingerprints.set(key, { value, observedAt: now });
    if (!previous || previous.value === value) return false;

    publish({ kind: "resource_updated", uri });
    return true;
  }

  private prune(now: number): void {
    for (const [uri, fingerprint] of this.fingerprints) {
      if (now - fingerprint.observedAt > TRACKED_RESOURCE_TTL_MS) this.fingerprints.delete(uri);
    }
    while (this.fingerprints.size > MAX_TRACKED_RESOURCES) {
      const oldest = this.fingerprints.keys().next().value as string | undefined;
      if (oldest === undefined) return;
      this.fingerprints.delete(oldest);
    }
  }
}
