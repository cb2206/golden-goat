import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { G } from '../core/ctx.js';
import { clamp, lerp, damp, smooth } from '../core/util.js';
import { U } from '../world/terrain.js';

class Blur extends Effect {
  constructor() { super('SpeedBlur', `uniform float amt; void mainImage(const in vec4 i,const in vec2 uv,out vec4 o){ if(amt<.002){o=i;return;} vec2 d=(uv-vec2(.5,.52)); float l=dot(d,d); vec4 s=i; for(int k=1;k<7;k++) s+=texture2D(inputBuffer,uv-d*l*amt*float(k)*.16); o=s/7.; }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['amt', new THREE.Uniform(0)]]) }); }
}
class Grade extends Effect {
  constructor() { super('Grade', `uniform float sat,con,vig; uniform vec3 tint,flash; void mainImage(const in vec4 i,const in vec2 uv,out vec4 o){ vec3 c=pow(max(i.rgb,0.),vec3(1./2.2)); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); c=(c-.5)*con+.5; c=mix(c*vec3(.96,.98,1.07),c*vec3(1.05,1.01,.94),smoothstep(.15,.75,l)); c*=tint; vec2 d=uv-.5; c*=1.-vig*smoothstep(.18,.62,dot(d,d)*1.6); c+=flash*(.35+dot(d,d)*1.6); o=vec4(pow(clamp(c,0.,1.),vec3(2.2)),i.a); }`, { uniforms: new Map([['sat', new THREE.Uniform(1.2)], ['con', new THREE.Uniform(1.1)], ['vig', new THREE.Uniform(0.2)], ['tint', new THREE.Uniform(new THREE.Vector3(1, 1, 1))], ['flash', new THREE.Uniform(new THREE.Vector3())]]) }); }
}

export const FX = { blur: 0, flash: new THREE.Vector3(), stormTarget: 0, storm: 0, lightning: 0, tod: 9.5, todSpeed: 24 / 900, scale: 1, quality: 'high' };
let composer, blur, grade, ao, sun, hemi, sky, pmrem, envScene, envT = 0, envRT, smaaPass;

// Snow settles on every upward-facing surface. The amount travels in the integer part of the fog density (n/32),
// so all built-in materials get it without extra uniforms.
const SC = THREE.ShaderChunk; SC.fog_pars_fragment = SC.fog_pars_fragment.replace('uniform float fogDensity;', 'uniform float fogDensity;\n#define FOG_I floor(fogDensity)\n#define SNOW_K (FOG_I<32.5?FOG_I/32.:0.)\n#define WET_K (FOG_I>32.5?(FOG_I-32.)/32.:0.)'); SC.fog_fragment = SC.fog_fragment.replace(/fogDensity/g, 'fract(fogDensity)');
SC.lights_physical_fragment = `#ifdef GRIT
 { vec3 gw=cameraPosition-vViewPosition*mat3(viewMatrix); vec3 gn=inverseTransformDirection(normal,viewMatrix); vec3 ga=abs(gn); vec2 gp=ga.y>.6?gw.xz:(ga.x>ga.z?gw.zy:gw.xy); float gd=length(vViewPosition), gk=smoothstep(70.,6.,gd);
   #ifndef LOWG
   if(gk>.01){ float e=.012+gd*.0012; float a=gfb(gp),b=gfb(gp+vec2(e,0.)),c=gfb(gp+vec2(0.,e)); diffuseColor.rgb*=1.+(a-.5)*.42*gk; roughnessFactor=clamp(roughnessFactor+(a-.5)*.35*gk,.04,1.); vec2 gg=vec2(a-b,a-c)/e*.016*gk*GRIT; vec3 gt=ga.y>.6?vec3(gg.x,0.,gg.y):(ga.x>ga.z?vec3(0.,gg.y,gg.x):vec3(gg.x,gg.y,0.)); normal=normalize(normal+(viewMatrix*vec4(gt,0.)).xyz); }
   #endif
   #if defined(USE_FOG) && defined(FOG_EXP2)
   if(WET_K>0.&&gn.y>.55){ float wp=smoothstep(.62-.34*WET_K,.7-.3*WET_K,gvn(gw.xz*.21)*.65+gvn(gw.xz*.83)*.35); diffuseColor.rgb*=1.-WET_K*(.3+.25*wp); roughnessFactor=mix(roughnessFactor,mix(.42,.03,wp),WET_K); normal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,wp*WET_K)); }
   #endif
 }
