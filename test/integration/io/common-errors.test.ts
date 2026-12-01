import {
  makeRegistryInteractionError,
  type HttpErrorLike,
  RegistryAuthenticationError,
  RegistryUnreachableError,
} from "../../../src/io/common-errors.js";
import { someRegistryUrl } from "../../common/data-registry.js";
import { describe, expect, it } from "vitest";

describe("common error utilities", () => {
  describe("make registry interaction errors", () => {
    it("should be unreachable error if not a http error", () => {
      const error = new Error("connect ECONNREFUSED 127.0.0.1:1");

      const actual = makeRegistryInteractionError(error, someRegistryUrl);

      expect(actual).toBeInstanceOf(RegistryUnreachableError);
      expect((actual as RegistryUnreachableError).registryUrl).toEqual(
        someRegistryUrl
      );
      expect((actual as RegistryUnreachableError).reason).toEqual(error.message);
      expect((actual as RegistryUnreachableError).cause).toBe(error);
    });

    it("should be original error if not a 401 error", () => {
      const error: HttpErrorLike = {
        name: "Some error",
        message: "Http error",
        statusCode: 404,
      };

      const actual = makeRegistryInteractionError(
        error,
        someRegistryUrl
      );

      expect(actual).toEqual(error);
    });

    it("should be auth error if 401 error", () => {
      const error: HttpErrorLike = {
        name: "Some error",
        message: "Http error",
        statusCode: 401,
      };

      const actual = makeRegistryInteractionError(
        error,
        someRegistryUrl
      );

      expect(actual).toBeInstanceOf(RegistryAuthenticationError);
    });
  });
});
