import type { AsyncResult } from "ts-results-es";
import type { PackumentNotFoundError } from "../domain/common-errors.js";
import { tryRemoveProjectDependencies } from "../domain/dependency-management.js";
import type { DomainName } from "../domain/domain-name.js";
import { partialApply } from "../domain/fp-utils.js";
import type { DebugLog } from "../domain/logging.js";
import type {
  UnityProjectManifest,
  DependencyVersion,
} from "../domain/project-manifest.js";
import { resultifyAsyncOp } from "../domain/result-utils.js";
import type { ReadTextFile, WriteTextFile } from "../io/fs.js";
import { loadProjectManifestUsing } from "./get-dependencies.js";
import { saveProjectManifestUsing } from "./write-dependencies.js";

/**
 * Contains information about a package that was removed from a project.
 */
export type RemovedPackage = {
  /**
   * The name of the removed package.
   */
  name: DomainName;
  /**
   * The version of the removed package.
   */
  version: DependencyVersion;
};

/**
 * Errors which may occur when removing packages from a project.
 */
export type RemovePackagesError = PackumentNotFoundError;

/**
 * Removes dependencies from a project.
 * @param readTextFile IO function for reading text files.
 * @param writeTextFile IO function for writing text files.
 * @param debugLog IO function for printing debug logs.
 * @param projectPath The path of the projects root directory.
 * @param packageNames The names of the dependencies to remove.
 * @returns A list of the removed dependencies or an error.
 */
export function removeDependenciesUsing(
  readTextFile: ReadTextFile,
  writeTextFile: WriteTextFile,
  debugLog: DebugLog,
  projectPath: string,
  packageNames: ReadonlyArray<DomainName>
): AsyncResult<ReadonlyArray<RemovedPackage>, RemovePackagesError> {
  const loadProjectManifest = partialApply(
    loadProjectManifestUsing,
    readTextFile,
    debugLog
  );

  const saveProjectManifest = partialApply(
    saveProjectManifestUsing,
    readTextFile,
    writeTextFile
  );

  // load manifest
  const initialManifest = resultifyAsyncOp<
    UnityProjectManifest,
    RemovePackagesError
  >(loadProjectManifest(projectPath));

  // remove
  const removeResult = initialManifest.andThen((it) =>
    tryRemoveProjectDependencies(it, packageNames)
  );

  return removeResult.map(async ([updatedManifest, removedPackages]) => {
    await saveProjectManifest(projectPath, updatedManifest);
    return removedPackages;
  });
}
