import { coerceRegistryUrl, RegistryUrl } from "../../../src/domain/registry-url.js";
import { isZod } from "../../../src/domain/zod-utils.js";
import { describe, expect, it } from "vitest";

describe("registry-url", () => {
  describe("validation", () => {
    it.each(["http://registry.npmjs.org", "https://registry.npmjs.org"])(
      `"should be ok for "%s"`,
      (input) => {
        expect(isZod(input, RegistryUrl)).toBeTruthy();
      }
    );

    it.each([
      // Missing protocol
      "registry.npmjs.org/",
      // Trailing slash
      "http://registry.npmjs.org/",
    ])(`"should not be ok for "%s"`, (input) => {
      expect(isZod(input, RegistryUrl)).not.toBeTruthy();
    });
  });

  describe("coerce", () => {
    it("should coerce urls without protocol", () => {
      expect(coerceRegistryUrl("test.com")).toEqual("http://test.com");
    });

    it("should remove trailing slash", () => {
      expect(coerceRegistryUrl("http://test.com/")).toEqual("http://test.com");
    });
  });
});
