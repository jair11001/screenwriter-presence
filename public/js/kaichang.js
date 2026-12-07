import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';

    const CONFIG = {
      bgHex: 0xf5f5f3,
      fov: 40,
      cameraZ: 11.4,
      maxDelta: 0.05,
      penScale: 0.38 * 0.9,
      totalSlots: 40,
      minActive: 10,
      maxActive: 15,
      initialActive: 12,
      speedScale: 1.2 * 1.15 * 0.85 * 1.1 * 0.92,
      cardBaseSize: 1.66,
      minCardCenterGap: 1.56,
      minPenCenterGap: 1.14,
      worldBounds: { x: 6.0, y: 6.5, z: 4.8 },
      glassBandHeight: 0.165,
      glassStretch: 0.32,
      glassBlur: 0.78
    };

    const DEFAULT_WEBP_LIST = Array.from({ length: 38 }, (_, index) => `kaichang-${index + 1}.webp`);

    /* ==================== 1. 印刷微圆角与纸张微纹 ==================== */
    function createRoundedPrintGeometry(radius = 0.026, curveSegments = 5) {
      const w = 1.0;
      const h = 1.0;
      const r = Math.min(radius, w * 0.2, h * 0.2);
      const hw = w * 0.5;
      const hh = h * 0.5;

      const shape = new THREE.Shape();
      shape.moveTo(-hw + r, -hh);
      shape.lineTo(hw - r, -hh);
      shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
      shape.lineTo(hw, hh - r);
      shape.quadraticCurveTo(hw, hh, hw - r, hh);
      shape.lineTo(-hw + r, hh);
      shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
      shape.lineTo(-hw, -hh + r);
      shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

      const geo = new THREE.ShapeGeometry(shape, curveSegments);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        uv.setXY(i, x + 0.5, y + 0.5);
      }
      uv.needsUpdate = true;
      geo.computeVertexNormals();
      return geo;
    }

    function createPaperGrainTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 256, 256);

      const img = ctx.getImageData(0, 0, 256, 256);
      const data = img.data;
      for (let i = 0; i < data.length; i += 4) {
        const n = (Math.random() - 0.5) * 14;
        const v = Math.max(106, Math.min(150, Math.round(128 + n)));
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      tex.needsUpdate = true;
      return tex;
    }

    /* ==================== 2. 离屏渲染、金属反射环境与方向性折射光尾玻璃 ==================== */
    class StudioRenderPipeline {
      constructor(containerEl) {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(CONFIG.bgHex);

        this.camera = new THREE.PerspectiveCamera(
          CONFIG.fov,
          window.innerWidth / window.innerHeight,
          0.1,
          100
        );
        this.camera.position.set(0, 0, CONFIG.cameraZ);

        this.renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: 'high-performance'
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.07;

        containerEl.innerHTML = '';
        containerEl.appendChild(this.renderer.domElement);

        this.maxAnisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 16);

        this.envTexture = this.buildMetallicEnvironment();
        this.scene.environment = this.envTexture;
        this.scene.environmentIntensity = 1.24;

        const rtWidth = Math.max(1, Math.floor(window.innerWidth * this.renderer.getPixelRatio()));
        const rtHeight = Math.max(1, Math.floor(window.innerHeight * this.renderer.getPixelRatio()));

        this.renderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: THREE.UnsignedByteType,
          depthBuffer: true,
          stencilBuffer: false
        });
        this.renderTarget.texture.colorSpace = THREE.SRGBColorSpace;

        this.postScene = new THREE.Scene();
        this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        this.glassMaterial = new THREE.ShaderMaterial({
          uniforms: {
            tScene: { value: this.renderTarget.texture },
            uResolution: { value: new THREE.Vector2(rtWidth, rtHeight) },
            uBandHeight: { value: CONFIG.glassBandHeight },
            uStretch: { value: CONFIG.glassStretch },
            uBlurRadius: { value: CONFIG.glassBlur },
            uTime: { value: 0 }
          },
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = vec4(position.xy, 0.0, 1.0);
            }
          `,
          fragmentShader: /* glsl */ `
            uniform sampler2D tScene;
            uniform vec2 uResolution;
            uniform float uBandHeight;
            uniform float uStretch;
            uniform float uBlurRadius;
            uniform float uTime;
            varying vec2 vUv;

            vec3 sampleDirectionalStreak(vec2 uv, float zoneWeight, float edgeSign) {
              vec2 texel = 1.0 / max(uResolution, vec2(1.0));
              float blurPx = uBlurRadius * zoneWeight;

              float sweepAngle = 0.24 * edgeSign + 0.06 * sin(uv.x * 6.28318 + uTime * 0.25);
              vec2 streakDir = normalize(vec2(sin(sweepAngle), edgeSign * cos(sweepAngle)));

              float pullMag = pow(zoneWeight, 1.12) * uStretch * 0.145;
              vec2 baseShift = streakDir * pullMag;

              vec2 ox = vec2(texel.x * blurPx, 0.0);
              vec2 oy = vec2(0.0, texel.y * blurPx);
              vec2 trailStep = streakDir * texel.y * 5.2 * zoneWeight;

              vec2 uvR = clamp(uv + baseShift + trailStep * 1.18, 0.001, 0.999);
              vec2 uvG = clamp(uv + baseShift + trailStep * 0.45, 0.001, 0.999);
              vec2 uvB = clamp(uv + baseShift - trailStep * 0.72, 0.001, 0.999);

              float r = (
                texture2D(tScene, uvR).r * 0.48 +
                texture2D(tScene, clamp(uvR + ox, 0.001, 0.999)).r * 0.13 +
                texture2D(tScene, clamp(uvR - ox, 0.001, 0.999)).r * 0.13 +
                texture2D(tScene, clamp(uvR + oy, 0.001, 0.999)).r * 0.13 +
                texture2D(tScene, clamp(uvR - oy, 0.001, 0.999)).r * 0.13
              );

              float g = (
                texture2D(tScene, uvG).g * 0.48 +
                texture2D(tScene, clamp(uvG + ox, 0.001, 0.999)).g * 0.13 +
                texture2D(tScene, clamp(uvG - ox, 0.001, 0.999)).g * 0.13 +
                texture2D(tScene, clamp(uvG + oy, 0.001, 0.999)).g * 0.13 +
                texture2D(tScene, clamp(uvG - oy, 0.001, 0.999)).g * 0.13
              );

              float b = (
                texture2D(tScene, uvB).b * 0.48 +
                texture2D(tScene, clamp(uvB + ox, 0.001, 0.999)).b * 0.13 +
                texture2D(tScene, clamp(uvB - ox, 0.001, 0.999)).b * 0.13 +
                texture2D(tScene, clamp(uvB + oy, 0.001, 0.999)).b * 0.13 +
                texture2D(tScene, clamp(uvB - oy, 0.001, 0.999)).b * 0.13
              );

              return vec3(r, g, b);
            }

            void main() {
              vec3 baseColor = texture2D(tScene, vUv).rgb;

              float topZone = smoothstep(1.0 - uBandHeight, 1.0, vUv.y);
              float botZone = smoothstep(uBandHeight, 0.0, vUv.y);

              float zoneWeight = 0.0;
              float edgeSign = 0.0;
              if (topZone > botZone) {
                zoneWeight = topZone;
                edgeSign = 1.0;
              } else {
                zoneWeight = botZone;
                edgeSign = -1.0;
              }

              if (zoneWeight <= 0.0001) {
                gl_FragColor = vec4(baseColor, 1.0);
                return;
              }

              vec3 refracted = sampleDirectionalStreak(vUv, zoneWeight, edgeSign);
              vec3 outColor = mix(baseColor, refracted, clamp(zoneWeight * 0.95, 0.0, 0.95));
              gl_FragColor = vec4(outColor, 1.0);
            }
          `,
          depthTest: false,
          depthWrite: false
        });

        const fullQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.glassMaterial);
        this.postScene.add(fullQuad);

        this.setupLights();
        this.scene.add(this.createOrthoGrid());
      }

      buildMetallicEnvironment() {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(0xa6b0be);

        const keyStrip = new THREE.Mesh(
          new THREE.PlaneGeometry(10, 6),
          new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
        );
        keyStrip.position.set(5, 6, 6);
        keyStrip.lookAt(0, 0, 0);
        envScene.add(keyStrip);

        const coolStrip = new THREE.Mesh(
          new THREE.PlaneGeometry(9, 7),
          new THREE.MeshBasicMaterial({ color: 0xe0ecff, side: THREE.DoubleSide })
        );
        coolStrip.position.set(-6, 3, 4);
        coolStrip.lookAt(0, 0, 0);
        envScene.add(coolStrip);

        const warmStrip = new THREE.Mesh(
          new THREE.PlaneGeometry(8, 4),
          new THREE.MeshBasicMaterial({ color: 0xffe8b2, side: THREE.DoubleSide })
        );
        warmStrip.position.set(3, -5, -4);
        warmStrip.lookAt(0, 0, 0);
        envScene.add(warmStrip);

        const darkContrast = new THREE.Mesh(
          new THREE.PlaneGeometry(10, 6),
          new THREE.MeshBasicMaterial({ color: 0x242933, side: THREE.DoubleSide })
        );
        darkContrast.position.set(-4, -4, -5);
        darkContrast.lookAt(0, 0, 0);
        envScene.add(darkContrast);

        const rt = pmrem.fromScene(envScene, 0.03);
        pmrem.dispose();
        return rt.texture;
      }

      setupLights() {
        this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd1d8e2, 1.45));

        const keyLight = new THREE.DirectionalLight(0xffffff, 2.55);
        keyLight.position.set(4.5, 6.5, 8.5);
        this.scene.add(keyLight);

        const coolFill = new THREE.DirectionalLight(0xcbdeff, 1.5);
        coolFill.position.set(-6, 2, 4);
        this.scene.add(coolFill);

        const rimLight = new THREE.DirectionalLight(0xffe8b5, 1.6);
        rimLight.position.set(-3.5, -4.5, -5);
        this.scene.add(rimLight);
      }

      createOrthoGrid() {
        const group = new THREE.Group();
        const mat = new THREE.LineBasicMaterial({
          color: 0x141414,
          transparent: true,
          opacity: 0.032
        });

        const cols = 6;
        const rows = 4;
        const width = 16.8;
        const height = 10.8;
        const zPlane = -6.5;

        for (let c = 0; c <= cols; c++) {
          const x = ((c / cols) * 2 - 1) * width * 0.5;
          const pts = [
            new THREE.Vector3(x, -height * 0.5, zPlane),
            new THREE.Vector3(x, height * 0.5, zPlane)
          ];
          group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
        }

        for (let r = 0; r <= rows; r++) {
          const y = ((r / rows) * 2 - 1) * height * 0.5;
          const pts = [
            new THREE.Vector3(-width * 0.5, y, zPlane),
            new THREE.Vector3(width * 0.5, y, zPlane)
          ];
          group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
        }

        return group;
      }

      resize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();

        this.renderer.setSize(window.innerWidth, window.innerHeight);
        const pixelRatio = Math.min(window.devicePixelRatio, 2);
        this.renderer.setPixelRatio(pixelRatio);

        const rtWidth = Math.max(1, Math.floor(window.innerWidth * pixelRatio));
        const rtHeight = Math.max(1, Math.floor(window.innerHeight * pixelRatio));
        this.renderTarget.setSize(rtWidth, rtHeight);
        this.glassMaterial.uniforms.uResolution.value.set(rtWidth, rtHeight);
      }

      render(elapsed) {
        this.glassMaterial.uniforms.uTime.value = elapsed;

        this.renderer.setRenderTarget(this.renderTarget);
        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);

        this.renderer.setRenderTarget(null);
        this.renderer.render(this.postScene, this.postCamera);
      }
    }

    /* ==================== 3. 高金属感钢笔模型（0.38 * 0.9） ==================== */
    function createMetalGrainTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 256, 256);

      for (let y = 0; y < 256; y++) {
        const delta = Math.sin(y * 0.55) * 9 + (Math.random() - 0.5) * 16;
        const v = Math.max(92, Math.min(172, Math.round(128 + delta)));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, 256, 1);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 8);
      tex.needsUpdate = true;
      return tex;
    }

    function createFountainPenModel(scale = CONFIG.penScale) {
      const group = new THREE.Group();
      const grainMap = createMetalGrainTexture();

      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: 0x353e4b,
        roughness: 0.15,
        metalness: 0.9,
        bumpMap: grainMap,
        bumpScale: 0.0026,
        clearcoat: 0.96,
        clearcoatRoughness: 0.07,
        envMapIntensity: 1.55
      });

      const goldMat = new THREE.MeshPhysicalMaterial({
        color: 0xf5c644,
        roughness: 0.13,
        metalness: 0.98,
        clearcoat: 0.42,
        clearcoatRoughness: 0.07,
        envMapIntensity: 1.65
      });

      const nibMat = new THREE.MeshPhysicalMaterial({
        color: 0xf7fafe,
        roughness: 0.1,
        metalness: 0.99,
        clearcoat: 0.52,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.75
      });

      const grooveMat = new THREE.MeshStandardMaterial({
        color: 0x222730,
        roughness: 0.24,
        metalness: 0.85
      });

      const lathePts = [
        new THREE.Vector2(0.001, -1.02),
        new THREE.Vector2(0.082, -1.02),
        new THREE.Vector2(0.098, -0.76),
        new THREE.Vector2(0.112, -0.32),
        new THREE.Vector2(0.116, 0.55),
        new THREE.Vector2(0.11, 1.32),
        new THREE.Vector2(0.078, 1.58),
        new THREE.Vector2(0.001, 1.68)
      ];
      group.add(new THREE.Mesh(new THREE.LatheGeometry(lathePts, 64), bodyMat));

      for (let i = 0; i < 6; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.087, 0.0042, 12, 48), goldMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.95 + i * 0.022;
        group.add(ring);
      }

      const capRingA = new THREE.Mesh(new THREE.CylinderGeometry(0.113, 0.113, 0.058, 64), goldMat);
      capRingA.position.y = 1.24;
      group.add(capRingA);

      const capRingB = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.016, 64), goldMat);
      capRingB.position.y = 1.15;
      group.add(capRingB);

      const clipShaft = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1.12, 0.028), goldMat);
      clipShaft.position.set(0, 0.7, 0.125);
      clipShaft.rotation.x = -0.02;
      group.add(clipShaft);

      const clipTip = new THREE.Mesh(new THREE.SphereGeometry(0.034, 20, 16), goldMat);
      clipTip.scale.set(0.85, 1.2, 0.75);
      clipTip.position.set(0, 0.14, 0.134);
      group.add(clipTip);

      const nibShape = new THREE.Shape();
      nibShape.moveTo(0, -0.68);
      nibShape.quadraticCurveTo(0.088, -0.32, 0.082, 0.02);
      nibShape.lineTo(-0.082, 0.02);
      nibShape.quadraticCurveTo(-0.088, -0.32, 0, -0.68);

      const nibGeo = new THREE.ExtrudeGeometry(nibShape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.0035,
        bevelSize: 0.0035,
        bevelSegments: 3
      });
      nibGeo.center();
      const nib = new THREE.Mesh(nibGeo, nibMat);
      nib.scale.set(1, 1, 0.65);
      nib.position.set(0, -1.32, 0);
      group.add(nib);

      const breather = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.024, 18), goldMat);
      breather.rotation.x = Math.PI / 2;
      breather.position.set(0, -1.2, 0.004);
      group.add(breather);

      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.42, 0.02), grooveMat);
      slit.position.set(0, -1.44, 0.005);
      group.add(slit);

      group.scale.setScalar(scale);
      group.rotation.set(0.12, 0.25, -0.46);
      return group;
    }

    /* ==================== 4. 封面资源池（原比例不裁剪 + 明暗材质响应分析） ==================== */
    class CoverRepository {
      constructor(maxAnisotropy, onPoolUpdated) {
        this.maxAnisotropy = maxAnisotropy;
        this.onPoolUpdated = onPoolUpdated;
        this.loader = new THREE.TextureLoader();
        this.pool = [];
        this.seenKeys = new Set();
        this.sampleCanvas = document.createElement('canvas');
        this.sampleCanvas.width = 24;
        this.sampleCanvas.height = 24;
        this.sampleCtx = this.sampleCanvas.getContext('2d');
      }

      get size() {
        return this.pool.length;
      }

      getEntry(index) {
        if (!this.pool.length) return null;
        return this.pool[index % this.pool.length];
      }

      estimateToneProfile(img) {
        try {
          this.sampleCtx.clearRect(0, 0, 24, 24);
          this.sampleCtx.drawImage(img, 0, 0, 24, 24);
          const data = this.sampleCtx.getImageData(0, 0, 24, 24).data;
          let sumLuma = 0;
          let sumSat = 0;
          const pixels = data.length / 4;

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i] / 255;
            const g = data[i + 1] / 255;
            const b = data[i + 2] / 255;
            const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
            sumLuma += luma;
            sumSat += sat;
          }

          return {
            avgLuma: sumLuma / pixels,
            avgSat: sumSat / pixels
          };
        } catch (_) {
          return { avgLuma: 0.5, avgSat: 0.25 };
        }
      }

      addSource(src, key = src) {
        if (!src || this.seenKeys.has(key)) return;
        this.seenKeys.add(key);

        this.loader.load(
          src,
          (tex) => {
            const img = tex.image;
            const w = img?.naturalWidth || img?.width || 0;
            const h = img?.naturalHeight || img?.height || 0;
            if (!w || !h) return;

            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.anisotropy = this.maxAnisotropy;
            tex.needsUpdate = true;

            const tone = this.estimateToneProfile(img);
            this.pool.push({ tex, aspect: w / h, tone });
            this.onPoolUpdated(this.pool.length);
          },
          undefined,
          () => {}
        );
      }

      scanDefaultFolders() {
        for (const fileName of DEFAULT_WEBP_LIST) {
          const url = `/kaichang/${fileName}`;
          this.addSource(url, url);
        }
      }

      loadFiles(fileList) {
        const validFiles = Array.from(fileList || []).filter((f) =>
          /\.(webp|png|jpg|jpeg)$/i.test(f.name)
        );
        for (const file of validFiles) {
          const key = `${file.name}-${file.size}-${file.lastModified}`;
          if (this.seenKeys.has(key)) continue;

          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              this.addSource(reader.result, key);
            }
          };
          reader.readAsDataURL(file);
        }
      }
    }

    /* ==================== 5. 策展级三层景深、明暗材质反差与有序环绕 ==================== */
    class CuratedOrbitController {
      constructor(scene, repo) {
        this.scene = scene;
        this.repo = repo;
        this.slots = [];
        this.spawnCursor = 0;
        this.spawnTimer = 0;
        this.sharedGeo = createRoundedPrintGeometry(0.026, 5);
        this.paperGrain = createPaperGrainTexture();

        this.createSlots();
        this.reset();
      }

      createSlots() {
        for (let i = 0; i < CONFIG.totalSlots; i++) {
          const depthTier = i % 3;
          const tierScale = depthTier === 2 ? 1.2 : depthTier === 1 ? 1.0 : 0.8;
          const baseScale = CONFIG.cardBaseSize * tierScale;

          const mat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            roughness: depthTier === 2 ? 0.44 : depthTier === 1 ? 0.66 : 0.76,
            metalness: depthTier === 2 ? 0.03 : 0.01,
            bumpMap: this.paperGrain,
            bumpScale: depthTier === 2 ? 0.0008 : 0.0015,
            clearcoat: depthTier === 2 ? 0.22 : 0.06,
            clearcoatRoughness: depthTier === 2 ? 0.3 : 0.58,
            sheen: depthTier === 2 ? 0.1 : 0.24,
            sheenRoughness: 0.8,
            sheenColor: new THREE.Color(0xfaf8f4),
            envMapIntensity: depthTier === 2 ? 0.52 : 0.28,
            side: THREE.DoubleSide
          });

          const mesh = new THREE.Mesh(this.sharedGeo, mat);

          const laneIndex = Math.floor(i / 3);
          const cadenceJitter = ((laneIndex % 3) - 1) * 0.12;
          const evenlySpacedAngle = (laneIndex * 2.3999632) + depthTier * ((Math.PI * 2) / 3) + cadenceJitter;

          mesh.scale.setScalar(baseScale);
          mesh.position.set(0, -6.0, 0);
          mesh.visible = false;
          this.scene.add(mesh);

          this.slots.push({
            id: i,
            depthTier,
            aspect: 1.0,
            mesh,
            mat,
            progress: 0,
            active: false,
            orbitAngle: evenlySpacedAngle,
            baseAngle: evenlySpacedAngle,
            riseSpeed: (0.041 + depthTier * 0.0042 + (laneIndex % 2) * 0.0018) * CONFIG.speedScale,
            orbitSpeed: (0.115 + depthTier * 0.016) * CONFIG.speedScale,
            radiusX: depthTier === 2 ? 1.92 : depthTier === 1 ? 2.75 : 3.52,
            radiusZ: depthTier === 2 ? 2.6 : depthTier === 1 ? 1.68 : 1.22,
            zOffset: depthTier === 2 ? 1.62 : depthTier === 1 ? 0.04 : -1.62,
            baseScale
          });
        }
      }

      applyMaterialContrastByTone(slot, tone) {
        const isDark = tone.avgLuma < 0.34;
        const isVivid = tone.avgSat > 0.42 && tone.avgLuma >= 0.32;

        if (isDark) {
          slot.mat.roughness = slot.depthTier === 2 ? 0.68 : 0.82;
          slot.mat.clearcoat = 0.04;
          slot.mat.sheen = 0.26;
          slot.mat.envMapIntensity = 0.2;
        } else if (isVivid) {
          slot.mat.roughness = slot.depthTier === 2 ? 0.38 : 0.56;
          slot.mat.clearcoat = slot.depthTier === 2 ? 0.28 : 0.12;
          slot.mat.sheen = 0.08;
          slot.mat.envMapIntensity = slot.depthTier === 2 ? 0.48 : 0.3;
        } else {
          slot.mat.roughness = slot.depthTier === 2 ? 0.46 : 0.68;
          slot.mat.clearcoat = slot.depthTier === 2 ? 0.2 : 0.08;
          slot.mat.sheen = 0.16;
          slot.mat.envMapIntensity = slot.depthTier === 2 ? 0.42 : 0.26;
        }
      }

      syncTextures() {
        if (!this.repo.size) return;
        for (let i = 0; i < this.slots.length; i++) {
          const slot = this.slots[i];
          const entry = this.repo.getEntry(i);
          if (!entry) continue;
          slot.aspect = entry.aspect || 1.0;
          slot.mat.map = entry.tex;
          if (entry.tone) {
            this.applyMaterialContrastByTone(slot, entry.tone);
          }
          slot.mat.needsUpdate = true;
          if (slot.active) {
            slot.mesh.visible = true;
          }
        }
      }

      countActive() {
        let count = 0;
        for (let i = 0; i < this.slots.length; i++) {
          if (this.slots[i].active) count++;
        }
        return count;
      }

      activateSlotFromBottom(progressVal = 0.0) {
        const slot = this.slots[this.spawnCursor];
        this.spawnCursor = (this.spawnCursor + 1) % CONFIG.totalSlots;

        slot.active = true;
        slot.progress = Math.max(0.0, Math.min(0.95, progressVal));
        slot.orbitAngle = slot.baseAngle + slot.progress * Math.PI * 0.82;
        slot.mesh.position.y = THREE.MathUtils.lerp(-6.0, 6.0, slot.progress);
        slot.mesh.visible = this.repo.size > 0;
        return slot;
      }

      maintainCount(delta, speedFactor) {
        let activeCount = this.countActive();

        let guard = 0;
        while (activeCount < CONFIG.minActive && guard < CONFIG.totalSlots) {
          const staggerProgress = (guard / Math.max(1, CONFIG.minActive)) * 0.3;
          this.activateSlotFromBottom(staggerProgress);
          activeCount++;
          guard++;
        }

        this.spawnTimer -= delta * (0.75 + speedFactor * 0.7) * CONFIG.speedScale;
        if (activeCount < CONFIG.maxActive && this.spawnTimer <= 0) {
          this.activateSlotFromBottom(0.0);
          this.spawnTimer = 0.52;
        }
      }

      reset() {
        for (let i = 0; i < this.slots.length; i++) {
          const slot = this.slots[i];
          slot.active = false;
          slot.progress = 0;
          slot.orbitAngle = slot.baseAngle;
          slot.mesh.position.set(0, -6.0, 0);
          slot.mesh.visible = false;
        }
        this.spawnCursor = 0;
        this.spawnTimer = 0;

        for (let k = 0; k < CONFIG.initialActive; k++) {
          const slot = this.slots[k];
          slot.active = true;
          slot.progress = 0.06 + (k / CONFIG.initialActive) * 0.84;
          slot.orbitAngle = slot.baseAngle + slot.progress * Math.PI * 0.82;
          slot.mesh.position.y = THREE.MathUtils.lerp(-6.0, 6.0, slot.progress);
          slot.mesh.visible = this.repo.size > 0;
        }
        this.spawnCursor = CONFIG.initialActive;
      }

      applyCuratedSeparation(items, penPos) {
        for (let iter = 0; iter < 3; iter++) {
          for (let a = 0; a < items.length; a++) {
            const pA = items[a];

            const dxPen = pA.x - penPos.x;
            const dyPen = pA.y - penPos.y;
            const dzPen = pA.z - penPos.z;
            const distPen = Math.sqrt(dxPen * dxPen + dyPen * dyPen + dzPen * dzPen) + 0.0001;
            const minPenDist = pA.slot.depthTier === 2 ? CONFIG.minPenCenterGap * 0.76 : CONFIG.minPenCenterGap;
            if (distPen < minPenDist) {
              const push = (minPenDist - distPen) * 0.5;
              pA.x += (dxPen / distPen) * push;
              pA.y += (dyPen / distPen) * push * 0.35;
              pA.z += (dzPen / distPen) * push * 0.62;
            }

            for (let b = a + 1; b < items.length; b++) {
              const pB = items[b];
              const dx = pA.x - pB.x;
              const dy = pA.y - pB.y;
              const dz = pA.z - pB.z;
              const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.0001;

              if (dist < CONFIG.minCardCenterGap) {
                const step = (CONFIG.minCardCenterGap - dist) * 0.38;
                const nx = dx / dist;
                const ny = dy / dist;
                const nz = dz / dist;

                pA.x += nx * step;
                pA.y += ny * step * 0.5;
                pA.z += nz * step * 0.72;

                pB.x -= nx * step;
                pB.y -= ny * step * 0.5;
                pB.z -= nz * step * 0.72;
              }
            }
          }
        }
      }

      update(delta, speedFactor, smoothPointer, penPos) {
        this.maintainCount(delta, speedFactor);
        const activeItems = [];

        for (let idx = 0; idx < this.slots.length; idx++) {
          const slot = this.slots[idx];
          if (!slot.active) continue;

          slot.progress += delta * slot.riseSpeed * speedFactor;

          if (slot.progress >= 1.0) {
            slot.active = false;
            slot.progress = 0;
            slot.mesh.position.y = -6.0;
            slot.mesh.visible = false;
            continue;
          }

          slot.mesh.visible = this.repo.size > 0;
          slot.orbitAngle += delta * slot.orbitSpeed * speedFactor;

          const angle = slot.orbitAngle + slot.progress * Math.PI * 0.78;
          const posY = THREE.MathUtils.lerp(-6.0, 6.0, slot.progress) + smoothPointer.y * 0.085;

          const posX =
            penPos.x +
            Math.cos(angle) * slot.radiusX +
            smoothPointer.x * (0.1 + slot.depthTier * 0.038);

          const posZ =
            penPos.z +
            slot.zOffset +
            Math.sin(angle) * slot.radiusZ;

          activeItems.push({ slot, angle, x: posX, y: posY, z: posZ });
        }

        this.applyCuratedSeparation(activeItems, penPos);

        for (let i = 0; i < activeItems.length; i++) {
          const { slot, angle, x, y, z } = activeItems[i];
          const safeX = THREE.MathUtils.clamp(x, -CONFIG.worldBounds.x, CONFIG.worldBounds.x);
          const safeY = THREE.MathUtils.clamp(y, -CONFIG.worldBounds.y, CONFIG.worldBounds.y);
          const safeZ = THREE.MathUtils.clamp(z, -CONFIG.worldBounds.z, CONFIG.worldBounds.z);

          slot.mesh.position.set(safeX, safeY, safeZ);

          slot.mesh.rotation.x = (slot.progress - 0.5) * 0.1;
          slot.mesh.rotation.y = Math.cos(angle) * 0.18 + smoothPointer.x * 0.065;
          slot.mesh.rotation.z = Math.sin(angle) * 0.05;

          const aspect = slot.aspect || 1.0;
          const unitHeight = slot.baseScale;
          const unitWidth = unitHeight * aspect;
          slot.mesh.scale.set(unitWidth, unitHeight, 1.0);
        }
      }
    }

    /* ==================== 6. 应用主控 ==================== */
    const stageEl = document.getElementById('stage');
    const statusLabelEl = document.getElementById('statusLabel');
    const loadFolderBtn = document.getElementById('loadFolderBtn');
    const resetLoopBtn = document.getElementById('resetLoopBtn');
    const folderInput = document.getElementById('folderInput');

    const studioPipeline = new StudioRenderPipeline(stageEl);
    const fountainPen = createFountainPenModel(CONFIG.penScale);
    studioPipeline.scene.add(fountainPen);

    const coverRepo = new CoverRepository(studioPipeline.maxAnisotropy, (count) => {
      orbitController.syncTextures();
      statusLabelEl.textContent = `STUDIO ORBIT · ${count} COVERS · ${CONFIG.minActive}–${CONFIG.maxActive} ACTIVE`;
    });

    const orbitController = new CuratedOrbitController(studioPipeline.scene, coverRepo);
    coverRepo.scanDefaultFolders();

    const pointer = { x: 0, y: 0 };
    const smoothPointer = { x: 0, y: 0 };
    let pointerInside = false;
    let speedFactor = 1.0;

    loadFolderBtn.addEventListener('click', () => folderInput.click());
    folderInput.addEventListener('change', (e) => {
      coverRepo.loadFiles(e.target.files);
    });
    resetLoopBtn.addEventListener('click', () => orbitController.reset());

    window.addEventListener('pointerenter', () => {
      pointerInside = true;
    });
    window.addEventListener('pointermove', (e) => {
      pointerInside = true;
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
    });
    window.addEventListener('message', (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'intro-pointer-leave') { pointerInside = false; return; }
      if (event.data?.type !== 'intro-pointer') return;
      pointerInside = true;
      pointer.x = THREE.MathUtils.clamp(Number(event.data.x) || 0, -1, 1);
      pointer.y = THREE.MathUtils.clamp(Number(event.data.y) || 0, -1, 1);
    });
    window.addEventListener('pointerleave', () => {
      pointerInside = false;
    });
    document.addEventListener('mouseleave', () => {
      pointerInside = false;
    });
    window.addEventListener('resize', () => studioPipeline.resize());

    const clock = new THREE.Clock();
    let prevElapsed = 0;
    const penPos = { x: 0, y: 0, z: 0 };

    function loop() {
      requestAnimationFrame(loop);

      const elapsed = clock.getElapsedTime();
      const delta = Math.min(Math.max(elapsed - prevElapsed, 0), CONFIG.maxDelta);
      prevElapsed = elapsed;

      const targetFactor = pointerInside ? 0.25 : 1.0;
      speedFactor += (targetFactor - speedFactor) * 0.055;

      smoothPointer.x += (pointer.x - smoothPointer.x) * 0.048;
      smoothPointer.y += (pointer.y - smoothPointer.y) * 0.048;

      penPos.x = smoothPointer.x * 0.14 + Math.cos(elapsed * 0.35) * 0.05;
      penPos.y = Math.sin(elapsed * 0.44) * 0.08 + smoothPointer.y * 0.1;
      penPos.z = Math.sin(elapsed * 0.4) * 0.1;

      fountainPen.position.set(penPos.x, penPos.y, penPos.z);
      fountainPen.rotation.x = 0.12 + Math.sin(elapsed * 0.32) * 0.04;
      fountainPen.rotation.y = 0.25 + smoothPointer.x * 0.17 + Math.cos(elapsed * 0.3) * 0.065;
      fountainPen.rotation.z = -0.46 + Math.sin(elapsed * 0.42) * 0.04;

      orbitController.update(delta, speedFactor, smoothPointer, penPos);

      studioPipeline.camera.position.x = smoothPointer.x * 0.26;
      studioPipeline.camera.position.y = smoothPointer.y * 0.17;
      studioPipeline.camera.lookAt(0, 0, 0);

      studioPipeline.render(elapsed);
    }

    loop();