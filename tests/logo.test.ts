import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
describe("original supplied logo, prototype placement", () => {
  it("header logo always present, companion spots use original logo image", () => {
    expect(read("components/AppShell.tsx")).toContain('<img className="logo" src={logo}');
    for (const f of ["components/Hero.tsx","components/Guide.tsx","components/CheckIn.tsx","components/Reader.tsx","components/Mountain.tsx","app/journal/page.tsx"])
      expect(read(f)).toContain("src={logo}");
    expect(read("app/materials/page.tsx")).toContain("cover: logo");
  });
  it("no 2D SVG character anywhere; climb uses 3D walk sprite only", () => {
    for (const f of ["components/Climb.tsx","components/Guide.tsx","components/CheckIn.tsx","components/Reader.tsx","components/Mountain.tsx","components/Hero.tsx"])
      expect(read(f)).not.toContain("LofiYeti");
    expect(read("components/Climb.tsx")).toContain("YetiWalk");
    expect(read("components/YetiWalk.tsx")).toContain("yeti-walk-");
    expect(read("components/YetiWalk.tsx")).toContain("prefers-reduced-motion");
  });
});
