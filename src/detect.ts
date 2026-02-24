import { exists } from "@std/fs";
import { join } from "@std/path";
import { parse as parseToml } from "@std/toml";
import type { DetectedCommand, DetectedContext, Ecosystem } from "./types.ts";

export async function detectContext(dir: string): Promise<DetectedContext> {
  const [
    ecosystem,
    projectName,
    description,
    buildCommands,
    testCommands,
    lintCommands,
    directories,
    hasExistingWorkflows,
    existingDocs,
    linterConfigs,
    strictTypeChecking,
    repoInfo,
  ] = await Promise.all([
    detectEcosystem(dir),
    detectProjectName(dir),
    detectDescription(dir),
    detectBuildCommands(dir),
    detectTestCommands(dir),
    detectLintCommands(dir),
    detectDirectories(dir),
    exists(join(dir, ".github", "workflows")),
    detectDocs(dir),
    detectLinterConfigs(dir),
    detectStrictTypeChecking(dir),
    detectRepoInfo(dir),
  ]);

  return {
    projectName,
    description,
    ecosystem,
    repoOwner: repoInfo.owner,
    repoName: repoInfo.name,
    buildCommands,
    testCommands,
    lintCommands,
    directories,
    hasExistingWorkflows,
    existingDocs,
    linterConfigs,
    strictTypeChecking,
  };
}

async function detectEcosystem(dir: string): Promise<Ecosystem> {
  const checks: Array<[string, Ecosystem]> = [
    ["deno.json", "deno"],
    ["deno.jsonc", "deno"],
    ["Cargo.toml", "rust"],
    ["go.mod", "go"],
    ["pyproject.toml", "python"],
    ["setup.py", "python"],
    ["Gemfile", "ruby"],
    ["package.json", "node"],
  ];

  for (const [file, eco] of checks) {
    if (await exists(join(dir, file))) return eco;
  }
  return "other";
}

async function detectProjectName(dir: string): Promise<string | undefined> {
  // Try deno.json
  const denoName = await readJsonField(join(dir, "deno.json"), "name");
  if (typeof denoName === "string") return stripScope(denoName);

  // Try package.json
  const pkgName = await readJsonField(join(dir, "package.json"), "name");
  if (typeof pkgName === "string") return stripScope(pkgName);

  // Try Cargo.toml
  const cargoName = await readTomlField(join(dir, "Cargo.toml"), [
    "package",
    "name",
  ]);
  if (cargoName) return cargoName;

  // Try go.mod
  const goMod = await safeReadText(join(dir, "go.mod"));
  if (goMod) {
    const match = goMod.match(/^module\s+(.+)/m);
    if (match?.[1]) {
      const parts = match[1].trim().split("/");
      return parts[parts.length - 1];
    }
  }

  // Try pyproject.toml
  const pyName = await readTomlField(join(dir, "pyproject.toml"), [
    "project",
    "name",
  ]);
  if (pyName) return pyName;

  return undefined;
}

async function detectDescription(dir: string): Promise<string | undefined> {
  // Try package.json description
  const pkgDesc = await readJsonField(join(dir, "package.json"), "description");
  if (typeof pkgDesc === "string") return pkgDesc;

  // Try deno.json description
  const denoDesc = await readJsonField(join(dir, "deno.json"), "description");
  if (typeof denoDesc === "string") return denoDesc;

  // Try pyproject.toml
  const pyDesc = await readTomlField(join(dir, "pyproject.toml"), [
    "project",
    "description",
  ]);
  if (pyDesc) return pyDesc;

  // Try Cargo.toml
  const cargoDesc = await readTomlField(join(dir, "Cargo.toml"), [
    "package",
    "description",
  ]);
  if (cargoDesc) return cargoDesc;

  // Try first meaningful paragraph of README
  const readme = await safeReadText(join(dir, "README.md"));
  if (readme) {
    const lines = readme.split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (
        trimmed.length > 20 &&
        !trimmed.startsWith("#") &&
        !trimmed.startsWith("!") &&
        !trimmed.startsWith("[") &&
        !trimmed.startsWith("```")
      ) {
        return trimmed.length > 120 ? trimmed.slice(0, 120) + "..." : trimmed;
      }
    }
  }

  return undefined;
}

