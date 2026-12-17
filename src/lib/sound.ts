let sharedAudioCtx: AudioContext | null = null

export function getSharedAudioContext(): AudioContext | null {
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

function getAudioContext(): AudioContext | null {
  return getSharedAudioContext()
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

export function playChime(
  kind: 'focus-complete' | 'break-complete' | 'reminder' = 'focus-complete',
): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }

    const now = ctx.currentTime
    const notes =
      kind === 'focus-complete'
        ? [523.25, 659.25, 783.99]
        : kind === 'reminder'
          ? [587.33, 880.0]
          : [659.25, 523.25]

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

// ============================================================================
// Pure Web Audio Focus Ambient Soundscape (Zero external audio files, 100% offline)
// ============================================================================

export type AmbientSoundKind = 'off' | 'rain' | 'brown' | 'drone'

export const AMBIENT_SOUND_OPTIONS: Array<{
  id: AmbientSoundKind
  label: string
  hint: string
}> = [
  { id: 'off', label: 'Tắt', hint: 'Yên tĩnh' },
  { id: 'rain', label: 'Mưa nhẹ', hint: 'Pink-filtered rain' },
  { id: 'brown', label: 'Brown Noise', hint: 'Trầm ấm chặn ồn' },
  { id: 'drone', label: 'Deep Drone', hint: 'Âm nền tập trung' },
]

interface ActiveAmbientGraph {
  kind: Exclude<AmbientSoundKind, 'off'>
  masterGain: GainNode
  stopNodes: () => void
}

let activeAmbient: ActiveAmbientGraph | null = null
let currentAmbientKind: AmbientSoundKind = 'off'
let currentAmbientVolume = 0.35
const ambientListeners = new Set<() => void>()

function emitAmbientChange() {
  for (const fn of ambientListeners) fn()
}

export function subscribeAmbientState(listener: () => void): () => void {
  ambientListeners.add(listener)
  return () => ambientListeners.delete(listener)
}

export function getAmbientState(): { kind: AmbientSoundKind; volume: number } {
  return { kind: currentAmbientKind, volume: currentAmbientVolume }
}

function createNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown'): AudioBuffer {
  const sampleRate = ctx.sampleRate
  const length = sampleRate * 4 // 4-second seamless loop
  const buffer = ctx.createBuffer(2, length, sampleRate)

  for (let ch = 0; ch < 2; ch++) {
    const output = buffer.getChannelData(ch)
    if (type === 'brown') {
      let lastOut = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        lastOut = (lastOut + 0.02 * white) / 1.02
        output[i] = lastOut * 3.2
      }
    } else {
      // Paul Kellet's pink noise filter
      let b0 = 0
      let b1 = 0
      let b2 = 0
      let b3 = 0
      let b4 = 0
      let b5 = 0
      let b6 = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        b0 = 0.99886 * b0 + white * 0.0555179
        b1 = 0.99332 * b1 + white * 0.0750759
        b2 = 0.96900 * b2 + white * 0.1538520
        b3 = 0.86650 * b3 + white * 0.3104856
        b4 = 0.55000 * b4 + white * 0.5329522
        b5 = -0.7616 * b5 - white * 0.0168980
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045
        b6 = white * 0.115926
      }
    }
    // Short crossfade at loop seam so looping is completely click-free
    const fadeSamples = Math.min(2048, Math.floor(length / 10))
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples
      const endIdx = length - fadeSamples + i
      output[endIdx] = output[endIdx] * (1 - t) + output[i] * t
    }
  }
  return buffer
}

export function stopAmbientSound(): void {
  if (activeAmbient) {
    const graph = activeAmbient
    activeAmbient = null
    try {
      const ctx = getAudioContext()
      if (ctx) {
        graph.masterGain.gain.cancelScheduledValues(ctx.currentTime)
        graph.masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08)
        window.setTimeout(() => {
          graph.stopNodes()
        }, 280)
      } else {
        graph.stopNodes()
      }
    } catch {
      graph.stopNodes()
    }
  }
  currentAmbientKind = 'off'
  emitAmbientChange()
}

export function setAmbientSound(kind: AmbientSoundKind): void {
  if (kind === 'off') {
    stopAmbientSound()
    return
  }

  if (activeAmbient && activeAmbient.kind === kind) {
    return
  }

  // Tear down previous ambient cleanly
  if (activeAmbient) {
    const prev = activeAmbient
    activeAmbient = null
    prev.stopNodes()
  }

  try {
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }

    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime)
    const targetGain = Math.max(0.01, currentAmbientVolume * (kind === 'drone' ? 0.14 : 0.32))
    masterGain.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + 0.55)
    masterGain.connect(ctx.destination)

    if (kind === 'rain' || kind === 'brown') {
      const source = ctx.createBufferSource()
      source.buffer = createNoiseBuffer(ctx, kind === 'rain' ? 'pink' : 'brown')
      source.loop = true

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(kind === 'rain' ? 1450 : 420, ctx.currentTime)
      filter.Q.setValueAtTime(0.6, ctx.currentTime)

      source.connect(filter)
      filter.connect(masterGain)
      source.start()

      activeAmbient = {
        kind,
        masterGain,
        stopNodes: () => {
          try {
            source.stop()
            source.disconnect()
            filter.disconnect()
            masterGain.disconnect()
          } catch {
            // Ignore already-stopped nodes
          }
        },
      }
    } else {
      // Soft harmonic focus drone (warm root + fifth + subtle octave)
      const freqs = [110, 164.81, 220]
      const oscs: OscillatorNode[] = []
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(340, ctx.currentTime)

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = idx === 0 ? 'sine' : 'triangle'
        osc.frequency.setValueAtTime(f, ctx.currentTime)
        g.gain.setValueAtTime(idx === 0 ? 0.55 : idx === 1 ? 0.25 : 0.14, ctx.currentTime)
        osc.connect(g)
        g.connect(filter)
        osc.start()
        oscs.push(osc)
      })

      filter.connect(masterGain)

      activeAmbient = {
        kind,
        masterGain,
        stopNodes: () => {
          oscs.forEach((o) => {
            try {
              o.stop()
              o.disconnect()
            } catch {
              // Ignore
            }
          })
          try {
            filter.disconnect()
            masterGain.disconnect()
          } catch {
            // Ignore
          }
        },
      }
    }

    currentAmbientKind = kind
    emitAmbientChange()
  } catch {
    currentAmbientKind = 'off'
    emitAmbientChange()
  }
}

export function setAmbientVolume(vol: number): void {
  currentAmbientVolume = Math.min(1, Math.max(0.05, vol))
  if (activeAmbient) {
    const ctx = getAudioContext()
    if (ctx) {
      const target =
        currentAmbientVolume * (activeAmbient.kind === 'drone' ? 0.14 : 0.32)
      activeAmbient.masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.06)
    }
  }
  emitAmbientChange()
}

// ============================================================================
// Native Desktop Browser Notification Helpers (Opt-in)
// ============================================================================

export type DesktopNotificationStatus = 'unsupported' | 'default' | 'granted' | 'denied'

export function getDesktopNotificationStatus(): DesktopNotificationStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return window.Notification.permission
}

export async function requestDesktopNotificationPermission(): Promise<DesktopNotificationStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  try {
    return await window.Notification.requestPermission()
  } catch {
    return window.Notification.permission
  }
}

export function sendDesktopNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (window.Notification.permission !== 'granted') return
  try {
    new window.Notification(title, {
      body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      silent: false,
    })
  } catch {
    // Ignore restricted notification environments
  }
}
