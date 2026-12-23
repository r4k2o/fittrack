import{a as e,c as t,i as n,n as r,o as i,r as a,s as o,t as s}from"./vec-B5ZVMASh.js";var c=[`cone`,`rod`,`box`],l=`#version 300 es
layout(location=0) in vec3 corner; layout(location=1) in vec3 normal;
layout(location=2) in vec3 c; layout(location=3) in vec3 ax; layout(location=4) in vec3 ay; layout(location=5) in vec3 az;
layout(location=6) in vec3 halfSize; layout(location=7) in vec2 radii; layout(location=8) in vec4 paint;
vec3 place() {
  vec3 q = corner * halfSize + normal * mix(radii.x, radii.y, corner.y * 0.5 + 0.5);
  return c + ax * q.x + ay * q.y + az * q.z;
}`,u=`${l}
uniform mat4 view, light;
out vec3 n; out vec3 p; out vec4 col; out vec4 s;
void main() {
  p = place();
  n = ax * normal.x + ay * normal.y + az * normal.z;
  col = paint;
  s = light * vec4(p, 1.0);
  gl_Position = view * vec4(p, 1.0);
}`,d=`
precision highp float; precision highp sampler2DShadow;
uniform sampler2DShadow depth;
const vec2 DISC[12] = vec2[12](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float lit(vec4 s, float blur, float bias) {
  vec3 q = s.xyz * 0.5 + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0;
  float sum = 0.0;
  for (int i = 0; i < 12; i++) sum += texture(depth, vec3(q.xy + DISC[i] * blur, q.z - bias));
  return sum / 12.0;
}`,f=`#version 300 es
${d}
uniform vec3 sun, rim, back;
in vec3 n; in vec3 p; in vec4 col; in vec4 s;
out vec4 frag;
void main() {
  vec3 N = normalize(n);
  float sh = lit(s, 0.004, 0.004);
  float lam = max(0.0, dot(N, sun));
  float wrap = max(0.0, dot(N, sun) * 0.6 + 0.4);
  float sky = 0.5 + 0.5 * N.y;
  float spec = pow(max(0.0, dot(N, normalize(sun + back))), 38.0) * sh;
  float edge = pow(max(0.0, dot(N, rim)), 2.0) * pow(1.0 - max(0.0, dot(N, back)), 1.5);
  float key = 0.86 * (0.72 * lam * sh + 0.28 * wrap * (0.45 + 0.55 * sh));
  vec3 amb = vec3(0.27, 0.24, 0.36) + vec3(0.13, 0.14, 0.14) * sky;
  float ao = 0.62 + 0.38 * mix(sky, 1.0, sh);
  vec3 rgb = col.rgb * (key * 1.12 + amb * ao) + col.a * spec + edge * 0.35 * vec3(0.8, 0.72, 1.0) * (0.25 + col.rgb);
  frag = vec4(pow(clamp(rgb, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`,p=`${l}
uniform mat4 light;
void main() { gl_Position = light * vec4(place(), 1.0); }`,m=`#version 300 es
precision mediump float;
void main() {}`,h=`#version 300 es
layout(location=0) in vec2 at;
uniform mat4 view, light; uniform vec4 disc;
out vec4 s; out vec2 q;
void main() {
  q = at;
  vec3 p = vec3(disc.x + at.x * disc.w, disc.y, disc.z + at.y * disc.w);
  s = light * vec4(p, 1.0);
  gl_Position = view * vec4(p, 1.0);
}`,g=`#version 300 es
${d}
in vec4 s; in vec2 q; out vec4 frag;
void main() {
  float dark = 1.0 - 0.5 * lit(s, 0.007, 0.002) - 0.5 * lit(s, 0.022, 0.002);
  float a = 0.44 * dark * clamp((1.0 - length(q)) * 2.2, 0.0, 1.0);
  frag = vec4(vec3(0.05, 0.015, 0.2) * a, a);
}`;function _(e){let t=[],n=[],r=(e,r)=>{let i=t.length/6;for(let n of e)for(let e=0;e<=r;e++)t.push(...n.corner(e),...n.normal(e));for(let t=0;t+1<e.length;t++)for(let e=0;e<r;e++){let a=i+t*(r+1)+e,o=a+r+1;n.push(a,o,a+1,a+1,o,o+1)}};if(e===`box`){let e=e=>{let t=e%16,n=Math.floor(t/4),r=(n+t%4/3)*Math.PI/2;return{x:Math.cos(r),z:Math.sin(r),cx:n===0||n===3?1:-1,cz:n<2?1:-1}},t=[];for(let n of[-1,1]){let r={corner:()=>[0,n,0],normal:()=>[0,n,0]},i=Array.from({length:4},(t,r)=>{let i=n*r/3*(Math.PI/2);return{corner:t=>[e(t).cx,n,e(t).cz],normal:t=>[e(t).x*Math.cos(i),Math.sin(i),e(t).z*Math.cos(i)]}});t.push(...n<0?[r,...i.reverse()]:[...i,r])}r(t,16)}else{let t=e===`cone`?20:32,n=e=>[Math.cos(e/t*2*Math.PI),Math.sin(e/t*2*Math.PI)],i=[];for(let t of[-1,1]){let r=e===`cone`?6:2,a=Array.from({length:r+1},(i,a)=>{let o=t*a/r*(Math.PI/2);return{corner:r=>e===`cone`?[0,t,0]:[n(r)[0],t,n(r)[1]],normal:e=>[n(e)[0]*Math.cos(o),Math.sin(o),n(e)[1]*Math.cos(o)]}}),o={corner:()=>[0,t,0],normal:()=>[0,t,0]},s=e===`rod`?[...a,o]:a;i.push(...t<0?s.reverse():s)}r(i,t)}return{data:t,index:n}}var v=new Map;function y(e){let t=v.get(e);return t||(t=[1,3,5].map(t=>(parseInt(e.slice(t,t+2),16)/255)**2.2),v.set(e,t)),t}function b(i){let a=[...y(i.color),i.body?.16:.32];if(i.kind===`box`){let[e,t,n]=i.size,r=i.round??.03;return[...i.c,...i.axes.flat(),e-r,t-r,n-r,r,r,...a]}let s=i.a,c=i.b,l=t(c,s),u=n(l)<1e-6?[0,1,0]:o(l),d=o(r(Math.abs(u[1])>.9?[1,0,0]:[0,1,0],u)),f=r(d,u),p=n(l)/2,m=e(s,c,.5);if(i.kind===`rod`){let e=Math.min(.012,i.ra*.4);return[...m,...d,...u,...f,i.ra-e,Math.max(0,p-e),i.ra-e,e,e,...a]}let h=i.weight?.01:0;return[...m,...d,...u,...f,0,p,0,i.ra+h,(i.rb??i.ra)+h,...a]}function x(e,t,n,r,i,o,s,c,l){let u=[-a(e,r),-a(t,r),-a(n,r)],d=l?-(c+s)/(c-s):-2/(c-s),f=l?-2*c*s/(c-s):-(c+s)/(c-s),p=r=>[e[r]*i,t[r]*o,n[r]*d,l?-n[r]:0];return[...p(0),...p(1),...p(2),u[0]*i,u[1]*o,u[2]*d+f,l?-u[2]:1]}var S=7,C=1024,w=class{gl;body;depth;ground;meshes=[];floorVao;shadow;points=[];canvas;scene;constructor(e,t){this.canvas=e,this.scene=t;let n=e.getContext(`webgl2`,{alpha:!0,antialias:!0,premultipliedAlpha:!0});if(!n)throw Error(`WebGL2 is missing`);this.gl=n,this.body=this.program(u,f),this.depth=this.program(p,m),this.ground=this.program(h,g);for(let e of c){let{data:t,index:r}=_(e),i=n.createVertexArray();n.bindVertexArray(i),n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,new Float32Array(t),n.STATIC_DRAW);for(let e of[0,1])n.enableVertexAttribArray(e),n.vertexAttribPointer(e,3,n.FLOAT,!1,24,e*12);n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ELEMENT_ARRAY_BUFFER,new Uint16Array(r),n.STATIC_DRAW);let a=n.createBuffer();n.bindBuffer(n.ARRAY_BUFFER,a);let o=0;[3,3,3,3,3,2,4].forEach((e,t)=>{n.enableVertexAttribArray(t+2),n.vertexAttribPointer(t+2,e,n.FLOAT,!1,84,o*4),n.vertexAttribDivisor(t+2,1),o+=e}),this.meshes.push({kind:e,vao:i,instances:a,count:r.length})}this.floorVao=n.createVertexArray(),n.bindVertexArray(this.floorVao),n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),n.STATIC_DRAW),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0);let r=n.createTexture();n.bindTexture(n.TEXTURE_2D,r),n.texStorage2D(n.TEXTURE_2D,1,n.DEPTH_COMPONENT24,C,C),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_COMPARE_FUNC,n.LEQUAL);for(let e of[n.TEXTURE_MIN_FILTER,n.TEXTURE_MAG_FILTER])n.texParameteri(n.TEXTURE_2D,e,n.LINEAR);for(let e of[n.TEXTURE_WRAP_S,n.TEXTURE_WRAP_T])n.texParameteri(n.TEXTURE_2D,e,n.CLAMP_TO_EDGE);this.shadow=n.createFramebuffer(),n.bindFramebuffer(n.FRAMEBUFFER,this.shadow),n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,r,0),n.drawBuffers([n.NONE]),n.readBuffer(n.NONE),n.bindFramebuffer(n.FRAMEBUFFER,null);for(let e=0;e<=8;e++)for(let n of t(e/8).shapes)if(!n.loose){if(n.kind===`box`)for(let e of[-1,1])for(let t of[-1,1])for(let r of[-1,1])this.points.push({p:s(s(s(n.c,i(n.axes[0],e*n.size[0])),i(n.axes[1],t*n.size[1])),i(n.axes[2],r*n.size[2])),r:0});else this.points.push({p:n.a,r:n.ra},{p:n.b,r:n.rb??n.ra})}}program(e,t){let{gl:n}=this,r=n.createProgram();for(let[i,a]of[[n.VERTEX_SHADER,e],[n.FRAGMENT_SHADER,t]]){let e=n.createShader(i);n.shaderSource(e,a),n.compileShader(e),n.attachShader(r,e)}if(n.linkProgram(r),!n.getProgramParameter(r,n.LINK_STATUS))throw Error(n.getProgramInfoLog(r)||`The shader does not compile`);return r}draw(e,t,n){let{gl:l,canvas:u}=this,d=Math.min(2,window.devicePixelRatio||1),f=Math.max(1,Math.round(u.clientWidth*d)),p=Math.max(1,Math.round(u.clientHeight*d));(u.width!==f||u.height!==p)&&(u.width=f,u.height=p);let m=t*Math.PI/180,h=n*Math.PI/180,g=[Math.sin(m)*Math.cos(h),Math.sin(h),Math.cos(m)*Math.cos(h)],_=o(r([0,1,0],g)),v=r(g,_),[y,w,T,E,D]=[9,-9,9,-9,0];for(let{p:e,r:t}of this.points){let n=a(e,_),r=a(e,v);y=Math.min(y,n-t),w=Math.max(w,n+t),T=Math.min(T,r-t),E=Math.max(E,r+t),D=Math.max(D,Math.hypot(e[0],e[2])+t)}let O=Math.max(E-T,(w-y)*p/f)/.88,k=s(i(_,(y+w)/2),i(v,(T+E)/2)),A=14/O,j=x(_,v,g,s(k,i(g,S)),A*p/f,A,4,11,!0),M=o(s(s(i(_,-.5),[0,1.05,0]),i(g,.7))),N=o(s(s(i(_,.9),[0,.35,0]),i(g,-.75))),P=o(r([0,1,0],M)),F=Math.max(1.15,D+.25),I=x(P,r(M,P),M,s([0,.7,0],i(M,4)),1/F,1/F,0,8,!1),L=this.scene(e);for(let e of this.meshes){let t=L.shapes.filter(t=>t.kind===e.kind);l.bindBuffer(l.ARRAY_BUFFER,e.instances),l.bufferData(l.ARRAY_BUFFER,new Float32Array(t.flatMap(b)),l.DYNAMIC_DRAW)}let R=new Map(c.map(e=>[e,L.shapes.filter(t=>t.kind===e).length])),z=()=>{for(let e of this.meshes)l.bindVertexArray(e.vao),l.drawElementsInstanced(l.TRIANGLES,e.count,l.UNSIGNED_SHORT,0,R.get(e.kind))},B=(e,t,n)=>l.uniformMatrix4fv(l.getUniformLocation(e,t),!1,n),V=(e,t,n)=>l.uniform3fv(l.getUniformLocation(e,t),n);l.enable(l.DEPTH_TEST),l.disable(l.BLEND),l.bindFramebuffer(l.FRAMEBUFFER,this.shadow),l.viewport(0,0,C,C),l.clear(l.DEPTH_BUFFER_BIT),l.useProgram(this.depth),B(this.depth,`light`,I),z(),l.bindFramebuffer(l.FRAMEBUFFER,null),l.viewport(0,0,f,p),l.clearColor(0,0,0,0),l.clear(l.COLOR_BUFFER_BIT|l.DEPTH_BUFFER_BIT),l.useProgram(this.body),B(this.body,`view`,j),B(this.body,`light`,I),V(this.body,`sun`,M),V(this.body,`rim`,N),V(this.body,`back`,g),z(),l.enable(l.BLEND),l.blendFunc(l.ONE,l.ONE_MINUS_SRC_ALPHA),l.useProgram(this.ground),B(this.ground,`view`,j),B(this.ground,`light`,I),l.uniform4f(l.getUniformLocation(this.ground,`disc`),0,L.floor??0,0,F*1.05),l.bindVertexArray(this.floorVao),l.drawArrays(l.TRIANGLE_STRIP,0,4)}release(){this.gl.getExtension(`WEBGL_lose_context`)?.loseContext()}};export{w as FigureView};