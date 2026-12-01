import type { Dist } from "@npm/types";
import { CustomError } from "ts-custom-error";
import { Err, Ok, type Result } from "ts-results-es";
import type { PackumentNotFoundError } from "./common-errors.js";
import type { DomainName } from "./domain-name.js";
import type { UnityPackageManifest } from "./package-manifest.js";
import type {
  ResolvableVersion,
  LatestTag,
  StableTag,
} from "./package-spec.js";
import { recordKeys } from "./record-utils.js";
import {
  compareVersions,
  isStable,
  type SemanticVersion,
} from "./semantic-version.js";

/**
 * Contains information about a specific version of a package. This is based on
 * the information contained inside a Unity package manifest, with some
 * additions.
 */
export type UnityPackumentVersion = Readonly<
  UnityPackageManifest & {
    homepage?: string;
    dist?: Readonly<Dist>;
  }
>;

/**
 * Describes a package.
 */
export type UnityPackument = Readonly<{
  /**
   * The packages name.
   */
  name: DomainName;
  /**
   * The packages versions, organized by their version.
   */
  versions: Readonly<Record<SemanticVersion, UnityPackumentVersion>>;
  /**
   * Dist-tags. Only includes information about the latest version.
   */
  "dist-tags"?: Readonly<{ latest?: SemanticVersion }>;
  /**
   * May contain the latest version. Legacy property, use {@link dist-tags}
   * instead.
   */
  version?: SemanticVersion;
  /**
   * Short description for the package.
   */
  description?: string;
  /**
   * Package keywords.
   */
  keywords?: string[];
  /**
   * Information about package and version creation/modification times.
   */
  time?: Readonly<{
    [key: SemanticVersion]: string;
    created?: string;
    modified?: string;
  }>;
  // eslint-disable-next-line jsdoc/require-jsdoc
  date?: Date;
}>;

/**
 * The minimum properties a Packument must have in order for it's version
 * to be determined.
 */
export type VersionedPackument = Pick<UnityPackument, "dist-tags" | "version">;

/**
 * A type representing a searched packument. Instead of having all versions
 * this type only includes the latest version.
 */
export type SearchedPackument = Readonly<
  Omit<UnityPackument, "versions"> & {
    versions: Readonly<Record<SemanticVersion, "latest">>;
  }
>;

const hasLatestDistTag = <T extends VersionedPackument>(
  packument: T
): packument is T & {
  "dist-tags": { latest: SemanticVersion };
} => {
  return packument["dist-tags"]?.["latest"] !== undefined;
};

/**
 * Attempt to get the latest version from a package.
 * @param packument The package. All properties are assumed to be potentially
 * missing.
 */
export function tryGetLatestVersion(
  packument: VersionedPackument
): SemanticVersion | null {
  if (hasLatestDistTag(packument)) return packument["dist-tags"].latest;

  if (packument.version !== undefined) return packument.version;

  return null;
}

/**
 * Determines the version to display for a packument. Prefers the `latest` tag
 * and falls back to the highest published version when the tag is missing or
 * points at a version that is not published.
 * @param packument The packument.
 * @returns The version or null if the packument has no versions.
 */
export function tryGetDisplayVersion(
  packument: UnityPackument
): SemanticVersion | null {
  const latest = tryGetLatestVersion(packument);
  if (latest !== null && tryGetPackumentVersion(packument, latest) !== null)
    return latest;

  const versions = recordKeys(packument.versions);
  if (versions.length === 0) return null;
  return versions.slice().sort(compareVersions).at(-1)!;
}

/**
 * Attempts to get a specific version from a packument.
 * @param packument The packument.
 * @param version The version to search.
 * @returns The packument-version or null if not found.
 */
export function tryGetPackumentVersion(
  packument: UnityPackument,
  version: SemanticVersion
): UnityPackumentVersion | null {
  return packument.versions[version] ?? null;
}

/**
 * Error for when a packument with the searched name was found, but it
 * had no versions.
 */
export class NoVersionsError extends CustomError {
  constructor(public readonly packageName: DomainName) {
    super();
  }
}

/**
 * Error for when a packument with the searched name was found, but a specific
 * requested version did not exist.
 */
