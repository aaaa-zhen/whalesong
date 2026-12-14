import * as THREE from 'three'
import { mesh, clamp, smooth, mix, sin, cos, vec } from './math.js'
import { atmos, shadowGL } from './light.js'

export const towers = [
  { x: 3.5, z: -103, name: '流金沙丘', tone: '风', heading: -0.054 },
  { x: -80, z: -300, name: '悬铃故垣', tone: '沙', heading: 0.36 },
  { x: 69, z: -517, name: '星潮之巅', tone: '星', heading: -0.59 },
]
export const endPoint = { x: 24, z: -696 }
const ox = -432,
  oz = -864,
  step = 0.9,
  tw = 48,
  cols = 20,
  rows = 25
const nx = cols * tw + 1,
  nz = rows * tw + 1
const heights = new Float32Array(nx * nz)
const along = new Float32Array(nx * nz)
const slopeX = new Float32Array(nx * nz),
  slopeZ = new Float32Array(nx * nz)
const hill = (t) => Math.exp(-t * t)
const wave = (t) => 1 - Math.sqrt(1.03 - cos(t)) * 0.96
function elevation(x, z, i, j, peaks) {
  const dx = x + 7 * sin(z * 0.032) - 8 * cos(x * 0.023 + z * 0.029)
  const dz = z + 9 * sin(x * 0.046 + z * 0.012) + 7 * cos(z * 0.043 - x * 0.026)
  const large = 9.4 * wave(0.066 * dz - 0.025 * dx) + 7.3 * wave(dx * 0.057 + dz * 0.03)
  const slope = 4.3 * sin(0.036 * dx + 0.017 * z) + 4.1 * cos(dz * 0.047 - 0.031 * x)
  const drift = 0.84 * wave(0.154 * dz - 0.063 * dx) + 0.76 * sin(x * 0.13 + z * 0.061)
  let h = large + slope + drift
  for (const peak of peaks) h += peak.z[j] * peak.x[i]
  const start = Math.abs(z * 0.95) < 118 && Math.abs(x * 1.17) < 118
    ? 1 - smooth(52, 118, Math.hypot(x * 1.17, z * 0.95))
    : 0
  if (start > 0) {
    const ridge = z + 1.6 + sin(x * 0.096) * 2.9 + 0.018 * x * x
    const near = 14.8 * hill(ridge / 18.5) * hill(x / 64) + 0.008 * x + 0.053 * sin(x * 0.75 + z * 0.44)
    const bankL =
      (19 + sin(x * 0.18) * 1.5) *
      hill((z + 31 - 0.32 * x - 6 * sin(x * 0.14)) / 17) *
      hill((x + 55) / 31)
    const bankR = 20 * hill((z + 46 + 0.55 * x + 8 * sin(x * 0.068)) / 21) * hill((x - 57) / 28)
    const dune = 6.9 * hill((z + 57 - 14 * sin(x * 0.065 + 1)) / 12) * hill((x + 11) / 41)
    const drop = 5 * hill((z + 8 + 0.22 * x) / 6) * hill((x - 25) / 15)
    h = mix(
      h,
      near +
        bankL +
        bankR +
        dune +
        drop +
        1.1 * wave(x * 0.129 + z * 0.048) +
        0.42 * wave(z * 0.31 - 0.04 * x),
      start,
    )
  }
  for (const p of towers) {
    if (Math.abs(x - p.x) > 26 || Math.abs(z - p.z) > 26) continue
    const d = Math.hypot(x - p.x, z - p.z)
    const level = p.z === -103 ? 12.2 : p.z === -300 ? 12.3 : 25.6
    h = mix(h, level, (1 - smooth(4.7, 24, d)) * 0.91)
  }
  const basin = smooth(200, 365, Math.abs(x))
  return h + basin * (17 + 13 * sin(x * 0.031 + z * 0.01))
}
function precompute() {
  // Each peak is the product of two profiles. Sample them once per row
  // and column instead of evaluating twelve exponentials at every vertex.
  const peaks = [
    [11, -44, -210, 86, 41],
    [12, -119, -338, 53, 44],
    [23, 65, -523, 83, 66],
    [15, 117, -452, 58, 38],
    [18, 30, -701, 58, 47],
    [20, 8, -105, 21, 23],
  ].map(([gain, x, z, width, depth]) => ({
    x: Float64Array.from({ length: nx }, (_, i) => hill((ox + i * step - x) / width)),
    z: Float64Array.from({ length: nz }, (_, j) => gain * hill((oz + j * step - z) / depth)),
  }))
  for (let j = 0, k = 0; j < nz; j++)
    for (let i = 0; i < nx; i++, k++) {
      heights[k] = elevation(ox + i * step, oz + j * step, i, j, peaks)
    }
  // Each shadow ray reads one column ahead, two rows back. Reuse that
  // row as we advance instead of keeping a second copy of the whole map.
  const skyline = new Float32Array(2 * nx)
  for (let j = 0, k = 0; j < nz; j++) {
    const row = (j % 2) * nx
    for (let i = 0; i < nx; i++, k++) {
      slopeX[k] = ((heights[k + 1] ?? 0) - (heights[k - 1] ?? 0)) / (2 * step)
      slopeZ[k] = ((heights[k + nx] ?? 0) - (heights[k - nx] ?? 0)) / (2 * step)
      const ray = j > 1 && i < nx - 1 ? skyline[row + i + 1] - step * 0.64 : -100
      skyline[row + i] = Math.max(heights[k], ray)
      along[k] = Math.max(0, ray - heights[k])
    }
  }
}
precompute()
function valueAt(data, x, z) {
  const a = clamp((x - ox) / step, 0, nx - 1.001),
    b = clamp((z - oz) / step, 0, nz - 1.001)
  const i = a | 0,
    j = b | 0,
    k = i + j * nx
  return mix(mix(data[k], data[k + 1], a - i), mix(data[k + nx], data[k + nx + 1], a - i), b - j)
}
// The mirror lagoon, the top of the cloud bank and the ice sheet all
// provide a level surface. Share that datum with the camera and particles.
let overSea = false
export function setOverSea(active) {
  overSea = active
}
export const height = (x, z) => (overSea ? 0 : valueAt(heights, x, z))
export function normal(x, z) {
  if (overSea) return vec(0, 1, 0)
  return vec(-valueAt(slopeX, x, z), 1, -valueAt(slopeZ, x, z)).normalize()
}
export function ground(x, z, dy = 0) {
  return vec(x, height(x, z) + dy, z)
}
for (const p of [...towers, endPoint]) p.y = height(p.x, p.z)

