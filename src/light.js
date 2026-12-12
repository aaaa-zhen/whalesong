import * as THREE from 'three'
import { rgb, vec, mix, clamp, uniform, rng, smooth } from './math.js'

// Display-referred painter's palette. The same horizon light is used for the air,
// the ground, the stone and the creatures so that the long dusk stays coherent.
const palettes = [
  {
    top: 0x1f4875,
    mid: 0xa27892,
    low: 0xff965e,
    horizon: 0xffd082,
    halo: 0xffbc66,
    sun: 0xfffcca,
    cloud: 0xffcc91,
    cloudShade: 0xaf7484,
    sand: 0xffaa4a,
    lit: 0xffde8d,
    half: 0xc45b2f,
    shade: 0x80404b,
    deep: 0x382340,
    edge: 0xffc574,
    air: 0xffa366,
    haze: 0xdb7971,
    accent: 0xffe2a3,
    ambient: 0x9f838e,
  },
  {
    top: 0x24395f,
    mid: 0x945e8a,
    low: 0xff8862,
    horizon: 0xffb778,
    halo: 0xff9966,
    sun: 0xfff4b4,
    cloud: 0xffb579,
    cloudShade: 0x884171,
    sand: 0xfd894e,
    lit: 0xffce7e,
    half: 0xc65343,
    shade: 0x71335a,
    deep: 0x382142,
    edge: 0xffab66,
    air: 0xfb8a6b,
    haze: 0xa35b80,
    accent: 0xffcf76,
    ambient: 0x957993,
  },
  {
    top: 0x0a173d,
    mid: 0x34466f,
    low: 0xc87793,
    horizon: 0xff997b,
    halo: 0xf48871,
    sun: 0xffdb9a,
    cloud: 0xf49377,
    cloudShade: 0x4a376c,
    sand: 0xb25c67,
    lit: 0xffac7c,
    half: 0x824069,
    shade: 0x3f3566,
    deep: 0x181936,
    edge: 0xff9478,
    air: 0xc97d94,
    haze: 0x704f86,
    accent: 0xffbb67,
    ambient: 0x7771a0,
  },
  {
    top: 0x050e29,
    mid: 0x13254e,
    low: 0x32497c,
    horizon: 0x926f95,
    halo: 0x80769e,
    sun: 0xffdfc5,
    cloud: 0x857aa6,
    cloudShade: 0x2b285a,
    sand: 0x4c618f,
    lit: 0x98b9d8,
    half: 0x394274,
    shade: 0x222c58,
    deep: 0x10122b,
    edge: 0xb0caf8,
    air: 0x707bba,
    haze: 0x434678,
    accent: 0x92faee,
    ambient: 0x5f729c,
  },
  {
    top: 0x13587d,
    mid: 0x6cacb8,
    low: 0xffb790,
    horizon: 0xffdd9c,
    halo: 0xffc986,
    sun: 0xffffe5,
    cloud: 0xffe3be,
    cloudShade: 0xaa8995,
    sand: 0xffb960,
    lit: 0xffefb8,
    half: 0xd67549,
    shade: 0x824b5f,
    deep: 0x373456,
    edge: 0xffd4a2,
    air: 0xffc48a,
    haze: 0xd69084,
    accent: 0xffe5b1,
    ambient: 0x9a91a6,
  },
]
const colors = Object.keys(palettes[0])
const marine = [
  {
    top: 0x092f55,
    mid: 0x317795,
    low: 0xdf92aa,
    horizon: 0xffcd99,
    halo: 0xffc0b5,
    sun: 0xfff4dc,
    cloud: 0xffcfbb,
    cloudShade: 0x74679b,
    sand: 0x24868e,
    lit: 0xffebbc,
    half: 0x338796,
    shade: 0x145579,
    deep: 0x08203f,
    edge: 0xffbfa3,
    air: 0x78bec1,
    haze: 0x627ba3,
    accent: 0x69ffea,
    ambient: 0x89c4d8,
  },
  {
    top: 0x11499e,
    mid: 0x44a3d6,
    low: 0x86d7eb,
    horizon: 0xfff0bc,
    halo: 0xffd883,
    sun: 0xffffec,
    cloud: 0xfff8d9,
    cloudShade: 0x759ac9,
    sand: 0x75bebf,
    lit: 0xfff0bd,
    half: 0x55abbd,
    shade: 0x53527d,
    deep: 0x273b6c,
    edge: 0xffdb8a,
    air: 0x96d9e9,
    haze: 0x5992c3,
    accent: 0xffeb85,
    ambient: 0x9dbcdc,
  },
  {
    top: 0x030a2b,
    mid: 0x172865,
    low: 0x53498e,
    horizon: 0xbe88b8,
    halo: 0x81bbee,
    sun: 0xe9fffb,
    cloud: 0x7263be,
    cloudShade: 0x272d64,
    sand: 0x5c75a7,
    lit: 0xc9ddff,
    half: 0x554d91,
    shade: 0x182652,
    deep: 0x090b29,
    edge: 0x95cfff,
    air: 0x656dad,
    haze: 0x312e67,
    accent: 0x72ffee,
    ambient: 0x749ddb,
  },
]
for (const pal of [...palettes, ...marine]) for (const k of colors) pal[k] = rgb(pal[k])
const glslColor = (k) => 'c' + k.charAt(0).toUpperCase() + k.slice(1)
export function lightRig() {
  const r = rng(1122),
    data = new Uint8Array(512 * 512 * 4)
  for (let i = 0; i < data.length; i++) data[i] = r(0, 256)
  const noise = new THREE.DataTexture(data, 512, 512)
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping
  noise.magFilter = THREE.LinearFilter
  noise.minFilter = THREE.LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true
  const u = {
    uNoise: uniform(noise),
    uTime: uniform(0),
    uNight: uniform(0),
    uSea: uniform(0),
    uFinal: uniform(0),
    uDay: uniform(0),
    uSun: uniform(vec(0.32, 0.16, -1).normalize()),
    uLight: uniform(vec(0.52, 0.46, -1).normalize()),
    uHero: uniform(vec()),
    uEcho: uniform(new THREE.Vector4(0, 0, 0, 999)),
    uGround: uniform(0),
    uMap: uniform(null),
    uShadowM: uniform(new THREE.Matrix4()),
    uShadowTexel: uniform(1 / 1536),
    uViewport: uniform(new THREE.Vector2()),
    uWind: uniform(1),
  }
  for (const k of colors) u[glslColor(k)] = uniform(vec())
  function update(t, day, sea = 0, finale = 0) {
    u.uSea.value = sea
    u.uFinal.value = finale
    u.uTime.value = t
    u.uDay.value = day
    if (sea) {
      const pal = marine[sea - 1]
      const glow = sea === 3 ? 0.55 * smooth(8, 16, finale) : 0.2 * smooth(1, 6, finale)
      for (const k of colors)
        u[glslColor(k)].value.lerpVectors(pal[k], (sea === 3 ? marine[0] : palettes[4])[k], glow)
      u.uNight.value = [0, 0.43, 0.03, 1][sea] - glow * 0.31
      u.uSun.value.set([0, 0.31, -0.39, 0.38][sea], [0, 0.16, 0.31, 0.256][sea], -1).normalize()
      return
    }
    const p = clamp(day, 0, 5),
      s = Math.min(4, p | 0),
      f = p - s
    const next = palettes[(s + 1) % palettes.length]
    for (const k of colors) u[glslColor(k)].value.lerpVectors(palettes[s][k], next[k], f)
    u.uTime.value = t
    u.uDay.value = day
    u.uNight.value = smooth(1.25, 3, p) * (1 - smooth(3, 4, p))
    const elevation = [0.103, 0.072, 0.042, 0.25, 0.175, 0.103]
    u.uSun.value.set(0.324, mix(elevation[s], elevation[s + 1], f), -1).normalize()
  }
  update(0, 0)
  return { u, update }
}
export const atmos = `
  uniform sampler2D uNoise;
  uniform float uTime,uNight,uDay,uWind,uGround,uSea,uFinal;
  uniform vec3 uSun, uLight, uHero;
  uniform vec4 uEcho;
  uniform vec2 uViewport;
  uniform vec3 ${colors.map(glslColor).join(',')};
  float sat(float a){return clamp(a,0.,1.);}
  float sq(float a){return a*a;}
  float hash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float n(vec2 p){return texture2D(uNoise,p*(1./512.)).r;}
  float fnoise(vec2 p){
    vec2 a=fract(p);
    return texture2D(uNoise,(floor(p)+a*a*(3.-2.*a)+.5)*(1./512.)).g;
  }
  const mat2 rot=mat2(.8,.6,-.6,.8);
  float fbm(vec2 p){
    float f=.5*fnoise(p);p=rot*p*2.07;
    f+=.25*fnoise(p);p=rot*p*2.09;
    f+=.125*fnoise(p);p=rot*p*2.03;
    f+=.0625*fnoise(p);p=rot*p*2.04;
    return f+.03125*fnoise(p);
  }
  vec3 airLight(vec3 d){
    float sun=sat(dot(d,uSun));
    return mix(mix(cHaze,cAir,.27+.54*pow(sun,3.)),cHorizon,pow(sun,28.)*.7);
  }
  vec3 mist(vec3 col, vec3 world){
    vec3 p=world-cameraPosition;
    float len=length(p);
    vec3 d=p/max(len,.01);
    float sun=sat(dot(d,uSun));
    float m=1.-exp(-max(0.,len-3.)*(.0049+.0026*sun*sun)*clamp(1.15-world.y*.013,.36,1.33));
    vec3 fog=mix(airLight(d),mix(cHorizon,cLow,.24),smoothstep(160.,680.,len)*.71);
    col=mix(col,fog,m);
    return col+vec3(1.,.52,.21)*pow(sun,42.)*(.09+.15*m)*(1.-uNight*.89)*smoothstep(3.,34.,len);
  }
  float echoAt(vec3 p){
    return (1.-smoothstep(.1,1.1,abs(distance(p,uEcho.xyz)-uEcho.w)))*(1.-smoothstep(20.,46.,uEcho.w));
  }
`
export const shadowGL = `
  uniform sampler2D uMap;
  uniform mat4 uShadowM;
  uniform float uShadowTexel;
  float occlusion(vec3 world) {
    vec3 uv=(uShadowM*vec4(world,1.)).xyz*.5+.5;
    vec2 d=abs(uv.xy-.5);
    float weight=1.-smoothstep(.43,.495,max(d.x,d.y));
    if(weight<.001)return 0.;
    float o=0.;
    vec2 off=vec2(uShadowTexel*1.18,0.);
    o+=step(texture2D(uMap,uv.xy+off.xy).x,uv.z-.0003);
    o+=step(texture2D(uMap,uv.xy-off.xy).x,uv.z-.0003);
    o+=step(texture2D(uMap,uv.xy+off.yx).x,uv.z-.0003);
    o+=step(texture2D(uMap,uv.xy-off.yx).x,uv.z-.0003);
    return o*weight*.25;
  }`
export function shadowPass(renderer, scene, u) {
  const size = 1536
  const target = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })
  target.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
  const cam = new THREE.OrthographicCamera(-33, 33, 33, -33, 1, 180)
  cam.layers.set(1)
  const depth = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false })
  u.uMap.value = target.depthTexture
  u.uShadowTexel.value = 1 / size
  const dir = u.uLight.value.clone().multiplyScalar(90)
  return (p) => {
    cam.position.copy(p).add(dir)
    cam.lookAt(p)
    cam.updateMatrixWorld()
    u.uShadowM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    scene.overrideMaterial = depth
    renderer.setRenderTarget(target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    scene.overrideMaterial = null
  }
}
export function shadow(g) {
  g.traverse((m) => {
    if (m.isMesh) m.layers.enable(1)
  })
  return g
}
