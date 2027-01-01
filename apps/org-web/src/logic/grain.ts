import type { DrawGrain } from "@/types/grain.types";

const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

/** The `wash` of the website's grained gradients (withnora.run, src/components/aurora/grain-canvas.tsx): light falling from the top right. */
const FRAGMENT = `precision highp float;
uniform vec2 r;uniform float t,gr,s;uniform vec3 c0,c1,c2,c3;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
vec3 ramp(float v){v=clamp(v,0.,1.)*3.;if(v<1.)return mix(c0,c1,v);if(v<2.)return mix(c1,c2,v-1.);return mix(c2,c3,v-2.);}
void main(){
  vec2 fc=gl_FragCoord.xy,uv=fc/r;float asp=r.x/r.y;vec2 o=vec2(uv.x*asp,uv.y)+s*vec2(3.1,1.7);
  vec2 q=vec2(fbm(o*1.3+t*.05),fbm(o*1.3+vec2(5.2,1.3)-t*.04));
  float g=h(fc+fract(t))-.5;
  float d=length(vec2((uv.x-1.02)*min(asp,3.2)*.62,(uv.y-1.1)*1.1))+(q.x-.5)*.9;
  gl_FragColor=vec4(ramp(smoothstep(1.25,.05,d)*(.45+1.1*q.y)+g*.012)+g*gr,1.);
}`;

/** Draws the wash into `canvas`, or null where WebGL is unavailable and the page keeps its plain background. */
export function createGrain(canvas: HTMLCanvasElement): DrawGrain | null {
  const gl = canvas.getContext("webgl", { antialias: false });
  if (gl === null) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (shader === null) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  const at = { size: uniform("r"), time: uniform("t"), grain: uniform("gr"), seed: uniform("s") };
  const stops = [uniform("c0"), uniform("c1"), uniform("c2"), uniform("c3")];

  return ({ colors, grain, seed }, time) => {
    // One canvas pixel per CSS pixel keeps the grain crisp. Capped so a large screen stays cheap to fill.
    const scale = Math.min(1, 1920 / Math.max(canvas.clientWidth, 1));
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    stops.forEach((stop, index) => gl.uniform3fv(stop, colors[index] ?? [0, 0, 0]));
    gl.uniform2f(at.size, width, height);
    gl.uniform1f(at.time, time);
    gl.uniform1f(at.grain, grain);
    gl.uniform1f(at.seed, seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/** A six- or three-digit hex colour as the 0 to 1 channels WebGL takes; the build shortens `#ffffff` to `#fff`. */
export function hexChannels(hex: string): readonly [number, number, number] {
  const digits = hex.trim().slice(1);
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}