const vertexShader = `
  attribute vec3 hill;
  varying vec3 vHill,vWorld;
  void main(){
    vHill=hill; vWorld=position;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }`
const fragmentShader = `
  ${atmos}
  ${shadowGL}
  varying vec3 vHill,vWorld;
  void main(){
    vec3 view=cameraPosition-vWorld;
    float dist=length(view);
    vec3 eye=view/dist;
    vec2 p=vWorld.xz;
    float close=1.-smoothstep(10.,58.,dist);
    vec3 norm=normalize(vec3(-vHill.x,1.,-vHill.y));
    float backLight=1.-sat(dot(norm,eye));
    float shade=1.-smoothstep(.008,.75,vHill.z);
    float shadeObj=occlusion(vWorld);
    vec2 local=p-uHero.xz;
    float ao=exp(-dot(local,local)*4.7)*exp(-max(0.,uHero.y-vWorld.y)*2.8);
    float big=fnoise(p*.068)+fnoise(p*.018)*.6;
    float rip=0., grain=0.,spark=0.;
    if(close>.002) {
      vec2 drift=p+vec2(n(p*.25)*.14,n(p*.115)*.13);
      float a=drift.x*20.7+drift.y*10.9+4.*fnoise(p*.22)+1.32*sin(p.y*2.2+p.x);
      float b=p.x*24.3+p.y*13.2+3.44*fnoise(p*.35)+2.5*sin(p.y*.85);
      float fold=smoothstep(.28,.72,fnoise(p*.39));
      float w=max(fwidth(a),fwidth(b));
      float bands=mix(sin(a)+.38*sin(a*2.),sin(b)+.38*sin(b*2.),fold);
      rip=bands*close*(1.-smoothstep(.1,3.9,w))*(.3+big*.45);
      vec3 dust=texture2D(uNoise,p*vec2(.112,.146),-.75).rgb;
      vec3 fleck=texture2D(uNoise,p*vec2(.029,.041),-.45).rgb;
      grain=(dot(dust-.5,vec3(1.,.83,.79))*.087+(fleck.r-.5)*.057)*close;
      float glitter=sin(dot(p,vec2(3.6,-8.2))+uTime*1.7+eye.x*52.)*.5+.5;
      spark=(smoothstep(.902,.991,dust.g)+.74*smoothstep(.946,1.,fleck.b))*glitter*close;
    }
    float nl=dot(norm,uLight);
    float sun=smoothstep(.095,.265,nl)*shade;
    float brightness=nl+.024*rip+.054*(big-.78);
    vec3 day=mix(cHalf,cSand,smoothstep(.09,.51,brightness));
    day=mix(day,cLit,smoothstep(.5,.98,brightness));
    vec3 dark=mix(cDeep,cShade,.24+.64*smoothstep(-.6,.08,nl)+.16*big);
    vec3 sand=mix(dark,day,sun);
    float sheen=pow(sat(dot(reflect(-eye,norm),uLight)),7.);
    sand+=cLit*(.095*sheen+.115*pow(backLight,4.))*sun;
    sand=mix(sand,dark*.61,shadeObj*.84);
    sand*=1.-.45*ao;
    sand+=((.024+.007*sun)*rip+grain+.042*(big-.66))*vec3(1.,.9,.83);
    sand+=vec3(1.,.91,.72)*spark*(.53+sun*.55);
    float slip=n(vec2(p.y*1.06,p.x*.078+uTime*.2)+vec2(big*.46,-p.y*.2));
    sand+=cEdge*pow(sat(slip),4.)*.14*backLight;
    float sweep=fnoise(vec2(p.x*.094+uTime*.32,p.y*1.41)+big*.53);
    float curl=fnoise(p*vec2(.21,.48)+vec2(.54,.04)*uTime);
    float duneEdge=smoothstep(.43,.94,backLight);
    sand+=cEdge*smoothstep(.39,.83,sweep*.51+curl*.49)*(.063+.107*sun)*duneEdge;
    sand+=cLit*.048*sq(duneEdge);
    sand+=cAccent*echoAt(vWorld)*.54;
    gl_FragColor=vec4(mist(sand,vWorld),1.);
  }`
