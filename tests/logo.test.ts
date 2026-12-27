import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
describe("Shay generated logo and lantern mountain", () => {
  it("no top header logo, companion spots use generated logo image", () => {
    expect(read("components/AppShell.tsx")).not.toContain('className="home"');
    expect(read("components/Hero.tsx")).not.toContain('className="logo"');
    for (const f of ["components/Guide.tsx","components/CheckIn.tsx","components/Reader.tsx","app/journal/page.tsx"])
      expect(read(f)).toContain("src={logo}");
    expect(read("app/materials/page.tsx")).toContain("cover: logo");
  });
  it("no 2D SVG character; climb uses Shay final 45-frame sheet on canvas", () => {
    for (const f of ["components/Climb.tsx","components/Guide.tsx","components/CheckIn.tsx","components/Reader.tsx","components/Mountain.tsx","components/Hero.tsx"])
      expect(read(f)).not.toContain("LofiYeti");
    const climb = read("components/Climb.tsx");
    expect(climb).toContain("yeti-walk-sheet.webp");
    expect(climb).toContain("climb-canvas");
    expect(climb).toContain("prefers-reduced-motion");
    const engine = read("frontend/climb.ts");
    expect(engine).toContain("n: 45");
    expect(engine).toContain("rest: 37");
    expect(engine).toContain("LANTERN_CAMPS = [0, 2, 10, 14, 21]");
  });
  it("logo and mountain point at the generated assets", () => {
    const data = read("frontend/data.ts");
    expect(data).toContain('export const logo = "/assets/logo-yeti.webp"');
    expect(data).toContain('export const mountain = "/assets/mountain-lantern.webp"');
    expect(read("app/layout.tsx")).toContain("/assets/share-yeti.jpg");
  });
  it("expedition marker uses the walk sheet rest frame", () => {
    expect(read("app/globals.css")).toContain(".mate.you .yeti-sprite");
    expect(read("components/Mountain.tsx")).toContain("yeti-sprite");
  });
});
