import * as THREE from 'three'
import {
  vec,
  group,
  mesh,
  grid,
  TAU,
  PI,
  cos,
  sin,
  uniform,
  sample,
  smooth,
  damp,
  clamp,
  mix,
  turn,
} from './math.js'
import { height } from './dunes.js'
import { bridgeHeight } from './bridges.js'
import { flare, motes } from './glow.js'
import { atmos } from './light.js'
import { joinSeam } from './paint.js'

const vertex = `
  uniform float phase, keel;
  uniform mat4 spine[6];
  varying vec3 vWorld,vNormal,vP;
  varying vec2 vUv;
  mat2 hinge(float a){
    float c=cos(a),s=sin(a);
    return mat2(c,s,-s,c);
  }
  void main(){
    vUv=uv;
    vP=position;
    vec3 p=position, N=normal;
    EXTRA
    vec4 world=modelMatrix*vec4(p,1.);
    vWorld=world.xyz;
    vNormal=normalize((vec4(normalMatrix*N,0.)*viewMatrix).xyz);
    gl_Position=projectionMatrix*viewMatrix*world;
  }`

// +X points towards the nose. The skull stays stiff while the stroke
// travels down the back. Rotate the normals with the skin, including fins.
const back = `
  float joint=clamp((.97-p.x)/1.47,0.,3.9999);
  int i=int(joint);
  float w=fract(joint);
  mat4 pose=spine[i]*(1.-w)+spine[i+1]*w;
  p=(pose*vec4(p,1.)).xyz;
  N=mat3(pose)*N;`
const shoulder = `
  float side=sign(p.z), span=uv.y;
  vec2 pivot=vec2(-.067,side*.72);
  float feather=.19*sin(phase*.83-.7*span)+.06*sin(phase*.39+side);
  mat2 tilt=hinge(side*feather+.15*keel);
  p.yz=pivot+tilt*(p.yz-pivot);
  N.yz=tilt*N.yz;
  p.x-=span*span*(.18*cos(phase*.83-.4)+.14*side*keel);`
const tail = `
  float flex=uv.y*uv.y;
  p.y+=flex*(.14*sin(phase-2.6)+.08*keel*sign(p.z));
  p=(spine[5]*vec4(p,1.)).xyz;
  N=mat3(spine[5])*N;`

function swimmer(initial) {
  const bones = Array.from({ length: 6 }, () => new THREE.Matrix4())
  const phase = uniform(initial),
    keel = uniform(0)
  const pivot = vec(),
    offset = vec(),
    rotation = new THREE.Euler()
  let power = 0.8
  function bend(i, x, y, pitch, yaw) {
    const bone = bones[i]
    bone.makeRotationFromEuler(rotation.set(0, yaw, pitch, 'YXZ'))
    pivot.set(x, y, 0)
    offset.copy(pivot).applyMatrix4(bone)
    bone.setPosition(pivot.sub(offset)).premultiply(bones[i - 1])
  }
  function swim(dt, rate, effort = 0.8, steering = 0) {
    power = damp(power, effort, 2.1, dt)
    keel.value = damp(keel.value, steering, 2.9, dt)
    // A faster power stroke followed by a longer, quieter recovery.
    phase.value += dt * rate * (1 + 0.19 * cos(phase.value - 0.9))
    const a = phase.value
    const sweep = 0.023 * sin(0.53 * a) - 0.115 * keel.value
    bend(1, 0.235, 0.03, power * 0.04 * sin(a), sweep * 0.52)
    bend(2, -1.235, -0.14, power * 0.115 * sin(a - 0.57), sweep)
    bend(3, -2.705, -0.17, power * 0.21 * sin(a - 1.16), sweep * 0.82)
    bend(4, -4.175, 0.06, power * 0.16 * sin(a - 1.82), sweep * 0.46)
    // Both lobes share a hinge. Let the blade trail the tail stock
    // through the reversal instead of flapping like a second pair of fins.
    bend(5, -4.77, 0.16, -power * (0.43 * cos(a - 0.83) + 0.39 * sin(a - 1.23)), 0)
  }
  swim(0, 0)
  return { uniforms: { phase, keel, spine: uniform(bones) }, swim }
}

