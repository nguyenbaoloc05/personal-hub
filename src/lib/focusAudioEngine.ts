import { getSharedAudioContext } from './sound'

export type AmbientChannelId = 'brown' | 'rain' | 'wind' | 'binaural'
export type BinauralBeatMode = 'gamma40' | 'alpha10'

export interface AmbientChannelConfig {
  enabled: boolean
  volume: number // 0..1
}

export interface AmbientMixState {
  channels: Record<AmbientChannelId, AmbientChannelConfig>
  binauralMode: BinauralBeatMode
}

export interface AmbientPreset {
  id: string
  name: string
  description: string
  mix: AmbientMixState
}

export const AMBIENT_CHANNEL_META: Array<{
  id: AmbientChannelId
  label: string
  subtitle: string
}> = [
  {
    id: 'brown',
    label: 'Brown Noise',
    subtitle: 'Âm trầm ấm chặn tiếng ồn xung quanh',
  },
  {
    id: 'rain',
    label: 'Tiếng mưa (Rain)',
    subtitle: 'Mưa đêm dịu nhẹ tự nhiên',
  },
  {
    id: 'wind',
    label: 'Sóng biển / Gió',
    subtitle: 'Nhịp sóng & gió thở chậm thư giãn',
  },
  {
    id: 'binaural',
    label: 'Binaural Focus',
    subtitle: 'Sóng não 40Hz Gamma / 10Hz Alpha',
  },
]

export const AMBIENT_PRESETS: AmbientPreset[] = [
  {
    id: 'deep-coding',
    name: 'Deep Coding',
    description: 'Brown Noise + 40Hz Gamma',
    mix: {
      channels: {
        brown: { enabled: true, volume: 0.6 },
        rain: { enabled: false, volume: 0.5 },
        wind: { enabled: false, volume: 0.4 },
        binaural: { enabled: true, volume: 0.28 },
      },
      binauralMode: 'gamma40',
    },
  },
  {
    id: 'night-rain',
    name: 'Mưa đêm',
    description: 'Tiếng mưa + nền Brown Noise ấm',
    mix: {
      channels: {
        brown: { enabled: true, volume: 0.3 },
        rain: { enabled: true, volume: 0.65 },
        wind: { enabled: false, volume: 0.35 },
        binaural: { enabled: false, volume: 0.22 },
      },
      binauralMode: 'alpha10',
    },
  },
  {
    id: 'reading',
    name: 'Đọc sách',
    description: 'Sóng biển / Gió + 10Hz Alpha',
    mix: {
      channels: {
        brown: { enabled: false, volume: 0.4 },
        rain: { enabled: false, volume: 0.45 },
        wind: { enabled: true, volume: 0.5 },
        binaural: { enabled: true, volume: 0.22 },
      },
      binauralMode: 'alpha10',
    },
  },
]

export function cloneAmbientMix(mix: AmbientMixState): AmbientMixState {
  return {
    binauralMode: mix.binauralMode,
    channels: {
      brown: { ...mix.channels.brown },
      rain: { ...mix.channels.rain },
      wind: { ...mix.channels.wind },
      binaural: { ...mix.channels.binaural },
    },
  }
}

export const DEFAULT_AMBIENT_MIX: AmbientMixState = cloneAmbientMix(AMBIENT_PRESETS[0].mix)

export function hasAnyAmbientChannelEnabled(mix: AmbientMixState): boolean {
  return (
    mix.channels.brown.enabled ||
    mix.channels.rain.enabled ||
    mix.channels.wind.enabled ||
    mix.channels.binaural.enabled
  )
}

export function detectActiveAmbientPreset(mix: AmbientMixState): string | null {
  for (const preset of AMBIENT_PRESETS) {
    if (
      preset.mix.channels.binaural.enabled &&
      preset.mix.binauralMode !== mix.binauralMode
    ) {
      continue
    }
    const keys: AmbientChannelId[] = ['brown', 'rain', 'wind', 'binaural']
    const matches = keys.every((k) => {
      const a = preset.mix.channels[k]
      const b = mix.channels[k]
      if (a.enabled !== b.enabled) return false
      if (!a.enabled) return true
      return Math.abs(a.volume - b.volume) <= 0.03
    })
    if (matches) return preset.id
  }
  return null
}

// ============================================================================
// Pure Web Audio 4-Channel Synthesizer Graph (Zero external audio files)
// ============================================================================

