const recoveryLifetimeSeconds = 15 * 60

export function hasRecentRecovery(methods: unknown, now = Math.floor(Date.now() / 1000)) {
  return Array.isArray(methods) && methods.some((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null || !('method' in entry) || !('timestamp' in entry)) return false
    return entry.method === 'recovery' && typeof entry.timestamp === 'number' &&
      entry.timestamp <= now && entry.timestamp > now - recoveryLifetimeSeconds
  })
}