async function detectBuildCommands(dir: string): Promise<readonly DetectedCommand[]> {
  const commands: DetectedCommand[] = [];

  const denoTasks = await readJsonField(join(dir, "deno.json"), "tasks");
  if (denoTasks && typeof denoTasks === "object") {
    const tasks = denoTasks as Record<string, unknown>;
    if ("check" in tasks) commands.push({ command: "deno task check", source: "deno.json tasks.check" });
    if ("build" in tasks) commands.push({ command: "deno task build", source: "deno.json tasks.build" });
  }

  const scripts = await readJsonField(join(dir, "package.json"), "scripts");
  if (scripts && typeof scripts === "object") {
    const s = scripts as Record<string, unknown>;
    if ("build" in s) commands.push({ command: "npm run build", source: "package.json scripts.build" });
  }

  if (await exists(join(dir, "Cargo.toml"))) {
    commands.push({ command: "cargo check", source: "Cargo.toml" });
  }

  if (await exists(join(dir, "go.mod"))) {
    commands.push({ command: "go build ./...", source: "go.mod" });
  }

  return commands;
}

async function detectTestCommands(dir: string): Promise<readonly DetectedCommand[]> {
  const commands: DetectedCommand[] = [];

  const denoTasks = await readJsonField(join(dir, "deno.json"), "tasks");
  if (denoTasks && typeof denoTasks === "object") {
    const tasks = denoTasks as Record<string, unknown>;
    if ("test" in tasks) commands.push({ command: "deno task test", source: "deno.json tasks.test" });
  }

  const scripts = await readJsonField(join(dir, "package.json"), "scripts");
  if (scripts && typeof scripts === "object") {
    const s = scripts as Record<string, unknown>;
    if ("test" in s) commands.push({ command: "npm test", source: "package.json scripts.test" });
  }

  if (await exists(join(dir, "Cargo.toml"))) {
    commands.push({ command: "cargo test", source: "Cargo.toml" });
  }

  if (await exists(join(dir, "go.mod"))) {
    commands.push({ command: "go test ./...", source: "go.mod" });
  }

  if (await exists(join(dir, "pyproject.toml")) || await exists(join(dir, "pytest.ini"))) {
    commands.push({ command: "pytest", source: "pyproject.toml" });
  }

  if (await exists(join(dir, "Gemfile"))) {
    const gemfile = await safeReadText(join(dir, "Gemfile"));
    if (gemfile?.includes("rspec")) {
      commands.push({ command: "bundle exec rspec", source: "Gemfile (rspec)" });
    }
  }

  return commands;
}

async function detectLintCommands(dir: string): Promise<readonly DetectedCommand[]> {
  const commands: DetectedCommand[] = [];

  const denoTasks = await readJsonField(join(dir, "deno.json"), "tasks");
  if (denoTasks && typeof denoTasks === "object") {
    const tasks = denoTasks as Record<string, unknown>;
    if ("lint" in tasks) commands.push({ command: "deno task lint", source: "deno.json tasks.lint" });
  }

  const scripts = await readJsonField(join(dir, "package.json"), "scripts");
  if (scripts && typeof scripts === "object") {
    const s = scripts as Record<string, unknown>;
    if ("lint" in s) commands.push({ command: "npm run lint", source: "package.json scripts.lint" });
  }

  if (await exists(join(dir, "Cargo.toml"))) {
    commands.push({ command: "cargo clippy", source: "Cargo.toml" });
  }

  if (await exists(join(dir, "go.mod"))) {
    commands.push({ command: "go vet ./...", source: "go.mod" });
  }

  return commands;
}

