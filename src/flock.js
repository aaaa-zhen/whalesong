import * as THREE from 'three'
import { geo, mesh, rng, attr, TAU } from './math.js'
import { atmos } from './light.js'

// Silhouettes of swifts circling the updrafts. They break formation and
// gain altitude when reached by the expanding wave of a song.
export function swifts(scene, u) {
  const vs = [],
    tri = [],
    seed = [],
    hubs = []
  const r = rng(4157)
  for (const [cx, cy, cz, radius, count] of [
    [23, 31, -97, 11, 12],
    [-34, 25, -130, 19, 9],
    [8, 23, -218, 24, 19],
    [-79, 35, -310, 19, 16],
    [-62, 21, -360, 16, 12],
    [34, 42, -470, 29, 19],
    [72, 51, -545, 17, 15],
    [36, 77, -603, 35, 14],
    [112, 22, 15, 27, 13],
  ]) {
    for (let i = 0; i < count; i++) {
      const size = r(0.59, 1.16)
      const a = r(-1.48, 1.71),
        speed = r(0.19, 0.273),
        rad = radius * r(0.72, 1.41)
      const high = cy + r(-4.3, 3.86)
      const bias = r(0, TAU)
      const point = (x, y, z) => {
        vs.push(x * size, y * size, z * size)
        seed.push(a, speed, bias, rad)
        hubs.push(cx, high, cz)
      }
      for (const s of [-1, 1]) {
        const n = vs.length / 3
        point(0.26, 0, 0.036 * s)
        point(0.32, 0.09, 0.39 * s)
        point(-0.39, -0.04, 1.08 * s)
        point(0.064, 0.104, 0.39 * s)
        point(-0.168, 0, 0.03 * s)
        point(-0.46, 0.008, 0.13 * s)
        point(0.44, 0.048, 0)
        point(-0.21, -0.028, 0)
        tri.push(
          n,
          n + 1,
          n + 3,
          n + 1,
          n + 2,
          n + 3,
          n,
          n + 3,
          n + 4,
          n + 4,
          n + 5,
          n + 7,
          n,
          n + 6,
          n + 7,
          n,
          n + 7,
          n + 4,
        )
      }
    }
  }
  const g = geo(vs, tri, null, null, false)
  attr(g, 'seed', seed, 4)
  attr(g, 'hub', hubs, 3)
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: u,
    vertexShader: `
      attribute vec4 seed;
      attribute vec3 hub;
      uniform float uTime;
      uniform vec4 uEcho;
      varying vec3 vP;
      varying float vSpan;
      void main(){
        float a=seed.x+seed.y*uTime;
        float t=uTime*1.27+seed.z;
        float flutter=sin(7.*t+seed.w);
        float flap=.095+.41*flutter*smoothstep(-.31,.48,sin(t*.81));
        vec3 p=position;
        p.y+=abs(p.z)*flap+sin(t*.37)*.4*p.z;
        p.z*=1.-.46*flap*flap;
        vec3 c=hub+vec3(seed.w*sin(a),.47*sin(t)+1.52*cos(2.4*a),seed.w*cos(a));
        float echo=(1.-smoothstep(.0,12.,abs(distance(c,uEcho.xyz)-uEcho.w)))*(1.-smoothstep(27.,53.,uEcho.w));
        p.y+=echo*2.75;
        p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
        vSpan=abs(position.z);
        vP=c+p;
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
      }`,
    fragmentShader: `
      ${atmos}
      varying vec3 vP;
      varying float vSpan;
      void main(){
        vec3 col=mix(vec3(.145,.102,.154),vec3(.91,.649,.391),.21*smoothstep(.37,1.,vSpan));
        col=mix(col,mist(col,vP),.62);
        col+=vec3(.57,.94,.97)*uNight*(.53+.39*vSpan);
        gl_FragColor=vec4(col,1.);
      }`,
  })
  const birds = mesh(scene, g, m)
  birds.frustumCulled = false
  return birds
}
