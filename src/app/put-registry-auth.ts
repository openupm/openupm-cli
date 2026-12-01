import type { AuthOptions } from "npm-registry-fetch";
import { encodeBase64 } from "../domain/base64.js";
import { partialApply } from "../domain/fp-utils.js";
import type { RegistryUrl } from "../domain/registry-url.js";
import type { UpmConfig, UpmConfigEntry } from "../domain/upm-config.js";
import { removeExplicitUndefined } from "../domain/zod-utils.js";
import type { ReadTextFile, WriteTextFile } from "../io/fs.js";
import { loadUpmConfigUsing } from "./get-upm-config.js";
import { saveUpmConfigFileUsing } from "./write-upm-config.js";

function mergeEntries(
  oldEntry: UpmConfigEntry | null,
  newEntry: AuthOptions
): UpmConfigEntry {
  // `alwaysAuth` defaults to false in the CLI, so false means "not requested".
  // Only turn it on, or keep what the existing entry had; otherwise a login
  // would add `alwaysAuth = false` to files that never had the key.
  const alwaysAuth =
    newEntry.alwaysAuth === true ? true : oldEntry?.alwaysAuth;

  if ("token" in newEntry) {
    return removeExplicitUndefined({
      token: newEntry.token,
      email: newEntry.email ?? oldEntry?.email,
      alwaysAuth,
    });
  }

  return removeExplicitUndefined({
    _auth: encodeBase64(`${newEntry.username}:${newEntry.password}`),
    email: newEntry.email,
    alwaysAuth,
  });
}

/**
 * Updates a {@link UpmConfigContent} object to contain auth data for a
 * specific registry.
 * @param currentContent The current upm config content. May be null if there
 * is no config currently.
 * @param registry The registry for which to put the auth data.
 * @param auth The auth data.
 * @returns An updated upm config content with the auth data.
 */
export function putRegistryAuthIntoUpmConfig(
  currentContent: UpmConfig | null,
  registry: RegistryUrl,
  auth: AuthOptions
): UpmConfig {
  const oldEntries = currentContent?.npmAuth ?? {};
  // Search the entry both with and without trailing slash
  const oldEntry = oldEntries[registry] ?? oldEntries[registry + "/"] ?? null;
  const newContent: UpmConfig = {
    // Keep everything else in the file, including keys this CLI does not know
    // about. Rebuilding the object with only `npmAuth` silently deleted them.
    ...(currentContent ?? {}),
    npmAuth: removeExplicitUndefined({
      ...oldEntries,
      // Remove entry with trailing slash
      [registry + "/"]: undefined,
      [registry]: mergeEntries(oldEntry, auth),
    }),
  };
  return newContent;
}

/**
 * Stores registry authentication.
 * @param readTextFile IO function for reading text files.
 * @param writeTextFile IO function for writing text files.
 * @param configPath Path to the upmconfig file.
 * @param registry Url of the registry for which to authenticate.
 * @param auth Authentication information.
 */
export async function putRegistryAuthUsing(
  readTextFile: ReadTextFile,
  writeTextFile: WriteTextFile,
  configPath: string,
  registry: RegistryUrl,
  auth: AuthOptions
): Promise<void> {
  const loadUpmConfig = partialApply(loadUpmConfigUsing, readTextFile);
  const saveUpmConfig = partialApply(saveUpmConfigFileUsing, writeTextFile);

  const currentContent = await loadUpmConfig(configPath);

  const newContent: UpmConfig = putRegistryAuthIntoUpmConfig(
    currentContent,
    registry,
    auth
  );

  await saveUpmConfig(configPath, newContent);
}