const fragment = `
  ${atmos}
  uniform float spirit;
  uniform float phase;
  varying vec3 vWorld,vNormal,vP;
  varying vec2 vUv;
  void main(){
    vec3 N=normalize(vNormal)*(gl_FrontFacing?1.:-1.);
    vec3 d=normalize(cameraPosition-vWorld);
    float sun=sat(dot(N,uLight)*.7+.37), rim=pow(1.-sat(dot(d,N)),2.);
    float grain=fbm(vP.xy*vec2(1.,3.)+vP.z*.4);
    vec3 midnight=vec3(.056,.071,.156);
    vec3 indigo=vec3(.154,.20,.322);
    vec3 milk=vec3(.86,.694,.52);
    vec3 golden=mix(vec3(1.,.738,.322),vec3(.42,1.,.93),uNight);
    vec3 col=mix(midnight,indigo,sat(.51+.27*vP.y+.9*(grain-.52)));
    float glow=.0;
    PART
    float edge=smoothstep(-.1,.66,dot(N,uLight));
    col=col*(.75+.44*sun)+cEdge*(rim*(.26+.56*edge)+sun*.08);
    col+=cAmbient*(1.-sun)*.059;
    float far=smoothstep(62.,480.,distance(vWorld,cameraPosition));
    col=mix(col,mist(col,vWorld),.3+.68*far);
    col+=golden*glow*(.87+uNight*.54+.12*sin(phase*2.23-vP.x*2.));
    col+=spirit*(vec3(.078,.28,.31)+vec3(.98,.71,.38)*(.16+rim*.69));
    gl_FragColor=vec4(col,1.);
  }`
