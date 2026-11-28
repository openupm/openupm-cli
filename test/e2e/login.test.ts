import path from "path";
import fse from "fs-extra";
import { ResultCodes } from "../../src/cli/result-codes";
import { runOpenupm } from "./run";
import {
  dropDirectory,
  prepareTemporaryHomeDirectory,
} from "./setup/directories";
import { e2eTestRegistryUrl } from "./setup/test-registry";

describe("login", () => {
  jest.setTimeout(30000);

  it("should save a token for the registry", async () => {
    const homeDirectory = await prepareTemporaryHomeDirectory();
    const env = { HOME: homeDirectory, USERPROFILE: homeDirectory };

    try {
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
    } finally {
      await dropDirectory(homeDirectory);
    }
  });
});
