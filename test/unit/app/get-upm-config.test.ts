import { loadUpmConfigUsing } from "../../../src/app/get-upm-config.js";
import type { UpmConfigMalformedError } from "../../../src/domain/upm-config.js";
import type { ReadTextFile } from "../../../src/io/fs.js";
import { describe, expect, it } from "vitest";

describe("load upm config", () => {
  const configPath = "/home/user/.upmconfig.toml";

  it("should be null if the file does not exist", async () => {
    const readTextFile: ReadTextFile = async () => null;

    const actual = await loadUpmConfigUsing(readTextFile, configPath);

    expect(actual).toBeNull();
  });

  it("should parse a valid config", async () => {
    const readTextFile: ReadTextFile = async () =>
      ['[npmAuth."https://r.example"]', 'token = "abc"', ""].join("\n");

    const actual = await loadUpmConfigUsing(readTextFile, configPath);

    expect(actual).toEqual({
      npmAuth: { "https://r.example": { token: "abc" } },
    });
  });

  it("should name the file and the problem when parsing fails", async () => {
    const readTextFile: ReadTextFile = async () =>
      ['[npmAuth."https://r.example"]', "token = 5", ""].join("\n");

    await expect(loadUpmConfigUsing(readTextFile, configPath)).rejects.toMatchObject(
      {
        configPath,
        details: expect.stringContaining("npmAuth"),
      } satisfies Partial<UpmConfigMalformedError>
    );
  });
});
