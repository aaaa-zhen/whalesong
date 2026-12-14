// Installed before navigation on test pages only. Keep timing and sample
// decoding intact, with a zero-gain stage after any measurement taps.
export function quietAudio(measure = false) {
  const wire = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (target, ...ports) {
    const output = target === this.context.destination
    if (measure) {
      const music = document.getElementById('music')
      const isScore =
        this instanceof GainNode && music && this.gain.value === Math.fround(music.value / 100)
      const name = output ? 'output' : isScore ? 'scoreLevel' : null
      if (name && !window[name]) {
        const meter = this.context.createAnalyser()
        const data = new Float32Array(meter.fftSize)
        wire.call(this, meter)
        window[name] = () => {
          meter.getFloatTimeDomainData(data)
          return Math.sqrt(data.reduce((acc, v) => acc + v * v, 0) / data.length)
        }
        window.audioState = () => this.context.state
      }
    }
    if (!output) return wire.call(this, target, ...ports)
    const mute = this.context.createGain()
    mute.gain.value = 0
    wire.call(this, mute, ...ports)
    wire.call(mute, target)
    return target
  }
  if (!measure) return
  window.stems = []
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.buffer?.duration > 110) {
      window.stems.push([args[0], args[1] || 0, this.buffer.duration])
      window.playhead = () => this.context.currentTime
    }
    return start.apply(this, args)
  }
}
