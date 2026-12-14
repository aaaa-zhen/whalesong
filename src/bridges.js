import { cos, sin } from './math.js'

// Both the mason and the flight controller use the same spans. The
// north-west viaduct ends before the second tower's approach.
export const bridges = [
  // x, z, yaw, spans, arch base, radius, thickness, broken span
  [-51, -137, 0.09, 4, 12.3, 6.4, 1.37, 1],
  [123, -231, 0.288, 4, 20, 8.5, 2.03, 1],
  [-65, -251, -0.24, 5, 11, 7.9, 1.91, 3],
  [-140, -369, -0.91, 4, 26, 9.3, 2.22, 3],
  [31, -393, -0.47, 4, 16, 9, 1.84, 0],
  [36, -608, 0.26, 7, 25, 11, 2.17, 2],
]

const decks = bridges.map(([x, z, yaw, count, base, radius, thick, broken]) => {
  const span = 2 * (radius + thick)
  return {
    x,
    z,
    c: cos(yaw),
    s: sin(yaw),
    length: span * count * 0.5 + thick,
    depth: thick * 1.22,
    gap: span * (broken + 0.5 - count * 0.5),
    radius,
    top: base + radius + thick + 1.05,
  }
})

// Without padding this is a landing surface, with a gap at the fallen
// arch. In flight the clearance tapers away so the climb starts early.
export function bridgeHeight(x, z, padding = 0) {
  let top = -Infinity
  for (const d of decks) {
    const dx = x - d.x,
      dz = z - d.z
    const u = dx * d.c - dz * d.s
    const v = dx * d.s + dz * d.c
    const edge = Math.max(Math.abs(u) - d.length, Math.abs(v) - d.depth, d.radius - Math.abs(u - d.gap))
    if (edge <= 0) top = Math.max(top, d.top)
    else if (padding) top = Math.max(top, d.top - Math.max(0, edge - padding) * 0.75)
  }
  return top
}
