import fse from "fs-extra";
import fs from "fs/promises";
import { Dirent } from "node:fs";
import {
  getDirectoriesInFs,
  readTextFile,
  writeTextFile,
} from "../../../src/io/fs";
import { makeNodeError } from "./node-error.mock";

// jest types the readdir mock with its last overload, which returns entries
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
        jest.spyOn(fs, "readdir").mockRejectedValue(expected);

        await expect(getDirectoriesIn("/good/path/")).rejects.toEqual(expected);
      });

      it("should get names of directories", async () => {
        jest
          .spyOn(fs, "readdir")
          .mockResolvedValue([makeDirent("a", true), makeDirent("b", true)]);
        const { getDirectoriesIn } = makeDependencies();

        const actual = await getDirectoriesIn("/good/path/");

        expect(actual).toEqual(["a", "b"]);
      });

      it("should get only directories", async () => {
        jest
          .spyOn(fs, "readdir")
          .mockResolvedValue([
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
      jest.spyOn(fs, "readFile").mockResolvedValue(expected);

      const actual = await readTextFile("path/to/file.txt");

      expect(actual).toEqual(expected);
    });

    it("should be null if file is missing", async () => {
      jest.spyOn(fs, "readFile").mockRejectedValue(makeNodeError("ENOENT"));

      const content = await readTextFile("path/to/file.txt");

      expect(content).toBeNull();
    });

    it("should fail if file could not be read", async () => {
      const expected = makeNodeError("EACCES");
      jest.spyOn(fs, "readFile").mockRejectedValue(expected);

      await expect(readTextFile("path/to/file.txt")).rejects.toEqual(expected);
    });
  });

  describe("write text", () => {
    beforeEach(() => {
      jest.spyOn(fse, "ensureDir").mockResolvedValue(undefined!);
      jest.spyOn(fs, "realpath").mockRejectedValue(makeNodeError("ENOENT"));
      jest.spyOn(fs, "writeFile").mockResolvedValue(undefined);
      jest.spyOn(fs, "chmod").mockResolvedValue(undefined);
      jest.spyOn(fs, "rename").mockResolvedValue(undefined);
      jest.spyOn(fs, "rm").mockResolvedValue(undefined);
    });

    it("should be ok for valid write", async () => {
      await expect(
        writeTextFile("path/to/file.txt", "content")
      ).resolves.toBeUndefined();
    });

    it("should write next to the target and rename it into place", async () => {
      const fsWrite = jest.spyOn(fs, "writeFile");
      const fsRename = jest.spyOn(fs, "rename");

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
      jest.spyOn(fs, "realpath").mockResolvedValue("/real/file.txt");
      jest.spyOn(fs, "stat").mockResolvedValue({ mode: 0o100640 } as never);
      const fsRename = jest.spyOn(fs, "rename");

      await writeTextFile("path/to/file.txt", "content");

      expect(fsRename).toHaveBeenCalledWith(
        expect.stringMatching(/^\/real\/\.file\.txt\..*\.tmp$/),
        "/real/file.txt"
      );
    });

    it("should keep the mode of an existing file", async () => {
      jest.spyOn(fs, "realpath").mockResolvedValue("path/to/file.txt");
      jest.spyOn(fs, "stat").mockResolvedValue({ mode: 0o100640 } as never);
      const fsChmod = jest.spyOn(fs, "chmod");

      await writeTextFile("path/to/file.txt", "content");

      expect(fsChmod).toHaveBeenCalledWith(expect.any(String), 0o640);
    });

    it("should use an explicit mode for new files", async () => {
      const fsWrite = jest.spyOn(fs, "writeFile");

      await writeTextFile("path/to/file.txt", "content", { mode: 0o600 });

      expect(fsWrite).toHaveBeenCalledWith(expect.any(String), "content", {
        mode: 0o600,
      });
    });

    it("should ensure directory exists", async () => {
      const fseEnsureDir = jest.spyOn(fse, "ensureDir");

      await writeTextFile("/path/to/file.txt", "content");

      expect(fseEnsureDir).toHaveBeenCalledWith("/path/to");
    });

    it("should fail if directory could not be ensured", async () => {
      const expected = makeNodeError("EACCES");
      jest.spyOn(fse, "ensureDir").mockRejectedValue(expected as never);

      await expect(
        writeTextFile("/path/to/file.txt", "content")
      ).rejects.toEqual(expected);
    });

    it("should remove the temporary file and keep the target when writing fails", async () => {
      const expected = makeNodeError("EACCES");
      jest.spyOn(fs, "writeFile").mockRejectedValue(expected as never);
      const fsRename = jest.spyOn(fs, "rename");
      const fsRm = jest.spyOn(fs, "rm");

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
