/* Real-Time GPU WebGL Navier-Stokes Fluid & Filmic Silk Light Engine
   3 Cinema-Grade Optical Modes:
   - biolum : Restrained Midnight Bioluminescence (Avatar-inspired footstep glow in dark water/mist)
   - silk   : Liquid Satin / Apple Wallpaper Specular Folds (high-viscosity sculptural silk)
   - mist   : TeamLab Volumetric Aurora Mist (buoyant ethereal light fog)
*/
window.MoodCanvas = window.MoodCanvas || {};

(function (MC) {
  const { hexToRgb } = MC.Noise;

  const BASE_VERTEX = `
    precision highp float;
    attribute vec2 aPosition;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform vec2 texelSize;
    void main () {
      vUv = aPosition * 0.5 + 0.5;
      vL = vUv - vec2(texelSize.x, 0.0);
      vR = vUv + vec2(texelSize.x, 0.0);
      vT = vUv + vec2(0.0, texelSize.y);
      vB = vUv - vec2(0.0, texelSize.y);
      gl_Position = vec4(aPosition, 0.0, 1.0);
    }
  `;

  const CLEAR_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTexture;
    uniform float value;
    void main () {
      gl_FragColor = value * texture2D(uTexture, vUv);
    }
  `;

  const SPLAT_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTarget;
    uniform float aspectRatio;
    uniform vec3 color;
    uniform vec2 point;
    uniform float radius;
    uniform float isDye;
    void main () {
      vec2 p = vUv - point.xy;
      p.x *= aspectRatio;
      float falloff = exp(-dot(p, p) / radius);
      vec3 base = texture2D(uTarget, vUv).xyz;
      if (isDye > 0.5) {
        // Soft filmic dye blending: prevents blown-out bright patches when strokes overlap
        vec3 splat = falloff * color;
        vec3 damped = splat * (1.0 - clamp(base * 0.78, 0.0, 0.88));
        gl_FragColor = vec4(base + damped, 1.0);
      } else {
        gl_FragColor = vec4(base + falloff * color, 1.0);
      }
    }
  `;

  const RING_SPLAT_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTarget;
    uniform float aspectRatio;
    uniform vec3 color;
    uniform vec2 point;
    uniform float ringRadius;
    uniform float ringWidth;
    void main () {
      vec2 p = vUv - point.xy;
      p.x *= aspectRatio;
      float d = length(p);
      float band = d - ringRadius;
      float ring = exp(-(band * band) / max(0.00001, ringWidth));
      vec3 base = texture2D(uTarget, vUv).xyz;
      vec3 damped = (ring * color) * (1.0 - clamp(base * 0.78, 0.0, 0.88));
      gl_FragColor = vec4(base + damped, 1.0);
    }
  `;

  const RING_VEL_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTarget;
    uniform float aspectRatio;
    uniform vec2 point;
    uniform float ringRadius;
    uniform float ringWidth;
    uniform float strength;
    uniform float swirl;
    void main () {
      vec2 p = vUv - point.xy;
      p.x *= aspectRatio;
      float d = length(p) + 0.0001;
      vec2 dir = p / d;
      vec2 tang = vec2(-dir.y, dir.x);
      float band = d - ringRadius;
      float w = exp(-(band * band) / max(0.00001, ringWidth));
      vec2 impulse = (dir * strength + tang * swirl) * w;
      vec2 base = texture2D(uTarget, vUv).xy;
      gl_FragColor = vec4(base + impulse, 0.0, 1.0);
    }
  `;

  const ADVECTION_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uVelocity;
    uniform sampler2D uSource;
    uniform vec2 texelSize;
    uniform float dt;
    uniform float dissipation;
    uniform vec2 buoyancy;
    void main () {
      vec2 vel = texture2D(uVelocity, vUv).xy;
      vec2 coord = vUv - dt * (vel + buoyancy) * texelSize;
      vec4 result = texture2D(uSource, coord);
      float decay = 1.0 + dissipation * dt;
      gl_FragColor = result / decay;
    }
  `;

  const DIVERGENCE_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uVelocity;
    void main () {
      float L = texture2D(uVelocity, vL).x;
      float R = texture2D(uVelocity, vR).x;
      float T = texture2D(uVelocity, vT).y;
      float B = texture2D(uVelocity, vB).y;
      vec2 C = texture2D(uVelocity, vUv).xy;
      if (vL.x < 0.0) { L = -C.x; }
      if (vR.x > 1.0) { R = -C.x; }
      if (vT.y > 1.0) { T = -C.y; }
      if (vB.y < 0.0) { B = -C.y; }
      float div = 0.5 * (R - L + T - B);
      gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
    }
  `;

  const CURL_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uVelocity;
    void main () {
      float L = texture2D(uVelocity, vL).y;
      float R = texture2D(uVelocity, vR).y;
      float T = texture2D(uVelocity, vT).x;
      float B = texture2D(uVelocity, vB).x;
      float vorticity = R - L - T + B;
      gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
    }
  `;

  const VORTICITY_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uVelocity;
    uniform sampler2D uCurl;
    uniform float curl;
    uniform float dt;
    void main () {
      float L = texture2D(uCurl, vL).x;
      float R = texture2D(uCurl, vR).x;
      float T = texture2D(uCurl, vT).x;
      float B = texture2D(uCurl, vB).x;
      float C = texture2D(uCurl, vUv).x;
      vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      force /= length(force) + 0.0001;
      force *= curl * C;
      force.y *= -1.0;
      vec2 vel = texture2D(uVelocity, vUv).xy;
      vel += force * dt;
      vel = clamp(vel, -1000.0, 1000.0);
      gl_FragColor = vec4(vel, 0.0, 1.0);
    }
  `;

  const PRESSURE_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uPressure;
    uniform sampler2D uDivergence;
    void main () {
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      float divergence = texture2D(uDivergence, vUv).x;
      float pressure = (L + R + B + T - divergence) * 0.25;
      gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
    }
  `;

  const GRADIENT_SUBTRACT_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uPressure;
    uniform sampler2D uVelocity;
    void main () {
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      vec2 vel = texture2D(uVelocity, vUv).xy;
      vel.xy -= vec2(R - L, T - B);
      gl_FragColor = vec4(vel, 0.0, 1.0);
    }
  `;

  const BLUR_FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTexture;
    uniform vec2 texelSize;
    uniform vec2 direction;
    void main () {
      vec2 off1 = 1.4117647 * direction * texelSize;
      vec2 off2 = 3.2941176 * direction * texelSize;
      vec2 off3 = 5.1764706 * direction * texelSize;
      vec3 sum = texture2D(uTexture, vUv).rgb * 0.19648255;
      sum += texture2D(uTexture, vUv + off1).rgb * 0.29690696;
      sum += texture2D(uTexture, vUv - off1).rgb * 0.29690696;
      sum += texture2D(uTexture, vUv + off2).rgb * 0.09447039;
      sum += texture2D(uTexture, vUv - off2).rgb * 0.09447039;
      sum += texture2D(uTexture, vUv + off3).rgb * 0.01038136;
      sum += texture2D(uTexture, vUv - off3).rgb * 0.01038136;
      gl_FragColor = vec4(sum, 1.0);
    }
  `;

  // Cinema-grade 6-Material ACES Filmic Display Shader:
  // Mode 0 (biolum): Deep obsidian water + curling bioluminescence + suspended glowing micro-plankton sparkles
  // Mode 1 (silk)  : Apple-style 3D sculpted liquid satin / metallic silk folds with iridescent Fresnel sheen
  // Mode 2 (mist)  : Towering vertical Aurora Borealis light curtains bent by live fluid motion + subtle starfield
  // Mode 3 (prism) : Molten obsidian opal / thin-film iridescent liquid glass with subtle chromatic dispersion
  // Mode 4 (water) : Sacred moonlit pool with refracted underwater caustic light webs & glassy ripples
  // Mode 5 (ember) : Drifting cosmic stardust & glowing gossamer filaments carried by live fluid vortices
  const DISPLAY_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;

    uniform sampler2D uDye;
    uniform sampler2D uBloom;
    uniform sampler2D uVelocity;
    uniform vec3 uBgDark;
    uniform vec3 uBgMid;
    uniform vec3 uPrimaryCol;
    uniform vec3 uSecondaryCol;
    uniform vec3 uSpecularTint;
    uniform float uTime;
    uniform float uMode;       // 0=biolum, 1=silk, 2=mist, 3=prism, 4=water, 5=ember
    uniform float uBloomStrength;
    uniform float uSpecularStrength;
    uniform vec2 uPointer;
    uniform float uPointerGlow;
    uniform float uAspect;

    vec3 acesFilm(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash12(i);
      float b = hash12(i + vec2(1.0, 0.0));
      float c = hash12(i + vec2(0.0, 1.0));
      float d = hash12(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * vnoise(p);
        p = p * 2.03 + vec2(17.1, 31.7);
        a *= 0.5;
      }
      return v;
    }

    // Restrained thin-film spectral iridescence cosine palette
    vec3 thinFilm(float t) {
      return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
    }

    // Underwater refracted caustic network
    float causticPattern(vec2 uv, float t) {
      vec2 p = uv;
      float c = 0.0;
      float amp = 0.55;
      for (int i = 0; i < 3; i++) {
        vec2 q = p + vec2(sin(p.y * 1.4 + t * 0.55), cos(p.x * 1.3 - t * 0.48)) * 0.65;
        float w = abs(sin(q.x * 2.1 + cos(q.y * 2.3 + t * 0.35)));
        c += pow(1.0 - w, 4.0) * amp;
        p = p * 1.62 + vec2(3.7, 5.1);
        amp *= 0.52;
      }
      return c;
    }

    void main () {
      vec2 centered = vUv - vec2(0.5, 0.48);
      centered.x *= uAspect * 0.72;
      float bgRad = smoothstep(1.18, 0.0, length(centered));
      vec3 bg = mix(uBgDark, uBgMid, bgRad * 0.65);

      vec3 c     = texture2D(uDye, vUv).rgb;
      vec3 bloom = texture2D(uBloom, vUv).rgb;
      vec2 vel   = texture2D(uVelocity, vUv).xy;

      // Fluid height & 3D surface normal
      vec3 cL = texture2D(uDye, vL).rgb;
      vec3 cR = texture2D(uDye, vR).rgb;
      vec3 cT = texture2D(uDye, vT).rgb;
      vec3 cB = texture2D(uDye, vB).rgb;

      float hL = dot(cL, vec3(0.299, 0.587, 0.114));
      float hR = dot(cR, vec3(0.299, 0.587, 0.114));
      float hT = dot(cT, vec3(0.299, 0.587, 0.114));
      float hB = dot(cB, vec3(0.299, 0.587, 0.114));
      float hC = dot(c,  vec3(0.299, 0.587, 0.114));

      vec2 pd = vUv - uPointer;
      pd.x *= uAspect;
      float pGlow = exp(-dot(pd, pd) / 0.015) * uPointerGlow;

      vec3 hdr = bg;

      if (uMode < 0.5) {
        // ============================================================
        // MODE 0: 暗夜流光 (Bioluminescent Dark Water + Shimmering Plankton)
        // ============================================================
        vec3 normal = normalize(vec3((hL - hR) * 5.0, (hB - hT) * 5.0, 0.3));
        vec3 lightDir = normalize(vec3(0.4, 0.7, 0.65));
        float spec = pow(max(dot(normal, normalize(lightDir + vec3(0.0, 0.0, 1.0))), 0.0), 28.0);

        vec2 sparkGrid = (vUv - vel * 0.00018) * vec2(uAspect * 95.0, 95.0);
        vec2 cell = floor(sparkGrid);
        vec2 f = fract(sparkGrid) - 0.5;
        float rnd = hash12(cell);
        vec2 jitter = vec2(hash12(cell + 13.7), hash12(cell + 47.2)) - 0.5;
        float dist = length(f - jitter * 0.62);
        float twinkle = 0.45 + 0.55 * sin(uTime * (2.5 + rnd * 4.5) + rnd * 40.0);
        float wakeMask = smoothstep(0.03, 0.28, hC) + pGlow * 0.45;
        float spark = smoothstep(0.14, 0.0, dist) * step(0.68, rnd) * twinkle * wakeMask;

        float edgeGlow = length(vec2(hR - hL, hT - hB)) * 4.5;
        vec3 bioCol = c * 0.78 + uPrimaryCol * edgeGlow * 0.55 + uSpecularTint * (spec * 0.35 * smoothstep(0.02, 0.25, hC));
        vec3 plankton = mix(uSpecularTint, vec3(0.92, 1.0, 1.0), 0.65) * spark * 1.45;

        hdr = uBgDark * 0.92 + bg * 0.25 + bioCol + bloom * (uBloomStrength * 0.9) + plankton + uSpecularTint * pGlow * 0.055;

      } else if (uMode < 1.5) {
        // ============================================================
        // MODE 1: 液态丝绸 (Apple Pro 3D Sculpted Satin / Metallic Silk)
        // ============================================================
        vec2 warpUv = vUv * vec2(uAspect * 1.6, 1.6) - vel * 0.00055;
        float baseFold = fbm(warpUv + vec2(uTime * 0.045, -uTime * 0.032));
        float fold2 = fbm(warpUv * 1.9 + vec2(baseFold * 1.6, uTime * 0.03));

        float eps = 0.008;
        float fR = fbm((vUv + vec2(eps, 0.0)) * vec2(uAspect * 1.6, 1.6) - vel * 0.00055 + vec2(uTime * 0.045, -uTime * 0.032));
        float fT = fbm((vUv + vec2(0.0, eps)) * vec2(uAspect * 1.6, 1.6) - vel * 0.00055 + vec2(uTime * 0.045, -uTime * 0.032));

        float sx = (fR - baseFold) * 14.0 + (hR - hL) * 24.0;
        float sy = (fT - baseFold) * 14.0 + (hT - hB) * 24.0;
        vec3 N = normalize(vec3(-sx, -sy, 0.55));
        vec3 V = vec3(0.0, 0.0, 1.0);

        vec3 L1 = normalize(vec3(0.55, 0.72, 0.52));
        vec3 L2 = normalize(vec3(-0.68, -0.32, 0.58));
        float diff1 = max(dot(N, L1), 0.0);
        float diff2 = max(dot(N, L2), 0.0);
        float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 36.0);
        float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 18.0);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);

        float ridge = smoothstep(0.32, 0.68, sin((baseFold * 2.4 + fold2 * 1.6 + hC * 2.2) * 5.2) * 0.5 + 0.5);

        vec3 satinBase = mix(uBgDark, uPrimaryCol * 0.52, ridge * 0.65 + diff1 * 0.35);
        satinBase = mix(satinBase, uSecondaryCol * 0.65, smoothstep(0.35, 0.85, fold2) * 0.55);
        satinBase += c * (0.62 + 0.65 * diff1);

        vec3 sheen = mix(uSpecularTint, vec3(0.95, 0.97, 1.0), 0.45) * (spec1 * 0.68 + spec2 * 0.24 + fresnel * 0.28);
        hdr = satinBase * (0.72 + 0.45 * diff1 + 0.22 * diff2) + sheen + bloom * 0.16;

      } else if (uMode < 2.5) {
        // ============================================================
        // MODE 2: 极光雾境 (Vertical Shimmering Aurora Curtains + Starfield)
        // ============================================================
        float horizon = smoothstep(0.95, 0.05, vUv.y);
        vec3 sky = mix(uBgDark * 0.7, uBgMid * 1.15, pow(horizon, 1.8));

        vec2 starCell = floor(vUv * vec2(uAspect * 110.0, 110.0));
        vec2 starF = fract(vUv * vec2(uAspect * 110.0, 110.0)) - 0.5;
        float sRnd = hash12(starCell);
        float sTwinkle = 0.5 + 0.5 * sin(uTime * (1.2 + sRnd * 3.0) + sRnd * 50.0);
        float star = smoothstep(0.11, 0.0, length(starF)) * step(0.965, sRnd) * sTwinkle * smoothstep(0.18, 0.65, vUv.y);
        sky += vec3(0.82, 0.9, 1.0) * star * 0.65;

        float fluidBend = vel.x * 0.0012 + (hC * 0.35);
        float xCoord = vUv.x * uAspect * 2.2 + fluidBend;
        float curtain1 = fbm(vec2(xCoord * 1.8 + uTime * 0.07, vUv.y * 0.45 - uTime * 0.04));
        float curtain2 = fbm(vec2(xCoord * 3.6 - uTime * 0.09, vUv.y * 0.35 - uTime * 0.06));
        float verticalRays = pow(smoothstep(0.28, 0.78, curtain1 * 0.62 + curtain2 * 0.48), 1.6);

        float bandCenter = 0.46 + 0.12 * sin(vUv.x * 4.5 + uTime * 0.25 + fluidBend * 2.0);
        float bandMask = exp(-pow((vUv.y - bandCenter) * 3.1, 2.0));
        float rayStreaks = 0.65 + 0.35 * sin(xCoord * 28.0 + curtain2 * 6.0 + uTime * 0.6);

        vec3 auroraTint = mix(uPrimaryCol, uSecondaryCol, smoothstep(0.25, 0.78, vUv.y));
        vec3 auroraCurtain = auroraTint * verticalRays * bandMask * rayStreaks * 0.85;

        vec3 cUp1 = texture2D(uDye, clamp(vUv - vec2(0.0, 0.035), 0.0, 1.0)).rgb;
        vec3 cUp2 = texture2D(uDye, clamp(vUv - vec2(0.0, 0.075), 0.0, 1.0)).rgb;
        vec3 stretchedFluid = (c * 0.45 + cUp1 * 0.35 + cUp2 * 0.25) * rayStreaks;

        hdr = sky + auroraCurtain + stretchedFluid * 0.75 + bloom * (uBloomStrength * 0.85) + auroraTint * pGlow * 0.06;

      } else if (uMode < 3.5) {
        // ============================================================
        // MODE 3: 琉璃虹彩 (Molten Obsidian Opal & Thin-Film Liquid Crystal)
        // ============================================================
        vec2 gradH = vec2(hR - hL, hT - hB);
        float slope = length(gradH);
        vec3 N = normalize(vec3(-gradH.x * 16.0, -gradH.y * 16.0, 0.36));
        vec3 V = vec3(0.0, 0.0, 1.0);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.2);

        // Subtle chromatic dispersion along fluid gradient
        vec2 dispOff = gradH * 0.045;
        float rCh = texture2D(uDye, clamp(vUv + dispOff, 0.0, 1.0)).r;
        float gCh = c.g;
        float bCh = texture2D(uDye, clamp(vUv - dispOff, 0.0, 1.0)).b;
        vec3 dispersed = vec3(rCh, gCh, bCh);

        // Thin-film interference rainbow sheen modulated by mood palette (restrained & glassy!)
        float filmPhase = hC * 1.85 + (1.0 - ndotv) * 1.45 + uTime * 0.06;
        vec3 irid = mix(thinFilm(filmPhase), mix(uPrimaryCol, uSecondaryCol, 0.5), 0.38);
        float activeGlass = smoothstep(0.015, 0.22, hC + slope * 1.8);

        // Crisp liquid-glass studio highlights
        vec3 L1 = normalize(vec3(0.45, 0.8, 0.55));
        vec3 L2 = normalize(vec3(-0.7, 0.2, 0.6));
        float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 64.0);
        float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 32.0);

        vec3 glassBody = mix(uBgDark * 0.9, dispersed * 0.52, activeGlass);
        vec3 prismFilm = irid * (fresnel * 0.82 + slope * 3.2) * activeGlass;
        vec3 wetSpec = vec3(0.95, 0.98, 1.0) * (spec1 * 0.95 + spec2 * 0.35) * activeGlass;

        hdr = glassBody + prismFilm * 0.72 + wetSpec + bloom * 0.22 + irid * pGlow * 0.05;

      } else if (uMode < 4.5) {
        // ============================================================
        // MODE 4: 墨影水波 (Moonlit Zen Mirror-Pool & Underwater Caustics)
        // ============================================================
        // Refracted underwater caustic web gently warped by live fluid velocity
        vec2 poolUv = vUv * vec2(uAspect * 3.4, 3.4) - vel * 0.00075;
        float caust1 = causticPattern(poolUv, uTime * 0.65);
        float caust2 = causticPattern(poolUv * 1.35 + vec2(2.4, -1.9), -uTime * 0.5);
        float causticWeb = (caust1 * 0.65 + caust2 * 0.45);

        // Subtle ambient water illumination amplified richly where fluid ripples pass
        float rippleEnergy = smoothstep(0.01, 0.32, hC) + clamp(length(vel) * 0.008, 0.0, 0.85) + pGlow * 0.5;
        vec3 deepPool = mix(uBgDark, uBgMid * 0.85, bgRad * 0.7);
        vec3 causticTint = mix(uPrimaryCol, mix(uSpecularTint, vec3(0.92, 0.97, 1.0), 0.35), 0.42);

        // Crisp glassy water-surface concentric specular reflections
        vec3 N = normalize(vec3((hL - hR) * 14.0, (hB - hT) * 14.0, 0.32));
        vec3 L = normalize(vec3(0.35, 0.78, 0.62));
        float moonSpec = pow(max(dot(N, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 52.0);

        vec3 ambientCaustic = causticTint * causticWeb * (0.14 + rippleEnergy * 0.58);
        vec3 fluidTint = c * 0.38;
        vec3 waterGlint = vec3(0.92, 0.97, 1.0) * moonSpec * (0.55 + rippleEnergy * 0.6);

        hdr = deepPool + ambientCaustic + fluidTint + waterGlint + bloom * 0.24;

      } else {
        // ============================================================
        // MODE 5: 星尘余烬 (Swirling Cosmic Stardust & Gossamer Filaments)
        // ============================================================
        // Deep velvet cosmos with delicate background stars
        vec3 cosmos = uBgDark * 0.95 + bg * 0.18;

        // 3 parallax layers of fine drifting stardust advected smoothly by fluid velocity!
        vec3 dustAccum = vec3(0.0);
        for (int layer = 0; layer < 3; layer++) {
          float fl = float(layer);
          float scale = 55.0 + fl * 48.0;
          vec2 drift = vec2(uTime * (0.012 + fl * 0.007), -uTime * (0.018 + fl * 0.009));
          vec2 advUv = vUv - vel * (0.00028 + fl * 0.00014) + drift;
          vec2 g = advUv * vec2(uAspect * scale, scale);
          vec2 id = floor(g);
          vec2 f = fract(g) - 0.5;
          float r = hash12(id + fl * 71.3);
          vec2 off = vec2(hash12(id + 19.1 + fl), hash12(id + 83.4 + fl)) - 0.5;
          float d = length(f - off * 0.68);
          float tw = 0.4 + 0.6 * sin(uTime * (2.0 + r * 5.0) + r * 60.0);
          float threshold = 0.84 + fl * 0.03;
          float dotMask = smoothstep(0.16 - fl * 0.02, 0.0, d) * step(threshold, r) * tw;

          // Brighter warm/cool embers inside active fluid eddies, faint starlight outside
          float wake = 0.16 + smoothstep(0.015, 0.26, hC) * 1.45 + pGlow * 0.6;
          vec3 emberCol = mix(uPrimaryCol, mix(uSecondaryCol, vec3(1.0, 0.96, 0.9), 0.55), fract(r * 7.3));
          dustAccum += emberCol * dotMask * wake * (0.9 - fl * 0.18);
        }

        // Delicate high-contrast gossamer nebula ridge lines along fluid shear
        float shear = length(vec2(hR - hL, hT - hB)) * 6.5;
        vec3 filaments = mix(uPrimaryCol, uSecondaryCol, smoothstep(0.0, 0.5, hC)) * pow(clamp(shear, 0.0, 1.4), 1.35) * 0.65;

        hdr = cosmos + c * 0.42 + filaments + dustAccum + bloom * (uBloomStrength * 0.85) + uPrimaryCol * pGlow * 0.045;
      }

      // Subtle atmospheric edge vignette
      float vig = smoothstep(1.42, 0.32, length(centered));
      hdr *= (0.76 + 0.24 * vig);

      // ACES Filmic Tone Mapping + refined contrast
      vec3 mapped = acesFilm(hdr * 1.08);
      mapped = pow(mapped, vec3(1.0 / 1.06));

      // Ultra-subtle film grain (zero 8-bit banding)
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * 0.013;
      mapped = clamp(mapped + grain, 0.0, 1.0);

      gl_FragColor = vec4(mapped, 1.0);
    }
  `;

  function hexToLinearVec3(hex) {
    const rgb = hexToRgb(hex);
    return [
      Math.pow(rgb.r / 255, 1.25),
      Math.pow(rgb.g / 255, 1.25),
      Math.pow(rgb.b / 255, 1.25),
    ];
  }

  class FluidEngine {
    constructor(canvas, onRippleCallback) {
      this.canvas = canvas;
      this.onRippleCallback = onRippleCallback;

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.style = 'biolum'; // 'biolum' | 'silk' | 'mist'
      this.blueprint = MC.MoodEngine.getInitialBlueprint();
      this.time = 0;
      this.lastTime = performance.now();
      this.rafId = null;

      this.pointer = {
        x: 0.5,
        y: 0.5,
        prevX: 0.5,
        prevY: 0.5,
        dx: 0,
        dy: 0,
        moved: false,
        active: false,
        glow: 0,
        lastActiveTime: -10,
        colorPhase: 0,
      };

      this.activeRings = [];
      this.ambientTimer = 0.5;
      this.ambientStreams = [
        { phase: 0.4, speed: 0.26, radiusX: 0.26, radiusY: 0.22, cx: 0.52, cy: 0.50 },
        { phase: 3.1, speed: 0.21, radiusX: 0.30, radiusY: 0.18, cx: 0.46, cy: 0.54 },
      ];

      this.initGL();
      this.resize();
      this.bindEvents();
      this.seedOpeningFlow();
    }

    initGL() {
      const params = {
        alpha: false,
        depth: false,
        stencil: false,
        antialias: false,
        preserveDrawingBuffer: true, // Needed for clean PNG wallpaper & gallery snapshots
      };

      let gl = this.canvas.getContext('webgl2', params);
      const isWebGL2 = !!gl;
      if (!gl) {
        gl = this.canvas.getContext('webgl', params) || this.canvas.getContext('experimental-webgl', params);
      }
      this.gl = gl;
      this.isWebGL2 = isWebGL2;

      let halfFloatTexType;
      let supportLinear;
      if (isWebGL2) {
        gl.getExtension('EXT_color_buffer_float');
        gl.getExtension('EXT_color_buffer_half_float');
        supportLinear = !!(gl.getExtension('OES_texture_float_linear') || gl.getExtension('OES_texture_half_float_linear'));
        halfFloatTexType = gl.HALF_FLOAT;
      } else {
        const halfFloat = gl.getExtension('OES_texture_half_float');
        gl.getExtension('EXT_color_buffer_half_float');
        supportLinear = !!gl.getExtension('OES_texture_half_float_linear');
        halfFloatTexType = halfFloat ? halfFloat.HALF_FLOAT_OES : gl.UNSIGNED_BYTE;
      }

      this.ext = {
        halfFloatTexType,
        filtering: supportLinear ? gl.LINEAR : gl.NEAREST,
        formatRGBA: this.getSupportedFormat(gl, isWebGL2 ? gl.RGBA16F : gl.RGBA, gl.RGBA, halfFloatTexType),
        formatRG: this.getSupportedFormat(gl, isWebGL2 ? gl.RG16F : gl.RGBA, isWebGL2 ? gl.RG : gl.RGBA, halfFloatTexType),
        formatR: this.getSupportedFormat(gl, isWebGL2 ? gl.R16F : gl.RGBA, isWebGL2 ? gl.RED : gl.RGBA, halfFloatTexType),
      };

      // Full-screen quad
      this.quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
      this.elemBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.elemBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(0);

      // Compile Programs
      const baseVert = this.compileShader(gl.VERTEX_SHADER, BASE_VERTEX);
      this.programs = {
        clear: this.createProgram(baseVert, CLEAR_FRAG),
        splat: this.createProgram(baseVert, SPLAT_FRAG),
        ringSplat: this.createProgram(baseVert, RING_SPLAT_FRAG),
        ringVel: this.createProgram(baseVert, RING_VEL_FRAG),
        advection: this.createProgram(baseVert, ADVECTION_FRAG),
        divergence: this.createProgram(baseVert, DIVERGENCE_FRAG),
        curl: this.createProgram(baseVert, CURL_FRAG),
        vorticity: this.createProgram(baseVert, VORTICITY_FRAG),
        pressure: this.createProgram(baseVert, PRESSURE_FRAG),
        gradientSubtract: this.createProgram(baseVert, GRADIENT_SUBTRACT_FRAG),
        blur: this.createProgram(baseVert, BLUR_FRAG),
        display: this.createProgram(baseVert, DISPLAY_FRAG),
      };

      this.initFBOs();
    }

    getSupportedFormat(gl, internalFormat, format, type) {
      if (!this.supportRenderTextureFormat(gl, internalFormat, format, type)) {
        if (this.isWebGL2) {
          if (internalFormat === gl.R16F) return this.getSupportedFormat(gl, gl.RG16F, gl.RG, type);
          if (internalFormat === gl.RG16F) return this.getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, type);
        }
        return { internalFormat: gl.RGBA, format: gl.RGBA, type: gl.UNSIGNED_BYTE };
      }
      return { internalFormat, format, type };
    }

    supportRenderTextureFormat(gl, internalFormat, format, type) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      return status === gl.FRAMEBUFFER_COMPLETE;
    }

    compileShader(type, source) {
      const gl = this.gl;
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
      }
      return shader;
    }

    createProgram(vertShader, fragSource) {
      const gl = this.gl;
      const fragShader = this.compileShader(gl.FRAGMENT_SHADER, fragSource);
      const prog = gl.createProgram();
      gl.attachShader(prog, vertShader);
      gl.attachShader(prog, fragShader);
      gl.bindAttribLocation(prog, 0, 'aPosition');
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(prog));
      }
      const uniforms = {};
      const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const info = gl.getActiveUniform(prog, i);
        uniforms[info.name] = gl.getUniformLocation(prog, info.name);
      }
      return { program: prog, uniforms };
    }

    createFBO(w, h, formatSpec, filter) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, formatSpec.internalFormat, w, h, 0, formatSpec.format, formatSpec.type, null);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);

      return {
        texture: tex,
        fbo,
        width: w,
        height: h,
        texelSizeX: 1.0 / w,
        texelSizeY: 1.0 / h,
        attach(id) {
          gl.activeTexture(gl.TEXTURE0 + id);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          return id;
        },
      };
    }

    createDoubleFBO(w, h, formatSpec, filter) {
      let fbo1 = this.createFBO(w, h, formatSpec, filter);
      let fbo2 = this.createFBO(w, h, formatSpec, filter);
      return {
        width: w,
        height: h,
        texelSizeX: fbo1.texelSizeX,
        texelSizeY: fbo1.texelSizeY,
        get read() { return fbo1; },
        get write() { return fbo2; },
        swap() {
          const tmp = fbo1;
          fbo1 = fbo2;
          fbo2 = tmp;
        },
      };
    }

    getResolution(baseRes) {
      let aspect = this.width / Math.max(1, this.height);
      if (aspect < 1) aspect = 1.0 / aspect;
      const min = Math.round(baseRes);
      const max = Math.round(baseRes * aspect);
      return this.width > this.height ? { width: max, height: min } : { width: min, height: max };
    }

    initFBOs() {
      const gl = this.gl;
      const isCompact = Math.min(this.width, this.height) < 700;
      const simRes = this.getResolution(isCompact ? 128 : 160);
      const dyeRes = this.getResolution(isCompact ? 512 : 768);
      const bloomRes = this.getResolution(isCompact ? 144 : 192);
      this.pressureIterations = isCompact ? 18 : 24;

      this.velocity = this.createDoubleFBO(simRes.width, simRes.height, this.ext.formatRG, this.ext.filtering);
      this.dye = this.createDoubleFBO(dyeRes.width, dyeRes.height, this.ext.formatRGBA, this.ext.filtering);
      this.divergence = this.createFBO(simRes.width, simRes.height, this.ext.formatR, gl.NEAREST);
      this.curl = this.createFBO(simRes.width, simRes.height, this.ext.formatR, gl.NEAREST);
      this.pressure = this.createDoubleFBO(simRes.width, simRes.height, this.ext.formatR, gl.NEAREST);

      // Soft multi-pass optical bloom buffers
      this.bloomA = this.createFBO(bloomRes.width, bloomRes.height, this.ext.formatRGBA, this.ext.filtering);
      this.bloomB = this.createFBO(bloomRes.width, bloomRes.height, this.ext.formatRGBA, this.ext.filtering);
    }

    blit(target) {
      const gl = this.gl;
      if (!target) {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      } else {
        gl.viewport(0, 0, target.width, target.height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      }
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.initFBOs();
    }

    bindEvents() {
      this.activeTouches = new Map();

      window.addEventListener('resize', () => {
        this.resize();
        this.seedOpeningFlow();
      });

      const updatePointer = (clientX, clientY, isNewDown = false) => {
        const nx = clientX / Math.max(1, this.width);
        const ny = 1.0 - clientY / Math.max(1, this.height);
        this.pointer.prevX = isNewDown ? nx : this.pointer.x;
        this.pointer.prevY = isNewDown ? ny : this.pointer.y;
        this.pointer.x = nx;
        this.pointer.y = ny;
        this.pointer.dx = (nx - this.pointer.prevX) * (this.width / Math.max(1, this.height));
        this.pointer.dy = ny - this.pointer.prevY;
        this.pointer.moved = !isNewDown && Math.hypot(this.pointer.dx, this.pointer.dy) > 0.0005;
        this.pointer.active = true;
        this.pointer.lastActiveTime = this.time;
      };

      // Multi-touch support for iPhone & iPad (supports simultaneous multi-finger fluid ribbons!)
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.target !== this.canvas) return;
        const nx = e.clientX / Math.max(1, this.width);
        const ny = 1.0 - e.clientY / Math.max(1, this.height);
        this.activeTouches.set(e.pointerId, { x: nx, y: ny });
        updatePointer(e.clientX, e.clientY, true);
        this.triggerRipple(nx, ny);
      }, { passive: true });

      this.canvas.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') {
          const prev = this.activeTouches.get(e.pointerId);
          const nx = e.clientX / Math.max(1, this.width);
          const ny = 1.0 - e.clientY / Math.max(1, this.height);
          if (prev) {
            const dx = (nx - prev.x) * (this.width / Math.max(1, this.height));
            const dy = ny - prev.y;
            const speed = Math.hypot(dx, dy);
            if (speed > 0.0005) {
              const cfg = this.getModeConfig();
              this.pointer.colorPhase += speed * 2.2;
              const col = this.getPaletteColor(0, cfg.dyeIntensity * Math.min(1.15, 0.55 + speed * 12.0));
              this.splat(nx, ny, dx * cfg.splatForce, dy * cfg.splatForce, col, Math.min(1.35, 0.85 + speed * 7.0));
            }
          }
          this.activeTouches.set(e.pointerId, { x: nx, y: ny });
          this.pointer.x = nx;
          this.pointer.y = ny;
          this.pointer.active = true;
          this.pointer.lastActiveTime = this.time;
          return;
        }
        updatePointer(e.clientX, e.clientY, false);
      }, { passive: true });

      const endPointer = (e) => {
        this.activeTouches.delete(e.pointerId);
        if (e.pointerType === 'touch' && this.activeTouches.size === 0) {
          this.pointer.active = false;
        }
      };

      window.addEventListener('pointerup', endPointer, { passive: true });
      window.addEventListener('pointercancel', endPointer, { passive: true });

      this.canvas.addEventListener('pointerleave', () => {
        if (this.activeTouches.size === 0) this.pointer.active = false;
      }, { passive: true });
    }

    getPaletteColor(indexOffset = 0, scale = 1.0) {
      const colors = this.blueprint.palette.colors;
      const idx = Math.floor(Math.abs(this.pointer.colorPhase + indexOffset)) % colors.length;
      const nextIdx = (idx + 1) % colors.length;
      const frac = Math.abs(this.pointer.colorPhase + indexOffset) % 1;
      const a = hexToLinearVec3(colors[idx]);
      const b = hexToLinearVec3(colors[nextIdx]);
      return [
        (a[0] + (b[0] - a[0]) * frac) * scale,
        (a[1] + (b[1] - a[1]) * frac) * scale,
        (a[2] + (b[2] - a[2]) * frac) * scale,
      ];
    }

    splat(x, y, dx, dy, colorVec3, radiusScale = 1.0) {
      const gl = this.gl;
      const aspect = this.width / Math.max(1, this.height);
      const baseRadius = (this.style === 'silk' ? 0.0028 : this.style === 'mist' ? 0.0044 : 0.0019) * radiusScale;

      // Velocity splat
      const sp = this.programs.splat;
      gl.useProgram(sp.program);
      gl.uniform1i(sp.uniforms.uTarget, this.velocity.read.attach(0));
      gl.uniform1f(sp.uniforms.aspectRatio, aspect);
      gl.uniform2f(sp.uniforms.point, x, y);
      gl.uniform3f(sp.uniforms.color, dx, dy, 0.0);
      gl.uniform1f(sp.uniforms.radius, baseRadius * 1.35);
      gl.uniform1f(sp.uniforms.isDye, 0.0);
      this.blit(this.velocity.write);
      this.velocity.swap();

      // Dye splat (softly compressed so ribbons stay multi-toned & sculptural)
      gl.uniform1i(sp.uniforms.uTarget, this.dye.read.attach(0));
      gl.uniform3f(sp.uniforms.color, colorVec3[0], colorVec3[1], colorVec3[2]);
      gl.uniform1f(sp.uniforms.radius, baseRadius);
      gl.uniform1f(sp.uniforms.isDye, 1.0);
      this.blit(this.dye.write);
      this.dye.swap();
    }

    splatRing(ring) {
      const gl = this.gl;
      const aspect = this.width / Math.max(1, this.height);

      // Expanding silky fluid ring velocity push + subtle swirl
      const rv = this.programs.ringVel;
      gl.useProgram(rv.program);
      gl.uniform1i(rv.uniforms.uTarget, this.velocity.read.attach(0));
      gl.uniform1f(rv.uniforms.aspectRatio, aspect);
      gl.uniform2f(rv.uniforms.point, ring.x, ring.y);
      gl.uniform1f(rv.uniforms.ringRadius, ring.radius);
      gl.uniform1f(rv.uniforms.ringWidth, ring.width);
      gl.uniform1f(rv.uniforms.strength, ring.alpha * 115.0);
      gl.uniform1f(rv.uniforms.swirl, ring.alpha * 42.0 * ring.spinDir);
      this.blit(this.velocity.write);
      this.velocity.swap();

      // Expanding restrained bioluminescent ring glow
      const rs = this.programs.ringSplat;
      gl.useProgram(rs.program);
      gl.uniform1i(rs.uniforms.uTarget, this.dye.read.attach(0));
      gl.uniform1f(rs.uniforms.aspectRatio, aspect);
      gl.uniform2f(rs.uniforms.point, ring.x, ring.y);
      gl.uniform1f(rs.uniforms.ringRadius, ring.radius);
      gl.uniform1f(rs.uniforms.ringWidth, ring.width * 0.72);
      gl.uniform3f(
        rs.uniforms.color,
        ring.color[0] * ring.alpha * 0.32,
        ring.color[1] * ring.alpha * 0.32,
        ring.color[2] * ring.alpha * 0.32
      );
      this.blit(this.dye.write);
      this.dye.swap();
    }

    triggerRipple(nx, ny) {
      const col = this.getPaletteColor(0.35, 0.88);
      this.activeRings.push({
        x: nx,
        y: ny,
        radius: 0.015,
        maxRadius: 0.24,
        speed: 0.34,
        width: 0.00075,
        alpha: 0.85,
        spinDir: Math.random() > 0.5 ? 1 : -1,
        color: col,
      });

      if (typeof this.onRippleCallback === 'function') {
        this.onRippleCallback(nx, 1.0 - ny);
      }
    }

    clearFBO(fbo) {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.fbo);
      gl.viewport(0, 0, fbo.width, fbo.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    clearSimulation() {
      this.activeRings = [];
      this.clearFBO(this.dye.read);
      this.clearFBO(this.dye.write);
      this.clearFBO(this.velocity.read);
      this.clearFBO(this.velocity.write);
      this.clearFBO(this.pressure.read);
      this.clearFBO(this.pressure.write);
      this.clearFBO(this.bloomA);
      this.clearFBO(this.bloomB);
    }

    seedOpeningFlow() {
      // Distinct, graceful opening composition per optical style
      const colA = this.getPaletteColor(0, 0.56);
      const colB = this.getPaletteColor(1.3, 0.52);
      const colC = this.getPaletteColor(2.4, 0.48);

      if (this.style === 'silk') {
        this.splat(0.24, 0.34, 520, 240, colA, 2.2);
        this.splat(0.74, 0.66, -520, -220, colB, 2.2);
        this.splat(0.50, 0.50, 260, -340, colC, 1.9);
      } else if (this.style === 'mist') {
        this.splat(0.32, 0.24, 60, 420, colA, 2.5);
        this.splat(0.54, 0.20, -40, 460, colB, 2.6);
        this.splat(0.72, 0.26, -70, 390, colC, 2.3);
      } else if (this.style === 'prism') {
        // Intersecting opposing obsidian-opal fluid arcs
        this.splat(0.32, 0.62, 460, -280, colA, 2.1);
        this.splat(0.68, 0.38, -460, 280, colB, 2.1);
        this.splat(0.52, 0.52, 180, 360, colC, 1.8);
      } else if (this.style === 'water') {
        // Two gentle concentric zen water ripples
        this.activeRings.push({
          x: 0.44, y: 0.52, radius: 0.015, maxRadius: 0.26,
          speed: 0.24, width: 0.00055, alpha: 0.72, spinDir: 1, color: colA,
        });
        this.activeRings.push({
          x: 0.64, y: 0.46, radius: 0.03, maxRadius: 0.22,
          speed: 0.22, width: 0.00055, alpha: 0.62, spinDir: -1, color: colB,
        });
      } else if (this.style === 'ember') {
        // Swirling stardust vortex + gossamer arc
        this.splat(0.36, 0.42, 420, 260, colA, 1.7);
        this.splat(0.64, 0.58, -420, -240, colB, 1.7);
        this.splat(0.50, 0.50, -220, 340, colC, 1.5);
      } else {
        // Biolum: serene midnight ring bloom + subtle swirling wake
        this.splat(0.38, 0.48, 320, 140, colA, 1.6);
        this.splat(0.64, 0.50, -280, 160, colB, 1.7);
        this.activeRings.push({
          x: 0.54, y: 0.50, radius: 0.018, maxRadius: 0.23,
          speed: 0.28, width: 0.00075, alpha: 0.7, spinDir: 1, color: colA,
        });
      }
    }

    setBlueprint(blueprint, styleOverride) {
      this.blueprint = blueprint;
      const validStyles = ['biolum', 'silk', 'mist', 'prism', 'water', 'ember'];
      const target = styleOverride || blueprint.recommendedStyle || 'biolum';
      this.style = validStyles.includes(target) ? target : 'biolum';
      this.pointer.colorPhase = (blueprint.seed % 100) * 0.07;

      this.clearSimulation();
      this.seedOpeningFlow();
    }

    setStyle(style) {
      const validStyles = ['biolum', 'silk', 'mist', 'prism', 'water', 'ember'];
      const valid = validStyles.includes(style) ? style : 'biolum';
      if (this.style === valid) return;
      this.style = valid;
      this.clearSimulation();
      this.seedOpeningFlow();
    }

    setPalette(palette) {
      this.blueprint = {
        ...this.blueprint,
        palette: { ...palette },
      };
      this.clearSimulation();
      this.seedOpeningFlow();
    }

    getModeConfig() {
      const energy = this.blueprint.params.energy || 0.45;
      if (this.style === 'silk') {
        return {
          modeId: 1.0, curl: 8 + energy * 8, velDissipation: 0.62, dyeDissipation: 0.14,
          buoyancy: [0.0, 0.5], bloomStrength: 0.2, specularStrength: 1.5, splatForce: 3200, dyeIntensity: 0.3,
        };
      }
      if (this.style === 'mist') {
        return {
          modeId: 2.0, curl: 18 + energy * 14, velDissipation: 0.38, dyeDissipation: 0.52,
          buoyancy: [3.0, 26.0], bloomStrength: 0.36, specularStrength: 0.4, splatForce: 2600, dyeIntensity: 0.26,
        };
      }
      if (this.style === 'prism') {
        return {
          modeId: 3.0, curl: 22 + energy * 16, velDissipation: 0.45, dyeDissipation: 0.28,
          buoyancy: [0.0, 1.0], bloomStrength: 0.26, specularStrength: 1.4, splatForce: 3600, dyeIntensity: 0.36,
        };
      }
      if (this.style === 'water') {
        return {
          modeId: 4.0, curl: 12 + energy * 10, velDissipation: 0.42, dyeDissipation: 0.62,
          buoyancy: [0.0, 0.0], bloomStrength: 0.24, specularStrength: 1.2, splatForce: 3400, dyeIntensity: 0.32,
        };
      }
      if (this.style === 'ember') {
        return {
          modeId: 5.0, curl: 36 + energy * 24, velDissipation: 0.46, dyeDissipation: 0.45,
          buoyancy: [2.0, 14.0], bloomStrength: 0.34, specularStrength: 0.85, splatForce: 4200, dyeIntensity: 0.34,
        };
      }
      // Default: 'biolum'
      return {
        modeId: 0.0, curl: 30 + energy * 22, velDissipation: 0.48, dyeDissipation: 0.68,
        buoyancy: [0.0, 1.5], bloomStrength: 0.32, specularStrength: 1.0, splatForce: 4200, dyeIntensity: 0.38,
      };
    }

    stepPhysics(dt) {
      const gl = this.gl;
      const cfg = this.getModeConfig();
      this.pointer.colorPhase += dt * 0.32;

      // 1. Pointer fluid injection (delicate multi-hue silk ribbons wherever you glide!)
      if (this.pointer.moved) {
        this.pointer.moved = false;
        const speed = Math.hypot(this.pointer.dx, this.pointer.dy);
        this.pointer.colorPhase += speed * 2.4;
        const col = this.getPaletteColor(0, cfg.dyeIntensity * Math.min(1.15, 0.52 + speed * 12.0));
        this.splat(
          this.pointer.x,
          this.pointer.y,
          this.pointer.dx * cfg.splatForce,
          this.pointer.dy * cfg.splatForce,
          col,
          Math.min(1.35, 0.8 + speed * 7.0)
        );
      }

      // 2. Expanding footstep halo rings
      for (let i = this.activeRings.length - 1; i >= 0; i--) {
        const ring = this.activeRings[i];
        ring.radius += ring.speed * dt;
        ring.alpha = Math.max(0, 1.0 - ring.radius / ring.maxRadius);
        if (ring.alpha <= 0.02) {
          this.activeRings.splice(i, 1);
          continue;
        }
        this.splatRing(ring);
      }

      // 3. Subtle breathing ambient current when resting (so the artwork lives quietly like a gallery piece)
      const idleTime = this.time - this.pointer.lastActiveTime;
      if (idleTime > 1.2) {
        const flowRate = 0.42 + this.blueprint.params.flowSpeed * 0.45;
        for (let i = 0; i < this.ambientStreams.length; i++) {
          const st = this.ambientStreams[i];
          const t0 = this.time * st.speed * flowRate + st.phase;
          const x = st.cx + Math.sin(t0) * st.radiusX + Math.cos(t0 * 1.7) * 0.06;
          const y = st.cy + Math.cos(t0 * 0.85) * st.radiusY + Math.sin(t0 * 1.3) * 0.05;
          const vx = Math.cos(t0) * 165 * flowRate;
          const vy = -Math.sin(t0 * 0.85) * 145 * flowRate;
          const col = this.getPaletteColor(i * 1.5, cfg.dyeIntensity * 0.14);
          this.splat(x, y, vx, vy, col, 1.45);
        }
      }

      // 4. Curl
      const pCurl = this.programs.curl;
      gl.useProgram(pCurl.program);
      gl.uniform2f(pCurl.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(pCurl.uniforms.uVelocity, this.velocity.read.attach(0));
      this.blit(this.curl);

      // 5. Vorticity Confinement (creates luscious silk curls!)
      const pVort = this.programs.vorticity;
      gl.useProgram(pVort.program);
      gl.uniform2f(pVort.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(pVort.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(pVort.uniforms.uCurl, this.curl.attach(1));
      gl.uniform1f(pVort.uniforms.curl, cfg.curl);
      gl.uniform1f(pVort.uniforms.dt, dt);
      this.blit(this.velocity.write);
      this.velocity.swap();

      // 6. Divergence
      const pDiv = this.programs.divergence;
      gl.useProgram(pDiv.program);
      gl.uniform2f(pDiv.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(pDiv.uniforms.uVelocity, this.velocity.read.attach(0));
      this.blit(this.divergence);

      // 7. Pressure Decay & Jacobi Solver (24 iterations = velvety incompressible liquid!)
      const pClear = this.programs.clear;
      gl.useProgram(pClear.program);
      gl.uniform1i(pClear.uniforms.uTexture, this.pressure.read.attach(0));
      gl.uniform1f(pClear.uniforms.value, 0.82);
      this.blit(this.pressure.write);
      this.pressure.swap();

      const pPres = this.programs.pressure;
      gl.useProgram(pPres.program);
      gl.uniform2f(pPres.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(pPres.uniforms.uDivergence, this.divergence.attach(0));
      const iters = this.pressureIterations || 24;
      for (let i = 0; i < iters; i++) {
        gl.uniform1i(pPres.uniforms.uPressure, this.pressure.read.attach(1));
        this.blit(this.pressure.write);
        this.pressure.swap();
      }

      // 8. Gradient Subtract
      const pGrad = this.programs.gradientSubtract;
      gl.useProgram(pGrad.program);
      gl.uniform2f(pGrad.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(pGrad.uniforms.uPressure, this.pressure.read.attach(0));
      gl.uniform1i(pGrad.uniforms.uVelocity, this.velocity.read.attach(1));
      this.blit(this.velocity.write);
      this.velocity.swap();

      // 9. Advect Velocity
      const pAdv = this.programs.advection;
      gl.useProgram(pAdv.program);
      gl.uniform2f(pAdv.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(pAdv.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(pAdv.uniforms.uSource, this.velocity.read.attach(0));
      gl.uniform1f(pAdv.uniforms.dt, dt);
      gl.uniform1f(pAdv.uniforms.dissipation, cfg.velDissipation);
      gl.uniform2f(pAdv.uniforms.buoyancy, 0.0, 0.0);
      this.blit(this.velocity.write);
      this.velocity.swap();

      // 10. Advect Dye
      gl.uniform2f(pAdv.uniforms.texelSize, this.dye.texelSizeX, this.dye.texelSizeY);
      gl.uniform1i(pAdv.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(pAdv.uniforms.uSource, this.dye.read.attach(1));
      gl.uniform1f(pAdv.uniforms.dissipation, cfg.dyeDissipation);
      gl.uniform2f(pAdv.uniforms.buoyancy, cfg.buoyancy[0], cfg.buoyancy[1]);
      this.blit(this.dye.write);
      this.dye.swap();

      // 11. Separable Soft Gaussian Bloom (2 iterations for creamy cinema halation!)
      const pBlur = this.programs.blur;
      gl.useProgram(pBlur.program);
      gl.uniform2f(pBlur.uniforms.texelSize, this.bloomA.texelSizeX, this.bloomA.texelSizeY);
      gl.uniform1i(pBlur.uniforms.uTexture, this.dye.read.attach(0));
      gl.uniform2f(pBlur.uniforms.direction, 1.6, 0.0);
      this.blit(this.bloomA);

      gl.uniform1i(pBlur.uniforms.uTexture, this.bloomA.attach(0));
      gl.uniform2f(pBlur.uniforms.direction, 0.0, 1.6);
      this.blit(this.bloomB);

      gl.uniform1i(pBlur.uniforms.uTexture, this.bloomB.attach(0));
      gl.uniform2f(pBlur.uniforms.direction, 2.4, 0.0);
      this.blit(this.bloomA);

      gl.uniform1i(pBlur.uniforms.uTexture, this.bloomA.attach(0));
      gl.uniform2f(pBlur.uniforms.direction, 0.0, 2.4);
      this.blit(this.bloomB);
    }

    renderDisplay(dt) {
      const gl = this.gl;
      const cfg = this.getModeConfig();
      const { palette } = this.blueprint;

      const targetGlow = this.pointer.active ? 1.0 : 0.0;
      this.pointer.glow += (targetGlow - this.pointer.glow) * Math.min(1, dt * 4.5);

      const bgDark = hexToLinearVec3(palette.bg);
      const bgMid = hexToLinearVec3(palette.bg2);
      const primaryCol = hexToLinearVec3(palette.colors[0]);
      const secondaryCol = hexToLinearVec3(palette.colors[2] || palette.colors[1]);

      const disp = this.programs.display;
      gl.useProgram(disp.program);
      gl.uniform2f(disp.uniforms.texelSize, this.dye.texelSizeX, this.dye.texelSizeY);
      gl.uniform1i(disp.uniforms.uDye, this.dye.read.attach(0));
      gl.uniform1i(disp.uniforms.uBloom, this.bloomB.attach(1));
      gl.uniform1i(disp.uniforms.uVelocity, this.velocity.read.attach(2));
      gl.uniform3f(disp.uniforms.uBgDark, bgDark[0], bgDark[1], bgDark[2]);
      gl.uniform3f(disp.uniforms.uBgMid, bgMid[0], bgMid[1], bgMid[2]);
      gl.uniform3f(disp.uniforms.uPrimaryCol, primaryCol[0], primaryCol[1], primaryCol[2]);
      gl.uniform3f(disp.uniforms.uSecondaryCol, secondaryCol[0], secondaryCol[1], secondaryCol[2]);
      gl.uniform3f(disp.uniforms.uSpecularTint, primaryCol[0] * 0.7 + 0.3, primaryCol[1] * 0.7 + 0.3, primaryCol[2] * 0.7 + 0.3);
      gl.uniform1f(disp.uniforms.uTime, this.time);
      gl.uniform1f(disp.uniforms.uMode, cfg.modeId);
      gl.uniform1f(disp.uniforms.uBloomStrength, cfg.bloomStrength);
      gl.uniform1f(disp.uniforms.uSpecularStrength, cfg.specularStrength);
      gl.uniform2f(disp.uniforms.uPointer, this.pointer.x, this.pointer.y);
      gl.uniform1f(disp.uniforms.uPointerGlow, this.pointer.glow);
      gl.uniform1f(disp.uniforms.uAspect, this.width / Math.max(1, this.height));

      this.blit(null);
    }

    start() {
      if (this.rafId) return;
      this.lastTime = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.033, Math.max(0.004, (now - this.lastTime) / 1000));
        this.lastTime = now;
        this.time += dt;
        this.stepPhysics(dt);
        this.renderDisplay(dt);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    captureSnapshot(maxWidth = 0) {
      if (!maxWidth) {
        return this.canvas.toDataURL('image/png');
      }
      const scale = Math.min(1, maxWidth / this.width);
      const tmp = document.createElement('canvas');
      tmp.width = Math.round(this.width * scale);
      tmp.height = Math.round(this.height * scale);
      const tctx = tmp.getContext('2d');
      tctx.drawImage(this.canvas, 0, 0, tmp.width, tmp.height);
      return tmp.toDataURL('image/jpeg', 0.84);
    }
  }

  MC.CanvasEngine = FluidEngine;
})(window.MoodCanvas);
