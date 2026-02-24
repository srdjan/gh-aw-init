// --- Ecosystem detection ---

export type Ecosystem =
  | "node"
  | "deno"
  | "rust"
  | "python"
  | "go"
  | "ruby"
  | "other";

export type DetectedCommand = {
  readonly command: string;
  readonly source: string; // e.g., "package.json scripts.test", "Makefile target"
};

export type DetectedContext = {
  readonly projectName: string | undefined;
  readonly description: string | undefined;
  readonly ecosystem: Ecosystem;
  readonly repoOwner: string | undefined;
  readonly repoName: string | undefined;
  readonly buildCommands: readonly DetectedCommand[];
  readonly testCommands: readonly DetectedCommand[];
  readonly lintCommands: readonly DetectedCommand[];
  readonly directories: readonly string[];
  readonly hasExistingWorkflows: boolean;
  readonly existingDocs: readonly string[]; // README.md, CLAUDE.md, etc.
  readonly linterConfigs: readonly string[]; // .eslintrc, .prettierrc, etc.
  readonly strictTypeChecking: boolean;
};

// --- Wizard configuration (output of prompts) ---

export type BehaviorPolicy = "conservative" | "balanced" | "proactive";

export type Engine = "claude" | "copilot" | "codex" | "gemini";

export type WorkflowId =
  | "issue-triage"
  | "pr-review"
  | "weekly-status"
  | "doc-sync"
  | "repo-assist";

export type WizardConfig = {
  readonly projectName: string;
  readonly description: string;
  readonly ecosystem: Ecosystem;
  readonly engine: Engine;
  readonly workflows: readonly WorkflowId[];
  readonly behaviorPolicy: BehaviorPolicy;
  readonly architecture: string;
  readonly conventions: string;
  readonly componentLabels: readonly string[];
  readonly offLimitsPaths: readonly string[];
  readonly bashCommands: readonly string[];
  readonly buildCommand: string;
  readonly testCommand: string;
  readonly lintCommand: string;
};

// --- Rate limit presets ---

export const RATE_LIMITS: Record<
  BehaviorPolicy,
  { readonly comments: number; readonly labels: number; readonly prs: number }
> = {
  conservative: { comments: 1, labels: 2, prs: 1 },
  balanced: { comments: 3, labels: 4, prs: 2 },
  proactive: { comments: 6, labels: 8, prs: 3 },
};

// --- Engine secrets ---

export const ENGINE_SECRETS: Record<Engine, string> = {
  claude: "ANTHROPIC_API_KEY",
  copilot: "COPILOT_GITHUB_TOKEN",
  codex: "OPENAI_API_KEY",
  gemini: "GEMINI_API_KEY",
};

// --- Ecosystem bash commands ---

export const ECOSYSTEM_COMMANDS: Record<Ecosystem, readonly string[]> = {
  node: [
    "npm test",
    "npm run build",
    "npm run lint",
    "yarn test",
    "yarn build",
    "pnpm test",
    "pnpm build",
  ],
  deno: ["deno task check", "deno task test", "deno task lint", "deno fmt --check"],
  rust: ["cargo test", "cargo check", "cargo clippy", "cargo build"],
  python: ["pytest", "python -m pytest", "ruff check", "mypy ."],
  go: ["go test ./...", "go vet ./...", "go build ./..."],
  ruby: ["bundle exec rspec", "bundle exec rubocop", "bundle exec rake"],
  other: [
    "make test",
    "make check",
    "make build",
    "make lint",
  ],
};

// --- Generic labels ---

export const GENERIC_LABELS: readonly string[] = [
  "bug",
  "enhancement",
  "question",
  "documentation",
  "good-first-issue",
  "help-wanted",
  "security",
  "performance",
  "stale",
  "breaking-change",
  "needs-changes",
];
