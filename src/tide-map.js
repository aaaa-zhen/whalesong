import { clamp, dist, vec, sin, cos } from './math.js'

// Each voyage has its own bookmark. The original desert save and its twelve
// feathers are never repurposed as chapter or currency data.
export const chapters = [
  {
    roman: 'IV',
    name: '镜潮莲湾',
    goal: '靠近花苞，在水上鸣唱，让五朵潮莲开放。',
    intent: '靠近花苞鸣唱，让潮莲次第开放',
    noun: '潮莲',
    icon: 'lotus',
    end: '一湾花开',
    caption: ['水面记住了第一声回响。'],
    duration: 6.4,
    points: [
      [0, -55, 2.2],
      [-48, -146, 2.2],
      [36, -235, 2.2],
      [79, -352, 2.2],
      [-8, -453, 2.2],
    ],
  },
  {
    roman: 'V',
    name: '长风群岛',
    goal: '长按滑翔，在云海中依次飞过八道风环。错过时鸣唱可以转回风环。',
    intent: '借海风展翼，依次穿过八道风环',
    noun: '风环',
    icon: 'wing',
    end: '长风奏鸣',
    caption: ['八道风弦，奏成了远方的潮汐。'],
    duration: 6.8,
    points: [
      [0, -62, 16],
      [21, -143, 26],
      [-24, -222, 18],
      [-75, -309, 32],
      [-47, -394, 22],
      [14, -470, 35],
      [59, -551, 25],
      [13, -643, 38],
    ],
  },
  {
    roman: 'VI',
    name: '星鲸之夜',
    goal: '在冰湖上追逐六只游动的星鳐，再回到星盘中央鸣唱。鸣唱也能召来附近的星鳐。',
    intent: '追寻六只星鳐，唤醒湖心的星鲸',
    noun: '星鳐',
    icon: 'star',
    end: '星海有歌',
    caption: ['你一路拾起的星光，终于连成了鲸的模样。', '这一次，换海洋向你鸣唱。'],
    duration: 17.4,
    points: [
      [0, -53, 1.5],
      [-104, -103, 2],
      [-131, -242, 1.7],
      [-19, -342, 1.6],
      [114, -273, 2],
      [122, -92, 1.9],
    ],
  },
]
export const observatory = vec(0, 2.6, -192)
export const limit = { x: 292, min: -744, max: 102 }
export const countFor = (i) => chapters[i].points.length + (i === 2 ? 1 : 0)
export const validChapter = (i) => Number.isInteger(i) && i >= 0 && i < chapters.length
export const available = (book, i) => validChapter(i) && (i === 0 || book.cleared[i - 1])
export function bookFrom(data) {
  const book = {
    cleared: chapters.map((_, i) => data?.cleared?.[i] === true),
    slots: chapters.map(() => null),
    last: -1,
  }
  for (let i = 0; i < chapters.length; i++) {
    const s = data?.slots?.[i]
    if (!available(book, i) || !s || !Array.isArray(s.marks)) continue
    if (![s.x, s.z, s.yaw, s.clock, s.travel].every(Number.isFinite)) continue
    if (Math.abs(s.x) > limit.x || s.z < limit.min || s.z > limit.max || s.clock < 0 || s.travel < 0)
      continue
    if (
      new Set(s.marks).size !== s.marks.length ||
      !s.marks.every(
        (j, n) =>
          Number.isInteger(j) && j >= 0 && j < countFor(i) && (j === n || (i === 2 && n < 6 && j < 6)),
      )
    )
      continue
    if (s.marks.length === countFor(i)) book.cleared[i] = true
    book.slots[i] = s
  }
  if (available(book, data?.last)) book.last = data.last
  return book
}
export function firstUnfinished(book) {
  const next = book.cleared.indexOf(false)
  return next < 0 ? 2 : next
}

export class Voyage {
  constructor(level, save) {
    this.level = level
    this.info = chapters[level]
    this.marks = new Set(save?.marks || [])
    this.total = countFor(level)
    this.anchors = this.info.points.map(([x, z, y]) => vec(x, y, z))
    this.points = this.anchors.map((p) => p.clone())
    if (level === 2) this.points.push(observatory.clone())
    this.focus = -1
    this.changedAt = -12
    this.lastMark = -1
    this.summon = -20
  }
  get complete() {
    return this.marks.size === this.total
  }
  get altar() {
    return this.level === 2 && this.marks.size === this.total - 1
  }
  get target() {
    return this.points[this.focus]
  }
  get noun() {
    return this.altar ? '星盘' : this.info.noun
  }
  choose(pos) {
    if (this.complete) this.focus = -1
    else if (this.level !== 2 || this.altar) this.focus = this.marks.size
    else {
      this.focus = -1
      let best = Infinity
      this.anchors.forEach((p, i) => {
        if (this.marks.has(i)) return
        const d = dist(pos, this.points[i])
        if (d < best) {
          this.focus = i
          best = d
        }
      })
    }
  }
  // The rays swim independently, can be caught out of order, and come
  // toward the singer for a short time. Collected rays fly in a wake.
  swim(pos, t, dt) {
    if (this.level !== 2) return
    for (let i = 0; i < this.anchors.length; i++) {
      const home = this.anchors[i],
        p = this.points[i]
      const theta = t * (0.29 + i * 0.014) + 9.1 * i
      const called = t - this.summon < 4.6 && dist(pos, home) < 39
      const x = called ? pos.x : home.x + 9.5 * sin(theta)
      const z = called ? pos.z : home.z + 6.2 * cos(theta * 1.4)
      const k = called ? 1.8 : 2.9
      p.x += (x - p.x) * (1 - Math.exp(-dt * k))
      p.z += (z - p.z) * (1 - Math.exp(-dt * k))
      p.y = home.y + 0.62 * sin(i + t * 1.57)
    }
  }
  contact(hero, sing) {
    if (this.complete) return -1
    const p = hero.pos
    if (this.altar || this.level === 0)
      return sing && dist(this.target, p) <= (this.altar ? 14 : 12.5) ? this.focus : -1
    if (this.level === 1) {
      // The opening is a disk, not a trigger covering the ground below it.
      const prev = this.points[this.focus - 1] || { x: 0, z: 0 }
      const q = this.target
      const a = Math.atan2(prev.x - q.x, prev.z - q.z)
      const dx = p.x - q.x,
        dz = p.z - q.z
      const depth = dx * sin(a) + dz * cos(a)
      const across = dx * cos(a) - dz * sin(a)
      return !hero.grounded && Math.abs(depth) < 1.43 && Math.hypot(across, p.y + 1 - q.y) < 7.71
        ? this.focus
        : -1
    }
    return this.points.findIndex(
      (q, i) =>
        i < this.anchors.length && !this.marks.has(i) && dist(q, p) < 5.7 && Math.abs(q.y - p.y) < 8,
    )
  }
  mark(index, pos, t) {
    this.marks.add(index)
    this.changedAt = t
    this.lastMark = index
    this.choose(pos)
  }
  record(state, pos, yaw) {
    const { book, clock, travel } = state
    const i = this.level
    const done = this.complete
    book.slots[i] = {
      x: clamp(pos.x, -limit.x, limit.x),
      z: clamp(pos.z, limit.min, limit.max),
      yaw,
      clock,
      travel,
      marks: [...this.marks],
    }
    if (done) book.cleared[i] = true
    book.last = done && state.mode === 'play' && i < chapters.length - 1 ? i + 1 : i
  }
}