#endif
#if defined(USE_FOG) && defined(FOG_EXP2)
 if(SNOW_K>0.){ float sy=inverseTransformDirection(normal,viewMatrix).y; float sk=smoothstep(.45,.8,sy)*smoothstep(0.,.6,SNOW_K*1.6-(1.-sy)*.6)*step(metalnessFactor,.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.92,.98),sk*.9); }
#endif
` + SC.lights_physical_fragment;
SC.common += `
#ifdef GRIT
float gh1(vec2 p){p=mod(p,289.);p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float gvn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh1(i),gh1(i+vec2(1,0)),f.x),mix(gh1(i+vec2(0,1)),gh1(i+vec2(1,1)),f.x),f.y);} float gfb(vec2 p){return gvn(p*2.3)*.4+gvn(p*9.)*.34+gvn(p*31.)*.26;}
#endif
`;
// Sun shafts, glowing haze around the sun, drifting cloud shadows and valley mist, all from the depth buffer.
const inv = new THREE.Matrix4(), sunP = new THREE.Vector3();
class Atmos extends Effect {
  constructor() { super('Atmos', `uniform mat4 iVP; uniform vec3 cp,sunDir,sunCol,hor; uniform vec2 sp; uniform float ray,time,cloudK,mist,day,asp;
    float ah(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float an(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ah(i),ah(i+vec2(1,0)),f.x),mix(ah(i+vec2(0,1)),ah(i+vec2(1,1)),f.x),f.y);}
    void mainImage(const in vec4 i,const in vec2 uv,const in float depth,out vec4 o){ vec4 w=iVP*vec4(uv*2.-1.,depth*2.-1.,1.); vec3 P=w.xyz/w.w, V=P-cp; float d=length(V); V/=d; vec3 c=i.rgb; float s=max(dot(V,sunDir),0.); bool sk=depth>=.99999;
      if(!sk){ vec2 q=P.xz-sunDir.xz*(P.y/max(sunDir.y,.15)); q=q*.0062+time*vec2(.006,.004); float cl=smoothstep(.5,.72,an(q)*.65+an(q*2.3+7.)*.35); c*=1.-cl*.36*cloudK*day*smoothstep(20.,90.,d+30.);
        float f=1.-exp(-d*.0021); c=mix(c,hor*.55+sunCol*.42,f*pow(s,5.)*.5*day); float m=(1.-exp(-d*.006))*exp(-max(P.y-1.,0.)*.11)*mist; c=mix(c,hor*1.02,clamp(m,0.,.6)); }
      if(ray>.003){ vec2 dl=(sp-uv); float L=length(dl*vec2(asp,1.)); vec2 st=dl/14.*min(1.,.75/max(L,.001)); float a=0.,g=1.,jt=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); vec2 u=uv+st*jt; for(int k=0;k<14;k++){ a+=step(.99999,readDepth(u))*g*smoothstep(.62,.0,length((sp-u)*vec2(asp,1.))); g*=.94; u+=st; } c+=sunCol*(a/14.)*ray*.5; }
      o=vec4(c,i.a); }`, { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.NORMAL, uniforms: new Map([['iVP', new THREE.Uniform(inv)], ['cp', new THREE.Uniform(new THREE.Vector3())], ['sunDir', U.sunDir], ['sunCol', U.sunCol], ['hor', U.horizon], ['sp', new THREE.Uniform(new THREE.Vector2())], ['ray', new THREE.Uniform(0)], ['time', U.time], ['cloudK', new THREE.Uniform(1)], ['mist', new THREE.Uniform(0)], ['day', new THREE.Uniform(1)], ['asp', new THREE.Uniform(1)]]) }); }
  tick(cam) {
    const u = (k) => this.uniforms.get(k), n = U.night.value; inv.copy(cam.projectionMatrixInverse).premultiply(cam.matrixWorld); u('cp').value.copy(cam.position); u('asp').value = cam.aspect; sunP.copy(cam.position).addScaledVector(U.sunDir.value, 1000).project(cam); const front = sunP.z < 1, e = Math.max(Math.abs(sunP.x), Math.abs(sunP.y)); u('sp').value.set(sunP.x * 0.5 + 0.5, sunP.y * 0.5 + 0.5);
    u('ray').value = front ? smooth(1.7, 0.9, e) * (1 - U.cloud.value * 0.8) * (1 - FX.storm) * (1 - n) * 0.62 : 0; u('day').value = (1 - n) * (1 - FX.storm); u('cloudK').value = 1 - U.cloud.value; u('mist').value = 0.05 + 0.5 * smooth(9, 6, FX.tod) * (1 - n) + 0.25 * n + 0.3 * U.fog.value;
  }
}
let atmos, shF = false;
export function initRenderer(canvas) {
  if (G.lowFx) SC.common = '#define LOWG\n' + SC.common;
  const r = (G.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.toneMappingExposure = 1.35; r.info.autoReset = false;
  const s = (G.scene = new THREE.Scene()); s.fog = new THREE.FogExp2(0xbfdcf5, 0.0022);
  const cam = (G.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2600));
  sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; const ms = G.lowFx ? 1536 : 3072, SR = (G.shadowR = G.lowFx ? 85 : 105); sun.shadow.mapSize.set(ms, ms); const c = sun.shadow.camera; c.left = c.bottom = -SR; c.right = c.top = SR; c.near = 10; c.far = 520; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; s.add(sun, sun.target); G.sun = sun;
  hemi = new THREE.HemisphereLight(0xcfe6ff, 0x8a7a55, 0.5); s.add(hemi);
  sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform float time,night,storm,cloud,fog,bow; uniform vec3 sunDir,sunCol,sky,horizon; varying vec3 d;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<${G.lowFx ? 4 : 7};i++){s+=a*n(p);p=mat2(1.63,1.21,-1.21,1.63)*p+3.1;a*=.52;}return s;}
      void main(){ vec3 D=normalize(d); float y=max(D.y,0.); vec3 c=mix(horizon,sky,pow(smoothstep(0.,.75,y),.55)); float s=max(dot(D,sunDir),0.);
        c+=sunCol*(pow(s,6.)*.10+pow(s,60.)*.3); c+=sunCol*smoothstep(.9994,.9998,s)*14.*(1.-max(storm,smoothstep(.2,.7,cloud)));
        if(bow>.01&&D.y>0.){ float an=acos(clamp(dot(D,normalize(vec3(-sunDir.x,-.12,-sunDir.z))),-1.,1.)); float u=(an-.66)/.1; if(u>0.&&u<1.) c+=bow*(1.-night)*.3*sin(u*3.1416)*clamp(vec3(1.6-abs(u-.95)*4.,1.4-abs(u-.55)*4.,1.6-abs(u-.12)*4.),0.,1.); }
        if(night>.05){ vec2 q=D.xz/(D.y+.35)*70.; float st=h(floor(q)); vec2 f=fract(q)-.5; c+=night*smoothstep(.985,1.,st)*smoothstep(.22,.0,length(f))*(.6+.4*sin(time*3.+st*900.))*y*2.2; vec3 M=normalize(vec3(-sunDir.x,abs(sunDir.y)+.25,-sunDir.z)); float m=dot(D,M); c+=night*(smoothstep(.9988,.9991,m)*vec3(1.4,1.45,1.6)+pow(max(m,0.),90.)*.18); }
        if(D.y>.015){ vec2 p=D.xz/(D.y+.09)*.85; float t=time*.006; vec2 wq=vec2(n(p*1.7+t),n(p*1.7-t+9.))*.35; float k=fb(p+t+wq), k2=fb(p+t+wq+sunDir.xz*.13); float cov=mix(mix(.5,.14,cloud),.3,storm); float a=smoothstep(cov,cov+.17,k)*smoothstep(.015,.16,D.y); float thin=1.-smoothstep(cov+.05,cov+.3,k); vec3 lit=mix(horizon*1.05+.12*sunCol,vec3(1.)*mix(1.,.12,night)*.9+sunCol*.12,clamp((k-k2)*5.5+.66,0.,1.)); lit+=sunCol*thin*pow(s,10.)*1.3; lit*=mix(.86,1.08,thin); lit=mix(lit,horizon*mix(.78,1.12,k),cloud*.85); lit=mix(lit,vec3(.10,.03,.05),storm*.8); c=mix(c,lit,a*.88); }
        c=mix(c,horizon,fog*(1.-smoothstep(.15,.9,y)*.5));
        gl_FragColor=vec4(c,1.); }`,
  })); sky.frustumCulled = false; sky.renderOrder = -1; s.add(sky);
  pmrem = new THREE.PMREMGenerator(r); envScene = new THREE.Scene(); envScene.add(sky.clone());
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(1500, 32), (G.envGround = new THREE.MeshBasicMaterial({ color: 0x5a6a45 }))); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -40; envScene.add(gnd);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28, h = 80 + ((i * 37) % 5) * 45, b = new THREE.Mesh(new THREE.BoxGeometry(110, h, 110), G.envGround); b.position.set(Math.cos(a) * 520, h / 2 - 40, Math.sin(a) * 520); envScene.add(b); }
  composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 }); composer.addPass(new RenderPass(s, cam));
  if (!G.lowFx) { ao = new N8AOPostPass(s, cam, innerWidth, innerHeight); Object.assign(ao.configuration, { aoRadius: 2.2, distanceFalloff: 1, intensity: 2.6, gammaCorrection: false, halfRes: true, depthAwareUpsampling: true }); ao.setQualityMode("Medium"); composer.addPass(ao); FX.ao = ao; }
  blur = new Blur(); grade = new Grade(); if (!G.lowFx) atmos = new Atmos();
  if (atmos) { G.atmos = new EffectPass(cam, atmos); composer.addPass(G.atmos); }
  composer.addPass(new EffectPass(cam, blur, new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: 0.25, intensity: 0.75, radius: 0.72 }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), grade));
  smaaPass = new EffectPass(cam, new SMAAEffect()); composer.addPass(smaaPass);
  resize(); addEventListener('resize', resize);
}
export function resize() {
  const pr = Math.min(devicePixelRatio, G.lowFx ? 1.25 : 1.3) * FX.scale; G.renderer.setPixelRatio(pr); G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); composer.setSize(innerWidth, innerHeight);
}
export function setQuality(q) { FX.quality = q; if (ao) ao.enabled = q !== 'low'; if (G.atmos) G.atmos.enabled = q !== 'low'; smaaPass.enabled = true; FX.scale = q === 'low' ? 0.7 : 1; resize(); }

