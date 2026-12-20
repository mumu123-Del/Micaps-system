import { standard, type Palette } from './idvPalette';
import { z } from 'zod';

export const volumeSchema = z
  .object({
    field: z.string().max(240),
    unit: z.string().max(120),
    valid: z.string().max(120),
    projection: z.string().max(240),
    width: z.int().min(2).max(256),
    height: z.int().min(2).max(256),
    levels: z.array(z.number()).min(2).max(256),
    source: z
      .object({
        key: z.enum(['temperature', 'humidity', 'height', 'u', 'v']),
        run: z.string().max(30),
        lead: z.int().min(0).max(168),
      })
      .optional(),
    globe: z.boolean().optional(),
    vertical: z.enum(['geopotential', 'isobaric']).optional(),
    levelUnit: z.string().max(120),
    values: z.array(z.number().nullable()).max(400000),
  })
  .refine(
    (v) => v.width * v.height * v.levels.length === v.values.length && v.values.some((x) => x !== null),
    '体场尺寸错误或全部缺测',
  );
export type Volume = z.infer<typeof volumeSchema>;

const vertex = `#version 300 es
out vec2 screen;
void main(){
  screen=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(screen,0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D field;
uniform float yaw,tilt,cut,density;
uniform sampler3D detail;
uniform vec2 lower;
uniform float zoom;
uniform bool refined;
uniform bool surface,globe;
in vec2 screen;
out vec4 pixel;
float value(vec3 p){
  vec3 n=vec3(textureSize(field,0));
  vec3 uv=(clamp(p,0.,1.)*(n-1.)+.5)/n;
  if(globe){
    vec3 q=p-.5;float r=length(q);
    if(r<.31||r>.495)return -1.;
    float lon=length(q.xy)<1.e-7?0.:atan(q.y,q.x)/6.28318530718;
    float lat=.5+asin(clamp(q.z/r,-1.,1.))/3.14159265359;
    uv=vec3(lon+.5/n.x,(lat*(n.y-1.)+.5)/n.y,((r-.31)/.185*(n.z-1.)+.5)/n.z);
    if(refined){
      vec3 size=vec3(textureSize(detail,0));
      vec2 cell=(vec2(fract(lon)*360.,lat*180.-90.)-lower)*4.;
      if(all(greaterThanEqual(cell,vec2(0.)))&&all(lessThanEqual(cell,size.xy-1.))){
        vec2 fine=texture(detail,vec3((cell+.5)/size.xy,uv.z)).rg;
        if(fine.g<.999)return -1.;
        vec2 edge=min(cell,size.xy-1.-cell);
        float w=smoothstep(0.,4.,min(edge.x,edge.y));
        vec2 coarse=texture(field,uv).rg;
        return coarse.g<.999?fine.r:mix(coarse.r,fine.r,w);
      }
    }
  }
  vec2 samplePair=texture(field,uv).rg;
  return samplePair.g<.999?-1.:samplePair.r;
}
uniform sampler2D colors;
vec4 palette(float t){float n=float(textureSize(colors,0).x);return texture(colors,vec2((.5+t*(n-1.))/n,.5));}
void main(){
  vec3 right=vec3(cos(yaw),sin(yaw),0.);
  vec3 eye=vec3(sin(yaw)*cos(tilt),-cos(yaw)*cos(tilt),sin(tilt));
  vec3 up=cross(eye,right);
  vec3 origin=vec3(.5)+(globe?.54/zoom:.89)*(right*screen.x+up*screen.y)+eye*1.6;
  vec3 ray=-eye;
  vec3 inv=1./mix(ray,vec3(.000001),lessThan(abs(ray),vec3(.000001)));
  vec3 a=-origin*inv,b=(1.-origin)*inv,lo=min(a,b),hi=max(a,b);
  float start=max(max(lo.x,lo.y),lo.z),end=min(min(hi.x,hi.y),hi.z);
  vec4 acc=vec4(0.);
  float prev=-1.;
  for(int i=0;i<=384;i++){
    if(end<=start||acc.a>.99)break;
    float stride=(end-start)/384.;
    vec3 p=origin+ray*(start+float(i)*stride);
    if(globe&&length(p-.5)<.31){acc.rgb+=(1.-acc.a)*vec3(.07,.14,.21);acc.a=1.;break;}
    float v=value(p);
    if(surface){
      if(prev>=0.&&v>=0.&&prev!=v&&(prev-cut)*(v-cut)<=0.){
        p-=ray*stride*((v-cut)/(v-prev));
        vec3 d=1./vec3(textureSize(field,0));
        vec3 g=vec3(value(p+vec3(d.x,0,0))-value(p-vec3(d.x,0,0)),value(p+vec3(0,d.y,0))-value(p-vec3(0,d.y,0)),value(p+vec3(0,0,d.z))-value(p-vec3(0,0,d.z)))/d;
        float light=.35+.65*abs(dot(g/max(length(g),.00001),normalize(eye+up*.5)));
        vec4 c=palette(cut);acc=vec4(c.rgb*light*c.a,c.a);break;
      }
    }else if(v>=cut){
      float alpha=1.-exp(-density*stride*(.1+v));
      vec4 c=palette(v);acc+=(1.-acc.a)*vec4(c.rgb,1.)*alpha*c.a;
    }
    prev=v;
  }
  pixel=vec4(acc.rgb+(1.-acc.a)*vec3(.03,.06,.11),1.);
}`;

