// A synthesized animatronic shriek: two detuned sawtooth voices glide up and fall away
// through vocal formants, with breath noise and a soft clip for grit. No audio files needed.
const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()
function noise(ctx: BaseAudioContext) {
  let buffer = noiseBuffers.get(ctx)
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.6), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noiseBuffers.set(ctx, buffer)
  }
  return buffer
}
const clip = (() => {
  const curve = new Float32Array(1024)
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(2.6 * (i / (curve.length - 1) * 2 - 1))
  return curve
})()

export function scream(ctx: BaseAudioContext, destination: AudioNode, at: number, level: number) {
  const duration = 1.3, stop = at + duration + 0.05
  const out = ctx.createGain()
  out.gain.setValueAtTime(0.0001, at)
  out.gain.exponentialRampToValueAtTime(level, at + 0.04)
  out.gain.setValueAtTime(level, at + 0.5)
  out.gain.exponentialRampToValueAtTime(level * 0.55, at + 0.95)
  out.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  out.connect(destination)

  const voice = ctx.createGain(); voice.gain.value = 0.55
  const shaper = ctx.createWaveShaper(); shaper.curve = clip; shaper.oversample = '2x'
  voice.connect(shaper)
  const body = ctx.createGain(); body.gain.value = 0.12
  shaper.connect(body).connect(out)
  for (const [frequency, q, gain] of [[820, 5, 1.4], [1260, 6, 1.1], [2750, 8, 0.6]]) {
    const formant = ctx.createBiquadFilter(); formant.type = 'bandpass'
    formant.frequency.value = frequency; formant.Q.value = q
    const g = ctx.createGain(); g.gain.value = gain
    shaper.connect(formant).connect(g).connect(out)
  }

  const vibrato = ctx.createOscillator(), depth = ctx.createGain()
  vibrato.frequency.setValueAtTime(6, at)
  vibrato.frequency.linearRampToValueAtTime(9.5, at + duration)
  depth.gain.value = 34
  vibrato.connect(depth)
  const nodes: AudioScheduledSourceNode[] = [vibrato]
  for (const detune of [-14, 16]) {
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.detune.value = detune
    osc.frequency.setValueAtTime(430, at)
    osc.frequency.exponentialRampToValueAtTime(1040, at + 0.13)
    osc.frequency.exponentialRampToValueAtTime(900, at + 0.6)
    osc.frequency.exponentialRampToValueAtTime(470, at + duration)
    depth.connect(osc.frequency)
    osc.connect(voice)
    nodes.push(osc)
  }

  const breath = ctx.createBufferSource(); breath.buffer = noise(ctx)
  const hiss = ctx.createBiquadFilter(); hiss.type = 'highpass'; hiss.frequency.value = 1600
  const air = ctx.createGain(); air.gain.value = 0.18
  breath.connect(hiss).connect(air).connect(voice)
  nodes.push(breath)

  for (const node of nodes) { node.start(at); node.stop(stop) }
  breath.onended = () => { out.disconnect() }
}
