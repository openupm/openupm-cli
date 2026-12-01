import { type UpmConfig, serializeUpmConfig } from "../domain/upm-config.js";
import type { WriteTextFile } from "../io/fs.js";

/**
 * Save the upm config by overwriting the `.upmconfig.toml` file.
 * @param writeFile IO function for overwriting the file.
 * @param filePath The path of the file that should be saved to.
 * @param config The config to save.
 */
export function saveUpmConfigFileUsing(
  writeFile: WriteTextFile,
  filePath: string,
  config: UpmConfig
): Promise<void> {
  const content = serializeUpmConfig(config);
  // The file holds registry credentials, so keep it readable by the owner only.
  return writeFile(filePath, content, { mode: 0o600 });
}
