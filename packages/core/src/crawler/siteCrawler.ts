import * as cheerio from "cheerio";
import { sleep } from "../llm/gateway.js";
import { safeFetchText } from "../security/urlGuard.js";
import { DiscoveredLink, rankDiscoveredLinks } from "./linkRanker.js";
import { parseRobotsTxt, RobotsPolicy } from "./robots.js";

export interface CrawledPage {
  url: string;
  title: string;
  bucket: "homepage" | "hiring" | "company" | "engineering";
  text: string;
}

export interface CrawlResult {
  companyUrl: string;
  reachable: boolean;
  pages: CrawledPage[];
  pagesUsed: string[];
  warnings: string[];
}

export interface CrawlOptions {
  allowPrivateHosts?: boolean;
  maxPages?: number;
  minDelayMs?: number;
}

/**
 * Extracts readable main text and clean anchor links from an HTML document,
 * stripping navigation chrome, scripts, and styles.
 */
export function extractPageContent(
  html: string,
  pageUrl: string
): { title: string; text: string; links: DiscoveredLink[] } {
  const $ = cheerio.load(html);
  const title = $("title").first().text().replace(/\s+/g, " ").trim();

  // Extract links before stripping nav/footer because hiring/about links often live in header/footer
  const links: DiscoveredLink[] = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) {
      return;
    }
    const anchorText = $(el).text().replace(/\s+/g, " ").trim();
    const parentText = $(el).parent().text().replace(/\s+/g, " ").trim().slice(0, 140);
    links.push({
      url: new URL(href, pageUrl).toString(),
      anchorText,
      contextText: parentText,
    });
  });

  $("script, style, noscript, svg, iframe, template").remove();
  // Remove obvious boilerplate only if main/article exists so sparse pages aren't emptied
  const mainContainer = $("main, article, [role='main']").first();
  const rootEl = mainContainer.length > 0 && mainContainer.text().trim().length > 120
    ? mainContainer
    : $("body");

  if (rootEl.is("body")) {
    $("nav, footer, header").remove();
  }

  const rawText = (rootEl.text() || $.root().text())
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    title,
    text: rawText.slice(0, 10_000),
    links,
  };
}

/**
 * Politeness-aware website crawler that inspects robots.txt, fetches the homepage,
 * dynamically ranks discovered links (following relative links), and collects
 * company & hiring pages while handling unreachable or 404 targets non-fatally.
 */
