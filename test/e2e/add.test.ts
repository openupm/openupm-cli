import { ResultCodes } from "../../src/cli/result-codes.js";
import { emptyProjectManifest } from "../../src/domain/project-manifest.js";
import type { RegistryUrl } from "../../src/domain/registry-url.js";
import { getProjectManifest } from "./check/project-manifest.js";
import { runOpenupm } from "./run.js";
import { prepareHomeDirectory } from "./setup/directories.js";
import { prepareUnityProject } from "./setup/project.js";
import { e2eTestRegistryUrl } from "./setup/test-registry.js";
import { describe, expect, it, vi } from "vitest";

describe("add packages", () => {
  vi.setConfig({ testTimeout: 30000 });

  type SuccessfulAddCase = {
    packageName: string;
    addVersion?: string;
    expectedVersion?: string;
  };

  async function testSuccessfulAdd(
    cases: SuccessfulAddCase[],
    expectedScopes: string[],
    registryOverride?: RegistryUrl
  ) {
    const homeDir = await prepareHomeDirectory();
    const projectDir = await prepareUnityProject(homeDir);

    const packageSpecs = cases.map((it) =>
      it.addVersion !== undefined
        ? `${it.packageName}@${it.addVersion}`
        : it.packageName
    );
    const output = await runOpenupm(projectDir, [
      "add",
      ...packageSpecs,
      ...(registryOverride !== undefined
        ? [`--registry=${registryOverride}`]
        : []),
    ]);
    const projectManifest = await getProjectManifest(projectDir);

    expect(output.code).toEqual(ResultCodes.Ok);
    expect(projectManifest).toEqual(
      expect.objectContaining({
        dependencies: Object.fromEntries(
          cases.map((it) => [
            it.packageName,
            it.expectedVersion ?? expect.any(String),
          ])
        ),
      })
    );
    if (expectedScopes.length > 0)
      expect(projectManifest).toEqual(
        expect.objectContaining({
          scopedRegistries: [
            {
              name: expect.any(String),
              url: registryOverride ?? "https://package.openupm.com",
              scopes: expect.arrayContaining(expectedScopes),
            },
          ],
        })
      );
    expect(output.stdOut).toEqual([]);
    expect(output.stdErr).toEqual(
      expect.arrayContaining([
        ...cases.map((it) =>
          expect.stringContaining(
            `added ${it.packageName}@${it.expectedVersion}`
          )
        ),
        expect.stringContaining("please open Unity project to apply changes"),
      ])
    );
  }

  it("should add remote package without specified version", async () => {
    await testSuccessfulAdd(
      [
        {
          packageName: "dev.comradevanti.totask.asyncoperation",
          expectedVersion: "2.0.1",
        },
      ],
      ["dev.comradevanti.totask.asyncoperation"]
    );
  });

  it("should add remote package with specified version", async () => {
    await testSuccessfulAdd(
      [
        {
          packageName: "dev.comradevanti.totask.asyncoperation",
          addVersion: "2.0.1",
          expectedVersion: "2.0.1",
        },
      ],
      ["dev.comradevanti.totask.asyncoperation"]
    );
  });

  it("should add remote package with latest tag", async () => {
    await testSuccessfulAdd(
      [
        {
          packageName: "dev.comradevanti.totask.asyncoperation",
          addVersion: "latest",
          expectedVersion: "2.0.1",
        },
      ],
      ["dev.comradevanti.totask.asyncoperation"]
    );
  });

  it("should add package with both openupm and unity dependencies", async () => {
    // See https://github.com/openupm/openupm-cli/issues/392
    await testSuccessfulAdd(
      [
        {
          packageName: "com.realitycollective.service-framework",
          addVersion: "1.0.8",
          expectedVersion: "1.0.8",
        },
      ],
      [
        "com.realitycollective.service-framework",
        "com.realitycollective.utilities",
      ]
    );
  });

  it("should add multiple packages", async () => {
    await testSuccessfulAdd(
      [
        {
          packageName: "dev.comradevanti.totask.asyncoperation",
          addVersion: "latest",
          expectedVersion: "2.0.1",
        },
        {
          packageName: "dev.comradevanti.opt-unity",
          addVersion: "latest",
          expectedVersion: "3.5.0",
        },
      ],
      [
        "dev.comradevanti.totask.asyncoperation",
        "dev.comradevanti.opt-unity",
        "dev.comradevanti.rect-constraints",
        "dev.comradevanti.totask.asyncoperation",
        "org.nuget.comradevanti.csharptools.opt",
      ]
    );
  });

  it("should add local", async () => {
    await testSuccessfulAdd(
      [
        {
          packageName: "dev.comradevanti.totask.asyncoperation",
          expectedVersion: "file://SomePackage/package.json",
          addVersion: "file://SomePackage/package.json",
        },
      ],
      []
    );
  });

  it("should add remote https", async () => {
    await testSuccessfulAdd(
      [
        {
          packageName: "dev.comradevanti.totask.asyncoperation",
          expectedVersion:
            "https://github.com/ComradeVanti/ToTask.AsyncOperation.git",
          addVersion:
            "https://github.com/ComradeVanti/ToTask.AsyncOperation.git",
        },
      ],
      []
    );
  });

  it("should add remote git", async () => {
    await testSuccessfulAdd(
      [
        {
          packageName: "dev.comradevanti.totask.asyncoperation",
          expectedVersion:
            "git@github.com:ComradeVanti/ToTask.AsyncOperation.git",
          addVersion: "git@github.com:ComradeVanti/ToTask.AsyncOperation.git",
        },
      ],
      []
    );
  });

  it("should add remote unity package", async () => {
    await testSuccessfulAdd(
      [
        {
          packageName: "com.unity.xr.interaction.toolkit",
          expectedVersion: "3.0.3",
          addVersion: "3.0.3",
        },
      ],
      []
    );
  });

  it("should add 3rd party package", async () => {
    await testSuccessfulAdd(
      [
        {
          packageName: "com.some.package",
          expectedVersion: "1.0.0",
          addVersion: "latest",
        },
      ],
      ["com.some.package"],
      e2eTestRegistryUrl
    );
  });

  it("should be atomic", async () => {
    const homeDir = await prepareHomeDirectory();
    const projectDir = await prepareUnityProject(homeDir);

    const output = await runOpenupm(projectDir, [
      "add",
      "dev.comradevanti.opt-unity",
      "does.not.exist",
    ]);
    const projectManifest = await getProjectManifest(projectDir);

    expect(output.code).toEqual(ResultCodes.Error);
    expect(projectManifest).toEqual(emptyProjectManifest);
  });

  it("should not add non-existent", async () => {
    const homeDir = await prepareHomeDirectory();
    const projectDir = await prepareUnityProject(homeDir);

    const output = await runOpenupm(projectDir, [
      "add",
      "does.not.exist@latest",
    ]);
    const projectManifest = await getProjectManifest(projectDir);

    expect(output.code).toEqual(ResultCodes.Error);
    expect(projectManifest).toEqual(emptyProjectManifest);
    expect(output.stdOut).toEqual([]);
    expect(output.stdErr).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`Package "does.not.exist" could not be found.`),
      ])
    );
  });

  it("should not add unknown version", async () => {
    const homeDir = await prepareHomeDirectory();
    const projectDir = await prepareUnityProject(homeDir);

    const output = await runOpenupm(projectDir, [
      "add",
      "dev.comradevanti.opt-unity@100.1.1",
    ]);
    const projectManifest = await getProjectManifest(projectDir);

    expect(output.code).toEqual(ResultCodes.Error);
    expect(projectManifest).toEqual(emptyProjectManifest);
    expect(output.stdOut).toEqual([]);
    expect(output.stdErr).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          `Can not add "dev.comradevanti.opt-unity" because version 100.1.1 could not be found in any registry.`
        ),
      ])
    );
  });

  it("should not add syntactically bad package", async () => {
    const homeDir = await prepareHomeDirectory();
    const projectDir = await prepareUnityProject(homeDir);

    const output = await runOpenupm(projectDir, ["add", "1,2,3"]);
    const projectManifest = await getProjectManifest(projectDir);

    expect(output.code).toEqual(ResultCodes.Error);
    expect(projectManifest).toEqual(emptyProjectManifest);
    expect(output.stdOut).toEqual([]);
    expect(output.stdErr).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`"1,2,3" is not a valid package-spec`),
      ])
    );
  });

  it("should add package with built-in dependencies", async () => {
    // See https://github.com/openupm/openupm-cli/issues/155
    await testSuccessfulAdd(
      [
        {
          packageName: "com.builtin.package",
          expectedVersion: "1.0.0",
          addVersion: "1.0.0",
        },
      ],
      ["com.builtin.package"],
      e2eTestRegistryUrl
    );
  });

  it("should add package from Unity registry if no matching version was found in primary registry", async () => {
    // See https://github.com/openupm/openupm-cli/issues/41
    await testSuccessfulAdd(
      [
        {
          // The test registry contains the package, but not this version so it should fallback to the Unity registry.
          packageName: "com.unity.mathematics",
          addVersion: "1.2.1",
          expectedVersion: "1.2.1",
        },
      ],
      [],
      e2eTestRegistryUrl
    );
  });
});
