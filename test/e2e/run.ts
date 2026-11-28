import path from "path";
import childProcess from "child_process";

/**
 * The output of a run of OpenUpm.
 */
export type AppOutput = {
  /**
   * A record of the run standard output.
   */
  stdOut: string[];
  /**
   * A record of the run standard error.
   */
  stdErr: string[];
  /**
   * The runs return code.
   */
  code: number;
};

/**
 * Options for running openupm.
 */
export type RunOptions = {
  /**
   * Environment variables to override for the run.
   */
  env?: NodeJS.ProcessEnv;
};

/**
 * Runs openupm. It assumes that it was previously built to the default location.
 * @param cwd The directory in which to run openupm.
 * @param args Strings containing commands, arguments and options.
 * @param options Extra options for the run.
 * @returns The runs status-code.
 */
export async function runOpenupm(
  cwd: string,
  args: string[],
  options: RunOptions = {}
): Promise<AppOutput> {
  const entryPointPath = path.resolve("./lib/index.js");
  const openupmProcess = childProcess.fork(entryPointPath, args, {
    stdio: "pipe",
    cwd,
    env: { ...process.env, ...options.env },
  });

  const stdOut = Array.of<string>();
  const stdErr = Array.of<string>();

  openupmProcess.stdout!.on("data", (data) => stdOut.push(data.toString()));
  openupmProcess.stderr!.on("data", (data) => stdErr.push(data.toString()));

  return await new Promise<AppOutput>((resolve) =>
    openupmProcess.on("exit", (code) =>
      resolve({
        stdOut,
        stdErr,
        code: code!,
      })
    )
  );
}