const skin = `
  float a=vUv.x*6.283185;
  float v=vUv.y,side=cos(a);
  float line=side+.23+.084*sin(v*12.)+.043*sin(v*32.);
  float mouth=smoothstep(.7,.86,v);
  float belly=1.-smoothstep(-.095,.022,line);
  float ribs=sin(a*46.+v*3.28);
  vec3 ivory=vec3(.52,.428,.426)+.07*ribs;
  col=mix(col,ivory,belly*.94*smoothstep(.05,.28,v));
  col=mix(col,midnight,exp(-130.*abs(line+.002))*mouth);
  glow+=.51*exp(-96.*abs(line))*smoothstep(.12,.26,v)*(1.-mouth);
  vec2 p=vec2(78.*v,16.*side);
  vec3 noise=texture2D(uNoise,(floor(p)+.5)/512.).rgb;
  float star=1.-smoothstep(.02,.24,length(fract(p)-.5));
  glow+=star*step(.77,noise.x)*smoothstep(.0,.15,line)*(1.-smoothstep(.84,.91,v));
  float s=length(vec2((v-.801)*9.,side+.043));
  glow+=1.6*(1.-smoothstep(.018,.073,s))+.28*exp(-36.*abs(s-.141));
  glow+=.64*exp(-48.*abs(side-.054-.13*sin(v*24.)))*smoothstep(.33,.44,v)*(1.-smoothstep(.5,.69,v));
  glow+=.37*exp(-86.*abs(side-.672-.071*sin(v*11.)))*(1.-smoothstep(.7,.87,v));
`
const fin = `
  float t=vUv.y;
  float s=abs(vUv.x-.5)*2.;
  col=mix(col,vec3(.12,.55,.55),.38*t);
  col+=.11*vec3(.36,.42,.71)*sin(vUv.x*39.+t*3.);
  glow=.66*smoothstep(.947,.995,s)+.58*exp(-144.*abs(t+.126*s-.86));
  glow+=.65*smoothstep(.93,.99,t);
`
function bodyGeometry() {
  const radius = [
    0.154, 0.214, 0.238, 0.296, 0.417, 0.548, 0.709, 0.873, 0.991, 1.066, 1.08, 1.054, 1.014, 0.941,
    0.858, 0.729, 0.0,
  ]
  const centerY = [0.175, 0.032, -0.16, -0.203, -0.107, 0.017, 0.103, 0.167, 0.232, 0.12]
  const geom = grid(52, 90, (u, v) => {
    const a = TAU * u,
      s = 0.5 - 0.5 * cos(v * PI)
    const r = Math.max(0, sample(radius, s)) * (0.97 + 0.035 * sin(s * PI)) * smooth(0, 0.016, s)
    const x = -4.98 + 10.1 * s - 0.15 * smooth(0.92, 1, s) + 0.066 * cos(a) * r
    const c = sample(centerY, s)
    const z = sin(a) * r * (0.91 + 0.2 * s)
    const y = c + cos(a) * r * (1 - 0.036 * sin(2 * a))
    return [x, y, z]
  })
  for (let i = 0; i < geom.attributes.uv.count; i++) {
    const x = geom.attributes.position.getX(i)
    geom.attributes.uv.setY(i, (x + 4.98) / 10.1)
  }
  joinSeam(geom, 52, 90)
  return geom
}
function makeWhale(scene, u, scale, phase, large = true, spirit = 0) {
  const root = group(scene)
  root.scale.setScalar(scale)
  const { uniforms, swim } = swimmer(phase)
  function mat(src, extra = back) {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...u, ...uniforms, spirit: uniform(spirit) },
      vertexShader: vertex.replace(/\s*EXTRA/, extra),
      fragmentShader: fragment.replace('PART', src),
    })
  }
  const hide = mat(skin),
    plume = mat(fin),
    flippers = mat(fin, shoulder),
    flukes = mat(fin, tail)
  mesh(root, bodyGeometry(), hide)
  for (const s of [-1, 1]) {
    const pec = grid(10, 28, (u, v) => {
      const chord = sample([0.54, 1.1, 1.12, 0.87, 0.51, 0.23, 0.01], v)
      const x = 2.15 + chord * (u - 0.6) - 3.46 * v + 0.17 * sin(PI * v)
      const y = -0.067 - 1.43 * v - 0.42 * sin(PI * v) + 0.27 * (u - 0.5) * chord
      const z = s * (0.72 + v * 2.86 + 0.16 * sin(PI * v))
      return [x, y, z]
    })
    mesh(root, pec, flippers)
    const fluke = grid(18, 24, (u, v) => {
      const chord = sample([0.62, 1.09, 1.21, 0.94, 0.55, 0.28, 0.001], v)
      const x = -4.77 - 1.65 * v + chord * (u - 0.51) + 0.28 * sin(PI * v)
      const z = s * v * 2.06
      const y = 0.139 + v * 0.36 + 0.156 * sin(v * PI) + 0.14 * sin(u * PI)
      return [x, y, z]
    })
    mesh(root, fluke, flukes)
  }
  const dorsal = grid(10, 16, (u, v) => {
    const chord = sample([1.46, 1.12, 0.61, 0.36, 0.008], v)
    return [
      -0.83 + chord * (u - 0.46) - v * 0.89,
      0.44 + v * 0.578 - 0.04 * sin(PI * u),
      0.04 * sin(u * PI),
    ]
  })
  mesh(root, dorsal, plume)
  if (large) {
    const silk = mat(
      `glow=1.-smoothstep(.42,1.,vUv.y);col=mix(col,vec3(.25,.52,.82),.4);`,
      `
      float v=uv.y;
      p.y+=v*(.34*sin(phase*1.26-8.*v+position.z)+.17*sin(phase*.92-4.*v));
      p.z+=v*(.36*sin(phase*.69-v*6.22)+keel*v*1.73);`,
    )
    for (let j = 0; j < 4; j++) {
      const s = j % 2 === 0 ? 1 : -1
      const ribbon = grid(2, 60, (u, v) => {
        const x = 2.55 - v * (7.1 + j * 0.55)
        const y =
          -0.21 -
          0.41 * sin(PI * v) -
          0.125 * j -
          0.49 * Math.pow(v, 0.5) +
          0.33 * sin(8 * v + j * 0.51) +
          (u - 0.5) * (0.058 - 0.035 * v)
        return [x, y, s * (0.78 + j * 0.045 + 1.43 * v)]
      })
      mesh(root, ribbon, silk)
    }
  }
  return { root, swim }
}

