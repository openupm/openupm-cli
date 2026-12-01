import { z } from "zod";
import {
  parseUpmConfig,
  UpmConfigMalformedError,
  type UpmConfig,
} from "../domain/upm-config.js";
import type { ReadTextFile } from "../io/fs.js";

/**
 * Makes a short, user-facing description of a config parse error.
 * @param error The error thrown while parsing.
 * @returns A one-line description.
 */
function describeParseError(error: unknown): string {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    if (issue === undefined) return "The content does not match the schema.";
    const path = issue.path.join(".");

    // Union failures (basic vs token auth) only say "Invalid input" at the
    // top level; the nested issues name what was actually wrong.
    if (issue.code === "invalid_union") {
      const nested = [
        ...new Set(
          issue.errors.flatMap((it) =>
            it.map(({ message, path: issuePath }) => {
              const nestedPath = issuePath.join(".");
              return nestedPath.length > 0
                ? `${nestedPath}: ${message}`
                : message;
            })
          )
        ),
      ];
      const detail =
        nested.length > 0 ? nested.join("; ") : "no variant matched";
      return path.length > 0 ? `${path}: ${detail}` : detail;
    }

    return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
  }

  if (error instanceof Error) return error.message;

  return String(error);
}

/**
 * Loads an upm-config file.
 * @param readFile IO function for reading the file.
 * @param filePath Path of the upm-config file.
 * @returns The config or null if it was not found.
 * @throws {UpmConfigMalformedError} If the file exists but could not be parsed.
 */
export async function loadUpmConfigUsing(
  readFile: ReadTextFile,
  filePath: string
): Promise<UpmConfig | null> {
  const stringContent = await readFile(filePath);
  if (stringContent === null) return null;

  try {
    return parseUpmConfig(stringContent);
  } catch (error) {
    throw new UpmConfigMalformedError(filePath, describeParseError(error));
  }
}
