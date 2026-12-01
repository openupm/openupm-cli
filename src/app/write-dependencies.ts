import {
  manifestPathFor,
  serializeProjectManifest,
  type UnityProjectManifest,
} from "../domain/project-manifest.js";
import type { ReadTextFile, WriteTextFile } from "../io/fs.js";

/**
 * Function for replacing the project manifest for a Unity project. The file is
 * left untouched when its content would not change, so an operation that adds
 * nothing does not trigger a Unity reimport.
 * @param readFile IO function for reading the current manifest content.
 * @param writeFile IO function for overwriting the content of the manifest
 * file.
 * @param projectPath The path to the project's directory.
 * @param manifest The manifest to write to the project.
 */
export async function saveProjectManifestUsing(
  readFile: ReadTextFile,
  writeFile: WriteTextFile,
  projectPath: string,
  manifest: UnityProjectManifest
): Promise<void> {
  const manifestPath = manifestPathFor(projectPath);
  const content = serializeProjectManifest(manifest);
  const currentContent = await readFile(manifestPath);
  if (currentContent === content) return;
  return await writeFile(manifestPath, content);
}
