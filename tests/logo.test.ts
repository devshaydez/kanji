import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

function tsxFiles(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

describe("one logo or yeti mark per screen", () => {
  it("keeps the AppShell header logo opt-in and off the sign-in gate", () => {
    const shell = read("components/AppShell.tsx");
    expect(shell).toContain("showLogo = false");
    expect(shell).toContain("showLogo && (open || signed !== false)");
  });

  it("does not repeat the logo beside hero, climb or journal content", () => {
    expect(read("components/Hero.tsx")).not.toContain("src={logo}");
    expect(read("components/GoalFlow.tsx")).not.toContain("src={logo}");
    expect(read("app/journal/page.tsx")).not.toContain("src={logo}");
    expect(read("app/materials/page.tsx")).toContain("cover: mountain");
  });

  it("uses the animated character, not the static logo, in climb and companion spots", () => {
    for (const file of ["components/Climb.tsx", "components/Mountain.tsx", "components/Guide.tsx", "components/CheckIn.tsx", "components/Reader.tsx"]) {
      expect(read(file)).toContain("LofiYeti");
      expect(read(file)).not.toContain("src={logo}");
    }
    const yeti = read("components/LofiYeti.tsx");
    expect(yeti).toContain("lofi-book");
    expect(yeti).toContain("scarf-tail");
    expect(read("components/Climb.tsx")).toContain("SnowWind");
    expect(read("app/globals.css")).toContain("prefers-reduced-motion");
  });

  it("limits direct logo renders to single-mark components and screens", () => {
    const files = [...tsxFiles("app"), ...tsxFiles("components")]
      .filter((path) => read(path).includes("src={logo}"))
      .sort();
    expect(files).toEqual([
      "app/not-found.tsx",
      "app/signin/page.tsx",
      "components/AppShell.tsx",
      "components/Closing.tsx",
    ]);
  });
});
