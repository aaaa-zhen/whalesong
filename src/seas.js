import * as THREE from 'three'
import { mesh, vec, group, uniform } from './math.js'
import { atmos, shadowGL } from './light.js'
import { coast } from './coast.js'
import { signs } from './signs.js'

// All three seas share a single low-resolution planar reflection. The full
// camera transform (including banking) is reflected, so the reflected paws
// meet the water even during a turn. No reflection pass is needed in clouds.
function horizon(parent, scene, camera, renderer, u) {
  const reflection = new THREE.WebGLRenderTarget(1, 1, { generateMipmaps: false })
  const reflected = new THREE.PerspectiveCamera()
  const mirror = new THREE.Matrix4()
  const ripples = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -50, 0))
  const surface = new THREE.ShaderMaterial({
    uniforms: {
      ...u,
      reflection: uniform(reflection.texture),
      mirror: uniform(mirror),
      ripples: uniform(ripples),
    },
    vertexShader: `
      varying vec3 vPos;
      void main(){
        vPos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
      }`,
    fragmentShader: `
    ${atmos}
    ${shadowGL}
    varying vec3 vPos;
    uniform mat4 mirror;
    uniform sampler2D reflection;
    uniform vec4 ripples[8];
    // Cell borders on the surface trace thin, branching fractures in the ice.
    float crack(vec2 p){
      vec2 id=floor(p), f=fract(p);
      float a=7.,b=7.;
      for(int x=-1;x<=1;x++) for(int z=-1;z<=1;z++){
        vec2 i=vec2(float(x),float(z));
        vec2 v=i+.15+.7*texture2D(uNoise,(id+i+.5)/512.).gb-f;
        float d=dot(v,v);
        b=min(b,max(a,d)); a=min(a,d);
      }
      return b-a;
    }
    vec3 cloudbank(vec2 p,float distance){
      vec2 q=p*.043+vec2(.079,.01)*uTime;
      float m=fbm(q);
      float edge=fbm(q*1.68+vec2(.04,.015)*uTime+.75*m);
      float sculpt=smoothstep(.19,.75,m*.52+.48*edge);
      float rim=pow(sat(1.-abs(m-.57)*5.),4.);
      vec3 shade=mix(vec3(.34,.49,.72),cCloudShade,sculpt);
      vec3 col=mix(shade,cCloud,sculpt*.91)+.055*rim;
      col+=vec3(.14,.095,.039)*smoothstep(.54,.76,edge);
      return mix(col,mix(cCloud,cHorizon,.29),smoothstep(86.,393.,distance));
    }
    void main(){
      vec3 eye=cameraPosition-vPos;
      float d=length(eye);
      eye/=max(.001,d);
      vec2 p=vPos.xz;
      float near=1.-smoothstep(32.,133.,d);
      float echo=echoAt(vPos);
      float shadow=occlusion(vPos);
      float contact=exp(-dot(uHero.xz-p,uHero.xz-p)*2.7-max(0.,uHero.y)*1.6);
      if(uSea>1.5&&uSea<2.5) {
        vec3 bank=cloudbank(p,d);
        bank*=1.-.15*shadow-.35*contact;
        gl_FragColor=vec4(bank+.44*cAccent*echo,1.);
        return;
      }
      float ice=step(2.5,uSea);
      float t=uTime;
      vec2 q=vec2(p.x*.33,p.y*1.17);
      vec2 drift=vec2(.29,-.084)*t;
      float a=fbm(q*.22+drift*.36);
      float b=fnoise(q+drift*.77+vec2(.24,a)*1.27);
      float c=fnoise(q*2.4+vec2(-.16*t,a*2.9));
      vec2 wobble=vec2(b-.5,a+c-.99)*mix(1.,.16,ice);
      float wave=0.;
      if(near>.04){
        for(int i=0;i<8;i++){
          vec4 s=ripples[i];
          float age=t-s.z;
          if(age>=0.&&age<2.25){
            vec2 delta=p-s.xy;
            float l=length(delta);
            float gap=l-age*(1.57+.37*s.w);
            float ring=exp(-abs(gap)*4.4)*s.w*(1.-smoothstep(.1,2.25,age));
            wave+=ring*(.51+.49*cos(gap*33.));
            wobble+=ring*delta/max(.2,l)*.82;
          }
        }
      }
      vec4 rp=mirror*vec4(vPos,1.);
      vec2 uv=rp.xy/max(.01,rp.w)*.5+.5;
      uv+=wobble*vec2(.017,.029)*(.35+.65*near);
      vec3 image=texture2D(reflection,clamp(uv,.001,.999)).rgb;
      float fresnel=pow(1.-sat(eye.y),3.);
      vec3 pool=mix(vec3(.026,.244,.307),vec3(.105,.64,.605),sat(a*.82+.28*b));
      pool+=vec3(.12,.3,.22)*max(0.,c-.42)*near;
      if(ice>.5){
        pool=mix(vec3(.033,.077,.219),vec3(.22,.37,.59),a*.7+b*.34);
        if(near>.04){
          float fissure=crack(p*.164+fnoise(p*.63)*.09);
          float vein=(1.-smoothstep(.0,.012,fissure))*.23+exp(-fissure*14.)*.106;
          pool+=vec3(.33,.84,1.)*vein*near;
          pool+=.098*near*(n(p*28.)-.34);
        }
      }
      float amount=.49+.43*fresnel+.09*ice;
      vec3 col=mix(pool,image,amount);
      vec3 N=normalize(vec3(wobble.x*.117,1.,wobble.y*.16));
      float glint=pow(sat(dot(reflect(-eye,N),uSun)),149.);
      col+=cSun*glint*(.23+.56*c)*(1.-ice*.61);
      col+=cLit*smoothstep(.77,.9,c*.65+.35*b)*.36;
      col*=1.-.21*shadow-.3*contact;
      col+=cAccent*(.46*wave+.51*echo);
      col=mix(col,mix(cHaze,cHorizon,.53),smoothstep(124.,570.,d)*.81);
      gl_FragColor=vec4(col,1.);
    }`,
  })
  const lake = mesh(parent, new THREE.PlaneGeometry(2450, 2450), surface, 0, 0, -326)
  lake.rotation.x = -Math.PI / 2
  const facing = vec(),
    up = vec()
  let last = -1,
    cursor = 0
  function update(player, t) {
    const p = player.pos
    const big = player.land > 0.5
    const interval = big ? 0.16 : player.speed > 2 ? 0.19 : 1.2
    if (p.y < 0.24 && t - last > interval) {
      const side = player.left ? -0.127 : 0.127
      ripples[cursor].set(
        p.x + side * Math.cos(player.yaw),
        p.z - side * Math.sin(player.yaw),
        t,
        big ? 1.42 : player.speed > 2 ? 0.94 : 0.42,
      )
      last = t
      cursor = (cursor + 1) % ripples.length
    }
  }
  function reflect(tier) {
    if (u.uSea.value === 2) return
    const viewport = u.uViewport.value
    const scale = Math.min(0.52, (tier > 1 ? 514 : 882) / Math.max(viewport.x, viewport.y))
    reflection.setSize(
      Math.max(1, Math.round(viewport.x * scale)),
      Math.max(1, Math.round(viewport.y * scale)),
    )
    camera.getWorldDirection(facing)
    up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    reflected.position.copy(camera.position)
    reflected.position.y *= -1
    facing.y *= -1
    up.y *= -1
    reflected.up.copy(up).negate()
    reflected.lookAt(facing.add(reflected.position))
    reflected.projectionMatrix.copy(camera.projectionMatrix)
    reflected.updateMatrixWorld()
    mirror.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse)
    lake.visible = false
    renderer.setRenderTarget(reflection)
    renderer.render(scene, reflected)
    renderer.setRenderTarget(null)
    lake.visible = true
  }
  function reset() {
    for (const r of ripples) r.z = -50
    last = -1
  }
  return { update, reflect, reset }
}

export function seas(scene, camera, renderer, u) {
  const root = group(scene)
  root.visible = false
  const biomes = []
  let lake, active
  function show(level) {
    root.visible = level >= 0
    if (active) active.root.visible = false
    if (level < 0) return
    lake ??= horizon(root, scene, camera, renderer, u)
    lake.reset()
    if (!biomes[level]) {
      const zone = group(root)
      const cliffs = coast(zone, u, level)
      const props=group(zone)
      const guide = signs(props, u, level)
      biomes[level] = { root: zone, cliffs, guide, props }
    }
    active = biomes[level]
    active.root.visible = true
    return active.cliffs.blocks
  }
  function update(dt, t, hero, v, finale) {
    lake.update(hero, t)
    active.cliffs(dt, t, hero, v, finale)
    active.props.visible=!!v
    if(v) active.guide(dt, t, hero, v, finale)
  }
  return { show, update, reflect: (tier) => lake.reflect(tier) }
}
