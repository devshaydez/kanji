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
  it("no 2D character anywhere; climb is a real articulated 3D model", () => {
    for (const f of ["components/Climb.tsx","components/Guide.tsx","components/CheckIn.tsx","components/Reader.tsx","components/Mountain.tsx","components/Hero.tsx"])
      expect(read(f)).not.toContain("LofiYeti");
    expect(read("components/Climb.tsx")).toContain("Yeti3D");
    expect(read("components/Climb.tsx")).not.toContain("trail-route");
    const yeti = read("components/Yeti3D.tsx");
    expect(yeti).toContain('import("three")');
    expect(yeti).toContain("poseLeg");
    expect(yeti).toContain("CYCLE_PERCENT");
    expect(yeti).toContain("InstancedMesh"); // footprint trail, not a line
    expect(yeti).toContain("prefers-reduced-motion");
    expect(yeti).toContain("src={logo}"); // WebGL fallback is the original logo
  });
  it("expedition marker still mirrored toward its summit", () => {
    const css = read("app/globals.css");
    expect(css).toMatch(/\.mate\.you img\{transform:scaleX\(-1\)\}/);
    expect(css).not.toContain("route-walked");
  });
});
