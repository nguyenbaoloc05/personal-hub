export function isMacPlatform(
  navigatorObj: { platform?: string; userAgent?: string; userAgentData?: { platform?: string } } | undefined =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { userAgentData?: { platform?: string } })
      : undefined,
): boolean {
  if (!navigatorObj) return false
  const plat = navigatorObj.userAgentData?.platform || navigatorObj.platform || ''
  if (/mac|iphone|ipad|ipod/i.test(plat)) return true
  const ua = navigatorObj.userAgent || ''
  return /macintosh|mac os x/i.test(ua)
}

export function getQuickCaptureShortcutLabel(
  navigatorObj?: { platform?: string; userAgent?: string; userAgentData?: { platform?: string } },
): '⌘K' | 'Ctrl+K' {
  return isMacPlatform(navigatorObj) ? '⌘K' : 'Ctrl+K'
}
