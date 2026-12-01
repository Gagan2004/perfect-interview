export interface RobotsPolicy {
  isAllowed(pathname: string): boolean;
  crawlDelayMs: number;
}

interface Rule {
  type: "allow" | "disallow";
  pattern: string;
}

/**
 * Parses robots.txt for wildcard (*) or TraoPrepBot user-agent directives.
 */
export function parseRobotsTxt(raw: string, botName = "traoprepbot"): RobotsPolicy {
  const lines = raw.split(/\r?\n/);
  const starRules: Rule[] = [];
  const botRules: Rule[] = [];
  let starCrawlDelayMs = 0;
  let botCrawlDelayMs = 0;

  let activeAgents: string[] = [];
  let seenDirectiveInGroup = false;

  for (const rawLine of lines) {
    const commentIdx = rawLine.indexOf("#");
    const line = (commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine).trim();
    if (!line) {
      if (seenDirectiveInGroup) {
        activeAgents = [];
        seenDirectiveInGroup = false;
      }
      continue;
    }

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (key === "user-agent") {
      if (seenDirectiveInGroup) {
        activeAgents = [];
        seenDirectiveInGroup = false;
      }
      activeAgents.push(value.toLowerCase());
      continue;
    }

    seenDirectiveInGroup = true;
    const matchesBot = activeAgents.some((a) => a === botName || botName.includes(a));
    const matchesStar = activeAgents.includes("*");

    if (key === "disallow" || key === "allow") {
      const rule: Rule = { type: key, pattern: value };
      if (matchesBot) botRules.push(rule);
      else if (matchesStar) starRules.push(rule);
    } else if (key === "crawl-delay") {
      const seconds = Number(value);
      if (!Number.isNaN(seconds) && seconds >= 0) {
        const ms = Math.min(3000, Math.ceil(seconds * 1000));
        if (matchesBot) botCrawlDelayMs = ms;
        else if (matchesStar) starCrawlDelayMs = ms;
      }
    }
  }

  const effectiveRules = botRules.length > 0 ? botRules : starRules;
  const crawlDelayMs = botRules.length > 0 ? botCrawlDelayMs : starCrawlDelayMs;

  return {
    crawlDelayMs,
    isAllowed(pathname: string): boolean {
      let bestMatchLength = -1;
      let allowed = true;

      for (const rule of effectiveRules) {
        if (rule.type === "disallow" && rule.pattern === "") {
          continue;
        }
        if (matchesRobotsPattern(pathname, rule.pattern)) {
          if (rule.pattern.length > bestMatchLength) {
            bestMatchLength = rule.pattern.length;
            allowed = rule.type === "allow";
          } else if (rule.pattern.length === bestMatchLength && rule.type === "allow") {
            allowed = true;
          }
        }
      }

      return allowed;
    },
  };
}

function matchesRobotsPattern(pathname: string, pattern: string): boolean {
  if (!pattern) return false;
  const endAnchored = pattern.endsWith("$");
  const core = endAnchored ? pattern.slice(0, -1) : pattern;
  const escaped = core
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  const regex = new RegExp(`^${escaped}${endAnchored ? "$" : ""}`);
  return regex.test(pathname);
}
