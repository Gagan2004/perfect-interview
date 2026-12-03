import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crawlCompanySite } from "../src/crawler/siteCrawler.js";
import { unwrapDuckDuckGoUrl } from "../src/research/publicDiscussion.js";
import { validateExternalUrl } from "../src/security/urlGuard.js";

describe("URL SSRF guard", () => {
  it("blocks loopback, private, and cloud metadata addresses when allowPrivateHosts is false", async () => {
    await expect(validateExternalUrl("http://127.0.0.1:8080/", { allowPrivateHosts: false })).rejects.toThrow(/SSRF_BLOCKED/);
    await expect(validateExternalUrl("http://localhost:3000/", { allowPrivateHosts: false })).rejects.toThrow(/SSRF_BLOCKED/);
    await expect(validateExternalUrl("http://169.254.169.254/latest/meta-data", { allowPrivateHosts: false })).rejects.toThrow(/SSRF_BLOCKED/);
    await expect(validateExternalUrl("http://10.0.0.5/", { allowPrivateHosts: false })).rejects.toThrow(/SSRF_BLOCKED/);
    await expect(validateExternalUrl("ftp://example.com/", { allowPrivateHosts: false })).rejects.toThrow(/INVALID_URL/);
  });

  it("allows localhost when allowPrivateHosts is true", async () => {
    const u = await validateExternalUrl("http://127.0.0.1:8099/acme/", {
      allowPrivateHosts: true,
    });
    expect(u.hostname).toBe("127.0.0.1");
  });
});

describe("crawlCompanySite", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("User-agent: *\nDisallow: /private-careers\n");
        return;
      }
      if (req.url === "/acme/") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`
          <html><body>
            <h1>Acme Corp</h1>
            <p>Cloud infrastructure platform.</p>
            <a href="handbook/how-we-hire">How We Hire</a>
            <a href="about">About Us</a>
            <a href="private-careers">Private Careers</a>
            <a href="missing-page">Broken Careers Link</a>
          </body></html>
        `);
        return;
      }
      if (req.url === "/acme/handbook/how-we-hire") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end("<html><body><h1>Interview Process</h1><p>3 stages: intro, pairing, architecture.</p></body></html>");
        return;
      }
      if (req.url === "/acme/about") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end("<html><body><h1>About Acme</h1><p>Founded in 2022 to simplify deployments.</p></body></html>");
        return;
      }
      res.writeHead(404, { "Content-Type": "text/html" });
      res.end("Not found");
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}/acme/`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("discovers relative hiring paths dynamically, respects robots.txt, and reports 404s non-fatally", async () => {
    const result = await crawlCompanySite(baseUrl, {
      allowPrivateHosts: true,
      maxPages: 5,
      minDelayMs: 10,
    });

    expect(result.reachable).toBe(true);
    expect(result.pagesUsed.some((u) => u.endsWith("/acme/handbook/how-we-hire"))).toBe(true);
    expect(result.pagesUsed.some((u) => u.endsWith("/acme/about"))).toBe(true);
    expect(result.pagesUsed.some((u) => u.includes("private-careers"))).toBe(false);
    expect(result.warnings.some((w) => w.includes("404") || w.includes("missing-page"))).toBe(true);
  });
});

describe("unwrapDuckDuckGoUrl", () => {
  it("unwraps protocol-relative DuckDuckGo uddg redirect links into clean URLs", () => {
    const raw =
      "//duckduckgo.com/l/?uddg=https%3A%2F%2Fdocs.qwikbuild.com%2F&rut=2b12d4b151c826a4376ef731f6fa7cc8";
    expect(unwrapDuckDuckGoUrl(raw)).toBe("https://docs.qwikbuild.com/");
    expect(unwrapDuckDuckGoUrl("https://qwikbuild.com/about")).toBe(
      "https://qwikbuild.com/about"
    );
    expect(unwrapDuckDuckGoUrl("javascript:alert(1)")).toBe("");
  });
});
