import { saveNpmAuthTokenUsing } from "../../../src/app/put-npm-auth-token.js";
import { saveProjectManifestUsing } from "../../../src/app/write-dependencies.js";
import { saveUpmConfigFileUsing } from "../../../src/app/write-upm-config.js";
import { DomainName } from "../../../src/domain/domain-name.js";
import { RegistryUrl } from "../../../src/domain/registry-url.js";
import { SemanticVersion } from "../../../src/domain/semantic-version.js";
import type { WriteTextFile, WriteTextFileOptions } from "../../../src/io/fs.js";
import { describe, expect, it } from "vitest";

type RecordedWrite = Readonly<{
  path: string;
  content: string;
  options: WriteTextFileOptions | undefined;
}>;

function makeWriteTextFile(): {
  writes: RecordedWrite[];
  writeTextFile: WriteTextFile;
} {
  const writes: RecordedWrite[] = [];
  const writeTextFile: WriteTextFile = async (path, content, options) => {
    writes.push({ path, content, options });
  };
  return { writes, writeTextFile };
}

describe("sensitive file writes", () => {
  const someRegistry = RegistryUrl.parse("https://r.example");
  const someToken = "some-token";

  it("should write .npmrc readable by the owner only", async () => {
    const { writes, writeTextFile } = makeWriteTextFile();
    const readTextFile = async () => null;

    await saveNpmAuthTokenUsing(
      readTextFile,
      writeTextFile,
      "/home/user",
      someRegistry,
      someToken
    );

    expect(writes).toEqual([
      {
        path: "/home/user/.npmrc",
        content: "//r.example/:_authToken=some-token",
        options: { mode: 0o600 },
      },
    ]);
  });

  it("should write .upmconfig.toml readable by the owner only", async () => {
    const { writes, writeTextFile } = makeWriteTextFile();

    await saveUpmConfigFileUsing(
      writeTextFile,
      "/home/user/.upmconfig.toml",
      {
        npmAuth: { "https://r.example": { token: "some-token" } },
      }
    );

    expect(writes).toHaveLength(1);
    expect(writes[0]?.options).toEqual({ mode: 0o600 });
  });

  it("should not force a mode on the project manifest", async () => {
    const { writes, writeTextFile } = makeWriteTextFile();
    const readTextFile = async () => null;

    await saveProjectManifestUsing(readTextFile, writeTextFile, "/project", {
      dependencies: {},
    });

    expect(writes).toHaveLength(1);
    expect(writes[0]?.path).toEqual("/project/Packages/manifest.json");
    expect(writes[0]?.options).toBeUndefined();
    expect(writes[0]?.content.endsWith("\n")).toBe(true);
  });

  it("should not rewrite an unchanged project manifest", async () => {
    const { writes, writeTextFile } = makeWriteTextFile();
    const content = JSON.stringify({ dependencies: {} }, null, 2) + "\n";
    const readTextFile = async () => content;

    await saveProjectManifestUsing(readTextFile, writeTextFile, "/project", {
      dependencies: {},
    });

    expect(writes).toHaveLength(0);
  });

  it("should rewrite the manifest when the content differs", async () => {
    const { writes, writeTextFile } = makeWriteTextFile();
    const readTextFile = async () =>
      JSON.stringify({ dependencies: {} }, null, 2) + "\n";

    await saveProjectManifestUsing(readTextFile, writeTextFile, "/project", {
      dependencies: {
        [DomainName.parse("com.some.package")]: SemanticVersion.parse("1.0.0"),
      },
    });

    expect(writes).toHaveLength(1);
  });
});
