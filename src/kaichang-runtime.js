    import * as THREE from 'three';
    import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
    import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
    import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
    import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';


export function start(onComplete) {
    // 真实资源清单由构建阶段注入；不创建占位槽位，也不循环复用海报。
    const POSTER_SLOT_PATHS = __POSTER_SLOT_PATHS__;

    // 首批保持 35 张，活动池在 35–40 张之间运行；所有补位均使用真实海报。
    const MIN_CONCURRENT = 35;
    const MAX_CONCURRENT = 40;
    const POSTER_TRANSITION_DURATION = 0.5;
    const POSTER_ENTRY_BUFFER = 1.35;
    const POSTER_REFILL_COOLDOWN = 0.28;
    const POSTER_RECOVERY_COOLDOWN = 0.06;
    const BASE_H = 1.72;
    const BASE_W = 1.15;
    const SURGE_WINDOW = 3.0;
    const ENDING_DURATION = 1.85;
    const INITIAL_POSTERS_READY = 5;
    const INITIAL_POSTER_WAIT_TIMEOUT = 8000;
    const POSTER_SOURCE_TIMEOUT = 10000;
    const MOBILE_CAMERA_HOLD_DURATION = 1.8;
    const MOBILE_CAMERA_PUSH_DURATION = 2.0;
    const MOBILE_CAMERA_START_Z = 22.5;
    const SHARED_FINAL_CAMERA_Z = 12.6;
    // 在 0.68 基础上缩小 15%
    const PEN_BASE_SCALE = 0.68 * 0.85;
    // IMAX 银幕永久锁定在最远景后方（零遮挡）
    const IMAX_BASE_Z = -40.0;

    // 视锥上下边界流形常量
    const STREAM_BOTTOM_Y = -8.2;
    const STREAM_TOP_Y = 8.2;
    const STREAM_SPAN_Y = STREAM_TOP_Y - STREAM_BOTTOM_Y;

    const container = document.getElementById('canvas-container');
    const screenFlash = document.getElementById('screenFlash');
    const statusText = { textContent: '' };
    const timecodeEl = { textContent: '' };
    const openingTitle = document.getElementById('openingTitle');
    const loginMsg = { textContent: '' };

    // 1. 放映厅暗场、相机、渲染器与环境反射
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06070c);
    scene.fog = new THREE.FogExp2(0x06070c, 0.0055);

    let compactOpening = window.matchMedia('(max-width: 760px)').matches;
    const camera = new THREE.PerspectiveCamera(compactOpening ? 72 : 48, window.innerWidth / window.innerHeight, 0.1, 200);
    camera.position.set(0, 0, compactOpening ? MOBILE_CAMERA_START_Z : 13.5);

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(dpr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 1.05;

    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    // 2. IMAX 巨幕银幕：整面均匀发光，渲染层级锁在最底层（renderOrder = -100, depthWrite = false），绝不遮挡海报
    const cinemaScreenGroup = new THREE.Group();
    cinemaScreenGroup.position.set(0, 0.2, IMAX_BASE_Z);
    cinemaScreenGroup.renderOrder = -100;

    function createImaxUniformTex() {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#c6c9d1';
      ctx.fillRect(0, 0, 256, 256);

      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    const screenTex = createImaxUniformTex();

    const screenW = 15.8;
    const screenH = 9.6;
    const screenGeo = new THREE.PlaneGeometry(screenW, screenH, 64, 36);
    const posAttr = screenGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const normX = vx / (screenW * 0.5);
      posAttr.setZ(i, normX * normX * 1.05);
    }
    screenGeo.computeVertexNormals();

    const screenMat = new THREE.MeshStandardMaterial({
      color: 0xc6c9d1,
      map: screenTex,
      emissive: new THREE.Color(0xc8cdd8),
      emissiveMap: screenTex,
      emissiveIntensity: 0.34,
      roughness: 0.50,
      metalness: 0.12,
      side: THREE.FrontSide,
      depthWrite: false
    });

    const realScreenMesh = new THREE.Mesh(screenGeo, screenMat);
    realScreenMesh.renderOrder = -100;
    cinemaScreenGroup.add(realScreenMesh);

    const frameBarMat = new THREE.MeshStandardMaterial({
      color: 0x0b0d14,
      roughness: 0.82,
      metalness: 0.16,
      depthWrite: false
    });
    const frameParts = [
      { geo: new THREE.BoxGeometry(screenW + 0.42, 0.20, 0.16), pos: [0, screenH * 0.5 + 0.10, 0.88], rot: [0, 0, 0] },
      { geo: new THREE.BoxGeometry(screenW + 0.42, 0.20, 0.16), pos: [0, -screenH * 0.5 - 0.10, 0.88], rot: [0, 0, 0] },
      { geo: new THREE.BoxGeometry(0.20, screenH + 0.40, 0.16), pos: [-screenW * 0.5 - 0.10, 0, 0.88], rot: [0, 0.11, 0] },
      { geo: new THREE.BoxGeometry(0.20, screenH + 0.40, 0.16), pos: [screenW * 0.5 + 0.10, 0, 0.88], rot: [0, -0.11, 0] }
    ];
    frameParts.forEach((fp) => {
      const bar = new THREE.Mesh(fp.geo, frameBarMat);
      bar.position.set(fp.pos[0], fp.pos[1], fp.pos[2]);
      bar.rotation.set(fp.rot[0], fp.rot[1], fp.rot[2]);
      bar.renderOrder = -99;
      cinemaScreenGroup.add(bar);
    });

    const projectionBeamLight = new THREE.DirectionalLight(0xf2f0ea, 3.2 * 0.85);
    projectionBeamLight.position.set(0, 0.6, -24.0);
    projectionBeamLight.target = realScreenMesh;
    scene.add(projectionBeamLight);
    scene.add(projectionBeamLight.target);

    const neutralHemisphereLight = new THREE.HemisphereLight(0xc8d2e6, 0x10131c, 1.05);
    scene.add(neutralHemisphereLight);

    scene.add(cinemaScreenGroup);

    // 3. 超写实钢笔（缩小 15% = 0.578，renderOrder = 50 永远在最前，悬停动效，无光环）
    const keyLight = new THREE.DirectionalLight(0xf6f2e9, 3.6);
    keyLight.position.set(4.5, 6.8, 9.5);
    scene.add(keyLight);

    const fillLight = new THREE.PointLight(0xd2def5, 1.6, 20);
    fillLight.position.set(4.2, -2.5, 6.0);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xe8cfa8, 3.8, 20);
    rimLight.position.set(-4.0, -2.0, 7.2);
    scene.add(rimLight);

    function createPenTextureMaps() {
      const bumpCanvas = document.createElement('canvas');
      bumpCanvas.width = 512;
      bumpCanvas.height = 512;
      const bCtx = bumpCanvas.getContext('2d');
      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, 512, 512);

      const roughCanvas = document.createElement('canvas');
      roughCanvas.width = 512;
      roughCanvas.height = 512;
      const rCtx = roughCanvas.getContext('2d');
      rCtx.fillStyle = '#383838';
      rCtx.fillRect(0, 0, 512, 512);

      for (let y = 0; y < 512; y++) {
        const wave = Math.sin(y * 2.4) * 8;
        const n = (Math.random() - 0.5) * 24;
        const bVal = Math.max(40, Math.min(220, Math.floor(128 + wave + n)));
        const rVal = Math.max(18, Math.min(110, Math.floor(42 - wave * 0.6 + n * 0.5)));
        bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        bCtx.fillRect(0, y, 512, 1);
        rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
        rCtx.fillRect(0, y, 512, 1);
      }

      const bumpMap = new THREE.CanvasTexture(bumpCanvas);
      bumpMap.wrapS = THREE.RepeatWrapping;
      bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.repeat.set(3, 6);

      const roughnessMap = new THREE.CanvasTexture(roughCanvas);
      roughnessMap.wrapS = THREE.RepeatWrapping;
      roughnessMap.wrapT = THREE.RepeatWrapping;
      roughnessMap.repeat.set(3, 6);

      return { bumpMap, roughnessMap };
    }

    const { bumpMap, roughnessMap } = createPenTextureMaps();

    const penGroup = new THREE.Group();
    penGroup.position.set(0, 0, -10.0);
    penGroup.scale.setScalar(PEN_BASE_SCALE * 0.45);
    penGroup.visible = false;
    penGroup.renderOrder = 50;

    const penBodyGroup = new THREE.Group();
    penBodyGroup.rotation.set(0.24, 0.22, -0.58);
    penBodyGroup.renderOrder = 50;
    penGroup.add(penBodyGroup);

    const lacquerBarrelMat = new THREE.MeshPhysicalMaterial({
      color: 0x0d1017,
      metalness: 0.72,
      roughness: 0.28,
      roughnessMap,
      bumpMap,
      bumpScale: 0.0045,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 1.0,
      iridescence: 0.25,
      iridescenceIOR: 1.35
    });

    const kGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8d09a,
      metalness: 0.98,
      roughness: 0.16,
      roughnessMap,
      bumpMap,
      bumpScale: 0.0025,
      clearcoat: 0.8,
      clearcoatRoughness: 0.08
    });

    const nibMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6f7fa,
      metalness: 1.0,
      roughness: 0.09,
      clearcoat: 0.9,
      emissive: 0xdce4f2,
      emissiveIntensity: 0.16
    });

    const registerPenMesh = (mesh) => {
      mesh.userData.isPen = true;
      mesh.renderOrder = 50;
      penBodyGroup.add(mesh);
    };

    const finialMesh = new THREE.Mesh(new THREE.SphereGeometry(0.118, 48, 32), kGoldMat);
    finialMesh.scale.set(1, 0.72, 1);
    finialMesh.position.y = 1.48;
    registerPenMesh(finialMesh);

    const barrelPoints = [
      new THREE.Vector2(0.105, -0.52),
      new THREE.Vector2(0.122, 0.15),
      new THREE.Vector2(0.125, 0.95),
      new THREE.Vector2(0.118, 1.46)
    ];
    registerPenMesh(new THREE.Mesh(new THREE.LatheGeometry(barrelPoints, 64), lacquerBarrelMat));

    const centerRing1 = new THREE.Mesh(new THREE.CylinderGeometry(0.126, 0.126, 0.045, 64), kGoldMat);
    centerRing1.position.y = -0.55;
    registerPenMesh(centerRing1);

    const centerRing2 = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.124, 0.025, 64), kGoldMat);
    centerRing2.position.y = -0.61;
    registerPenMesh(centerRing2);

    const clipStem = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.94, 0.032), kGoldMat);
    clipStem.position.set(0, 0.84, 0.132);
    clipStem.rotation.x = -0.02;
    registerPenMesh(clipStem);

    const clipBall = new THREE.Mesh(new THREE.SphereGeometry(0.046, 32, 24), kGoldMat);
    clipBall.position.set(0, 0.36, 0.14);
    registerPenMesh(clipBall);

    const gripMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.062, 0.44, 64), lacquerBarrelMat);
    gripMesh.position.y = -0.85;
    registerPenMesh(gripMesh);

    const nibBase = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.44, 48), nibMetalMat);
    nibBase.scale.set(1.08, 1.0, 0.36);
    nibBase.rotation.x = Math.PI;
    nibBase.position.y = -1.28;
    registerPenMesh(nibBase);

    const slitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.005, 0.24, 0.032),
      new THREE.MeshBasicMaterial({ color: 0x050608 })
    );
    slitMesh.position.set(0, -1.36, 0.01);
    registerPenMesh(slitMesh);

    const breatherHole = new THREE.Mesh(
      new THREE.CircleGeometry(0.014, 24),
      new THREE.MeshBasicMaterial({ color: 0x050608 })
    );
    breatherHole.position.set(0, -1.24, 0.025);
    registerPenMesh(breatherHole);

    scene.add(penGroup);

    // 4. 统一上斜角金光扫过着色器（全局同一上斜角光轴由左下往右上推移，速度再慢 20%，零碎金点，零波浪形变）
    const POSTER_VERTEX_SHADER = /* glsl */ `
      uniform float uSurge;
      uniform float uScrollFlow;
      varying vec2 vPosterUv;
      varying vec3 vSilkWorldPos;
      varying vec4 vClipPos;

      void main() {
        vPosterUv = vec2(uv.x, 1.0 - uv.y);
        vec3 pos = position;

        // 仅保留极微弱平面张力拱度，绝无波浪起伏
        float archX = 1.0 - pow(uv.x * 2.0 - 1.0, 2.0);
        float archY = 1.0 - pow(uv.y * 2.0 - 1.0, 2.0);
        pos.z += archX * archY * (0.025 + uSurge * 0.03 + abs(uScrollFlow) * 0.018);

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vSilkWorldPos = worldPos.xyz;
        vec4 clipPos = projectionMatrix * viewMatrix * worldPos;
        vClipPos = clipPos;

        gl_Position = clipPos;
      }
    `;

    const POSTER_FRAGMENT_SHADER = /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uSurge;
      uniform float uExit;
      uniform float uFocusId;
      uniform float uHoverId;
      uniform float uPosterId;
      uniform float uScrollFlow;
      uniform vec2 uPointer;
      uniform vec2 uStreamBounds;

      varying vec2 vPosterUv;
      varying vec3 vSilkWorldPos;
      varying vec4 vClipPos;

      float silkHash(vec2 p) {
        vec3 m = vec3(0.06711056, 0.00583715, 52.9829189);
        return fract(m.z * fract(dot(p, m.xy)));
      }

      void main() {
        vec4 texSample = texture2D(uMap, vPosterUv);
        vec3 baseRgb = texSample.rgb;

        float hasFocus = step(0.0, uFocusId);
        float isFocused = 1.0 - step(0.1, abs(uFocusId - uPosterId));
        float isHovered = 1.0 - step(0.1, abs(uHoverId - uPosterId));
        float focusGain = mix(1.0, mix(0.46, 1.24, isFocused), hasFocus);

        // 全局屏幕空间 NDC 坐标（x, y ∈ [-1..1]）
        float ndcX = vClipPos.x / max(0.0001, vClipPos.w);
        float ndcY = vClipPos.y / max(0.0001, vClipPos.w);

        // 统一上斜角坐标轴（左下 -> 右上斜向推进）
        float upDiagonalCoord = ndcX * 0.72 + ndcY * 0.69;

        // 速度在 0.294 基础上再慢 20%（0.294 * 0.8 = 0.2352）
        float unifiedPhase = uTime * 0.2352 + uScrollFlow * 0.18;
        float sweepDiagPos = mix(-1.45, 1.45, fract(unifiedPhase)) + uPointer.x * 0.06;
        float deltaDiag = upDiagonalCoord - sweepDiagPos;

        // 双层柔和绸面光锋 + 宽柔暖金丝缎余辉（无硬边、无碎金点）
        float coreBeam = exp(-pow(deltaDiag / 0.16, 2.0));
        float wideSilkGlow = exp(-pow((deltaDiag + 0.14) / 0.36, 2.0)) * 0.48;

        // 细腻横丝缎光泽调制（柔和顺滑，不产生噪点颗粒）
        float satinSheen = 0.90 + 0.10 * sin(vPosterUv.y * 64.0 + uTime * 0.28 + ndcX * 3.0);

        float sweepStrength = (coreBeam * 0.66 + wideSilkGlow) * satinSheen;
        sweepStrength *= (0.94 + isHovered * 0.38 + isFocused * 0.48 + uSurge * 0.08 + abs(uScrollFlow) * 0.12);

        // 温润香槟金 -> 亮暖金过渡，保持高级电影质感
        vec3 warmAmberGold = vec3(0.95, 0.77, 0.37);
        vec3 champagneGold = vec3(1.00, 0.91, 0.63);
        vec3 sweepColor = mix(warmAmberGold, champagneGold, clamp(coreBeam * 1.15, 0.0, 1.0));

        float grain = (silkHash(gl_FragCoord.xy + vec2(uTime * 19.0, uTime * 13.0)) - 0.5) * 0.011;
        float edgeDist = min(min(vPosterUv.x, 1.0 - vPosterUv.x), min(vPosterUv.y, 1.0 - vPosterUv.y));
        float goldEdge = (1.0 - smoothstep(0.0015, 0.0065, edgeDist)) * (0.18 + isHovered * 0.16 + isFocused * 0.20);

        float luma = dot(baseRgb, vec3(0.299, 0.587, 0.114));
        vec3 col = baseRgb * focusGain * (1.0 + grain);
        col += sweepColor * sweepStrength * (0.56 + 0.44 * luma);
        col = mix(col, vec3(0.99, 0.88, 0.56), clamp(goldEdge, 0.0, 0.48));

        float normStreamY = clamp((vSilkWorldPos.y - uStreamBounds.x) / max(0.001, uStreamBounds.y - uStreamBounds.x), 0.0, 1.0);
        float bottomFade = smoothstep(0.0, 0.12, normStreamY);
        float topFade = 1.0 - smoothstep(0.88, 1.0, normStreamY);
        float streamEdgeMask = clamp(bottomFade * topFade, 0.0, 1.0);
        col *= mix(1.0, streamEdgeMask, 0.25) * (1.0 - uExit * 0.72);

        float alpha = texSample.a * uOpacity * (1.0 - uExit * 0.75);
        gl_FragColor = vec4(col, alpha);
      }
    `;

    const sharedUniforms = {
      uTime: { value: 0 },
      uSurge: { value: 0 },
      uExit: { value: 0 },
      uFocusId: { value: -1.0 },
      uHoverId: { value: -1.0 },
      uStreamBounds: { value: new THREE.Vector2(STREAM_BOTTOM_Y, STREAM_TOP_Y) },
      uScrollFlow: { value: 0.0 },
      uPointer: { value: new THREE.Vector2(0, 0) }
    };

    let posters = [];
    let objectUrls = [];
    let posterPoolGeneration = 0;
    let spawnIdx = 0;
    let spawnCooldown = 0;
    let posterOrder = [];
    let selectedPosterId = -1;
    let introElapsed = 0;
    let lastStrobeTick = -1;
    let scrollVelocity = 0;
    let penVisible = false;
    let penHovered = false;
    let penClickPulse = 0;
    let isEnding = false;
    let endingElapsed = 0;
    let loginReached = false;

    const screenBrightColor = new THREE.Color(0xc6c9d1);
    const screenSettledColor = new THREE.Color(0x959aa6);
    const tmpScaleVec = new THREE.Vector3();
    const tmpScreenColor = new THREE.Color();

    function createPosterMaterial(texture, posterId) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: texture },
          uOpacity: { value: 0 },
          uTime: sharedUniforms.uTime,
          uSurge: sharedUniforms.uSurge,
          uExit: sharedUniforms.uExit,
          uFocusId: sharedUniforms.uFocusId,
          uHoverId: sharedUniforms.uHoverId,
          uPosterId: { value: posterId },
          uScrollFlow: sharedUniforms.uScrollFlow,
          uPointer: sharedUniforms.uPointer,
          uStreamBounds: sharedUniforms.uStreamBounds
        },
        vertexShader: POSTER_VERTEX_SHADER,
        fragmentShader: POSTER_FRAGMENT_SHADER,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: true
      });
    }

    async function decodePosterSource(entry) {
      if (entry.file && typeof createImageBitmap === 'function') {
        try {
          const bmp = await createImageBitmap(entry.file, { imageOrientation: 'none' });
          return { src: bmp, w: bmp.width, h: bmp.height };
        } catch (_) {
          try {
            const bmp = await createImageBitmap(entry.file);
            return { src: bmp, w: bmp.width, h: bmp.height };
          } catch (_) {}
        }
      }

      return new Promise((resolve, reject) => {
        const img = new Image();
        const timeoutId = window.setTimeout(() => {
          img.onload = null;
          img.onerror = null;
          reject(new Error('Poster image loading timed out.'));
        }, POSTER_SOURCE_TIMEOUT);
        img.onload = async () => {
          try {
            if (typeof img.decode === 'function') await img.decode();
            const w = img.naturalWidth || img.width;
            const h = img.naturalHeight || img.height;
            if (!w || !h) throw new Error('Poster image has no decoded dimensions.');
            window.clearTimeout(timeoutId);
            resolve({ src: img, w, h });
          } catch (error) {
            window.clearTimeout(timeoutId);
            reject(error);
          }
        };
        img.onerror = () => {
          window.clearTimeout(timeoutId);
          reject(new Error('Poster image failed to load.'));
        };
        img.src = entry.url;
      });
    }

    function clearPosterPool() {
      posterPoolGeneration++;
      posters.forEach((item) => {
        scene.remove(item.mesh);
        item.mesh.geometry.dispose();
        const mapTex = item.mat.uniforms.uMap.value;
        if (mapTex) {
          if (mapTex.image && typeof mapTex.image.close === 'function') {
            mapTex.image.close();
          }
          mapTex.dispose();
        }
        item.mat.dispose();
      });
      posters = [];
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
      objectUrls = [];
      selectedPosterId = -1;
      sharedUniforms.uFocusId.value = -1.0;
      sharedUniforms.uHoverId.value = -1.0;
    }

    function enterFromBottomStream(p) {
      const lane = p.lane;
      const entryAngle = p.angle + (Math.random() - 0.5) * 0.65;
      const entryR = 1.6 + p.depthBand * 0.85;
      p.streamY = STREAM_BOTTOM_Y - POSTER_ENTRY_BUFFER;
      p.angle = entryAngle;
      p.pos.set(
        Math.cos(entryAngle) * entryR + lane * 0.85,
        p.streamY,
        -7.5 - p.depthBand * 1.15
      );
      p.targetPos.copy(p.pos);
      p.mesh.position.copy(p.pos);
      p.transitionState = 'entering';
      p.transitionElapsed = 0;
      p.transitionOpacity = 0;
      p.mat.uniforms.uOpacity.value = 0;
      p.mat.depthWrite = false;
    }

    function buildPosterPool(entries) {
      clearPosterPool();
      const total = entries.length;
      if (!total) return;

      const generation = posterPoolGeneration;
      let readyCount = 0;
      let settledCount = 0;
      let buildComplete = false;
      let openingStarted = false;
      const maybeStartOpening = () => {
        if (!buildComplete || openingStarted || generation !== posterPoolGeneration || isEnding || loginReached) return;
        if (readyCount >= Math.min(INITIAL_POSTERS_READY, total) || settledCount >= total) {
          openingStarted = true;
          window.clearTimeout(openingTimer);
          triggerOpeningSequence();
        }
      };
      const openingTimer = window.setTimeout(() => {
        if (openingStarted || generation !== posterPoolGeneration || isEnding || loginReached) return;
        openingStarted = true;
        triggerOpeningSequence();
      }, INITIAL_POSTER_WAIT_TIMEOUT);

      for (let i = 0; i < total; i++) {
        const geo = new THREE.PlaneGeometry(BASE_W, BASE_H, 16, 24);
        const depthBand = i % 4;
        const baseScale = (0.70 + depthBand * 0.11) * 1.08;
        const mat = createPosterMaterial(null, i);
        mat.uniforms.uOpacity.value = 0;
        mat.depthWrite = false;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData.posterId = i;
        mesh.scale.setScalar(baseScale);
        mesh.visible = false;
        mesh.renderOrder = 10 + depthBand;
        scene.add(mesh);

        const lane = i % 2 === 0 ? 1 : -1;
        const poster = {
          id: i,
          mesh,
          mat,
          depthBand,
          active: false,
          loaded: false,
          streamY: STREAM_BOTTOM_Y,
          angle: (i / Math.max(1, total)) * Math.PI * 2 * 5 + (lane > 0 ? 0.45 : -0.45),
          lane,
          spreadSign: lane * (0.72 + (i % 4) * 0.24),
          riseRate: 1.55 + depthBand * 0.22,
          orbitSpeed: (0.095 + (depthBand - 1.5) * 0.014) * lane,
          radiusX: 2.3 + depthBand * 1.05,
          radiusZ: 1.6 + depthBand * 1.05,
          zAnchor: -4.2 + depthBand * 1.8,
          phaseX: i * 1.27,
          phaseY: i * 0.89,
          phaseZ: i * 1.51,
          freq: 0.42 + (i % 5) * 0.06,
          baseScale,
          transitionState: 'idle',
          transitionElapsed: 0,
          transitionOpacity: 0,
          pos: new THREE.Vector3(),
          targetPos: new THREE.Vector3()
        };
        posters.push(poster);

        const entry = entries[i];
        if (entry) {
          decodePosterSource(entry).then(({ src, w, h }) => {
            if (generation !== posterPoolGeneration || posters[i] !== poster) {
              if (src && typeof src.close === 'function') src.close();
              return;
            }
            const tex = new THREE.Texture(src);
            tex.flipY = false;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = maxAniso;
            tex.needsUpdate = true;
            // 桌面端保持原有纹理初始化行为；移动端仅在实际开场顺序确定后预热首批五张。
            if (!compactOpening && typeof renderer.initTexture === 'function') renderer.initTexture(tex);
            mat.uniforms.uMap.value = tex;

            const ratio = w && h ? w / h : 2 / 3;
            const nextGeo = new THREE.PlaneGeometry(BASE_H * ratio, BASE_H, 16, 24);
            const oldGeo = mesh.geometry;
            mesh.geometry = nextGeo;
            oldGeo.dispose();
            poster.loaded = true;
            readyCount++;
          }).catch(() => {}).finally(() => {
            if (generation !== posterPoolGeneration) return;
            settledCount++;
            maybeStartOpening();
          });
        } else {
          settledCount++;
        }
      }

      buildComplete = true;
      maybeStartOpening();
    }

    function activePostersCount() {
      let count = 0;
      for (let i = 0; i < posters.length; i++) {
        if (posters[i].active) count++;
      }
      return count;
    }

    function shufflePosterOrder() {
      posterOrder = posters.map((_, index) => index);
      for (let i = posterOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [posterOrder[i], posterOrder[j]] = [posterOrder[j], posterOrder[i]];
      }
      const loadedOrder = posterOrder.filter((index) => posters[index].loaded);
      const pendingOrder = posterOrder.filter((index) => !posters[index].loaded);
      posterOrder = loadedOrder.concat(pendingOrder);
      spawnIdx = 0;
    }

    function spawnFromBottom() {
      if (!posters.length) return null;
      if (!posterOrder.length) shufflePosterOrder();

      // 循环扫描整个海报池，跳过仍在场内的海报，只复用已经退出的实例。
      // 队列走完即可重新洗牌，不再等待全部活动海报同时离场。
      for (let scanned = 0; scanned < posterOrder.length; scanned++) {
        if (spawnIdx >= posterOrder.length) shufflePosterOrder();

        const p = posters[posterOrder[spawnIdx]];
        spawnIdx++;
        if (!p || !p.loaded || p.active) continue;

        p.active = true;
        p.mesh.visible = true;
        enterFromBottomStream(p);
        return p;
      }
      return null;
    }

    function ensureConcurrentPosters(dt, flowSpeed) {
      if (!posters.length) return;
      spawnCooldown -= dt * (0.9 + Math.abs(flowSpeed) * 0.45);
      const maxN = Math.min(MAX_CONCURRENT, posters.length);
      const count = activePostersCount();
      const recoveryMode = count < Math.min(MIN_CONCURRENT + 3, maxN);

      // 正常状态沿用 0.28 秒逐张补位；低于 38 张时逐张加速补位，守住 35 张活动下限。
      if (recoveryMode && spawnCooldown > POSTER_RECOVERY_COOLDOWN) {
        spawnCooldown = POSTER_RECOVERY_COOLDOWN;
      }
      if (count < maxN && spawnCooldown <= 0) {
        const spawned = spawnFromBottom();
        spawnCooldown = spawned
          ? (recoveryMode ? POSTER_RECOVERY_COOLDOWN : POSTER_REFILL_COOLDOWN)
          : POSTER_RECOVERY_COOLDOWN;
      }
    }

    function startEndingSequence() {
      if (isEnding || loginReached) return;
      isEnding = true;
      endingElapsed = 0;
      document.body.classList.add('ending');
      screenFlash.style.opacity = '0.52';
    }

    function triggerOpeningSequence() {
      introElapsed = 0;
      lastStrobeTick = -1;
      scrollVelocity = 0;
      penVisible = false;
      penHovered = false;
      penClickPulse = 0;
      isEnding = false;
      endingElapsed = 0;
      loginReached = false;
      loginMsg.textContent = '';

      screenMat.color.copy(screenBrightColor);
      screenMat.emissiveIntensity = 0.34;
      cinemaScreenGroup.position.set(0, 0.2, IMAX_BASE_Z);
      cinemaScreenGroup.scale.set(1, 1, 1);
      projectionBeamLight.intensity = 3.2 * 0.85;
      neutralHemisphereLight.intensity = 1.05;

      penGroup.visible = false;
      penGroup.position.set(0, 0, -10.0);
      penGroup.rotation.set(0, 0, 0);
      penGroup.scale.setScalar(PEN_BASE_SCALE * 0.45);
      sharedUniforms.uExit.value = 0;
      sharedUniforms.uSurge.value = 3.0;
      sharedUniforms.uScrollFlow.value = 0;
      selectedPosterId = -1;
      sharedUniforms.uFocusId.value = -1.0;
      sharedUniforms.uHoverId.value = -1.0;

      document.body.classList.remove('settled', 'ending', 'login-active');
      openingTitle.classList.remove('visible');
      setTimeout(() => openingTitle.classList.add('visible'), 2350);

      for (let i = 0; i < posters.length; i++) {
        const p = posters[i];
        p.active = false;
        p.streamY = STREAM_BOTTOM_Y;
        p.mesh.visible = false;
        p.mat.uniforms.uOpacity.value = 0;
        p.mat.depthWrite = false;
        p.transitionState = 'idle';
        p.transitionElapsed = 0;
        p.transitionOpacity = 0;
      }
      shufflePosterOrder();
      spawnCooldown = 0;

      const readyN = posters.reduce((count, poster) => count + (poster.loaded ? 1 : 0), 0);
      const initialN = Math.min(MIN_CONCURRENT, readyN);
      if (compactOpening && typeof renderer.initTexture === 'function') {
        const preloadCount = Math.min(INITIAL_POSTERS_READY, initialN);
        for (let k = 0; k < preloadCount; k++) {
          const poster = posters[posterOrder[k]];
          const texture = poster && poster.mat.uniforms.uMap.value;
          if (texture) renderer.initTexture(texture);
        }
      }
      spawnIdx = initialN;
      for (let k = 0; k < initialN; k++) {
        const p = posters[posterOrder[k]];
        const frac = k / initialN;
        p.active = true;
        p.streamY = THREE.MathUtils.lerp(STREAM_BOTTOM_Y + 0.8, STREAM_TOP_Y - 1.2, frac);
        p.angle = frac * Math.PI * 2 * 3 + (k % 2 === 0 ? 0.4 : -0.4);
        p.mesh.visible = true;
        p.transitionState = 'opening';
        p.transitionElapsed = 0;
        p.transitionOpacity = 0.3;
        p.mat.uniforms.uOpacity.value = 0.3 * 0.98;
        p.mat.depthWrite = false;
        const startR = 1.8 + (k % 4) * 0.78;
        p.pos.set(Math.cos(p.angle) * startR, p.streamY, -6.5 - (k % 5) * 1.15);
        p.targetPos.copy(p.pos);
        p.mesh.position.copy(p.pos);
        p.mesh.scale.setScalar(p.baseScale);
      }
      spawnIdx = initialN % Math.max(1, posters.length);
    }

    // 按仓库中的真实海报资源清单建立纹理池并初始化
    buildPosterPool(
      POSTER_SLOT_PATHS.map((url) => ({ url }))
    );

    // 5. 后处理管线
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.addPass(new RenderPass(scene, camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.34,
      0.60,
      0.85
    );
    composer.addPass(bloomPass);

    const cinemaFinePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uSurge: { value: 0 },
        uExit: { value: 0 },
        uAberration: { value: 0.0009 },
        uVignette: { value: 0.36 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uSurge;
        uniform float uExit;
        uniform float uAberration;
        uniform float uVignette;
        varying vec2 vUv;

        float ign(vec2 p) {
          vec3 m = vec3(0.06711056, 0.00583715, 52.9829189);
          return fract(m.z * fract(dot(p, m.xy)));
        }

        void main() {
          vec2 centered = vUv * 2.0 - 1.0;
          float rDist = length(centered);
          float edgeMask = smoothstep(0.22, 1.38, rDist);
          vec2 dir = normalize(centered + vec2(0.0001));

          float stretch = (uSurge + uExit * 2.35) * (0.006 + edgeMask * 0.032);
          vec3 accum = vec3(0.0);
          for (int i = -4; i <= 4; i++) {
            float fi = float(i) / 4.0;
            vec2 sampleUv = clamp(vUv - dir * stretch * fi, 0.001, 0.999);
            accum += texture2D(tDiffuse, sampleUv).rgb;
          }
          vec3 baseCol = accum / 9.0;

          float totalAberr = uAberration + uSurge * 0.004 + uExit * 0.009;
          vec2 offset = dir * edgeMask * totalAberr;
          float r = texture2D(tDiffuse, clamp(vUv + offset, 0.001, 0.999)).r;
          float g = baseCol.g;
          float b = texture2D(tDiffuse, clamp(vUv - offset, 0.001, 0.999)).b;
          vec3 col = mix(baseCol, vec3(r, g, b), 0.85);

          float vig = 1.0 - smoothstep(0.52, 1.65, rDist) * uVignette;
          col *= vig;

          float grain = (ign(gl_FragCoord.xy + vec2(uTime * 53.0, uTime * 37.0)) - 0.5) * 0.009;
          col += grain;

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    composer.addPass(cinemaFinePass);

    // 6. 实效交互：双向滚轮流形穿梭 + 钢笔悬停与点击跃迁
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(0, 0);
    const smoothPointer = new THREE.Vector2(0, 0);
    const clickNdc = new THREE.Vector2(0, 0);
    let pendingSingleClick = null;
    let pointerActive = false;
    let hoveredPosterId = -1;

    window.addEventListener('pointermove', (e) => {
      pointerActive = true;
      pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNdc.y = -((e.clientY / window.innerHeight) * 2 - 1);
    });

    window.addEventListener('pointerleave', () => {
      pointerActive = false;
      hoveredPosterId = -1;
      penHovered = false;
      sharedUniforms.uHoverId.value = -1.0;
      document.body.style.cursor = 'default';
    });

    window.addEventListener('wheel', (e) => {
      if (isEnding || loginReached) return;
      const impulse = (-e.deltaY / 110) * 2.15;
      scrollVelocity = THREE.MathUtils.clamp(scrollVelocity + impulse, -4.2, 8.5);
    }, { passive: true });

    function handleSingleClick(e) {
      if (isEnding || loginReached) return;
      const rect = renderer.domElement.getBoundingClientRect();
      clickNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      clickNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(clickNdc, camera);

      if (penVisible && introElapsed >= SURGE_WINDOW) {
        const penHits = raycaster.intersectObjects(penBodyGroup.children, true);
        if (penHits.length > 0) {
          penClickPulse = 1.0;
          return;
        }
      }

      const visibleMeshes = [];
      for (let i = 0; i < posters.length; i++) {
        if (posters[i].active && posters[i].mesh.visible) {
          visibleMeshes.push(posters[i].mesh);
        }
      }
      const hits = raycaster.intersectObjects(visibleMeshes, false);

      if (hits.length > 0) {
        const hitId = hits[0].object.userData.posterId;
        selectedPosterId = selectedPosterId === hitId ? -1 : hitId;
      } else {
        selectedPosterId = -1;
      }
      sharedUniforms.uFocusId.value = selectedPosterId;
    }

    renderer.domElement.addEventListener('click', (e) => {
      if (isEnding || loginReached) return;
      if (pendingSingleClick !== null) window.clearTimeout(pendingSingleClick);
      pendingSingleClick = window.setTimeout(() => {
        pendingSingleClick = null;
        handleSingleClick(e);
      }, 320);
    });

    container.addEventListener('dblclick', (e) => {
      if (pendingSingleClick !== null) {
        window.clearTimeout(pendingSingleClick);
        pendingSingleClick = null;
      }
      if (isEnding || loginReached) return;
      e.preventDefault();
      startEndingSequence();
    });

    window.addEventListener('resize', () => {
      compactOpening = window.matchMedia('(max-width: 760px)').matches;
      camera.fov = compactOpening ? 72 : 48;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      const nextDpr = Math.min(window.devicePixelRatio || 1, 3);
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      composer.setPixelRatio(nextDpr);
      composer.setSize(window.innerWidth, window.innerHeight);
      bloomPass.resolution.set(window.innerWidth, window.innerHeight);
    });

    function formatTimecode(sec) {
      const totalFrames = Math.floor(sec * 24);
      const ff = String(totalFrames % 24).padStart(2, '0');
      const ss = String(Math.floor(sec) % 60).padStart(2, '0');
      const mm = String(Math.floor(sec / 60) % 60).padStart(2, '0');
      const hh = String(Math.floor(sec / 3600)).padStart(2, '0');
      return `TC ${hh}:${mm}:${ss}:${ff}`;
    }

    const clock = new THREE.Clock();
    let prevTime = 0;
    const activeItems = [];

    function animate() {
      requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const dt = Math.min(t - prevTime, 0.0333);
      prevTime = t;

      introElapsed += dt;
      penClickPulse = Math.max(0, penClickPulse - dt * 2.8);
      timecodeEl.textContent = formatTimecode(introElapsed);

      if (introElapsed >= SURGE_WINDOW && !document.body.classList.contains('settled') && !isEnding && !loginReached) {
        document.body.classList.add('settled');
      }

      // 钢笔入场与增强悬停动效（缩小 15% = 0.578，renderOrder = 50 永远在最前，无光环）
      if (introElapsed >= SURGE_WINDOW && !isEnding && !loginReached) {
        if (!penVisible) {
          penVisible = true;
          penGroup.visible = true;
        }
        const entryT = Math.min(1.0, (introElapsed - SURGE_WINDOW) / 0.85);
        const easedEntry = 1.0 - Math.pow(1.0 - entryT, 3.0);

        const hoverPulse = penHovered ? 0.5 + 0.5 * Math.sin(t * 5.6) : 0.0;
        const targetZ = THREE.MathUtils.lerp(-10.0, 4.6, easedEntry) + (penHovered ? 1.25 + hoverPulse * 0.42 : 0.0);
        const targetY = Math.sin(t * 1.8) * 0.085 * easedEntry + (penHovered ? 0.11 + hoverPulse * 0.04 : 0.0);
        const targetX = Math.cos(t * 1.25) * 0.065 * easedEntry + (penHovered ? Math.sin(t * 3.8) * 0.06 : 0.0);

        penGroup.position.x = THREE.MathUtils.lerp(penGroup.position.x, targetX, 0.09);
        penGroup.position.y = THREE.MathUtils.lerp(penGroup.position.y, targetY, 0.09);
        penGroup.position.z = THREE.MathUtils.lerp(penGroup.position.z, targetZ, 0.105);

        const targetRoll = penHovered ? 0.36 + Math.sin(t * 4.4) * 0.09 : 0.0;
        penGroup.rotation.z = THREE.MathUtils.lerp(penGroup.rotation.z, targetRoll, 0.095);

        const arrivalScale = THREE.MathUtils.lerp(0.45, 1.0, easedEntry);
        const hoverMult = penHovered ? 1.24 + hoverPulse * 0.07 : 1.0 + Math.sin(t * 2.4) * 0.016 + penClickPulse * 0.12;
        const finalScale = PEN_BASE_SCALE * arrivalScale * hoverMult;
        tmpScaleVec.set(finalScale, finalScale, finalScale);
        penGroup.scale.lerp(tmpScaleVec, 0.105);

        nibMetalMat.emissiveIntensity = THREE.MathUtils.lerp(
          nibMetalMat.emissiveIntensity,
          penHovered ? 0.72 + hoverPulse * 0.32 : 0.16 + penClickPulse * 0.68,
          0.11
        );
      }

      // 极具震撼力的结束跃迁
      let exitFactor = sharedUniforms.uExit.value;
      if (isEnding && !loginReached) {
        endingElapsed += dt;
        const rawExit = THREE.MathUtils.clamp(endingElapsed / ENDING_DURATION, 0, 1);
        exitFactor = 1.0 - Math.pow(1.0 - rawExit, 2.4);

        const warpAccel = rawExit < 0.25
          ? Math.pow(rawExit / 0.25, 1.6) * 0.24
          : 0.24 + Math.pow((rawExit - 0.25) / 0.75, 2.1) * 0.76;

        penGroup.position.x = THREE.MathUtils.lerp(penGroup.position.x, 0.0, 0.12);
        penGroup.position.y = THREE.MathUtils.lerp(penGroup.position.y, 0.16, 0.12);
        penGroup.position.z = THREE.MathUtils.lerp(4.6, 14.5, warpAccel);
        penGroup.rotation.z = warpAccel * Math.PI * 2.5;
        const pScale = PEN_BASE_SCALE * THREE.MathUtils.lerp(1.22, 2.65, warpAccel);
        penGroup.scale.setScalar(pScale);

        cinemaScreenGroup.position.z = THREE.MathUtils.lerp(IMAX_BASE_Z, -56.0, warpAccel);
        const sScale = THREE.MathUtils.lerp(1.0, 1.18, warpAccel);
        cinemaScreenGroup.scale.set(sScale, sScale, 1.0);

        const flashWave = Math.sin(rawExit * Math.PI) * 0.55;
        screenFlash.style.opacity = String(Math.min(0.65, flashWave + rawExit * 0.25));

        if (endingElapsed >= ENDING_DURATION) {
          loginReached = true;
          penGroup.visible = false;
          document.body.classList.remove('ending', 'login-active');
          const introRoot = document.getElementById('kaichang-intro');
          introRoot.classList.add('kaichang-exiting');
          window.setTimeout(() => {
            introRoot.hidden = true;
            if (typeof onComplete === 'function') onComplete();
          }, 1160);
        }
      } else if (!loginReached) {
        cinemaScreenGroup.position.z = IMAX_BASE_Z;
      }

      let surge = 0;
      if (introElapsed < SURGE_WINDOW && !isEnding && !loginReached) {
        const tick = Math.floor(introElapsed / 0.12);
        if (tick !== lastStrobeTick) {
          lastStrobeTick = tick;
          screenFlash.style.opacity = tick % 2 === 0 ? String(0.32 * 0.85) : String(0.14 * 0.85);
        }
        const rawDecay = 1.0 - introElapsed / SURGE_WINDOW;
        surge = Math.pow(rawDecay, 1.35) * 3.0;
      }

      const cruiseFactor = THREE.MathUtils.smoothstep(introElapsed, SURGE_WINDOW - 0.2, SURGE_WINDOW + 1.2);
      const targetBeamIntensity = THREE.MathUtils.lerp(3.2, 1.95, cruiseFactor) + surge * 0.85 - exitFactor * 0.65;
      projectionBeamLight.intensity = THREE.MathUtils.lerp(projectionBeamLight.intensity, Math.max(0.9, targetBeamIntensity) * 0.85, 0.08);

      neutralHemisphereLight.intensity = THREE.MathUtils.lerp(1.05, 0.74, cruiseFactor) + surge * 0.22;

      const targetEmissive = THREE.MathUtils.lerp(0.34, 0.22, cruiseFactor) + exitFactor * 0.18;
      screenMat.emissiveIntensity = THREE.MathUtils.lerp(screenMat.emissiveIntensity, targetEmissive, 0.08);

      tmpScreenColor.copy(screenBrightColor).lerp(screenSettledColor, cruiseFactor * 0.55);
      screenMat.color.lerp(tmpScreenColor, 0.08);

      const curFlash = parseFloat(screenFlash.style.opacity || '0');
      if (!isEnding && curFlash > 0.002) {
        screenFlash.style.opacity = String(Math.max(0, curFlash - dt * 2.8));
      } else if (isEnding && endingElapsed > 1.35) {
        screenFlash.style.opacity = String(Math.max(0, curFlash - dt * 1.4));
      }

      bloomPass.strength = THREE.MathUtils.lerp(0.34, 0.20, cruiseFactor) + exitFactor * 0.42 + (penHovered ? 0.08 : 0);

      scrollVelocity *= Math.pow(0.18, dt);
      const tempoMultiplier = THREE.MathUtils.lerp(4.4, 0.95, cruiseFactor);
      const hoverCruise = pointerActive ? 0.90 : 1.0;
      const lockSlow = selectedPosterId >= 0 ? 0.35 : 1.0;
      const rawSpeed = (hoverCruise + scrollVelocity) * lockSlow * tempoMultiplier * (1.0 - exitFactor * 0.22);
      const flowSpeed = THREE.MathUtils.clamp(rawSpeed, -3.2, 9.5);

      smoothPointer.x += (pointerNdc.x - smoothPointer.x) * 0.058;
      smoothPointer.y += (pointerNdc.y - smoothPointer.y) * 0.058;

      sharedUniforms.uTime.value = t;
      sharedUniforms.uSurge.value = surge;
      sharedUniforms.uExit.value = exitFactor;
      sharedUniforms.uScrollFlow.value = THREE.MathUtils.clamp(scrollVelocity * 0.25, -1.2, 2.0);
      sharedUniforms.uPointer.value.set(smoothPointer.x, smoothPointer.y);
      cinemaFinePass.uniforms.uTime.value = t;
      cinemaFinePass.uniforms.uSurge.value = surge;
      cinemaFinePass.uniforms.uExit.value = exitFactor;

      hoveredPosterId = -1;
      penHovered = false;
      if (pointerActive && !isEnding && !loginReached) {
        raycaster.setFromCamera(pointerNdc, camera);
        if (penVisible && introElapsed >= SURGE_WINDOW) {
          const penHits = raycaster.intersectObjects(penBodyGroup.children, true);
          if (penHits.length > 0) {
            penHovered = true;
          }
        }
        if (!penHovered && selectedPosterId < 0) {
          const visibleMeshes = [];
          for (let i = 0; i < posters.length; i++) {
            if (posters[i].active && posters[i].mesh.visible) {
              visibleMeshes.push(posters[i].mesh);
            }
          }
          const hits = raycaster.intersectObjects(visibleMeshes, false);
          if (hits.length > 0) {
            hoveredPosterId = hits[0].object.userData.posterId;
          }
        }
        document.body.style.cursor = (penHovered || hoveredPosterId >= 0) ? 'pointer' : 'default';
      }
      sharedUniforms.uHoverId.value = hoveredPosterId;

      ensureConcurrentPosters(dt, flowSpeed);

      const worldPointerX = smoothPointer.x * (compactOpening ? 4.8 : 5.8);
      const worldPointerY = smoothPointer.y * 3.7;

      const vortexTighten = introElapsed < SURGE_WINDOW
        ? THREE.MathUtils.lerp(0.28, 0.88, introElapsed / SURGE_WINDOW)
        : 1.0;
      const blastOut = introElapsed >= 1.4 && introElapsed < 3.6
        ? Math.sin(((introElapsed - 1.4) / 2.2) * Math.PI) * 2.8
        : 0.0;

      activeItems.length = 0;
      for (let i = 0; i < posters.length; i++) {
        const p = posters[i];
        if (!p.active) continue;

        const prevY = p.streamY;
        const nextRawY = p.streamY + dt * p.riseRate * flowSpeed;
        if (p.transitionState !== 'exiting' && flowSpeed > 0 && nextRawY > STREAM_TOP_Y + BASE_H * p.baseScale * 0.5) {
          p.transitionState = 'exiting';
          p.transitionElapsed = 0;
          p.transitionOpacity = 1;
          p.mat.depthWrite = false;
        }

        if (p.transitionState === 'exiting') {
          p.streamY = nextRawY;
          p.transitionElapsed = Math.min(POSTER_TRANSITION_DURATION, p.transitionElapsed + dt);
          const exitT = p.transitionElapsed / POSTER_TRANSITION_DURATION;
          const exitEase = exitT * exitT * exitT * (exitT * (exitT * 6.0 - 15.0) + 10.0);
          p.transitionOpacity = 1.0 - exitEase;
          if (p.transitionElapsed >= POSTER_TRANSITION_DURATION) {
            p.active = false;
            p.mesh.visible = false;
            p.mat.uniforms.uOpacity.value = 0;
            p.mat.depthWrite = false;
            p.transitionState = 'idle';
            p.transitionElapsed = 0;
            p.transitionOpacity = 0;
            if (selectedPosterId === p.id) {
              selectedPosterId = -1;
              sharedUniforms.uFocusId.value = -1.0;
            }
            continue;
          }
        } else if (nextRawY < STREAM_BOTTOM_Y && flowSpeed < 0) {
          p.streamY = STREAM_TOP_Y - ((STREAM_TOP_Y - nextRawY) % STREAM_SPAN_Y);
          p.angle -= 0.35 * p.lane;
        } else {
          p.streamY = nextRawY;
        }

        if (p.transitionState === 'opening') {
          p.transitionElapsed = Math.min(POSTER_TRANSITION_DURATION, p.transitionElapsed + dt);
          const openingT = p.transitionElapsed / POSTER_TRANSITION_DURATION;
          const openingEase = openingT * openingT * (3.0 - 2.0 * openingT);
          p.transitionOpacity = THREE.MathUtils.lerp(0.3, 1.0, openingEase);
          if (p.transitionElapsed >= POSTER_TRANSITION_DURATION) {
            p.transitionState = 'steady';
            p.transitionElapsed = 0;
            p.transitionOpacity = 1;
            p.mat.depthWrite = true;
          }
        } else if (p.transitionState === 'entering') {
          if (p.streamY >= STREAM_BOTTOM_Y - BASE_H * p.baseScale * 0.5) {
            p.transitionElapsed = Math.min(POSTER_TRANSITION_DURATION, p.transitionElapsed + dt);
            const enterT = p.transitionElapsed / POSTER_TRANSITION_DURATION;
            p.transitionOpacity = enterT * enterT * enterT * (enterT * (enterT * 6.0 - 15.0) + 10.0);
            if (p.transitionElapsed >= POSTER_TRANSITION_DURATION) {
              p.transitionState = 'steady';
              p.transitionElapsed = 0;
              p.transitionOpacity = 1;
              p.mat.depthWrite = true;
            }
          } else {
            p.transitionOpacity = 0;
          }
        } else if (p.transitionState === 'steady') {
          p.transitionOpacity = 1;
        }

        const normY = THREE.MathUtils.clamp((p.streamY - STREAM_BOTTOM_Y) / STREAM_SPAN_Y, 0.0, 1.0);
        p.angle += dt * p.orbitSpeed * (Math.abs(flowSpeed) + 0.25) + surge * dt * 1.15 * p.lane;

        const zgTime = t * p.freq;
        const floatX = Math.sin(zgTime * 0.9 + p.phaseX) * 0.54 + Math.cos(zgTime * 0.43 + p.phaseY) * 0.22;
        const floatY = Math.cos(zgTime * 0.78 + p.phaseY) * 0.36;
        const floatZ = Math.sin(zgTime * 0.65 + p.phaseZ) * 0.88;

        p.mat.uniforms.uOpacity.value = p.transitionOpacity * 0.98;

        const spreadFactor = THREE.MathUtils.lerp(0.45, 1.0, THREE.MathUtils.smoothstep(introElapsed, 1.2, 3.8)) * vortexTighten;
        const arc = Math.pow(Math.abs(normY - 0.5) * 2.0, 1.8);
        const spiralAngle = p.angle + (normY - 0.5) * 1.25;

        const dofGain = 0.45 + p.depthBand * 0.28;
        let tx = Math.cos(spiralAngle) * p.radiusX * spreadFactor + arc * p.spreadSign * 1.95 + Math.cos(spiralAngle) * blastOut + floatX + smoothPointer.x * dofGain * 0.95;
        let ty = p.streamY + floatY + smoothPointer.y * dofGain * 0.65;
        let tz = p.zAnchor * 0.45 + Math.sin(spiralAngle) * p.radiusZ * spreadFactor + blastOut * 0.75 + floatZ + smoothPointer.y * (p.depthBand - 1.5) * 0.65;
        if (compactOpening) tx *= 0.88;

        const shuttleSpread = scrollVelocity * (0.14 + p.depthBand * 0.045);
        tx += p.lane * shuttleSpread * 0.45;
        tz += shuttleSpread * 0.32;

        if (exitFactor > 0.001) {
          const radialAngle = Math.atan2(ty, tx || 0.001) + exitFactor * 0.42 * p.lane;
          const burstRadius = 12.5 + p.depthBand * 2.2;
          tx = THREE.MathUtils.lerp(tx, Math.cos(radialAngle) * burstRadius, exitFactor * 0.92);
          ty = THREE.MathUtils.lerp(ty, Math.sin(radialAngle) * (burstRadius * 0.72), exitFactor * 0.92);
          tz = THREE.MathUtils.lerp(tz, -18.0 - p.depthBand * 2.5, exitFactor * 0.88);
        }

        if (pointerActive && selectedPosterId < 0 && !isEnding) {
          const dxp = tx - worldPointerX;
          const dyp = ty - worldPointerY;
          const distP = Math.sqrt(dxp * dxp + dyp * dyp) + 0.001;
          if (p.id === hoveredPosterId || distP < 1.75) {
            const gentlePull = (1.0 - distP / 1.75) * 0.52;
            tz += gentlePull * 1.15;
          }
        }

        if (selectedPosterId === p.id && !isEnding) {
          tx = THREE.MathUtils.lerp(tx, 0.0, 0.75);
          ty = THREE.MathUtils.lerp(ty, 0.0, 0.75);
          tz = THREE.MathUtils.lerp(tz, 5.4, 0.75);
        }

        p.targetPos.set(tx, ty, tz);
        if (Math.abs(p.streamY - prevY) > STREAM_SPAN_Y * 0.5) {
          p.pos.copy(p.targetPos);
        }
        activeItems.push(p);
      }

      for (let iter = 0; iter < 4; iter++) {
        for (let a = 0; a < activeItems.length; a++) {
          const A = activeItems[a];
          if (A.id === selectedPosterId) continue;

          for (let b = a + 1; b < activeItems.length; b++) {
            const B = activeItems[b];
            if (B.id === selectedPosterId) continue;

            const dx = A.targetPos.x - B.targetPos.x;
            const dy = A.targetPos.y - B.targetPos.y;
            const dz = A.targetPos.z - B.targetPos.z;

            const wdx = dx * 0.95;
            const wdy = dy * 1.08;
            const wdz = dz * 0.72;
            const dist = Math.sqrt(wdx * wdx + wdy * wdy + wdz * wdz) + 0.0001;
            const minSep = 1.62;

            if (dist < minSep) {
              const force = ((minSep - dist) / minSep) * 0.34;
              const nx = dx / dist;
              const ny = dy / dist;
              const nz = dz / dist;

              A.targetPos.x += nx * force;
              A.targetPos.y += ny * force * 0.45;
              A.targetPos.z += nz * force * 0.95;

              B.targetPos.x -= nx * force;
              B.targetPos.y -= ny * force * 0.45;
              B.targetPos.z -= nz * force * 0.95;
            }
          }
        }
      }

      const lerpRate = introElapsed < SURGE_WINDOW ? 0.28 : (isEnding ? 0.13 : 0.095);
      for (let i = 0; i < activeItems.length; i++) {
        const p = activeItems[i];
        p.pos.lerp(p.targetPos, lerpRate);
        p.mesh.position.copy(p.pos);

        if (selectedPosterId === p.id && !isEnding) {
          p.mesh.rotation.x = THREE.MathUtils.lerp(p.mesh.rotation.x, 0, 0.1);
          p.mesh.rotation.y = THREE.MathUtils.lerp(p.mesh.rotation.y, 0, 0.1);
          p.mesh.rotation.z = THREE.MathUtils.lerp(p.mesh.rotation.z, 0, 0.1);
          tmpScaleVec.setScalar(p.baseScale * 1.36);
          p.mesh.scale.lerp(tmpScaleVec, 0.1);
        } else {
          const normY = THREE.MathUtils.clamp((p.streamY - STREAM_BOTTOM_Y) / STREAM_SPAN_Y, 0.0, 1.0);
          const zgRot = t * p.freq;
          const rx = (normY - 0.5) * 0.32 + Math.sin(zgRot * 0.85 + p.phaseY) * 0.15 - smoothPointer.y * 0.08 - scrollVelocity * 0.035 + exitFactor * 0.65 * p.lane;
          const ry = Math.cos(p.angle) * 0.34 + Math.cos(zgRot * 0.62 + p.phaseX) * 0.14 + smoothPointer.x * 0.18;
          const rz = Math.sin(p.angle) * 0.16 + Math.sin(zgRot * 0.72 + p.phaseZ) * 0.13 + exitFactor * 0.55 * p.lane;
          p.mesh.rotation.set(rx, ry, rz);

          const hoverBoost = p.id === hoveredPosterId ? 1.15 : 1.0;
          const s = p.baseScale * hoverBoost * (1.0 - exitFactor * 0.36);
          tmpScaleVec.setScalar(s);
          p.mesh.scale.lerp(tmpScaleVec, lerpRate);
        }
      }

      let introCamZ = 12.6;
      if (compactOpening) {
        const pushElapsed = Math.max(0, introElapsed - MOBILE_CAMERA_HOLD_DURATION);
        const pushProgress = THREE.MathUtils.clamp(pushElapsed / MOBILE_CAMERA_PUSH_DURATION, 0, 1);
        const pushEase = pushProgress * pushProgress * (3.0 - 2.0 * pushProgress);
        introCamZ = THREE.MathUtils.lerp(MOBILE_CAMERA_START_Z, SHARED_FINAL_CAMERA_Z, pushEase);
      } else if (introElapsed < SURGE_WINDOW) {
        introCamZ = THREE.MathUtils.lerp(5.6, 15.8, introElapsed / SURGE_WINDOW);
      } else {
        introCamZ = THREE.MathUtils.lerp(15.8, 12.6, Math.min(1, (introElapsed - SURGE_WINDOW) / 1.6));
      }

      const mobileCameraIntro = compactOpening && introElapsed < MOBILE_CAMERA_HOLD_DURATION + MOBILE_CAMERA_PUSH_DURATION;
      const mouseDepthPull = mobileCameraIntro
        ? 0.0
        : smoothPointer.y * (compactOpening ? 0.58 : 0.96) - Math.abs(smoothPointer.x) * (compactOpening ? 0.24 : 0.45);
      const warpCamPush = exitFactor * exitFactor * (compactOpening ? 6.8 : 8.4);
      const targetCamZ = (selectedPosterId >= 0 ? (compactOpening ? 15.8 : 9.4) : introCamZ + mouseDepthPull) - warpCamPush;

      const pointerCameraX = mobileCameraIntro ? 0 : smoothPointer.x * (compactOpening ? 0.62 : 0.86);
      const pointerCameraY = mobileCameraIntro ? 0 : smoothPointer.y * (compactOpening ? 0.42 : 0.58);
      camera.position.x += (pointerCameraX - camera.position.x) * 0.068;
      camera.position.y += (pointerCameraY - camera.position.y) * 0.068;
      if (mobileCameraIntro) {
        camera.position.z = targetCamZ;
      } else {
        camera.position.z += (targetCamZ - camera.position.z) * 0.075;
      }
      camera.lookAt(
        mobileCameraIntro ? 0 : smoothPointer.x * (compactOpening ? 0.15 : 0.22),
        mobileCameraIntro ? 0 : smoothPointer.y * (compactOpening ? 0.10 : 0.14),
        -1.2
      );

      composer.render();
    }

    animate();
}