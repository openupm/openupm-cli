import { decodeBase64, encodeBase64 } from "../../../src/domain/base64.js";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

describe("base 64", () => {
  it("should round-trip", () => {
    fc.assert(
      fc.property(fc.string(), (expected) => {
        const encoded = encodeBase64(expected);
        const actual = decodeBase64(encoded);

        expect(actual).toEqual(expected);
      })
    );
  });
});
