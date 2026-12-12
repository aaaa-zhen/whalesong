// Serialized into the recording page by record.mjs. Each shot uses the
// ordinary input and physics steps. No saved game or network is required.
export function tideReel({ fps, seconds }) {
  const g = window.game
  g.state.book.cleared = [true, true, true]
  const canvas = document.createElement('canvas')
  canvas.width = g.renderer.domElement.width
  canvas.height = g.renderer.domElement.height
  const ctx = canvas.getContext('2d', { alpha: false })
  const { width: w, height: h } = canvas
  const stops = [0, 9, 18, seconds]
  let level = -1
  const fade = (v) => (v < 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v))
  window.frameAt = (f, draw) => {
    const t = f / fps
    window.now = t
    const i = t < stops[1] ? 0 : t < stops[2] ? 1 : 2
    const time = t - stops[i],
      remaining = stops[i + 1] - t
    if (i !== level) {
      g.action('voyage', i)
      level = i
    }
    const v = g.state.tide
    g.input.joyY = time < 0.69 ? 0 : 1
    if (level === 0 && v.marks.size) g.input.joyY = 0
    if (level === 1 && time > 0.71) g.input.keys.add('Space')
    if (v.target && !v.marks.size) {
      const d = Math.hypot(g.pos.x - v.target.x, g.pos.z - v.target.z)
      if ((level === 0 && d < 11.5) || (level === 2 && d < 18)) {
        if (g.state.t - g.player.lastSong > 2) g.action('sing')
      }
    }
    g.update(1 / fps)
    if (draw) g.draw()
    if (draw) {
      ctx.drawImage(g.renderer.domElement, 0, 0)
      const opacity = fade(Math.min(time / 0.63, remaining / (level === 2 ? 1.55 : 0.49)))
      ctx.fillStyle = 'rgba(13,11,31,' + (1 - opacity) + ')'
      ctx.fillRect(0, 0, w, h)
      const outro = level === 2 && time > 6.85
      const value = outro
        ? fade((time - 6.85) / 0.81) * (1 - fade((time - 10.52) / 0.45))
        : fade((time - 0.09) / 0.56) * (1 - fade((time - 2.81) / 0.68))
      if (value > 0.001) {
        const y = outro ? 0.45 * h : 0.157 * h
        const shade = ctx.createLinearGradient(0, 0, 0, h * 0.43)
        shade.addColorStop(0, 'rgba(8,10,41,.63)')
        shade.addColorStop(1, 'rgba(6,8,51,0)')
        ctx.save()
        ctx.globalAlpha = value
        ctx.fillStyle = outro ? 'rgba(12,11,40,.47)' : shade
        ctx.fillRect(0, 0, w, h)
        ctx.textAlign = 'center'
        ctx.fillStyle = '#fff3c8'
        ctx.shadowColor = '#231729'
        ctx.shadowBlur = h * 0.012
        ctx.shadowOffsetY = h * 0.0026
        ctx.font = '500 ' + h * 0.024 + 'px Baskerville, Georgia, serif'
        ctx.fillText(outro ? 'W H A L E S O N G' : v.info.roman, w / 2, y - h * 0.043)
        ctx.font = '500 ' + h * (outro ? 0.077 : 0.054) + 'px "Songti SC","Source Han Serif SC",serif'
        ctx.fillText(Array.from(outro ? '沙海鲸歌' : v.info.name).join(' '), w / 2, y + h * 0.027)
        if (outro) {
          ctx.font = h * 0.031 + 'px "Songti SC",serif'
          ctx.fillText('潮  汐  彼  岸', w / 2, y + 0.107 * h)
          ctx.font = h * 0.019 + 'px Georgia, serif'
          ctx.fillText('aaaa-zhen.github.io/whalesong/', w / 2, y + 0.192 * h)
        }
        ctx.restore()
      }
    }
    return {
      stats: [v.info.roman, v.marks.size],
      frame: draw ? canvas.toDataURL('image/jpeg', 0.955).split(',')[1] : null,
    }
  }
}
