// A small, local arrangement of the same 64 BPM score for listeners on
// slow networks. Phrases and harmonies share their clock with tools/score.py.
const harmonies = [
  [38, 45, 52, 54, 57, 62, 64],
  [35, 42, 50, 54, 57, 61, 66],
  [31, 43, 50, 54, 59, 62, 69],
  [33, 45, 52, 57, 62, 64, 69],
  [35, 42, 50, 54, 57, 62, 66],
  [30, 42, 49, 52, 57, 61, 66],
  [31, 43, 50, 54, 57, 59, 62],
  [33, 45, 52, 56, 59, 61, 64],
  [40, 47, 50, 54, 55, 59, 66],
  [38, 45, 50, 54, 57, 62, 64],
  [36, 43, 48, 52, 55, 59, 62],
  [31, 43, 50, 54, 57, 59, 62],
  [35, 42, 50, 54, 57, 62, 66],
  [33, 45, 52, 57, 61, 64, 69],
  [31, 43, 50, 54, 59, 62, 69],
  [33, 45, 52, 57, 62, 64, 69],
]
const phrases = [
  [69, 76, 78, 76, 74, 69],
  [66, 69, 71, 66, 62],
  [62, 66, 69, 74, 76, 74],
  [73, 69, 64, 62, 64],
  [66, 71, 74, 73, 69, 66],
  [64, 66, 69, 73, 76, 73],
  [71, 69, 66, 62, 59, 62],
  [64, 68, 71, 73, 76],
  [79, 78, 74, 71, 67],
  [66, 69, 74, 76, 78, 76],
  [72, 76, 79, 83, 81, 79],
  [78, 74, 71, 69, 66],
  [69, 76, 78, 81, 78, 74],
  [73, 76, 81, 78, 76, 73],
  [74, 71, 69, 67, 66, 62],
  [64, 69, 71, 73, 69],
]
const beat = 60 / 64,
  span = 8 * beat

export function prelude(c, score, startedAt) {
  const makeWave = (harmonics) =>
    c.createPeriodicWave(new Float32Array(harmonics.length), Float32Array.from(harmonics))
  const strings = makeWave([0, 1, 0.235, 0.144, 0.057, 0.037, 0.014, 0.018, 0.009])
  const harp = makeWave([0, 1, 0.36, 0.081, 0.037, 0.012, 0.008])
  const parts = [0, 1, 2].map(() => {
    const out = c.createGain()
    out.gain.value = 0
    out.connect(score)
    return out
  })
  function note(out, key, time, level, pan, long = false, detune = 0) {
    const source = c.createOscillator(),
      env = c.createGain(),
      place = c.createStereoPanner()
    place.pan.value = pan
    source.setPeriodicWave(long ? strings : harp)
    source.frequency.value = 440 * 2 ** ((key - 69) / 12)
    source.detune.value = detune
    const end = time + (long ? span + 1.48 : 3.52)
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(level, time + (long ? 1.64 : 0.032))
    if (long) env.gain.linearRampToValueAtTime(level * 0.74, time + span - 0.44)
    else env.gain.exponentialRampToValueAtTime(level * 0.25, time + 1.12)
    if (long) env.gain.linearRampToValueAtTime(0, end)
    else env.gain.exponentialRampToValueAtTime(0.00001, end)
    source.connect(env).connect(place).connect(out)
    source.start(time)
    source.stop(end + 0.01)
  }
  let next = 0
  return function update(now, tracks, gains) {
    // Crossfade voices independently as each decoded instrument becomes available.
    for (const [i, part] of parts.entries()) {
      part.gain.setTargetAtTime(tracks[i] ? 0 : gains[i], now, tracks[i] ? (i === 2 ? 0.64 : 0.84) : 0.21)
    }
    if (!gains.some(Boolean) || now + 0.32 < startedAt + next * span) return
    next = Math.max(next, Math.floor((now - startedAt) / span))
    const n = next % harmonies.length,
      at = startedAt + next * span,
      chord = harmonies[n]
    next++
    const start = Math.max(at, now + 0.008)
    if (!tracks[0]) {
      chord.slice(0, 6).forEach((key, j) => {
        const strength = [0.114, 0.072, 0.063, 0.048, 0.033, 0.028][j]
        note(parts[0], key, start + 0.041 * j, strength, j % 2 ? 0.33 : -0.25, true, -2.8)
        note(parts[0], key, start + 0.11 * j, strength * 0.53, j % 2 ? -0.51 : 0.43, true, 3.5)
      })
    }
    if (!tracks[1])
      phrases[n].forEach((key, i) => {
        const t = at + 0.27 + beat * [0, 1.48, 2, 3.46, 4.43, 6.16][i]
        if (t >= now) note(parts[1], key, t, 0.098 - i * 0.007, Math.sin(i) * 0.38)
      })
    if (!tracks[2])
      for (const [j, index] of [1, 3, 4, 5, 6, 4, 3, 5, 2, 4, 6, 4, 5, 4, 3, 4].entries()) {
        const t = at + j * beat * 0.5
        if (t >= now)
          note(
            parts[2],
            chord[index] + (index > 2 ? 12 : 0),
            t,
            j % 4 ? 0.024 : 0.047,
            0.5 * Math.sin(j * 0.92),
          )
      }
  }
}
