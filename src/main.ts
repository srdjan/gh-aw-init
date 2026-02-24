import * as p from "@clack/prompts";
import color from "picocolors";
import { detectContext } from "./detect.ts";
import { showDetected, runMinimalPrompts, runFullPrompts } from "./prompts.ts";
import { generateFiles } from "./generate.ts";
import { compile, checkGhAw } from "./compile.ts";
import { ENGINE_SECRETS } from "./types.ts";

const VERSION = "0.1.0";

async function main(): Promise<void> {
  const args = parseArgs(Deno.args);

  if (args.help) {
    printHelp();
    Deno.exit(0);
  }

  if (args.version) {
    console.log(`gh-aw-init v${VERSION}`);
    Deno.exit(0);
  }

  p.intro(color.bgCyan(color.black(" aw-init ")));

  // Check prerequisites
  const hasGhAw = await checkGhAw();
  if (!hasGhAw) {
    p.cancel(
      "gh-aw is not installed. Run:\n" +
      "  gh extension install github/gh-aw",
    );
    Deno.exit(1);
  }

  // Phase 1: Scan
  const s = p.spinner();
  s.start("Scanning repository...");
  const ctx = await detectContext(Deno.cwd());
  s.stop("Scan complete.");

  // Phase 2: Show detected
  showDetected(ctx);

  let config;

  if (args.yes) {
    // Non-interactive: use all defaults with Claude
    config = await runMinimalPrompts(ctx);
    // Override engine from flag
    config = { ...config, engine: args.engine ?? "claude" as const };
  } else {
    // Interactive: ask gating question
    const useRecommended = await p.confirm({
      message: "Use recommended setup?",
      active: "Yes, install all workflows with detected settings",
      inactive: "No, let me customize",
      initialValue: true,
    });
    if (p.isCancel(useRecommended)) {
      p.cancel("Setup cancelled.");
      Deno.exit(0);
    }

    if (useRecommended) {
      config = await runMinimalPrompts(ctx);
    } else {
      config = await runFullPrompts(ctx);
    }
  }

  // Phase 4: Generate
  s.start("Generating workflows...");
  const written = await generateFiles(Deno.cwd(), config);
  s.stop(`Generated ${written.length} files.`);

  for (const f of written) {
    p.log.success(color.dim(f));
  }

  // Phase 4b: Compile
  s.start("Compiling workflows...");
  const result = await compile();
  if (result.ok) {
    s.stop(`Compiled: ${result.errors} errors, ${result.warnings} warnings.`);
  } else {
    s.stop("Compilation failed.");
    p.log.error(result.output);
  }

  // Phase 5: Next steps
  const secret = ENGINE_SECRETS[config.engine];
  p.note(
    [
      `1. Set your API key:`,
      `   ${color.cyan(`gh aw secrets set ${secret}`)}`,
      ``,
      `2. Commit and push:`,
      `   ${color.dim("git add .github/ .gitattributes")}`,
      `   ${color.dim('git commit -m "feat: add agentic workflows via aw-pack"')}`,
      `   ${color.dim("git push")}`,
      ``,
      `3. Test a workflow:`,
      `   ${color.cyan(`gh aw run ${config.workflows[0]}`)}`,
      ``,
      `Edit ${color.underline(".github/workflows/shared/repo-context.md")} to refine.`,
    ].join("\n"),
    "Next steps",
  );

  p.outro("Setup complete!");
}

// --- Arg parsing ---

type Args = {
  readonly help: boolean;
  readonly version: boolean;
  readonly yes: boolean;
  readonly engine: "claude" | "copilot" | "codex" | "gemini" | undefined;
};

function parseArgs(raw: readonly string[]): Args {
  let help = false;
  let version = false;
  let yes = false;
  let engine: Args["engine"] = undefined;

  for (let i = 0; i < raw.length; i++) {
    const arg = raw[i];
    if (arg === "--help" || arg === "-h") help = true;
    else if (arg === "--version" || arg === "-v") version = true;
    else if (arg === "--yes" || arg === "-y") yes = true;
    else if (arg === "--engine" || arg === "-e") {
      const next = raw[i + 1];
      if (next === "claude" || next === "copilot" || next === "codex" || next === "gemini") {
        engine = next;
        i++;
      }
    }
  }

  return { help, version, yes, engine };
}

function printHelp(): void {
  console.log(`
${color.bold("gh-aw-init")} - Interactive setup wizard for aw-pack agentic workflows

${color.bold("USAGE")}
  gh aw-init [options]

${color.bold("OPTIONS")}
  -h, --help       Show this help message
  -v, --version    Show version
  -y, --yes        Accept all detected defaults (non-interactive)
  -e, --engine     AI engine: claude, copilot, codex, gemini (default: claude)

${color.bold("EXAMPLES")}
  gh aw-init                     Interactive setup wizard
  gh aw-init --yes               Quick setup with defaults
  gh aw-init --yes -e copilot    Quick setup with GitHub Copilot

${color.bold("WHAT IT DOES")}
  1. Scans your repository to detect ecosystem, commands, and structure
  2. Prompts for policies: which workflows, behavior, conventions
  3. Generates customized workflow files in .github/workflows/
  4. Compiles workflows via gh aw compile

${color.bold("MORE INFO")}
  https://github.com/srdjan/aw-pack
`);
}

main();
