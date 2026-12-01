import chalk from "chalk";
import Table from "cli-table";
import {
  NoVersionsError,
  tryGetDisplayVersion,
  tryGetLatestVersion,
  type UnityPackument,
  type VersionedPackument,
} from "../domain/packument.js";
import { recordKeys } from "../domain/record-utils.js";

/**
 * A type describing the minimum required properties of a packument
 * for being able to be formatted as a table.
 */
type TableablePackument = Pick<UnityPackument, "name" | "time" | "date"> &
  VersionedPackument;

/**
 * Formats an array of packuments as a table. The table is returned
 * as a single string (Includes line breaks).
 * @param packuments The packuments.
 */
export function formatAsTable(
  packuments: ReadonlyArray<TableablePackument>
): string {
  const table = new Table({
    head: ["Name", "Version", "Date"],
    colWidths: [42, 20, 12],
  });

  function getTableRow(
    packument: TableablePackument
  ): [string, string, string] {
    const name = sanitizeForTerminal(packument.name);
    // Search results carry the latest version in `dist-tags`. Degrade to an
    // empty cell instead of crashing on registries that omit it.
    const version = sanitizeForTerminal(tryGetLatestVersion(packument) ?? "");
    let date = "";
    if (packument.time && packument.time.modified)
      date = packument.time.modified.split("T")[0]!;
    if (packument.date) {
      date = packument.date.toISOString().slice(0, 10);
    }
    return [name, version, sanitizeForTerminal(date)];
  }

  const rows = packuments.map(getTableRow);
  rows.forEach((row) => table.push(row));
  return table.toString();
}

/**
 * Removes control characters that could manipulate the terminal, such as ANSI
 * escape sequences, from a string that comes from a package registry. Tabs and
 * newlines are kept because package descriptions use them.
 * @param value The untrusted string.
 * @returns The string without terminal control characters.
 */
export function sanitizeForTerminal(value: string): string {
  // Strip C0 and C1 controls except tab (0x09) and newline (0x0A).
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");
}

/**
 * Creates a string from a packument containing relevant information. This can
 * be printed to the console.
 *
 * The string is multiline.
 * @param packument The packument to format.
 * @param eol The string to use to delimit lines, for example {@link import("os").EOL}.
 * @returns The formatted string.
 * @throws {NoVersionsError} If the packument has no published versions.
 */
export function formatPackumentInfo(
  packument: UnityPackument,
  eol: string
): string {
  let output = "";

  const versionCount = recordKeys(packument.versions).length;
  const ver = tryGetDisplayVersion(packument);
  if (ver === null) throw new NoVersionsError(packument.name);
  const verInfo = packument.versions[ver]!;
  const license = sanitizeForTerminal(
    verInfo.license || "proprietary or unlicensed"
  );
  const displayName = verInfo.displayName
    ? sanitizeForTerminal(verInfo.displayName)
    : undefined;
  const description = verInfo.description || packument.description;
  const keywords = verInfo.keywords || packument.keywords;
  const homepage = verInfo.homepage;
  const dist = verInfo.dist;
  const dependencies = verInfo.dependencies;
  const latest = packument["dist-tags"]?.latest;
  let time = packument.time?.modified;
  if (!time && packument.time !== undefined) {
    // Prefer the tag, but fall back to the version we actually display when
    // the tag is missing or stale.
    if (latest !== undefined && latest in packument.time)
      time = packument.time[latest];
    else if (ver in packument.time) time = packument.time[ver];
  }

  output += eol;
  output += `${chalk.greenBright(
    sanitizeForTerminal(packument.name)
  )}@${chalk.greenBright(
    sanitizeForTerminal(ver)
  )} | ${chalk.green(license)} | versions: ${chalk.yellow(
    versionCount
  )}${eol}${eol}`;

  if (displayName) output += chalk.greenBright(displayName) + eol;
  if (description)
    output += sanitizeForTerminal(description) + eol;
  if (description && description.includes("\n")) output += eol;
  if (homepage) output += chalk.cyan(sanitizeForTerminal(homepage)) + eol;
  if (keywords)
    output += `keywords: ${keywords.map(sanitizeForTerminal).join(", ")}` + eol;

  if (dist) {
    output += eol;
    output += `dist${eol}`;
    output += `.tarball: ${chalk.cyan(sanitizeForTerminal(dist.tarball))}${eol}`;
    if (dist.shasum)
      output += `.shasum: ${chalk.yellow(
        sanitizeForTerminal(dist.shasum)
      )}${eol}`;
    if (dist.integrity)
      output += `.integrity: ${chalk.yellow(
        sanitizeForTerminal(dist.integrity)
      )}${eol}`;
  }

  if (dependencies && recordKeys(dependencies).length > 0) {
    output += eol;
    output += `dependencies${eol}`;
    output += recordKeys(dependencies)
      .sort()
      .reduce(
        (acc, dependencyName) =>
          `${acc + chalk.yellow(
            sanitizeForTerminal(dependencyName)
          )} ${sanitizeForTerminal(dependencies[dependencyName] ?? "")}${eol}`,
        ""
      );
  }

  output += eol;
  output += `latest: ${chalk.greenBright(sanitizeForTerminal(ver))}${eol}`;

  output += eol;
  output += `published at ${chalk.yellow(
    time === undefined ? "unknown" : sanitizeForTerminal(time)
  )}${eol}`;

  output += eol;
  output += `versions:${eol}${Object.keys(packument.versions)
    .map((version) => "  " + chalk.greenBright(sanitizeForTerminal(version)))
    .join(eol)}`;

  return output;
}
