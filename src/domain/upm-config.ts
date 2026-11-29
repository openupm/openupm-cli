import TOML from "@iarna/toml";
import path from "path";
import { CustomError } from "ts-custom-error";
import { z } from "zod";
import { Base64 } from "./base64.js";
import {
  type RemoveExplicitUndefined,
  removeExplicitUndefined,
} from "./zod-utils.js";

/**
 * The file name for upm config files.
 */
export const upmConfigFileName = ".upmconfig.toml";

export class NoSystemUserProfilePath extends CustomError {}

/**
 * Error for when a `.upmconfig.toml` file exists but could not be parsed.
 */
export class UpmConfigMalformedError extends CustomError {
  constructor(
    /**
     * The path of the config file that failed to parse.
     */
    public readonly configPath: string,
    /**
     * A short description of the first problem encountered.
     */
    public readonly details: string
  ) {
    super();
  }
}

const authBaseSchema = z.object({
  alwaysAuth: z.optional(z.boolean()),
});

const basicAuthSchema = authBaseSchema.and(
  z.object({
    // Unity treats the email as optional. Requiring it here made the whole
    // config unreadable for entries that only carry `_auth`.
    email: z.optional(z.string().email()),
    _auth: Base64,
  })
);

const tokenAuthSchema = authBaseSchema
  .and(
    z.object({
      email: z.optional(z.string().email()),
      token: z.optional(z.string()),
      // npm writes registry tokens as `_authToken`, and people copy that
      // shape into `.upmconfig.toml`. Accept it instead of failing the whole
      // config.
      _authToken: z.optional(z.string()),
    })
  )
  .refine((it) => it.token !== undefined || it._authToken !== undefined, {
    message: "Expected either `token` or `_authToken`.",
  });

const upmAuthSchema = basicAuthSchema.or(tokenAuthSchema);

const upmConfigContentSchema = z.looseObject({
  npmAuth: z.optional(z.record(z.string(), upmAuthSchema)),
});

/**
 * Schema for an entry in a .upmconfig.toml file.
 */
export type UpmConfigEntry = RemoveExplicitUndefined<
  z.TypeOf<typeof upmAuthSchema>
>;

/**
 * The content of a .upmconfig.toml file.
 */
export type UpmConfig = RemoveExplicitUndefined<
  z.TypeOf<typeof upmConfigContentSchema>
>;

/**
 * Determines the path to the users `.upmconfig.toml` file, based on the
 * given parameters.
 * @param envVars The current environment variables.
 * @param homePath The users home path.
 * @param forSystemUser Whether to get the path for the system user instead
 * of the current one.
 * @returns The resolved path.
 * @throws {NoSystemUserProfilePath} When trying to get the path for the
 * system-user but the `ALLUSERSPROFILE` env var is not set.
 * @see https://docs.unity3d.com/Manual/upm-config.html
 */
export function getUserUpmConfigPathFor(
  envVars: Record<string, string | undefined>,
  homePath: string,
  forSystemUser: boolean
): string {
  function getConfigDirectory() {
    const systemUserSubPath = "Unity/config/ServiceAccounts";
    if (forSystemUser) {
      const profilePath = envVars["ALLUSERSPROFILE"];
      if (profilePath === undefined) throw new NoSystemUserProfilePath();
      return path.join(profilePath, systemUserSubPath);
    }

    return homePath;
  }

  const customDir = envVars["UPM_USER_CONFIG_FILE"];
  if (customDir !== undefined) return path.resolve(customDir);

  const directory = getConfigDirectory();
  return path.join(directory, upmConfigFileName);
}

/**
 * Parses the content of a `.upmconfig.toml` file.
 *
 * Unknown top-level keys are preserved: Unity may add other settings, and
 * rewriting the file after a login must not silently drop them.
 * @param fileContent The file content.
 * @returns The parsed content.
 */
export function parseUpmConfig(fileContent: string): UpmConfig {
  const parsed = upmConfigContentSchema.parse(TOML.parse(fileContent));
  const { npmAuth, ...rest } = parsed;
  // Only clean the entries we understand. Running the helper over the whole
  // document turns unknown arrays into `{ "0": ... }` tables and dates into
  // empty tables.
  return {
    ...rest,
    ...(npmAuth !== undefined
      ? { npmAuth: removeExplicitUndefined(npmAuth) }
      : {}),
  };
}

/**
 * Serializes a upm config to string.
 * @param config The config.
 * @returns The serialized string.
 */
export function serializeUpmConfig(config: UpmConfig): string {
  // Unknown top-level values come straight from the TOML parser, so they are
  // already serializable; the schema only widens their type to `unknown`.
  return TOML.stringify(config as unknown as TOML.JsonMap);
}