// The guide steers towards a moving point on a wide ellipse. It can
// overtake the traveler, coast past a stop and bank into the next turn.
export function guideWhale(whale, origin, destination, leaving) {
  const dir = Math.atan2(origin.x - destination.x, origin.z - destination.z)
  const right = cos(dir),
    back = sin(dir)
  const w = whale.root,
    p = w.position
  let speed = 5.2,
    climb = 0,
    heading = dir + 0.55,
    bank = 0,
    pitch = 0
  let entered = false
  return (dt, age, hero, call, narrow) => {
    const away = leaving ? smooth(2.9, 6.6, age) : 0
    const arc = age * 0.34 + 0.85
    const side = (-11 - 7.4 * cos(arc)) * (1 - 0.56 * narrow)
    const ahead = 35 + 5 * sin(arc) - call * 6 + 4 * narrow
    const x = hero.x + right * side - back * ahead
    const z = hero.z - back * side - right * ahead
    const y = hero.y + 5.2 + 1.4 * smooth(1, 4, age) + 1.18 * sin(age * 0.69) - call * 3.4
    if (!entered) {
      p.set(x - 3.5 * right, y, z + 3.5 * back)
      p.y = Math.max(p.y, height(p.x, p.z) + 6, bridgeHeight(p.x, p.z, 10) + 7)
      entered = true
    }
    const dx = x - p.x,
      dz = z - p.z
    const distance = Math.hypot(dx, dz)
    const bearing = distance > 0.2 ? Math.atan2(-dz, dx) : heading
    // In the third crossing the whale turns out of formation and keeps
    // swimming on its own course, even if the player doubles back.
    const exit = dir + PI + 0.32 * smooth(6, 13, age)
    const error = turn(heading, bearing + turn(bearing, exit) * away)
    const yawRate = clamp(error * 2.35, -0.92, 0.92)
    heading += yawRate * dt
    const pace = clamp(distance * 1.55, 2.7, 23) * (0.42 + 0.58 * Math.max(0, cos(error)))
    const targetSpeed = mix(pace, 9.4, away)
    speed = damp(speed, targetSpeed, 1.85, dt)
    const ux = cos(heading),
      uz = -sin(heading)
    p.x += ux * speed * dt
    p.z += uz * speed * dt
    const ridge = height(p.x + ux * 13, p.z + uz * 13)
    const clearance = Math.max(
      height(p.x, p.z) + 5.8,
      ridge + 5.1,
      bridgeHeight(p.x, p.z, 12) + 6.5,
      bridgeHeight(p.x + ux * 14, p.z + uz * 14, 11) + 7,
    )
    const altitude = Math.max(clearance, mix(y, 38 + 4 * sin(age * 0.45), away))
    climb = damp(climb, clamp((altitude - p.y) * 2.1, -8, 10.4), 3.5, dt)
    p.y = Math.max(height(p.x, p.z) + 4, p.y + climb * dt)
    bank = damp(bank, -0.32 * yawRate + 0.057 * sin(0.73 * age), 2.6, dt)
    pitch = damp(pitch, clamp(Math.atan2(climb, speed) * 0.54, -0.29, 0.32), 2.8, dt)
    w.rotation.set(bank, heading, pitch, 'YZX')
    w.scale.setScalar(2.4 - 0.36 * away)
    const effort = 0.58 + 0.42 * clamp(speed / 17) + 0.15 * clamp((targetSpeed - speed) / 7)
    whale.swim(dt, 0.91 + 0.046 * speed, effort, yawRate)
  }
}