export async function crawlCompanySite(
  rawUrl: string,
  options: CrawlOptions = {}
): Promise<CrawlResult> {
  const allowPrivateHosts = options.allowPrivateHosts ?? false;
  const maxPages = options.maxPages ?? 6;
  const baseMinDelayMs = options.minDelayMs ?? 250;

  const warnings: string[] = [];
  const pages: CrawledPage[] = [];
  const visited = new Set<string>();

  let rootUrl: URL;
  try {
    rootUrl = new URL(rawUrl.trim());
  } catch {
    return {
      companyUrl: rawUrl,
      reachable: false,
      pages: [],
      pagesUsed: [],
      warnings: [`Invalid company URL "${rawUrl}" — skipped site crawl.`],
    };
  }

  // 1. Check robots.txt
  let robotsPolicy: RobotsPolicy = { isAllowed: () => true, crawlDelayMs: 0 };
  try {
    const robotsUrl = new URL("/robots.txt", rootUrl.origin).toString();
    const robotsResp = await safeFetchWithRetry(robotsUrl, {
      allowPrivateHosts,
      timeoutMs: 5000,
      maxBytes: 256 * 1024,
    });
    if (robotsResp.status >= 200 && robotsResp.status < 300) {
      robotsPolicy = parseRobotsTxt(robotsResp.body);
    }
  } catch {
    // Missing or unreadable robots.txt is normal; proceed conservatively
  }

  const politeDelayMs = Math.max(baseMinDelayMs, robotsPolicy.crawlDelayMs);

  // 2. Fetch homepage (exact company_url given)
  const startUrlStr = rootUrl.toString();
  if (!robotsPolicy.isAllowed(rootUrl.pathname)) {
    warnings.push(`robots.txt disallows crawling ${rootUrl.pathname}.`);
    return {
      companyUrl: startUrlStr,
      reachable: true,
      pages: [],
      pagesUsed: [],
      warnings,
    };
  }

  let homepageResp;
  try {
    homepageResp = await safeFetchWithRetry(startUrlStr, { allowPrivateHosts });
  } catch (err) {
    warnings.push(
      `Company site unreachable (${err instanceof Error ? err.message : String(err)}).`
    );
    return {
      companyUrl: startUrlStr,
      reachable: false,
      pages: [],
      pagesUsed: [],
      warnings,
    };
  }

  if (homepageResp.status >= 400) {
    warnings.push(`Company homepage returned HTTP ${homepageResp.status}.`);
    return {
      companyUrl: startUrlStr,
      reachable: false,
      pages: [],
      pagesUsed: [],
      warnings,
    };
  }

  visited.add(startUrlStr);
  visited.add(homepageResp.url);

  const effectiveBaseUrl = new URL(homepageResp.url);
  const homeExtracted = extractPageContent(homepageResp.body, homepageResp.url);
  if (homeExtracted.text.length > 0) {
    pages.push({
      url: homepageResp.url,
      title: homeExtracted.title || effectiveBaseUrl.hostname,
      bucket: "homepage",
      text: homeExtracted.text,
    });
  }

  // 3. Dynamically rank discovered links and crawl top candidates (depth 2 support)
  let candidates = rankDiscoveredLinks(homeExtracted.links, effectiveBaseUrl, visited);

  // Prioritize hiring/engineering diversity alongside top company info
  while (pages.length < maxPages && candidates.length > 0) {
    const next = pickNextDiverseCandidate(candidates, pages);
    if (!next) break;

    candidates = candidates.filter((c) => c.url !== next.url);
    visited.add(next.url);

    let candidateUrl: URL;
    try {
      candidateUrl = new URL(next.url);
    } catch {
      continue;
    }

    if (!robotsPolicy.isAllowed(candidateUrl.pathname)) {
      warnings.push(`Skipped ${next.url} due to robots.txt disallow.`);
      continue;
    }

    await sleep(politeDelayMs);

    try {
      const resp = await safeFetchWithRetry(next.url, { allowPrivateHosts });
      if (resp.status >= 400) {
        warnings.push(`Skipped ${next.url} (HTTP ${resp.status}).`);
        continue;
      }

      visited.add(resp.url);
      const extracted = extractPageContent(resp.body, resp.url);
      if (extracted.text.length > 40) {
        pages.push({
          url: resp.url,
          title: extracted.title || next.anchorText || next.url,
          bucket: next.bucket,
          text: extracted.text,
        });
      }

      // Discover second-hop links (e.g. /handbook -> /handbook/hiring)
      const secondHop = rankDiscoveredLinks(extracted.links, new URL(resp.url), visited);
      for (const link of secondHop) {
        if (!candidates.some((c) => c.url === link.url)) {
          candidates.push(link);
        }
      }
      candidates.sort((a, b) => b.score - a.score);
    } catch (err) {
      warnings.push(
        `Skipped ${next.url} (${err instanceof Error ? err.message : String(err)}).`
      );
    }
  }

  return {
    companyUrl: startUrlStr,
    reachable: true,
    pages,
    pagesUsed: pages.map((p) => p.url),
    warnings,
  };
}

function pickNextDiverseCandidate<T extends { bucket: string; score: number }>(
  candidates: T[],
  pages: CrawledPage[]
): T | undefined {
  if (candidates.length === 0) return undefined;
  const hasHiring = pages.some((p) => p.bucket === "hiring");
  if (!hasHiring) {
    const bestHiring = candidates.find((c) => c.bucket === "hiring");
    if (bestHiring) return bestHiring;
  }
  return candidates[0];
}

async function safeFetchWithRetry(
  url: string,
  opts: { allowPrivateHosts: boolean; timeoutMs?: number; maxBytes?: number }
) {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await safeFetchText(url, {
        allowPrivateHosts: opts.allowPrivateHosts,
        timeoutMs: opts.timeoutMs ?? 8000,
        maxBytes: opts.maxBytes ?? 1_500_000,
      });
      if (resp.status === 429 || resp.status >= 500) {
        if (attempt < 2) {
          await sleep(600 * Math.pow(2, attempt));
          continue;
        }
      }
      return resp;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const msg = lastError.message;
      // Do not retry SSRF or unsupported content-type errors
      if (
        msg.startsWith("SSRF_BLOCKED") ||
        msg.startsWith("INVALID_URL") ||
        msg.startsWith("UNSUPPORTED_CONTENT_TYPE")
      ) {
        throw lastError;
      }
      if (attempt < 2) {
        await sleep(500 * Math.pow(2, attempt));
      }
    }
  }
  throw lastError ?? new Error(`Failed to fetch ${url}`);
}
