let sharedAudioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx()
  }
  return sharedAudioCtx
}

/** Call inside a user gesture (e.g. Start button) so browser allows playback later */
export function unlockAudio(): void {
  try {
    const ctx = getAudioContext()
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume()
    }
  } catch {
    // Ignore audio context errors on restricted devices
  }
}

export function playChime(kind: 'focus-complete' | 'break-complete' = 'focus-complete'): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }

    const now = ctx.currentTime
    // Gentle ascending triad for focus complete, two-note soft bell for break complete
    const notes =
      kind === 'focus-complete' ? [523.25, 659.25, 783.99] : [659.25, 523.25]

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.18
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, start)

      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(start)
      osc.stop(start + 0.7)
    })
  } catch {
    // Gracefully fail if Web Audio API is unavailable
  }
}
