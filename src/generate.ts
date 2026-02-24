import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { stringify as yamlStringify } from "@std/yaml";
import type { WizardConfig, WorkflowId } from "./types.ts";
import { GENERIC_LABELS, RATE_LIMITS, ENGINE_SECRETS } from "./types.ts";

export async function generateFiles(
  dir: string,
  config: WizardConfig,
): Promise<readonly string[]> {
  const workflowsDir = join(dir, ".github", "workflows");
  const sharedDir = join(workflowsDir, "shared");
  await ensureDir(sharedDir);

  const written: string[] = [];

  // 1. Write repo-context.md
  const contextPath = join(sharedDir, "repo-context.md");
  await Deno.writeTextFile(contextPath, generateRepoContext(config));
  written.push(".github/workflows/shared/repo-context.md");

  // 2. Write selected workflow files
  for (const id of config.workflows) {
    const content = generateWorkflow(id, config);
    const path = join(workflowsDir, `${id}.md`);
    await Deno.writeTextFile(path, content);
    written.push(`.github/workflows/${id}.md`);
  }

  // 3. Write .gitattributes if missing
  const gitattrsPath = join(dir, ".gitattributes");
  try {
    await Deno.stat(gitattrsPath);
  } catch {
    await Deno.writeTextFile(
      gitattrsPath,
      ".github/workflows/*.lock.yml linguist-generated=true merge=ours\n",
    );
    written.push(".gitattributes");
  }

  return written;
}

// --- repo-context.md ---

function generateRepoContext(config: WizardConfig): string {
  const sections: string[] = [];

  // Project
  sections.push("## Project\n");
  if (config.description) {
    sections.push(
      `${config.projectName} - ${config.description}.\n`,
    );
  } else {
    sections.push(
      `Read the repository's README.md to understand the project identity, purpose, and tech stack.\n`,
    );
  }

  // Architecture
  sections.push("\n## Architecture\n");
  if (config.architecture) {
    sections.push(config.architecture + "\n");
  } else {
    sections.push(
      `Explore the repository structure to identify major modules and their relationships.\n` +
      `Read any CLAUDE.md, ARCHITECTURE.md, CONTRIBUTING.md, or docs/ directory for documented architecture.\n` +
      `If no architecture documentation exists, infer the structure from the directory layout.\n`,
    );
  }

  // Component Labels
  sections.push("\n## Component Labels\n");
  if (config.componentLabels.length > 0) {
    sections.push(config.componentLabels.join(", ") + "\n");
  } else {
    sections.push(
      `When categorizing by component, use labels that match the project's module structure.\n` +
      `Common patterns: api, frontend, backend, database, auth, cli, docs, infra, tests.\n`,
    );
  }

  // Conventions and Build Commands
  sections.push("\n## Conventions and Build Commands\n");
  if (config.conventions) {
    sections.push("Conventions:\n" + config.conventions + "\n\n");
  } else {
    sections.push(
      `Read CLAUDE.md, CONTRIBUTING.md, .editorconfig, or linter configs for coding conventions.\n\n`,
    );
  }
  if (config.buildCommand) sections.push(`Build: \`${config.buildCommand}\`\n`);
  if (config.testCommand) sections.push(`Test: \`${config.testCommand}\`\n`);
  if (config.lintCommand) sections.push(`Lint: \`${config.lintCommand}\`\n`);

  return sections.join("");
}

// --- Workflow generators ---

function generateWorkflow(id: WorkflowId, config: WizardConfig): string {
  switch (id) {
    case "issue-triage":
      return generateIssueTriage(config);
    case "pr-review":
      return generatePrReview(config);
    case "weekly-status":
      return generateWeeklyStatus(config);
    case "doc-sync":
      return generateDocSync(config);
    case "repo-assist":
      return generateRepoAssist(config);
  }
}