// The outer row of every chunk keeps all edge vertices, so coarse and
// detailed grids meet exactly without skirts or cracks on the skyline.
function reliefIndex(stride) {
  const idx = [],
    line = tw + 1
  const fan = (a, inc, n, c) => {
    for (let k = 0; k < n; k++) idx.push(c, a + inc * k, a + inc * (k + 1))
  }
  for (let j = 0; j < tw; j += stride)
    for (let i = 0; i < tw; i += stride) {
      const a = j * line + i,
        b = a + stride * line,
        c = b + stride,
        d = a + stride
      if (stride === 1 || (i > 0 && j > 0 && i + stride < tw && j + stride < tw))
        idx.push(a, b, d, b, c, d)
      else {
        const center = (a + c) / 2
        if (!i) fan(a, line, stride, center)
        else idx.push(center, a, b)
        if (j + stride === tw) fan(b, 1, stride, center)
        else idx.push(center, b, c)
        if (i + stride === tw) fan(c, -line, stride, center)
        else idx.push(center, c, d)
        if (!j) fan(d, -1, stride, center)
        else idx.push(center, d, a)
      }
    }
  return new THREE.Uint16BufferAttribute(idx, 1)
}
export function dunes(scene, u) {
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader })
  const indices = [1, 2, 4, 8].map(reliefIndex)
  const chunks = []
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const pos = new Float32Array((tw + 1) ** 2 * 3),
        hill = new Float32Array(pos.length)
      for (let y = 0, k = 0; y <= tw; y++)
        for (let x = 0; x <= tw; x++, k += 3) {
          const a = tw * i + x,
            b = tw * j + y,
            l = b * nx + a
          pos[k] = ox + step * a
          pos[k + 1] = heights[l]
          pos[k + 2] = oz + step * b
          hill[k] = slopeX[l]
          hill[k + 1] = slopeZ[l]
          hill[k + 2] = along[l]
        }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('hill', new THREE.BufferAttribute(hill, 3))
      g.setIndex(indices[0])
      const m = mesh(scene, g, mat)
      chunks.push({ g, m, x: ox + step * tw * (i + 0.5), z: oz + step * tw * (j + 0.5), lod: 0 })
    }
  let lx = 9999,
    lz = 9999
  return (p) => {
    if (Math.abs(lx - p.x) + Math.abs(lz - p.z) < 1.8) return
    lx = p.x
    lz = p.z
    for (const chunk of chunks) {
      const d = (lx - chunk.x) ** 2 + (lz - chunk.z) ** 2
      const lod = d < 92 ** 2 ? 0 : d < 182 ** 2 ? 1 : d < 313 ** 2 ? 2 : 3
      if (chunk.lod !== lod) {
        chunk.g.setIndex(indices[lod])
        chunk.lod = lod
      }
    }
  }
}
