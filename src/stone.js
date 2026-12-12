import * as THREE from 'three'
import { geo, mesh, rgb, cos, sin, mix, rng } from './math.js'
import { atmos, shadowGL } from './light.js'

// All static masonry in a district shares a draw call. Vertex tint carries
// both the mineral colour of a block and variation between its faces.
export const slate = 0x543744,
  ochre = 0xbe6d46,
  sunstone = 0xea9f5f,
  deep = 0x322738,
  brass = 0xecaa4b,
  sandstone = 0xc48664,
  inlay = 0xffde78,
  ebony = 0x262032
export class Mason {
  constructor() {
    this.pos = []
    this.co = []
    this.i = []
    this.uv = []
    this.r = rng(177)
    this.at()
  }
  at(x = 0, y = 0, z = 0, yaw = 0, scale = 1, lean = 0) {
    this.x = x
    this.y = y
    this.z = z
    this.c = cos(yaw)
    this.s = sin(yaw)
    this.scale = scale
    this.lean = lean
    return this
  }
  pt(x, y, z) {
    x += y * this.lean
    const sc = this.scale
    return [
      this.x + sc * (x * this.c + z * this.s),
      this.y + sc * y,
      this.z + sc * (z * this.c - x * this.s),
    ]
  }
  quad(a, b, c, d, col, glow = 0, tint = 1) {
    const start = this.pos.length / 3
    const k = rgb(col).multiplyScalar(tint)
    for (const p of [a, b, c, d]) {
      this.pos.push(...p)
      this.co.push(k.x, k.y, k.z)
      this.uv.push(glow, this.scale)
    }
    this.i.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  block(x, y, z, w, h, d, color = slate, top = 1, bevel = 0.14, glow = 0, slant = 0) {
    const a = 0.5 * w,
      b = 0.5 * d,
      r = Math.min(a, b) * bevel
    const corners = [
      [-a + r, -b],
      [-a, -b + r],
      [-a, b - r],
      [-a + r, b],
      [a - r, b],
      [a, b - r],
      [a, -b + r],
      [a - r, -b],
    ]
    const lo = corners.map(([u, v]) => this.pt(x + u, y, z + v))
    const hi = corners.map(([u, v]) => this.pt(x + u * top, y + h + slant * u, z + v * top))
    const to = this.pt(x, y + h, z),
      from = this.pt(x, y, z)
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8
      this.quad(lo[j], lo[k], hi[k], hi[j], color, glow, j % 2 ? 1 : 1.12)
      this.quad(hi[j], hi[k], to, to, color, glow, 1.12)
      this.quad(lo[k], lo[j], from, from, color, glow, 0.52)
    }
  }
  // Annular segments carrying the weight of the stone arches.
  arc(x, y, z, r, w, d, start, end, steps, color, glow = 0, flat = false) {
    function points(p, a) {
      const c = cos(a),
        s = sin(a)
      const v = (rad, h) =>
        flat ? p.pt(x + c * rad, y + h, z + s * rad) : p.pt(x + c * rad, y + s * rad, z + h)
      return [v(r - w / 2, d / 2), v(r + w / 2, d / 2), v(r + w / 2, -d / 2), v(r - w / 2, -d / 2)]
    }
    let q = points(this, start)
    this.quad(q[3], q[2], q[1], q[0], color, glow, 0.77)
    for (let i = 1; i <= steps; i++) {
      const n = points(this, mix(start, end, i / steps))
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4
        this.quad(q[j], q[k], n[k], n[j], color, glow, j === 3 ? 0.7 : 1)
      }
      q = n
    }
    this.quad(q[0], q[1], q[2], q[3], color, glow, 0.9)
  }
  diamond(x, y, z, w, h, d, color, glow = 0) {
    const a = this.pt(x, y + h / 2, z),
      b = this.pt(x, y - h / 2, z)
    const mid = [
      this.pt(x - w / 2, y, z),
      this.pt(x, y, z + d / 2),
      this.pt(x + w / 2, y, z),
      this.pt(x, y, z - d / 2),
    ]
    for (let j = 0; j < 4; j++) {
      const p = mid[j],
        q = mid[(j + 1) % 4]
      this.quad(b, q, p, p, color, glow, 0.87)
      this.quad(a, p, q, q, color, glow, 1)
    }
  }
  obelisk(x, y, z, h, w, broken = false, ornate = true) {
    const d = w * 0.81
    this.block(x, y - 2, z, w * 1.39, 2 + h * 0.14, d * 1.39, slate, 0.93)
    this.block(x, y + h * 0.14, z, w * 1.37, h * 0.026, d * 1.37, ochre, 0.9)
    this.block(x, y + h * 0.166, z, w * 1.145, h * 0.066, d * 1.145, deep, 0.934)
    this.block(x, y + h * 0.233, z, w * 1.075, h * 0.024, d * 1.075, brass, 0.975, 0.26, 0.09)
    this.block(x, y + h * 0.255, z, w, h * 0.473, d, slate, 0.82, 0.29)
    this.block(x, y + h * 0.727, z, w * 0.85, h * 0.024, d * 0.85, ochre, 0.98)
    this.block(x, y + h * 0.751, z, w * 0.85, h * 0.049, d * 0.85, deep, 0.88)
    if (broken) {
      this.block(x, y + h * 0.796, z, w * 0.74, h * 0.19, d * 0.74, slate, 0.91, 0.24, 0, this.r(-1, 1))
    } else {
      this.block(x, y + h * 0.799, z, w * 0.88, h * 0.039, d * 0.88, brass, 0.9, 0.26, 0.15)
      this.block(x, y + h * 0.837, z, w * 0.8, h * 0.115, d * 0.8, slate, 0.78)
      this.block(x, y + h * 0.95, z, w * 0.73, h * 0.025, d * 0.73, ochre, 0.88)
      this.block(x, y + h * 0.975, z, w * 0.64, h * 0.061, d * 0.64, deep, 0.26, 0.29)
      if (ornate) this.diamond(x, y + 1.063 * h, z, w * 0.22, h * 0.104, d * 0.22, inlay, 0.39)
    }
    if (ornate) {
      for (const s of [-1, 1]) {
        const zz = z + s * d * 0.474
        this.block(x, y + h * 0.262, zz, w * 0.17, h * 0.443, 0.047, ebony, 0.84)
        this.block(x, y + h * 0.318, zz + s * 0.028, 0.039 * w, h * 0.343, 0.035, brass, 0.81, 0.2, 0.12)
        this.diamond(x, y + h * 0.529, zz + s * 0.032, w * 0.54, h * 0.171, 0.084, brass, 0.14)
        this.diamond(x, y + h * 0.529, zz + s * 0.087, w * 0.384, h * 0.131, 0.072, deep, 0.0)
        this.diamond(x, y + h * 0.529, zz + s * 0.13, w * 0.102, h * 0.071, 0.042, inlay, 0.79)
        for (let i = 0; i < 3; i++)
          this.diamond(
            x,
            y + h * (0.648 + 0.025 * i),
            zz + s * 0.047,
            0.055 * w,
            0.014 * h,
            0.035,
            inlay,
            0.24,
          )
      }
    }
  }
  finish(parent, material, shadow = true) {
    const g = geo(this.pos, this.i, this.uv, this.co)
    const m = mesh(parent, g, material)
    if (shadow) m.layers.enable(1)
    return m
  }
}
export function stoneMaterial(u) {
  return new THREE.ShaderMaterial({
    uniforms: u,
    vertexColors: true,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vWorld,vTint;
      varying float vGlow;
      void main(){
        vWorld=(modelMatrix*vec4(position,1.)).xyz;
        vTint=color;vGlow=uv.x;
        gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
      }`,
    fragmentShader: `
      ${atmos}
      ${shadowGL}
      varying vec3 vWorld,vTint;
      varying float vGlow;
      void main(){
        vec3 N=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        vec3 V=cameraPosition-vWorld;
        float dist=length(V);
        if(dist<12.){
          vec3 ray=uHero+vec3(0.,1.,0.)-cameraPosition;
          float t=clamp(dot(-V,ray)/dot(ray,ray),0.,1.);
          float dd=length(-V-t*ray);
          if(t<.977&&dd<1.31&&hash(gl_FragCoord.xy*.7)>smoothstep(.27,1.31,dd))discard;
        }
        float occ=occlusion(vWorld+N*.109);
        float nl=sat(dot(N,uLight));
        float sun=smoothstep(-.045,.54,dot(N,uLight))*(1.-occ*.85);
        float slope=N.y*.5+.5;
        vec3 albedo=vTint;
        if(dist<137.){
          vec2 p=vec2(dot(vWorld.xz,vec2(.849,.573)),vWorld.y+vWorld.z*.13);
          vec3 pat=texture2D(uNoise,p*.046).rgb;
          float cracks=fbm(p*vec2(.92,4.13));
          albedo*=.86+.24*cracks+.13*pat.r;
          albedo+=vec3(.136,.081,.064)*smoothstep(.57,.69,cracks);
        }
        vec3 light=mix(cAmbient*vec3(.86,.72,.98)*(.52+.58*slope),cEdge*(.87+.43*nl),sun);
        vec3 col=albedo*light+vec3(.045,.021,.048);
        col+=cEdge*(.11*nl*sun+.107*pow(slope,9.));
        col+=cHalf*.071*sq(1.-nl);
        col*=1.-.25*occ;
        col+=albedo*vGlow;
        col=mist(col,vWorld);
        float far=smoothstep(100.,420.,dist);
        col=mix(col,mix(cHaze,cHorizon,.68),far*.55);
        col+=vTint*vGlow*.44*(.64+uNight);
        col+=cAccent*.71*echoAt(vWorld);
        gl_FragColor=vec4(col,1.);
      }`,
  })
}
