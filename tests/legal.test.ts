import { describe, expect, it } from "vitest";
import { GET as privacy } from "../app/privacy/route";
import { GET as terms } from "../app/terms/route";

describe("legal pages", () => {
  it("privacy serves honest HTML", async () => {
    const res = privacy();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    expect(html).toContain("<h1>Privacy Policy</h1>");
    expect(html).toContain("26 December 2026");
    expect(html).toContain("test money");
    expect(html).toContain("Enoki zkLogin");
    expect(html).toContain("Gemini");
    expect(html).toContain("free tier");
    expect(html).toContain("Seal");
    expect(html).toContain("Walrus");
    expect(html).toContain("Supabase Postgres");
    expect(html).toContain("does not sell your data");
    expect(html).toContain("delete-my-data");
    expect(html).toContain("github.com/devshaydez/kanji/issues");
    expect(html).not.toContain("@gmail.com");
    expect(html).toContain("0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c");
    expect(html).toContain("no LOFI token");
    expect(html).toContain("right to share this material");
    expect(html).toContain("text recognition");
    expect(html).toContain("report");
    expect(html).not.toContain("—");
  });

  it("terms serve honest HTML", async () => {
    const res = terms();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    expect(html).toContain("<h1>Terms of Use</h1>");
    expect(html).toContain("26 December 2026");
    expect(html).toContain("Sui test network");
    expect(html).toContain("no real-world value");
    expect(html).toContain("pending payout");
    expect(html).toContain("Lofi Foundation");
    expect(html).toContain("0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c");
    expect(html).toContain("discourage faking");
    expect(html).toContain("provided as-is");
    expect(html).toContain("github.com/devshaydez/kanji/issues");
    expect(html).not.toContain("@gmail.com");
    expect(html).not.toContain("—");
  });
});