const CHANNEL_SCALES: Record<AmbientChannelId, number> = {
  brown: 0.44,
  rain: 0.36,
  wind: 0.34,
  binaural: 0.14,
}

const BINAURAL_BASE_HZ = 200

function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 0
  return Math.min(1, Math.max(0, val))
}

function createNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown'): AudioBuffer {
  const sampleRate = ctx.sampleRate
  const length = sampleRate * 4 // 4-second seamless stereo loop
  const buffer = ctx.createBuffer(2, length, sampleRate)

  for (let ch = 0; ch < 2; ch++) {
    const output = buffer.getChannelData(ch)
    if (type === 'brown') {
      let lastOut = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        lastOut = (lastOut + 0.02 * white) / 1.02
        output[i] = lastOut * 3.1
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
        b2 = 0.969 * b2 + white * 0.153852
        b3 = 0.8665 * b3 + white * 0.3104856
        b4 = 0.55 * b4 + white * 0.5329522
        b5 = -0.7616 * b5 - white * 0.016898
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045
        b6 = white * 0.115926
      }
    }

    // Crossfade loop seam so looping is completely click-free
    const fadeSamples = Math.min(2048, Math.floor(length / 10))
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples
      const endIdx = length - fadeSamples + i
      output[endIdx] = output[endIdx] * (1 - t) + output[i] * t
    }
  }

  return buffer
}

interface MixerGraph {
  masterGain: GainNode
  channelGains: Record<AmbientChannelId, GainNode>
  binauralRightOsc: OscillatorNode
  teardown: () => void
}

let cachedPinkBuffer: AudioBuffer | null = null
let cachedBrownBuffer: AudioBuffer | null = null
let cachedBufferCtx: AudioContext | null = null

function getNoiseBuffers(ctx: AudioContext): { pink: AudioBuffer; brown: AudioBuffer } {
  if (cachedBufferCtx !== ctx || !cachedPinkBuffer || !cachedBrownBuffer) {
    cachedBufferCtx = ctx
    cachedPinkBuffer = createNoiseBuffer(ctx, 'pink')
    cachedBrownBuffer = createNoiseBuffer(ctx, 'brown')
  }
  return { pink: cachedPinkBuffer, brown: cachedBrownBuffer }
}

class AmbientMixerEngine {
  private graph: MixerGraph | null = null
  private stopTimer: number | null = null

  private buildGraph(ctx: AudioContext, mix: AmbientMixState): MixerGraph {
    const now = ctx.currentTime
    const { pink, brown } = getNoiseBuffers(ctx)
    const stoppables: Array<AudioScheduledSourceNode> = []
    const disconnectables: Array<AudioNode> = []

    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.0001, now)
    masterGain.connect(ctx.destination)
    disconnectables.push(masterGain)

    // 1. Brown Noise channel
    const brownSrc = ctx.createBufferSource()
    brownSrc.buffer = brown
    brownSrc.loop = true
    const brownFilter = ctx.createBiquadFilter()
    brownFilter.type = 'lowpass'
    brownFilter.frequency.setValueAtTime(380, now)
    brownFilter.Q.setValueAtTime(0.55, now)
    const brownGain = ctx.createGain()
    brownGain.gain.setValueAtTime(
      mix.channels.brown.enabled ? clamp01(mix.channels.brown.volume) * CHANNEL_SCALES.brown : 0,
      now,
    )
    brownSrc.connect(brownFilter)
    brownFilter.connect(brownGain)
    brownGain.connect(masterGain)
    brownSrc.start(now)
    stoppables.push(brownSrc)
    disconnectables.push(brownSrc, brownFilter, brownGain)

    // 2. Rain channel (body + gentle droplet shimmer)
    const rainGain = ctx.createGain()
    rainGain.gain.setValueAtTime(
      mix.channels.rain.enabled ? clamp01(mix.channels.rain.volume) * CHANNEL_SCALES.rain : 0,
      now,
    )
    rainGain.connect(masterGain)

    const rainBodySrc = ctx.createBufferSource()
    rainBodySrc.buffer = pink
    rainBodySrc.loop = true
    const rainHighpass = ctx.createBiquadFilter()
    rainHighpass.type = 'highpass'
    rainHighpass.frequency.setValueAtTime(260, now)
    const rainLowpass = ctx.createBiquadFilter()
    rainLowpass.type = 'lowpass'
    rainLowpass.frequency.setValueAtTime(1650, now)
    rainLowpass.Q.setValueAtTime(0.5, now)
    rainBodySrc.connect(rainHighpass)
    rainHighpass.connect(rainLowpass)
    rainLowpass.connect(rainGain)
    rainBodySrc.start(now)

