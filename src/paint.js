import * as THREE from 'three'
import { mesh, rgb, grid, uniform, TAU, cos, sin, sample } from './math.js'
import { atmos } from './light.js'

export function paint(u, color, options = {}) {
  const {
    rim = 0.48,
    text = null,
    shine = 0,
    glow = 0,
    soft = 0.5,
    colorize = false,
    cut = 0.08,
    alpha = 1,
    double = false,
    wave = '',
    detail = '',
    uniformData = {},
    weather = 1,
  } = options
  return new THREE.ShaderMaterial({
    uniforms: {
      ...u,
      base: uniform(rgb(color)),
      params: uniform(new THREE.Vector4(rim, shine, glow, soft)),
      art: uniform(text),
      opacity: uniform(alpha),
      ...uniformData,
    },
    side: double ? THREE.DoubleSide : THREE.FrontSide,
    transparent: alpha < 1,
    depthWrite: alpha >= 1,
    vertexColors: colorize,
    vertexShader: `
      uniform float uTime,uWind;
      varying vec3 vNormal,vWorld,vTint;
      varying vec2 vUv;
      void main(){
        vUv=uv;
        vTint=${colorize ? 'color' : 'vec3(1.)'};
        vec3 p=position;
        ${wave}
        vec4 wp=modelMatrix*vec4(p,1.);
        vWorld=wp.xyz;
        vNormal=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
        gl_Position=projectionMatrix*viewMatrix*wp;
      }`,
    fragmentShader: `
      ${atmos}
      uniform vec3 base;
      uniform vec4 params;
      uniform float opacity;
      uniform sampler2D art;
      varying vec3 vNormal,vWorld,vTint;
      varying vec2 vUv;
      void main(){
        vec3 d=normalize(cameraPosition-vWorld);
        vec3 N=normalize(vNormal)*(gl_FrontFacing?1.:-1.);
        float facing=sat(dot(N,d));
        float nd=dot(N,uLight);
        float sun=smoothstep(-.37,.67,nd);
        float k=mix(smoothstep(-.1,.09,nd),sun,params.w)*.57+.43*sat(N.y*.56+.47);
        float skyLight=.7+.3*(N.y*.5+.5);
        vec3 col=base*vTint;
        float alpha=opacity;
        ${text ? `vec4 tex=texture2D(art,vUv); col*=tex.rgb;alpha*=tex.a;if(alpha<${cut.toFixed(3)})discard;` : ''}
        ${detail}
        vec3 cold=mix(vec3(.48,.4,.53),cAmbient,.45);
        vec3 hot=mix(vec3(1.,.99,.94),cLit,.46);
        vec3 diffuse=col*mix(cold*skyLight,hot*1.12,k);
        diffuse+=cAmbient*.074*skyLight;
        diffuse+=vec3(.055,.025,.012)*sun;
        float rim=pow(1.-facing,2.7);
        vec3 spec=normalize(uLight+d);
        float gloss=pow(abs(dot(spec,N)),18.);
        diffuse+=cLit*gloss*params.y;
        diffuse+=mix(cAmbient,cEdge,sat(nd+.5))*rim*params.x*(.35+.95*sat(nd+.29));
        diffuse+=rim*params.x*vec3(.28,.11,.06)*(1.-uNight);
        diffuse+=col*params.z;
        if(params.z<.27&&params.x>.62) {
          diffuse-=col*k*k*.224;
          diffuse=mix(diffuse,min(diffuse,vec3(1.0,.959,.862)),.85*smoothstep(.07,.7,facing));
        }
        gl_FragColor=vec4(mix(diffuse,mist(diffuse,vWorld),${weather.toFixed(2)}),alpha);
      }`,
  })
}
const sphere = new THREE.SphereGeometry(1, 24, 14)
export function ell(g, m, x, y, z, a, b, c) {
  const obj = mesh(g, sphere, m, x, y, z)
  obj.scale.set(a, b, c)
  return obj
}
export function loop(g, m, x, y, z, r, thick = 0.008, seg = 32, arc = TAU) {
  return mesh(g, new THREE.TorusGeometry(r, thick, 6, seg, arc), m, x, y, z)
}
export function band(g, m, x, y, z, a, b, h, sides = 16) {
  return mesh(g, new THREE.CylinderGeometry(a, b, h, sides), m, x, y, z)
}
export function spindle(
  g,
  m,
  radii,
  height,
  centerX = [0, 0],
  centerZ = [0, 0],
  depth = 1,
  steps = 18,
  sides = 24,
  custom = null,
) {
  const geom = grid(sides, steps, (u, v) => {
    const a = TAU * u,
      r = sample(radii, v),
      x = sample(centerX, v) + sin(a) * r,
      z = sample(centerZ, v) + cos(a) * r * depth
    if (custom) return custom(x, v * height, z, u, v)
    return [x, v * height, z]
  })
  joinSeam(geom, sides, steps)
  return mesh(g, geom, m)
}
export function joinSeam(geom, sides, steps) {
  const norm = geom.attributes.normal.array
  for (let i = 0; i <= steps; i++)
    for (let k = 0; k < 3; k++) {
      const a = i * (sides + 1) * 3 + k,
        b = a + sides * 3
      norm[a] = norm[b] = (norm[a] + norm[b]) * 0.5
    }
  geom.attributes.normal.needsUpdate = true
}
