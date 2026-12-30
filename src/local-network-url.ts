/** Host name suffixes that only resolve on a local network (mDNS and home router domains). */
const LOCAL_HOST_SUFFIXES = [".local", ".lan", ".home.arpa"];

/** Lower-cased host of a URL without credentials, port or IPv6 brackets. JavaScriptCore has no `URL` class. */
function extractUrlHost(url: string): string | null {
  const authority = /^[a-z][a-z0-9+.-]*:\/\/([^/?#\\]*)/i.exec(url.trim())?.[1];
  if (!authority) return null;
  const hostAndPort = authority.substring(authority.lastIndexOf("@") + 1).toLowerCase();
  const ipv6 = /^\[([^\]]*)\]/.exec(hostAndPort);
  return ipv6 ? ipv6[1] : hostAndPort.replace(/:\d*$/, "");
}

function isPrivateIPv4Host(host: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const octets = match.slice(1).map(Number);
  if (octets.some((octet) => octet > 255)) return false;
  const [a, b] = octets;
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) // Tailscale (100.64.0.0/10)
  );
}

/**
 * Whether a URL points at a local network address: a private, loopback, link-local or Tailscale IP, a
 * `.local` / `.lan` / `.home.arpa` name, or a single-word host such as `nas`. Decided from the
 * URL text only (no DNS lookup), so a public name that resolves to a LAN address is not local.
 */
export function isLocalNetworkUrl(url: string): boolean {
  const host = extractUrlHost(url);
  if (!host) return false;
  if (host.includes(":")) {
    // IPv6: loopback, unique local (fc00::/7) and link-local (fe80::/10).
    return host === "::1" || /^f[cd][0-9a-f]{2}:/.test(host) || /^fe[89ab][0-9a-f]:/.test(host);
  }
  return (
    isPrivateIPv4Host(host) ||
    /^[a-z][a-z0-9-]*$/.test(host) ||
    LOCAL_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
  );
}
