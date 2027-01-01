const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/gym-BsxioSpE.js","assets/gear-C-b--Wr1.js","assets/vec-B5ZVMASh.js"])))=>i.map(i=>d[i]);
import{i as e}from"./browser-rjLQp9eL.js";import{a as t,c as n,i as r,n as i,o as a,r as o,s,t as c}from"./vec-B5ZVMASh.js";import{g as l}from"./tempo-s7cxfx3k.js";async function u(e){let t=new Image;return t.src=e.href,await t.decode(),t}async function d(){let[t,n,r,i]=await Promise.all([fetch(new URL(`/fittrack/assets/body-BoOIBl6F.bin`,``+import.meta.url)).then(async t=>{if(!t.ok)throw Error(`The body did not load: ${t.status}`);return e(new Uint8Array(await t.arrayBuffer()))}),u(new URL(`/fittrack/assets/skin-UVvY2i4e.webp`,``+import.meta.url)),u(new URL(`/fittrack/assets/relief-MYX044Ek.webp`,``+import.meta.url)),u(new URL(`/fittrack/assets/muscles-BPywfDKq.webp`,``+import.meta.url))]),a=new DataView(t.buffer,t.byteOffset).getUint32(0,!0),o=JSON.parse(new TextDecoder().decode(t.subarray(4,4+a))),s=4+a,c=t.slice(s,s+o.corners*24),l=new Uint16Array(t.slice(s+c.length,s+c.length+o.triangles*6).buffer),d=document.createElement(`canvas`);d.width=i.naturalWidth,d.height=i.naturalHeight;let f=d.getContext(`2d`,{willReadFrequently:!0});return f.drawImage(i,0,0),{...o,vertices:c,index:l,skin:n,relief:r,map:f.getImageData(0,0,d.width,d.height)}}var f,p=()=>f??=d().catch(e=>{throw f=void 0,e}),m={abs:{obliques:.55,serratus:.35},midBack:{trapsLow:.8},traps:{trapsLow:.7},biceps:{brachialis:.6},calves:{soleus:.8}};function h({map:e,muscles:t},n,r=[]){let i=new Float32Array(t.length),a=(e,n)=>{for(let[r,a]of[[e,1],...Object.entries(m[e]??{})]){let e=t.indexOf(r);e>0&&(i[e]=Math.max(i[e],n*a))}};for(let e of r)a(e,.38);for(let e of n)a(e,1);let o=new Uint8Array(e.width*e.height);for(let t=0;t<o.length;t++){let n=Math.min(1,e.data[t*4+1]/90);o[t]=255*i[Math.round(e.data[t*4]/10)]*(.35+.65*n)}return o}var g=`#version 300 es
precision highp float; precision highp sampler2DShadow;
/** 1 below a, 0 above b. */
float below(float a, float b, float x) { return 1.0 - smoothstep(a, b, x); }`,_=`
vec3 film(vec3 x) {
  x *= exposure;
  x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return pow(clamp(x, 0.0, 1.0), vec3(1.0 / 2.2));
}`,v=`
uniform sampler2DShadow depth;
uniform vec3 eye, sun, rimA, rimB, sunColor, rimColor, sky, ground;
uniform float exposure;
const vec2 DISC[12] = vec2[12](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float lit(vec4 s, float blur, float bias) {
  vec3 q = s.xyz * 0.5 + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0;
  float sum = 0.0;
  for (int i = 0; i < 12; i++) sum += texture(depth, vec3(q.xy + DISC[i] * blur, q.z - bias));
  return sum / 12.0;
}
/** What a smooth surface sees in direction d; a rough one sees it blurred. */
vec3 around(vec3 d, float rough) {
  vec3 c = mix(ground * 0.6, sky * 0.75, smoothstep(-0.5 - rough, 0.6 + rough, d.y));
  float up = max(d.y, 0.06);
  vec2 q = d.xz / up;
  float w = 0.13 + rough * 0.9;
  float strips = (exp(-pow((q.x - 0.95) / w, 2.0)) + exp(-pow((q.x + 0.95) / w, 2.0))) * exp(-q.y * q.y * 0.05) * smoothstep(0.02, 0.25, d.y);
  c += strips * 2.4 / (1.0 + rough * 5.0);
  float windows = below(0.0, 0.3 + rough, abs(d.y - 0.12)) * (0.55 + 0.45 * smoothstep(-0.2 - rough, 0.35 + rough, sin(atan(d.x, d.z) * 6.0)));
  return c + windows * 0.42 / (1.0 + rough * 2.0);
}
float shine(vec3 N, vec3 L, vec3 V, float rough) {
  vec3 H = normalize(L + V);
  float a = rough * rough;
  float d = max(dot(N, H), 0.0);
  float k = d * d * (a * a - 1.0) + 1.0;
  return a * a / (3.14 * k * k) * max(dot(N, L), 0.0) * 0.25;
}`,y=`#version 300 es
precision highp float;
layout(location=0) in vec3 at; layout(location=1) in float shade; layout(location=2) in float material;
layout(location=3) in vec3 normal; layout(location=4) in vec2 uv; layout(location=5) in uvec4 bone; layout(location=6) in vec4 weight;
uniform vec4 bones[195]; uniform vec3 lo, span; uniform mat4 view, light;
out vec3 n; out vec3 p; out vec3 rest; out vec2 st; out float ao; flat out int kind; out vec4 s;
void main() {
  rest = lo + at * span;
  vec4 a = vec4(0.0), b = vec4(0.0), c = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    int k = int(bone[i]) * 3;
    a += bones[k] * weight[i]; b += bones[k + 1] * weight[i]; c += bones[k + 2] * weight[i];
  }
  vec4 q = vec4(rest, 1.0);
  p = vec3(dot(a, q), dot(b, q), dot(c, q));
  n = vec3(dot(a.xyz, normal), dot(b.xyz, normal), dot(c.xyz, normal));
  st = uv; ao = shade; kind = int(material + 0.5);
  s = light * vec4(p + normalize(n) * 0.006, 1.0);
  gl_Position = view * vec4(p, 1.0);
}`,b=`${g}
${v}
${_}
uniform sampler2D skin, relief, heat;
uniform vec3 hot, cloth, shoe, sock;
in vec3 n; in vec3 p; in vec3 rest; in vec2 st; in float ao; flat in int kind; in vec4 s;
out vec4 frag;
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 q) {
  vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 N = normalize(n), V = normalize(eye - p);
  vec3 albedo; float rough = 0.5, gloss = 0.04, soft = 0.0, glow = 0.0, occ = ao;
  // which way the picture of the skin runs over the body
  vec3 px = dFdx(p), py = dFdy(p); vec2 tx = dFdx(st), ty = dFdy(st);
  vec3 a = cross(py, N), b = cross(N, px);
  vec3 T = a * tx.x + b * ty.x, B = a * tx.y + b * ty.y;
  float det = max(max(dot(T, T), dot(B, B)), 1e-12);
  if (kind == 0) {
    albedo = texture(skin, st).rgb;
    albedo = mix(vec3(dot(albedo, vec3(0.3, 0.55, 0.15))), albedo, 0.95) * vec3(0.76, 0.7, 0.68);
    vec2 slope = vec2(texture(relief, vec2(st.x * 0.5, st.y)).r, texture(relief, vec2(st.x * 0.5 + 0.5, st.y)).r) - 0.502;
    T /= sqrt(max(dot(T, T), 1e-12)); B /= sqrt(max(dot(B, B), 1e-12));
    N = normalize(N - (T * slope.x + B * slope.y) * 2.0 / 1.15 * 1.45);
    glow = texture(heat, st).r;
    rough = 0.5 + 0.08 * noise(st * 900.0); gloss = 0.04; soft = 1.0;
  } else if (kind == 1) {
    float weave = noise(rest.xy * vec2(1400.0, 500.0));
    albedo = cloth * (0.85 + 0.3 * weave);
    float fold = noise(vec2(rest.x * 26.0 + rest.z * 20.0, rest.y * 9.0)) - 0.5;
    N = normalize(N + (T / sqrt(det)) * fold * 0.12);
    rough = 0.75; gloss = 0.03;
    // what works under the shorts shows through them
    glow = texture(heat, st).r * 0.62;
  } else if (kind == 2) {
    albedo = shoe * (0.8 + 0.35 * noise(rest.xz * 700.0)); rough = 0.6; gloss = 0.04;
    // laces over the tongue, a seam at the cap and at the heel
    float x = abs(rest.x) - 0.185, z = rest.z;
    float tongue = below(0.018, 0.021, abs(x)) * step(0.03, z) * step(z, 0.112);
    albedo = mix(albedo, shoe * 0.45, tongue);
    albedo = mix(albedo, vec3(0.5), tongue * below(0.0024, 0.0034, abs(fract(z / 0.0155) - 0.5) * 0.0155));
    float seam = below(0.0, 0.0015, abs(z - 0.135 - x * x * 14.0)) + below(0.0, 0.0015, abs(z - 0.012 + (rest.y + 0.75) * 0.3));
    albedo *= 1.0 - 0.5 * clamp(seam, 0.0, 1.0);
  }
  else if (kind == 3) { albedo = vec3(0.72, 0.72, 0.74); rough = 0.55; }
  else if (kind == 4) {
    // combed forward on top, down at the sides
    float side = noise(vec2(atan(rest.x, rest.z) * 60.0, rest.y * 40.0));
    float strand = mix(side, noise(vec2(rest.x * 330.0, rest.z * 45.0)), smoothstep(0.675, 0.705, rest.y));
    albedo = mix(vec3(0.007, 0.006, 0.006), vec3(0.03, 0.024, 0.021), strand);
    rough = 0.62; gloss = 0.035; occ *= 0.75 + 0.4 * strand;
  } else if (kind == 5) {
    float r = st.x * 1.6;
    albedo = mix(vec3(0.42, 0.38, 0.36), vec3(0.075, 0.04, 0.02), below(0.46, 0.52, r));
    albedo = mix(albedo, vec3(0.004), below(0.2, 0.24, r)); rough = 0.12; occ *= 0.8;
  } else { albedo = sock; rough = 0.85; gloss = 0.02; }
  albedo = mix(albedo, hot, glow * 0.82);

  float sh = lit(s, 0.0045, 0.0026);
  float d = dot(N, sun);
  // light travels a little way through skin: a red seam where it turns into shadow
  vec3 key = mix(vec3(max(d, 0.0)), clamp((vec3(d) + vec3(0.26, 0.17, 0.14)) / (1.0 + vec3(0.26, 0.17, 0.14)), 0.0, 1.0), soft) * sh;
  float amb = occ * occ * 0.35 + occ * 0.65;
  vec3 around0 = mix(ground, sky, 0.5 + 0.5 * N.y) * amb;
  float edge = 1.0 - max(dot(N, V), 0.0);
  vec2 rims = smoothstep(-0.15, 1.0, vec2(dot(N, rimA), dot(N, rimB)));
  vec3 rgb = albedo * (sunColor * key + around0 + rimColor * (rims.x + 0.7 * rims.y) * (0.12 + 0.9 * edge * edge) * amb);
  float fres = pow(edge, 5.0);
  vec3 mirror = around(reflect(-V, N), rough);
  rgb += mirror * (gloss + (0.5 - rough * 0.45) * fres) * amb;
  rgb += (sunColor * shine(N, sun, V, rough) * sh + rimColor * (shine(N, rimA, V, rough) + 0.7 * shine(N, rimB, V, rough)) * amb) * (0.35 + 0.65 * soft) * 0.5;
  rgb += hot * glow * 0.10;
  frag = vec4(film(rgb), 1.0);
}`,x=`#version 300 es
precision highp float;
layout(location=0) in vec3 corner; layout(location=1) in vec3 normal; layout(location=2) in float bare;
layout(location=3) in vec3 c; layout(location=4) in vec3 ax; layout(location=5) in vec3 ay; layout(location=6) in vec3 az;
layout(location=7) in vec3 halfSize; layout(location=8) in vec2 radii; layout(location=9) in vec4 paint;
uniform float lathe;
vec3 local() { return corner * halfSize + normal * mix(radii.x, radii.y, corner.y * 0.5 + 0.5) * (1.0 - lathe); }
vec3 place(vec3 q) { return c + ax * q.x + ay * q.y + az * q.z; }`,S=`${x}
uniform mat4 view, light;
out vec3 n; out vec3 p; out vec3 q; out vec3 size; out vec4 col; out float metal; out vec4 s;
void main() {
  q = local(); p = place(q); size = halfSize + radii.x;
  vec3 m = normalize(mix(normal, normal / max(halfSize, vec3(1e-4)) * min(halfSize.x, halfSize.y), lathe));
  n = ax * m.x + ay * m.y + az * m.z;
  col = paint; metal = bare;
  s = light * vec4(p + normalize(n) * 0.004, 1.0);
  gl_Position = view * vec4(p, 1.0);
}`,C=`${g}
${v}
${_}
/** 1 in the gym around the athlete: no shadows of its own, darker with the distance. */
uniform float room, focus;
in vec3 n; in vec3 p; in vec3 q; in vec3 size; in vec4 col; in float metal; in vec4 s;
out vec4 frag;
float hash(vec3 v) { return fract(sin(dot(v, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  vec3 N = normalize(n), V = normalize(eye - p);
  int f = int(col.a + 0.5);
  vec3 albedo = col.rgb; float rough = 0.6, steel = 0.0, gloss = 0.04;
  if (f == 0) { rough = 0.38; gloss = 0.06; }
  else if (f == 1) { steel = 1.0; rough = 0.24; }
  else if (f == 2) { rough = 0.55; gloss = 0.045; albedo *= 0.9 + 0.2 * hash(floor(q * 900.0)); }
  else if (f == 3) {
    rough = 0.5; gloss = 0.05;
    // the seam around a cushion
    float thin = min(size.x, min(size.y, size.z));
    float k = size.y == thin ? q.y : size.z == thin ? q.z : q.x;
    if (thin < 0.06 && room < 0.5) albedo *= 1.0 - 0.45 * below(0.0006, 0.0022, abs(abs(k) - thin * 0.45));
  } else if (f == 4) { rough = 0.7; gloss = 0.03; }
  if (metal > 0.3) { steel = metal; albedo = mix(albedo, vec3(0.6, 0.61, 0.63), metal); rough = 0.35; }
  if (f == 5) { frag = vec4(film(albedo / exposure), 1.0); frag.a = min(1.0, abs(length(eye - p) - focus) * 0.12); return; }

  float sh = room > 0.5 ? 0.55 : lit(s, 0.0045, 0.0026);
  float low = room > 0.5 ? 1.0 : 0.72 + 0.28 * smoothstep(0.0, 0.25, p.y);
  vec3 lamp = mix(ground, sky, 0.5 + 0.5 * N.y) * low;
  float back = max(dot(N, rimA), 0.0) + 0.7 * max(dot(N, rimB), 0.0);
  vec3 rgb = albedo * (1.0 - steel) * (sunColor * max(dot(N, sun), 0.0) * sh + lamp + rimColor * back * 0.4);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 tint = mix(vec3(gloss), albedo * 0.95, steel);
  rgb += around(reflect(-V, N), rough) * (tint + (1.0 - tint) * fres * (1.0 - rough)) * low * (0.6 + 0.4 * sh);
  rgb += (sunColor * shine(N, sun, V, rough) * sh + rimColor * (shine(N, rimA, V, rough) + shine(N, rimB, V, rough))) * mix(vec3(f == 0 ? 0.45 : 0.2), albedo * 2.0, steel);
  float blur = 1.0;
  if (room > 0.5) {
    float far = length(eye - p);
    rgb = mix(rgb * 0.8, vec3(0.032, 0.033, 0.037), smoothstep(5.0, 15.0, far) * 0.6);
    blur = clamp((far - focus) * 0.12, 0.0, 1.0);
  }
  frag = vec4(film(rgb), blur);
}`,w=y.replace(`gl_Position = view * vec4(p, 1.0);`,`gl_Position = light * vec4(p, 1.0);`),T=`${x}
uniform mat4 light;
void main() { gl_Position = light * vec4(place(local()), 1.0); }`,E=`#version 300 es
precision mediump float;
void main() {}`,D=`#version 300 es
layout(location=0) in vec2 at;
uniform mat4 view, light; uniform vec4 disc;
out vec4 s; out vec2 q;
void main() {
  q = at;
  vec3 p = vec3(disc.x + at.x * disc.w, disc.y, disc.z + at.y * disc.w);
  s = light * vec4(p, 1.0);
  gl_Position = view * vec4(p, 1.0);
}`,O=`${g}
${v}
uniform vec4 shade;
in vec4 s; in vec2 q; out vec4 frag;
void main() {
  float dark = 1.0 - 0.5 * lit(s, 0.005, 0.0015) - 0.5 * lit(s, 0.02, 0.0015);
  float a = shade.a * dark * clamp((1.0 - length(q)) * 2.6, 0.0, 1.0);
  frag = vec4(shade.rgb * a, a);
}`,k=`#version 300 es
layout(location=0) in vec2 at;
uniform mat4 view;
out vec3 p;
void main() { p = vec3(at.x * 7.0, -0.001, at.y * 7.0); gl_Position = view * vec4(p, 1.0); }`,A=`${g}
${v}
${_}
uniform float focus;
in vec3 p; out vec4 frag;
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 V = normalize(eye - p);
  float far = length(eye - p);
  vec2 t = abs(fract(p.xz + 0.5) - 0.5);
  float line = below(0.001, 0.0035 + far * 0.0004, min(t.x, t.y));
  float grain = hash(floor(p.xz * 260.0));
  vec3 albedo = vec3(0.034, 0.035, 0.038) * (0.86 + 0.28 * hash(floor(p.xz + 0.5) + 3.0) * 0.4 + 0.25 * grain);
  albedo = mix(albedo, vec3(0.012), line);
  // a pool of light around the athlete
  float pool = 1.0 / (1.0 + dot(p.xz, p.xz) * 0.16);
  vec3 rgb = albedo * (sunColor * max(sun.y, 0.0) * (0.25 + 0.9 * pool) + sky * 0.9);
  float fres = pow(1.0 - max(V.y, 0.0), 4.0);
  rgb += around(reflect(-V, vec3(0, 1, 0)), 0.32) * (0.035 + 0.42 * fres) * (0.5 + 0.6 * pool);
  rgb = mix(rgb, vec3(0.032, 0.033, 0.037), smoothstep(5.0, 15.0, far) * 0.6);
  frag = vec4(film(rgb), clamp(abs(far - focus) * 0.12 - 0.05, 0.0, 1.0));
}`,j=`#version 300 es
layout(location=0) in vec2 at; out vec2 q;
void main() { q = at * 0.5 + 0.5; gl_Position = vec4(at, 0.0, 1.0); }`,M=`#version 300 es
precision highp float;
uniform sampler2D picture; uniform vec2 pixel; uniform float strength;
in vec2 q; out vec4 frag;
void main() {
  vec4 mid = texture(picture, q);
  vec3 sum = mid.rgb; float n = 1.0;
  for (int i = 0; i < 28; i++) {
    float r = sqrt((float(i) + 0.5) / 28.0), t = float(i) * 2.39996;
    vec4 c = texture(picture, q + vec2(cos(t), sin(t)) * r * pixel * strength * max(mid.a, 0.04));
    float w = c.a >= mid.a - 0.1 ? 1.0 : c.a / max(mid.a, 0.01) + 0.05;
    sum += c.rgb * w; n += w;
  }
  vec2 v = q - 0.5;
  frag = vec4(sum / n * (1.0 - 0.75 * dot(v, v)), 1.0);
}`,N=`#version 300 es
precision mediump float;
uniform sampler2D picture; in vec2 q; out vec4 frag;
void main() { frag = texture(picture, q); }`,P=e=>e*Math.PI/180,F=(e,t=0,n=1)=>Math.min(n,Math.max(t,e)),ee=(e,t,n)=>{let r=F((n-e)/(t-e));return r*r*(3-2*r)},I=(e,t)=>c(c(a(e[0],t[0]),a(e[1],t[1])),a(e[2],t[2])),L=(e,t)=>[I(e,t[0]),I(e,t[1]),I(e,t[2])],R=e=>[0,1,2].map(t=>[e[0][t],e[1][t],e[2][t]]),z=(e,t)=>n(e,a(t,o(e,t))),B=(e,t)=>{let n=s(z(t,e));return[i(e,n),e,n]},V=(e,t)=>{let[n,r,i]=e,a=Math.cos(t),o=Math.sin(t),s=1-a;return[[a+n*n*s,r*n*s+i*o,i*n*s-r*o],[n*r*s-i*o,a+r*r*s,i*r*s+n*o],[n*i*s+r*o,r*i*s-n*o,a+i*i*s]]},te=(e,t)=>{let n=i(e,t),s=r(n);return s<1e-6?V([1,0,0],0):V(a(n,1/s),Math.atan2(s,o(e,t)))},H=(e,t)=>{let n=F((e[0][0]+e[1][1]+e[2][2]-1)/2,-1,1),i=Math.acos(n);if(i<1e-4)return e;let a=[e[1][2]-e[2][1],e[2][0]-e[0][2],e[0][1]-e[1][0]];return r(a)<1e-6?e:V(s(a),i*t)},U=(e,t,n)=>L(H(L(t,R(e)),n),e),ne=(e,t)=>{let n=s(z(Math.abs(t[0])<.8?[1,0,0]:[0,1,0],t)),r=I(L(te(I(e,t),t),e),n);return Math.atan2(o(i(n,r),t),o(n,r))};function re(e,t,o,l,u){let d=n(t,e),f=F(r(d),Math.abs(o-l)+.01,(o+l)*.9995),p=s(d),m=z(u,p);m=r(m)<1e-4?s(i(p,[1,0,0])):s(m);let h=(o*o+f*f-l*l)/(2*o*f);return{joint:c(e,c(a(p,o*h),a(m,o*Math.sqrt(Math.max(0,1-h*h))))),end:c(e,a(p,f)),side:m}}var ie=[18,26,16],ae=[-6,4,2],oe={grip:[[.022,.013,.018],[.014,-.004,.034],[.018,-.014,.016]],loose:[[.021,.018,.012],[.032,.006,.014],[.024,-.003,.013]],flat:[[.022,.024,.003],[.034,.012,.002],[.027,.004,.001]]},W={out:.088,palm:.03},se=.0225,G={out:.06,palm:.016};function ce(e){let{joints:l,bones:u}=e,d=new Map(u.map((e,t)=>[e,t])),f=new Float32Array(u.length*12),p=(e,t,r,i=l[e])=>{let a=n(r,I(t,i)),o=d.get(e)*12;for(let e=0;e<3;e++)f.set([t[0][e],t[1][e],t[2][e],a[e]],o+e*4)},m=[`L`,`R`].map(t=>{let u=e=>l[`${e}.${t}`],d=s(n(u(`lowerarm01`),u(`upperarm01`))),f=s(n(u(`wrist`),u(`lowerarm01`))),p=s(z(f,d)),m=i(d,p),h=a([2,3,4,5].reduce((e,t)=>c(e,u(`finger${t}-1`)),[0,0,0]),.25),g=s(n(h,u(`wrist`))),_=s(z(n(u(`finger2-1`),u(`finger5-1`)),g)),v=i(g,_),y=a(v,Math.sign(o(n(e.tips[`finger1-3.${t}`],u(`wrist`)),v))||1),b=s(n(u(`lowerleg01`),u(`upperleg01`))),x=s(n(u(`foot`),u(`lowerleg01`))),S=s(z([0,0,1],b)),C=[2,3,4,5].map(r=>{let i=e=>[o(e,g),o(e,y)],[a,s]=i(n(u(`finger${r}-1`),u(`wrist`))),c=0,l=[1,2,3].map(o=>{let[l,d]=i(n(o<3?u(`finger${r}-${o+1}`):e.tips[`finger${r}-3.${t}`],u(`finger${r}-${o}`))),[f,p]=[W.out-a,W.palm-s],m=Math.atan2(p,f)-Math.asin(Math.min(1,se/Math.hypot(f,p)));for(;m<c-1;)m+=2*Math.PI;return m=F(m,c,c+P(100)),c=m,a+=Math.hypot(l,d)*Math.cos(m),s+=Math.hypot(l,d)*Math.sin(m),m-Math.atan2(d,l)}),d=e=>e.map((t,n)=>P(e.slice(0,n+1).reduce((e,t)=>e+t,0))),f=n(u(`finger${r}-2`),u(`finger${r}-1`));return{grip:l,loose:d(ie),flat:d(ae),spread:Math.atan2(o(f,_),o(f,g))}}),w=[1,2,3].map(r=>s(n(r<3?u(`finger1-${r+1}`):e.tips[`finger1-3.${t}`],u(`finger1-${r}`)))),T=s([0,-.12,1]);return{s:t,sign:t===`L`?1:-1,j:u,arm:d,fore:f,upper:r(n(u(`lowerarm01`),u(`upperarm01`))),lower:r(n(u(`wrist`),u(`lowerarm01`))),armRest:R(B(d,p)),foreRest:R(B(f,i(m,f))),reach:g,thumbward:_,palm:y,handed:Math.sign(o(y,v))||1,handRest:R([g,_,y]),hold:c(a(g,W.out),a(y,W.palm)),rest:c(a(g,G.out),a(y,G.palm)),thigh:b,thighLength:r(n(u(`lowerleg01`),u(`upperleg01`))),shinLength:r(n(u(`foot`),u(`lowerleg01`))),thighRest:R(B(b,S)),shinRest:R(B(x,i(i(b,S),x))),footRest:R(B(T,s(z([0,1,0],T)))),fingers:C,thumb:w}});return r=>{let u=[r.hipLat,r.hipU,r.hipF],d=[r.lat,r.u,r.f],h=c(r.hip,a(r.hipF,-.014));p(`root`,u,h,[0,0,0]);let g=u,_=h,v=[0,0,0],y=(e,t)=>{_=c(_,I(g,n(l[e],v))),v=l[e],g=t,p(e,t,_)};for(let[e,t]of[[`spine05`,.12],[`spine04`,.36],[`spine03`,.62],[`spine02`,.86],[`spine01`,1]])y(e,U(u,d,t));let b={at:_,last:v},x=L(V(r.lat,P(r.look)),d);return y(`neck01`,U(d,x,.3)),y(`neck02`,U(d,x,.65)),y(`head`,x),m.forEach((l,f)=>{let{j:m,s:g,sign:_}=l,v=r.hands[f],y=s(n(v.elbow,v.shoulder)),x=P(27)*ee(-.35,1,o(y,r.u))+Math.asin(F(r.shrug/.17)),S=P(13)*o(y,r.f),C=L(L(V(a(r.f,_),x),V(a(r.u,-_),S)),d),w=c(b.at,I(d,n(m(`clavicle`),b.last))),T=c(w,I(C,n(m(`upperarm01`),m(`clavicle`))));p(`clavicle.${g}`,C,w);let E=n(v.elbow,t(v.shoulder,v.at,.5)),D=s(n(v.at,v.elbow)),O=l.handRest,k=re(T,n(v.at,a(D,.08)),l.upper,l.lower,E);for(let e=0;e<4;e++){let e,t;if(v.flat)t=s(z(v.flat.fingers,v.flat.palm)),e=a(i(v.flat.palm,t),l.handed);else{let r=o(v.thumb,D);e=s(n(v.thumb,a(D,r-F(r,-.5,.5)))),t=s(z(D,e))}O=[t,e,a(i(t,e),l.handed)];let r=L(O,l.handRest);k=re(T,n(v.at,I(r,v.flat?l.rest:l.hold)),l.upper,l.lower,E),D=s(n(k.end,k.joint))}let A=L(O,l.handRest),j=s(n(k.joint,T)),M=a(s(z(k.side,j)),-1),N=L(B(j,M),l.armRest),H=L(te(I(C,l.arm),j),C),ie=ne(L(N,R(H)),j);p(`shoulder01.${g}`,U(C,H,.3),T,m(`upperarm01`)),p(`upperarm01.${g}`,L(V(j,ie*.45),H),T),p(`upperarm02.${g}`,L(V(j,ie*.95),H),T,m(`upperarm01`));let ae=i(j,M),W=L(B(D,i(ae,D)),l.foreRest),se=ne(L(A,R(W)),D);p(`lowerarm01.${g}`,L(V(D,se*.3),W),k.joint),p(`lowerarm02.${g}`,L(V(D,se*.72),W),k.joint,m(`lowerarm01`)),p(`wrist.${g}`,A,k.end);let G=v.flat?`flat`:v.holds?`grip`:`loose`,ce=i(l.reach,l.palm),le=(e,t)=>{let r=A,i=k.end,a=m(`wrist`);t.forEach((t,o)=>{let s=`finger${e}-${o+1}`;i=c(i,I(r,n(m(s),a))),a=m(s),r=L(A,t),p(`${s}.${g}`,r,i)})};l.fingers.forEach((e,t)=>{let n=V(l.palm,-l.handed*e.spread*{grip:.92,loose:.55,flat:.25}[G]);le(t+2,e[G].map(e=>L(V(ce,e),n)))}),le(1,oe[G].map(([e,t,n],r)=>te(l.thumb[r],s(c(c(a(l.reach,e),a(l.thumbward,t)),a(l.palm,n))))));let K=r.feet[f],q=c(h,I(u,m(`upperleg01`))),J=s(z(n(K.knee,K.at),K.toes)),ue=c(K.at,a(J,.0075+e.sole)),Y=re(q,ue,l.thighLength,l.shinLength,n(K.knee,t(q,ue,.5))),de=s(n(Y.joint,q)),fe=s(z(Y.side,de)),pe=L(B(de,fe),l.thighRest);p(`upperleg01.${g}`,U(u,pe,.6),q),p(`upperleg02.${g}`,pe,q,m(`upperleg01`));let X=s(n(Y.end,Y.joint)),me=L(B(X,i(i(de,fe),X)),l.shinRest),Z=L(B(K.toes,J),l.footRest);p(`lowerleg01.${g}`,me,Y.joint),p(`lowerleg02.${g}`,L(V(X,ne(L(Z,R(me)),X)*.4),me),Y.joint,m(`lowerleg01`)),p(`foot.${g}`,Z,Y.end);let Q=c(Y.end,I(Z,n(m(`toe`),m(`foot`)))),he=F(Math.asin(F(-K.toes[1],-1,1))-P(7),0,P(62))*+!!K.tiptoe;p(`toe.${g}`,L(V(s(i(K.toes,J)),he),Z),Q)}),f}}var le=[`cone`,`rod`,`box`,`plate`,`bell`],K=[3,3,3,3,3,2,4],q=[`paint`,`steel`,`rubber`,`pad`,`band`,`glow`],J=[[.98,0,1,0,1],[.98,.13,1,0,1],[.92,.145,.6,.8,1],[.92,.15,1,0,0],[.92,.25,1,0,0],[.86,.28,.7,.7,0],[.5,.31,.7,.7,0],[.45,.34,1,.1,0],[.45,.6,1,0,0],[.55,.615,.8,-.6,.35],[.55,.635,.8,.6,.35],[.45,.65,1,0,0],[.45,.79,1,-.1,0],[.6,.82,.7,-.7,0],[.94,.85,.8,-.6,0],[1,.875,1,0,0],[1,.955,1,.1,0],[.86,.99,.7,.7,0],[.6,1,0,1,0]],ue=[...J.map(([e,t,n,r,i])=>[-e,t,-n,r,i]),...[...J].reverse()],Y=[[-1,0,-1,0,0],[-1,.66,-1,0,0],[-.93,.74,-.8,.6,0],[-.62,.97,-.55,.85,0],[-.5,1,-.1,1,0],[.5,1,.1,1,0],[.62,.97,.55,.85,0],[.93,.8,.7,.7,0],[1,.72,1,.1,0],[1,.56,1,0,0],[.9,.53,.7,-.7,0],[.88,.5,1,0,0],[.88,.38,1,0,0],[.88,0,1,0,0]];function de(e){let t=[],n=[],r=(e,r)=>{let i=t.length/7;for(let n of e)for(let e=0;e<=r;e++)t.push(...n.corner(e),...n.normal(e),n.metal??0);for(let t=0;t+1<e.length;t++)for(let e=0;e<r;e++){let a=i+t*(r+1)+e,o=a+r+1;n.push(a,o,a+1,a+1,o,o+1)}},i=e=>t=>[Math.cos(t/e*2*Math.PI),Math.sin(t/e*2*Math.PI)];if(e===`box`){let e=e=>{let t=e%16,n=Math.floor(t/4),r=(n+t%4/3)*Math.PI/2;return{x:Math.cos(r),z:Math.sin(r),cx:n===0||n===3?1:-1,cz:n<2?1:-1}},t=[];for(let n of[-1,1]){let r={corner:()=>[0,n,0],normal:()=>[0,n,0]},i=Array.from({length:4},(t,r)=>{let i=n*r/3*(Math.PI/2);return{corner:t=>[e(t).cx,n,e(t).cz],normal:t=>[e(t).x*Math.cos(i),Math.sin(i),e(t).z*Math.cos(i)]}});t.push(...n<0?[r,...i.reverse()]:[...i,r])}r(t,16)}else if(e===`plate`||e===`bell`){let t=i(40);r((e===`plate`?ue:Y).map(([e,n,r,i,a])=>({corner:r=>[t(r)[0]*n,e,t(r)[1]*n],normal:e=>[t(e)[0]*i,r,t(e)[1]*i],metal:a})),40)}else{let t=e===`cone`?20:32,n=i(t),a=[];for(let t of[-1,1]){let r=e===`cone`?6:2,i=Array.from({length:r+1},(i,a)=>{let o=t*a/r*(Math.PI/2);return{corner:r=>e===`cone`?[0,t,0]:[n(r)[0],t,n(r)[1]],normal:e=>[n(e)[0]*Math.cos(o),Math.sin(o),n(e)[1]*Math.cos(o)]}}),o={corner:()=>[0,t,0],normal:()=>[0,t,0]},s=e===`rod`?[...i,o]:i;a.push(...t<0?s.reverse():s)}r(a,t)}return{data:t,index:n}}var fe=new Map;function pe(e){let t=fe.get(e);return t||(t=[1,3,5].map(t=>(parseInt(e.slice(t,t+2),16)/255)**2.2),fe.set(e,t)),t}function X(e){let a=[...pe(e.color),q.indexOf(e.finish)];if(e.kind===`box`){let[t,n,r]=e.size,i=e.round??.03;return[...e.c,...e.axes.flat(),t-i,n-i,r-i,i,i,...a]}let o=e.a,c=e.b,l=n(c,o),u=r(l)<1e-6?[0,1,0]:s(l),d=s(i(Math.abs(u[1])>.9?[1,0,0]:[0,1,0],u)),f=i(d,u),p=r(l)/2,m=[...t(o,c,.5),...d,...u,...f];if(e.kind===`cone`)return[...m,0,p,0,e.ra,e.rb??e.ra,...a];if(e.kind===`rod`){let t=Math.min(.012,e.ra*.4,p);return[...m,e.ra-t,p-t,e.ra-t,t,t,...a]}return[...m,e.ra,p,e.ra,0,0,...a]}function me(e){let t=new Map(le.map(e=>[e,[]]));for(let n of e)t.get(n.kind).push(...X(n));return new Map([...t].map(([e,t])=>[e,new Float32Array(t)]))}function Z(e,t,n,r,i,a,s,c,l){let u=[-o(e,r),-o(t,r),-o(n,r)],d=l?-(c+s)/(c-s):-2/(c-s),f=l?-2*c*s/(c-s):-(c+s)/(c-s),p=r=>[e[r]*i,t[r]*a,n[r]*d,l?-n[r]:0];return[...p(0),...p(1),...p(2),u[0]*i,u[1]*a,u[2]*d+f,l?-u[2]:1]}var Q=4.3,he=7,ge=2048,_e=e=>e*Math.PI/180,$=class{id;places=new Map;gl;constructor(e,t,n){this.gl=e,this.id=e.createProgram();for(let[r,i]of[[e.VERTEX_SHADER,t],[e.FRAGMENT_SHADER,n]]){let t=e.createShader(r);if(e.shaderSource(t,i),e.compileShader(t),e.attachShader(this.id,t),!e.getShaderParameter(t,e.COMPILE_STATUS)&&!e.isContextLost())throw Error(e.getShaderInfoLog(t)||`The shader does not compile`)}if(e.linkProgram(this.id),!e.getProgramParameter(this.id,e.LINK_STATUS))throw Error(e.getProgramInfoLog(this.id)||`The shaders do not fit together`)}use(e){let{gl:t}=this;t.useProgram(this.id);for(let[n,r]of Object.entries(e)){this.places.has(n)||this.places.set(n,t.getUniformLocation(this.id,n));let e=this.places.get(n);typeof r==`number`?t.uniform1f(e,r):r.length===16?t.uniformMatrix4fv(e,!1,r):r.length===2?t.uniform2fv(e,r):r.length===3?t.uniform3fv(e,r):t.uniform4fv(e,r)}}units(e){this.gl.useProgram(this.id);for(let[t,n]of Object.entries(e))this.gl.uniform1i(this.gl.getUniformLocation(this.id,t),n)}},ve=class e{gl;canvas;scene;man;bones;room;body;gear;floor;depthBody;depthGear;backdrop=null;skin;solids;quad;shadow;points=[];az=0;reach=0;heat;static async open(t,{room:n=!1}={}){let[r,i]=await Promise.all([p(),n?l(()=>import(`./gym-BsxioSpE.js`),__vite__mapDeps([0,1,2])):null]);return new e(t,r,i?.gym()??null)}constructor(e,t,n){this.canvas=e,this.man=t,this.bones=ce(t),this.room=n!=null;let r=e.getContext(`webgl2`,{alpha:!this.room,antialias:!0,premultipliedAlpha:!0});if(!r)throw Error(`WebGL2 is missing`);this.gl=r,this.body=new $(r,y,b),this.gear=new $(r,S,C),this.floor=new $(r,D,O),this.depthBody=new $(r,w,E),this.depthGear=new $(r,T,E),this.body.units({depth:0,skin:1,relief:2,heat:3}),this.gear.units({depth:0}),this.floor.units({depth:0}),this.skin=this.upload(t),this.solids=this.build(),this.quad=r.createVertexArray(),r.bindVertexArray(this.quad),r.bindBuffer(r.ARRAY_BUFFER,r.createBuffer()),r.bufferData(r.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),r.STATIC_DRAW),r.enableVertexAttribArray(0),r.vertexAttribPointer(0,2,r.FLOAT,!1,0,0),this.shadow=this.shadowMap(),this.picture(1,t.skin,r.SRGB8_ALPHA8),this.picture(2,t.relief,r.RGBA8),this.heat=r.createTexture(),n&&this.furnish(n)}show(e,{main:t=[],helping:n=[]}={}){let{gl:r,man:i}=this;this.scene=e,this.az=e(0).az??-50,this.points=[],this.reach=0;for(let t=0;t<=8;t++)this.touch(e(t/8));this.backdrop&&(this.backdrop.key=``),r.activeTexture(r.TEXTURE3),r.bindTexture(r.TEXTURE_2D,this.heat),r.pixelStorei(r.UNPACK_ALIGNMENT,1),r.texImage2D(r.TEXTURE_2D,0,r.R8,i.map.width,i.map.height,0,r.RED,r.UNSIGNED_BYTE,h(i,t,n)),r.generateMipmap(r.TEXTURE_2D),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,r.LINEAR_MIPMAP_LINEAR)}touch(e){let t=(e,t)=>{this.points.push({p:e,r:t}),this.reach=Math.max(this.reach,Math.hypot(e[0],e[2])+t)},n=e.body;t(c(c(n.hip,a(n.u,.66)),a(n.f,.03)),.12),t(n.hip,.13);for(let e of n.hands)t(e.at,.05),t(e.elbow,.05),t(e.shoulder,.07);for(let e of n.feet)t(e.knee,.07),t(c(e.at,a(e.toes,.15)),.05),t(c(e.at,a(e.toes,-.05)),.06);for(let n of e.shapes)if(!n.loose){if(n.kind===`box`)for(let e of[-1,1])for(let r of[-1,1])for(let i of[-1,1])t(c(c(c(n.c,a(n.axes[0],e*n.size[0])),a(n.axes[1],r*n.size[1])),a(n.axes[2],i*n.size[2])),0);else t(n.a,n.ra),t(n.b,n.rb??n.ra)}}upload(e){let{gl:t}=this,n=t.createVertexArray();t.bindVertexArray(n),t.bindBuffer(t.ARRAY_BUFFER,t.createBuffer()),t.bufferData(t.ARRAY_BUFFER,e.vertices,t.STATIC_DRAW);let r=(e,n,r,i,a)=>{t.enableVertexAttribArray(e),t.vertexAttribPointer(e,n,r,i,24,a)};return r(0,3,t.UNSIGNED_SHORT,!0,0),r(1,1,t.UNSIGNED_BYTE,!0,6),r(2,1,t.UNSIGNED_BYTE,!1,7),r(3,3,t.BYTE,!0,8),r(4,2,t.UNSIGNED_SHORT,!0,12),r(6,4,t.UNSIGNED_BYTE,!0,20),t.enableVertexAttribArray(5),t.vertexAttribIPointer(5,4,t.UNSIGNED_BYTE,24,16),t.bindBuffer(t.ELEMENT_ARRAY_BUFFER,t.createBuffer()),t.bufferData(t.ELEMENT_ARRAY_BUFFER,e.index,t.STATIC_DRAW),n}build(){let{gl:e}=this;return le.map(t=>{let{data:n,index:r}=de(t),i=e.createVertexArray();e.bindVertexArray(i),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array(n),e.STATIC_DRAW);for(let[t,n,r]of[[0,3,0],[1,3,12],[2,1,24]])e.enableVertexAttribArray(t),e.vertexAttribPointer(t,n,e.FLOAT,!1,28,r);e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ELEMENT_ARRAY_BUFFER,new Uint16Array(r),e.STATIC_DRAW);let a=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,a);let o=0;return K.forEach((t,n)=>{e.enableVertexAttribArray(n+3),e.vertexAttribPointer(n+3,t,e.FLOAT,!1,84,o*4),e.vertexAttribDivisor(n+3,1),o+=t}),{kind:t,vao:i,buffer:a,indices:r.length,many:0}})}fill(e,t,n){let{gl:r}=this,i=me(t);for(let t of e){let e=i.get(t.kind);t.many=e.length/21,r.bindBuffer(r.ARRAY_BUFFER,t.buffer),r.bufferData(r.ARRAY_BUFFER,e,n)}}drawSolids(e,t){let{gl:n}=this;for(let r of e)r.many&&(t.use({lathe:+(r.kind===`plate`||r.kind===`bell`)}),n.bindVertexArray(r.vao),n.drawElementsInstanced(n.TRIANGLES,r.indices,n.UNSIGNED_SHORT,0,r.many))}picture(e,t,n){let{gl:r}=this;r.activeTexture(r.TEXTURE0+e),r.bindTexture(r.TEXTURE_2D,r.createTexture()),r.pixelStorei(r.UNPACK_COLORSPACE_CONVERSION_WEBGL,r.NONE),r.pixelStorei(r.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),r.texImage2D(r.TEXTURE_2D,0,n,r.RGBA,r.UNSIGNED_BYTE,t),r.generateMipmap(r.TEXTURE_2D),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,r.LINEAR_MIPMAP_LINEAR);for(let e of[r.TEXTURE_WRAP_S,r.TEXTURE_WRAP_T])r.texParameteri(r.TEXTURE_2D,e,r.CLAMP_TO_EDGE);let i=r.getExtension(`EXT_texture_filter_anisotropic`);i&&r.texParameterf(r.TEXTURE_2D,i.TEXTURE_MAX_ANISOTROPY_EXT,4)}shadowMap(){let{gl:e}=this;e.activeTexture(e.TEXTURE0);let t=e.createTexture();e.bindTexture(e.TEXTURE_2D,t),e.texStorage2D(e.TEXTURE_2D,1,e.DEPTH_COMPONENT24,ge,ge),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_COMPARE_MODE,e.COMPARE_REF_TO_TEXTURE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_COMPARE_FUNC,e.LEQUAL);for(let t of[e.TEXTURE_MIN_FILTER,e.TEXTURE_MAG_FILTER])e.texParameteri(e.TEXTURE_2D,t,e.LINEAR);for(let t of[e.TEXTURE_WRAP_S,e.TEXTURE_WRAP_T])e.texParameteri(e.TEXTURE_2D,t,e.CLAMP_TO_EDGE);let n=e.createFramebuffer();return e.bindFramebuffer(e.FRAMEBUFFER,n),e.framebufferTexture2D(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.TEXTURE_2D,t,0),e.drawBuffers([e.NONE]),e.readBuffer(e.NONE),e.bindFramebuffer(e.FRAMEBUFFER,null),n}furnish(e){let{gl:t}=this,n=this.build();this.fill(n,e,t.STATIC_DRAW);let r=new $(t,k,A),i=new $(t,j,M),a=new $(t,j,N);r.units({depth:0}),i.units({picture:4}),a.units({picture:4}),this.backdrop={tiles:r,lens:i,copy:a,solids:n,key:``,multi:t.createFramebuffer(),raw:t.createFramebuffer(),done:t.createFramebuffer(),colour:t.createRenderbuffer(),depth:t.createRenderbuffer(),rawTexture:t.createTexture(),doneTexture:t.createTexture()}}paintBackdrop(e,t,n,r,i){let{gl:a,backdrop:o}=this;if(!o||o.key===i)return;let s=Math.ceil(e*.75),c=Math.ceil(t*.75),l=`${s}x${c}`;if(!o.key.startsWith(`${l} `)){let e=Math.min(4,a.getParameter(a.MAX_SAMPLES));a.bindRenderbuffer(a.RENDERBUFFER,o.colour),a.renderbufferStorageMultisample(a.RENDERBUFFER,e,a.RGBA8,s,c),a.bindRenderbuffer(a.RENDERBUFFER,o.depth),a.renderbufferStorageMultisample(a.RENDERBUFFER,e,a.DEPTH_COMPONENT24,s,c),a.bindFramebuffer(a.FRAMEBUFFER,o.multi),a.framebufferRenderbuffer(a.FRAMEBUFFER,a.COLOR_ATTACHMENT0,a.RENDERBUFFER,o.colour),a.framebufferRenderbuffer(a.FRAMEBUFFER,a.DEPTH_ATTACHMENT,a.RENDERBUFFER,o.depth),a.activeTexture(a.TEXTURE4);for(let[e,t]of[[o.raw,o.rawTexture],[o.done,o.doneTexture]]){a.bindTexture(a.TEXTURE_2D,t),a.texImage2D(a.TEXTURE_2D,0,a.RGBA8,s,c,0,a.RGBA,a.UNSIGNED_BYTE,null);for(let e of[a.TEXTURE_MIN_FILTER,a.TEXTURE_MAG_FILTER])a.texParameteri(a.TEXTURE_2D,e,a.LINEAR);for(let e of[a.TEXTURE_WRAP_S,a.TEXTURE_WRAP_T])a.texParameteri(a.TEXTURE_2D,e,a.CLAMP_TO_EDGE);a.bindFramebuffer(a.FRAMEBUFFER,e),a.framebufferTexture2D(a.FRAMEBUFFER,a.COLOR_ATTACHMENT0,a.TEXTURE_2D,t,0)}}o.key=i,a.bindFramebuffer(a.FRAMEBUFFER,o.multi),a.viewport(0,0,s,c),a.clearColor(.02,.02,.024,1),a.clear(a.COLOR_BUFFER_BIT|a.DEPTH_BUFFER_BIT),a.enable(a.DEPTH_TEST),a.disable(a.BLEND),this.gear.use({...r,view:n,room:1,focus:Q}),this.drawSolids(o.solids,this.gear),o.tiles.use({...r,view:n,focus:Q}),a.bindVertexArray(this.quad),a.drawArrays(a.TRIANGLE_STRIP,0,4),a.bindFramebuffer(a.READ_FRAMEBUFFER,o.multi),a.bindFramebuffer(a.DRAW_FRAMEBUFFER,o.raw),a.blitFramebuffer(0,0,s,c,0,0,s,c,a.COLOR_BUFFER_BIT,a.NEAREST),a.disable(a.DEPTH_TEST),a.bindFramebuffer(a.FRAMEBUFFER,o.done),a.activeTexture(a.TEXTURE4),a.bindTexture(a.TEXTURE_2D,o.rawTexture),o.lens.use({pixel:[1/s,1/c],strength:c*.012}),a.drawArrays(a.TRIANGLE_STRIP,0,4)}frame(e,t,n,r,i,s){let l=[0,.7,0],u=1,d=this.room?.86:.9;for(let f=0;f<4;f++){let[f,p,m,h]=[9,-9,9,-9],[g,_,v]=[o(l,e),o(l,t),o(l,n)];for(let{p:r,r:a}of this.points){let s=i-(o(r,n)-v),c=(o(r,e)-g)/s,l=(o(r,t)-_)/s;f=Math.min(f,c-a/s),p=Math.max(p,c+a/s),m=Math.min(m,l-a/s),h=Math.max(h,l+a/s)}s!=null&&(m=(s*t[1]-_)/i);let y=Math.max((h-m)*(s==null?1:.95),(p-f)/r)/d;u=2/y,l=c(l,c(a(e,(f+p)/2*i),a(t,(s==null?(m+h)/2:m+y/2)*i)))}return{mid:l,zoom:u}}draw(e,t,n,{crop:r}={}){let{gl:o,canvas:l,man:u}=this,d=Math.min(2,window.devicePixelRatio||1),f=Math.max(1,Math.round(l.clientWidth*d)),p=Math.max(1,Math.round(l.clientHeight*d));(l.width!==f||l.height!==p)&&(l.width=f,l.height=p);let m=_e(t),h=_e(this.room?n*.62:n),g=[Math.sin(m)*Math.cos(h),Math.sin(h),Math.cos(m)*Math.cos(h)],_=s(i([0,1,0],g)),v=i(g,_),y=this.room?Q:he,{mid:b,zoom:x}=this.frame(_,v,g,f/p,y,r),S=c(b,a(g,y)),C=Z(_,v,g,S,x*p/f,x,this.room?.6:4,this.room?16:11,!0),w=_e(this.az),T=[Math.sin(w),0,Math.cos(w)],E=[Math.cos(w),0,-Math.sin(w)],D=(e,t,n)=>s(c(c(a(E,e),[0,t,0]),a(T,n))),O=(this.az%360+540)%360-180,k=D((Math.abs(O)>92?-1:1)*(O<0?1:-1)*.5,1.05,.85),A={eye:S,sun:k,rimA:D(.95,.5,-.8),rimB:D(-.95,.35,-.85),...this.room?{sunColor:[1.95,1.84,1.7],rimColor:[.9,.98,1.1],sky:[.34,.355,.38],ground:[.13,.125,.12],exposure:.86}:{sunColor:[2,1.9,1.78],rimColor:[.85,.82,1.1],sky:[.4,.4,.46],ground:[.2,.17,.25],exposure:.9}},j=s(i([0,1,0],k)),M=Math.max(1.15,Math.min(1.9,this.reach+.15)),N=Z(j,i(k,j),k,c([0,.75,0],a(k,4)),1/M,1/M,0,8,!1);this.paintBackdrop(f,p,C,A,`${Math.ceil(f*.75)}x${Math.ceil(p*.75)} ${C.map(e=>e.toFixed(4)).join()}`);let P=this.scene(e);this.fill(this.solids,P.shapes,o.DYNAMIC_DRAW);let F={bones:this.bones(P.body),lo:u.lo,span:[0,1,2].map(e=>u.hi[e]-u.lo[e])},ee=()=>{o.bindVertexArray(this.skin),o.drawElements(o.TRIANGLES,u.triangles*3,o.UNSIGNED_SHORT,0)};o.enable(o.DEPTH_TEST),o.disable(o.BLEND),o.bindFramebuffer(o.FRAMEBUFFER,this.shadow),o.viewport(0,0,ge,ge),o.clear(o.DEPTH_BUFFER_BIT),this.depthBody.use({...F,light:N}),ee(),this.depthGear.use({light:N}),this.drawSolids(this.solids,this.depthGear),o.bindFramebuffer(o.FRAMEBUFFER,null),o.viewport(0,0,f,p),o.clearColor(0,0,0,+!!this.room),o.clear(o.COLOR_BUFFER_BIT|o.DEPTH_BUFFER_BIT),this.backdrop&&(o.disable(o.DEPTH_TEST),o.activeTexture(o.TEXTURE4),o.bindTexture(o.TEXTURE_2D,this.backdrop.doneTexture),this.backdrop.copy.use({}),o.bindVertexArray(this.quad),o.drawArrays(o.TRIANGLE_STRIP,0,4),o.enable(o.DEPTH_TEST));let I=this.room?{cloth:[.028,.03,.036],shoe:[.05,.052,.058],sock:[.5,.5,.52]}:{cloth:[.035,.037,.045],shoe:[.06,.062,.07],sock:[.55,.55,.57]};this.body.use({...A,...F,...I,view:C,light:N,hot:[.86,.06,.022]}),ee(),this.gear.use({...A,view:C,light:N,room:0,focus:Q}),this.drawSolids(this.solids,this.gear),o.enable(o.BLEND),o.blendFunc(o.ONE,o.ONE_MINUS_SRC_ALPHA),this.floor.use({...A,view:C,light:N,disc:[0,P.floor??0,0,M*1.05],shade:this.room?[.012,.012,.014,.72]:[.05,.015,.2,.5]}),o.bindVertexArray(this.quad),o.drawArrays(o.TRIANGLE_STRIP,0,4)}release(){this.gl.getExtension(`WEBGL_lose_context`)?.loseContext()}};export{ve as FigureView};