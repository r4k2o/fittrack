// The light of the gym: a warm key light from the front, two cool lights from behind that
// draw the outline of the muscles, and a ceiling of light strips that steel reflects.

const HEAD = `#version 300 es
precision highp float; precision highp sampler2DShadow;
/** 1 below a, 0 above b. */
float below(float a, float b, float x) { return 1.0 - smoothstep(a, b, x); }`

/** Colours are linear until here. */
const FILM = `
vec3 film(vec3 x) {
  x *= exposure;
  x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return pow(clamp(x, 0.0, 1.0), vec3(1.0 / 2.2));
}`

const LIGHT = `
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
}`

export const BODY_VS = `#version 300 es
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
}`

export const BODY_FS = `${HEAD}
${LIGHT}
${FILM}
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
}`

const PLACE = `#version 300 es
precision highp float;
layout(location=0) in vec3 corner; layout(location=1) in vec3 normal; layout(location=2) in float bare;
layout(location=3) in vec3 c; layout(location=4) in vec3 ax; layout(location=5) in vec3 ay; layout(location=6) in vec3 az;
layout(location=7) in vec3 halfSize; layout(location=8) in vec2 radii; layout(location=9) in vec4 paint;
uniform float lathe;
vec3 local() { return corner * halfSize + normal * mix(radii.x, radii.y, corner.y * 0.5 + 0.5) * (1.0 - lathe); }
vec3 place(vec3 q) { return c + ax * q.x + ay * q.y + az * q.z; }`

export const GEAR_VS = `${PLACE}
uniform mat4 view, light;
out vec3 n; out vec3 p; out vec3 q; out vec3 size; out vec4 col; out float metal; out vec4 s;
void main() {
  q = local(); p = place(q); size = halfSize + radii.x;
  vec3 m = normalize(mix(normal, normal / max(halfSize, vec3(1e-4)) * min(halfSize.x, halfSize.y), lathe));
  n = ax * m.x + ay * m.y + az * m.z;
  col = paint; metal = bare;
  s = light * vec4(p + normalize(n) * 0.004, 1.0);
  gl_Position = view * vec4(p, 1.0);
}`

export const GEAR_FS = `${HEAD}
${LIGHT}
${FILM}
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
}`

export const DEPTH_BODY_VS = BODY_VS.replace('gl_Position = view * vec4(p, 1.0);', 'gl_Position = light * vec4(p, 1.0);')
export const DEPTH_GEAR_VS = `${PLACE}
uniform mat4 light;
void main() { gl_Position = light * vec4(place(local()), 1.0); }`
export const DEPTH_FS = `#version 300 es
precision mediump float;
void main() {}`

/** The floor under the figure only darkens what is behind it. */
export const FLOOR_VS = `#version 300 es
layout(location=0) in vec2 at;
uniform mat4 view, light; uniform vec4 disc;
out vec4 s; out vec2 q;
void main() {
  q = at;
  vec3 p = vec3(disc.x + at.x * disc.w, disc.y, disc.z + at.y * disc.w);
  s = light * vec4(p, 1.0);
  gl_Position = view * vec4(p, 1.0);
}`
export const FLOOR_FS = `${HEAD}
${LIGHT}
uniform vec4 shade;
in vec4 s; in vec2 q; out vec4 frag;
void main() {
  float dark = 1.0 - 0.5 * lit(s, 0.005, 0.0015) - 0.5 * lit(s, 0.02, 0.0015);
  float a = shade.a * dark * clamp((1.0 - length(q)) * 2.6, 0.0, 1.0);
  frag = vec4(shade.rgb * a, a);
}`

/** The rubber floor of the gym, in tiles. */
export const TILES_VS = `#version 300 es
layout(location=0) in vec2 at;
uniform mat4 view;
out vec3 p;
void main() { p = vec3(at.x * 7.0, -0.001, at.y * 7.0); gl_Position = view * vec4(p, 1.0); }`
export const TILES_FS = `${HEAD}
${LIGHT}
${FILM}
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
}`

export const SCREEN_VS = `#version 300 es
layout(location=0) in vec2 at; out vec2 q;
void main() { q = at * 0.5 + 0.5; gl_Position = vec4(at, 0.0, 1.0); }`
/** What is out of focus blurs, and the picture gets darker towards its edges. */
export const LENS_FS = `#version 300 es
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
}`
export const COPY_FS = `#version 300 es
precision mediump float;
uniform sampler2D picture; in vec2 q; out vec4 frag;
void main() { frag = texture(picture, q); }`
