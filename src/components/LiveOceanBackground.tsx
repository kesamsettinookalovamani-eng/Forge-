import { useEffect, useMemo, useRef, useState } from 'react';
import { NATURE_REALMS } from '../lib/assets';
import type { RealmId } from '../types/forge';

interface LiveOceanBackgroundProps {
  enabled?: boolean;
  realmId?: RealmId;
}

const REALM_MODE_MAP: Record<RealmId, number> = {
  coral: 0,
  forest: 1,
  aurora: 2,
  sakura: 3,
  canyon: 4,
  lagoon: 5,
};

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
  uniform int uMode;

  vec2 coverUv(vec2 uv, float t, float zoomBase, float driftAmp) {
    float screenAspect = uRes.x / max(uRes.y, 1.0);
    float imgAspect = uImgRes.x / max(uImgRes.y, 1.0);
    vec2 s = uv - 0.5;
    if (screenAspect > imgAspect) {
      s.y *= imgAspect / screenAspect;
    } else {
      s.x *= screenAspect / imgAspect;
    }
    float zoom = zoomBase + 0.025 * sin(t * 0.14);
    s /= zoom;
    s.x += sin(t * 0.11) * driftAmp;
    s.y += cos(t * 0.085) * (driftAmp * 0.6);
    return s + 0.5;
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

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
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y); // top = 0, bottom = 1
    vec3 col = vec3(0.0);

    if (uMode == 0) {
      // === CORAL SEA: underwater refraction, chromatic shimmer, god rays & caustics ===
      float surfaceMask = smoothstep(0.46, 0.0, uv.y);
      float midMask = 0.22 + 0.78 * surfaceMask;

      vec2 wave = vec2(
        sin(uv.y * 26.0 + t * 1.35 + uv.x * 8.0) * 0.0021 +
        sin(uv.y * 54.0 - t * 2.05 + uv.x * 19.0) * 0.0009,
        cos(uv.x * 22.0 + t * 1.1 + uv.y * 9.0) * 0.0018 +
        sin(uv.x * 46.0 - t * 1.65) * 0.0007
      ) * midMask;

      float coralSway = smoothstep(0.55, 1.0, uv.y) * 0.0012;
      wave.x += sin(t * 0.9 + uv.x * 14.0 + uv.y * 6.0) * coralSway;

      vec2 texUv = clamp(coverUv(uv + wave, t, 1.08, 0.018), vec2(0.002), vec2(0.998));
      float chroma = surfaceMask * 0.0014;
      col = vec3(
        texture2D(uTex, clamp(texUv + vec2(chroma, 0.0), 0.002, 0.998)).r,
        texture2D(uTex, texUv).g,
        texture2D(uTex, clamp(texUv - vec2(chroma, 0.0), 0.002, 0.998)).b
      );

      vec2 sunPos = vec2(0.50 + sin(t * 0.16) * 0.03, -0.06);
      vec2 toSun = uv - sunPos;
      float distSun = length(toSun);
      float angle = atan(toSun.x, max(toSun.y, 0.02));
      float rays = (
        pow(max(0.0, sin(angle * 13.0 + t * 0.28)), 5.0) * 0.55 +
        pow(max(0.0, sin(angle * 21.0 - t * 0.22 + 1.4)), 7.0) * 0.35 +
        pow(max(0.0, cos(angle * 9.0 + t * 0.17)), 4.0) * 0.32
      ) * smoothstep(1.25, 0.06, distSun) * smoothstep(0.95, 0.02, uv.y) * smoothstep(0.0, 0.06, uv.y);

      col += vec3(0.55, 0.88, 1.0) * rays * 0.24;

      float causticMask = smoothstep(0.32, 0.95, uv.y);
      float cVal = caustics(uv * vec2(4.2, 2.8) + vec2(sin(t * 0.15) * 0.2, 0.0), t);
      col += vec3(0.38, 0.88, 0.98) * cVal * causticMask * 0.19;

      float surfacePulse = surfaceMask * (0.5 + 0.5 * sin(uv.x * 18.0 + t * 1.4) * cos(uv.x * 11.0 - t * 0.9));
      col += vec3(0.45, 0.86, 1.0) * surfacePulse * 0.07;

      vec2 vDist = uv - 0.5;
      float vig = smoothstep(0.92, 0.25, length(vDist * vec2(1.05, 0.95)));
      col = mix(col * vec3(0.56, 0.72, 0.86), col, 0.62 + 0.38 * vig);
      col *= 0.95 + 0.07 * surfaceMask;
      col = clamp((col - 0.5) * 1.08 + 0.5, 0.0, 1.0);
    } else if (uMode == 1) {
      // === EMERALD FOREST: living wind-swaying tree canopies, rustling leaves & golden sunbeams ===
      float canopyMask = smoothstep(0.92, 0.08, uv.y);
      float edgeMask = 0.45 + 0.55 * smoothstep(0.18, 0.52, abs(uv.x - 0.5));
      float gust = 0.65 + 0.35 * sin(t * 0.48 + uv.x * 2.2);

      // Multi-scale organic breeze swaying branches and rustling individual leaf clusters
      float swayLarge = sin(t * 0.92 + uv.y * 5.2 + uv.x * 3.8) * 0.0055 * canopyMask * gust;
      float swayMed = sin(t * 1.85 + uv.x * 16.0 - uv.y * 12.0) * 0.0024 * canopyMask * edgeMask;
      float leafFlutter = sin(t * 3.4 + uv.x * 40.0 + uv.y * 34.0) * 0.0012 * canopyMask * gust;
      float verticalBob = cos(t * 1.25 + uv.x * 11.0 + uv.y * 9.0) * 0.0018 * canopyMask;

      // Ground ferns sway gently at bottom edges
      float fernMask = smoothstep(0.68, 1.0, uv.y);
      float fernSway = sin(t * 1.4 + uv.x * 18.0) * 0.0032 * fernMask * gust;

      vec2 offset = vec2(swayLarge + swayMed + leafFlutter + fernSway, verticalBob);
      vec2 texUv = clamp(coverUv(uv + offset, t, 1.09, 0.014), vec2(0.002), vec2(0.998));
      col = texture2D(uTex, texUv).rgb;

      // Breathing diagonal golden-emerald sunbeams piercing the canopy from top-left
      vec2 sunOrigin = vec2(0.18 + sin(t * 0.14) * 0.04, -0.14);
      vec2 toSun = uv - sunOrigin;
      float angle = atan(toSun.x, max(toSun.y, 0.04));
      float beam1 = pow(max(0.0, sin(angle * 10.0 + t * 0.22)), 6.0);
      float beam2 = pow(max(0.0, sin(angle * 17.0 - t * 0.19 + 2.1)), 8.0);
      float beamMask = smoothstep(1.38, 0.12, length(toSun)) * smoothstep(0.98, 0.0, uv.y);
      float beams = (beam1 * 0.65 + beam2 * 0.45) * beamMask * (0.72 + 0.28 * sin(t * 0.6));
      col += vec3(0.76, 0.96, 0.56) * beams * 0.24;

      // Dappled sunlight pulsing slowly across mossy forest floor
      float floorMask = smoothstep(0.45, 0.98, uv.y);
      float dapple = 0.5 + 0.5 * sin(uv.x * 18.0 + t * 0.7 + sin(uv.y * 12.0 - t * 0.5));
      dapple *= 0.5 + 0.5 * cos(uv.x * 9.0 - t * 0.45 + uv.y * 14.0);
      col += vec3(0.45, 0.85, 0.35) * pow(dapple, 2.5) * floorMask * 0.13;

      // Subtle misty depth drift
      float mistBand = smoothstep(0.35, 0.65, uv.y) * smoothstep(0.95, 0.65, uv.y);
      float mist = 0.5 + 0.5 * sin(uv.x * 4.5 - t * 0.24 + uv.y * 3.0);
      col = mix(col, col + vec3(0.28, 0.46, 0.34), mistBand * mist * 0.09);

      col = clamp((col - 0.5) * 1.07 + 0.5, 0.0, 1.0);
    } else if (uMode == 2) {
      // === AURORA PEAKS: flowing northern lights curtains & rippling alpine lake reflection ===
      float lakeMask = smoothstep(0.56, 0.72, uv.y);
      float skyMask = smoothstep(0.62, 0.05, uv.y);

      vec2 offset = vec2(0.0);
      // Mirror-rippling water surface on alpine lake in lower third
      offset.x += (sin(uv.y * 78.0 - t * 2.1 + uv.x * 14.0) * 0.0038 +
                   sin(uv.y * 130.0 + t * 2.9 - uv.x * 22.0) * 0.0014) * lakeMask;
      offset.y += cos(uv.x * 28.0 + t * 1.2 + uv.y * 35.0) * 0.0015 * lakeMask;

      vec2 texUv = clamp(coverUv(uv + offset, t, 1.07, 0.012), vec2(0.002), vec2(0.998));
      col = texture2D(uTex, texUv).rgb;

      // Flowing aurora ribbons shimmering across upper night sky
      float ax = uv.x * 3.8 + sin(uv.y * 3.2 - t * 0.22) * 0.65;
      float ribbon1 = exp(-pow((uv.y - (0.21 + sin(ax + t * 0.32) * 0.055)) * 7.2, 2.0));
      float ribbon2 = exp(-pow((uv.y - (0.31 + cos(ax * 1.3 - t * 0.27) * 0.048)) * 8.4, 2.0));
      float curtain = 0.55 + 0.45 * sin(uv.x * 26.0 + t * 0.85 + sin(uv.y * 10.0));
      float vertStreaks = 0.5 + 0.5 * sin(uv.x * 48.0 - t * 0.5);
      float auroraGlow = (ribbon1 * 0.75 + ribbon2 * 0.55) * curtain * (0.65 + 0.35 * vertStreaks) * skyMask;

      vec3 auroraCol = mix(vec3(0.08, 0.96, 0.68), vec3(0.28, 0.74, 1.0), smoothstep(0.15, 0.42, uv.y));
      auroraCol = mix(auroraCol, vec3(0.68, 0.32, 0.96), smoothstep(0.0, 0.14, 0.26 - uv.y) * 0.55);
      col += auroraCol * auroraGlow * 0.28;

      // Mirror glow of aurora dancing on the rippling alpine lake
      float lakeAurora = lakeMask * (0.45 + 0.55 * sin(uv.y * 64.0 - t * 2.2 + uv.x * 16.0));
      col += vec3(0.1, 0.85, 0.72) * lakeAurora * (0.06 + 0.05 * sin(t * 0.7));

      col = clamp((col - 0.5) * 1.06 + 0.5, 0.0, 1.0);
    } else if (uMode == 3) {
      // === CHERRY BLOSSOM: spring breeze swaying branches, warm sunrise & rippling pond ===
      float pondMask = smoothstep(0.66, 0.82, uv.y);
      float treeMask = smoothstep(0.75, 0.04, uv.y);
      float breeze = 0.68 + 0.32 * sin(t * 0.55 + uv.x * 2.5);

      // Gentle swaying sakura branches & trembling blossoms
      float branchSway = sin(t * 0.95 + uv.y * 4.5 + uv.x * 3.0) * 0.0044 * treeMask * breeze;
      float petalRustle = sin(t * 2.7 + uv.x * 36.0 + uv.y * 28.0) * 0.0014 * treeMask * breeze;
      float verticalFloat = cos(t * 1.2 + uv.x * 10.0) * 0.0014 * treeMask;

      // Soft rippling reflection pond at bottom
      float pondRippleX = sin(uv.y * 84.0 - t * 1.8 + uv.x * 14.0) * 0.003 * pondMask;
      float pondRippleY = cos(uv.x * 32.0 + t * 1.3 + uv.y * 26.0) * 0.0014 * pondMask;

      vec2 offset = vec2(branchSway + petalRustle + pondRippleX, verticalFloat + pondRippleY);
      vec2 texUv = clamp(coverUv(uv + offset, t, 1.09, 0.015), vec2(0.002), vec2(0.998));
      col = texture2D(uTex, texUv).rgb;

      // Warm golden spring morning rays breathing softly
      vec2 sunPos = vec2(0.76 + sin(t * 0.13) * 0.03, 0.12);
      float dist = length(uv - sunPos);
      float glow = smoothstep(0.95, 0.05, dist) * (0.72 + 0.28 * sin(t * 0.45));
      col += vec3(1.0, 0.84, 0.78) * glow * 0.16;

      // Pond shimmer glints
      float glint = pondMask * pow(max(0.0, sin(uv.x * 42.0 + t * 1.6) * cos(uv.y * 65.0 - t * 2.1)), 4.0);
      col += vec3(1.0, 0.9, 0.95) * glint * 0.16;

      col = clamp((col - 0.5) * 1.05 + 0.5, 0.0, 1.0);
    } else if (uMode == 4) {
      // === GOLDEN CANYON: rising desert heat shimmer, sweeping sunset light & living clouds ===
      float skyMask = smoothstep(0.46, 0.0, uv.y);
      float ridgeMask = smoothstep(0.32, 0.85, uv.y);

      // Subtle rising heat-haze mirage distortion over sunlit sandstone dunes
      float heatX = sin(uv.y * 46.0 - t * 2.2 + uv.x * 10.0) * 0.0018 * ridgeMask;
      float heatY = cos(uv.x * 30.0 - t * 1.5 + uv.y * 18.0) * 0.0012 * ridgeMask;

      // Slow drifting sunset cloud wisps in sky
      float cloudDrift = sin(uv.y * 10.0 + t * 0.25 + uv.x * 4.0) * 0.003 * skyMask;

      vec2 offset = vec2(heatX + cloudDrift, heatY);
      vec2 texUv = clamp(coverUv(uv + offset, t, 1.08, 0.016), vec2(0.002), vec2(0.998));
      col = texture2D(uTex, texUv).rgb;

      // Flowing golden hour wind-swept light bands gliding across canyon walls
      float lightSweep = 0.5 + 0.5 * sin(uv.x * 3.6 - t * 0.34 + uv.y * 1.4);
      col += vec3(1.0, 0.68, 0.26) * pow(lightSweep, 3.0) * (0.06 + 0.09 * ridgeMask);

      // Breathing horizon sunset glow
      vec2 sunPos = vec2(0.5 + sin(t * 0.1) * 0.03, 0.36);
      float horizonGlow = smoothstep(0.85, 0.08, length((uv - sunPos) * vec2(0.85, 1.4)));
      col += vec3(1.0, 0.58, 0.22) * horizonGlow * (0.11 + 0.04 * sin(t * 0.42));

      col = clamp((col - 0.5) * 1.08 + 0.5, 0.0, 1.0);
    } else {
      // === BIOLUMINESCENT COVE: rolling glowing cyan waves, ocean refraction & starlight ===
      float waterMask = smoothstep(0.38, 0.58, uv.y);

      float waveX = (sin(uv.y * 38.0 - t * 1.85 + uv.x * 9.0) * 0.0032 +
                     sin(uv.y * 74.0 + t * 2.5 - uv.x * 16.0) * 0.0012) * waterMask;
      float waveY = cos(uv.x * 24.0 + t * 1.45 + uv.y * 18.0) * 0.0024 * waterMask;

      vec2 texUv = clamp(coverUv(uv + vec2(waveX, waveY), t, 1.08, 0.015), vec2(0.002), vec2(0.998));
      col = texture2D(uTex, texUv).rgb;

      // Rolling electric-cyan bioluminescent wave crests
      float crest1 = pow(max(0.0, sin(uv.y * 22.0 - t * 1.65 + sin(uv.x * 5.0 + t * 0.4) * 1.6)), 6.0);
      float crest2 = pow(max(0.0, cos(uv.y * 14.0 - t * 1.15 - uv.x * 4.2)), 5.0);
      float glowPulse = 0.72 + 0.28 * sin(t * 0.9 + uv.x * 3.0);
      float bio = (crest1 * 0.75 + crest2 * 0.45) * waterMask * glowPulse;
      col += vec3(0.05, 0.76, 1.0) * bio * 0.26;

      // Subtle glowing plankton shoreline shimmer
      float shoreMask = smoothstep(0.55, 0.95, uv.y);
      float cVal = caustics(uv * vec2(4.8, 3.2) + vec2(t * 0.08, -t * 0.05), t * 0.85);
      col += vec3(0.14, 0.88, 1.0) * cVal * shoreMask * 0.22;

      col = clamp((col - 0.5) * 1.07 + 0.5, 0.0, 1.0);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface SchoolFish {
  school: number;
  offsetX: number;
  offsetY: number;
  size: number;
  depth: number;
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
  ctx.globalAlpha = 0.24 + depth * 0.48;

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

  const bodyGrad = ctx.createLinearGradient(0, -size * 0.36, 0, size * 0.38);
  bodyGrad.addColorStop(0, '#E0F7FF');
  bodyGrad.addColorStop(0.32, tint);
  bodyGrad.addColorStop(1, '#083344');

  ctx.beginPath();
  ctx.moveTo(size * 0.95, 0);
  ctx.bezierCurveTo(size * 0.55, -size * 0.38, -size * 0.42, -size * 0.36, -size * 0.9, 0);
  ctx.bezierCurveTo(-size * 0.42, size * 0.36, size * 0.55, size * 0.38, size * 0.95, 0);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(size * 0.55, -size * 0.14);
  ctx.quadraticCurveTo(0, -size * 0.3, -size * 0.55, -size * 0.12);
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
  ctx.lineWidth = Math.max(0.5, size * 0.06);
  ctx.stroke();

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
  ctx.globalAlpha = 0.28;

  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.bezierCurveTo(-56, flap * 6, -78, -flap * 5, -108, flap * 3);
  ctx.strokeStyle = 'rgba(8, 51, 68, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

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
  ctx.globalAlpha = 0.34;

  ctx.save();
  ctx.translate(10, -9);
  ctx.rotate(-0.55 - stroke * 0.34);
  ctx.beginPath();
  ctx.ellipse(0, -11, 5.5, 16, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = '#083D4D';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.ellipse(34, -2, 9.5, 6.2, 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#0D5566';
  ctx.fill();

  const grad = ctx.createRadialGradient(-2, -6, 4, 0, 0, 30);
  grad.addColorStop(0, '#1C7882');
  grad.addColorStop(1, '#073545');
  ctx.beginPath();
  ctx.ellipse(0, 0, 29, 15.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  ctx.translate(6, 9);
  ctx.rotate(0.42 + stroke * 0.44);
  ctx.beginPath();
  ctx.ellipse(0, 12, 6.2, 19, 0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#0E5B6B';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.ellipse(-26, 9, 9, 4.2, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = '#083D4D';
  ctx.fill();
  ctx.restore();
}

function drawForestLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  tilt: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(tilt)));
  ctx.globalAlpha = alpha;

  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.quadraticCurveTo(0, -size * 0.72, size, 0);
  ctx.quadraticCurveTo(0, size * 0.72, -size, 0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();

  // Central vein highlight
  ctx.beginPath();
  ctx.moveTo(-size * 0.85, 0);
  ctx.lineTo(size * 0.85, 0);
  ctx.strokeStyle = 'rgba(255, 255, 230, 0.35)';
  ctx.lineWidth = Math.max(0.7, size * 0.08);
  ctx.stroke();

  ctx.restore();
}

function drawSakuraPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  tilt: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.sin(tilt)));
  ctx.globalAlpha = alpha;

  ctx.beginPath();
  ctx.moveTo(0, size * 0.75);
  ctx.bezierCurveTo(-size * 0.85, size * 0.3, -size * 0.8, -size * 0.75, -size * 0.2, -size * 0.65);
  ctx.lineTo(0, -size * 0.38);
  ctx.lineTo(size * 0.2, -size * 0.65);
  ctx.bezierCurveTo(size * 0.8, -size * 0.75, size * 0.85, size * 0.3, 0, size * 0.75);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawSwayingBranch(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  side: 1 | -1,
  scale: number,
  t: number,
  phase: number
) {
  const sway = Math.sin(t * 0.95 + phase) * 0.075 + Math.sin(t * 1.9 + phase) * 0.025;
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.rotate(side * sway);
  ctx.scale(side * scale, scale);
  ctx.globalAlpha = 0.38;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(60, -18, 128, -58);
  ctx.strokeStyle = '#052E16';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.stroke();

  const leafSpots = [
    { x: 28, y: -12, a: -0.5, s: 16 },
    { x: 52, y: -22, a: 0.4, s: 18 },
    { x: 76, y: -32, a: -0.45, s: 17 },
    { x: 100, y: -44, a: 0.35, s: 15 },
    { x: 124, y: -56, a: -0.25, s: 13 },
  ];
  leafSpots.forEach((l, idx) => {
    const flutter = Math.sin(t * 2.4 + phase + idx * 0.9) * 0.14;
    drawForestLeaf(ctx, l.x, l.y, l.s, l.a + flutter, t * 0.8 + idx, '#065F46', 0.82);
  });

  ctx.restore();
}

export function LiveOceanBackground({
  enabled = true,
  realmId = 'coral',
}: LiveOceanBackgroundProps) {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const realmFxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglReady, setWebglReady] = useState(false);
  const modeRef = useRef<number>(REALM_MODE_MAP[realmId] ?? 0);
  const textureLoaderRef = useRef<((src: string) => void) | null>(null);

  const realm = useMemo(
    () => NATURE_REALMS.find((r) => r.id === realmId) ?? NATURE_REALMS[0],
    [realmId]
  );
  const isCoral = realm.id === 'coral';

  // Keep live shader mode in sync without recreating WebGL context
  useEffect(() => {
    modeRef.current = REALM_MODE_MAP[realm.id] ?? 0;
    textureLoaderRef.current?.(realm.image);
  }, [realm.id, realm.image]);

  // Unified real-time WebGL shader engine powering ALL 6 Nature Realms
  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas || !enabled) {
      setWebglReady(false);
      return;
    }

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
    const uMode = gl.getUniformLocation(program, 'uMode');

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
    let destroyed = false;
    let loadSeq = 0;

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
      if (destroyed) return;
      if (loaded) {
        const t = prefersReduced ? 0 : (now - startTime) / 1000;
        gl.uniform1f(uTime, t);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform2f(uImgRes, imgW, imgH);
        gl.uniform1i(uMode, modeRef.current);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (!prefersReduced) {
        rafId = requestAnimationFrame(render);
      }
    };

    const loadRealmTexture = (src: string) => {
      const mySeq = ++loadSeq;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (destroyed || mySeq !== loadSeq) return;
        imgW = img.naturalWidth || 1920;
        imgH = img.naturalHeight || 1080;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        loaded = true;
        setWebglReady(true);
        if (prefersReduced) {
          render(performance.now());
        }
      };
      img.onerror = () => {
        if (!destroyed && mySeq === loadSeq) {
          setWebglReady(false);
        }
      };
      img.src = src;
    };

    textureLoaderRef.current = loadRealmTexture;
    loadRealmTexture(realm.image);
    rafId = requestAnimationFrame(render);

    return () => {
      destroyed = true;
      textureLoaderRef.current = null;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      gl.deleteTexture(texture);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
    // Intentionally omit realm.image — texture swaps smoothly via textureLoaderRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // Coral Sea Canvas2D overlay: schooling fish, distant manta & turtle, bokeh snow & bubbles
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas || !enabled || !isCoral) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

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
  }, [enabled, isCoral]);

  // Rich living flora, weather, waves & wildlife Canvas2D layer for Forest, Aurora, Sakura, Canyon, Lagoon
  useEffect(() => {
    const canvas = realmFxCanvasRef.current;
    if (!canvas || !enabled || isCoral) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const mode = realm.id;

    // 1. Forest: tumbling wind-blown leaves + fireflies + swaying foreground branches
    const forestLeaves =
      mode === 'forest'
        ? Array.from({ length: 34 }, () => {
            const palette = ['#22C55E', '#16A34A', '#4ADE80', '#84CC16', '#A3E635', '#CA8A04'];
            return {
              x: Math.random() * width,
              y: Math.random() * height,
              size: 5 + Math.random() * 8,
              vx: 20 + Math.random() * 34,
              vy: 22 + Math.random() * 32,
              rot: Math.random() * Math.PI * 2,
              rotSpeed: (Math.random() - 0.5) * 2.4,
              tilt: Math.random() * Math.PI * 2,
              tiltSpeed: 1.5 + Math.random() * 2,
              phase: Math.random() * Math.PI * 2,
              color: palette[Math.floor(Math.random() * palette.length)],
              alpha: 0.45 + Math.random() * 0.42,
            };
          })
        : [];

    const fireflies =
      mode === 'forest'
        ? Array.from({ length: 38 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 1.8 + Math.random() * 2.8,
            vx: (Math.random() - 0.5) * 14,
            vy: -4 - Math.random() * 12,
            phase: Math.random() * Math.PI * 2,
            alpha: 0.3 + Math.random() * 0.55,
          }))
        : [];

    // 2. Aurora: twinkling stars + drifting ice crystals + occasional shooting star
    const stars =
      mode === 'aurora' || mode === 'lagoon'
        ? Array.from({ length: 70 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height * 0.48,
            r: 0.6 + Math.random() * 1.5,
            phase: Math.random() * Math.PI * 2,
            speed: 1.2 + Math.random() * 2.6,
          }))
        : [];

    const iceMotes =
      mode === 'aurora'
        ? Array.from({ length: 42 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 1.2 + Math.random() * 2.4,
            vx: 6 + Math.random() * 10,
            vy: 10 + Math.random() * 16,
            phase: Math.random() * Math.PI * 2,
            alpha: 0.25 + Math.random() * 0.42,
          }))
        : [];

    let shootingStar = { x: -100, y: 0, vx: 0, vy: 0, life: 0, cooldown: 3.5 };

    // 3. Sakura: swirling notched cherry blossom petals + pond petals + sun motes
    const sakuraPetals =
      mode === 'sakura'
        ? Array.from({ length: 50 }, () => {
            const palette = ['#FBCFE8', '#F9A8D4', '#FCE7F3', '#F472B6', '#FFE4E6'];
            return {
              x: Math.random() * width,
              y: Math.random() * height,
              size: 4.5 + Math.random() * 6.5,
              vx: 26 + Math.random() * 40,
              vy: 20 + Math.random() * 34,
              rot: Math.random() * Math.PI * 2,
              rotSpeed: (Math.random() - 0.5) * 3.1,
              tilt: Math.random() * Math.PI * 2,
              tiltSpeed: 1.8 + Math.random() * 2.4,
              phase: Math.random() * Math.PI * 2,
              color: palette[Math.floor(Math.random() * palette.length)],
              alpha: 0.58 + Math.random() * 0.36,
            };
          })
        : [];

    // 4. Canyon: flowing wind dust ribbons + warm sand motes + soaring distant birds
    const sandMotes =
      mode === 'canyon'
        ? Array.from({ length: 54 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 1 + Math.random() * 2.8,
            vx: 38 + Math.random() * 55,
            vy: (Math.random() - 0.5) * 10,
            phase: Math.random() * Math.PI * 2,
            alpha: 0.2 + Math.random() * 0.38,
          }))
        : [];

    const birds =
      mode === 'canyon'
        ? Array.from({ length: 4 }, (_, i) => ({
            x: width * (0.1 + i * 0.22),
            y: height * (0.18 + (i % 3) * 0.06),
            speed: 22 + i * 5,
            scale: 0.75 + (i % 2) * 0.35,
            phase: i * 1.4,
          }))
        : [];

    // 5. Lagoon: glowing bioluminescent plankton swarms + rolling cyan foam crests
    const plankton =
      mode === 'lagoon'
        ? Array.from({ length: 60 }, () => ({
            x: Math.random() * width,
            y: height * (0.42 + Math.random() * 0.58),
            r: 1.2 + Math.random() * 3.2,
            vx: (Math.random() - 0.5) * 16,
            vy: -3 - Math.random() * 10,
            phase: Math.random() * Math.PI * 2,
            alpha: 0.3 + Math.random() * 0.55,
          }))
        : [];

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

      if (mode === 'forest') {
        // Swaying foreground tree branches framing left & right edges
        drawSwayingBranch(ctx, -12, height * 0.22, 1, 1.15, t, 0.4);
        drawSwayingBranch(ctx, width + 12, height * 0.28, -1, 1.05, t, 2.1);
        drawSwayingBranch(ctx, -16, height * 0.94, 1, 1.25, t, 1.2);

        // Wind-blown tumbling leaves drifting diagonally through sunbeams
        for (const l of forestLeaves) {
          if (!prefersReduced) {
            const gust = Math.sin(t * 0.65 + l.phase) * 26;
            l.x += (l.vx + gust) * dt;
            l.y += (l.vy + Math.sin(t * 1.4 + l.phase) * 12) * dt;
            l.rot += l.rotSpeed * dt;
            l.tilt += l.tiltSpeed * dt;
            if (l.y > height + 24 || l.x > width + 24) {
              l.x = Math.random() > 0.5 ? -20 : Math.random() * width;
              l.y = Math.random() > 0.5 ? Math.random() * height * 0.6 : -20;
            }
          }
          drawForestLeaf(ctx, l.x, l.y, l.size, l.rot, l.tilt, l.color, l.alpha);
        }

        // Warm golden fireflies pulsing among ferns
        for (const f of fireflies) {
          if (!prefersReduced) {
            f.x += (f.vx + Math.sin(t * 0.9 + f.phase) * 14) * dt;
            f.y += (f.vy + Math.cos(t * 0.7 + f.phase) * 8) * dt;
            if (f.y < -20) {
              f.y = height + 16;
              f.x = Math.random() * width;
            }
            if (f.x < -20) f.x = width + 20;
            if (f.x > width + 20) f.x = -20;
          }
          const pulse = 0.45 + 0.55 * Math.sin(t * 2.1 + f.phase);
          const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 3.8);
          g.addColorStop(0, `rgba(254, 249, 195, ${f.alpha * pulse})`);
          g.addColorStop(0.45, `rgba(163, 230, 53, ${f.alpha * 0.4 * pulse})`);
          g.addColorStop(1, 'rgba(134, 239, 172, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (mode === 'aurora' || mode === 'lagoon') {
        // Twinkling midnight sky stars
        for (const s of stars) {
          const tw = 0.35 + 0.65 * Math.sin(t * s.speed + s.phase);
          ctx.fillStyle = `rgba(224, 242, 254, ${tw * 0.85})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Occasional shooting star gliding across sky
        if (!prefersReduced) {
          if (shootingStar.life > 0) {
            shootingStar.x += shootingStar.vx * dt;
            shootingStar.y += shootingStar.vy * dt;
            shootingStar.life -= dt;
            const sg = ctx.createLinearGradient(
              shootingStar.x,
              shootingStar.y,
              shootingStar.x - shootingStar.vx * 0.14,
              shootingStar.y - shootingStar.vy * 0.14
            );
            sg.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, shootingStar.life)})`);
            sg.addColorStop(1, 'rgba(125, 211, 252, 0)');
            ctx.strokeStyle = sg;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(shootingStar.x, shootingStar.y);
            ctx.lineTo(
              shootingStar.x - shootingStar.vx * 0.14,
              shootingStar.y - shootingStar.vy * 0.14
            );
            ctx.stroke();
          } else {
            shootingStar.cooldown -= dt;
            if (shootingStar.cooldown <= 0) {
              shootingStar = {
                x: Math.random() * width * 0.75,
                y: height * (0.04 + Math.random() * 0.18),
                vx: 380 + Math.random() * 180,
                vy: 140 + Math.random() * 90,
                life: 0.9,
                cooldown: 4.5 + Math.random() * 5.5,
              };
            }
          }
        }

        if (mode === 'aurora') {
          for (const p of iceMotes) {
            if (!prefersReduced) {
              p.x += (p.vx + Math.sin(t * 0.8 + p.phase) * 10) * dt;
              p.y += p.vy * dt;
              if (p.y > height + 16) {
                p.y = -16;
                p.x = Math.random() * width;
              }
              if (p.x > width + 16) p.x = -16;
            }
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.5);
            g.addColorStop(0, `rgba(167, 243, 208, ${p.alpha})`);
            g.addColorStop(1, 'rgba(94, 234, 212, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Animated glowing cyan bioluminescent wave-foam ribbons rolling toward shoreline
          for (let w = 0; w < 3; w++) {
            const baseY = height * (0.66 + w * 0.11);
            const alpha = (0.28 - w * 0.05) * (0.7 + 0.3 * Math.sin(t * 1.4 + w));
            ctx.beginPath();
            for (let x = 0; x <= width; x += 28) {
              const y =
                baseY +
                Math.sin(x * 0.008 + t * (1.2 + w * 0.25) + w * 2) * 12 +
                Math.cos(x * 0.02 - t * 0.9) * 5;
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = `rgba(56, 189, 248, ${alpha})`;
            ctx.lineWidth = 2.6 - w * 0.4;
            ctx.shadowColor = 'rgba(14, 165, 233, 0.9)';
            ctx.shadowBlur = 12;
            ctx.stroke();
            ctx.shadowBlur = 0;
          }

          for (const p of plankton) {
            if (!prefersReduced) {
              p.x += (p.vx + Math.sin(t * 0.9 + p.phase) * 12) * dt;
              p.y += p.vy * dt;
              if (p.y < height * 0.38) {
                p.y = height + 10;
                p.x = Math.random() * width;
              }
              if (p.x < -16) p.x = width + 16;
              if (p.x > width + 16) p.x = -16;
            }
            const pulse = 0.45 + 0.55 * Math.sin(t * 2.4 + p.phase);
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.2);
            g.addColorStop(0, `rgba(186, 230, 253, ${p.alpha * pulse})`);
            g.addColorStop(0.5, `rgba(56, 189, 248, ${p.alpha * 0.45 * pulse})`);
            g.addColorStop(1, 'rgba(14, 165, 233, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (mode === 'sakura') {
        // Tumbling notched cherry blossom petals swirling in spring gusts
        for (const p of sakuraPetals) {
          if (!prefersReduced) {
            const swirl = Math.sin(t * 0.85 + p.phase) * 28;
            p.x += (p.vx + swirl) * dt;
            p.y += (p.vy + Math.cos(t * 1.1 + p.phase) * 10) * dt;
            p.rot += p.rotSpeed * dt;
            p.tilt += p.tiltSpeed * dt;
            if (p.y > height + 24 || p.x > width + 24) {
              p.x = Math.random() > 0.45 ? -24 : Math.random() * width;
              p.y = Math.random() > 0.45 ? Math.random() * height * 0.65 : -24;
            }
          }
          drawSakuraPetal(ctx, p.x, p.y, p.size, p.rot, p.tilt, p.color, p.alpha);
        }
      } else if (mode === 'canyon') {
        // Flowing golden desert wind/dust ribbons sweeping right
        for (let r = 0; r < 4; r++) {
          const ry = height * (0.48 + r * 0.13);
          const alpha = 0.14 * (0.65 + 0.35 * Math.sin(t * 0.7 + r * 1.5));
          ctx.beginPath();
          for (let x = 0; x <= width; x += 36) {
            const y = ry + Math.sin(x * 0.005 - t * (0.9 + r * 0.18) + r) * 18;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = `rgba(253, 224, 71, ${alpha})`;
          ctx.lineWidth = 2 + r * 0.5;
          ctx.stroke();
        }

        // Warm sunlit sand motes blowing briskly across the canyon
        for (const m of sandMotes) {
          if (!prefersReduced) {
            m.x += m.vx * dt;
            m.y += (m.vy + Math.sin(t * 1.2 + m.phase) * 10) * dt;
            if (m.x > width + 20) {
              m.x = -20;
              m.y = Math.random() * height;
            }
          }
          const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2.5);
          g.addColorStop(0, `rgba(254, 240, 138, ${m.alpha})`);
          g.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Distant soaring desert bird silhouettes gliding across sunset sky
        for (const b of birds) {
          if (!prefersReduced) {
            b.x += b.speed * dt;
            b.y += Math.sin(t * 0.55 + b.phase) * 8 * dt;
            if (b.x > width + 40) {
              b.x = -40;
              b.y = height * (0.14 + Math.random() * 0.18);
            }
          }
          const flap = Math.sin(t * 4.2 + b.phase) * 5;
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.scale(b.scale, b.scale);
          ctx.strokeStyle = 'rgba(67, 20, 7, 0.55)';
          ctx.lineWidth = 1.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-12, flap);
          ctx.quadraticCurveTo(-5, -5 - flap * 0.4, 0, 0);
          ctx.quadraticCurveTo(5, -5 - flap * 0.4, 12, flap);
          ctx.stroke();
          ctx.restore();
        }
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
  }, [enabled, isCoral, realm.id]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{ background: realm.fallbackBg }}
      aria-hidden="true"
    >
      {/* Fallback static photo visible only while WebGL loads or when motion is paused */}
      <div
        key={realm.id}
        className={`absolute -inset-6 bg-cover bg-center transition-opacity duration-700 ${
          webglReady && enabled ? 'opacity-0' : 'opacity-100'
        } ${enabled ? 'animate-ocean-pan' : ''}`}
        style={{ backgroundImage: `url(${realm.image})` }}
      />

      {/* Unified Live WebGL Shader Engine for ALL 6 Nature Realms */}
      {enabled && (
        <canvas
          ref={glCanvasRef}
          className={`absolute inset-0 w-full h-full block transition-opacity duration-700 ${
            webglReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Measured Atmospheric Readability Scrim per Realm */}
      <div className={`absolute inset-0 bg-gradient-to-b ${realm.overlayClass}`} />

      {/* Coral Sea Schooling Fish & Bubbles */}
      {isCoral && enabled && (
        <canvas
          ref={fxCanvasRef}
          className="absolute inset-0 w-full h-full block"
        />
      )}

      {/* Living Flora, Petals, Waves, Aurora Stars, Dust & Birds for the other 5 Realms */}
      {!isCoral && enabled && (
        <canvas
          ref={realmFxCanvasRef}
          className="absolute inset-0 w-full h-full block"
        />
      )}
    </div>
  );
}
