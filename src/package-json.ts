import { createRequire } from "node:module";

/**
 * The parts of this package's package.json that the cli uses.
 */
export type PackageJson = Readonly<{
  /**
   * The package's name on npm.
   */
  name: string;
  /**
   * The package's current version.
   */
  version: string;
}>;

// The path is relative to both src/ and lib/, so it works from source and
// from the build. createRequire avoids the experimental warning that some
// Node versions print for JSON module imports.
const require = createRequire(import.meta.url);

/**
 * This package's package.json.
 */
export const packageJson = require("../package.json") as PackageJson;
