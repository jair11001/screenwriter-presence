(() => {
  "use strict";
  const canvas = document.getElementById("paper-light-background");
  if (!canvas) return;

  const root = document.documentElement;
  const body = document.body;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const damping = 0.045;
  const vertexSource = [
    "attribute vec2 a_position;",
    "varying vec2 v_uv;",
    "void main() {",
    "  v_uv = a_position * 0.5 + 0.5;",
    "  gl_Position = vec4(a_position, 0.0, 1.0);",
    "}"
  ].join("\n");
  const fragmentSource = [
    "precision highp float;",
    "uniform vec2 u_resolution;",
    "uniform float u_time;",
    "uniform vec2 u_mouse;",
    "uniform float u_pointer;",
    "varying vec2 v_uv;",
    "float hash21(vec2 p) {",
    "  p = fract(p * vec2(123.34, 456.21));",
    "  p += dot(p, p + 45.32);",
    "  return fract(p.x * p.y);",
    "}",
    "float noise2d(vec2 p) {",
    "  vec2 cell = floor(p);",
    "  vec2 local = fract(p);",
    "  local = local * local * (3.0 - 2.0 * local);",
    "  float a = hash21(cell);",
    "  float b = hash21(cell + vec2(1.0, 0.0));",
    "  float c = hash21(cell + vec2(0.0, 1.0));",
    "  float d = hash21(cell + vec2(1.0, 1.0));",
    "  return mix(mix(a, b, local.x), mix(c, d, local.x), local.y);",
    "}",
    "float softNoise(vec2 p) {",
    "  float low = noise2d(p);",
    "  float high = noise2d(p * 1.91 + 13.7);",
    "  return low * 0.72 + high * 0.28;",
    "}",
    "void main() {",
    "  vec2 uv = vec2(gl_FragCoord.x / u_resolution.x, 1.0 - gl_FragCoord.y / u_resolution.y);",
    "  float time = u_time * 0.65;",
    "  float fieldA = noise2d(uv * 1.65 + vec2(time * 0.035, -time * 0.022));",
    "  float fieldB = noise2d(uv * 2.75 + vec2(-time * 0.018, time * 0.027) + (fieldA - 0.5) * 0.65);",
    "  float domainWarp = (fieldA - 0.5) * 0.17 + (fieldB - 0.5) * 0.11;",
    "  float diagonal = (uv.x + uv.y) * 0.70710678;",
    "  float phase = diagonal * 5.35 - time + domainWarp * 1.25;",
    "  float wave = 0.5 + 0.5 * sin(phase);",
    "  float broadRibbon = smoothstep(0.18, 0.91, wave);",
    "  float champagneEdge = smoothstep(0.76, 0.985, wave);",
    "  float secondaryWave = 0.5 + 0.5 * sin(diagonal * 3.05 - time * 0.72 + (fieldB - 0.5) * 0.8);",
    "  float softRibbon = smoothstep(0.30, 0.96, secondaryWave);",
    "  float falloff = 1.0 - smoothstep(0.78, 1.36, diagonal);",
    "  float modulation = 0.86 + 0.14 * softNoise(uv * 2.25 + vec2(time * 0.012, -time * 0.009));",
    "  float amberAmount = (broadRibbon * 0.34 + softRibbon * 0.10) * falloff * modulation;",
    "  float champagneAmount = champagneEdge * 0.25 * falloff * modulation;",
    "  vec3 paper = vec3(0.92549, 0.93333, 0.95294);",
    "  vec3 amber = vec3(0.93333, 0.72549, 0.38431);",
    "  vec3 champagne = vec3(0.97255, 0.90196, 0.76863);",
    "  vec3 color = mix(paper, amber, clamp(amberAmount, 0.0, 0.48));",
    "  color = mix(color, champagne, clamp(champagneAmount, 0.0, 0.34));",
    "  vec2 pointerDelta = (uv - u_mouse) * vec2(u_resolution.x / u_resolution.y, 1.0);",
    "  float pointerGlow = exp(-dot(pointerDelta, pointerDelta) * 20.0) * u_pointer;",
    "  color = mix(color, champagne, pointerGlow * 0.16);",
    "  float grain = (hash21(floor(gl_FragCoord.xy)) - 0.5) * 0.018;",
    "  color += vec3(grain);",
    "  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");

  let gl = null;
  let program = null;
  let buffer = null;
  let uniforms = null;
  let frameHandle = 0;
  let lastFrame = 0;
  let elapsed = 0;
  let active = false;
  const pointerTarget = { x: 0.5, y: 0.5, strength: 0 };
  const pointerCurrent = { x: 0.5, y: 0.5, strength: 0 };
  let rendererReady = false;

  function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) || "Unknown shader compilation error";
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  }

  function initializeRenderer() {
    gl = canvas.getContext("webgl", {
      alpha: false, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: false,
      powerPreference: "low-power"
    }) || canvas.getContext("experimental-webgl");
    if (!gl) throw new Error("WebGL is unavailable");

    const vertex = compileShader(gl.VERTEX_SHADER, vertexSource);
    const precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    const compatibleFragment = precision && precision.precision > 0
      ? fragmentSource
      : fragmentSource.replace("precision highp float;", "precision mediump float;");
    const fragment = compileShader(gl.FRAGMENT_SHADER, compatibleFragment);
    program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Unknown shader link error");
    }

    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.useProgram(program);
    const position = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    uniforms = {
      resolution: gl.getUniformLocation(program, "u_resolution"),
      time: gl.getUniformLocation(program, "u_time"),
      mouse: gl.getUniformLocation(program, "u_mouse"),
      pointer: gl.getUniformLocation(program, "u_pointer")
    };
    rendererReady = true;
    canvas.dataset.renderer = "webgl";
    root.classList.remove("paper-silk-fallback");
    resize();
  }

  function resize() {
    if (!gl || !rendererReady) return;
    const width = Math.max(1, document.documentElement.clientWidth || window.innerWidth);
    const height = Math.max(1, document.documentElement.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    gl.viewport(0, 0, pixelWidth, pixelHeight);
    canvas.dataset.pixelRatio = String(dpr);
    render(reducedMotion.matches);
  }

  function render(isStatic) {
    if (!gl || !rendererReady || !active) return;
    gl.useProgram(program);
    gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
    gl.uniform1f(uniforms.time, isStatic ? 0 : elapsed);
    gl.uniform2f(uniforms.mouse, pointerCurrent.x, pointerCurrent.y);
    gl.uniform1f(uniforms.pointer, isStatic ? 0 : pointerCurrent.strength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function stop() {
    if (frameHandle) cancelAnimationFrame(frameHandle);
    frameHandle = 0;
    lastFrame = 0;
  }

  function animate(timestamp) {
    frameHandle = 0;
    if (!active || document.visibilityState === "hidden" || reducedMotion.matches) return;
    const now = timestamp * 0.001;
    const delta = lastFrame ? Math.min(now - lastFrame, 0.05) : 0;
    lastFrame = now;
    elapsed += delta;
    pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * damping;
    pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * damping;
    pointerCurrent.strength += (pointerTarget.strength - pointerCurrent.strength) * damping;
    render(false);
    frameHandle = requestAnimationFrame(animate);
  }

  function start() {
    if (!active || !rendererReady || document.visibilityState === "hidden") return;
    if (reducedMotion.matches) {
      stop();
      render(true);
      canvas.dataset.motion = "reduced";
      return;
    }
    if (!frameHandle) {
      canvas.dataset.motion = "animated";
      frameHandle = requestAnimationFrame(animate);
    }
  }

  function isLightSurface() {
    if (body.classList.contains("app-boot") || document.getElementById("site-intro")) return false;
    if (root.getAttribute("data-skin") === "paper" || body.classList.contains("auth-open")) return true;
    return !!document.querySelector("body > #s-home:not([hidden]), body > #s-edit:not([hidden])");
  }

  function syncVisibility() {
    active = isLightSurface();
    body.classList.toggle("paper-silk-active", active);
    canvas.hidden = !active || !rendererReady;
    if (!active) {
      stop();
      return;
    }
    if (!rendererReady) return;
    canvas.hidden = false;
    start();
  }

  function setPointer(event) {
    if (!active || reducedMotion.matches) return;
    const width = Math.max(1, document.documentElement.clientWidth || window.innerWidth);
    const height = Math.max(1, document.documentElement.clientHeight || window.innerHeight);
    pointerTarget.x = Math.min(1, Math.max(0, event.clientX / width));
    pointerTarget.y = Math.min(1, Math.max(0, event.clientY / height));
    pointerTarget.strength = 1;
  }

  function clearPointer() {
    pointerTarget.strength = 0;
  }

  try {
    initializeRenderer();
  } catch (error) {
    rendererReady = false;
    canvas.hidden = true;
    canvas.dataset.renderer = "unavailable";
    root.classList.add("paper-silk-fallback");
    if (window.console && console.warn) console.warn("Paper silk background fell back to static paper:", error.message);
  }

  const stateObserver = new MutationObserver(syncVisibility);
  stateObserver.observe(root, { attributes: true, attributeFilter: ["data-skin"] });
  stateObserver.observe(body, { attributes: true, attributeFilter: ["class"] });
  document.querySelectorAll("body > section").forEach((section) => {
    stateObserver.observe(section, { attributes: true, attributeFilter: ["hidden"] });
  });

  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("orientationchange", resize, { passive: true });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", setPointer, { passive: true });
  window.addEventListener("pointerleave", clearPointer, { passive: true });
  window.addEventListener("pointerup", (event) => { if (event.pointerType === "touch") clearPointer(); }, { passive: true });
  window.addEventListener("pointercancel", clearPointer, { passive: true });
  window.addEventListener("blur", clearPointer);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") stop();
    else start();
  });

  const onMotionChange = () => {
    if (!active) return;
    if (reducedMotion.matches) {
      stop();
      render(true);
      canvas.dataset.motion = "reduced";
    } else {
      start();
    }
  };
  if (typeof reducedMotion.addEventListener === "function") reducedMotion.addEventListener("change", onMotionChange);
  else if (typeof reducedMotion.addListener === "function") reducedMotion.addListener(onMotionChange);

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    stop();
    rendererReady = false;
    canvas.hidden = true;
    canvas.dataset.renderer = "lost";
    root.classList.add("paper-silk-fallback");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    try {
      initializeRenderer();
      syncVisibility();
    } catch (error) {
      rendererReady = false;
      canvas.hidden = true;
      canvas.dataset.renderer = "unavailable";
      root.classList.add("paper-silk-fallback");
    }
  });

  syncVisibility();
})();
