/**
 * The properties of `stored` that have the type of their default value. Stored data may come from
 * another version of the plugin, or have been edited by hand.
 */
export const pickKnown = <T extends object>(defaults: T, stored: unknown) => {
  const source: Record<string, unknown> =
    stored !== null && typeof stored === 'object' ? { ...stored } : {};

  return Object.fromEntries(
    Object.entries(defaults)
      .filter(([key, value]) => typeof source[key] === typeof value)
      .map(([key]) => [key, source[key]]),
  ) as Partial<T>;
};
