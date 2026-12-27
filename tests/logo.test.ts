import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
describe("Shay generated logo and lantern mountain", () => {
  it("header logo always present, companion spots use generated logo image", () => {
    expect(read("components/AppShell.tsx")).toContain('<img className="logo" src={logo}');
    for (const f of ["components/Hero.tsx","components/Guide.tsx","components/CheckIn.tsx","components/Reader.tsx","components/Mountain.tsx","app/journal/page.tsx"])
      expect(read(f)).toContain("src={logo}");
    expect(read("app/materials/page.tsx")).toContain("cover: logo");
  });
  it("no 2D SVG character anywhere; climb uses 8-frame flipbook only", () => {
    for (const f of ["components/Climb.tsx","components/Guide.tsx","components/CheckIn.tsx","components/Reader.tsx","components/Mountain.tsx","components/Hero.tsx"])
      expect(read(f)).not.toContain("LofiYeti");
    expect(read("components/Climb.tsx")).toContain("YetiWalk");
    const walk = read("components/YetiWalk.tsx");
    expect(walk).toContain("yeti-flip-");
    expect(walk).toContain("[1, 2, 3, 4, 5, 6, 7, 8]");
    expect(walk).toContain("STRIDE_PERCENT");
    expect(walk).toContain("yeti-rest.webp");
    expect(walk).toContain("prefers-reduced-motion");
  });
  it("logo and mountain point at the generated assets", () => {
    const data = read("frontend/data.ts");
    expect(data).toContain('export const logo = "/assets/logo-yeti.webp"');
    expect(data).toContain('export const mountain = "/assets/mountain-lantern.webp"');
    expect(read("app/layout.tsx")).toContain("/assets/share-yeti.jpg");
  });
  it("climb yeti faces the summit: rendered frames face up-left, expedition marker mirrored", () => {
    const css = read("app/globals.css");
    expect(css).not.toMatch(/\.yeti-walk\{[^}]*transform:scaleX\(-1\)/);
    expect(css).toMatch(/\.mate\.you img\{transform:scaleX\(-1\)\}/);
  });
});
