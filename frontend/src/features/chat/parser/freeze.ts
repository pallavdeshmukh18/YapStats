/** Freeze only owned result data, never caller input. Shared references are visited once. */
export function freezeResult<T extends object>(result: T): T {
  const pending: object[] = [result]
  const seen = new Set<object>()
  while (pending.length) {
    const value = pending.pop()!
    if (seen.has(value)) continue
    seen.add(value)
    for (const child of Object.values(value)) if (typeof child === 'object' && child !== null) pending.push(child)
    Object.freeze(value)
  }
  return result
}
