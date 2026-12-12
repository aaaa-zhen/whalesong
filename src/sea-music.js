// A chamber ensemble for the three seas. Mid-phrase layer changes stay
// metrically locked even on a slow phone. This score needs no network assets.
const pieces = [
  {
    tempo: 72,
    beats: 6,
    chords: [
      [38, 45, 54, 57, 64],
      [35, 42, 50, 57, 62],
      [31, 43, 50, 59, 66],
      [33, 45, 52, 57, 62],
      [38, 45, 52, 54, 62],
      [42, 49, 57, 61, 69],
      [31, 43, 50, 59, 62],
      [33, 45, 52, 56, 64],
    ],
    lyric: [
      [74, 76, 78, 81],
      [78, 74, 71, 69],
      [67, 71, 74, 78],
      [76, 74, 69, 76],
      [78, 81, 85, 86],
      [85, 81, 78, 76],
      [74, 71, 69, 67],
      [69, 73, 76, 81],
    ],
    plucks: [0, 2, 3, 4, 3, 2, 1, 2, 3, 4, 3, 2],
  },
  {
    tempo: 107,
    beats: 4,
    chords: [
      [33, 45, 52, 57, 61],
      [40, 47, 52, 56, 59],
      [42, 49, 52, 57, 61],
      [38, 45, 54, 57, 62],
      [33, 45, 52, 57, 64],
      [37, 44, 52, 56, 61],
      [38, 45, 50, 54, 57],
      [40, 47, 52, 56, 64],
    ],
    lyric: [
      [69, 73, 76, 81],
      [80, 78, 76, 71],
      [73, 76, 78, 81],
      [78, 74, 69, 66],
      [64, 69, 73, 76],
      [73, 76, 80, 85],
      [86, 81, 78, 74],
      [76, 80, 83, 80],
    ],
    plucks: [1, 3, 2, 4, 1, 2, 4, 3],
  },
  {
    tempo: 63,
    beats: 4,
    chords: [
      [35, 42, 50, 54, 61],
      [31, 43, 50, 57, 59],
      [38, 45, 54, 57, 64],
      [33, 40, 52, 57, 61],
      [35, 42, 49, 54, 62],
      [31, 43, 50, 54, 62],
      [40, 47, 52, 55, 59],
      [33, 45, 52, 57, 64],
    ],
    lyric: [
      [71, 78, 74, 73],
      [74, 69, 67, 71],
      [69, 66, 64, 62],
      [64, 69, 71, 73],
      [74, 78, 81, 85],
      [86, 83, 81, 78],
      [79, 78, 76, 71],
      [69, 73, 76, 81],
    ],
    plucks: [2, 3, 4, 1, 3, 2, 4, 3],
  },
]
const hz = (n) => 440 * 2 ** ((n - 69) / 12)
export function seaMusic(c, score, impulse) {
  const wave = (partials) =>
    c.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials))
  const strings = wave([0, 1, 0.31, 0.156, 0.069, 0.14, 0.038, 0.066, 0.031, 0.013, 0.02, 0.011, 0.008])
  const wood = wave([0, 1, 0.19, 0.09, 0.067, 0.031, 0.037, 0.016, 0.007])
  const silk = wave([0, 1, 0.41, 0.095, 0.17, 0.051, 0.022, 0.045, 0.017])
  const bell = wave([0, 1, 0.13, 0.04, 0.29, 0.067, 0.11, 0.02, 0.014, 0.024])
  const base = c.createGain(),
    wet = c.createGain(),
    hall = c.createConvolver()
  hall.buffer = impulse
  wet.gain.value = 0.86
  base.connect(score)
  base.connect(hall).connect(wet).connect(score)
  function note(out, key, t, dur, vol, pan, timbre, rise = 0.02, cents = 0) {
    const osc = c.createOscillator(),
      gain = c.createGain(),
      place = c.createStereoPanner()
    place.pan.value = pan
    osc.setPeriodicWave(timbre)
    osc.frequency.value = hz(key)
    osc.detune.value = cents
    // Bow pressure and small pitch variations bring out the string choir.
    if (timbre === strings || timbre === wood) {
      osc.detune.setValueAtTime(cents - 4.1, t)
      osc.detune.linearRampToValueAtTime(cents + 1.27, t + rise)
      osc.detune.linearRampToValueAtTime(cents - 1.62, t + dur)
    }
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(vol, t + rise)
    if (rise > 0.11) {
      gain.gain.linearRampToValueAtTime(vol * 0.69, t + dur * 0.72)
      gain.gain.linearRampToValueAtTime(0, t + dur)
    } else {
      gain.gain.exponentialRampToValueAtTime(vol * 0.31, t + dur * 0.27)
      gain.gain.exponentialRampToValueAtTime(0.00001, t + dur)
    }
    osc.connect(gain).connect(place).connect(out)
    osc.start(t)
    osc.stop(t + dur + 0.013)
  }
  let level = -1,
    start = 0,
    cursor = 0,
    bus,
    ending,
    victory = -20
  function play(i) {
    const now = c.currentTime
    if (bus) bus.gain.setTargetAtTime(0, now, 0.31)
    if (ending) ending.gain.setTargetAtTime(0, now, 0.25)
    level = i
    if (i < 0) return
    bus = c.createGain()
    bus.gain.value = 0.1
    bus.connect(base)
    start = now + 0.031
    victory = -20
    cursor = 0
  }
  function update(now, flight, run, drift) {
    if (level < 0) return
    const { tempo, beats, chords, lyric, plucks } = pieces[level]
    const step = 30 / tempo
    const measure = step * 2 * beats
    const dance = level === 1
    const night = level === 2
    const fade = now - victory < 5.7 ? 0.5 : 1
    bus.gain.setTargetAtTime((0.92 + 0.12 * run - 0.19 * Math.min(1, drift)) * fade, now, 0.12)
    if (start + cursor * step < now - 0.35) cursor = Math.max(0, Math.ceil((now - start) / step))
    while (start + step * cursor < now + 0.31) {
      const at = Math.max(now + 0.003, start + step * cursor)
      const bar = Math.floor(cursor / (beats * 2)),
        n = bar % 8,
        k = cursor % (beats * 2)
      const chord = chords[n]
      if (!k) {
        chord.forEach((key, i) => {
          const weight = [0.079, 0.054, 0.039, 0.037, 0.02][i]
          const pan = i % 2 ? -0.36 : 0.3
          note(bus, key, at + 0.02 * i, measure + 1.38, weight, pan, strings, dance ? 0.47 : 1.32, -3)
          note(
            bus,
            key,
            at + 0.072 * i,
            measure + 1.31,
            weight * 0.52,
            -pan,
            strings,
            dance ? 0.6 : 1.42,
            4.5,
          )
        })
        if (night) note(bus, chord[0] + 12, at, measure + 1, 0.044, 0.1, wood, 1.17)
      }
      if (!night || k % 2 === 0 || n > 4) {
        const key = chord[plucks[k]] + (night ? 24 : 12)
        const vol = (k === 0 ? 0.065 : 0.036) * (dance ? 1.3 : 1) * (night ? 0.65 : 1)
        note(
          bus,
          key,
          at,
          night ? 3.84 : dance ? 1.22 : 2.54,
          vol,
          0.63 * Math.sin(cursor * 1.41),
          night ? bell : silk,
          0.014,
        )
        if (flight > 0.32 || dance)
          note(bus, key + 12, at + step * 0.51, 1.23, 0.018 * (flight + 0.56), -0.43, wood)
      }
      if (dance && k % 2 === 0) {
        note(bus, chord[k === 4 ? 1 : 0], at, 0.61, k === 0 ? 0.131 : 0.072, -0.08, silk, 0.009)
      }
      const phrase = level === 0 ? [0, 3, 5, 9] : [0, 2, 3, 6]
      const j = phrase.indexOf(k)
      if (j >= 0) {
        const melody = lyric[n][j] + (bar % 16 >= 8 && j === 3 ? 12 : 0)
        const len = (phrase[j + 1] ?? beats * 2) - k
        const duration = step * len + (dance ? 0.33 : 0.69)
        note(bus, melody, at + 0.079, duration, 0.068 - 0.004 * j, 0.21, wood, dance ? 0.13 : 0.25, 2.3)
        if (night || j === 0 || j === 3)
          note(bus, melody + 12, at + 0.09, 2.24, 0.021, -0.34, bell, 0.021)
        if (bar % 16 >= 8 && j % 2 === 0)
          note(bus, melody - 12, at + 0.22, duration * 1.3, 0.038, -0.29, strings, 0.35, -3.5)
      }
      cursor++
    }
  }
  function cadenza() {
    if (level < 0) return
    const t = (victory = c.currentTime)
    ending = c.createGain()
    ending.connect(base)
    const root = [38, 33, 35][level]
    for (const [i, inc] of [0, 7, 12, 19, 24, 26, 31, 36, 38, 43].entries()) {
      const at = t + i * 0.129
      note(ending, root + inc, at, 4.7, 0.107 - i * 0.006, 0.57 * Math.sin(i * 0.76), silk, 0.038)
      if (i < 6) note(ending, root + inc, at, 6.3, 0.054, -0.17, strings, 0.76)
    }
    if (level === 2) {
      for (const [i, n] of [71, 73, 74, 78, 81, 83, 86, 81, 78, 74, 69, 74].entries()) {
        note(ending, n, t + 2.24 + i * 0.93, 3.36, 0.053, 0.38 * Math.cos(i), wood, 0.34)
        note(ending, n + 12, t + 2.28 + i * 0.93, 3.89, 0.034, -0.31, bell, 0.017)
      }
    }
  }
  return { play, update, cadenza }
}
