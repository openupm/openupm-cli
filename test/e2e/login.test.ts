import path from "path";
import fse from "fs-extra";
import { ResultCodes } from "../../src/cli/result-codes.js";
import { runOpenupm } from "./run.js";
import {
  dropDirectory,
  prepareTemporaryHomeDirectory,
} from "./setup/directories.js";
import { e2eTestRegistryUrl } from "./setup/test-registry.js";
import { describe, expect, it, vi } from "vitest";

describe("login", () => {
  vi.setConfig({ testTimeout: 30000 });

  it("should save a token for the registry", async () => {
    const homeDirectory = await prepareTemporaryHomeDirectory();
    const env = { HOME: homeDirectory, USERPROFILE: homeDirectory };

    try {
      // Seed an entry the CLI does not know about, plus an existing auth
      // entry, to check that a login keeps the rest of the file.
      await fse.writeFile(
        path.join(homeDirectory, ".upmconfig.toml"),
        [
          'customTopLevel = "keep me"',
          "",
          `[npmAuth."${e2eTestRegistryUrl}"]`,
          'token = "old-token"',
          'email = "tester@example.com"',
          "",
        ].join("\n")
      );

      const output = await runOpenupm(
        homeDirectory,
        [
          "login",
          "-r",
          e2eTestRegistryUrl,
          "-u",
          "tester",
          "-p",
          "123456",
          "-e",
          "tester@example.com",
        ],
        { env }
      );

      expect(output.code).toEqual(ResultCodes.Ok);
      expect(output.stdErr).toEqual(
        expect.arrayContaining([
          expect.stringContaining("you are authenticated as 'tester'"),
        ])
      );

      const npmrc = await fse.readFile(
        path.join(homeDirectory, ".npmrc"),
        "utf8"
      );
      expect(npmrc).toContain("//localhost:4873/:_authToken=");

      const upmConfig = await fse.readFile(
        path.join(homeDirectory, ".upmconfig.toml"),
        "utf8"
      );
      expect(upmConfig).toContain(e2eTestRegistryUrl);
      expect(upmConfig).toContain("token");
      expect(upmConfig).toContain('customTopLevel = "keep me"');
    } finally {
      await dropDirectory(homeDirectory);
    }
  });
});