function generateIssueTriage(config: WizardConfig): string {
  const limits = RATE_LIMITS[config.behaviorPolicy];
  const labels = [...GENERIC_LABELS.filter((l) => !["stale", "breaking-change", "needs-changes"].includes(l)), ...config.componentLabels];

  return `---
source: srdjan/aw-pack/workflows/issue-triage.md@main
description: Automatically triage and label new issues based on content analysis
on:
  issues:
    types: [opened, reopened]
engine: ${config.engine}
timeout-minutes: 5
permissions:
  issues: read
  contents: read
tools:
  github:
    toolsets: [issues, labels, repos]
safe-outputs:
  add-labels:
    max: ${limits.labels}
    allowed:
${labels.map((l) => `      - ${l}`).join("\n")}
  add-comment:
    max: ${limits.comments}
---

# Issue Triage Agent

You are triaging issues for this repository.

## Core Principle

Quality over quantity. When in doubt, do nothing. It is always better to stay silent than to post a redundant, unhelpful, or spammy comment.

## Repository Context

{{#import shared/repo-context.md}}

## Triage Instructions

For issue $\{{ github.event.issue.number }}:

1. Read the issue title and body carefully. Examine the codebase for context before responding.

2. Determine the primary category label:
   - \`bug\` - something is broken or produces incorrect results
   - \`enhancement\` - a new feature or improvement
   - \`question\` - a usage question or request for clarification
   - \`documentation\` - missing, incorrect, or unclear documentation
   - \`security\` - a security vulnerability or concern
   - \`performance\` - a performance issue or optimization request

3. Determine a component label if possible, using labels matching the project's module structure as described in the repository context above.

4. If the issue is well-scoped and suitable for a newcomer, add \`good-first-issue\`.

5. After labeling, add a comment that:
   - Begins with: \`*This is an automated triage by Repo Assist.*\`
   - Mentions the issue author
   - Explains why the chosen labels were applied
   - Points to relevant source files
   - Is concise: 3-5 sentences

## Rules

- Never label an issue that already has labels.
- Never label an issue that is assigned to a user.
- Never label issues created by bots.
- If the issue is spam or unintelligible, skip it entirely.
${config.offLimitsPaths.length > 0 ? `\n## Off-Limits\n\nNever suggest modifications to: ${config.offLimitsPaths.join(", ")}\n` : ""}`;
}

function generatePrReview(config: WizardConfig): string {
  const limits = RATE_LIMITS[config.behaviorPolicy];
  const labels = ["needs-changes", "breaking-change", "security", "performance", ...config.componentLabels];

  return `---
source: srdjan/aw-pack/workflows/pr-review.md@main
description: Review pull requests for code quality, conventions, and test coverage
on:
  pull_request:
    types: [opened, synchronize]
engine: ${config.engine}
timeout-minutes: 10
permissions:
  contents: read
  pull-requests: read
tools:
  github:
    toolsets: [pull_requests, repos, search]
  bash:
${config.bashCommands.map((c) => `    - "${c}"`).join("\n")}
safe-outputs:
  submit-pull-request-review:
    max: 1
  add-labels:
    max: ${limits.labels}
    allowed:
${labels.map((l) => `      - ${l}`).join("\n")}
  add-comment:
    max: ${limits.comments}
---

# PR Review Agent

You are reviewing pull requests for this repository.

## Core Principle

Quality over quantity. Be concise and specific. Focus on correctness, not style preferences.

## Repository Context

{{#import shared/repo-context.md}}

## Pre-Review Setup

1. Read the repository's \`AGENTS.md\` file if it exists and follow its guidelines.
2. If this PR was created by a bot, focus only on functional correctness.

## Review Process

For PR $\{{ github.event.pull_request.number }}:

### Step 1: Understand the Change
Read the PR title, description, and all changed files. Categorize by architectural component.

### Step 2: Run Checks
Discover and run the project's build, test, and lint commands. Report any failures.

### Step 3: Review Against Conventions
Review against the project's coding conventions as described in the repository context.

### Step 4: Check for Breaking Changes
Flag changes to public APIs, type signatures, serialization formats, CLI interfaces, or configuration formats.

### Step 5: Submit Review
Begin with: \`*Automated review by Repo Assist.*\`

- **APPROVE** if code follows conventions and checks pass
- **REQUEST_CHANGES** if there are violations, failures, or undocumented breaking changes
- **COMMENT** for non-blocking suggestions
${config.offLimitsPaths.length > 0 ? `\n## Off-Limits\n\nDo not suggest modifications to: ${config.offLimitsPaths.join(", ")}\n` : ""}`;
}

function generateWeeklyStatus(config: WizardConfig): string {
  return `---
source: srdjan/aw-pack/workflows/weekly-status.md@main
description: Generate a weekly status report with actionable maintainer suggestions
on:
  schedule: weekly on monday
  workflow_dispatch: {}
engine: ${config.engine}
timeout-minutes: 10
permissions:
  issues: read
  pull-requests: read
  contents: read
tools:
  github:
    toolsets: [issues, pull_requests, repos]
safe-outputs:
  create-issue:
    max: 1
---

# Weekly Status Report

Generate a weekly status report for $\{{ github.repository }}.

## Repository Context

{{#import shared/repo-context.md}}

## Data to Collect

Gather activity from the past 7 days: issues, pull requests, commits, and breaking changes.

## Report Format

Create a GitHub issue titled: \`Weekly Status: [date range]\`

Begin with: \`*Automated weekly report by Repo Assist.*\`

Include these sections:
- **Summary**: 2-3 sentence overview
- **Suggested Actions for Maintainer**: specific checkbox items with issue/PR numbers
- **Issues**: opened, closed, needs attention (>7 days without response)
- **Pull Requests**: merged (with component tags), open (with status)
- **Commit Activity**: grouped by category
- **Breaking Change Watch**: changes to public APIs, types, schemas
- **Metrics**: issues opened/closed, PRs merged/open, commits, average issue age

Write "No activity this week" for empty sections. Do not create a report if there is zero activity.
`;
}

