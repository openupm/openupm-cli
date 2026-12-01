import { describe, expect, it } from "vitest";
import {
  DependencyGraphTooLargeError,
  maxDependencyGraphDepth,
  maxDependencyGraphNodes,
  resolveDependenciesUsing,
} from "../../../src/app/resolve-dependencies.js";
import { DomainName } from "../../../src/domain/domain-name.js";
import { NodeType } from "../../../src/domain/dependency-graph.js";
import { noopWarnLog } from "../../../src/domain/logging.js";
import { SemanticVersion } from "../../../src/domain/semantic-version.js";
import type { Registry } from "../../../src/domain/registry.js";
import type { UnityPackument } from "../../../src/domain/packument.js";
import { buildPackument } from "../../common/data-packument.js";
import { someRegistryUrl } from "../../common/data-registry.js";

describe("dependency resolving limits", () => {
  const sources: Registry[] = [{ url: someRegistryUrl, auth: null }];
  const someVersion = SemanticVersion.parse("1.0.0");
  const noDocs = async () => false;

  it("should stop when the dependency chain is too deep", async () => {
    function chainPackument(name: string): UnityPackument {
      const index = Number(name.slice("com.chain.package".length));
      const next = DomainName.parse(`com.chain.package${index + 1}`);
      return buildPackument(DomainName.parse(name), (packument) =>
        packument.addVersion(someVersion, (version) =>
          version.addDependency(next, someVersion)
        )
      );
    }
    const fetchPackument = async (_registry: Registry, name: DomainName) =>
      chainPackument(name);

    const resolving = resolveDependenciesUsing(
      noDocs,
      fetchPackument,
      noopWarnLog,
      sources,
      DomainName.parse("com.chain.package0"),
      someVersion,
      true
    );

    await expect(resolving).rejects.toBeInstanceOf(DependencyGraphTooLargeError);
    await expect(resolving).rejects.toMatchObject({
      limitKind: "depth",
      limit: maxDependencyGraphDepth,
    });
  });

  it("should allow a wide but shallow graph", async () => {
    const root = DomainName.parse("com.wide.package");
    const dependencyCount = maxDependencyGraphDepth + 50;
    const dependencies = Array.from({ length: dependencyCount }, (_, index) =>
      DomainName.parse(`com.wide.dependency${index}`)
    );
    const rootPackument = buildPackument(root, (packument) =>
      packument.addVersion(someVersion, (version) => {
        for (const dependency of dependencies)
          version.addDependency(dependency, someVersion);
      })
    );
    const leafPackument = buildPackument(
      DomainName.parse("com.wide.leaf"),
      (packument) => packument.addVersion(someVersion)
    );
    const fetchPackument = async (_registry: Registry, name: DomainName) =>
      name === root ? rootPackument : leafPackument;

    const graph = await resolveDependenciesUsing(
      noDocs,
      fetchPackument,
      noopWarnLog,
      sources,
      root,
      someVersion,
      true
    );

    expect(graph[root]?.[someVersion]?.type).toEqual(NodeType.Resolved);
  });

  it("should stop when the graph has too many nodes", async () => {
    const dependencyCount = maxDependencyGraphNodes + 1;
    const root = DomainName.parse("com.wide.package");
    const dependencies = Array.from({ length: dependencyCount }, (_, index) =>
      DomainName.parse(`com.wide.dependency${index}`)
    );
    const rootPackument = buildPackument(root, (packument) =>
      packument.addVersion(someVersion, (version) => {
        for (const dependency of dependencies)
          version.addDependency(dependency, someVersion);
      })
    );
    const leafPackument = buildPackument(
      DomainName.parse("com.wide.leaf"),
      (packument) => packument.addVersion(someVersion)
    );
    const fetchPackument = async (_registry: Registry, name: DomainName) =>
      name === root ? rootPackument : leafPackument;

    const resolving = resolveDependenciesUsing(
      noDocs,
      fetchPackument,
      noopWarnLog,
      sources,
      root,
      someVersion,
      true
    );

    await expect(resolving).rejects.toBeInstanceOf(DependencyGraphTooLargeError);
    await expect(resolving).rejects.toMatchObject({
      limitKind: "nodes",
      limit: maxDependencyGraphNodes,
    });
  });
});
