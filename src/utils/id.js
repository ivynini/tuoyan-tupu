export function uid(prefix = '') {
  const cryptoObj = globalThis.crypto
  if (cryptoObj?.randomUUID) {
    return prefix + cryptoObj.randomUUID().replace(/-/g, '').slice(0, 12)
  }
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}