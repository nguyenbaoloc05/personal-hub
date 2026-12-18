export interface DocumentPictureInPictureOptions {
  width?: number
  height?: number
  disallowReturnToOpener?: boolean
  preferInitialWindowPlacement?: boolean
}

export interface DocumentPictureInPicture extends EventTarget {
  requestWindow(options?: DocumentPictureInPictureOptions): Promise<Window>
  readonly window: Window | null
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPicture
  }
}

export const PIP_COMPACT_SIZE = { width: 340, height: 84 } as const
export const PIP_EXPANDED_SIZE = { width: 340, height: 180 } as const

export function isDocumentPipSupported(
  win: Pick<Window, 'documentPictureInPicture'> | undefined = typeof window !== 'undefined'
    ? window
    : undefined,
): boolean {
  return Boolean(
    win &&
      'documentPictureInPicture' in win &&
      win.documentPictureInPicture &&
      typeof win.documentPictureInPicture.requestWindow === 'function',
  )
}

/**
 * Syncs theme attributes (`class`, `data-theme`) from the main document root
 * into the Document PiP window so all 6 Orbit themes render identically.
 */
export function syncRootThemeAttributes(sourceDoc: Document, targetDoc: Document): void {
  const srcHtml = sourceDoc.documentElement
  const dstHtml = targetDoc.documentElement

  dstHtml.className = srcHtml.className
  const theme = srcHtml.getAttribute('data-theme')
  if (theme) {
    dstHtml.setAttribute('data-theme', theme)
  } else {
    dstHtml.removeAttribute('data-theme')
  }
}

/**
 * Copies all active stylesheets (inline rules + cross-origin Google Font links)
 * from the opener document into the Document PiP window and injects a clean PiP base reset.
 */
export function copyDocumentStylesToPip(sourceDoc: Document, targetDoc: Document): void {
  const copiedHrefs = new Set<string>()

  for (const sheet of Array.from(sourceDoc.styleSheets)) {
    try {
      const rules = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join('\n')
      if (rules) {
        const styleEl = targetDoc.createElement('style')
        styleEl.textContent = rules
        targetDoc.head.appendChild(styleEl)
        if (sheet.href) copiedHrefs.add(sheet.href)
      }
    } catch {
      // Cross-origin stylesheet (e.g. Google Fonts) — link it directly
      if (sheet.href && !copiedHrefs.has(sheet.href)) {
        const linkEl = targetDoc.createElement('link')
        linkEl.rel = 'stylesheet'
        linkEl.type = sheet.type || 'text/css'
        linkEl.href = sheet.href
        targetDoc.head.appendChild(linkEl)
        copiedHrefs.add(sheet.href)
      }
    }
  }

  // Fallback for any stylesheet <link> tags not exposed via document.styleSheets yet
  for (const link of Array.from(sourceDoc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'))) {
    if (link.href && !copiedHrefs.has(link.href)) {
      const clone = targetDoc.createElement('link')
      clone.rel = 'stylesheet'
      clone.href = link.href
      targetDoc.head.appendChild(clone)
      copiedHrefs.add(link.href)
    }
  }

  const baseReset = targetDoc.createElement('style')
  baseReset.textContent = `
    html, body, #orbit-pip-root {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #08090d;
      color: #fafafa;
      -webkit-font-smoothing: antialiased;
    }
    * {
      box-sizing: border-box;
    }
  `
  targetDoc.head.appendChild(baseReset)
}

/**
 * Watches the main document's `<html>` theme/class changes and mirrors them live to the PiP window.
 */
export function observeThemeSyncToPip(sourceDoc: Document, targetDoc: Document): () => void {
  syncRootThemeAttributes(sourceDoc, targetDoc)
  if (typeof MutationObserver === 'undefined') {
    return () => {}
  }

  const observer = new MutationObserver(() => {
    syncRootThemeAttributes(sourceDoc, targetDoc)
  })
  observer.observe(sourceDoc.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme'],
  })

  return () => observer.disconnect()
}

/**
 * Computes the exact resize delta/dimensions to hit target inner viewport dimensions
 * inside a Document PiP floating window (accounting for OS window titlebar chrome).
 */
export function computePipResizeDelta(
  current: { innerWidth: number; innerHeight: number; outerWidth: number; outerHeight: number },
  target: { width: number; height: number },
): {
  deltaW: number
  deltaH: number
  outerTargetW: number
  outerTargetH: number
} {
  const chromeW = Math.max(0, current.outerWidth - current.innerWidth)
  const chromeH = Math.max(0, current.outerHeight - current.innerHeight)
  return {
    deltaW: target.width - current.innerWidth,
    deltaH: target.height - current.innerHeight,
    outerTargetW: target.width + chromeW,
    outerTargetH: target.height + chromeH,
  }
}

export function resizePipWindow(
  pipWin: Window,
  target: { width: number; height: number },
): void {
  try {
    const { deltaW, deltaH, outerTargetW, outerTargetH } = computePipResizeDelta(
      {
        innerWidth: pipWin.innerWidth,
        innerHeight: pipWin.innerHeight,
        outerWidth: pipWin.outerWidth,
        outerHeight: pipWin.outerHeight,
      },
      target,
    )
    if (pipWin.innerHeight > 0 && typeof pipWin.resizeBy === 'function') {
      if (deltaW !== 0 || deltaH !== 0) {
        pipWin.resizeBy(deltaW, deltaH)
      }
    } else if (typeof pipWin.resizeTo === 'function') {
      pipWin.resizeTo(outerTargetW, outerTargetH)
    }
  } catch {
    // Ignore if browser disallows resize outside direct user gesture
  }
}
