import os from "os";
import path from "path";
import fse from "fs-extra";

const homePath = os.homedir();

/**
 * Gets the path to the users home-directory and makes sure it exists.
 */
export async function prepareHomeDirectory(): Promise<string> {
  await fse.ensureDir(homePath);
  return homePath;
}

/**
 * Creates an empty temporary directory to use as an isolated home directory.
 * @returns The path of the created directory.
 */
export async function prepareTemporaryHomeDirectory(): Promise<string> {
  return await fse.mkdtemp(path.join(os.tmpdir(), "openupm-cli-e2e-"));
}

/**
 * Deletes a directory.
 * @param dir The path to the directory.
 */
export async function dropDirectory(dir: string): Promise<void> {
  await fse.remove(dir);
}
