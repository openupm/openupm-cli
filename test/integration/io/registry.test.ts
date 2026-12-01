import { default as npmSearch, type default as search } from "libnpmsearch";
import { loginCouch } from "npm-profile";
import npmFetch from "npm-registry-fetch";
import { noopLogger } from "../../../src/domain/logging.js";
import {
  type HttpErrorLike,
  RegistryAuthenticationError,
  RegistryUnreachableError,
} from "../../../src/io/common-errors.js";
import { DomainName } from "../../../src/domain/domain-name.js";
import type { Registry } from "../../../src/domain/registry.js";
import {
  getAllRegistryPackumentsUsing,
  getAuthTokenUsing,
  getRegistryPackumentUsing,
  searchRegistryUsing,
} from "../../../src/io/registry.js";
import { someRegistry, someRegistryUrl } from "../../common/data-registry.js";
import { describe, expect, it, vi } from "vitest";

vi.mock("npm-registry-fetch");
vi.mock("libnpmsearch");
vi.mock("npm-profile");

describe("registry io", () => {
  describe("fetch all packuments", () => {
    function makeDependencies() {
      const fetchAllRegistryPackuments =
        getAllRegistryPackumentsUsing(noopLogger);
      return { fetchAllRegistryPackuments } as const;
    }

    it("should fail on non-auth error response", async () => {
      const expected: HttpErrorLike = {
        message: "Idk, it failed",
        name: "FakeError",
        statusCode: 500,
      };
      vi.mocked(npmFetch.json).mockRejectedValue(expected);
      const { fetchAllRegistryPackuments } = makeDependencies();

      await expect(fetchAllRegistryPackuments(someRegistry)).rejects.toEqual(
        expected
      );
    });

    it("should fail on auth error response", async () => {
      const expected: HttpErrorLike = {
        message: "Idk, it failed",
        name: "FakeError",
        statusCode: 401,
      };
      vi.mocked(npmFetch.json).mockRejectedValue(expected);
      const { fetchAllRegistryPackuments } = makeDependencies();

      await expect(
        fetchAllRegistryPackuments(someRegistry)
      ).rejects.toBeInstanceOf(RegistryAuthenticationError);
    });

    it("should succeed on ok response", async () => {
      vi.mocked(npmFetch.json).mockResolvedValue({
        _updated: 123,
      });
      const { fetchAllRegistryPackuments } = makeDependencies();

      const actual = await fetchAllRegistryPackuments(someRegistry);

      expect(actual).toEqual([]);
    });
  });

  describe("npm api search", () => {
    function makeDependencies() {
      const npmApiSearch = searchRegistryUsing(noopLogger);
      return { npmApiSearch } as const;
    }

    it("should fail for non-auth error response", async () => {
      const expected: HttpErrorLike = {
        message: "Idk, it failed",
        name: "FakeError",
        statusCode: 500,
      };
      vi.mocked(npmSearch).mockRejectedValue(expected);
      const { npmApiSearch } = makeDependencies();

      await expect(npmApiSearch(someRegistry, "wow")).rejects.toEqual(expected);
    });

    it("should fail for auth error response", async () => {
      const expected: HttpErrorLike = {
        message: "Idk, it failed",
        name: "FakeError",
        statusCode: 401,
      };
      vi.mocked(npmSearch).mockRejectedValue(expected);
      const { npmApiSearch } = makeDependencies();

      await expect(npmApiSearch(someRegistry, "wow")).rejects.toBeInstanceOf(
        RegistryAuthenticationError
      );
    });

    it("should succeed for ok response", async () => {
      const expected = [{ name: "wow" } as search.Result];
      vi.mocked(npmSearch).mockResolvedValue(expected);
      const { npmApiSearch } = makeDependencies();

      const actual = await npmApiSearch(someRegistry, "wow");

      expect(actual).toEqual(expected);
    });
  });

  describe("get auth token", () => {
    function makeDependencies() {
      const getAuthToken = getAuthTokenUsing(noopLogger);
      return { getAuthToken } as const;
    }

    it("should log in to the given registry with username and password", async () => {
      vi.mocked(loginCouch).mockResolvedValue({
        token: "some-token",
        username: "some-user",
      });
      const { getAuthToken } = makeDependencies();

      await getAuthToken(someRegistryUrl, "some-user", "some-password");

      expect(loginCouch).toHaveBeenCalledWith("some-user", "some-password", {
        registry: someRegistryUrl,
      });
    });

    it("should return token from login", async () => {
      vi.mocked(loginCouch).mockResolvedValue({
        token: "some-token",
        username: "some-user",
      });
      const { getAuthToken } = makeDependencies();

      const actual = await getAuthToken(
        someRegistryUrl,
        "some-user",
        "some-password"
      );

      expect(actual).toEqual("some-token");
    });

    it("should fail if login fails", async () => {
      vi.mocked(loginCouch).mockRejectedValue(new Error("Unauthorized"));
      const { getAuthToken } = makeDependencies();

      await expect(
        getAuthToken(someRegistryUrl, "some-user", "some-password")
      ).rejects.toBeInstanceOf(RegistryAuthenticationError);
    });
  });

  describe("fetch packument", () => {
    it("should use registry auth", async () => {
      const registry: Registry = {
        ...someRegistry,
        auth: { token: "Some token" },
      };
      vi.mocked(npmFetch.json).mockResolvedValue({ name: "some.package" });
      const getRegistryPackument = getRegistryPackumentUsing(noopLogger);

      await getRegistryPackument(registry, DomainName.parse("some.package"));

      expect(npmFetch.json).toHaveBeenCalledWith(
        `${registry.url}/some.package`,
        expect.objectContaining({ forceAuth: registry.auth })
      );
    });

    it("should report an unreachable registry instead of masking the error", async () => {
      const networkError = new Error("connect ECONNREFUSED 127.0.0.1:1");
      vi.mocked(npmFetch.json).mockRejectedValue(networkError);
      const getRegistryPackument = getRegistryPackumentUsing(noopLogger);

      await expect(
        getRegistryPackument(someRegistry, DomainName.parse("some.package"))
      ).rejects.toBeInstanceOf(RegistryUnreachableError);
    });

    it("should return null on 404 responses", async () => {
      const notFound: HttpErrorLike = {
        message: "Not found",
        name: "HttpErrorNotFound",
        statusCode: 404,
      };
      vi.mocked(npmFetch.json).mockRejectedValue(notFound);
      const getRegistryPackument = getRegistryPackumentUsing(noopLogger);

      const actual = await getRegistryPackument(
        someRegistry,
        DomainName.parse("some.package")
      );

      expect(actual).toBeNull();
    });
  });
});