    const rainDropSrc = ctx.createBufferSource()
    rainDropSrc.buffer = pink
    rainDropSrc.loop = true
    const rainDropFilter = ctx.createBiquadFilter()
    rainDropFilter.type = 'bandpass'
    rainDropFilter.frequency.setValueAtTime(3100, now)
    rainDropFilter.Q.setValueAtTime(0.85, now)
    const rainDropGain = ctx.createGain()
    rainDropGain.gain.setValueAtTime(0.22, now)
    const rainDropLfo = ctx.createOscillator()
    rainDropLfo.type = 'sine'
    rainDropLfo.frequency.setValueAtTime(0.17, now)
    const rainDropLfoDepth = ctx.createGain()
    rainDropLfoDepth.gain.setValueAtTime(0.08, now)
    rainDropLfo.connect(rainDropLfoDepth)
    rainDropLfoDepth.connect(rainDropGain.gain)
    rainDropSrc.connect(rainDropFilter)
    rainDropFilter.connect(rainDropGain)
    rainDropGain.connect(rainGain)
    rainDropSrc.start(now + 0.13)
    rainDropLfo.start(now)

    stoppables.push(rainBodySrc, rainDropSrc, rainDropLfo)
    disconnectables.push(
      rainGain,
      rainBodySrc,
      rainHighpass,
      rainLowpass,
      rainDropSrc,
      rainDropFilter,
      rainDropGain,
      rainDropLfo,
      rainDropLfoDepth,
    )

    // 3. Ocean Waves / Wind channel (slow LFO-swept resonant lowpass + swell)
    const windGain = ctx.createGain()
    windGain.gain.setValueAtTime(
      mix.channels.wind.enabled ? clamp01(mix.channels.wind.volume) * CHANNEL_SCALES.wind : 0,
      now,
    )
    windGain.connect(masterGain)

    const windSrc = ctx.createBufferSource()
    windSrc.buffer = pink
    windSrc.loop = true
    const windFilter = ctx.createBiquadFilter()
    windFilter.type = 'lowpass'
    windFilter.frequency.setValueAtTime(440, now)
    windFilter.Q.setValueAtTime(1.3, now)
    const windSwellGain = ctx.createGain()
    windSwellGain.gain.setValueAtTime(0.75, now)

    const windLfo = ctx.createOscillator()
    windLfo.type = 'sine'
    windLfo.frequency.setValueAtTime(0.11, now) // ~9-second wave/breeze cycle
    const windFreqDepth = ctx.createGain()
    windFreqDepth.gain.setValueAtTime(260, now)
    const windAmpDepth = ctx.createGain()
    windAmpDepth.gain.setValueAtTime(0.24, now)

    windLfo.connect(windFreqDepth)
    windFreqDepth.connect(windFilter.frequency)
    windLfo.connect(windAmpDepth)
    windAmpDepth.connect(windSwellGain.gain)

    windSrc.connect(windFilter)
    windFilter.connect(windSwellGain)
    windSwellGain.connect(windGain)
    windSrc.start(now + 0.25)
    windLfo.start(now)

    stoppables.push(windSrc, windLfo)
    disconnectables.push(
      windGain,
      windSrc,
      windFilter,
      windSwellGain,
      windLfo,
      windFreqDepth,
      windAmpDepth,
    )

    // 4. True Stereo Binaural Focus channel (Left 200Hz, Right 200 + 40Hz/10Hz)
    const beatHz = mix.binauralMode === 'gamma40' ? 40 : 10
    const leftOsc = ctx.createOscillator()
    leftOsc.type = 'sine'
    leftOsc.frequency.setValueAtTime(BINAURAL_BASE_HZ, now)

    const rightOsc = ctx.createOscillator()
    rightOsc.type = 'sine'
    rightOsc.frequency.setValueAtTime(BINAURAL_BASE_HZ + beatHz, now)

    const merger = ctx.createChannelMerger(2)
    leftOsc.connect(merger, 0, 0)
    rightOsc.connect(merger, 0, 1)

    const binauralFilter = ctx.createBiquadFilter()
    binauralFilter.type = 'lowpass'
    binauralFilter.frequency.setValueAtTime(520, now)

