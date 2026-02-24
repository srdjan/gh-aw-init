export type CompileResult = {
  readonly ok: boolean;
  readonly output: string;
  readonly errors: number;
  readonly warnings: number;
};

export async function compile(): Promise<CompileResult> {
  try {
    const cmd = new Deno.Command("gh", {
      args: ["aw", "compile"],
      stdout: "piped",
      stderr: "piped",
    });
    const output = await cmd.output();
    const stdout = new TextDecoder().decode(output.stdout);
    const stderr = new TextDecoder().decode(output.stderr);
    const combined = stdout + stderr;

    const errorMatch = combined.match(/(\d+)\s+error/);
    const warnMatch = combined.match(/(\d+)\s+warning/);

    return {
      ok: output.success,
      output: combined,
      errors: errorMatch ? parseInt(errorMatch[1]!, 10) : 0,
      warnings: warnMatch ? parseInt(warnMatch[1]!, 10) : 0,
    };
  } catch {
    return {
      ok: false,
      output: "Failed to run 'gh aw compile'. Is gh-aw installed? Run: gh extension install github/gh-aw",
      errors: 1,
      warnings: 0,
    };
  }
}

export async function checkGhAw(): Promise<boolean> {
  try {
    const cmd = new Deno.Command("gh", {
      args: ["aw", "version"],
      stdout: "piped",
      stderr: "piped",
    });
    const output = await cmd.output();
    return output.success;
  } catch {
    return false;
  }
}
