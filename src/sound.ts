import { scream } from './scream'

// Measured to sit about 2 dB above the old scare sting (RMS), so it startles without
// blasting headphones; most of its energy is in the 1-3 kHz range where ears are most sensitive.
const SCREAM_LEVEL = 0.15

export class AudioDesk {
  enabled = true
  private ctx?: AudioContext
  private master?: GainNode
  private ambience?: GainNode
  private active = false
  initialize() {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext()
        this.master = this.ctx.createGain()
        this.master.gain.value = this.enabled ? 0.42 : 0
        this.master.connect(this.ctx.destination)
        this.ambience = this.ctx.createGain()
        this.ambience.gain.value = 0
        this.ambience.connect(this.master)
        for (const frequency of [48, 72.5, 96.4]) {
          const oscillator = this.ctx.createOscillator()
          oscillator.frequency.value = frequency
          oscillator.connect(this.ambience)
          oscillator.start()
        }
      }
      void this.ctx.resume().catch(() => {})
    } catch { /* A silent game remains playable when the device has no audio output. */ }
  }
  toggle() {
    this.enabled = !this.enabled
    this.initialize()
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.enabled ? 0.42 : 0, this.ctx.currentTime, 0.04)
  }
  running(on: boolean) {
    this.active = on
    if (this.ambience && this.ctx) this.ambience.gain.setTargetAtTime(on ? 0.035 : 0, this.ctx.currentTime, 0.12)
  }
  private tone(freq: number, end: number, duration: number, volume: number, type: OscillatorType, delay = 0) {
    if (!this.ctx || !this.master || !this.enabled) return
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain(), time = this.ctx.currentTime + delay
    osc.type = type
    osc.frequency.setValueAtTime(freq, time)
    osc.frequency.exponentialRampToValueAtTime(end, time + duration)
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(volume, time + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration)
    osc.connect(gain).connect(this.master)
    osc.start(time); osc.stop(time + duration + 0.02)
    osc.onended = () => { osc.disconnect(); gain.disconnect() }
  }
  step() { if (this.active) this.tone(89 + Math.random() * 13, 34, 0.13, 0.12, 'triangle') }
  pulse() { this.tone(89, 38, 0.25, 0.19, 'sine'); this.tone(68, 32, 0.22, 0.13, 'sine', 0.22) }
  pickup() { this.tone(392, 523, 0.17, 0.15, 'sine'); this.tone(587, 784, 0.31, 0.11, 'sine', 0.11) }
  scare() {
    this.tone(159, 49, 0.65, 0.2, 'sawtooth')
    if (this.ctx && this.master && this.enabled) scream(this.ctx, this.master, this.ctx.currentTime + 0.03, SCREAM_LEVEL)
  }
}
