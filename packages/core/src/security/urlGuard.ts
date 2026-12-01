import dns from "node:dns/promises";
import net from "node:net";

export interface UrlValidationOptions {
  allowPrivateHosts?: boolean;
}

export interface SafeFetchOptions extends UrlValidationOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
  allowedContentTypes?: string[];
}

export interface SafeFetchResult {
  url: string;
  status: number;
  contentType: string;
  body: string;
}

const DEFAULT_ALLOWED_CONTENT_TYPES = [
  "text/html",
  "text/plain",
  "application/xhtml+xml",
  "application/json",
];

/**
 * Checks whether an IPv4 or IPv6 address belongs to loopback, private, link-local,
 * or metadata ranges to prevent SSRF attacks in production environments.
 */
export function isPrivateOrLoopbackIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map(Number);
    const [a, b] = parts;
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 10) return true; // RFC1918 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 172.16.0.0/12
    if (a === 192 && b === 168) return true; // RFC1918 192.168.0.0/16
    if (a === 169 && b === 254) return true; // Link-local / Cloud metadata 169.254.0.0/16
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fe80:")) return true; // Link-local
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA
    if (normalized.startsWith("::ffff:")) {
      const v4Part = normalized.slice(7);
      if (net.isIPv4(v4Part)) return isPrivateOrLoopbackIp(v4Part);
    }
    return false;
  }

  return true;
}

/**
 * Validates that a URL is well-formed http/https and resolves safely under the
 * configured private-host policy.
 */
export async function validateExternalUrl(
  rawUrl: string,
  options: UrlValidationOptions = {}
): Promise<URL> {
  const allowPrivateHosts = options.allowPrivateHosts ?? false;
  const trimmed = rawUrl.trim();
  let parsed: URL;

  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`INVALID_URL: Malformed URL "${rawUrl}"`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`INVALID_URL: Unsupported protocol "${parsed.protocol}"`);
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) {
    throw new Error(`INVALID_URL: Missing hostname in "${rawUrl}"`);
  }

  if (!allowPrivateHosts) {
    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal")
    ) {
      throw new Error(`SSRF_BLOCKED: Private or loopback host "${hostname}" is not allowed`);
    }

    if (net.isIP(hostname)) {
      if (isPrivateOrLoopbackIp(hostname)) {
        throw new Error(`SSRF_BLOCKED: Private or loopback IP "${hostname}" is not allowed`);
      }
      return parsed;
    }

    let records: { address: string }[];
    try {
      records = await dns.lookup(hostname, { all: true });
    } catch {
      throw new Error(`DNS_RESOLUTION_FAILED: Could not resolve host "${hostname}"`);
    }

    if (records.length === 0) {
      throw new Error(`DNS_RESOLUTION_FAILED: No addresses returned for "${hostname}"`);
    }

    for (const rec of records) {
      if (isPrivateOrLoopbackIp(rec.address)) {
        throw new Error(
          `SSRF_BLOCKED: Host "${hostname}" resolved to private IP "${rec.address}"`
        );
      }
    }
  }

  return parsed;
}

/**
 * Fetches an external URL with SSRF validation on initial and redirected hops,
 * content-type verification, streaming byte cap, and timeout enforcement.
 */
export async function safeFetchText(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 5;
  const allowedContentTypes = options.allowedContentTypes ?? DEFAULT_ALLOWED_CONTENT_TYPES;

  let currentUrl = rawUrl;
  let redirectCount = 0;

  while (true) {
    const validatedUrl = await validateExternalUrl(currentUrl, {
      allowPrivateHosts: options.allowPrivateHosts,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetch(validatedUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "TraoPrepBot/1.0 (+https://github.com/trao-prep)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
          ...options.headers,
        },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error(`FETCH_TIMEOUT: Request to ${validatedUrl.toString()} timed out`);
      }
      throw new Error(
        `FETCH_ERROR: Failed to fetch ${validatedUrl.toString()}: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error(`FETCH_ERROR: Redirect without Location header from ${currentUrl}`);
      }
      redirectCount++;
      if (redirectCount > maxRedirects) {
        throw new Error(`TOO_MANY_REDIRECTS: Exceeded ${maxRedirects} redirects`);
      }
      currentUrl = new URL(location, validatedUrl).toString();
      continue;
    }

    const rawContentType = response.headers.get("content-type") ?? "text/plain";
    const mime = rawContentType.split(";")[0].trim().toLowerCase();
    const isAllowed = allowedContentTypes.some((allowed) => mime === allowed || mime.startsWith(allowed));

    if (!isAllowed && response.ok) {
      throw new Error(`UNSUPPORTED_CONTENT_TYPE: Disallowed content-type "${mime}"`);
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader && Number(contentLengthHeader) > maxBytes) {
      throw new Error(`RESPONSE_TOO_LARGE: Content-Length exceeds ${maxBytes} bytes`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      return {
        url: validatedUrl.toString(),
        status: response.status,
        contentType: mime,
        body: "",
      };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new Error(`RESPONSE_TOO_LARGE: Stream exceeded ${maxBytes} bytes`);
        }
        chunks.push(value);
      }
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const text = new TextDecoder("utf-8", { fatal: false }).decode(merged);
    return {
      url: validatedUrl.toString(),
      status: response.status,
      contentType: mime,
      body: text,
    };
  }
}
