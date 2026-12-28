import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
const read=(p:string)=>readFileSync(p,"utf8");
describe("pre-record fixes",()=>{
 it("sizes Ask Lofi covers",()=>{expect(read("app/globals.css")).toContain(".talkbook .b3{--d:18px");expect(read("app/globals.css")).toContain("width:92px")});
 it("materials details wrap, upload times out and can retry same file",()=>{expect(read("app/globals.css")).toContain(".matrow>span:first-child{flex:1 1 240px");expect(read("client/index.ts")).toContain("AbortSignal.timeout(120000)");expect(read("app/materials/page.tsx")).toContain('e.target.value=""')});
 it("extra check-in question updates total",()=>{const s=read("components/CheckIn.tsx");expect(s).toContain("setTotal(r.totalQuestions)");expect(s).toContain("Math.max(total, n + 1)")});
 it("singular session",()=>{expect(read("components/GoalFlow.tsx")).toContain('session${sessionsNeeded===1?"":"s"}')});
});