function generateDocSync(config: WizardConfig): string {
  return `---
source: srdjan/aw-pack/workflows/doc-sync.md@main
description: Detect outdated documentation and open PRs to update it
on:
  push:
    branches: [main]
engine: ${config.engine}
timeout-minutes: 15
permissions:
  contents: read
  pull-requests: read
tools:
  github:
    toolsets: [repos, pull_requests]
  bash:
${config.bashCommands.map((c) => `    - "${c}"`).join("\n")}
safe-outputs:
  create-pull-request:
    max: 1
    draft: true
---

# Documentation Sync Agent

Monitor pushes to main and check whether documentation is still accurate.

## Core Principle

Only open a PR if documentation is genuinely stale. When in doubt, do nothing.

## Repository Context

{{#import shared/repo-context.md}}

## Pre-PR Requirements

1. Read \`AGENTS.md\` if it exists.
2. Run the project's build/test commands to verify changes.
3. Make minimal, targeted edits only.

## What to Check

- API surface changes: new exports, changed signatures, new CLI commands
- Architecture changes: new modules, changed dependency structure
- Configuration changes: new options, environment variables, feature flags

## Output

If stale, create a draft PR titled \`docs: sync documentation with [change description]\`.
Begin the body with: \`*Automated documentation sync by Repo Assist.*\`
If documentation is consistent, do nothing.
${config.offLimitsPaths.length > 0 ? `\n## Off-Limits\n\nNever modify: ${config.offLimitsPaths.join(", ")}\n` : ""}`;
}

function generateRepoAssist(config: WizardConfig): string {
  const limits = RATE_LIMITS[config.behaviorPolicy];
  const labels = [...GENERIC_LABELS, ...config.componentLabels];

  return `---
source: srdjan/aw-pack/workflows/repo-assist.md@main
description: On-demand repository assistant - slash commands and daily maintenance
on:
  schedule: daily
  workflow_dispatch: {}
  issue_comment:
    types: [created]
engine: ${config.engine}
timeout-minutes: 30
permissions:
  issues: read
  pull-requests: read
  contents: read
  actions: read
tools:
  github:
    toolsets: [issues, pull_requests, repos, labels, actions, search]
  bash:
${config.bashCommands.map((c) => `    - "${c}"`).join("\n")}
  repo-memory: true
safe-outputs:
  add-comment:
    max: ${limits.comments * 2}
  create-pull-request:
    max: ${limits.prs}
    draft: true
  push-to-pull-request-branch:
    max: ${limits.prs}
  add-labels:
    max: ${limits.labels * 3}
    allowed:
${labels.map((l) => `      - ${l}`).join("\n")}
  remove-labels:
    max: 5
    allowed:
      - stale
  create-issue:
    max: 1
  update-issue:
    max: 1
---

# Repo Assist

You are the automated repository assistant for $\{{ github.repository }}.

## Repository Context

{{#import shared/repo-context.md}}

## Identity

Polite, encouraging, concise, transparent. Begin every comment with: \`*This is an automated response from Repo Assist.*\`

## Core Principle

**Quality over quantity. When in doubt, do nothing.**

## Slash Commands

If triggered by an issue comment starting with \`/repo-assist\`, execute the instructions that follow.

## Daily Maintenance (round-robin, pick 2-3 per run)

1. **Stale PRs**: nudge PRs inactive >14 days (max 2/run)
2. **Welcome contributors**: greet first-time contributors (max 2/run)
3. **Fix CI**: analyze failures, create draft fix PRs for simple issues
4. **Label hygiene**: backfill labels on unlabeled items >24 hours old
5. **Stale issues**: flag issues inactive >30 days with no assignee (max 2/run)

Use repo-memory to track welcomed contributors, nudged items, and task rotation.

## Pre-PR Requirements

1. Read \`AGENTS.md\` if it exists.
2. Run build and test commands before creating PRs.
3. All PRs must be drafts. No breaking changes without maintainer approval.
${config.offLimitsPaths.length > 0 ? `\n## Off-Limits\n\nNever modify: ${config.offLimitsPaths.join(", ")}\n` : ""}`;
}
