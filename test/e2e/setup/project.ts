import fse from "fs-extra";
import path from "path";
import yaml from "yaml";
import { partialApply } from "../../../src/domain/fp-utils.js";
import {
  emptyProjectManifest,
  type UnityProjectManifest,
} from "../../../src/domain/project-manifest.js";
import { projectVersionTxtPathFor } from "../../../src/domain/project-version-txt.js";
import { saveProjectManifestUsing } from "../../../src/app/write-dependencies.js";
import { readTextFile, writeTextFile } from "../../../src/io/fs.js";
import { dropDirectory } from "./directories.js";

const writeProjectManifest = partialApply(
  saveProjectManifestUsing,
  readTextFile,
  writeTextFile
);

/**
 * Prepares a mock Unity project for testing.
 * @param homeDirectory The path to the users home directory. The project will
 * be placed in relation to this path.
 * @returns The path to the created project's directory.
 */
export async function prepareUnityProject(
  homeDirectory: string,
  options?: { manifest?: UnityProjectManifest }
): Promise<string> {
  const projectName = "MyProject";
  const projectDir = path.join(homeDirectory, projectName);
  await dropDirectory(projectDir);
  await fse.ensureDir(projectDir);

  const projectVersionText = "2021.3.36f1";
  const projectVersionTxtPath = projectVersionTxtPathFor(projectDir);
  await fse.ensureDir(path.dirname(projectVersionTxtPath));
  await fse.writeFile(
    projectVersionTxtPath,
    yaml.stringify({ m_EditorVersion: projectVersionText }),
    { encoding: "utf8" }
  );

  await writeProjectManifest(
    projectDir,
    options?.manifest ?? emptyProjectManifest
  );

  return projectDir;
}
