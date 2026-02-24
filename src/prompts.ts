import * as p from "@clack/prompts";
import color from "picocolors";
import type {
  BehaviorPolicy,
  DetectedContext,
  Engine,
  Ecosystem,
  WizardConfig,
  WorkflowId,
} from "./types.ts";
import { ECOSYSTEM_COMMANDS } from "./types.ts";

export function showDetected(ctx: DetectedContext): void {
  const lines: string[] = [];

  if (ctx.projectName) lines.push(`  Project:    ${color.cyan(ctx.projectName)}`);
  if (ctx.ecosystem !== "other") lines.push(`  Ecosystem:  ${color.cyan(formatEcosystem(ctx.ecosystem))}`);
  if (ctx.buildCommands.length > 0) lines.push(`  Build:      ${color.dim(ctx.buildCommands[0]!.command)}`);
  if (ctx.testCommands.length > 0) lines.push(`  Test:       ${color.dim(ctx.testCommands[0]!.command)}`);
  if (ctx.repoOwner && ctx.repoName) lines.push(`  Repo:       ${color.dim(`${ctx.repoOwner}/${ctx.repoName}`)}`);
  if (ctx.directories.length > 0) lines.push(`  Structure:  ${color.dim(ctx.directories.join("/ ") + "/")}`);

  if (lines.length > 0) {
    p.note(lines.join("\n"), "Detected");
  } else {
    p.note("  Could not auto-detect project details.\n  You will be prompted for all values.", "No project files found");
  }
}

export async function runMinimalPrompts(
  ctx: DetectedContext,
): Promise<WizardConfig> {
  const engine = await promptEngine();
  return buildConfig(ctx, { engine });
}

export async function runFullPrompts(
  ctx: DetectedContext,
): Promise<WizardConfig> {
  const projectName = await p.text({
    message: "Project name?",
    initialValue: ctx.projectName ?? "",
    placeholder: "my-project",
    validate: (v) => (v.length === 0 ? "Project name is required" : undefined),
  });
  if (p.isCancel(projectName)) return cancelAndExit();

  const description = await p.text({
    message: "One-line description?",
    initialValue: ctx.description ?? "",
    placeholder: "A brief description of your project",
  });
  if (p.isCancel(description)) return cancelAndExit();

  const ecosystem = await p.select({
    message: "Primary ecosystem?",
    initialValue: ctx.ecosystem,
    options: [
      { value: "deno" as const, label: "Deno / TypeScript" },
      { value: "node" as const, label: "Node.js / TypeScript" },
      { value: "rust" as const, label: "Rust" },
      { value: "python" as const, label: "Python" },
      { value: "go" as const, label: "Go" },
      { value: "ruby" as const, label: "Ruby" },
      { value: "other" as const, label: "Other / Multi-language" },
    ],
  });
  if (p.isCancel(ecosystem)) return cancelAndExit();

  const workflows = await p.multiselect({
    message: "Which workflows to install?",
    initialValues: ["issue-triage", "pr-review", "weekly-status", "repo-assist"] as WorkflowId[],
    options: [
      { value: "issue-triage" as const, label: "Issue Triage", hint: "auto-label new issues" },
      { value: "pr-review" as const, label: "PR Review", hint: "review code, run tests" },
      { value: "weekly-status" as const, label: "Weekly Status", hint: "weekly status report" },
      { value: "doc-sync" as const, label: "Doc Sync", hint: "detect stale docs" },
      { value: "repo-assist" as const, label: "Repo Assist", hint: "daily maintenance, /repo-assist command" },
    ],
    required: true,
  });
  if (p.isCancel(workflows)) return cancelAndExit();

  const engine = await promptEngine();

  const behaviorPolicy = await p.select({
    message: "How should the assistant behave?",
    initialValue: "balanced" as const,
    options: [
      { value: "conservative" as const, label: "Conservative", hint: "minimal comments, high confidence only" },
      { value: "balanced" as const, label: "Balanced (recommended)", hint: "moderate confidence, helpful comments" },
      { value: "proactive" as const, label: "Proactive", hint: "active suggestions, more frequent comments" },
    ],
  });
  if (p.isCancel(behaviorPolicy)) return cancelAndExit();

  const architecture = await p.text({
    message: "Describe your architecture (modules and paths). Leave empty for auto-discovery.",
    initialValue: "",
    placeholder: "- **API**: src/api/ - REST endpoints\n- **Models**: src/models/ - data layer",
  });
  if (p.isCancel(architecture)) return cancelAndExit();

  const conventions = await p.text({
    message: "Coding conventions to enforce? Leave empty for auto-discovery.",
    initialValue: "",
    placeholder: "Strict TypeScript, no any, Result types for errors",
  });
  if (p.isCancel(conventions)) return cancelAndExit();

  const labelsInput = await p.text({
    message: "Project-specific labels (comma-separated)? Leave empty for generic only.",
    initialValue: "",
    placeholder: "api, frontend, database, auth",
  });
  if (p.isCancel(labelsInput)) return cancelAndExit();

  const offLimitsInput = await p.text({
    message: "Files or directories the agent should never modify? (comma-separated)",
    initialValue: "",
    placeholder: "secrets/, .env, vendor/",
  });
  if (p.isCancel(offLimitsInput)) return cancelAndExit();

  const componentLabels = labelsInput
    ? labelsInput.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const offLimitsPaths = offLimitsInput
    ? offLimitsInput.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return buildConfig(ctx, {
    projectName: projectName as string,
    description: description as string,
    ecosystem: ecosystem as Ecosystem,
    engine,
    workflows: workflows as WorkflowId[],
    behaviorPolicy: behaviorPolicy as BehaviorPolicy,
    architecture: architecture as string,
    conventions: conventions as string,
    componentLabels,
    offLimitsPaths,
  });
}

