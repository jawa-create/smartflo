/** Keep serverless pools bounded while allowing independent reads to run concurrently. */
export function runtimeDatabaseUrl(raw: string | undefined, limitOverride?: string) {
  if (!raw) return undefined;
  const url = new URL(raw);
  const override = Number(limitOverride);
  if (limitOverride && Number.isInteger(override) && override >= 1 && override <= 8) {
    url.searchParams.set("connection_limit", String(override));
  } else if (url.hostname.endsWith(".pooler.supabase.com") && url.port === "6543" &&
    [null, "1"].includes(url.searchParams.get("connection_limit"))) {
    // The shared transaction pooler reuses database connections. One client slot
    // serializes every Promise.all on the dashboard; four still bounds each instance.
    url.searchParams.set("connection_limit", "4");
  }
  return url.toString();
}
