declare namespace Cloudflare {
  interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MCP_V2_SPIKE_ENABLED?: string;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
  }
}

declare module "next/headers" {
  export function headers(): Promise<Headers>;
}

declare module "next/navigation" {
  export function redirect(path: string): never;
  export function notFound(): never;
}

declare module "next" {
  export type Metadata = Record<string, unknown>;
}

declare module "next/font/google" {
  export function Geist(options: Record<string, unknown>): { variable: string };
  export function Geist_Mono(options: Record<string, unknown>): { variable: string };
}
