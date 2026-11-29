import type { RegistryUrl } from "./registry-url.js";
import type { DomainName } from "./domain-name.js";

/**
 * Contains information about a scoped registry.
 * @see https://docs.unity3d.com/Manual/upm-scoped.html
 */
export type ScopedRegistry = Readonly<{
  /**
   * The scope name as it appears in the user interface.
   */
  name: string;
  /**
   * The url to the npm-compatible registry server.
   */
  url: RegistryUrl;
  /**
   * Array of scopes that you can map to a package name, either as an exact match
   * on the package name, or as a namespace.
   */
  scopes: ReadonlyArray<DomainName>;
}>;

/**
 * Constructs a scoped registry.
 * @param name The name.
 * @param url The url.
 * @param scopes The scopes. If not specified defaults to empty array.
 */
export function makeScopedRegistry(
  name: string,
  url: RegistryUrl,
  scopes?: DomainName[]
): ScopedRegistry {
  return { name, url, scopes: scopes ?? [] };
}

/**
 * Checks if a registry has a specific scope.
 * @param registry The registry.
 * @param scope The scope.
 */
export function hasScope(registry: ScopedRegistry, scope: DomainName): boolean {
  return registry.scopes.includes(scope);
}

/**
 * Adds a scope to a registry if it is not already in the list. The scopes will
 * also be sorted alphabetically.
 * @param registry The registry.
 * @param scope The scope.
 */
export function addScope(
  registry: ScopedRegistry,
  scope: DomainName
): ScopedRegistry {
  if (hasScope(registry, scope)) return registry;

  return { ...registry, scopes: [...registry.scopes, scope].sort() };
}

/**
 * Removes a scope from a registry.
 * @param registry The registry.
 * @param scope The scope.
 */
export function removeScope(
  registry: ScopedRegistry,
  scope: DomainName
): ScopedRegistry {
  return { ...registry, scopes: registry.scopes.filter((it) => it !== scope) };
}

/**
 * Makes an empty scoped-registry from a registry-url. The name will be
 * the registry's hostname.
 * @param registryUrl The registry-url.
 */
export function makeEmptyScopedRegistryFor(
  registryUrl: RegistryUrl
): ScopedRegistry {
  const name = new URL(registryUrl).hostname;
  return makeScopedRegistry(name, registryUrl);
}