async function promptEngine(): Promise<Engine> {
  const engine = await p.select({
    message: "Which AI engine?",
    initialValue: "claude" as const,
    options: [
      { value: "claude" as const, label: "Claude", hint: "requires ANTHROPIC_API_KEY" },
      { value: "copilot" as const, label: "GitHub Copilot", hint: "requires COPILOT_GITHUB_TOKEN" },
      { value: "codex" as const, label: "OpenAI Codex", hint: "requires OPENAI_API_KEY" },
      { value: "gemini" as const, label: "Google Gemini", hint: "requires GEMINI_API_KEY" },
    ],
  });
  if (p.isCancel(engine)) return cancelAndExit();
  return engine as Engine;
}

function buildConfig(
  ctx: DetectedContext,
  overrides: Partial<WizardConfig> & { engine: Engine },
): WizardConfig {
  const ecosystem = overrides.ecosystem ?? ctx.ecosystem;
  const bashCommands = [
    ...ctx.buildCommands.map((c) => c.command),
    ...ctx.testCommands.map((c) => c.command),
    ...ctx.lintCommands.map((c) => c.command),
  ];

  // If no commands detected, use ecosystem defaults
  const commands = bashCommands.length > 0
    ? bashCommands
    : [...(ECOSYSTEM_COMMANDS[ecosystem] ?? ECOSYSTEM_COMMANDS.other)];

  return {
    projectName: overrides.projectName ?? ctx.projectName ?? "my-project",
    description: overrides.description ?? ctx.description ?? "",
    ecosystem,
    engine: overrides.engine,
    workflows: overrides.workflows ?? [
      "issue-triage",
      "pr-review",
      "weekly-status",
      "repo-assist",
    ],
    behaviorPolicy: overrides.behaviorPolicy ?? "balanced",
    architecture: overrides.architecture ?? "",
    conventions: overrides.conventions ?? "",
    componentLabels: overrides.componentLabels ?? [],
    offLimitsPaths: overrides.offLimitsPaths ?? [],
    bashCommands: [...new Set(commands)], // deduplicate
    buildCommand: ctx.buildCommands[0]?.command ?? "",
    testCommand: ctx.testCommands[0]?.command ?? "",
    lintCommand: ctx.lintCommands[0]?.command ?? "",
  };
}

function cancelAndExit(): never {
  p.cancel("Setup cancelled.");
  Deno.exit(0);
}

function formatEcosystem(eco: Ecosystem): string {
  const names: Record<Ecosystem, string> = {
    node: "Node.js / TypeScript",
    deno: "Deno / TypeScript",
    rust: "Rust",
    python: "Python",
    go: "Go",
    ruby: "Ruby",
    other: "Other",
  };
  return names[eco];
}
