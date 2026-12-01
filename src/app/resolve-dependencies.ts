import { CustomError } from "ts-custom-error";
import { PackumentNotFoundError } from "../domain/common-errors.js";
import {
  type DependencyGraph,
  graphNodeCount,
  makeGraphFromSeed,
  markBuiltInResolved,
  markFailed,
  markRemoteResolved,
  tryGetNextUnresolved,
} from "../domain/dependency-graph.js";
import { DomainName } from "../domain/domain-name.js";
import { partialApply } from "../domain/fp-utils.js";
import type { WarnLog } from "../domain/logging.js";
import {
  type ResolvePackumentVersionError,
  tryResolvePackumentVersion,
} from "../domain/packument.js";
import { recordEntries } from "../domain/record-utils.js";
import type { Registry } from "../domain/registry.js";
import type { RegistryUrl } from "../domain/registry-url.js";
import { SemanticVersion } from "../domain/semantic-version.js";
import { isZod } from "../domain/zod-utils.js";
import type { GetRegistryPackument } from "../io/registry.js";
import type { CheckUrlExists } from "../io/www.js";
import { checkIsBuiltInPackageUsing } from "./built-in-package-check.js";

/**
 * The maximum number of distinct package versions that dependency resolution
 * will visit before giving up.
 */
export const maxDependencyGraphNodes = 2000;

/**
 * The maximum depth of the dependency chain that resolution will follow.
 */
export const maxDependencyGraphDepth = 100;

/**
 * Error for when dependency resolution encounters a graph that is too large to
 * be real. This happens when a registry returns broken or hostile metadata.
 */
export class DependencyGraphTooLargeError extends CustomError {
  constructor(
    /**
     * Which limit was exceeded.
     */
    public readonly limitKind: "nodes" | "depth",
    /**
     * The limit that was exceeded.
     */
    public readonly limit: number
  ) {
    super();
  }
}

/**
 * Resolves all dependencies for a package.
 * @param checkUrlExists IO function for checking whether a package exists.
 * @param getRegistryPackument IO function for fetching a registry packument.
 * @param warnLog IO function for logging user-facing warnings.
 * @param sources Sources from which dependencies can be resolved.
 * @param packageName The name of the package.
 * @param version The version for which to search dependencies.
 * @param deep Whether to search for all dependencies.
 */
export function resolveDependenciesUsing(
  checkUrlExists: CheckUrlExists,
  getRegistryPackument: GetRegistryPackument,
  warnLog: WarnLog,
  sources: ReadonlyArray<Registry>,
  packageName: DomainName,
  version: SemanticVersion,
  deep: boolean
): Promise<DependencyGraph> {
  const checkIsBuiltInPackage = partialApply(
    checkIsBuiltInPackageUsing,
    checkUrlExists,
    getRegistryPackument
  );

  // Depth is tracked per package node, not per resolution step: a wide graph
  // with many siblings is fine as long as no chain gets too long.
  const nodeKey = (name: DomainName, version: SemanticVersion) =>
    `${name}@${version}`;
  const nodeDepths = new Map<string, number>();
  nodeDepths.set(nodeKey(packageName, version), 0);

  async function resolveRecursively(
    graph: DependencyGraph
  ): Promise<DependencyGraph> {
    if (graphNodeCount(graph) > maxDependencyGraphNodes)
      throw new DependencyGraphTooLargeError("nodes", maxDependencyGraphNodes);

    const nextUnresolved = tryGetNextUnresolved(graph);
    if (nextUnresolved === null) return graph;

    const [currentPackageName, currentVersion] = nextUnresolved;
    const currentDepth =
      nodeDepths.get(nodeKey(currentPackageName, currentVersion)) ?? 0;
    if (currentDepth > maxDependencyGraphDepth)
      throw new DependencyGraphTooLargeError("depth", maxDependencyGraphDepth);

    const isBuiltIn = await checkIsBuiltInPackage(
      currentPackageName,
      currentVersion
    );
    if (isBuiltIn) {
      graph = markBuiltInResolved(graph, currentPackageName, currentVersion);
      return await resolveRecursively(graph);
    }

    const errors: Record<RegistryUrl, ResolvePackumentVersionError> = {};
    for (const source of sources) {
      const packument = await getRegistryPackument(source, currentPackageName);
      if (packument === null) {
        errors[source.url] = new PackumentNotFoundError(currentPackageName);
        continue;
      }

      const packumentVersionResult = tryResolvePackumentVersion(
        packument,
        currentVersion
      );
      if (packumentVersionResult.isErr()) {
        errors[source.url] = packumentVersionResult.error;
        continue;
      }

      const dependencies = packumentVersionResult.value.dependencies ?? {};
      const validDependencies = await makeValidDependencies(
        dependencies,
        currentPackageName,
        currentVersion,
        warnLog
      );
      for (const [dependencyName, dependencyVersion] of recordEntries(
        validDependencies
      )) {
        const dependencyKey = nodeKey(dependencyName, dependencyVersion);
        const dependencyDepth = currentDepth + 1;
        const knownDepth = nodeDepths.get(dependencyKey);
        if (knownDepth === undefined || dependencyDepth < knownDepth)
          nodeDepths.set(dependencyKey, dependencyDepth);
      }
      graph = markRemoteResolved(
        graph,
        currentPackageName,
        currentVersion,
        source.url,
        validDependencies
      );
      if (!deep) return graph;

      return await resolveRecursively(graph);
    }

    graph = markFailed(graph, currentPackageName, currentVersion, errors);
    return await resolveRecursively(graph);
  }

  return resolveRecursively(makeGraphFromSeed(packageName, version));
}

/**
 * Filters out dependencies whose names or versions are invalid.
 * Registry packuments are untrusted input, so dependency names and versions
 * must be validated before they are used to build package specs or dependency
 * graphs. Invalid dependencies are skipped with a warning, which matches how
 * the Unity Package Manager handles them.
 * @param dependencies The dependencies declared by a package version.
 * @param packageName The name of the package that declares the dependencies.
 * @param version The version of the package that declares the dependencies.
 * @param warnLog IO function for logging user-facing warnings.
 */
async function makeValidDependencies(
  dependencies: Readonly<Record<DomainName, SemanticVersion>>,
  packageName: DomainName,
  version: SemanticVersion,
  warnLog: WarnLog
): Promise<Record<DomainName, SemanticVersion>> {
  const validDependencies: Record<DomainName, SemanticVersion> = {};
  for (const [dependencyName, dependencyVersion] of recordEntries(
    dependencies
  )) {
    if (
      !isZod(dependencyName, DomainName) ||
      !isZod(dependencyVersion, SemanticVersion)
    ) {
      await warnLog(
        `Skipping invalid dependency "${dependencyName}": "${dependencyVersion}" declared by "${packageName}@${version}". Dependency names and versions must follow the Unity package naming and semantic versioning rules. Report this to the package author.`
      );
      continue;
    }
    validDependencies[dependencyName] = dependencyVersion;
  }
  return validDependencies;
}
