import * as THREE from 'three'
import { grid, rng, PI, TAU, sin, cos, smooth } from './math.js'
import { atmos } from './light.js'

// Each open lotus releases a handful of small paper lanterns. Their lights
// and their reflection share the same instance transforms.
export function lanterns(zone, u, info) {
  const r = rng(48143)
  const seeds = []
  for (let i = 0; i < info.points.length; i++) {
    const [x, z] = info.points[i]
    const last = i === info.points.length - 1
    for (let j = 0; j < (last ? 108 : 14); j++) {
      const a = r(0, TAU),
        radius = r(6.5, last ? 63 : 21)
      seeds.push({
        i,
        x: x + radius * cos(a),
        z: z + radius * sin(a) - (last ? 32 : 0),
        a,
        size: r(0.54, 1.18),
        rate: r(1.87, last ? 7.27 : 3.46),
        delay: r(0, last ? 2.3 : 0.76),
      })
    }
  }
  const geometry = grid(8, 12, (s, v) => {
    const radius = 0.31 + 0.19 * sin(v * PI * 0.96) + 0.056 * v
    return [radius * cos(s * TAU), 1.48 * v, radius * sin(s * TAU)]
  })
  const proto = (lit) =>
    new THREE.ShaderMaterial({
      uniforms: u,
      side: THREE.DoubleSide,
      transparent: lit,
      depthWrite: !lit,
      blending: lit ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `varying vec3 vPos; varying vec2 vUv;
      void main(){
        vUv=uv;
        vPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        vec4 p=viewMatrix*vec4(vPos,1.);
        ${lit ? 'p=viewMatrix*modelMatrix*instanceMatrix*vec4(0.,.64,0.,1.);p.xy+=position.xy*length(instanceMatrix[0].xyz)*5.7;' : ''}
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      ${atmos}
      varying vec3 vPos; varying vec2 vUv;
      void main(){
        ${
          lit
            ? `
          float c=length(vUv-.5);
          gl_FragColor=vec4(1.,.42,.097,.81*exp(-c*9.7));
        `
            : `
          float y=vUv.y;
          float line=1.-smoothstep(.025,.077,abs(fract(vUv.x*8.+.5)-.5));
          vec3 paper=mix(vec3(1.,.23,.06),vec3(1.5,1.24,.56),pow(max(0.,1.-abs(y-.31)),2.52));
          paper-=vec3(.21,.104,.04)*line;
          if(y<.048||y>.955)paper=vec3(.43,.13,.04);
          if(abs(y-.87)<.024||abs(y-.112)<.018)paper=vec3(1.,.79,.32);
          gl_FragColor=vec4(mist(paper,vPos),1.);
        `
        }
      }`,
    })
  const sheets = new THREE.InstancedMesh(geometry, proto(false), seeds.length)
  const orbs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), proto(true), seeds.length)
  for (const field of [sheets, orbs]) {
    field.frustumCulled = false
    field.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    zone.add(field)
  }
  const lantern = new THREE.Object3D()
  return (t, v) => {
    let k = 0
    for (const seed of seeds) {
      if (!v.marks.has(seed.i)) continue
      const age = t - v.changedAt - seed.delay
      const life = v.lastMark === seed.i ? Math.max(0, age) : 12
      if (life <= 0) continue
      const h = Math.min(37, life * seed.rate)
      const theta = t * 0.51 + seed.a
      lantern.position.set(
        seed.x + 0.044 * h * sin(theta) - 0.19 * h,
        h + 0.31 + 0.087 * h * sin(theta),
        seed.z + 0.096 * h * cos(theta),
      )
      lantern.rotation.set(0.11 * sin(theta), theta * 0.36, 0.22 * cos(theta))
      lantern.scale.setScalar(seed.size * smooth(0, 0.71, life))
      lantern.updateMatrix()
      sheets.setMatrixAt(k, lantern.matrix)
      orbs.setMatrixAt(k, lantern.matrix)
      k++
    }
    sheets.count = orbs.count = k
    sheets.instanceMatrix.needsUpdate = orbs.instanceMatrix.needsUpdate = true
  }
}

// Paper swifts step out of the wind harps one by one, then fan out into
// a spiral above the cloud layer.
export function escort(zone, u) {
  const geometry = grid(14, 6, (a, b) => {
    const e = Math.abs(a * 2 - 1)
    return [
      (a - 0.5) * 2,
      0.16 * e - 0.13 * sin(PI * b),
      e * 0.51 + (b - 0.43) * (0.93 - 0.89 * e) - 0.17 * sin(e * PI),
    ]
  })
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; varying vec2 vUv;
      void main(){
        vUv=uv;
        vec3 p=position;
        float f=sin(uTime*5.1-float(gl_InstanceID)*.61-abs(p.x)*1.64);
        p.y+=abs(p.x)*f*.56;
        p.x*=1.-abs(f)*.17;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader: `varying vec2 vUv;
      void main(){
        float f=abs(vUv.x*2.-1.);
        vec3 col=mix(vec3(.95,.33,.075),vec3(1.,.97,.67),f);
        if(vUv.y>.69||f<.12)col=vec3(1.,.83,.18);
        if(abs(f-.73)<.039||vUv.y<.11)col=vec3(.65,.164,.066);
        gl_FragColor=vec4(col,1.);
      }`,
  })
  const field = new THREE.InstancedMesh(geometry, mat, 42)
  field.frustumCulled = false
  field.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  zone.add(field)
  const bird = new THREE.Object3D()
  return (t, hero, v, finale) => {
    const f = smooth(0.31, 4.1, finale)
    const n = v.complete ? 42 : v.marks.size
    const { yaw, pos: p } = hero
    for (let j = 0; j < n; j++) {
      const s = j % 2 ? 1 : -1,
        row = j >> 1
      const phase = j * 7.06 + t * 1.68
      const radial = 6 + row * 0.76
      const a = phase * 0.39
      const side = s * (2.19 + row * 0.79 + 0.34 * sin(phase)) * (1 - f) + radial * sin(a) * f
      const far =
        (0.76 + row * 1.64 + 0.34 * sin(t * 1.42 + j)) * (1 - f) +
        (8 + row * 1.3 + 0.31 * radial * cos(a)) * f
      const up = 0.47 + 0.19 * row + 0.39 * cos(phase) + f * (radial * 0.46 * cos(a) + 3.69)
      bird.position.set(
        p.x + side * cos(yaw) - far * sin(yaw),
        p.y + up,
        p.z - side * sin(yaw) - far * cos(yaw),
      )
      bird.rotation.set(0.3 * f, yaw - 0.27 * cos(phase), 0.23 * sin(phase) + 0.27 * cos(a) * f, 'YXZ')
      const shown = j >= 8 ? f : v.lastMark === j ? smooth(0, 0.71, t - v.changedAt) : 1
      bird.scale.setScalar((0.38 + 0.039 * row + 0.67 * f) * shown)
      bird.updateMatrix()
      field.setMatrixAt(j, bird.matrix)
    }
    field.count = v.complete && !finale ? 8 : n
    field.instanceMatrix.needsUpdate = true
  }
}
