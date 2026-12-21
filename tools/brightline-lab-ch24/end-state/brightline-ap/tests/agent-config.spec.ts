// The configuration check's own tests (Lab 23, Tasks 2 and 6): the repository passes, and a copy that breaks
// each rule fails, with words that name the rule. No network, no key.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { checkAgentConfig } from "../scripts/lib/agent-config.ts";
import { builtInstructions, splitMarkdown } from "../scripts/lib/agent-files.ts";

const made: string[] = [];
afterAll(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

/** A copy of the files the check reads, in a new folder. */
function copy(): string {
  const dir = mkdtempSync(join(tmpdir(), "agent-config-"));
  made.push(dir);
  for (const part of ["agents", "environments", "deployments", "prompts", "data/companies.csv", "data/test-people.csv", "src/hosted", "apps/portal/src"])
    cpSync(part, join(dir, part), { recursive: true });
  return dir;
}
const edit = (dir: string, file: string, change: (text: string) => string) =>
  writeFileSync(join(dir, file), change(readFileSync(join(dir, file), "utf8")));

describe("npm run check:agent-config", () => {
  it("passes on the repository, and on a plain copy of it", () => {
    expect(checkAgentConfig(".")).toEqual([]);
    expect(checkAgentConfig(copy())).toEqual([]);
  });
  it("rule 1: fails an environment with no networking at all, and one that is unrestricted", () => {
    const a = copy();
    edit(a, "environments/ap-sandbox.yaml", () => "name: ap-sandbox\nconfig:\n  type: cloud\n");
    expect(checkAgentConfig(a)).toEqual([expect.stringContaining("no networking")]);
    const b = copy();
    edit(b, "environments/ap-sandbox.yaml", (t) => t.replace("type: limited", "type: unrestricted"));
    expect(checkAgentConfig(b)).toEqual([expect.stringContaining("unrestricted")]);
  });
  it("rule 2: fails a built-in tool other than read, glob and grep", () => {
    const a = copy();
    edit(a, "agents/ap-worker.md", (t) => t.replace("      - name: grep\n", "      - name: grep\n        enabled: true\n      - name: bash\n"));
    expect(checkAgentConfig(a)).toEqual([expect.stringContaining("built-in tool bash is on")]);
    const b = copy();
    edit(b, "agents/ap-worker.md", (t) => t.replace("default_config:\n      enabled: false\n    configs:\n      - name: read", "default_config:\n      enabled: true\n    configs:\n      - name: read"));
    expect(checkAgentConfig(b)).toEqual([expect.stringContaining("not off by default")]);
  });
  it("rule 3: fails instructions that name a company or a test person (planted bug 4)", () => {
    const a = copy();
    edit(a, "prompts/ap-worker.hosted.md", (t) => `${t}- You work for Brightline.\n`);
    edit(a, "agents/ap-worker.md", (t) => `${splitMarkdown(t).head}\n${builtInstructions(a).text}`);
    expect(checkAgentConfig(a)).toEqual([expect.stringContaining('name "Brightline"')]);
    const b = copy();
    edit(b, "prompts/ap-worker.hosted.md", (t) => `${t}- Answer for Ana Morales.\n`);
    edit(b, "agents/ap-worker.md", (t) => `${splitMarkdown(t).head}\n${builtInstructions(b).text}`);
    expect(checkAgentConfig(b)).toEqual([expect.stringContaining('name "Ana Morales"')]);
  });
  it("rule 4: fails a second session-create call, and a portal that uses startTestSession (planted bug 9)", () => {
    const a = copy();
    writeFileSync(join(a, "apps/portal/src/shortcut.ts"), "export const go = (c: any) => c.beta.sessions.create({});\n");
    expect(checkAgentConfig(a)).toEqual([expect.stringContaining("apps/portal/src/shortcut.ts: calls the platform's session-create method")]);
    const b = copy();
    writeFileSync(join(b, "apps/portal/src/shortcut.ts"), 'import { startTestSession } from "../../../src/hosted/start-session.ts";\nexport { startTestSession };\n');
    expect(checkAgentConfig(b)).toEqual([expect.stringContaining("startTestSession")]);
  });
  it("rule 5: fails a schedule with its budget removed (planted bug 10)", () => {
    const a = copy();
    edit(a, "deployments/morning-triage.md", (t) => t.replace(/budget:\n  type: limit\n  max_list_cost: .*\n/, ""));
    expect(checkAgentConfig(a)).toEqual([expect.stringContaining("deployments/morning-triage.md: no budget")]);
  });
  it("rule 6: fails a connector whose default is not always_ask, or with a fifth tool on", () => {
    const a = copy();
    edit(a, "agents/ap-worker.md", (t) => t.replace("permission_policy: { type: always_ask }", "permission_policy: { type: always_allow }"));
    expect(checkAgentConfig(a)).toEqual([expect.stringContaining("not off with always_ask")]);
    const b = copy();
    edit(b, "agents/ap-worker.md", (t) => t.replace("skills:\n", "      - { name: flag_invoice, enabled: true, permission_policy: { type: always_ask } }\nskills:\n"));
    expect(checkAgentConfig(b)).toEqual([expect.stringContaining("connector tool flag_invoice is on")]);
  });
  it("fails instructions edited in place, away from the versioned prompt (decision E3)", () => {
    const a = copy();
    edit(a, "agents/ap-worker.md", (t) => t.replace("Never guess one.", "Guess if you must."));
    expect(checkAgentConfig(a)).toEqual([expect.stringContaining("npm run agent:build")]);
  });
  it("builds the instructions with no date and no company, and without 'for each'", () => {
    const { text, from } = builtInstructions(".");
    expect(from).toMatch(/^prompts\/ap-worker\.v\d+\.md$/);
    expect(text).not.toMatch(/Today is|2027|for each/);
    expect(text).toContain("This runtime has no `data/` folder and no command tool.");
  });
  it("leaves the skill's two copies the same (Task 5 uploads it unchanged)", () => {
    expect(readFileSync("skills/invoice-triage/SKILL.md", "utf8")).toBe(readFileSync("plugin/skills/invoice-triage/SKILL.md", "utf8"));
  });
});