export function whales(scene, u) {
  const whale = makeWhale(scene, u, 5.13, 0)
  const calf = makeWhale(scene, u, 2.85, 3.7, false)
  const distant = makeWhale(scene, u, 3.3, 2.1, false)
  const escorts = [
    makeWhale(scene, u, 3.35, 0.11),
    makeWhale(scene, u, 2.35, 0.36, false),
    makeWhale(scene, u, 4.82, 2.35),
  ]
  const friend = makeWhale(scene, u, 0.16, 2.28, true, 1)
  const light = flare(friend.root, 0, 0, 0, 19, 19, 0x57fff1, 0.43)
  const sparks = motes(friend.root, u, 24, vec(0, -2.5, 0), 5, 6, 1, 1859)
  friend.root.visible = false
  const companion = vec()
  let together = 0
  function follow(dt, t, hero, visible) {
    const w = friend.root
    w.visible = visible
    if (!visible) {
      together = 0
      return
    }
    const p = hero.pos,
      yaw = hero.yaw
    const roll = Math.exp(-Math.max(0, t - hero.lastSong) * 1.22)
    const aspect = u.uViewport.value.x / u.uViewport.value.y
    const side =
      (1.41 + 0.21 * sin(t * 1.32) + 0.93 * hero.glide + 0.53 * hero.power) *
      (0.64 + 0.36 * smooth(0.37, 1, aspect))
    const front = 0.79 + 0.53 * cos(t * 0.93) + 0.64 * hero.glide + 0.65 * hero.power
    companion.set(
      p.x + cos(yaw) * side - sin(yaw) * front,
      p.y + 1.41 + 0.21 * sin(t * 2.64) + 0.91 * roll,
      p.z - sin(yaw) * side - cos(yaw) * front,
    )
    companion.y = Math.max(companion.y, height(companion.x, companion.z) + 0.85)
    if (!together || w.position.distanceToSquared(companion) > 11) w.position.copy(companion)
    w.position.lerp(companion, 1 - Math.exp(-dt * 6.7))
    const yawGoal = yaw + PI * 0.5 + 0.51 * sin(t * 1.13) + 0.43 * sin(t * 0.85) - roll * PI
    w.rotation.order = 'YXZ'
    w.rotation.y +=
      Math.atan2(sin(yawGoal - w.rotation.y), cos(yawGoal - w.rotation.y)) * (1 - Math.exp(-dt * 5.1))
    w.rotation.z = 0.24 * sin(t * 2.68) + roll * 0.47
    w.rotation.x = 0.32 * sin(t * 2.17)
    together += dt
    w.scale.setScalar(0.156 * smooth(0, 0.84, together))
    friend.swim(dt, 2.7)
    light.material.uniforms.power.value = 0.32 + roll
    sparks.material.uniforms.power.value = 1.1 + roll
  }
  let flight = 0,
    course = 0
  const center = vec()
  function reset(pos) {
    flight = course = 0
    center.copy(pos)
  }
  function update(dt, t, p, progress, title, ending = 0, narrow = 0) {
    if (title < 0.9) flight += dt
    else flight = 0
    const a = t * 0.271
    const k = flight
    const w = whale.root
    whale.swim(dt, 1.03 - 0.19 * title, 0.82 - 0.23 * title)
    calf.swim(dt, 1.38, 0.94)
    distant.swim(dt, 0.87)
    const dir = k * 0.058
    const travel = smooth(0, 15, k)
    const bend = p.z * 0.83
    const widthScale = 1 - narrow * 0.534
    w.scale.setScalar(5.13 * widthScale)
    calf.root.scale.setScalar(2.85 * widthScale)
    const sea = u.uSea.value
    if (sea) {
      // A distant pod should not jump sideways with each change of input.
      // Carry the centre of its orbit along slowly and face its tangent.
      center.lerp(p, 1 - Math.exp(-0.47 * dt))
      const vx = (p.x - center.x) * 0.47 + 4.99 * cos(dir - 0.19) * widthScale
      const vz = (p.z - center.z) * 0.47 - 2.2 * sin(dir - 0.19)
      course += clamp(turn(course, Math.atan2(-vz, vx)) * 1.36, -0.52, 0.52) * dt
    }
    const xx = sea
      ? center.x + (-60 + 86 * sin(dir - 0.19)) * widthScale
      : -59 + 43.8 * narrow + sin(t * 0.18) * 3.8 + 131 * sin(dir) * smooth(0, 7, k)
    const yy = sea
      ? (sea === 2 ? 53 : 37) + 7 * sin(k * 0.117) + center.y * 0.41
      : 48 -
        4.45 * narrow -
        4.1 * narrow * (1 - narrow) +
        sin(a) * 2.8 +
        travel * (18 + 16 * sin(k * 0.12))
    const zz = sea
      ? center.z - 188 + 38 * cos(dir - 0.19)
      : -143 - 18 * travel + travel * bend + 24 * sin(dir) * travel
    w.position.set(xx, yy, zz)
    w.rotation.order = 'YZX'
    w.rotation.set(
      -0.043 + 0.155 * cos(t * 0.43),
      sea ? course : -0.074 - 0.084 * sin(a) + travel * dir,
      0.096 + 0.066 * sin(a + 0.5),
    )
    const c = calf.root
    c.position.set(
      xx - (40 + 4 * sin(a)) * widthScale,
      yy - 16 + 4 * narrow + cos(a) * 3.66,
      zz - 59 + 5 * cos(a),
    )
    c.rotation.set(
      -0.29 + 0.25 * cos(a),
      sea ? course - 0.18 * cos(a) : -0.146 + travel * dir,
      0.108 + 0.085 * cos(a),
      'YZX',
    )
    const d = distant.root
    d.position.set(163 + 36 * sin(a * 0.36), 59 + 9 * cos(a * 0.66), (sea ? center.z : p.z) - 316)
    d.rotation.set(-0.19 + 0.34 * sin(a), PI - 0.23, -0.11 + 0.12 * sin(a * 0.9))
    // As the last tower answers, a second pod rises from below the ridge
    // into formation on both sides of the glider.
    const s = ending,
      rise = smooth(0.92, 8.33, s)
    const ease = smooth(1.11, 15.45, s)
    const side = 1 - 0.58 * narrow
    const near = escorts[0].root,
      baby = escorts[1].root,
      far = escorts[2].root
    for (const [i, q] of escorts.entries()) {
      q.root.visible = s > 0.87
      if (q.root.visible) q.swim(dt, 1.08 + i * 0.09)
    }
    if (ending > 0) {
      near.scale.setScalar(3.58 * side)
      near.position.set(
        p.x + side * (19 - 3.3 * ease + 2.42 * cos(t * 0.66)),
        p.y - 40 + 41 * rise + 3.4 * sin(t * 0.72),
        p.z - 15 - 16 * ease,
      )
      near.rotation.order = 'YXZ'
      near.rotation.set(0.31 * cos(t * 0.52), 1.84 + 0.267 * sin(t * 0.47), 0.071 + 0.16 * sin(t * 0.62))
      baby.scale.setScalar(2.49 * side)
      baby.position.set(
        p.x + side * (-22 + 4 * ease),
        p.y - 38 + 38 * smooth(2.33, 7.72, s) + 2.79 * sin(0.63 * t),
        p.z - 22 - 16 * ease,
      )
      baby.rotation.set(-0.32 * sin(t * 0.53), 1.21 + 0.33 * cos(t * 0.44), 0.25 * cos(t * 0.52))
      far.scale.setScalar(4.76 * side)
      far.position.set(
        p.x + side * (-78 + 79 * ease),
        p.y - 41 + 54 * smooth(2.13, 9.4, s) + 3.16 * sin(t * 0.36),
        p.z - 53 - 12 * ease,
      )
      far.rotation.set(-0.34 + 0.26 * sin(t * 0.41), 0.28 + ease * 0.51, 0.09 * sin(t * 0.42))
    }
    return w.position
  }
  return { update, reset, follow, whale, calf, distant, friend }
}