export class VersionNotFoundError extends CustomError {
  constructor(
    public readonly packageName: DomainName,
    public readonly requestedVersion: SemanticVersion,
    /**
     * A list of available versions.
     */
    public readonly availableVersions: ReadonlyArray<SemanticVersion>
  ) {
    super();
  }
}

/**
 * Error for when the latest stable version of a packument was requested, but
 * the packument had no stable versions.
 */
export class NoStableError extends CustomError {
  constructor(
    /**
     * The name of the packument.
     */
    public readonly packageName: DomainName
  ) {
    super();
  }
}

/**
 * A failed attempt at resolving a packument-version.
 */
export type ResolvePackumentVersionError =
  | PackumentNotFoundError
  | VersionNotFoundError;

/**
 * Resolved the latest version from a packument.
 * @param packument The packument.
 * @param requestedVersion The version to resolve. In this case indicates that
 * the latest version is requested.
 * @returns Result containing the resolved version. Will never be error.
 * @throws {NoVersionsError} If the packument had no versions at all.
 */
export function tryResolvePackumentVersion(
  packument: UnityPackument,
  requestedVersion: LatestTag
): Result<UnityPackumentVersion, never>;
/**
 * Resolved the latest stable version from a packument.
 * @param packument The packument.
 * @param requestedVersion The version to resolve. In this case indicates that
 * the latest stable version is requested.
 * @returns Result containing the resolved version or an error.
 * @throws {NoVersionsError} If the packument had no versions at all.
 */
export function tryResolvePackumentVersion(
  packument: UnityPackument,
  requestedVersion: StableTag
): Result<UnityPackumentVersion, NoStableError>;
/**
 * Attempts to resolve a specific version from a packument.
 * @param packument The packument.
 * @param requestedVersion The version to resolve.
 * @returns Result containing the resolved version. Will be error if the
 * version was not found.
 */
export function tryResolvePackumentVersion(
  packument: UnityPackument,
  requestedVersion: SemanticVersion
): Result<UnityPackumentVersion, VersionNotFoundError>;
/**
 * Attempts to resolve a version from a packument.
 * @param packument The packument.
 * @param requestedVersion The version to resolve.
 * @returns A result containing the version or an error if it could not be
 * resolved.
 * @throws {NoVersionsError} If the packument had no versions at all.
 */
export function tryResolvePackumentVersion(
  packument: UnityPackument,
  requestedVersion: ResolvableVersion
): Result<UnityPackumentVersion, VersionNotFoundError>;
export function tryResolvePackumentVersion(
  packument: UnityPackument,
  requestedVersion: ResolvableVersion
) {
  const allVersions = recordKeys(packument.versions);
  if (allVersions.length === 0) throw new NoVersionsError(packument.name);
  const sortedVersions = allVersions.slice().sort(compareVersions);

  // Find the latest version
  if (requestedVersion === "latest") {
    const latestVersion = tryGetLatestVersion(packument);
    // A registry can report a `latest` tag (or legacy `version`) that is not
    // among the published versions, for example after an unpublish. Fall back
    // to the highest published version instead of failing on a missing entry.
    const resolved =
      latestVersion !== null
        ? tryGetPackumentVersion(packument, latestVersion)
        : null;
    return Ok(
      resolved ?? tryGetPackumentVersion(packument, sortedVersions.at(-1)!)!
    );
  }

  if (requestedVersion === "stable") {
    const version = sortedVersions.findLast(isStable);
    if (version === undefined) return Err(new NoStableError(packument.name));
    return Ok(tryGetPackumentVersion(packument, version)!);
  }

  // Find a specific version
  if (!sortedVersions.includes(requestedVersion))
    return Err(
      new VersionNotFoundError(packument.name, requestedVersion, sortedVersions)
    );

  return Ok(tryGetPackumentVersion(packument, requestedVersion)!);
}

/**
 * Checks whether a packument has an entry for a version.
 * @param packument The packument to check.
 * @param version The version to check for.
 */
export function packumentHasVersion(
  packument: UnityPackument,
  version: SemanticVersion
): boolean {
  const versions = recordKeys(packument.versions);
  return versions.includes(version);
}
