/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import { handleMcp, handleModernMcp } from "./mcp";
import { normalizedWorkerMethod, pruneWorkerRuntimeEvents, recordRateLimitedWorkerRuntimeEvent, sanitizeWorkerException, sanitizeWorkerRoutePath, workerRouteClass } from "../app/worker-runtime-events";
import { cleanupExpiredMcpTasks } from "./mcp-task-store";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  SUPABASE_SECRET_KEY?: string;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  // The deployment must configure the matching Cron Trigger for idle cleanup.
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await Promise.all([pruneWorkerRuntimeEvents(env.DB), cleanupExpiredMcpTasks(env.DB)]);
  },
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const startedAt = Date.now();
    const routeClass = workerRouteClass(url.pathname);
    try {
      const modernMcpResponse = await handleModernMcp(request, ctx, env.DB, env.SUPABASE_SECRET_KEY || (typeof process === "undefined" ? "" : process.env?.SUPABASE_SECRET_KEY || ""));
      if (modernMcpResponse) return await trackResponse(withPrivateNoStore(request, modernMcpResponse));

      const mcpResponse = await handleMcp(request, ctx);
      if (mcpResponse) return await trackResponse(withPrivateNoStore(request, mcpResponse));

      if (url.pathname === "/_vinext/image") {
        const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
        return await trackResponse(await handleImageOptimization(request, {
          fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
          transformImage: async (body, { width, format, quality }) => {
            const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
            return result.response();
          },
        }, allowedWidths));
      }

      return await trackResponse(await handler.fetch(request, env, ctx));
    } catch (error) {
      ctx.waitUntil(recordRateLimitedWorkerRuntimeEvent(env.DB, { occurredAt: Date.now(), routeClass, routePath: sanitizeWorkerRoutePath(url.pathname), method: normalizedWorkerMethod(request.method), status: 500, durationMs: Date.now() - startedAt, category: "worker_exception", ...sanitizeWorkerException(error) }));
      throw error;
    }

    async function trackResponse(response: Response) {
      const shouldLogFailure = response.status >= 500 || response.status >= 400 && ["mcp", "oauth", "admin_api", "api"].includes(routeClass);
      if (shouldLogFailure && url.pathname !== "/api/admin/worker-logs") {
        ctx.waitUntil(recordRateLimitedWorkerRuntimeEvent(env.DB, { occurredAt: Date.now(), routeClass, routePath: sanitizeWorkerRoutePath(url.pathname), method: normalizedWorkerMethod(request.method), status: response.status, durationMs: Date.now() - startedAt, category: response.status >= 500 ? "http_5xx" : "http_4xx" }));
      }
      return response;
    }
  },
};

function withPrivateNoStore(request: Request, response: Response): Response {
  const pathname = new URL(request.url).pathname.replace(/%E2%81%A0$/i, "").replace(/\u2060$/, "").replace(/\/+$/, "");
  if (pathname !== "/mcp" || request.method !== "POST") return response;
  const headers = new Headers(response.headers);
  headers.set("cache-control", "private, no-store");
  headers.set("pragma", "no-cache");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default worker;
