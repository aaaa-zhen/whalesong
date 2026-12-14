export class Input {
  constructor(canvas, { action, orbit, zoom }) {
    this.keys = new Set()
    this.joyX = 0
    this.joyY = 0
    this.hold = false
    this.x = 0
    this.y = 0
    this.buttons = new Map()
    this.look = null
    this.stick = null
    this.action = action
    this.orbit = orbit
    const keymap = {
      Space: 'jump',
      KeyE: 'sing',
      KeyF: 'fullscreen',
      KeyM: 'mute',
      Escape: 'pause',
      KeyP: 'pause',
      KeyH: 'hide',
      Enter: 'enter',
      KeyR: 'center',
      KeyC: 'center',
    }
    const blocked = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Enter']
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target.matches('input,select,button') && blocked.includes(e.code)) return
      if (blocked.includes(e.code)) e.preventDefault()
      this.keys.add(e.code)
      if (!e.repeat) action(keymap[e.code] || 'key', e.code)
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => this.clear())
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        zoom(e.deltaY * 0.006)
      },
      { passive: false },
    )
    canvas.addEventListener('pointerdown', (e) => {
      if (action('press', e.pointerType)) return
      canvas.setPointerCapture(e.pointerId)
      const point = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: performance.now() }
      if (
        (e.pointerType === 'touch' || matchMedia('(max-width:720px)').matches) &&
        e.clientX < innerWidth * 0.44 &&
        !this.stick
      ) {
        this.stick = point
        const el = document.querySelector('#stick')
        if (el) {
          el.style.left = point.x + 'px'
          el.style.top = point.y + 'px'
          el.classList.add('down')
        }
      } else if (!this.look) this.look = point
    })
    canvas.addEventListener('pointermove', (e) => {
      const s = this.stick,
        l = this.look
      if (s?.id === e.pointerId) {
        const dx = e.clientX - s.x,
          dy = e.clientY - s.y
        const len = Math.max(42, Math.hypot(dx, dy))
        this.joyX = dx / len
        this.joyY = -dy / len
        const dot = document.querySelector('#stick b')
        if (dot) dot.style.transform = 'translate(' + this.joyX * 32 + 'px,' + -this.joyY * 32 + 'px)'
      } else if (l?.id === e.pointerId) {
        const rate = 3.38 / Math.max(605, innerWidth)
        const dx = e.clientX - l.x,
          dy = e.clientY - l.y
        l.moved += Math.abs(dx) + Math.abs(dy)
        orbit(dx * rate, dy * rate * 0.84)
        l.x = e.clientX
        l.y = e.clientY
      }
    })
    const end = (e) => {
      if (this.stick?.id === e.pointerId) this.resetStick()
      if (this.look?.id === e.pointerId) {
        const l = this.look
        if (l.moved < 7 && e.type === 'pointerup' && performance.now() - l.t < 460) action('sing')
        this.look = null
      }
    }
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(name, end)
    for (const button of document.querySelectorAll('[data-touch]')) {
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        button.setPointerCapture(e.pointerId)
        this.buttons.set(e.pointerId, button)
        button.classList.add('pressed')
        action(button.dataset.touch)
      })
      const release = (e) => {
        this.buttons.delete(e.pointerId)
        if (![...this.buttons.values()].includes(button)) button.classList.remove('pressed')
      }
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
        button.addEventListener(name, release)
    }
  }
  resetStick() {
    this.stick = null
    this.joyX = this.joyY = 0
    const el = document.querySelector('#stick')
    if (el) {
      el.classList.remove('down')
      el.style.left = el.style.top = ''
      el.firstElementChild.style.transform = ''
    }
  }
  clear() {
    this.keys.clear()
    for (const button of this.buttons.values()) button.classList.remove('pressed')
    this.buttons.clear()
    this.look = null
    this.resetStick()
    this.x = this.y = 0
    this.hold = false
  }
  poll(dt) {
    const pressed = (...codes) => (codes.some((k) => this.keys.has(k)) ? 1 : 0)
    this.x = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft') + this.joyX
    this.y = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown') + this.joyY
    this.hold = this.keys.has('Space')
    for (const button of this.buttons.values()) if (button.dataset.touch === 'jump') this.hold = true
    if (this.keys.has('KeyQ')) this.orbit(-dt * 1.78, 0)
  }
}