// key: hour, sky, horizon, sun colour, sun power, ambient
const K = [[0, 0x050a20, 0x16264a, 0x9db8ff, 0.5, 0.5], [5, 0x101c44, 0x4a4368, 0xffa070, 0.4, 0.5], [6.3, 0x4a78c0, 0xffb58a, 0xffb070, 2.0, 0.7], [8.5, 0x2f7fe0, 0xc4e2fb, 0xffe7c0, 3.6, 1], [13, 0x1f74e6, 0xbfe0fb, 0xfff4e0, 4.0, 1], [16.5, 0x3079d8, 0xf6dcb4, 0xffdba0, 3.8, 1], [18.6, 0x3f5fae, 0xff9a5c, 0xff9c50, 2.8, 0.8], [19.8, 0x1c2560, 0xb0527a, 0xff7a50, 0.7, 0.6], [21, 0x070d2a, 0x1c2c56, 0x9db8ff, 0.5, 0.5], [24, 0x050a20, 0x16264a, 0x9db8ff, 0.5, 0.5]];
const ca = new THREE.Color(), cb = new THREE.Color(), v = new THREE.Vector3(), red = new THREE.Color(0x2a0a18), redH = new THREE.Color(0x8c2c2a), zomS = new THREE.Color(0x12301c), zomH = new THREE.Color(0x6f9a3c), _sd = new THREE.Vector3();
export function updateSky(dt) {
  FX.tod = (FX.tod + (FX.hold ? 0 : dt * FX.todSpeed)) % 24; FX.storm = damp(FX.storm, FX.stormTarget, 0.8, dt); const t = FX.tod; let i = 0; while (K[i + 1][0] <= t) i++; const a = K[i], b = K[i + 1], f = (t - a[0]) / (b[0] - a[0]);
  const mix = (n, out) => out.copy(ca.set(a[n])).lerp(cb.set(b[n]), f);
  mix(1, U.sky.value); mix(2, U.horizon.value); mix(3, U.sunCol.value); const cl = U.cloud.value, hz = U.horizon.value, L = hz.r * 0.3 + hz.g * 0.59 + hz.b * 0.11; U.sky.value.lerp(ca.setRGB(L * 0.5, L * 0.56, L * 0.66), cl * 0.9); hz.lerp(ca.setRGB(L * 0.72, L * 0.78, L * 0.86), cl * 0.85); U.sunCol.value.multiplyScalar(1 - cl * 0.72); U.sky.value.lerp(red, FX.storm * 0.85); hz.lerp(redH, FX.storm * 0.8); const zo = (FX.zom = damp(FX.zom || 0, FX.zomT || 0, 0.9, dt)) * (0.55 + 0.45 * (1 - U.night.value)); if (zo > 0.002) { U.sky.value.lerp(zomS, zo * 0.8); hz.lerp(zomH, zo * 0.72); U.sunCol.value.lerp(ca.set(0xc9ff8a), zo * 0.45).multiplyScalar(1 - zo * 0.35); }
  const isNight = t < 5.4 || t > 20.2, ang = ((t - 6) / 13.4) * Math.PI; // sunrise 6, sunset 19.4
  if (isNight) U.sunDir.value.set(-0.45, 0.72, 0.4).normalize(); else U.sunDir.value.set(Math.cos(ang) * 0.9, Math.max(0.07, Math.sin(ang) * 0.85 + 0.06), 0.42).normalize();
  U.night.value = 1 - smooth(5.3, 6.8, t) + smooth(18.6, 20.4, t); U.storm.value = FX.storm; const p = lerp(a[4], b[4], f) * (1 - FX.storm * 0.45) * (1 - cl * 0.5) * (1 - (FX.zom || 0) * 0.35);
  FX.lightning = Math.max(0, FX.lightning - dt * 3.5); if (FX.storm > 0.5 && Math.random() < dt * 0.16) { FX.lightning = 1; G.emit('thunder'); }
  sun.color.copy(U.sunCol.value).lerp(ca.set(0xff8a70), FX.storm * 0.5); sun.intensity = p + FX.lightning * 5; hemi.intensity = lerp(a[5], b[5], f) * 1.0 + U.night.value * 0.3 + FX.lightning * 2; hemi.intensity *= 1 - cl * 0.22; hemi.color.copy(U.sky.value).lerp(ca.set(0xfff2e0), 0.8 - U.night.value * 0.45);
  G.scene.fog.color.copy(U.horizon.value); U.fogD.value = 0.00105 + (FX.zom || 0) * 0.0032 + FX.storm * 0.0012 + U.fog.value * 0.0125 * (1 - FX.storm * 0.8); G.scene.fog.density = U.fogD.value + (U.snow.value > 0.02 ? Math.round(U.snow.value * 32) : (G.wet || 0) > 0.03 ? 32 + Math.max(1, Math.round(G.wet * 32)) : 0);
  G.envGround.color.set(0x5d6b48).multiplyScalar(lerp(1, 0.12, U.night.value)); 
  if ((envT -= dt) <= 0) { envT = 6; const old = envRT; envRT = pmrem.fromScene(envScene, 0, 1, 3000); G.scene.environment = envRT.texture; G.scene.environmentIntensity = lerp(0.45, 0.85, U.night.value); old?.dispose(); }
}
export const forceEnv = () => { envT = 0; };
export function shadowFollow(pos) { // texel-snapped
  const sz = (2 * G.shadowR) / sun.shadow.mapSize.x; sun.target.position.copy(pos); sun.position.copy(pos).addScaledVector(U.sunDir.value, 260); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  sun.shadow.camera.position.copy(sun.position); sun.shadow.camera.lookAt(sun.target.position); sun.shadow.camera.updateMatrixWorld(); v.copy(pos).applyMatrix4(sun.shadow.camera.matrixWorldInverse.copy(sun.shadow.camera.matrixWorld).invert());
  _sd.set(v.x - Math.round(v.x / sz) * sz, v.y - Math.round(v.y / sz) * sz, 0);
  // snap against world origin instead of the moving target
  const o = new THREE.Vector3(0, 0, 0).applyMatrix4(sun.shadow.camera.matrixWorldInverse); const dx = o.x - Math.round(o.x / sz) * sz, dy = o.y - Math.round(o.y / sz) * sz;
  const off = new THREE.Vector3(dx, dy, 0).applyQuaternion(sun.shadow.camera.quaternion); sun.position.add(off); sun.target.position.add(off); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
}
let slow = 0, fast = 0;
export function render(dt) {
  sky.position.copy(G.camera.position); blur.uniforms.get('amt').value = damp(blur.uniforms.get('amt').value, FX.blur, 8, dt || 0.016); FX.flash.multiplyScalar(Math.exp(-6 * dt)); grade.uniforms.get('flash').value.copy(FX.flash);
  U.time.value = G.time; atmos?.tick(G.camera); { const sm = G.renderer.shadowMap; sm.autoUpdate = false; sm.needsUpdate = (shF = !shF); } G.renderer.info.reset(); composer.render(dt || 0.016);
}
export function adapt(rawDt) { // adaptive resolution
  if (rawDt > 0.2) return; if (rawDt > 1 / 48) { slow += rawDt; fast = 0; } else { slow = Math.max(0, slow - rawDt * 0.5); fast += rawDt; }
  if (slow > 1.5 && FX.scale > 0.55) { FX.scale = Math.max(0.55, FX.scale - 0.12); slow = 0; resize(); } else if (fast > 14 && FX.scale < 1 && FX.quality !== 'low') { FX.scale = Math.min(1, FX.scale + 0.08); fast = 0; resize(); }
}
export const flash = (r, g, b, a = 1) => FX.flash.set(r * a, g * a, b * a);
export const setSat = (s) => { grade.uniforms.get('sat').value = s; };
void clamp; void BlendFunction;
