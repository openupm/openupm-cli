import { CustomError } from "ts-custom-error";
import type { RegistryUrl } from "../domain/registry-url.js";
import { isHttpError } from "../domain/error-type-guards.js";

/**
 * Error for when authentication with a registry failed.
 */
export class RegistryAuthenticationError extends CustomError {
  constructor(public readonly registryUrl: RegistryUrl) {
    super();
  }
}

/**
 * Error for when a registry could not be reached at all, for example because
 * of a DNS, connection, TLS or proxy failure.
 */
export class RegistryUnreachableError extends CustomError {
  constructor(
    /**
     * The url of the registry that could not be reached.
     */
    public readonly registryUrl: RegistryUrl,
    /**
     * The underlying failure as reported by the network stack.
     */
    public readonly reason: string,
    options?: ErrorOptions
  ) {
    super(undefined, options);
  }
}

/**
 * Type for {@link Error}s with a HTTP status code property.
 */
export interface HttpErrorLike extends Error {
  /**
   * The HTTP status code.
   */
  statusCode: number;
}

/**
 * Categorizes an error that occurred when interacting with a remote
 * npm registry into the relevant domain errors.
 *
 * The logic goes like this.
 *
 * - Non-http {@link Error}s -> get converted to a {@link RegistryUnreachableError}.
 * - Non-auth {@link HttpErrorLike}s -> get returned as is.
 * - Auth {@link HttpErrorLike}s -> get converted to a {@link RegistryAuthenticationError}.
 * @param error The error that occurred.
 * @param registryUrl The url of the registry that was interacted with.
 * @returns The categorized error.
 */
export function makeRegistryInteractionError(
  error: Error,
  registryUrl: RegistryUrl
): Error | HttpErrorLike | RegistryAuthenticationError {
  if (!isHttpError(error))
    return new RegistryUnreachableError(registryUrl, error.message, {
      cause: error,
    });
  if (error.statusCode !== 401) return error;
  return new RegistryAuthenticationError(registryUrl);
}