export function createRenderer(canvas: HTMLCanvasElement, data: Volume, min: number, max: number) {
  const gl = canvas.getContext('webgl2', { alpha: false });
  if (!gl) throw Error('三维视图需要 WebGL 2，请开启硬件加速。');
  const program = gl.createProgram(),
    colors = gl.createTexture(),
    detail = gl.createTexture(),
    texture = gl.createTexture();
  function dispose() {
    gl!.deleteTexture(detail);
    gl!.deleteTexture(colors);
    gl!.deleteTexture(texture);
    gl!.useProgram(null);
    gl!.deleteProgram(program);
  }
  try {
    for (const [kind, code] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader) || '着色器不可用');
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('WebGL 程序链接失败');
    gl.useProgram(program);
    const bytes = new Uint8Array(data.values.length * 2);
    data.values.forEach((v, i) => {
      if (v !== null) {
        bytes[i * 2] = Math.round((255 * (v - min)) / (max - min || 1));
        bytes[i * 2 + 1] = 255;
      }
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage3D(
      gl.TEXTURE_3D,
      0,
      gl.RG8,
      data.width,
      data.height,
      data.levels.length,
      0,
      gl.RG,
      gl.UNSIGNED_BYTE,
      bytes,
    );
    if (gl.getError() !== gl.NO_ERROR) throw Error('无法分配三维纹理');
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_3D, detail);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, 1, 1, 1, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(2));
    gl.uniform1i(gl.getUniformLocation(program, 'detail'), 2);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, colors);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, 'globe'), Number(!!data.globe));
    gl.uniform1i(gl.getUniformLocation(program, 'colors'), 1);
    let previous: Palette | undefined;
    return {
      dispose,
      refine(fine: Volume | null, lon: number, lat: number) {
        gl.uniform1i(gl.getUniformLocation(program, 'refined'), 0);
        if (!fine) return;
        const buf = new Uint8Array(fine.values.length * 2);
        fine.values.forEach((v, i) => {
          if (v !== null) {
            buf[2 * i] = Math.min(255, Math.max(0, Math.round(((v - min) * 255) / (max - min || 1))));
            buf[2 * i + 1] = 255;
          }
        });
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage3D(
          gl.TEXTURE_3D,
          0,
          gl.RG8,
          fine.width,
          fine.height,
          fine.levels.length,
          0,
          gl.RG,
          gl.UNSIGNED_BYTE,
          buf,
        );
        gl.activeTexture(gl.TEXTURE1);
        if (gl.getError() !== gl.NO_ERROR) throw Error();
        gl.uniform2f(gl.getUniformLocation(program, 'lower'), lon, lat);
        gl.uniform1i(gl.getUniformLocation(program, 'refined'), 1);
      },
      draw(
        yaw: number,
        tilt: number,
        cut: number,
        density: number,
        surface: boolean,
        palette = standard,
        zoom = 1,
      ) {
        gl.uniform1f(gl.getUniformLocation(program, 'zoom'), zoom);
        if (previous !== palette) {
          const n = palette.channels[0].length;
          const pixels = Uint8Array.from({ length: n * 4 }, (_, i) =>
            Math.round(255 * (palette.channels[i % 4]?.[i >> 2] ?? 1)),
          );
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          previous = palette;
        }
        for (const [name, v] of Object.entries({
          yaw: (yaw * Math.PI) / 180,
          tilt: (tilt * Math.PI) / 180,
          cut,
          density,
        }))
          gl.uniform1f(gl.getUniformLocation(program, name), v);
        gl.uniform1i(gl.getUniformLocation(program, 'surface'), Number(surface));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  } catch (e) {
    dispose();
    throw e;
  }
}
