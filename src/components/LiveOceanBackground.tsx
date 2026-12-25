import { useEffect, useRef, useState } from 'react';
import { ASSETS } from '../lib/assets';

interface LiveOceanBackgroundProps {
  enabled?: boolean;
}

const VERTEX_SHADER = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vUv;

  uniform sampler2D uTex;
  uniform float uTime;
  uniform vec2 uRes;
  uniform vec2 uImgRes;

  // Aspect-preserving cover UV with gentle cinematic camera drift
  vec2 coverUv(vec2 uv, float t) {
    float screenAspect = uRes.x / max(uRes.y, 1.0);
    float imgAspect = uImgRes.x / max(uImgRes.y, 1.0);
    vec2 s = uv - 0.5;
    if (screenAspect > imgAspect) {
      s.y *= imgAspect / screenAspect;
    } else {
      s.x *= screenAspect / imgAspect;
    }
    // Gentle underwater gimbal zoom & float
    float zoom = 1.08 + 0.032 * sin(t * 0.14);
    s /= zoom;
    s.x += sin(t * 0.11) * 0.018;
    s.y += cos(t * 0.09) * 0.011;
    return s + 0.5;
  }

  // Smooth animated water caustics interference pattern
  float caustics(vec2 p, float t) {
    vec2 i = p;
    float c = 0.0;
    float inten = 0.055;
    for (int n = 0; n < 3; n++) {
      float fn = float(n + 1);
      float nt = t * (0.45 + fn * 0.12);
      i = p + vec2(
        cos(nt - i.x * 1.15) + sin(nt + i.y * 1.25),
        sin(nt - i.y * 1.2) + cos(nt + i.x * 1.1)
      );
      float d = length(vec2(
        p.x / (sin(i.x + nt) / inten + 0.001),
        p.y / (cos(i.y + nt) / inten + 0.001)
      ));
      c += 1.0 / max(d, 0.25);
    }
    c /= 3.0;
    c = 1.12 - pow(clamp(c, 0.0, 2.0), 1.35);
    return clamp(pow(abs(c), 4.2), 0.0, 1.0);
  }

  void main() {
    float t = uTime;
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y); // flip Y so top = 0, bottom = 1

    // Real-time optical water refraction (stronger on Snell's window surface, gentle on corals)
    float surfaceMask = smoothstep(0.46, 0.0, uv.y);
    float midMask = 0.22 + 0.78 * surfaceMask;

    vec2 wave = vec2(
      sin(uv.y * 26.0 + t * 1.35 + uv.x * 8.0) * 0.0021 +
      sin(uv.y * 54.0 - t * 2.05 + uv.x * 19.0) * 0.0009,
      cos(uv.x * 22.0 + t * 1.1 + uv.y * 9.0) * 0.0018 +
      sin(uv.x * 46.0 - t * 1.65) * 0.0007
    ) * midMask;

    // Gentle coral swaying ripple at the bottom edges
    float coralSway = smoothstep(0.55, 1.0, uv.y) * 0.0012;
    wave.x += sin(t * 0.9 + uv.x * 14.0 + uv.y * 6.0) * coralSway;

    vec2 texUv = coverUv(uv + wave, t);
    texUv = clamp(texUv, vec2(0.002), vec2(0.998));

    // Tiny chromatic dispersion shimmer near bright refracting surface waves
    float chroma = surfaceMask * 0.0014;
    float r = texture2D(uTex, clamp(texUv + vec2(chroma, 0.0), 0.002, 0.998)).r;
    float g = texture2D(uTex, texUv).g;
    float b = texture2D(uTex, clamp(texUv - vec2(chroma, 0.0), 0.002, 0.998)).b;
    vec3 col = vec3(r, g, b);

    // Dynamic volumetric sunlight god rays fanning down from top-center sun break
    vec2 sunPos = vec2(0.50 + sin(t * 0.16) * 0.03, -0.06);
    vec2 toSun = uv - sunPos;
    float distSun = length(toSun);
    float angle = atan(toSun.x, max(toSun.y, 0.02));
    float ray1 = pow(max(0.0, sin(angle * 13.0 + t * 0.28)), 5.0);
    float ray2 = pow(max(0.0, sin(angle * 21.0 - t * 0.22 + 1.4)), 7.0);
    float ray3 = pow(max(0.0, cos(angle * 9.0 + t * 0.17)), 4.0);
    float rays = (ray1 * 0.55 + ray2 * 0.35 + ray3 * 0.32)
      * smoothstep(1.25, 0.06, distSun)
      * smoothstep(0.95, 0.02, uv.y)
      * smoothstep(0.0, 0.06, uv.y);

    col += vec3(0.55, 0.88, 1.0) * rays * 0.24;

    // Dancing caustic light web cast over the coral reef floor & mid-water
    float causticMask = smoothstep(0.32, 0.95, uv.y);
    float cVal = caustics(uv * vec2(4.2, 2.8) + vec2(sin(t * 0.15) * 0.2, 0.0), t);
    col += vec3(0.38, 0.88, 0.98) * cVal * causticMask * 0.19;

    // Subtle sunlit surface glint pulse right along Snell's window
    float surfacePulse = surfaceMask * (0.5 + 0.5 * sin(uv.x * 18.0 + t * 1.4) * cos(uv.x * 11.0 - t * 0.9));
    col += vec3(0.45, 0.86, 1.0) * surfacePulse * 0.07;

    // Rich cinema grading + subtle edge vignette so UI cards pop cleanly
    vec2 vDist = uv - 0.5;
    float vig = smoothstep(0.92, 0.25, length(vDist * vec2(1.05, 0.95)));
    col = mix(col * vec3(0.56, 0.72, 0.86), col, 0.62 + 0.38 * vig);
    col *= 0.95 + 0.07 * surfaceMask;

    // Very subtle contrast curve for 4K depth richness
    col = clamp((col - 0.5) * 1.08 + 0.5, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface SchoolFish {
  school: number;
  offsetX: number;
  offsetY: number;
  size: number;
  depth: number; // 0.3 (distant hazed) -> 1 (nearer crisp)
  phase: number;
  tint: string;
  finTint: string;
}

interface DistantCreature {
  kind: 'turtle' | 'manta';
  x: number;
  y: number;
  speed: number;
  scale: number;
  dir: 1 | -1;
  phase: number;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  speed: number;
  wobble: number;
  phase: number;
  opacity: number;
}

interface MarineSnow {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  soft: boolean;
}

function drawRealisticFish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number,
  size: number,
  depth: number,
  tint: string,
  finTint: string,
  t: number,
  phase: number
) {
  const sway = Math.sin(t * (5.2 + depth * 2.5) + phase);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);

  // Subtle aerial perspective fade so distant fish sit INSIDE the turquoise water
  ctx.globalAlpha = 0.24 + depth * 0.48;

  // Forked translucent tail fin with fluid swimming sway
  ctx.save();
  ctx.translate(-size * 0.85, 0);
  ctx.rotate(sway * 0.26);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-size * 0.38, -size * 0.25, -size * 0.65, -size * 0.44);
  ctx.quadraticCurveTo(-size * 0.36, 0, -size * 0.65, size * 0.44);
  ctx.quadraticCurveTo(-size * 0.38, size * 0.25, 0, 0);
  ctx.closePath();
  ctx.fillStyle = finTint;
  ctx.fill();
  ctx.restore();

  // Streamlined natural fish silhouette
  const bodyGrad = ctx.createLinearGradient(0, -size * 0.36, 0, size * 0.38);
  bodyGrad.addColorStop(0, '#E0F7FF'); // sunlit dorsal rim
  bodyGrad.addColorStop(0.32, tint);
  bodyGrad.addColorStop(1, '#083344'); // shaded belly

  ctx.beginPath();
  ctx.moveTo(size * 0.95, 0);
  ctx.bezierCurveTo(size * 0.55, -size * 0.38, -size * 0.42, -size * 0.36, -size * 0.9, 0);
  ctx.bezierCurveTo(-size * 0.42, size * 0.36, size * 0.55, size * 0.38, size * 0.95, 0);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Delicate dorsal highlight ridge
  ctx.beginPath();
  ctx.moveTo(size * 0.55, -size * 0.14);
  ctx.quadraticCurveTo(0, -size * 0.3, -size * 0.55, -size * 0.12);
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
  ctx.lineWidth = Math.max(0.5, size * 0.06);
  ctx.stroke();

  // Subtle side shimmer glint
  const glint = 0.5 + 0.5 * Math.sin(t * 2.2 + phase);
  if (depth > 0.55) {
    ctx.beginPath();
    ctx.ellipse(size * 0.12, -size * 0.02, size * 0.32, size * 0.09, -0.06, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.18 * glint})`;
    ctx.fill();
  }

  ctx.restore();
}

function drawDistantManta(ctx: CanvasRenderingContext2D, c: DistantCreature, t: number) {
  const flap = Math.sin(t * 0.95 + c.phase);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(c.dir * c.scale, c.scale);
  ctx.globalAlpha = 0.28; // heavily veiled by turquoise ocean scatter for photorealism

  // Soft tail filament
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.bezierCurveTo(-56, flap * 6, -78, -flap * 5, -108, flap * 3);
  ctx.strokeStyle = 'rgba(8, 51, 68, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Sweeping manta body
  const grad = ctx.createLinearGradient(0, -52, 0, 52);
  grad.addColorStop(0, '#0C5F7D');
  grad.addColorStop(0.5, '#073B52');
  grad.addColorStop(1, '#042536');

  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.bezierCurveTo(10, -24 + flap * 10, -8, -46 + flap * 20, -24, -54 + flap * 24);
  ctx.quadraticCurveTo(-30, -18, -26, 0);
  ctx.quadraticCurveTo(-30, 18, -24, 54 - flap * 14);
  ctx.bezierCurveTo(-8, 46 - flap * 12, 10, 24 - flap * 7, 34, 0);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Sunlit dorsal rim from overhead ocean rays
  ctx.beginPath();
  ctx.moveTo(30, -2);
  ctx.bezierCurveTo(8, -22 + flap * 10, -8, -42 + flap * 19, -22, -50 + flap * 23);
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

function drawDistantTurtle(ctx: CanvasRenderingContext2D, c: DistantCreature, t: number) {
  const stroke = Math.sin(t * 1.25 + c.phase);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(c.dir * c.scale, c.scale);
  ctx.globalAlpha = 0.34; // deep water scatter blend

  // Far flipper
  ctx.save();
  ctx.translate(10, -9);
  ctx.rotate(-0.55 - stroke * 0.34);
  ctx.beginPath();
  ctx.ellipse(0, -11, 5.5, 16, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = '#083D4D';
  ctx.fill();
  ctx.restore();

  // Head
  ctx.beginPath();
  ctx.ellipse(34, -2, 9.5, 6.2, 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#0D5566';
  ctx.fill();

  // Carapace shell
  const grad = ctx.createRadialGradient(-2, -6, 4, 0, 0, 30);
  grad.addColorStop(0, '#1C7882');
  grad.addColorStop(1, '#073545');
  ctx.beginPath();
  ctx.ellipse(0, 0, 29, 15.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Near flipper
  ctx.save();
  ctx.translate(6, 9);
  ctx.rotate(0.42 + stroke * 0.44);
  ctx.beginPath();
  ctx.ellipse(0, 12, 6.2, 19, 0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#0E5B6B';
  ctx.fill();
  ctx.restore();

  // Soft back flipper
  ctx.beginPath();
  ctx.ellipse(-26, 9, 9, 4.2, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = '#083D4D';
  ctx.fill();

  ctx.restore();
}

export function LiveOceanBackground({ enabled = true }: LiveOceanBackgroundProps) {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglReady, setWebglReady] = useState(false);

  // WebGL 4K-style live reef water refraction, caustics & god-ray shader
  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas || !enabled) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'default',
    });
    if (!gl) {
      setWebglReady(false);
      return;
    }

    const compile = (type: number, source: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setWebglReady(false);
      return;
    }

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      setWebglReady(false);
      return;
    }

    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, 'uTime');
    const uRes = gl.getUniformLocation(program, 'uRes');
    const uImgRes = gl.getUniformLocation(program, 'uImgRes');

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    let imgW = 1920;
    let imgH = 1080;
    let loaded = false;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    const startTime = performance.now();
    const render = (now: number) => {
      if (!loaded) return;
      const t = prefersReduced ? 0 : (now - startTime) / 1000;
      gl.uniform1f(uTime, t);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uImgRes, imgW, imgH);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!prefersReduced) {
        rafId = requestAnimationFrame(render);
      }
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgW = img.naturalWidth || 1920;
      imgH = img.naturalHeight || 1080;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      loaded = true;
      setWebglReady(true);
      rafId = requestAnimationFrame(render);
    };
    img.onerror = () => {
      setWebglReady(false);
    };
    img.src = ASSETS.coralReefBg;

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      gl.deleteTexture(texture);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [enabled]);

  // Atmospheric Canvas2D overlay: realistic schooling fish, distant marine silhouettes, bokeh snow & glass bubbles
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas || !enabled) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    // 3 natural schooling clusters with realistic reef tones
    const schools = [
      { cx: width * 0.18, cy: height * 0.44, vx: 22, dir: 1 as const, count: 14, tint: '#38BDF8', finTint: 'rgba(186,230,253,0.45)' },
      { cx: width * 0.82, cy: height * 0.36, vx: -18, dir: -1 as const, count: 15, tint: '#FB923C', finTint: 'rgba(254,215,170,0.4)' },
      { cx: width * 0.52, cy: height * 0.56, vx: 14, dir: 1 as const, count: 11, tint: '#FACC15', finTint: 'rgba(254,240,138,0.38)' },
    ];

    const fishList: SchoolFish[] = [];
    schools.forEach((sc, idx) => {
      for (let i = 0; i < sc.count; i++) {
        const depth = 0.3 + Math.random() * 0.65;
        fishList.push({
          school: idx,
          offsetX: (Math.random() - 0.5) * 190,
          offsetY: (Math.random() - 0.5) * 76,
          size: (5 + Math.random() * 8) * (0.6 + depth * 0.55),
          depth,
          phase: Math.random() * Math.PI * 2,
          tint: sc.tint,
          finTint: sc.finTint,
        });
      }
    });

    const creatures: DistantCreature[] = [
      { kind: 'manta', x: width * 0.72, y: height * 0.25, speed: 11, scale: 0.9, dir: -1, phase: 0.8 },
      { kind: 'turtle', x: width * 0.26, y: height * 0.33, speed: 14, scale: 0.88, dir: 1, phase: 2.3 },
    ];

    const bubbles: Bubble[] = Array.from({ length: 38 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.8 + Math.random() * 7.5,
      speed: 20 + Math.random() * 38,
      wobble: 8 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.18 + Math.random() * 0.38,
    }));

    const snow: MarineSnow[] = Array.from({ length: 65 }, () => {
      const soft = Math.random() > 0.68;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: soft ? 2.2 + Math.random() * 4.5 : 0.7 + Math.random() * 1.4,
        vx: (Math.random() - 0.5) * 7,
        vy: -3 - Math.random() * 7,
        alpha: soft ? 0.05 + Math.random() * 0.08 : 0.15 + Math.random() * 0.32,
        phase: Math.random() * Math.PI * 2,
        soft,
      };
    });

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;

      ctx.clearRect(0, 0, width, height);

      // Distant aquatic silhouettes veiled by turquoise scatter
      for (const c of creatures) {
        if (!prefersReduced) {
          c.x += c.speed * c.dir * dt;
          c.y += Math.sin(t * 0.32 + c.phase) * 5 * dt;
          if (c.dir === 1 && c.x > width + 180) {
            c.x = -180;
            c.y = height * (0.2 + Math.random() * 0.32);
          } else if (c.dir === -1 && c.x < -180) {
            c.x = width + 180;
            c.y = height * (0.16 + Math.random() * 0.3);
          }
        }
        if (c.kind === 'manta') drawDistantManta(ctx, c, t);
        else drawDistantTurtle(ctx, c, t);
      }

      // Flowing natural reef fish schools
      schools.forEach((sc, idx) => {
        if (!prefersReduced) {
          sc.cx += sc.vx * dt;
          sc.cy += Math.sin(t * 0.4 + idx * 2) * 8 * dt;
          if (sc.dir === 1 && sc.cx > width + 220) {
            sc.cx = -220;
            sc.cy = height * (0.3 + Math.random() * 0.38);
          } else if (sc.dir === -1 && sc.cx < -220) {
            sc.cx = width + 220;
            sc.cy = height * (0.26 + Math.random() * 0.38);
          }
        }
      });

      for (const f of fishList) {
        const sc = schools[f.school];
        const fx = sc.cx + f.offsetX + Math.sin(t * 0.9 + f.phase) * 14;
        const fy = sc.cy + f.offsetY + Math.cos(t * 1.15 + f.phase) * 8;
        drawRealisticFish(ctx, fx, fy, sc.dir, f.size, f.depth, f.tint, f.finTint, t, f.phase);
      }

      // Drifting sunlit marine snow & depth-of-field bokeh orbs
      for (const m of snow) {
        if (!prefersReduced) {
          m.x += (m.vx + Math.sin(t * 0.45 + m.phase) * 5) * dt;
          m.y += m.vy * dt;
          if (m.y < -16) {
            m.y = height + 16;
            m.x = Math.random() * width;
          }
          if (m.x < -16) m.x = width + 16;
          if (m.x > width + 16) m.x = -16;
        }
        if (m.soft) {
          const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r);
          g.addColorStop(0, `rgba(224, 242, 254, ${m.alpha})`);
          g.addColorStop(1, 'rgba(186, 230, 253, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(224, 247, 255, ${m.alpha})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Crystal-clear rising air bubbles with glass refraction rim
      for (const b of bubbles) {
        if (!prefersReduced) {
          b.y -= b.speed * dt;
          if (b.y < -20) {
            b.y = height + 20;
            b.x = Math.random() * width;
          }
        }
        const bx = b.x + Math.sin(t * 1.45 + b.phase) * b.wobble;
        const grad = ctx.createRadialGradient(
          bx - b.r * 0.35,
          b.y - b.r * 0.35,
          b.r * 0.08,
          bx,
          b.y,
          b.r
        );
        grad.addColorStop(0, `rgba(255, 255, 255, ${b.opacity * 0.92})`);
        grad.addColorStop(0.55, `rgba(186, 230, 253, ${b.opacity * 0.14})`);
        grad.addColorStop(0.88, `rgba(224, 247, 255, ${b.opacity * 0.58})`);
        grad.addColorStop(1, `rgba(255, 255, 255, 0)`);

        ctx.beginPath();
        ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // Subtle curved specular glint
        ctx.beginPath();
        ctx.arc(bx - b.r * 0.32, b.y - b.r * 0.32, Math.max(0.7, b.r * 0.2), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, b.opacity * 1.45)})`;
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [enabled]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#04243D]"
      aria-hidden="true"
    >
      {/* Fallback / initial paint image before WebGL uploads texture */}
      <div
        className={`absolute -inset-6 bg-cover bg-center transition-opacity duration-700 ${
          webglReady && enabled ? 'opacity-0' : 'opacity-100'
        } ${enabled ? 'animate-ocean-pan' : ''}`}
        style={{ backgroundImage: `url(${ASSETS.coralReefBg})` }}
      />

      {/* Live 4K-style WebGL underwater optical refraction, caustics & volumetric sunbeams */}
      {enabled && (
        <canvas
          ref={glCanvasRef}
          className={`absolute inset-0 w-full h-full block transition-opacity duration-700 ${
            webglReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Subtle atmospheric readability veil */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#031F36]/12 via-transparent to-[#021728]/35" />

      {/* Naturalistic schooling fish, distant silhouettes, bokeh marine snow & glass bubbles */}
      {enabled && (
        <canvas
          ref={fxCanvasRef}
          className="absolute inset-0 w-full h-full block"
        />
      )}
    </div>
  );
}
