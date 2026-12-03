export interface DiscoveredLink {
  url: string;
  anchorText: string;
  contextText: string;
}

export interface RankedLink extends DiscoveredLink {
  score: number;
  matchedSignals: string[];
  bucket: "hiring" | "company" | "engineering";
}

const HIRING_KEYWORDS: Array<[RegExp, number, string]> = [
  [/\b(interview|interviewing|hiring|recruit|recruiting|recruitment)\b/i, 40, "hiring"],
  [/\b(career|careers|jobs|openings|positions|join-us|join-our-team|work-with-us)\b/i, 34, "careers"],
  [/\b(handbook|people|talent|application|process)\b/i, 24, "handbook"],
];

const ENGINEERING_KEYWORDS: Array<[RegExp, number, string]> = [
  [/\b(engineering|tech|developers|architecture|platform|tech-blog|eng-blog|docs|documentation)\b/i, 24, "engineering"],
  [/\b(culture|values|principles|team|how-we-work|life-at)\b/i, 20, "culture"],
  [/\b(case-studies|case-study|blog|news|stories)\b/i, 14, "blog"],
];

const COMPANY_KEYWORDS: Array<[RegExp, number, string]> = [
  [/\b(about|about-us|company|mission|who-we-are|overview)\b/i, 24, "about"],
  [/\b(product|products|solutions|what-we-do|features|docs|documentation)\b/i, 16, "product"],
];

const NEGATIVE_KEYWORDS: Array<[RegExp, number]> = [
  [/\b(login|signin|sign-in|signup|sign-up|register|auth|forgot-password)\b/i, -80],
  [/\b(privacy|terms|legal|cookie|gdpr|compliance|security-policy|eula)\b/i, -70],
  [/\b(pricing|checkout|cart|billing|invoice|status|support|help-center)\b/i, -40],
  [/\.(pdf|png|jpg|jpeg|gif|svg|webp|zip|tar|gz|mp4|mp3|css|js|xml)$/i, -100],
];

/**
 * Dynamically scores and ranks discovered links on a company site based on URL
 * path segments, anchor text, and surrounding DOM context—without relying on a
 * fixed list of guessed paths.
 */
export function rankDiscoveredLinks(
  links: DiscoveredLink[],
  baseUrl: URL,
  visitedUrls: Set<string>
): RankedLink[] {
  const seenNormalized = new Set<string>();
  const ranked: RankedLink[] = [];

  for (const link of links) {
    let parsed: URL;
    try {
      parsed = new URL(link.url, baseUrl);
    } catch {
      continue;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
    if (!isSameSite(parsed.hostname, baseUrl.hostname)) continue;

    parsed.hash = "";
    const normalized = parsed.toString();
    if (visitedUrls.has(normalized) || seenNormalized.has(normalized)) continue;
    seenNormalized.add(normalized);

    const pathAndQuery = `${parsed.pathname} ${parsed.search}`.replace(/[/_-]+/g, " ");
    const anchor = link.anchorText.trim();
    const context = link.contextText.trim();
    const combined = `${pathAndQuery} ${anchor} ${context}`;

    let score = 0;
    const matchedSignals: string[] = [];

    for (const [pattern, weight, label] of HIRING_KEYWORDS) {
      if (pattern.test(pathAndQuery) || pattern.test(anchor)) {
        score += weight;
        matchedSignals.push(label);
      } else if (pattern.test(context)) {
        score += Math.round(weight * 0.45);
        matchedSignals.push(`${label}:ctx`);
      }
    }

    for (const [pattern, weight, label] of ENGINEERING_KEYWORDS) {
      if (pattern.test(pathAndQuery) || pattern.test(anchor)) {
        score += weight;
        matchedSignals.push(label);
      }
    }

    for (const [pattern, weight, label] of COMPANY_KEYWORDS) {
      if (pattern.test(pathAndQuery) || pattern.test(anchor)) {
        score += weight;
        matchedSignals.push(label);
      }
    }

    for (const [pattern, penalty] of NEGATIVE_KEYWORDS) {
      if (pattern.test(parsed.pathname) || pattern.test(anchor)) {
        score += penalty;
      }
    }

    // Prefer concise, high-signal pages over deeply nested archive/pagination URLs
    const depth = parsed.pathname.split("/").filter(Boolean).length;
    if (depth >= 1 && depth <= 3) score += 5;
    if (depth > 5) score -= 12;
    if (parsed.search.length > 0) score -= 6;

    if (score <= 0) continue;

    const bucket: RankedLink["bucket"] = matchedSignals.some(
      (s) => s.startsWith("hiring") || s.startsWith("careers") || s.startsWith("handbook")
    )
      ? "hiring"
      : matchedSignals.some((s) => s === "engineering" || s === "culture" || s === "blog")
      ? "engineering"
      : "company";

    ranked.push({
      url: normalized,
      anchorText: anchor,
      contextText: context,
      score,
      matchedSignals: [...new Set(matchedSignals)],
      bucket,
    });
  }

  return ranked.sort((a, b) => b.score - a.score);
}

function isSameSite(candidateHost: string, rootHost: string): boolean {
  const a = candidateHost.toLowerCase().replace(/^www\./, "");
  const b = rootHost.toLowerCase().replace(/^www\./, "");
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}
