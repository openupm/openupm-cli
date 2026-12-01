import { EOL } from "node:os";
import {
  CompatibilityCheckFailedError,
  PackageIncompatibleError,
  UnresolvedDependenciesError,
  type UnresolvedDependency,
} from "../app/add-dependencies.js";
import { EditorNotInstalledError } from "../app/builtin-packages.js";
import {
  ProjectVersionMalformedError,
  ProjectVersionMissingError,
} from "../app/determine-editor-version.js";
import {
  ManifestMalformedError,
  ManifestMissingError,
} from "../app/get-dependencies.js";
import { DependencyGraphTooLargeError } from "../app/resolve-dependencies.js";
import {
  EditorVersionNotSupportedError,
  PackumentNotFoundError,
} from "../domain/common-errors.js";
import { stringifyEditorVersion } from "../domain/editor-version.js";
import {
  NoStableError,
  NoVersionsError,
  VersionNotFoundError,
  type ResolvePackumentVersionError,
} from "../domain/packument.js";
import { recordEntries } from "../domain/record-utils.js";
import {
  NoHomePathError,
  OSNotSupportedError,
  VersionNotSupportedOnOsError,
} from "../domain/special-paths.js";
import { NoSystemUserProfilePath, UpmConfigMalformedError } from "../domain/upm-config.js";
import {
  RegistryAuthenticationError,
  RegistryUnreachableError,
} from "../io/common-errors.js";
import type { Logger } from "./logger.js";
import { ResultCodes } from "./result-codes.js";

function errorMessageFor(error: ResolvePackumentVersionError): string {
  if (error instanceof PackumentNotFoundError) return "package not found";
  else return "version not found";
}

const unrecognizedErrorMessage = "A fatal error occurred.";

function stringifyUnresolvedDependency(
  dependency: UnresolvedDependency
): string {
  return (
    `${dependency.name}@${dependency.version}${EOL}` +
    recordEntries(dependency.errors).map(
      ([errorSource, error]) =>
        `  - "${errorSource}": ${errorMessageFor(error)}`
    )
  );
}

function makeErrorMessageFor(error: unknown): string | null {
  if (error instanceof PackumentNotFoundError)
    return `Package "${error.packageName}" could not be found.`;
  if (error instanceof EditorVersionNotSupportedError)
    return `OpenUPM is not compatible with Unity ${stringifyEditorVersion(
      error.version
    )}.`;
  if (error instanceof CompatibilityCheckFailedError)
    return `Could not confirm editor compatibility for ${error.packageSpec}.`;
  if (error instanceof PackageIncompatibleError)
    return `"${
      error.packageSpec
    }" is not compatible with Unity ${stringifyEditorVersion(
      error.editorVersion
    )}.`;
  if (error instanceof UnresolvedDependenciesError)
    return (
      `"${error.packageSpec}" has one or more unresolved dependencies and was not added.${EOL}` +
      `${error.dependencies.map(stringifyUnresolvedDependency).join(EOL)}`
    );
  if (error instanceof DependencyGraphTooLargeError)
    return `Dependency resolution stopped because the dependency graph exceeded ${
      error.limit
    } ${
      error.limitKind === "nodes" ? "packages" : "levels"
    }. The registry data looks broken.`;
  if (error instanceof NoVersionsError)
    return `"${error.packageName}" can not be added because it has no published versions.`;
  if (error instanceof VersionNotFoundError)
    return `Can not add "${error.packageName}" because version ${error.requestedVersion} could not be found in any registry.`;
  if (error instanceof EditorNotInstalledError)
    return "Your projects Unity editor version is not installed.";
  if (error instanceof RegistryAuthenticationError)
    return `The registry at "${error.registryUrl}" refused your request because you are not authenticated.`;
  if (error instanceof RegistryUnreachableError)
    return `The registry at "${error.registryUrl}" could not be reached: ${error.reason}`;
  if (error instanceof UpmConfigMalformedError)
    return `The Unity config at "${error.configPath}" could not be parsed: ${error.details}`;
  if (error instanceof VersionNotSupportedOnOsError)
    return "Your projects Unity editor version is not supported on your OS.";
  if (error instanceof OSNotSupportedError)
    return "Unity does not support your OS.";
  if (error instanceof ManifestMissingError)
    return `Project manifest could not be found at "${error.expectedPath}".`;
  if (error instanceof ManifestMalformedError)
    return "Project manifest could not be parsed because it has malformed content.";
  if (error instanceof ProjectVersionMissingError)
    return `Project version could not be found at "${error.expectedPath}".`;
  if (error instanceof ProjectVersionMalformedError)
    return "Project version could not be parsed because it has malformed content.";
  if (error instanceof NoHomePathError)
    return "Could not determine path of home directory.";
  if (error instanceof NoSystemUserProfilePath)
    return "Could not determine path of system user directory.";
  if (error instanceof NoStableError)
    return "Seems like the package you requested has no stable versions.";
  return null;
}

