import fse from "fs-extra";
import fs from "fs/promises";
import path from "path";
import { assertIsNodeError } from "../domain/error-type-guards.js";

/**
 * Function for loading the content of a text file.
 */
export type ReadTextFile =
  /**
   * @param path The path to the file.
   * @returns The files text content or null if file was missing.
   */
  (path: string) => Promise<string | null>;
/**
 * Makes a {@link ReadTextFile} function which reads from the file-system
 * using the {@link fs} module.
 */
export const readTextFile: ReadTextFile = ((path) =>
  fs.readFile(path, { encoding: "utf8" }).catch((error) => {
    assertIsNodeError(error);
    if (error.code === "ENOENT") return null;
    throw error;
  })) as ReadTextFile;

/**
 * Options for {@link WriteTextFile}.
 */
export type WriteTextFileOptions = Readonly<{
  /**
   * The file mode to create the file with. Existing files keep their mode
   * unless this is set. Use `0o600` for files that contain credentials.
   */
  mode?: number;
}>;

/**
 * Function for overwriting the content of a text file. Creates the file
 * if it does not exist.
 * @param filePath The path to the file.
 * @param content The content to write.
 * @param options Optional write options.
 */
export type WriteTextFile = (
  filePath: string,
  content: string,
  options?: WriteTextFileOptions
) => Promise<void>;

/**
 * Resolves the file that should actually be written. Follows symlinks so a
 * linked `manifest.json` keeps pointing at its target.
 * @param filePath The path to resolve.
 * @returns The resolved path and the mode of an existing file if there is one.
 */
async function resolveWriteTarget(
  filePath: string
): Promise<{ target: string; mode: number | undefined }> {
  try {
    const target = await fs.realpath(filePath);
    const stats = await fs.stat(target);
    return { target, mode: stats.mode & 0o777 };
  } catch {
    return { target: filePath, mode: undefined };
  }
}

let temporaryFileCounter = 0;

/**
 * Makes a unique temporary path next to a target file.
 * @param target The file that will be replaced.
 */
function makeTemporaryPath(target: string): string {
  temporaryFileCounter += 1;
  const unique = `${process.pid}.${temporaryFileCounter}.${Math.random()
    .toString(36)
    .slice(2)}`;
  return path.join(
    path.dirname(target),
    `.${path.basename(target)}.${unique}.tmp`
  );
}

/**
 * Makes a {@link WriteTextFile} function which writes to the file-system
 * using the {@link fs} module.
 *
 * The content is written to a temporary file in the target directory and then
 * renamed over the target. This keeps the previous content intact if the
 * process is interrupted or the disk fills up mid-write.
 */
export const writeTextFile: WriteTextFile = async (
  filePath,
  content,
  options
) => {
  const dirPath = path.dirname(filePath);
  await fse.ensureDir(dirPath);

  const { target, mode: existingMode } = await resolveWriteTarget(filePath);
  const mode = options?.mode ?? existingMode;
  const tmpPath = makeTemporaryPath(target);

  try {
    await fs.writeFile(
      tmpPath,
      content,
      mode !== undefined ? { mode } : undefined
    );
    // writeFile applies the umask to a new file, which can drop permission
    // bits we are meant to keep (for example a group-writable manifest).
    if (mode !== undefined) await fs.chmod(tmpPath, mode);
    await fs.rename(tmpPath, target);
  } catch (error) {
    await fs.rm(tmpPath, { force: true }).catch(() => undefined);
    throw error;
  }
};

/**
 * Attempts to get the names of all directories in a directory.
 * @param directoryPath The path of the directory to get directory names from.
 * @returns The names of the directories. That is, only the name and not whole
 * path.
 */
export type GetDirectoriesIn = (
  directoryPath: string
) => Promise<ReadonlyArray<string>>;

/**
 * {@link GetDirectoriesIn} function which uses the real file-system.
 */
export const getDirectoriesInFs: GetDirectoriesIn = async (directoryPath) => {
  const entries = await fs.readdir(directoryPath, { withFileTypes: true });
  const directories = entries.filter((it) => it.isDirectory());
  return directories.map((it) => it.name);
};
