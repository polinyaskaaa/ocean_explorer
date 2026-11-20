import * as THREE from 'three';
import { OCEAN_ACCENTS, OCEAN_ANCHORS, OCEAN_REGION_IDS, REGION_STEP, slugForRegion } from './regions';

const TEXTURES = {
  color: '/textures/globe-color.webp',
  regions: '/textures/globe-regions.png',
  clouds: '/textures/globe-clouds.webp',
};

const CAMERA_Z = 3.6;
const CAMERA_Z_DIVE = 1.75;
const ATMOSPHERE_RADIUS = 1.14;
const MAX_TILT = 1.15;
const AUTO_SPIN_SPEED = 0.06;
const IDLE_BEFORE_AUTOSPIN_MS = 2500;
const CLICK_MAX_MOVE_PX = 6;

/** Світло зафіксоване відносно камери: глобус завжди освітлений зліва згори. */
const LIGHT_DIR = new THREE.Vector3(-0.55, 0.45, 0.72).normalize();

export interface GlobeCallbacks {
  onHover(slug: string | null, x: number, y: number): void;
  onSelect(slug: string): void;
}

interface RegionData {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
}

const globeVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vPosV;
  varying vec3 vObjPos;

  void main() {
    vUv = uv;
    vObjPos = position;
    vNormalV = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vPosV = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

// Обраний океан переливається «хвилями» кольору акценту й обводиться по межі: сусідні
// текселі маски з іншим номером дають контур. Шейдери — лише ASCII: кирилиця в GLSL
// ламає компіляцію на частині драйверів.
const globeFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uRegions;
  uniform vec2 uTexel;
  uniform float uActive;
  uniform float uActiveMix;
  uniform vec3 uAccent;
  uniform float uTime;
  uniform vec3 uLightDir;

  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vPosV;
  varying vec3 vObjPos;

  float regionAt(vec2 uv) {
    return floor(texture2D(uRegions, uv).r * 255.0 / ${REGION_STEP.toFixed(1)} + 0.5);
  }

  float isActive(float region) {
    return uActive > 0.5 ? 1.0 - step(0.5, abs(region - uActive)) : 0.0;
  }

  void main() {
    vec3 base = texture2D(uMap, vUv).rgb;
    vec4 regionTexel = texture2D(uRegions, vUv);
    float region = floor(regionTexel.r * 255.0 / ${REGION_STEP.toFixed(1)} + 0.5);
    float water = regionTexel.g;

    vec3 n = normalize(vNormalV);
    vec3 v = normalize(-vPosV);

    float diffuse = max(dot(n, uLightDir), 0.0);
    vec3 color = base * (0.26 + 0.86 * diffuse);

    vec3 halfway = normalize(uLightDir + v);
    color += vec3(0.85, 0.93, 1.0) * pow(max(dot(n, halfway), 0.0), 60.0) * 0.45 * water;

    float inRegion = isActive(region);
    if (uActive > 0.5) {
      float wave = 0.5 + 0.5 * sin(dot(vObjPos, vec3(31.0, 17.0, 23.0)) - uTime * 2.2);
      vec3 lit = color * 0.55 + uAccent * (0.42 + 0.08 * wave) * (0.45 + 0.55 * diffuse);
      color = mix(color, lit, inRegion * uActiveMix);

      float edge = 0.0;
      for (int i = 0; i < 4; i++) {
        vec2 dir = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
        float other = isActive(regionAt(vUv + dir * uTexel * 1.5));
        edge = max(edge, abs(other - inRegion));
      }
      color = mix(color, uAccent * 1.25, edge * inRegion * uActiveMix * 0.85);
    }

    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.6);
    color += vec3(0.22, 0.5, 1.0) * fresnel * 0.42;

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

// Свічення атмосфери на задній стінці оболонки: 0 на її силуеті й максимум там,
// де з-за неї виходить сам глобус (uEdge — косинус кута на цій межі).
const atmosphereFragment = /* glsl */ `
  uniform float uEdge;
  varying vec3 vNormalV;
  varying vec3 vPosV;

  void main() {
    float facing = clamp(-dot(normalize(vNormalV), normalize(-vPosV)) / uEdge, 0.0, 1.0);
    float glow = pow(facing, 2.4);
    gl_FragColor = vec4(vec3(0.24, 0.55, 1.0) * glow * 0.75, glow);
    #include <colorspace_fragment>
  }
`;

const cloudsFragment = /* glsl */ `
  uniform sampler2D uClouds;
  uniform vec3 uLightDir;
  varying vec2 vUv;
  varying vec3 vNormalV;

  void main() {
    float density = texture2D(uClouds, vUv).r;
    float light = 0.3 + 0.8 * max(dot(normalize(vNormalV), uLightDir), 0.0);
    gl_FragColor = vec4(vec3(light), density * 0.32);
    #include <colorspace_fragment>
  }
`;

async function loadRegionData(url: string): Promise<RegionData> {
  const blob = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { pixels: context.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
}

/** Точка на одиничній сфері у системі координат SphereGeometry (u = 0 на 180° зх. д.). */
function pointOnSphere(lat: number, lon: number, radius = 1) {
  const phi = THREE.MathUtils.degToRad(lon + 180);
  const theta = THREE.MathUtils.degToRad(lat);
  return new THREE.Vector3(
    -Math.cos(phi) * Math.cos(theta) * radius,
    Math.sin(theta) * radius,
    Math.sin(phi) * Math.cos(theta) * radius,
  );
}

/** Кут обертання навколо осі Y, за якого довгота `lon` дивиться на камеру. */
function spinFacing(lon: number) {
  return Math.PI / 2 - THREE.MathUtils.degToRad(lon + 180);
}

function closestAngle(target: number, current: number) {
  const full = Math.PI * 2;
  return target + Math.round((current - target) / full) * full;
}

/**
 * Імперативна обгортка над three.js: React-компонент лише створює її й передає
 * колбеки. Тут живуть сцена, цикл анімації, обертання мишею й вибір океану кліком.
 */
export class GlobeRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  private readonly tiltGroup = new THREE.Group();
  private readonly spinGroup = new THREE.Group();
  private readonly globe: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly clouds: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly resizeObserver: ResizeObserver;
  private readonly clock = new THREE.Clock();
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  private spin = spinFacing(10);
  private spinTarget = this.spin;
  private tilt = 0.18;
  private tiltTarget = this.tilt;
  private cameraZTarget = CAMERA_Z;
  /** Скільки пікселів праворуч і знизу закриває панель — глобус центрується у вільній частині. */
  private inset = { right: 0, bottom: 0 };

  private pointerHover: string | null = null;
  private externalHover: string | null = null;
  private shownActive = 0;
  private activeMix = 0;

  private drag: { x: number; y: number; startX: number; startY: number; id: number } | null = null;
  private lastInteraction = 0;
  private frame = 0;
  private locked = false;
  private labels = new Map<string, HTMLElement>();

  static async create(container: HTMLElement, callbacks: GlobeCallbacks): Promise<GlobeRenderer> {
    const loader = new THREE.TextureLoader();
    const [color, regions, clouds, regionData] = await Promise.all([
      loader.loadAsync(TEXTURES.color),
      loader.loadAsync(TEXTURES.regions),
      loader.loadAsync(TEXTURES.clouds),
      loadRegionData(TEXTURES.regions),
    ]);
    return new GlobeRenderer(container, callbacks, { color, regions, clouds }, regionData);
  }

  private constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: GlobeCallbacks,
    textures: { color: THREE.Texture; regions: THREE.Texture; clouds: THREE.Texture },
    private readonly regionData: RegionData,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'globe__canvas';
    container.appendChild(this.renderer.domElement);

    textures.color.colorSpace = THREE.SRGBColorSpace;
    textures.color.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    for (const texture of [textures.regions, textures.clouds]) texture.colorSpace = THREE.NoColorSpace;
    textures.regions.magFilter = THREE.NearestFilter;
    textures.regions.minFilter = THREE.NearestFilter;
    textures.regions.generateMipmaps = false;
    for (const texture of Object.values(textures)) {
      texture.wrapS = THREE.RepeatWrapping;
      this.disposables.push(texture);
    }

    this.camera.position.set(0, 0, CAMERA_Z);
    this.scene.add(this.tiltGroup);
    this.tiltGroup.add(this.spinGroup);

    const sphere = new THREE.SphereGeometry(1, 128, 96);
    const globeMaterial = new THREE.ShaderMaterial({
      vertexShader: globeVertex,
      fragmentShader: globeFragment,
      uniforms: {
        uMap: { value: textures.color },
        uRegions: { value: textures.regions },
        uTexel: { value: new THREE.Vector2(1 / regionData.width, 1 / regionData.height) },
        uActive: { value: 0 },
        uActiveMix: { value: 0 },
        uAccent: { value: new THREE.Color('#46d8e0') },
        uTime: { value: 0 },
        uLightDir: { value: LIGHT_DIR },
      },
    });
    this.globe = new THREE.Mesh(sphere, globeMaterial);
    this.spinGroup.add(this.globe);

    const cloudsMaterial = new THREE.ShaderMaterial({
      vertexShader: globeVertex,
      fragmentShader: cloudsFragment,
      transparent: true,
      depthWrite: false,
      uniforms: { uClouds: { value: textures.clouds }, uLightDir: { value: LIGHT_DIR } },
    });
    this.clouds = new THREE.Mesh(sphere, cloudsMaterial);
    this.clouds.scale.setScalar(1.012);
    // Хмари не повинні перехоплювати наведення: вибираємо океан під ними.
    this.clouds.raycast = () => undefined;
    this.spinGroup.add(this.clouds);

    const atmosphereMaterial = new THREE.ShaderMaterial({
      vertexShader: globeVertex,
      fragmentShader: atmosphereFragment,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uEdge: { value: Math.sqrt(1 - 1 / ATMOSPHERE_RADIUS ** 2) } },
    });
    const atmosphere = new THREE.Mesh(sphere, atmosphereMaterial);
    atmosphere.scale.setScalar(ATMOSPHERE_RADIUS);
    atmosphere.raycast = () => undefined;
    this.scene.add(atmosphere);

    const stars = this.createStars();
    this.scene.add(stars);

    this.disposables.push(sphere, globeMaterial, cloudsMaterial, atmosphereMaterial, stars.geometry, stars.material);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointercancel', this.handlePointerCancel);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    this.frame = requestAnimationFrame(this.tick);
  }

  /** Підписи океанів — звичайні DOM-елементи, які рендерер ставить над їхніми точками. */
  setLabels(labels: Map<string, HTMLElement>) {
    this.labels = labels;
  }

  /** Обраний океан: лишається підсвіченим і повертається до глядача; null — зняти вибір. */
  select(slug: string | null) {
    this.externalHover = slug;
    if (slug) this.lookAt(slug);
    else this.lastInteraction = performance.now();
  }

  setInset(right: number, bottom: number) {
    this.inset = { right, bottom };
  }

  /** Анімація «пірнання»: океан до центру, камера впритул. Повертає проміс завершення. */
  diveInto(slug: string): Promise<void> {
    this.locked = true;
    this.externalHover = slug;
    this.pointerHover = null;
    this.lookAt(slug);
    if (this.reducedMotion) return Promise.resolve();
    this.cameraZTarget = CAMERA_Z_DIVE;
    return new Promise((resolve) => window.setTimeout(resolve, 900));
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
    canvas.remove();
  }

  private createStars() {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      // Детермінований розкид, щоб зоряне небо не «стрибало» між візитами.
      // Зорі лише позаду глобуса, у полі зору камери.
      const x = ((i * 0.618034) % 1) * 2 - 1;
      const y = ((i * 0.754878) % 1) * 2 - 1;
      positions.set([x * 22, y * 15, -20 - (i % 11) * 1.5], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: '#d4e6ff',
      size: 1.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    return new THREE.Points(geometry, material);
  }

  private lookAt(slug: string) {
    const anchor = OCEAN_ANCHORS[slug];
    if (!anchor) return;
    if (!anchor.ring) this.spinTarget = closestAngle(spinFacing(anchor.lon), this.spin);
    this.tiltTarget = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(anchor.lat), -MAX_TILT, MAX_TILT);
    this.lastInteraction = performance.now();
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // На вузьких екранах відсуваємо камеру, щоб глобус влазив по ширині.
    this.camera.zoom = Math.min(1, this.camera.aspect * 1.05);
    this.camera.updateProjectionMatrix();
  }

  private regionAtPointer(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObject(this.globe, false)[0];
    if (!hit?.uv) return null;

    const { pixels, width, height } = this.regionData;
    const x = Math.min(width - 1, Math.floor((((hit.uv.x % 1) + 1) % 1) * width));
    const y = Math.min(height - 1, Math.floor((1 - hit.uv.y) * height));
    return slugForRegion(Math.round(pixels[(y * width + x) * 4] / REGION_STEP));
  }

  private readonly handlePointerDown = (event: PointerEvent) => {
    if (this.locked) return;
    this.drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, id: event.pointerId };
    this.lastInteraction = performance.now();
  };

  private readonly handlePointerMove = (event: PointerEvent) => {
    if (this.locked) return;
    const rect = this.renderer.domElement.getBoundingClientRect();

    if (this.drag && this.drag.id === event.pointerId) {
      const dx = event.clientX - this.drag.x;
      const dy = event.clientY - this.drag.y;
      this.drag.x = event.clientX;
      this.drag.y = event.clientY;

      const moved = Math.hypot(event.clientX - this.drag.startX, event.clientY - this.drag.startY);
      if (moved > CLICK_MAX_MOVE_PX && !this.renderer.domElement.hasPointerCapture(event.pointerId)) {
        this.renderer.domElement.setPointerCapture(event.pointerId);
        this.renderer.domElement.classList.add('globe__canvas--dragging');
      }

      const speed = 3.2 / Math.min(rect.width, rect.height);
      this.spinTarget += dx * speed;
      this.tiltTarget = THREE.MathUtils.clamp(this.tiltTarget + dy * speed, -MAX_TILT, MAX_TILT);
      this.lastInteraction = performance.now();
    }

    const slug = this.regionAtPointer(event.clientX, event.clientY);
    this.pointerHover = slug;
    this.renderer.domElement.style.cursor = slug ? 'pointer' : 'grab';
    this.callbacks.onHover(slug, event.clientX - rect.left, event.clientY - rect.top);
  };

  private readonly handlePointerUp = (event: PointerEvent) => {
    if (!this.drag || this.drag.id !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - this.drag.startX, event.clientY - this.drag.startY);
    this.endDrag(event.pointerId);
    if (this.locked || moved > CLICK_MAX_MOVE_PX) return;

    const slug = this.regionAtPointer(event.clientX, event.clientY);
    if (slug) this.callbacks.onSelect(slug);
  };

  private readonly handlePointerCancel = (event: PointerEvent) => this.endDrag(event.pointerId);

  private readonly handlePointerLeave = () => {
    if (this.drag) return;
    this.pointerHover = null;
    this.callbacks.onHover(null, 0, 0);
  };

  private endDrag(pointerId: number) {
    const canvas = this.renderer.domElement;
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    canvas.classList.remove('globe__canvas--dragging');
    this.drag = null;
    this.lastInteraction = performance.now();
  }

  private readonly tick = () => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(this.clock.getDelta(), 0.1);
    const uniforms = this.globe.material.uniforms;

    const idle = !this.drag && !this.pointerHover && !this.externalHover && !this.locked;
    if (idle && !this.reducedMotion && performance.now() - this.lastInteraction > IDLE_BEFORE_AUTOSPIN_MS) {
      this.spinTarget += AUTO_SPIN_SPEED * dt;
    }

    const ease = 1 - Math.exp(-dt * (this.locked ? 4.5 : 7));
    this.spin += (this.spinTarget - this.spin) * ease;
    this.tilt += (this.tiltTarget - this.tilt) * ease;
    const cameraEase = 1 - Math.exp(-dt * 3.2);
    this.camera.position.z += (this.cameraZTarget - this.camera.position.z) * cameraEase;

    // Зсув камери, щоб центр глобуса опинився посередині частини екрана, не закритої панеллю.
    const { clientWidth: width, clientHeight: height } = this.container;
    if (width && height) {
      const halfHeight = (this.camera.position.z * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / this.camera.zoom;
      const halfWidth = halfHeight * this.camera.aspect;
      const targetX = (this.inset.right / width) * halfWidth;
      const targetY = -(this.inset.bottom / height) * halfHeight;
      this.camera.position.x += (targetX - this.camera.position.x) * cameraEase;
      this.camera.position.y += (targetY - this.camera.position.y) * cameraEase;
    }
    this.spinGroup.rotation.y = this.spin;
    this.tiltGroup.rotation.x = this.tilt;
    this.clouds.rotation.y += dt * 0.012;

    const activeSlug = this.pointerHover ?? this.externalHover;
    const activeId = activeSlug ? OCEAN_REGION_IDS[activeSlug] ?? 0 : 0;
    if (activeId !== this.shownActive) {
      // Новий океан підсвічується з нуля; зникнення — плавним згасанням старого.
      if (activeId) {
        this.shownActive = activeId;
        this.activeMix = 0;
        (uniforms.uAccent.value as THREE.Color).set(OCEAN_ACCENTS[activeSlug!] ?? '#46d8e0');
      } else {
        this.activeMix = Math.max(0, this.activeMix - dt * 4);
        if (this.activeMix === 0) this.shownActive = 0;
      }
    } else if (activeId) {
      this.activeMix = Math.min(1, this.activeMix + dt * 5);
    }
    uniforms.uActive.value = this.shownActive;
    uniforms.uActiveMix.value = this.activeMix;
    uniforms.uTime.value += dt;

    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  };

  private placeLabels() {
    if (!this.labels.size) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const facingLon = THREE.MathUtils.radToDeg(Math.PI / 2 - this.spin) - 180;
    this.spinGroup.updateMatrixWorld();

    for (const [slug, element] of this.labels) {
      const anchor = OCEAN_ANCHORS[slug];
      if (!anchor) continue;
      const point = pointOnSphere(anchor.lat, anchor.ring ? facingLon : anchor.lon, 1.02);
      point.applyMatrix4(this.spinGroup.matrixWorld);

      const facing = point.clone().normalize().z;
      const opacity = THREE.MathUtils.smoothstep(facing, 0.12, 0.38) * (this.locked ? 0 : 1);
      point.project(this.camera);

      element.style.opacity = opacity.toFixed(2);
      element.style.transform = `translate(-50%, -50%) translate(${((point.x + 1) / 2) * width}px, ${((1 - point.y) / 2) * height}px)`;
      element.style.pointerEvents = opacity > 0.5 ? 'auto' : 'none';
    }
  }
}
