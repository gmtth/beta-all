import { Miniflare, convertV4MiniflareOptions } from "miniflare";

/** Keep the established v4 test fixtures while exercising them on Miniflare 5.
 * The official adapter throws when an option cannot be translated safely.
 */
export function createTestMiniflare(options: Parameters<typeof convertV4MiniflareOptions>[0]) {
  return new Miniflare(convertV4MiniflareOptions(options));
}
