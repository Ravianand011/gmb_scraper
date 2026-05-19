/**
 * Parses PROXY_LIST (comma-separated proxy URLs) from the environment.
 * @returns Non-empty trimmed URLs
 */
export function parseProxyList(): string[] {
  const raw = process.env.PROXY_LIST ?? "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Rotates through the proxy list using a simple round-robin counter.
 */
export class ProxyRotator {
  private readonly proxies: string[];
  private index = 0;

  /**
   * @param proxies - Optional explicit list; defaults to env PROXY_LIST
   */
  public constructor(proxies?: string[]) {
    this.proxies = proxies ?? parseProxyList();
  }

  /**
   * Returns the next proxy URL or undefined when the list is empty.
   */
  public next(): string | undefined {
    if (this.proxies.length === 0) return undefined;
    const p = this.proxies[this.index % this.proxies.length];
    this.index += 1;
    return p;
  }
}
