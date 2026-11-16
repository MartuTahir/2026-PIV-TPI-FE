/** The value of a resource, or undefined while it has none: reading `value()` of a failed one throws. */
export function safeValue<T>(resource: { hasValue(): boolean; value(): T }): T | undefined {
  return resource.hasValue() ? resource.value() : undefined;
}