    const binauralGain = ctx.createGain()
    binauralGain.gain.setValueAtTime(
      mix.channels.binaural.enabled
        ? clamp01(mix.channels.binaural.volume) * CHANNEL_SCALES.binaural
        : 0,
      now,
    )

    merger.connect(binauralFilter)
    binauralFilter.connect(binauralGain)
    binauralGain.connect(masterGain)

    leftOsc.start(now)
    rightOsc.start(now)

    stoppables.push(leftOsc, rightOsc)
    disconnectables.push(leftOsc, rightOsc, merger, binauralFilter, binauralGain)

    return {
      masterGain,
      channelGains: {
        brown: brownGain,
        rain: rainGain,
        wind: windGain,
        binaural: binauralGain,
      },
      binauralRightOsc: rightOsc,
      teardown: () => {
        for (const node of stoppables) {
          try {
            node.stop()
          } catch {
            // Ignore already stopped
          }
        }
        for (const node of disconnectables) {
          try {
            node.disconnect()
          } catch {
            // Ignore already disconnected
          }
        }
      },
    }
  }

  public start(mix: AmbientMixState, masterVolume: number, fadeInSec = 1.8): void {
    try {
      const ctx = getSharedAudioContext()
      if (!ctx) return
      if (ctx.state === 'suspended') {
        void ctx.resume()
      }

      if (this.stopTimer !== null) {
        window.clearTimeout(this.stopTimer)
        this.stopTimer = null
      }

      const now = ctx.currentTime
      const targetMaster = Math.max(0.0001, clamp01(masterVolume))

      if (!this.graph) {
        this.graph = this.buildGraph(ctx, mix)
        this.graph.masterGain.gain.cancelScheduledValues(now)
        this.graph.masterGain.gain.setValueAtTime(0.0001, now)
        this.graph.masterGain.gain.linearRampToValueAtTime(
          targetMaster,
          now + Math.max(0.05, fadeInSec),
        )
      } else {
        this.applyMix(mix, masterVolume, fadeInSec)
      }
    } catch {
      // Gracefully ignore restricted audio devices
    }
  }

  public applyMix(mix: AmbientMixState, masterVolume: number, rampSec = 0.08): void {
    if (!this.graph) return
    try {
      const ctx = getSharedAudioContext()
      if (!ctx) return
      const now = ctx.currentTime
      const keys: AmbientChannelId[] = ['brown', 'rain', 'wind', 'binaural']
      for (const k of keys) {
        const ch = mix.channels[k]
        const target = ch.enabled ? clamp01(ch.volume) * CHANNEL_SCALES[k] : 0
        this.graph.channelGains[k].gain.setTargetAtTime(target, now, 0.05)
      }

      const beatHz = mix.binauralMode === 'gamma40' ? 40 : 10
      this.graph.binauralRightOsc.frequency.setTargetAtTime(BINAURAL_BASE_HZ + beatHz, now, 0.06)

      const targetMaster = Math.max(0.0001, clamp01(masterVolume))
      if (rampSec > 0.25) {
        const current = Math.max(0.0001, this.graph.masterGain.gain.value)
        this.graph.masterGain.gain.cancelScheduledValues(now)
        this.graph.masterGain.gain.setValueAtTime(current, now)
        this.graph.masterGain.gain.linearRampToValueAtTime(targetMaster, now + rampSec)
      } else {
        this.graph.masterGain.gain.setTargetAtTime(targetMaster, now, 0.05)
      }
    } catch {
      // Ignore audio ramp errors
    }
  }

  public stop(fadeOutSec = 1.4): void {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer)
      this.stopTimer = null
    }
    const active = this.graph
    if (!active) return

    try {
      const ctx = getSharedAudioContext()
      if (ctx && fadeOutSec > 0.05) {
        const now = ctx.currentTime
        const current = Math.max(0.0001, active.masterGain.gain.value)
        active.masterGain.gain.cancelScheduledValues(now)
        active.masterGain.gain.setValueAtTime(current, now)
        active.masterGain.gain.linearRampToValueAtTime(0.0001, now + fadeOutSec)
        this.stopTimer = window.setTimeout(() => {
          this.stopTimer = null
          if (this.graph === active) {
            this.graph = null
            active.teardown()
          }
        }, Math.round(fadeOutSec * 1000) + 90)
      } else {
        this.graph = null
        active.teardown()
      }
    } catch {
      this.graph = null
      active.teardown()
    }
  }

  public stopImmediate(): void {
    this.stop(0)
  }
}

export const ambientMixerEngine = new AmbientMixerEngine()
