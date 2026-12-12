export function supabaseRestApiKeyHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: apiKey };
  if (!apiKey.startsWith("sb_secret_")) headers.Authorization = `Bearer ${apiKey}`;
  return headers;
}
