// update-notifier ships no types, and @types/update-notifier pulls in boxen.
// Only the parts we use are declared here.
declare module "update-notifier" {
  /**
   * Notifier which can tell the user about a newer version of the package.
   */
  export interface UpdateNotifier {
    /**
     * Shows the update message, if there is an update.
     */
    notify(): void;
  }

  /**
   * Makes a notifier which checks for updates of the given package in the
   * background.
   * @param options Options which include the package's name and version.
   * @returns The notifier.
   */
  export default function updateNotifier(options: {
    pkg: { name: string; version: string };
  }): UpdateNotifier;
}
