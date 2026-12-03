import * as cheerio from "cheerio";

export interface PublicDiscussionItem {
  source: string;
  title: string;
  url: string;
  snippet: string;
}

export interface PublicDiscussionResult {
  found: boolean;
  items: PublicDiscussionItem[];
  warnings: string[];
}

/**
 * Searches public developer & interview discussions for a company using
 * unauthenticated, non-paywalled sources (Hacker News Algolia API + best-effort
 * DuckDuckGo HTML fallback), failing gracefully when nothing is found.
 */
export async function searchPublicDiscussions(
  companyName: string,
  companyUrl: string
): Promise<PublicDiscussionResult> {
  const cleanCompany = normalizeCompanySearchTerm(companyName, companyUrl);
  if (!cleanCompany || cleanCompany === "localhost") {
    return {
      found: false,
      items: [],
      warnings: ["Skipped external public discussion search for local/unnamed company."],
    };
  }

  const items: PublicDiscussionItem[] = [];
  const warnings: string[] = [];

  // 1. Hacker News Algolia Search API (fast, reliable JSON, zero auth required)
  try {
    const query = encodeURIComponent(`${cleanCompany} interview`);
    const hnUrl = `https://hn.algolia.com/api/v1/search?query=${query}&tags=(story,comment)&hitsPerPage=8`;
    const resp = await fetch(hnUrl, {
      signal: AbortSignal.timeout(6000),
      headers: { "User-Agent": "TraoPrepBot/1.0" },
    });

    if (resp.ok) {
      const json = (await resp.json()) as {
        hits?: Array<{
          objectID?: string;
          title?: string;
          story_title?: string;
          comment_text?: string;
          story_text?: string;
          url?: string;
        }>;
      };

      const companyRegex = new RegExp(`\\b${escapeRegex(cleanCompany)}\\b`, "i");
      for (const hit of json.hits ?? []) {
        const title = hit.title || hit.story_title || "Hacker News discussion";
        const rawBody = stripHtml(hit.comment_text || hit.story_text || "");
        const combined = `${title} ${rawBody}`;
        if (!companyRegex.test(combined)) continue;

        items.push({
          source: "Hacker News",
          title: title.slice(0, 140),
          url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID ?? ""}`,
          snippet: (rawBody || title).slice(0, 420),
        });
        if (items.length >= 4) break;
      }
    } else {
      warnings.push(`Hacker News search returned HTTP ${resp.status}.`);
    }
  } catch (err) {
    warnings.push(
      `Public discussion search (HN) unavailable: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }

  // 2. Best-effort DuckDuckGo HTML search if HN yielded fewer than 2 items
  if (items.length < 2) {
    try {
      const ddgQuery = encodeURIComponent(`"${cleanCompany}" interview process engineering`);
      const ddgUrl = `https://html.duckduckgo.com/html/?q=${ddgQuery}`;
      const resp = await fetch(ddgUrl, {
        signal: AbortSignal.timeout(6000),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
          Accept: "text/html",
        },
      });

      if (resp.ok) {
        const html = await resp.text();
        const $ = cheerio.load(html);
        const companyRegex = new RegExp(`\\b${escapeRegex(cleanCompany)}\\b`, "i");

        const seenUrls = new Set(items.map((it) => it.url));
        $(".result").each((_, el) => {
          if (items.length >= 5) return;
          const title = $(el).find(".result__title").text().replace(/\s+/g, " ").trim();
          const snippet = $(el).find(".result__snippet").text().replace(/\s+/g, " ").trim();
          const rawHref = $(el).find(".result__a").attr("href") || "";
          const cleanUrl = unwrapDuckDuckGoUrl(rawHref);
          if (!title || !snippet || !cleanUrl) return;
          if (!companyRegex.test(`${title} ${snippet}`)) return;
          if (seenUrls.has(cleanUrl)) return;
          seenUrls.add(cleanUrl);

          items.push({
            source: "Web Search",
            title: title.slice(0, 140),
            url: cleanUrl,
            snippet: snippet.slice(0, 420),
          });
        });
      }
    } catch {
      // Best-effort only; never fail generation if search engine blocks
    }
  }

  return {
    found: items.length > 0,
    items,
    warnings,
  };
}

function normalizeCompanySearchTerm(companyName: string, companyUrl: string): string {
  const trimmed = companyName.trim();
  if (trimmed && trimmed.toLowerCase() !== "unknown" && trimmed.toLowerCase() !== "the company") {
    return trimmed;
  }
  try {
    const parsed = new URL(companyUrl);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      const firstSegment = parsed.pathname.split("/").filter(Boolean)[0];
      return firstSegment || "localhost";
    }
    return host.split(".")[0] || "";
  } catch {
    return "";
  }
}

function stripHtml(html: string): string {
  if (!html) return "";
  return cheerio.load(html).text().replace(/\s+/g, " ").trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Unwraps DuckDuckGo HTML redirect URLs (e.g. `//duckduckgo.com/l/?uddg=https%3A...`)
 * into clean https/http destination URLs, stripping tracking parameters.
 */
export function unwrapDuckDuckGoUrl(rawHref: string): string {
  const trimmed = rawHref.trim();
  if (!trimmed) return "";
  try {
    const normalized = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
    const parsed = new URL(normalized, "https://duckduckgo.com");
    if (parsed.hostname.includes("duckduckgo.com") && parsed.searchParams.has("uddg")) {
      const target = parsed.searchParams.get("uddg") ?? "";
      const targetUrl = new URL(target);
      if (targetUrl.protocol === "http:" || targetUrl.protocol === "https:") {
        return targetUrl.toString();
      }
      return "";
    }
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}