async function detectDirectories(dir: string): Promise<readonly string[]> {
  const candidates = [
    "src", "lib", "app", "cmd", "internal", "pkg", "cli",
    "test", "tests", "spec", "docs", "examples", "scripts",
  ];
  const found: string[] = [];
  for (const d of candidates) {
    if (await exists(join(dir, d))) found.push(d);
  }
  return found;
}

async function detectDocs(dir: string): Promise<readonly string[]> {
  const candidates = [
    "README.md", "CLAUDE.md", "AGENTS.md", "CONTRIBUTING.md",
    "ARCHITECTURE.md", "docs/README.md",
  ];
  const found: string[] = [];
  for (const f of candidates) {
    if (await exists(join(dir, f))) found.push(f);
  }
  return found;
}

async function detectLinterConfigs(dir: string): Promise<readonly string[]> {
  const candidates = [
    ".eslintrc", ".eslintrc.js", ".eslintrc.json", ".eslintrc.yml",
    "eslint.config.js", "eslint.config.mjs",
    ".prettierrc", ".prettierrc.json", "prettier.config.js",
    "biome.json", "biome.jsonc",
    "rustfmt.toml", ".rustfmt.toml",
    ".rubocop.yml",
    "ruff.toml", ".ruff.toml",
    ".editorconfig",
  ];
  const found: string[] = [];
  for (const f of candidates) {
    if (await exists(join(dir, f))) found.push(f);
  }
  return found;
}

async function detectStrictTypeChecking(dir: string): Promise<boolean> {
  const tsconfig = await safeReadText(join(dir, "tsconfig.json"));
  if (tsconfig) {
    try {
      // Strip comments for JSON parse (naive approach)
      const cleaned = tsconfig.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      const opts = parsed["compilerOptions"];
      if (opts && typeof opts === "object") {
        return (opts as Record<string, unknown>)["strict"] === true;
      }
    } catch {
      // ignore parse errors
    }
  }

  const denoJson = await safeReadText(join(dir, "deno.json"));
  if (denoJson) {
    try {
      const parsed = JSON.parse(denoJson) as Record<string, unknown>;
      const opts = parsed["compilerOptions"];
      if (opts && typeof opts === "object") {
        return (opts as Record<string, unknown>)["strict"] === true;
      }
    } catch {
      // ignore
    }
  }

  return false;
}

async function detectRepoInfo(
  dir: string,
): Promise<{ owner: string | undefined; name: string | undefined }> {
  try {
    const cmd = new Deno.Command("git", {
      args: ["remote", "get-url", "origin"],
      cwd: dir,
      stdout: "piped",
      stderr: "null",
    });
    const output = await cmd.output();
    if (output.success) {
      const url = new TextDecoder().decode(output.stdout).trim();
      // Match github.com/owner/repo or github.com:owner/repo
      const match = url.match(/github\.com[:/]([^/]+)\/([^/.]+)/);
      if (match?.[1] && match?.[2]) {
        return { owner: match[1], name: match[2] };
      }
    }
  } catch {
    // not a git repo or git not available
  }
  return { owner: undefined, name: undefined };
}

// --- Helpers ---

async function safeReadText(path: string): Promise<string | undefined> {
  try {
    return await Deno.readTextFile(path);
  } catch {
    return undefined;
  }
}

async function readJsonField(path: string, field: string): Promise<unknown> {
  const text = await safeReadText(path);
  if (!text) return undefined;
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return parsed[field];
  } catch {
    return undefined;
  }
}

async function readTomlField(
  path: string,
  keys: readonly string[],
): Promise<string | undefined> {
  const text = await safeReadText(path);
  if (!text) return undefined;
  try {
    let obj: unknown = parseToml(text);
    for (const key of keys) {
      if (obj && typeof obj === "object" && key in (obj as Record<string, unknown>)) {
        obj = (obj as Record<string, unknown>)[key];
      } else {
        return undefined;
      }
    }
    return typeof obj === "string" ? obj : undefined;
  } catch {
    return undefined;
  }
}

function stripScope(name: string): string {
  return name.startsWith("@") ? name.split("/")[1] ?? name : name;
}
