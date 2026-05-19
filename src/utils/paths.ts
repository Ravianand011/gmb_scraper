import path from "node:path";

/** Resolves env path: absolute unchanged; relative joined to `process.cwd()`. */
export function resolveEnvPath(raw: string | undefined, defaultRelative: string): string {
  const v = (raw?.trim() || defaultRelative).trim();
  if (!v) return path.join(process.cwd(), defaultRelative);
  return path.isAbsolute(v) ? v : path.join(process.cwd(), v);
}
