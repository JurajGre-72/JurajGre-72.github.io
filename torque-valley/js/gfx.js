'use strict';
/* Renderer, sky, weather, post-processing. */
const Q = { low: { dpr: 1, post: false, shadow: 1024, view: 750, trees: .45, rain: 500 }, med: { dpr: 1.15, post: true, shadow: 1024, view: 1200, trees: .75, rain: 1100 }, high: { dpr: 1.5, post: true, shadow: 2048, view: 1700, trees: 1, rain: 2000 }, ultra: { dpr: 2, post: true, shadow: 4096, view: 2400, trees: 1, rain: 3200 } };
const gfx = { q: Q.med, qn: 'med', blur: 1, scale: 1 };
const renderer = new T.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.info.autoReset = false;
const scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 1, .35, 9000), sun = new T.DirectionalLight(0xffffff, 3), hemi = new T.HemisphereLight(0xffffff, 0x555555, .2);
sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 500 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; scene.add(sun, sun.target, hemi); scene.fog = new T.FogExp2(0xffffff, .0004);
const head = new T.SpotLight(0xfff0d8, 0, 130, .52, 1, 1.2); scene.add(head, head.target);
/* Values shared by every material that reacts to weather and time */
const U = { uWet: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uDetail: { value: null }, uDetailN: { value: null }, uAsph: { value: null }, uGrass: { value: null } };
const wx = { tod: 15, kind: 'clear', cloud: .25, rain: 0, fog: 0, storm: 0, wet: 0, snow: 0, flash: 0, timer: 100, dynamic: true, flow: true };
const WX = { clear: { cloud: .22, rain: 0, fog: 0, storm: 0 }, cloudy: { cloud: .72, rain: 0, fog: .1, storm: 0 }, rain: { cloud: .92, rain: .65, fog: .3, storm: 0 }, storm: { cloud: 1, rain: 1, fog: .45, storm: 1 }, fog: { cloud: .8, rain: 0, fog: 1, storm: 0 } };
const skyU = { uSun: { value: new T.Vector3(0, 1, 0) }, uZen: { value: new T.Color() }, uHor: { value: new T.Color() }, uSunC: { value: new T.Color() }, uCloud: { value: .3 }, uTime: U.uTime, uNight: U.uNight, uFlash: { value: 0 }, uGround: { value: new T.Color(.1, .1, .09) } };
const skyMat = new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 vD; uniform vec3 uSun,uZen,uHor,uSunC,uGround; uniform float uCloud,uTime,uNight,uFlash;
  float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
  void main(){ vec3 d = normalize(vD); float up = max(d.y,0.), sd = max(dot(d,uSun),0.);
    vec3 c = mix(uHor,uZen,1.-pow(1.-up,3.2)); float clearS = 1.-smoothstep(.55,.95,uCloud);
    c += uSunC*(pow(sd,6.)*.10+pow(sd,60.)*.35)*(.3+.7*clearS);
    if(uNight>.01){ vec2 q = d.xz/(up+.25)*90.; float s = step(.9965,h(floor(q)))*smoothstep(.5,.1,length(fract(q)-.5)); c += s*uNight*clearS*.5*smoothstep(.02,.2,up); }
    if(d.y>0.){ vec2 p = d.xz/(d.y+.09)*.9+uTime*.0035; float f = fb(p*1.3+fb(p*2.1)*.6), cov = 1.05-uCloud*.85, a = smoothstep(cov-.18,cov+.22,f+.18), l = fb((p+uSun.xz*.12)*1.3+fb(p*2.1)*.6);
      float th = clamp(f-l,-.3,.3); vec3 lit = uHor*.62+uZen*.25+uSunC*(.22+th*.9)*(1.-uCloud*.72)+uSunC*pow(sd,8.)*.3*(1.-a*.7); lit *= mix(1.,.62,uCloud*smoothstep(.35,.85,f)); c = mix(c,lit,a*smoothstep(0.,.16,d.y)); }
    c += uSunC*smoothstep(.99965,.99985,dot(d,uSun))*18.*clearS + uSunC*pow(sd,900.)*3.*clearS;
    c = mix(c,uGround,smoothstep(.0,-.12,d.y)); c += uFlash*vec3(.7,.8,1.); gl_FragColor = vec4(c,1.);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }` });
const sky = new T.Mesh(new T.SphereGeometry(1, 32, 24), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
const pm = new T.PMREMGenerator(renderer), envScene = new T.Scene(), envSky = new T.Mesh(sky.geometry, skyMat); envScene.add(envSky);
/* Paint only looks like paint when it has something to mirror: a ragged treeline and dark ground round the car */
const envRing = (() => { const p = [], ix = [], n = 180, r = rng(12); for (let i = 0; i <= n; i++) { const a = i / n * TAU, h = i === n ? p[4] : .12 + .3 * Math.abs(Math.sin(a * 3 + 1)) * r() + .22 * r(); p.push(Math.cos(a) * 5, -3, Math.sin(a) * 5, Math.cos(a) * 5, h, Math.sin(a) * 5); if (i < n) { const b = i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide, fog: false })); m.frustumCulled = false; envScene.add(m); return m; })(); let envRT = null, envKey = '';
function refreshEnv(force) {
  const k = [Math.round(wx.tod * 5), Math.round(wx.cloud * 5)].join(); if (!force && k === envKey) return; envKey = k;
  const f = skyU.uFlash.value, tm = renderer.toneMapping, oe = renderer.outputEncoding; skyU.uFlash.value = 0; renderer.toneMapping = T.NoToneMapping; envRing.material.color.copy(skyU.uHor.value).multiplyScalar(.13); const n = pm.fromScene(envScene, .004, .1, 10); renderer.toneMapping = tm; renderer.outputEncoding = oe; skyU.uFlash.value = f; if (envRT) envRT.dispose(); envRT = n; scene.environment = n.texture;
}
const c1 = new T.Color(), c2 = new T.Color(), v1 = new T.Vector3(), v2 = new T.Vector3();
let exposure = 1;
function updateSky() {
  const a = (wx.tod - 6) / 12 * Math.PI, el = Math.sin(a) * .93, sd = skyU.uSun.value.set(Math.cos(a), el, .42).normalize(), day = smooth(-.06, .32, el), dusk = Math.exp(-(((el - .02) / .15) ** 2)), night = 1 - smooth(-.2, -.02, el), cl = wx.cloud, gr = smooth(.45, 1, cl); U.uNight.value = 1 - smooth(-.05, .1, el - gr * .06);
  const Z = skyU.uZen.value.setRGB(.008, .013, .032).lerp(c1.setRGB(.11, .235, .5), day), H = skyU.uHor.value.setRGB(.026, .034, .056).lerp(c1.setRGB(.5, .68, .92), day); H.r += dusk * .6 * (1 - gr * .75); H.g += dusk * .3 * (1 - gr * .75); H.b += dusk * .1; Z.r += dusk * .05; Z.b += dusk * .06;
  const g = (.012 + day * .34) * (1 - .32 * smooth(.85, 1, cl)); Z.lerp(c1.setRGB(g * .8, g * .87, g), gr * .9); H.lerp(c1.setRGB(g * 1.2, g * 1.27, g * 1.36), gr * .85);
  const S = skyU.uSunC.value; if (night > .5) { S.setRGB(.05, .07, .12); sd.set(-.45, .55, .6).normalize(); } else S.setRGB(1, lerp(.42, .93, smooth(0, .4, el)), lerp(.12, .82, smooth(0, .5, el))).multiplyScalar(smooth(-.05, .12, el));
  sun.color.copy(S); sun.intensity = 3.6 * (1 - gr * .9); skyU.uCloud.value = cl; skyU.uGround.value.copy(H).multiplyScalar(.28); hemi.color.copy(Z).lerp(H, .5); hemi.groundColor.copy(H).multiplyScalar(.3); hemi.intensity = .75 + U.uNight.value * .5;
  scene.fog.color.copy(H).lerp(c1.copy(Z), .12); scene.fog.density = lerp(.00026, .00075, wx.rain) + wx.fog * wx.fog * .0048 + wx.snow * .0008; exposure = lerp(.92, 2, U.uNight.value) * lerp(1, .68, (wx.snowB || 0) * day) * lerp(1, 1.25, gr * day);
}
/* Weather drifts between states; the biome decides whether it falls as rain or snow. */
function updateWeather(dt, x, z) {
  const w = biome(x, z), snowy = wx.snowB = w[1], coast = w[3], mud = w[2];
  if (wx.flow) { wx.tod = (wx.tod + dt / 60 * (wx.tod > 20 || wx.tod < 5 ? 1.7 : .95)) % 24; }
  if (wx.dynamic && (wx.timer -= dt) < 0) { const r = Math.random(); wx.kind = r < .38 ? 'clear' : r < .6 ? 'cloudy' : r < .8 ? 'rain' : r < .91 ? 'storm' : 'fog'; wx.timer = 70 + Math.random() * 110; if (typeof toast === 'function') toast({ clear: 'The sky is clearing', cloudy: 'Clouds are moving in', rain: snowy > .5 ? 'Snow is on the way' : 'Rain is on the way', storm: snowy > .5 ? 'Blizzard warning' : 'Storm warning', fog: 'Fog is settling in the valley' }[wx.kind]); }
  const t = WX[wx.kind], wetB = Math.max(coast, mud * .55), dry = w[4], tr = t.rain * (1 - dry * .85), k = .12;
  const rain = Math.max(tr, wetB * .6), cl = Math.max(t.cloud * (1 - dry * .45), wetB * .9, snowy * .6);
  wx.cloud = damp(wx.cloud, cl, k, dt); const p = damp(wx.rain + wx.snow, Math.max(rain, snowy * .45), .2, dt), sn = smooth(.35, .65, snowy); wx.rain = p * (1 - sn); wx.snow = p * sn; wx.fog = damp(wx.fog, Math.max(t.fog * (1 - dry * .6), wetB * .3), k, dt); wx.storm = damp(wx.storm, t.storm * (1 - dry), k, dt);
  wx.wet = damp(wx.wet, wx.rain > .08 ? clamp(wx.rain * 1.6, 0, 1) : 0, wx.rain > .08 ? .12 : .02, dt); U.uWet.value = wx.wet;
  if (wx.storm > .6 && Math.random() < dt * .09) { wx.flash = 1; if (typeof sfx !== 'undefined') setTimeout(() => sfx.thunder(), 500 + Math.random() * 2200); } wx.flash = Math.max(0, wx.flash - dt * 4); skyU.uFlash.value = wx.flash * (Math.random() < .7 ? 1 : .2) * .9;
}
function setWeather(kind, tod, snap, x = 0, z = 0) { if (kind) wx.kind = kind; if (tod != null) wx.tod = tod; wx.timer = 150; if (snap) { const w = biome(x, z); wx.snowB = w[1]; const t = WX[wx.kind], wet = Math.max(w[3], w[2] * .55); wx.cloud = Math.max(t.cloud * (1 - w[4] * .45), wet * .9, w[1] * .6); const p = Math.max(t.rain * (1 - w[4] * .85), wet * .6, w[1] * .45), s = smooth(.35, .65, w[1]); wx.rain = p * (1 - s); wx.snow = p * s; wx.fog = Math.max(t.fog, wet * .3); wx.storm = t.storm; wx.wet = clamp(wx.rain * 1.6, 0, 1); updateSky(); refreshEnv(true); } }

/* ---- Rain and snow: a box of drops that wraps round the camera ---- */
function dropGeo(n, line) { const g = new T.BufferGeometry(), p = new Float32Array(n * (line ? 6 : 3)), e = new Float32Array(n * 2), r = rng(5); for (let i = 0; i < n; i++) { const a = r(), b = r(), c = r(); if (line) { p.set([a, b, c, a, b, c], i * 6); e[i * 2 + 1] = 1; } else p.set([a, b, c], i * 3); } g.setAttribute('position', new T.BufferAttribute(p, 3)); if (line) g.setAttribute('aE', new T.BufferAttribute(e, 1)); return g; }
const dropU = { uCam: { value: new T.Vector3() }, uOff: { value: new T.Vector3() }, uVel: { value: new T.Vector3() }, uA: { value: 0 }, uCol: { value: new T.Color() }, uPx: { value: 1 } };
const rainMesh = new T.LineSegments(dropGeo(3200, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...dropU, uA: { value: 0 } }, vertexShader: 'attribute float aE; uniform vec3 uCam,uOff,uVel; varying float vA; void main(){ vec3 B=vec3(34.,20.,34.); vec3 p = mod(position*B+uOff-uCam,B)-B*.5; vA = (1.-aE)*smoothstep(17.,6.,length(p)); p += uCam - uVel*aE*.022; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: 'uniform float uA; uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol,vA*uA);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' }));
const snowMesh = new T.Points(dropGeo(3200, false), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...dropU, uA: { value: 0 } }, vertexShader: 'uniform vec3 uCam,uOff; uniform float uPx; varying float vA; void main(){ vec3 B=vec3(44.,24.,44.); vec3 o=uOff; o.xz += sin(position.zx*40.+uOff.y*.8)*.6; vec3 p = mod(position*B+o-uCam,B)-B*.5; vA = smoothstep(22.,8.,length(p))*smoothstep(.8,2.5,length(p)); vec4 m = viewMatrix*vec4(p+uCam,1.); gl_Position = projectionMatrix*m; gl_PointSize = clamp(uPx*(.025+position.x*.03)/-m.z,1.,9.*uPx/700.); }', fragmentShader: 'uniform float uA; uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(uCol,vA*uA*smoothstep(.5,.2,d));\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' }));
rainMesh.frustumCulled = snowMesh.frustumCulled = false; scene.add(rainMesh, snowMesh);

/* ---- Particles: smoke, dust, spray, sparks ---- */
const PN = 700, part = { i: 0, p: new Float32Array(PN * 3), c: new Float32Array(PN * 4), s: new Float32Array(PN), v: new Float32Array(PN * 3), l: new Float32Array(PN), m: new Float32Array(PN), g: new Float32Array(PN), gs: new Float32Array(PN), a: new Float32Array(PN) };
const partGeo = new T.BufferGeometry(); partGeo.setAttribute('position', new T.BufferAttribute(part.p, 3)); partGeo.setAttribute('aC', new T.BufferAttribute(part.c, 4)); partGeo.setAttribute('aS', new T.BufferAttribute(part.s, 1));
const partU = { uPx: { value: 700 } }, partMesh = new T.Points(partGeo, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: partU, vertexShader: 'attribute vec4 aC; attribute float aS; uniform float uPx; varying vec4 vC; void main(){ vC=aC; vec4 m = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*m; gl_PointSize = min(uPx*aS/-m.z,uPx*.7); vC.a *= smoothstep(.6,2.2,-m.z); }', fragmentShader: 'varying vec4 vC; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = (1.-d*d); if(a<=0.) discard; gl_FragColor = vec4(vC.rgb,vC.a*a*a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' })); partMesh.frustumCulled = false; scene.add(partMesh);
function puff(x, y, z, vx, vy, vz, r, g, b, a, size, grow, life, grav = 0) { const k = part.i = (part.i + 1) % PN, j = k * 3; part.p[j] = x; part.p[j + 1] = y; part.p[j + 2] = z; part.v[j] = vx; part.v[j + 1] = vy; part.v[j + 2] = vz; part.c.set([r, g, b, a], k * 4); part.a[k] = a; part.s[k] = size; part.gs[k] = grow; part.l[k] = part.m[k] = life; part.g[k] = grav; }
function updateParticles(dt) {
  for (let k = 0; k < PN; k++) { if (part.l[k] <= 0) { part.s[k] = 0; continue; } const j = k * 3, f = Math.exp(-dt * (part.g[k] ? .3 : 1.8)); part.l[k] -= dt; part.v[j] *= f; part.v[j + 1] = part.v[j + 1] * f - part.g[k] * dt; part.v[j + 2] *= f; part.p[j] += part.v[j] * dt; part.p[j + 1] += part.v[j + 1] * dt; part.p[j + 2] += part.v[j + 2] * dt; part.s[k] += part.gs[k] * dt; part.c[k * 4 + 3] = part.a[k] * clamp(part.l[k] / part.m[k], 0, 1); }
  for (const n of ['position', 'aC', 'aS']) partGeo.attributes[n].needsUpdate = true;
}
/* ---- Skid marks: ring buffer of quads ---- */
const SN = 700, skP = new Float32Array(SN * 12), skA = new Float32Array(SN * 4), skGeo = new T.BufferGeometry(), skI = []; for (let i = 0; i < SN; i++) { const a = i * 4; skI.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
skGeo.setAttribute('position', new T.BufferAttribute(skP, 3)); skGeo.setAttribute('aA', new T.BufferAttribute(skA, 1)); skGeo.setIndex(skI); let skK = 0;
const skid = new T.Mesh(skGeo, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: T.DoubleSide, vertexShader: 'attribute float aA; varying float vA; void main(){ vA=aA; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(.008,.008,.009,vA); }' })); skid.frustumCulled = false; scene.add(skid);
function addSkid(w, x, y, z, lx, lz, a) { // w: per-wheel memory
  const hw = .11, P = [x + lx * hw, y + .025, z + lz * hw, x - lx * hw, y + .025, z - lz * hw]; if (w.sk) { const d = Math.hypot(x - w.sk[6], z - w.sk[7]); if (d < .35) return; if (d < 4) { skP.set(w.sk.slice(0, 6), skK * 12); skP.set(P, skK * 12 + 6); skA.fill(a, skK * 4, skK * 4 + 4); skK = (skK + 1) % SN; skGeo.attributes.position.needsUpdate = skGeo.attributes.aA.needsUpdate = true; } } w.sk = [...P, x, z];
}

/* ---- Post: camera motion blur from depth, bloom, filmic tone, FXAA ---- */
const post = {}, quadScene = new T.Scene(), quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
const pass = (u, f) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 vUv;\n' + f });
const mBright = pass({ t: { value: null }, px: { value: new T.Vector2() } }, 'uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(mod(float(i),2.)-.5,floor(float(i)/2.)-.5)*2.; c+=min(texture2D(t,vUv+o*px).rgb,vec3(12.)); } c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(1.,2.2,l),1.); }');
const mBlur = pass({ t: { value: null }, d: { value: new T.Vector2() } }, 'uniform sampler2D t; uniform vec2 d; void main(){ vec3 c=texture2D(t,vUv).rgb*.227; c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316; c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }');
const mComp = pass({ t: { value: null }, dep: { value: null }, b1: { value: null }, b2: { value: null }, inv: { value: new T.Matrix4() }, prev: { value: new T.Matrix4() }, car: { value: new T.Matrix4() }, ext: { value: new T.Vector3() }, k: { value: 0 }, exp: { value: 1 }, vig: { value: .3 }, time: U.uTime, sat: { value: 1.0 } }, `
  uniform sampler2D t,dep,b1,b2; uniform mat4 inv,prev,car; uniform vec3 ext; uniform float k,exp,vig,time,sat;
  vec4 wp(vec2 uv){ vec4 p = inv*vec4(uv*2.-1.,texture2D(dep,uv).x*2.-1.,1.); return p/p.w; }
  float mine(vec4 w){ vec3 q = abs((car*w).xyz)-ext; return step(max(q.x,max(q.y,q.z)),0.); }
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
  float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){ vec3 c = texture2D(t,vUv).rgb;
    if(k>0.){ vec4 w = wp(vUv); if(mine(w)<.5){ vec4 q = prev*w; vec2 v = (vUv-(q.xy/q.w*.5+.5))*k; float l=length(v); if(q.w<=0.) v=vec2(0.); else if(l>.07) v*=.07/l;
      if(l>.0006){ float n=1., j=rnd(vUv+fract(time))-.5; for(int i=1;i<9;i++){ vec2 u=clamp(vUv+v*((float(i)+j)/8.-.5),.001,.999); float g=1.-mine(wp(u)); c+=texture2D(t,u).rgb*g; n+=g; } c/=n; } } }
    c += texture2D(b1,vUv).rgb*.14+texture2D(b2,vUv).rgb*.13; c*=exp*.72; vec2 e=vUv-.5; c*=1.-dot(e,e)*vig*2.2; c=aces(c); float g=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(g),c,sat);
    c = mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c)); c += (rnd(vUv*1.7+fract(time*1.3))-.5)*.014; gl_FragColor=vec4(c,1.); }`);
const mFxaa = pass({ t: { value: null }, px: { value: new T.Vector2() } }, 'uniform sampler2D t; uniform vec2 px; float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); } void main(){ vec3 m=texture2D(t,vUv).rgb; float a=L(texture2D(t,vUv+vec2(-1,-1)*px).rgb),b=L(texture2D(t,vUv+vec2(1,-1)*px).rgb),c=L(texture2D(t,vUv+vec2(-1,1)*px).rgb),d=L(texture2D(t,vUv+px).rgb),e=L(m); float mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d))); if(mx-mn<max(.03,mx*.1)){ gl_FragColor=vec4(m,1.); return; } vec2 v=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03125,.0078),s=1./(min(abs(v.x),abs(v.y))+r); v=clamp(v*s,-8.,8.)*px; vec3 A=.5*(texture2D(t,vUv+v*(1./3.-.5)).rgb+texture2D(t,vUv+v*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(t,vUv-v*.5).rgb+texture2D(t,vUv+v*.5).rgb); float l=L(B); gl_FragColor=vec4(l<mn||l>mx?A:B,1.); }');
function resize() {
  const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, gfx.q.dpr) * gfx.scale; renderer.setPixelRatio(d); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) if (post[k]) { post[k].dispose(); post[k] = null; }
  const W = Math.floor(w * d), H = Math.floor(h * d); partU.uPx.value = dropU.uPx.value = H * 1.1; post.W = W; post.H = H; if (!gfx.q.post) return;
  const hf = renderer.capabilities.isWebGL2 && renderer.extensions.get('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType, o = { type: hf, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false };
  post.a = new T.WebGLRenderTarget(W, H, { ...o, depthBuffer: true }); post.a.depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType); const R = (x, y) => new T.WebGLRenderTarget(Math.max(1, W >> x), Math.max(1, H >> x), o); post.b = R(2); post.c = R(2); post.d = R(4); post.e = R(4); post.f = new T.WebGLRenderTarget(W, H, { ...o, type: T.UnsignedByteType });
}
function setQuality(n) {
  gfx.qn = n; gfx.q = Q[n]; gfx.scale = 1; sun.shadow.mapSize.set(gfx.q.shadow, gfx.q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  renderer.toneMapping = gfx.q.post ? T.NoToneMapping : T.ACESFilmicToneMapping; renderer.outputEncoding = gfx.q.post ? T.LinearEncoding : T.sRGBEncoding; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); resize();
}
const vp = new T.Matrix4(), pvp = new T.Matrix4(); let hasPrev = false;
const draw = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(quadScene, quadCam); };
/* model: the player's car, kept sharp while the world blurs */
function renderFrame(dt, model, focus) {
  renderer.info.reset(); sky.position.copy(camera.position); const L = v1.copy(skyU.uSun.value), f = focus || camera.position; sun.target.position.copy(f); sun.position.copy(f).addScaledVector(L, 220); if (L.y < .12) sun.position.y = f.y + 45;
  /* snap the shadow map to its texels so edges do not crawl */ const tx = 140 / gfx.q.shadow; for (const p of [sun.position, sun.target.position]) { p.x = Math.round(p.x / tx) * tx; p.z = Math.round(p.z / tx) * tx; } sun.target.updateMatrixWorld();
  renderer.toneMappingExposure = exposure * .72; const n = gfx.q.rain, G = c1.copy(scene.fog.color).multiplyScalar(1.5).addScalar(.06);
  rainMesh.visible = wx.rain > .03; snowMesh.visible = wx.snow > .03; rainMesh.geometry.setDrawRange(0, Math.floor(n * clamp(wx.rain * 1.2, 0, 1)) * 2); snowMesh.geometry.setDrawRange(0, Math.floor(n * clamp(wx.snow * 1.3, 0, 1))); dropU.uCol.value.copy(G); rainMesh.material.uniforms.uA.value = .38; snowMesh.material.uniforms.uA.value = .95; dropU.uCam.value.copy(camera.position);
  camera.updateMatrixWorld(); if (!gfx.q.post) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
  renderer.setRenderTarget(post.a); renderer.render(scene, camera); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (!hasPrev) pvp.copy(vp);
  mBright.uniforms.t.value = post.a.texture; mBright.uniforms.px.value.set(1 / post.W, 1 / post.H); draw(mBright, post.b); const B = (s, t, x, y) => { mBlur.uniforms.t.value = s.texture; mBlur.uniforms.d.value.set(x, y); draw(mBlur, t); };
  B(post.b, post.c, 4 / post.W, 0); B(post.c, post.b, 0, 4 / post.H); B(post.b, post.d, 16 / post.W, 0); B(post.d, post.e, 0, 16 / post.H); B(post.e, post.d, 26 / post.W, 0); B(post.d, post.e, 0, 26 / post.H);
  const u = mComp.uniforms; u.t.value = post.a.texture; u.dep.value = post.a.depthTexture; u.b1.value = post.b.texture; u.b2.value = post.e.texture; u.inv.value.copy(vp).invert(); u.prev.value.copy(pvp); u.k.value = hasPrev ? gfx.blur * clamp(1 / 60 / Math.max(dt, .004), .2, 2) * .9 : 0; u.exp.value = exposure; if (model) { u.car.value.copy(model.root.matrixWorld).invert(); u.ext.value.set(model.c.W + .25, 2.2, model.c.L / 2 + .3); } else u.ext.value.set(-1, -1, -1);
  draw(mComp, post.f); mFxaa.uniforms.t.value = post.f.texture; mFxaa.uniforms.px.value.set(1 / post.W, 1 / post.H); draw(mFxaa, null); pvp.copy(vp); hasPrev = true;
}
