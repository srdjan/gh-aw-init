# gh-aw-init User Guide

Interactive setup wizard for [aw-pack](https://github.com/srdjan/aw-pack) agentic workflows. Scans your repository, detects your ecosystem, prompts for policies, and generates customized GitHub Agentic Workflow files.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Walkthrough: Recommended Setup](#walkthrough-recommended-setup)
- [Walkthrough: Custom Setup](#walkthrough-custom-setup)
- [Non-Interactive Mode](#non-interactive-mode)
- [What Gets Generated](#what-gets-generated)
- [Behavior Policies](#behavior-policies)
- [Supported Ecosystems](#supported-ecosystems)
- [CLI Reference](#cli-reference)
- [After Installation](#after-installation)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

You need two tools installed before running the wizard:

1. **GitHub CLI** (`gh`) - [install instructions](https://cli.github.com/)
2. **GitHub Agentic Workflows** (`gh-aw`) - the agentic workflow compiler

```
$ gh extension install github/gh-aw
```

Verify both are working:

```
$ gh --version
gh version 2.65.0 (2025-01-15)

$ gh aw version
gh-aw v0.3.1
```

## Installation

Install as a GitHub CLI extension:

```
$ gh extension install srdjan/gh-aw-init
```

After installation, the wizard is available as `gh aw-init`.

Alternatively, run directly with Deno (no installation required):

```
$ deno run --allow-read --allow-write --allow-run --allow-env \
    https://raw.githubusercontent.com/srdjan/gh-aw-init/main/src/main.ts
```

---

## Quick Start

For users who want sensible defaults with zero configuration:

```
$ cd my-project
$ gh aw-init --yes
```

This accepts all detected settings and installs every workflow with Claude as the AI engine. See [Non-Interactive Mode](#non-interactive-mode) for details.

---

## Walkthrough: Recommended Setup

This walkthrough shows the most common path: accepting the detected defaults with one customization (engine selection). Run the wizard from your project root:

```
$ cd my-project
$ gh aw-init
```

### Phase 1: Scan

The wizard scans your repository to detect the ecosystem, build commands, project structure, and git remote info. This takes about one second.

```
┌  aw-init
│
◇  Scan complete.
```

### Phase 2: Detected Values

The wizard displays everything it found. These values will be used to generate your workflows.

```
├───────────────────────────────────────────────────────╮
│                                                       │
│  Detected                                             │
│                                                       │
│    Project:    my-api                                 │
│    Ecosystem:  Go                                     │
│    Build:      go build ./...                         │
│    Test:       go test ./...                          │
│    Repo:       acme/my-api                            │
│    Structure:  cmd/ internal/ pkg/ docs/ tests/       │
│                                                       │
├───────────────────────────────────────────────────────╯
```

What each field means:

| Field | Source | Used for |
|---|---|---|
| Project | `go.mod` module path, `package.json` name, `deno.json` name, etc. | repo-context.md project section |
| Ecosystem | Detected from manifest files (`go.mod`, `Cargo.toml`, `deno.json`, etc.) | Bash allowlist in workflows |
| Build | First build command found in manifest | repo-context.md build command |
| Test | First test command found in manifest | repo-context.md test command |
| Repo | `git remote get-url origin` | Not used in generation; shown for confirmation |
| Structure | Common directories that exist (`src/`, `lib/`, `cmd/`, `test/`, etc.) | Not used in generation; shown for confirmation |

If no project files are found, the wizard displays a different message and drops into the full customization path:

```
├───────────────────────────────────────────────────────╮
│                                                       │
│  No project files found                               │
│                                                       │
│    Could not auto-detect project details.             │
│    You will be prompted for all values.               │
│                                                       │
├───────────────────────────────────────────────────────╯
```

### Phase 3a: Gating Question

The wizard asks a single gating question to determine whether to use defaults or expand into full customization:

```
│
◆  Use recommended setup?
│  ● Yes, install all workflows with detected settings
│  ○ No, let me customize
```

Selecting **Yes** installs all five workflows (issue-triage, pr-review, weekly-status, doc-sync, repo-assist) with the balanced behavior policy and all detected settings. You only need to pick your AI engine.

### Phase 3b: Engine Selection

```
│
◆  Which AI engine?
│  ● Claude  (requires ANTHROPIC_API_KEY)
│  ○ GitHub Copilot  (requires COPILOT_GITHUB_TOKEN)
│  ○ OpenAI Codex  (requires OPENAI_API_KEY)
│  ○ Google Gemini  (requires GEMINI_API_KEY)
```

This determines the `engine:` field in every generated workflow and which API key secret you need to set.

### Phase 4: Generate and Compile

The wizard generates customized workflow files and runs `gh aw compile` to produce the compiled GitHub Actions YAML:

```
│
◇  Generated 7 files.
│
│  ✓  .github/workflows/shared/repo-context.md
│  ✓  .github/workflows/issue-triage.md
│  ✓  .github/workflows/pr-review.md
│  ✓  .github/workflows/weekly-status.md
│  ✓  .github/workflows/doc-sync.md
│  ✓  .github/workflows/repo-assist.md
│  ✓  .gitattributes
│
◇  Compiled: 0 errors, 0 warnings.
```

### Phase 5: Next Steps

The wizard prints the exact commands you need to activate your workflows:

```
├───────────────────────────────────────────────────────╮
│                                                       │
│  Next steps                                           │
│                                                       │
│  1. Set your API key:                                 │
│     gh aw secrets set ANTHROPIC_API_KEY               │
│                                                       │
│  2. Commit and push:                                  │
│     git add .github/ .gitattributes                   │
│     git commit -m "feat: add agentic workflows"       │
│     git push                                          │
│                                                       │
│  3. Test a workflow:                                  │
│     gh aw run issue-triage                            │
│                                                       │
│  Edit .github/workflows/shared/repo-context.md        │
│  to refine.                                           │
│                                                       │
├───────────────────────────────────────────────────────╯
│
└  Setup complete!
```

That is the entire recommended setup path: one confirm, one engine selection, done.

---

## Walkthrough: Custom Setup

Selecting "No, let me customize" at the gating question expands into 8 prompts that give you full control over every aspect of the installation.

### Prompt 1: Project Name

```
◆  Project name?
│  my-api
│
```

Pre-filled with the detected name. Edit or accept.

### Prompt 2: Description

```
◆  One-line description?
│  REST API for widget management
│
```

Pre-filled from `package.json` description, README first paragraph, or `pyproject.toml` description if found. Used in the `repo-context.md` project section.

### Prompt 3: Ecosystem

```
◆  Primary ecosystem?
│  ● Go
│  ○ Deno / TypeScript
│  ○ Node.js / TypeScript
│  ○ Rust
│  ○ Python
│  ○ Ruby
│  ○ Other / Multi-language
```

Pre-selected to the detected ecosystem. This determines the default bash allowlist for workflows. If your project uses multiple languages, select the primary one; the wizard includes detected commands from all ecosystems it finds.

### Prompt 4: Workflow Selection

```
◆  Which workflows to install?
│  ◼ Issue Triage  (auto-label new issues)
│  ◼ PR Review  (review code, run tests)
│  ◼ Weekly Status  (weekly status report)
│  ◻ Doc Sync  (detect stale docs)
│  ◼ Repo Assist  (daily maintenance, /repo-assist command)
```

Use space to toggle, enter to confirm. Four workflows are pre-selected by default. Doc Sync is excluded from the default selection because it creates PRs on every push to main, which some teams find noisy.

Each workflow and what it does:

| Workflow | Trigger | What it does |
|---|---|---|
| Issue Triage | Issue opened/reopened | Labels issues, posts triage comment |
| PR Review | PR opened/updated | Reviews code, runs tests, submits review |
| Weekly Status | Monday schedule + manual | Creates weekly summary issue |
| Doc Sync | Push to main | Opens draft PR if docs are stale |
| Repo Assist | Daily + manual + `/repo-assist` | Maintenance: stale PRs, welcomes, CI fixes, labels |

### Prompt 5: AI Engine

Same as the recommended path. See [Engine Selection](#phase-3b-engine-selection) above.

### Prompt 6: Behavior Policy

```
◆  How should the assistant behave?
│  ○ Conservative  (minimal comments, high confidence only)
│  ● Balanced (recommended)  (moderate confidence, helpful comments)
│  ○ Proactive  (active suggestions, more frequent comments)
```

This controls the rate limits in `safe-outputs` across all workflows. See [Behavior Policies](#behavior-policies) for the exact numbers.

### Prompt 7: Architecture

```
◆  Describe your architecture (modules and paths).
│  Leave empty for auto-discovery.
│
│  - **Handlers**: internal/handlers/ - HTTP request handlers
│  - **Services**: internal/services/ - business logic
│  - **Models**: internal/models/ - data structures
│
```

Markdown format. This becomes the Architecture section of `repo-context.md`. The agent uses it to categorize issues and PRs by component. If left empty, the agent discovers architecture at runtime by reading your README, CLAUDE.md, and directory structure.

### Prompt 8: Conventions

```
◆  Coding conventions to enforce?
│  Leave empty for auto-discovery.
│
│  All exported functions must have godoc comments
│  Error wrapping with fmt.Errorf and %w
│  Table-driven tests with t.Run subtests
│
```

These go into the Conventions section of `repo-context.md`. The PR reviewer enforces them. If left empty, the agent infers conventions from linter configs and documentation files.

### Prompt 9: Component Labels

```
◆  Project-specific labels (comma-separated)?
│  Leave empty for generic only.
│
│  handlers, services, models, middleware, migrations
│
```

Added to the `safe-outputs.add-labels.allowed` list in issue-triage and repo-assist workflows, alongside the generic labels (bug, enhancement, question, etc.). The agent can apply these labels to categorize issues by subsystem.

### Prompt 10: Off-Limits Paths

```
◆  Files or directories the agent should never modify?
│  (comma-separated)
│
│  vendor/, .env, secrets/
│
```

Added as an "Off-Limits" section to every workflow that can create PRs (pr-review, doc-sync, repo-assist). The agent will not suggest modifications to these paths.

After the prompts complete, generation and compilation proceed exactly as in the recommended path.

---

## Non-Interactive Mode

The `--yes` flag accepts all defaults without prompting:

```
$ gh aw-init --yes
```

```
┌  aw-init
│
◇  Scan complete.
│
├───────────────────────────────────────────────────────╮
│  Detected                                             │
│                                                       │
│    Project:    my-api                                 │
│    Ecosystem:  Go                                     │
│    Build:      go build ./...                         │
│    Test:       go test ./...                          │
│    Repo:       acme/my-api                            │
│    Structure:  cmd/ internal/ pkg/ tests/             │
├───────────────────────────────────────────────────────╯
│
◇  Generated 7 files.
│
│  ✓  .github/workflows/shared/repo-context.md
│  ✓  .github/workflows/issue-triage.md
│  ✓  .github/workflows/pr-review.md
│  ✓  .github/workflows/weekly-status.md
│  ✓  .github/workflows/doc-sync.md
│  ✓  .github/workflows/repo-assist.md
│  ✓  .gitattributes
│
◇  Compiled: 0 errors, 0 warnings.
│
├───────────────────────────────────────────────────────╮
│  Next steps                                           │
│                                                       │
│  1. Set your API key:                                 │
│     gh aw secrets set ANTHROPIC_API_KEY               │
│                                                       │
│  2. Commit and push:                                  │
│     git add .github/ .gitattributes                   │
│     git commit -m "feat: add agentic workflows"       │
│     git push                                          │
│                                                       │
│  3. Test a workflow:                                  │
│     gh aw run issue-triage                            │
├───────────────────────────────────────────────────────╯
│
└  Setup complete!
```

Defaults used in `--yes` mode:

| Setting | Default |
|---|---|
| Engine | Claude (override with `--engine`) |
| Workflows | All five |
| Behavior policy | Balanced |
| Architecture | Auto-discovery (empty) |
| Conventions | Auto-discovery (empty) |
| Component labels | None (generic only) |
| Off-limits paths | None |
| Bash commands | Detected from manifest, or ecosystem defaults |

Override the engine in non-interactive mode:

```
$ gh aw-init --yes --engine copilot
$ gh aw-init --yes -e gemini
```

---

## What Gets Generated

After running the wizard, your repository will contain:

```
.github/
  workflows/
    shared/
      repo-context.md           # your project context (edit this)
    issue-triage.md             # source workflow
    issue-triage.lock.yml       # compiled GitHub Actions YAML
    pr-review.md
    pr-review.lock.yml
    doc-sync.md
    doc-sync.lock.yml
    weekly-status.md
    weekly-status.lock.yml
    repo-assist.md
    repo-assist.lock.yml
  aw/
    actions-lock.json           # SHA-pinned action dependencies
    imports/                    # cached shared imports
.gitattributes                  # marks .lock.yml as generated
```

The `.md` files are your editable source. The `.lock.yml` files are generated by `gh aw compile` and should never be edited directly. Both must be committed.

### repo-context.md

This is the single most important file for customization. It has four sections that all five workflows import:

```markdown
## Project

my-api - REST API for widget management.

## Architecture

- **Handlers**: internal/handlers/ - HTTP request handlers
- **Services**: internal/services/ - business logic
- **Models**: internal/models/ - data structures

## Component Labels

handlers, services, models, middleware

## Conventions and Build Commands

Conventions:
All exported functions must have godoc comments
Error wrapping with fmt.Errorf and %w

Build: `go build ./...`
Test: `go test ./...`
Lint: `go vet ./...`
```

If you left sections empty during setup, they contain fallback instructions that tell the agent to discover context at runtime. You can always edit this file later and run `gh aw compile` to update.

---

## Behavior Policies

The behavior policy controls rate limits across all workflows. These are the `max` values in the `safe-outputs` section of each workflow:

| Policy | Comments/run | Labels/run | Draft PRs/run | Best for |
|---|---|---|---|---|
| Conservative | 1 | 2 | 1 | High-traffic repos, cautious teams |
| Balanced | 3 | 4 | 2 | Most projects (default) |
| Proactive | 6 | 8 | 3 | Small teams wanting active assistance |

The repo-assist workflow multiplies these values: comments get 2x, labels get 3x (since it handles multiple maintenance tasks per run).

Even at the proactive level, the agent operates within safe-outputs: it cannot exceed these caps, and all write operations go through validated, sandboxed GitHub Actions jobs.

---

## Supported Ecosystems

The wizard detects your ecosystem from manifest files and generates an appropriate bash allowlist:

| Ecosystem | Detected from | Default bash commands |
|---|---|---|
| Deno | `deno.json`, `deno.jsonc` | `deno task check`, `deno task test`, `deno task lint`, `deno fmt --check` |
| Node.js | `package.json` | `npm test`, `npm run build`, `npm run lint`, `yarn test`, `pnpm test` |
| Rust | `Cargo.toml` | `cargo test`, `cargo check`, `cargo clippy`, `cargo build` |
| Go | `go.mod` | `go test ./...`, `go vet ./...`, `go build ./...` |
| Python | `pyproject.toml`, `setup.py` | `pytest`, `python -m pytest`, `ruff check`, `mypy .` |
| Ruby | `Gemfile` | `bundle exec rspec`, `bundle exec rubocop`, `bundle exec rake` |
| Other | (none of the above) | `make test`, `make check`, `make build`, `make lint` |

When the wizard detects specific commands from your manifest (e.g., `deno task check` from `deno.json` tasks), those take priority over the ecosystem defaults. The generated bash allowlist contains only commands relevant to your project.

---

## CLI Reference

```
gh-aw-init - Interactive setup wizard for aw-pack agentic workflows

USAGE
  gh aw-init [options]

OPTIONS
  -h, --help       Show help message
  -v, --version    Show version
  -y, --yes        Accept all detected defaults (non-interactive)
  -e, --engine     AI engine: claude, copilot, codex, gemini (default: claude)

EXAMPLES
  gh aw-init                     Interactive setup wizard
  gh aw-init --yes               Quick setup with defaults
  gh aw-init --yes -e copilot    Quick setup with GitHub Copilot
  gh aw-init --yes -e gemini     Quick setup with Google Gemini
```

---

## After Installation

### Set your API key

The wizard tells you which secret to set based on your engine choice:

```
$ gh aw secrets set ANTHROPIC_API_KEY    # Claude
$ gh aw secrets set COPILOT_GITHUB_TOKEN # GitHub Copilot
$ gh aw secrets set OPENAI_API_KEY       # OpenAI Codex
$ gh aw secrets set GEMINI_API_KEY       # Google Gemini
```

### Commit and push

```
$ git add .github/ .gitattributes
$ git commit -m "feat: add agentic workflows via aw-pack"
$ git push
```

Workflows activate on their respective triggers immediately after pushing.

### Test a workflow

```
$ gh aw run issue-triage       # trigger on-demand
$ gh aw run repo-assist        # trigger maintenance run
$ gh aw trial repo-assist      # run in a temporary clone (safe)
```

### Check status

```
$ gh aw status                 # show all workflows with last run info
$ gh aw logs repo-assist       # download and view recent run logs
```

### Edit and recompile

After editing any `.md` workflow file or `repo-context.md`:

```
$ gh aw compile
```

This regenerates the `.lock.yml` files. Always commit both the `.md` source and the `.lock.yml` output.

### Receive upstream updates

When the aw-pack gets improvements:

```
$ gh aw update                 # update all workflows (3-way merge)
$ gh aw update repo-assist     # update one workflow
```

Your local customizations (repo-context, labels, bash commands) are preserved through a 3-way merge.

---

## Troubleshooting

### "gh-aw is not installed"

```
┌  aw-init
│
✖  gh-aw is not installed. Run:
     gh extension install github/gh-aw
```

Install the gh-aw extension and try again.

### Compilation errors after generation

```
◇  Compilation failed.
│
│  error: invalid label name "my label" in safe-outputs.add-labels.allowed
```

Label names cannot contain spaces. Edit the workflow `.md` file, fix the label, and run `gh aw compile`.

### No project files detected

If the wizard cannot detect your ecosystem, it falls through to the full customization path. You can also use `--yes` mode and then manually edit the generated `repo-context.md` and workflow files.

### Wrong build commands

The wizard detects commands from your manifest files (package.json scripts, deno.json tasks, Cargo.toml, etc.). If the detected commands are wrong, use the custom setup path or edit the `tools.bash` section in the generated workflow files after installation, then run `gh aw compile`.

### Existing workflows

The wizard does not check for or overwrite existing agentic workflow files. If you already have `.github/workflows/issue-triage.md`, the wizard will overwrite it. Back up existing files first if needed.