function tryMakeFixSuggestionFor(error: unknown): string | null {
  if (error instanceof PackumentNotFoundError)
    return "Did you make a typo when spelling the name?";
  if (error instanceof CompatibilityCheckFailedError)
    return `Fix the issue or run with --force to add anyway.`;
  if (error instanceof PackageIncompatibleError)
    return "Add a different version or run with --force to add anyway.";
  if (error instanceof UnresolvedDependenciesError)
    return "Resolve the dependency issues or run with --force to add anyway.";
  if (error instanceof DependencyGraphTooLargeError)
    return "Report the package to the registry maintainer; the metadata is likely corrupted.";
  if (error instanceof VersionNotFoundError)
    return `Make sure you chose the right version. Here is a list of your options:${EOL}${error.availableVersions.join(
      ", "
    )}`;
  if (error instanceof EditorNotInstalledError)
    return `Make sure you have ${stringifyEditorVersion(
      error.version
    )} installed.`;
  if (error instanceof RegistryAuthenticationError)
    return `Use "openupm login" to authenticate with the registry.`;
  if (error instanceof RegistryUnreachableError)
    return "Check your network connection and the registry URL.";
  if (error instanceof UpmConfigMalformedError)
    return "Fix the reported issue in the file, or delete the file and run \"openupm login\" again.";
  if (
    error instanceof ManifestMissingError ||
    error instanceof ProjectVersionMissingError
  )
    return "Check if you are in the correct working directory.";
  if (
    error instanceof ManifestMalformedError ||
    error instanceof ProjectVersionMalformedError
  )
    return "Please fix any format errors and try again.";
  if (error instanceof NoHomePathError)
    return "Make sure you run OpenUPM with either the HOME or USERPROFILE environment variable set to your home path.";
  if (error instanceof NoSystemUserProfilePath)
    return "Make sure you run OpenUPM with the ALLUSERSPROFILE environment variable set to your home path.";
  return null;
}

/**
 * Formats an error and its causes for verbose output.
 * @param error The error to format.
 * @param depth The current cause depth. Used to avoid endless recursion.
 */
function formatError(error: unknown, depth = 0): string {
  if (!(error instanceof Error) || depth > 3) return String(error);
  const message = error.stack ?? error.message;
  if (error.cause === undefined) return message;
  return `${message}${EOL}Caused by: ${formatError(error.cause, depth + 1)}`;
}

/**
 * Prints information about an error to a logger.
 * @param log The logger to print to.
 * @param error The error.
 */
export function logError(log: Logger, error: unknown) {
  const message = makeErrorMessageFor(error);
  log.error("", message ?? unrecognizedErrorMessage);

  const fixSuggestion = tryMakeFixSuggestionFor(error);
  if (fixSuggestion !== null) log.notice("", fixSuggestion);

  if (log.level === "verbose") {
    // Unrecognized errors only show a generic message to users. In verbose
    // mode the underlying cause is printed so that the error is diagnosable.
    if (message === null) log.error("", formatError(error));
  } else {
    log.notice("", "Run with --verbose to get more information.");
  }
}

/**
 * Wraps a function with an error logger. Any errors thrown by the function
 * will be caught and logged. Afterward the process will exit with
 * {@link ResultCodes.Error}.
 * @param log The logger to print to.
 * @param cmd The function to wrap.
 * @returns A new function that has the same behaviour as the original but with
 * error logging.
 */
export function withErrorLogger<TArgs extends unknown[], TOut>(
  log: Logger,
  cmd: (...args: TArgs) => Promise<TOut>
): (...args: TArgs) => Promise<TOut> {
  return async (...args) => {
    try {
      return await cmd(...args);
    } catch (error) {
      logError(log, error);
      process.exit(ResultCodes.Error);
    }
  };
}
