import { EOL } from "os";
import path from "path";
import {
  getUserUpmConfigPathFor,
  NoSystemUserProfilePath,
  parseUpmConfig,
  serializeUpmConfig,
} from "../../../src/domain/upm-config.js";
import { someRegistryUrl } from "../../common/data-registry.js";
import { describe, expect, it } from "vitest";

describe("upm config", () => {
  describe("get user config path", () => {
    const someHomeDirectory = path.resolve("/home/user/");
    const someAllUsersDirectory = path.resolve("/all-users/");

    it("should be UPM_USER_CONFIG_FILE env if set", () => {
      const expected = path.resolve("/home/user/.config/.upmconfig.toml");

      const upmConfigPath = getUserUpmConfigPathFor(
        { UPM_USER_CONFIG_FILE: expected },
        someHomeDirectory,
        false
      );

      expect(upmConfigPath).toEqual(expected);
    });

    it("should be home path for regular users", () => {
      const expected = path.join(someHomeDirectory, ".upmconfig.toml");

      const upmConfigPath = getUserUpmConfigPathFor(
        {},
        someHomeDirectory,
        false
      );

      expect(upmConfigPath).toEqual(expected);
    });

    it("should be service account path for system user", () => {
      const expected = path.join(
        someAllUsersDirectory,
        "/Unity/config/ServiceAccounts/.upmconfig.toml"
      );

      const upmConfigPath = getUserUpmConfigPathFor(
        { ALLUSERSPROFILE: someAllUsersDirectory },
        someHomeDirectory,
        true
      );

      expect(upmConfigPath).toEqual(expected);
    });

    it("should be fail for system user if required env is not set", () => {
      expect(() =>
        getUserUpmConfigPathFor({}, someHomeDirectory, true)
      ).toThrow(NoSystemUserProfilePath);
    });
  });

  describe("parse", () => {
    const someEmail = "user@mail.com";
    const someToken = "isehusehgusheguszg8gshg";

    function makeUpmConfigEntryToml(entry: {
      url: string;
      _auth?: string;
      email?: string;
      alwaysAuth?: boolean;
      token?: string;
      _authToken?: string;
    }): string {
      const lines = [`[npmAuth."${entry.url}"]`];
      if (entry._auth !== undefined) lines.push(`_auth = "${entry._auth}"`);
      if (entry.email !== undefined) lines.push(`email = "${entry.email}"`);
      if (entry.token !== undefined) lines.push(`token = "${entry.token}"`);
      if (entry._authToken !== undefined)
        lines.push(`_authToken = "${entry._authToken}"`);
      if (entry.alwaysAuth !== undefined)
        lines.push(`alwaysAuth = ${entry.alwaysAuth}`);
      return lines.join(EOL);
    }

    it("should parse empty", () => {
      const actual = parseUpmConfig("");

      expect(actual).toEqual({});
    });

    it("should parse valid basic auth", () => {
      const actual = parseUpmConfig(
        makeUpmConfigEntryToml({
          url: someRegistryUrl,
          _auth: "dXNlcjpwYXNz", // user:pass
          email: someEmail,
          alwaysAuth: true,
        })
      );

      expect(actual).toEqual({
        npmAuth: {
          [someRegistryUrl]: {
            _auth: "dXNlcjpwYXNz", // user:pass
            email: someEmail,
            alwaysAuth: true,
          },
        },
      });
    });

    it("should load valid token auth", () => {
      const actual = parseUpmConfig(
        makeUpmConfigEntryToml({
          url: someRegistryUrl,
          token: someToken,
          alwaysAuth: true,
        })
      );

      expect(actual).toEqual({
        npmAuth: {
          [someRegistryUrl]: {
            token: someToken,
            alwaysAuth: true,
          },
        },
      });
    });

    it("should parse basic auth without an email", () => {
      const actual = parseUpmConfig(
        makeUpmConfigEntryToml({
          url: someRegistryUrl,
          _auth: "dXNlcjpwYXNz", // user:pass
        })
      );

      expect(actual).toEqual({
        npmAuth: {
          [someRegistryUrl]: {
            _auth: "dXNlcjpwYXNz", // user:pass
          },
        },
      });
    });

    it("should parse an npm style _authToken entry", () => {
      const actual = parseUpmConfig(
        makeUpmConfigEntryToml({
          url: someRegistryUrl,
          _authToken: someToken,
          alwaysAuth: true,
        })
      );

      expect(actual).toEqual({
        npmAuth: {
          [someRegistryUrl]: {
            _authToken: someToken,
            alwaysAuth: true,
          },
        },
      });
    });

    it("should preserve unknown top level keys", () => {
      const actual = parseUpmConfig(
        [
          'customTopLevel = "keep me"',
          "[someTool]",
          "enabled = true",
          "",
          makeUpmConfigEntryToml({
            url: someRegistryUrl,
            token: someToken,
          }),
          "",
        ].join(EOL)
      );

      expect(actual).toEqual({
        customTopLevel: "keep me",
        someTool: { enabled: true },
        npmAuth: {
          [someRegistryUrl]: { token: someToken },
        },
      });
    });

    it("should not reshape unknown arrays or dates", () => {
      const source = [
        'extra = ["a", "b"]',
        "created = 2024-01-02T03:04:05Z",
        "",
      ].join(EOL);

      const parsed = parseUpmConfig(source);
      const reparsed = parseUpmConfig(serializeUpmConfig(parsed));

      expect(parsed).toMatchObject({ extra: ["a", "b"] });
      expect(reparsed).toEqual(parsed);
    });
  });
});
