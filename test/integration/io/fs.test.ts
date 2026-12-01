import fse from "fs-extra";
import fs from "fs/promises";
import type { Dirent } from "node:fs";
import {
  getDirectoriesInFs,
  readTextFile,
  writeTextFile,
} from "../../../src/io/fs.js";
import { makeNodeError } from "./node-error.mock.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

// vitest types the readdir mock with its last overload, which returns entries
// with buffer names, while the code under test only reads string names.
function makeDirent(name: string, isDirectory: boolean) {
  return { name, isDirectory: () => isDirectory } as Dirent as never;
}

describe("fs io", () => {
  describe("directory io", () => {
    describe("get directories", () => {
      function makeDependencies() {
        const getDirectoriesIn = getDirectoriesInFs;
        return { getDirectoriesIn } as const;
      }

      it("should fail if directory could not be read", async () => {
        const expected = makeNodeError("EACCES");
        const { getDirectoriesIn } = makeDependencies();
        vi.spyOn(fs, "readdir").mockRejectedValue(expected);

        await expect(getDirectoriesIn("/good/path/")).rejects.toEqual(expected);
      });

      it("should get names of directories", async () => {
        vi.spyOn(fs, "readdir").mockResolvedValue([
          makeDirent("a", true),
          makeDirent("b", true),
        ]);
        const { getDirectoriesIn } = makeDependencies();

        const actual = await getDirectoriesIn("/good/path/");

        expect(actual).toEqual(["a", "b"]);
      });

      it("should get only directories", async () => {
        vi.spyOn(fs, "readdir").mockResolvedValue([
          makeDirent("a", true),
          makeDirent("b.txt", false),
        ]);
        const { getDirectoriesIn } = makeDependencies();

        const actual = await getDirectoriesIn("/good/path/");

        expect(actual).toEqual(["a"]);
      });
    });
  });

  describe("read text", () => {
    it("should produce text if file can be read", async () => {
      const expected = "content";
      vi.spyOn(fs, "readFile").mockResolvedValue(expected);

      const actual = await readTextFile("path/to/file.txt");

      expect(actual).toEqual(expected);
    });

    it("should be null if file is missing", async () => {
      vi.spyOn(fs, "readFile").mockRejectedValue(makeNodeError("ENOENT"));

      const content = await readTextFile("path/to/file.txt");

      expect(content).toBeNull();
    });

    it("should fail if file could not be read", async () => {
      const expected = makeNodeError("EACCES");
      vi.spyOn(fs, "readFile").mockRejectedValue(expected);

      await expect(readTextFile("path/to/file.txt")).rejects.toEqual(expected);
    });
  });

  describe("write text", () => {
    beforeEach(() => {
      vi.spyOn(fse, "ensureDir").mockResolvedValue(undefined!);
      vi.spyOn(fs, "realpath").mockRejectedValue(makeNodeError("ENOENT"));
      vi.spyOn(fs, "writeFile").mockResolvedValue(undefined);
      vi.spyOn(fs, "chmod").mockResolvedValue(undefined);
      vi.spyOn(fs, "rename").mockResolvedValue(undefined);
      vi.spyOn(fs, "rm").mockResolvedValue(undefined);
    });

    it("should be ok for valid write", async () => {
      await expect(
        writeTextFile("path/to/file.txt", "content")
      ).resolves.toBeUndefined();
    });

    it("should write next to the target and rename it into place", async () => {
      const fsWrite = vi.spyOn(fs, "writeFile");
      const fsRename = vi.spyOn(fs, "rename");

      await writeTextFile("path/to/file.txt", "content");

      expect(fsWrite).toHaveBeenCalledWith(
        expect.stringMatching(/^path\/to\/\.file\.txt\..*\.tmp$/),
        "content",
        undefined
      );
      expect(fsRename).toHaveBeenCalledWith(
        expect.stringMatching(/^path\/to\/\.file\.txt\..*\.tmp$/),
        "path/to/file.txt"
      );
    });

    it("should write to the resolved symlink target", async () => {
      vi.spyOn(fs, "realpath").mockResolvedValue("/real/file.txt");
      vi.spyOn(fs, "stat").mockResolvedValue({ mode: 0o100640 } as never);
      const fsRename = vi.spyOn(fs, "rename");

      await writeTextFile("path/to/file.txt", "content");

      expect(fsRename).toHaveBeenCalledWith(
        expect.stringMatching(/^\/real\/\.file\.txt\..*\.tmp$/),
        "/real/file.txt"
      );
    });

    it("should keep the mode of an existing file", async () => {
      vi.spyOn(fs, "realpath").mockResolvedValue("path/to/file.txt");
      vi.spyOn(fs, "stat").mockResolvedValue({ mode: 0o100640 } as never);
      const fsChmod = vi.spyOn(fs, "chmod");

      await writeTextFile("path/to/file.txt", "content");

      expect(fsChmod).toHaveBeenCalledWith(expect.any(String), 0o640);
    });

    it("should use an explicit mode for new files", async () => {
      const fsWrite = vi.spyOn(fs, "writeFile");

      await writeTextFile("path/to/file.txt", "content", { mode: 0o600 });

      expect(fsWrite).toHaveBeenCalledWith(expect.any(String), "content", {
        mode: 0o600,
      });
    });

    it("should ensure directory exists", async () => {
      const fseEnsureDir = vi.spyOn(fse, "ensureDir");

      await writeTextFile("/path/to/file.txt", "content");

      expect(fseEnsureDir).toHaveBeenCalledWith("/path/to");
    });

    it("should fail if directory could not be ensured", async () => {
      const expected = makeNodeError("EACCES");
      vi.spyOn(fse, "ensureDir").mockRejectedValue(expected as never);

      await expect(
        writeTextFile("/path/to/file.txt", "content")
      ).rejects.toEqual(expected);
    });

    it("should remove the temporary file and keep the target when writing fails", async () => {
      const expected = makeNodeError("EACCES");
      vi.spyOn(fs, "writeFile").mockRejectedValue(expected as never);
      const fsRename = vi.spyOn(fs, "rename");
      const fsRm = vi.spyOn(fs, "rm");

      await expect(
        writeTextFile("/path/to/file.txt", "content")
      ).rejects.toEqual(expected);

      expect(fsRename).not.toHaveBeenCalled();
      expect(fsRm).toHaveBeenCalledWith(
        expect.stringMatching(/^\/path\/to\/\.file\.txt\..*\.tmp$/),
        { force: true }
      );
    });
  });
});
