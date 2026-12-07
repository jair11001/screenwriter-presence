/* Screenwriter Presence — WebGL Paper & Optical Flow Ambient Background */
(function () {
  "use strict";

  const CANVAS_ID = "ambientShaderCanvas";
  const DEFAULT_THEME = "light";

  function resolveInitialTheme() {
    const attrTheme = document.documentElement.getAttribute("data-theme");
    if (attrTheme === "dark" || attrTheme === "light") {
      return attrTheme;
    }
    const skin = document.documentElement.getAttribute("data-skin");
    if (skin === "dark") {
      return "dark";
    }
    return DEFAULT_THEME;
  }

  function ensureCanvas() {
    let canvas = document.getElementById(CANVAS_ID);
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = CANVAS_ID;
      canvas.setAttribute("aria-hidden", "true");
    }
    canvas.style.position = "fixed";
    canvas.style.inset = "0";
    canvas.style.width = "100vw";
    canvas.style.height = "100vh";
    canvas.style.zIndex = "0";
    canvas.style.pointerEvents = "none";
    canvas.style.display = "block";

    if (document.body && document.body.firstChild !== canvas) {
      document.body.insertBefore(canvas, document.body.firstChild);
    }
    return canvas;
  }

  function initWebGLBackground() {
    const canvas = ensureCanvas();
    const gl = canvas.getContext("webgl", {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false
    });

    if (!gl) {
      canvas.style.display = "none";
      return;
    }

    const vertexShaderSource = `
      attribute vec2 a_position;
      void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `;

    const fragmentShaderSource = `
      precision highp float;

      uniform vec2 u_resolution;
      uniform float u_time;
      uniform vec2 u_mouse;
      uniform float u_theme;

      float interleavedGradientNoise(vec2 uv) {
        vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
        return fract(magic.z * fract(dot(uv, magic.xy)));
      }

      mat2 rot(float a) {
        float s = sin(a), c = cos(a);
        return mat2(c, -s, s, c);
      }

      float computeOpticalField(vec2 p, vec2 uv, vec2 m, float t, float phaseShift) {
        vec2 pFar = p - m * 0.025;
        vec2 pMid = p - m * 0.065;

        vec2 q = rot(0.48) * pMid;
        float waveA = sin(q.x * 2.02 + sin(q.y * 1.62 + t * 0.85) * 1.15 + t * 0.65 + phaseShift);
        float waveB = cos(q.y * 1.52 - sin(q.x * 1.38 - t * 0.55) * 0.95 - t * 0.45 - phaseShift * 0.6);
        float silkWave = (waveA * 0.58 + waveB * 0.42) * 0.5 + 0.5;

        vec2 qFar = rot(0.55) * pFar;
        float beamFar = exp(-pow((qFar.x + 0.28 + sin(t * 0.5 + phaseShift * 0.5) * 0.08) * 1.32, 2.0));

        float spatialBias = smoothstep(1.16, -0.34, uv.x * 0.85 + (1.0 - uv.y) * 0.35);
        float energy = clamp((silkWave * 0.65 + beamFar * 0.35) * (0.35 + spatialBias * 0.78), 0.0, 1.0);

        float mouseGlow = exp(-length(p - m) * 2.85) * 0.22;
        return clamp(energy + mouseGlow, 0.0, 1.0);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_resolution.xy;
        float aspect = u_resolution.x / max(u_resolution.y, 1.0);
        vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
        vec2 m = vec2((u_mouse.x - 0.5) * aspect, u_mouse.y - 0.5);

        float t = u_time * 0.42;

        float eR = computeOpticalField(p, uv, m, t,  0.032);
        float eG = computeOpticalField(p, uv, m, t,  0.000);
        float eB = computeOpticalField(p, uv, m, t, -0.028);
        float eBase = eG;

        float sheen = pow(sin(clamp(eBase, 0.0, 1.0) * 3.1415926), 3.0);

        float distCenter = length(vec2((uv.x - 0.5) * 1.12, uv.y - 0.5));
        float vignette = smoothstep(0.98, 0.18, distCenter);

        // 浅色皮肤：冷感纸白 × 暮光玫瑰琥珀 × 丝绒暖金 × 香槟高光
        vec3 lEdge      = vec3(0.894, 0.908, 0.932);
        vec3 lBase      = vec3(0.938, 0.946, 0.962);
        vec3 lRoseAmber = vec3(0.958, 0.855, 0.758);
        vec3 lVelvetGold= vec3(0.922, 0.678, 0.305);
        vec3 lChampagne = vec3(0.992, 0.948, 0.852);

        vec3 lBg = mix(lEdge, lBase, vignette);
        vec3 lHaloMask = vec3(
          smoothstep(0.16, 0.68, eR),
          smoothstep(0.18, 0.70, eG),
          smoothstep(0.20, 0.72, eB)
        );
        vec3 lightColor = mix(lBg, lRoseAmber, lHaloMask);
        float lGoldWeight = pow(smoothstep(0.42, 0.94, eBase), 1.25) * 0.78;
        lightColor = mix(lightColor, lVelvetGold, lGoldWeight);
        float lSheenWeight = pow(smoothstep(0.66, 0.99, eBase), 1.6) * 0.55 + sheen * 0.14 * smoothstep(0.3, 0.8, eBase);
        lightColor = mix(lightColor, lChampagne, clamp(lSheenWeight, 0.0, 0.65));

        // 深色皮肤：黑曜石底 × 烟熏古铜 × 熔金琥珀 × 炽金光芯
        vec3 dEdge      = vec3(0.022, 0.024, 0.030);
        vec3 dBase      = vec3(0.041, 0.045, 0.054);
        vec3 dSmokyAmber= vec3(0.445, 0.228, 0.088);
        vec3 dMoltenGold= vec3(0.865, 0.565, 0.195);
        vec3 dSilkRim   = vec3(0.985, 0.845, 0.585);

        vec3 dBg = mix(dEdge, dBase, vignette);
        vec3 dHaloMask = vec3(
          pow(smoothstep(0.20, 0.85, eR), 1.55),
          pow(smoothstep(0.22, 0.87, eG), 1.62),
          pow(smoothstep(0.24, 0.89, eB), 1.70)
        ) * 0.56;
        vec3 darkColor = mix(dBg, dSmokyAmber, dHaloMask);
        float dGoldWeight = pow(smoothstep(0.46, 0.96, eBase), 1.75) * 0.54;
        darkColor = mix(darkColor, dMoltenGold, dGoldWeight);
        float dSheenWeight = pow(smoothstep(0.72, 1.00, eBase), 2.2) * 0.36 + sheen * 0.09 * smoothstep(0.4, 0.9, eBase);
        darkColor = mix(darkColor, dSilkRim, clamp(dSheenWeight, 0.0, 0.45));

        vec3 color = mix(lightColor, darkColor, u_theme);
        float dither = (interleavedGradientNoise(gl_FragCoord.xy) - 0.5) * 0.007;
        color += dither;

        gl_FragColor = vec4(color, 1.0);
      }
    `;

    function compileShader(type, source) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn("WebGL shader compile error:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    const vShader = compileShader(gl.VERTEX_SHADER, vertexShaderSource);
    const fShader = compileShader(gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vShader || !fShader) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vShader);
    gl.attachShader(program, fShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("WebGL program link error:", gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);

    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const resLoc = gl.getUniformLocation(program, "u_resolution");
    const timeLoc = gl.getUniformLocation(program, "u_time");
    const mouseLoc = gl.getUniformLocation(program, "u_mouse");
    const themeLoc = gl.getUniformLocation(program, "u_theme");

    let mouseX = 0.28;
    let mouseY = 0.65;
    let targetX = 0.28;
    let targetY = 0.65;

    const initialMode = resolveInitialTheme();
    document.documentElement.setAttribute("data-theme", initialMode);
    let currentTheme = initialMode === "dark" ? 1.0 : 0.0;
    let targetTheme = currentTheme;

    window.setAmbientTheme = function (mode) {
      const normalized = mode === "dark" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", normalized);
      targetTheme = normalized === "dark" ? 1.0 : 0.0;
    };

    const observer = new MutationObserver(() => {
      const next = resolveInitialTheme();
      targetTheme = next === "dark" ? 1.0 : 0.0;
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-skin"]
    });

    window.addEventListener("mousemove", (e) => {
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      targetX = e.clientX / w;
      targetY = 1.0 - e.clientY / h;
    }, { passive: true });

    window.addEventListener("touchmove", (e) => {
      if (!e.touches || !e.touches.length) return;
      const touch = e.touches[0];
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      targetX = touch.clientX / w;
      targetY = 1.0 - touch.clientY / h;
    }, { passive: true });

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(window.innerWidth, 1);
      const height = Math.max(window.innerHeight, 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    window.addEventListener("resize", resize);
    resize();

    const prefersReducedMotion = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startTime = performance.now();
    let lastTime = startTime;

    function renderFrame(now) {
      const dt = Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;

      mouseX += (targetX - mouseX) * Math.min(1, dt * 2.6);
      mouseY += (targetY - mouseY) * Math.min(1, dt * 2.6);
      currentTheme += (targetTheme - currentTheme) * Math.min(1, dt * 4.2);

      const elapsed = prefersReducedMotion ? 0.0 : (now - startTime) * 0.001;

      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(timeLoc, elapsed);
      gl.uniform2f(mouseLoc, mouseX, mouseY);
      gl.uniform1f(themeLoc, currentTheme);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      requestAnimationFrame(renderFrame);
    }

    requestAnimationFrame(renderFrame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initWebGLBackground, { once: true });
  } else {
    initWebGLBackground();
  }
})();
