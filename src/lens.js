import * as THREE from 'three'
import { vec, uniform, clamp } from './math.js'

// A small, downsampled light buffer. Both scattered light and bloom are
// taken from visible pixels, so passing behind masonry occludes the sun.
export function lens(renderer, camera, scene, u) {
  const target = (depthBuffer = false) =>
    new THREE.WebGLRenderTarget(1, 1, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer,
      generateMipmaps: false,
    })
  const screen = target(true)
  const bright = target(),
    wide = target(),
    soft = target()
  const plane = new THREE.PlaneGeometry(2, 2)
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const pass = new THREE.Scene()
  const square = new THREE.Mesh(plane)
  square.frustumCulled = false
  pass.add(square)
  const uv = uniform(new THREE.Vector2()),
    sun = uniform(vec())
  const base = {
    sceneColor: uniform(screen.texture),
    uTexel: uv,
    solar: sun,
    uTime: u.uTime,
    uNight: u.uNight,
  }
  function phase(fragment, uniforms = {}) {
    return new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: { ...base, ...uniforms },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D sceneColor;
        uniform vec2 uTexel;
        uniform vec3 solar;
        uniform float uTime,uNight;
        vec3 sample4(sampler2D inputTex,vec2 uv,vec2 d){
          return .25*(texture2D(inputTex,uv+d).rgb+texture2D(inputTex,uv-d).rgb+
            texture2D(inputTex,uv+vec2(d.x,-d.y)).rgb+texture2D(inputTex,uv+vec2(-d.x,d.y)).rgb);
        }
        ${fragment}`,
    })
  }
  const isolate = phase(`
    void main(){
      vec3 c=sample4(sceneColor,vUv,uTexel);
      float luma=dot(c,vec3(.27,.61,.12));
      float high=smoothstep(.59,.97,luma);
      vec2 s=(vUv-solar.xy)*vec2(uTexel.y/uTexel.x,1.);
      float disc=solar.z*(1.-smoothstep(.047,.088,length(s)));
      gl_FragColor=vec4(c*high,disc*smoothstep(.68,.93,luma));
    }`)
  const spread = phase(
    `
    uniform sampler2D source;
    void main(){
      vec3 c=sample4(source,vUv,uTexel*4.1);
      c+=sample4(source,vUv,uTexel*9.8);
      c+=sample4(source,vUv,uTexel*vec2(13.,2.7));
      c+=sample4(source,vUv,uTexel*vec2(2.7,13.));
      gl_FragColor=vec4(c*.25,1.);
    }`,
    { source: uniform(bright.texture) },
  )
  const scatter = phase(
    `
    uniform sampler2D source,sunMask;
    void main(){
      vec3 c=sample4(source,vUv,uTexel*9.9);
      c+=sample4(source,vUv,uTexel*19.4);
      c+=sample4(source,vUv,uTexel*vec2(25.,4.5));
      c+=sample4(source,vUv,uTexel*vec2(4.5,25.));
      float sum=0.;
      if(solar.z>.001){
        vec2 dir=(solar.xy-vUv)*.056;
        vec2 uv=vUv;
        for(int j=0;j<16;j++){
          uv+=dir;
          sum+=texture2D(sunMask,uv).a*(1.-float(j)*.031);
        }
      }
      gl_FragColor=vec4(c*.25,sum*.084);
    }`,
    { source: uniform(wide.texture), sunMask: uniform(bright.texture) },
  )
  const finish = phase(
    `
    uniform sampler2D local,farGlow;
    float noise(vec2 seed){
      vec3 n=fract(seed.xyx*vec3(.1031,.1030,.0973));
      n+=dot(n,n.yzx+33.33);
      return fract((n.x+n.y)*n.z);
    }
    void main(){
      vec3 c=texture2D(sceneColor,vUv).rgb;
      vec3 small=texture2D(local,vUv).rgb;
      vec4 mist=texture2D(farGlow,vUv);
      float grain=noise(gl_FragCoord.xy+floor(uTime*19.)*.763)-.5;
      vec2 d=(vUv-.5)*vec2(uTexel.y/uTexel.x,1.);
      vec2 point=(solar.xy-.5)*vec2(uTexel.y/uTexel.x,1.);
      float angle=length(point-d);
      float luma=dot(c,vec3(.24,.66,.10));
      vec3 bloom=small*.24+mist.rgb*.36;
      c+=bloom*(1.-c)*vec3(1.,.838,.68);
      c+=vec3(.99,.573,.225)*mist.a*solar.z*.20;
      float facing=solar.z*(1.-smoothstep(.34,.97,length(point)))*(1.-uNight*.93);
      if(facing>.0){
        float halo=exp(-6.27*angle);
        vec2 gl=d+point*.51;
        vec2 arc=d+point*1.34;
        float caustic=exp(-68.*abs(length(arc)-.11))*.011;
        caustic+=.037*(1.-smoothstep(.03,.058,length(gl)));
        caustic+=.037*exp(-31.*length(d+point*.89));
        caustic+=.082*exp(-177.*length(d+point*.68));
        c+=facing*caustic*vec3(.8,.65,.28);
        c+=halo*facing*vec3(.093,.047,.019);
      }
      float top=smoothstep(.55,1.,vUv.y);
      c.r-=.027*top*(1.-uNight);
      c.b+=.017*top;
      vec3 contrast=c*c*(3.-2.*c);
      c=mix(c,contrast,.187-.095*uNight);
      c+=vec3(.007,.008,.027)*(1.-smoothstep(.21,.68,luma));
      c+=vec3(.018,-.003,-.015)*smoothstep(.33,.81,luma);
      c+=grain*.021;
      gl_FragColor=vec4(c,1.);
    }`,
    { local: uniform(wide.texture), farGlow: uniform(soft.texture) },
  )
  const proj = vec(),
    forward = vec()
  const api = {
    active: true,
    resize(w, h, samples) {
      screen.samples = samples
      screen.setSize(w, h)
      bright.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
      wide.setSize(Math.ceil(w / 6), Math.ceil(h / 6))
      soft.setSize(Math.ceil(w / 8), Math.ceil(h / 8))
      uv.value.set(1 / w, 1 / h)
    },
    draw() {
      if (!api.active) {
        renderer.setRenderTarget(null)
        renderer.render(scene, camera)
        return
      }
      camera.getWorldDirection(forward)
      const ray = u.uSun.value
      const facing = ray.dot(forward)
      proj.copy(camera.position).addScaledVector(ray, 900).project(camera)
      sun.value.set(
        proj.x * 0.5 + 0.5,
        proj.y * 0.5 + 0.5,
        clamp((facing - 0.35) * 4) *
          clamp((1.21 - Math.abs(proj.x)) * 4) *
          clamp((1.21 - Math.abs(proj.y)) * 4),
      )
      renderer.setRenderTarget(screen)
      renderer.render(scene, camera)
      for (const [m, out] of [
        [isolate, bright],
        [spread, wide],
        [scatter, soft],
        [finish, null],
      ]) {
        renderer.setRenderTarget(out)
        square.material = m
        renderer.render(pass, ortho)
      }
    },
  }
  return api
}
