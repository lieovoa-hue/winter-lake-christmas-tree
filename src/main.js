import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import portableTreeUrl from './assets/christmas-tree-mobile-raw.glb?url';
// 背景音乐默认不内置：把你有权使用的音频放到 src/assets/ 后，在这里填写路径。
const musicUrl = '';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = window.matchMedia('(max-width: 820px)').matches;
const canvas = document.querySelector('#scene');

let randomState = 20261224;
function rand() {
  randomState = (randomState * 1664525 + 1013904223) >>> 0;
  return randomState / 4294967296;
}
const range = (min, max) => min + (max - min) * rand();
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x071320, 0.0075);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 700);
const cameraTarget = new THREE.Vector3(0, 11.5, 0);

const world = new THREE.Group();
scene.add(world);

const animated = {
  snow: null,
  stars: null,
  starTopper: null,
  ornaments: [],
  gifts: [],
  wishes: [],
  lanternLights: [],
  aurora: null,
  iceGlow: null,
};

/* -------------------------------------------------------------------------- */
/*                                   Textures                                 */
/* -------------------------------------------------------------------------- */

function makeGlowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.18, 'rgba(255,255,255,.9)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,.28)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMoonTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size * 0.43, size * 0.4, 10, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, 'rgba(255,253,235,1)');
  g.addColorStop(0.58, 'rgba(240,239,218,1)');
  g.addColorStop(0.84, 'rgba(196,210,216,.96)');
  g.addColorStop(1, 'rgba(160,190,205,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.46, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 26; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * size * 0.34;
    const x = size / 2 + Math.cos(angle) * radius;
    const y = size / 2 + Math.sin(angle) * radius;
    const r = range(3, 15);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(142,164,176,${range(0.045, 0.14)})`;
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeIceTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  const base = ctx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, size * 0.72);
  base.addColorStop(0, '#294e61');
  base.addColorStop(0.32, '#17384c');
  base.addColorStop(0.68, '#0c2638');
  base.addColorStop(1, '#081b2a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 850; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const w = range(4, 64);
    const h = range(0.5, 2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(range(-0.4, 0.4));
    ctx.fillStyle = `rgba(${rand() > 0.55 ? '165,214,235' : '4,16,27'},${range(0.012, 0.075)})`;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  const crack = (x, y, angle, length, depth) => {
    if (depth <= 0 || length < 8) return;
    const segments = 3 + Math.floor(rand() * 5);
    let px = x;
    let py = y;
    let a = angle;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let i = 0; i < segments; i += 1) {
      a += range(-0.12, 0.12);
      const step = length / segments;
      px += Math.cos(a) * step;
      py += Math.sin(a) * step;
      ctx.lineTo(px, py);
    }
    ctx.strokeStyle = `rgba(192,230,244,${0.08 + depth * 0.02})`;
    ctx.lineWidth = depth * 0.45;
    ctx.stroke();
    if (rand() > 0.36) {
      crack(px, py, a + range(-0.9, 0.9), length * range(0.26, 0.55), depth - 1);
    }
  };

  for (let i = 0; i < 18; i += 1) {
    const angle = rand() * Math.PI * 2;
    crack(size / 2, size / 2, angle, range(100, 330), 3);
  }

  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 160; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = range(0.4, 1.7);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(204,239,250,${range(0.03, 0.18)})`;
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

const glowTexture = makeGlowTexture();
const moonTexture = makeMoonTexture();
const iceTexture = makeIceTexture();

function makeEnvironmentTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, c.height);
  gradient.addColorStop(0, '#020611');
  gradient.addColorStop(0.42, '#071a2b');
  gradient.addColorStop(0.56, '#12374a');
  gradient.addColorStop(0.68, '#163746');
  gradient.addColorStop(1, '#030a12');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, c.width, c.height);
  const moonGlow = ctx.createRadialGradient(260, 155, 8, 260, 155, 150);
  moonGlow.addColorStop(0, 'rgba(232,243,250,.86)');
  moonGlow.addColorStop(0.13, 'rgba(160,200,220,.34)');
  moonGlow.addColorStop(1, 'rgba(60,100,130,0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, c.width, c.height);
  const aurora = ctx.createLinearGradient(0, 130, c.width, 250);
  aurora.addColorStop(0, 'rgba(34,130,105,0)');
  aurora.addColorStop(0.38, 'rgba(40,150,120,.12)');
  aurora.addColorStop(0.55, 'rgba(90,90,190,.12)');
  aurora.addColorStop(1, 'rgba(20,90,100,0)');
  ctx.fillStyle = aurora;
  ctx.fillRect(0, 100, c.width, 180);
  const texture = new THREE.CanvasTexture(c);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const pmrem = new THREE.PMREMGenerator(renderer);
const environmentTexture = makeEnvironmentTexture();
scene.environment = pmrem.fromEquirectangular(environmentTexture).texture;
scene.environmentIntensity = 0.42;
environmentTexture.dispose();
pmrem.dispose();

/* -------------------------------------------------------------------------- */
/*                                    Lights                                  */
/* -------------------------------------------------------------------------- */

const hemi = new THREE.HemisphereLight(0xa6cde6, 0x0a1722, 1.2);
scene.add(hemi);

const ambient = new THREE.AmbientLight(0x29445a, 0.52);
scene.add(ambient);

const moonLight = new THREE.DirectionalLight(0xb6d4ec, 1.9);
moonLight.position.set(-34, 58, -38);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
moonLight.shadow.camera.left = -28;
moonLight.shadow.camera.right = 28;
moonLight.shadow.camera.top = 36;
moonLight.shadow.camera.bottom = -14;
moonLight.shadow.camera.near = 1;
moonLight.shadow.camera.far = 130;
moonLight.shadow.bias = -0.0008;
moonLight.target.position.set(0, 8, 0);
scene.add(moonLight, moonLight.target);

const warmTreeLight = new THREE.PointLight(0xffb35d, 105, 34, 2);
warmTreeLight.position.set(0, 8, 0);
scene.add(warmTreeLight);

const starLight = new THREE.PointLight(0xffd98f, 18, 24, 2);
starLight.position.set(0, 25.0, 0);
scene.add(starLight);

const coolTreeLight = new THREE.PointLight(0x93c8ed, 42, 27, 2);
coolTreeLight.position.set(0, 16.5, 0);
scene.add(coolTreeLight);

const giftLight = new THREE.PointLight(0xffb56b, 42, 14, 2);
giftLight.position.set(0, 3.2, 4.6);
scene.add(giftLight);

const treeFrontLight = new THREE.PointLight(0xa8cbe3, 72, 32, 2);
treeFrontLight.position.set(6, 14, 15);
scene.add(treeFrontLight);

const treeBackLight = new THREE.PointLight(0xffb261, 55, 28, 2);
treeBackLight.position.set(-10, 8, -8);
scene.add(treeBackLight);

const treeFillDirectional = new THREE.DirectionalLight(0xc4e1f3, 0.85);
treeFillDirectional.position.set(16, 30, 32);
treeFillDirectional.target.position.set(0, 11, 0);
scene.add(treeFillDirectional, treeFillDirectional.target);

/* -------------------------------------------------------------------------- */
/*                                     Sky                                    */
/* -------------------------------------------------------------------------- */

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(340, 48, 32),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 horizon = vec3(0.035, 0.095, 0.14);
        vec3 middle = vec3(0.012, 0.035, 0.08);
        vec3 zenith = vec3(0.003, 0.008, 0.027);
        vec3 col = mix(horizon, middle, smoothstep(0.42, 0.57, h));
        col = mix(col, zenith, smoothstep(0.57, 0.94, h));
        float glow = pow(max(0.0, 1.0 - abs(dir.y)), 10.0);
        col += vec3(0.05, 0.095, 0.105) * glow;
        float veil = sin(dir.x * 13.0 + uTime * 0.01) * sin(dir.z * 9.0 - uTime * 0.008);
        col += vec3(0.01, 0.025, 0.03) * smoothstep(0.1, 0.8, h) * (0.3 + veil * 0.1);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }),
);
sky.renderOrder = -100;
scene.add(sky);

const starsGeometry = new THREE.BufferGeometry();
const starCount = isMobile ? 700 : 1300;
const starPositions = new Float32Array(starCount * 3);
const starSizes = new Float32Array(starCount);
const starPhases = new Float32Array(starCount);
for (let i = 0; i < starCount; i += 1) {
  const theta = rand() * Math.PI * 2;
  const phi = Math.acos(range(0.05, 0.98));
  const radius = range(210, 310);
  starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
  starPositions[i * 3 + 1] = Math.cos(phi) * radius;
  starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
  starSizes[i] = range(0.6, 2.7);
  starPhases[i] = rand() * Math.PI * 2;
}
starsGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
starsGeometry.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
starsGeometry.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
const starsMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
  vertexShader: `
    attribute float aSize;
    attribute float aPhase;
    uniform float uTime;
    uniform float uPixelRatio;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aSize * uPixelRatio * (260.0 / max(80.0, -mv.z));
      vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 0.55 + aPhase));
    }
  `,
  fragmentShader: `
    varying float vAlpha;
    void main() {
      float dist = length(gl_PointCoord - vec2(0.5));
      float alpha = smoothstep(0.5, 0.03, dist) * vAlpha * 0.9;
      gl_FragColor = vec4(vec3(0.77, 0.88, 1.0), alpha);
    }
  `,
});
const stars = new THREE.Points(starsGeometry, starsMaterial);
scene.add(stars);
animated.stars = starsMaterial;

const moonGroup = new THREE.Group();
moonGroup.position.set(-70, 56, -150);
const moonGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xbadcf0,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    fog: false,
  }),
);
moonGlow.scale.set(44, 44, 1);
moonGlow.renderOrder = 6;
const moon = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: moonTexture,
    color: 0xf6f3e4,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    fog: false,
  }),
);
moon.scale.set(11, 11, 1);
moonGroup.renderOrder = 5;
moon.renderOrder = 7;
moonGroup.add(moonGlow, moon);
scene.add(moonGroup);

function makeSkyWishTexture() {
  const width = 2048;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 168px "SimSun", "Songti SC", "Microsoft YaHei", serif';

  const text = '愿你被爱包围';
  const chars = [...text];
  const spacing = 26;
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total =
    widths.reduce((sum, value) => sum + value, 0) +
    spacing * (chars.length - 1);

  const gradient = ctx.createLinearGradient(0, height * 0.28, 0, height * 0.72);
  gradient.addColorStop(0, 'rgba(255, 252, 240, 0.98)');
  gradient.addColorStop(0.5, 'rgba(255, 232, 184, 0.96)');
  gradient.addColorStop(1, 'rgba(244, 202, 126, 0.9)');
  ctx.fillStyle = gradient;

  const drawText = (blur) => {
    ctx.shadowColor = 'rgba(255, 210, 138, 0.72)';
    ctx.shadowBlur = blur;
    let cursor = (width - total) / 2;
    chars.forEach((char, index) => {
      ctx.fillText(char, cursor + widths[index] / 2, height / 2);
      cursor += widths[index] + spacing;
    });
  };

  drawText(42);
  drawText(14);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const skyWish = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: makeSkyWishTexture(),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
    fog: false,
  }),
);
const skyWishAzimuth = 0.18 + Math.PI + 0.26;
const skyWishElevation = 0.27;
const skyWishRadius = 190;
skyWish.position.set(
  Math.sin(skyWishAzimuth) * Math.cos(skyWishElevation) * skyWishRadius,
  Math.sin(skyWishElevation) * skyWishRadius,
  Math.cos(skyWishAzimuth) * Math.cos(skyWishElevation) * skyWishRadius,
);
skyWish.scale.set(84, 21, 1);
skyWish.renderOrder = 4;
scene.add(skyWish);

const auroraMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.BackSide,
  blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec2 vUv;
    uniform float uTime;
    void main() {
      float x = vUv.x * 6.2831853;
      float wave = sin(x * 2.0 + sin(vUv.y * 7.0 + uTime * 0.05) * 2.2 + uTime * 0.03);
      wave += 0.55 * sin(x * 5.0 - vUv.y * 10.0 - uTime * 0.045);
      wave += 0.3 * sin(x * 9.0 + vUv.y * 16.0 + uTime * 0.02);
      float ribbon = smoothstep(0.35, 0.92, wave * 0.5 + 0.5);
      float band = smoothstep(0.05, 0.28, vUv.y) * (1.0 - smoothstep(0.6, 0.92, vUv.y));
      vec3 teal = vec3(0.13, 0.7, 0.56);
      vec3 violet = vec3(0.35, 0.36, 0.83);
      vec3 color = mix(teal, violet, smoothstep(0.0, 1.0, vUv.y + wave * 0.15));
      float alpha = ribbon * band * 0.18;
      gl_FragColor = vec4(color, alpha);
    }
  `,
});
const aurora = new THREE.Mesh(new THREE.CylinderGeometry(245, 245, 150, 72, 1, true), auroraMaterial);
aurora.position.y = 78;
aurora.renderOrder = -90;
scene.add(aurora);
animated.aurora = auroraMaterial;

/* -------------------------------------------------------------------------- */
/*                                  Mountains                                 */
/* -------------------------------------------------------------------------- */

function createMountain(radius, height, segments, type = 0) {
  const geometry = new THREE.ConeGeometry(radius, height, segments, 5, false);
  const position = geometry.attributes.position;
  const color = new Float32Array(position.count * 3);
  const cLow = new THREE.Color(type === 0 ? 0x162d3b : type === 1 ? 0x1b3543 : 0x213f4e);
  const cMid = new THREE.Color(type === 0 ? 0x314d5b : type === 1 ? 0x3d5b68 : 0x496a76);
  const cSnow = new THREE.Color(0xeff8fb);
  const cSnowBlue = new THREE.Color(0xb4d2e1);

  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    const yn = (y + height / 2) / height;
    const x = position.getX(i);
    const z = position.getZ(i);
    const angle = Math.atan2(z, x);
    const radial = 1 + Math.sin(angle * 5 + radius) * 0.055 + Math.sin(angle * 11 + height) * 0.035;
    position.setX(i, x * radial);
    position.setZ(i, z * radial);
    if (yn < 0.06) position.setY(i, y + Math.sin(angle * 7 + radius) * 0.42);

    const rockMix = smoothstep(0.1, 0.68, yn);
    const tmp = cLow.clone().lerp(cMid, rockMix);
    const snowLine = 0.43 + Math.sin(angle * 4 + radius) * 0.05;
    const snow = smoothstep(snowLine, snowLine + 0.1, yn);
    tmp.lerp(rand() > 0.45 ? cSnow : cSnowBlue, snow * 0.98);
    color[i * 3] = tmp.r;
    color[i * 3 + 1] = tmp.g;
    color[i * 3 + 2] = tmp.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

function makeRidgeField(count) {
  const peaks = [];
  for (let i = 0; i < count; i += 1) {
    peaks.push({
      center: rand() * Math.PI * 2,
      width: range(0.042, 0.165),
      height: range(0.36, 1),
    });
  }
  return (theta) => {
    let value = 0;
    for (const peak of peaks) {
      const delta = Math.atan2(Math.sin(theta - peak.center), Math.cos(theta - peak.center));
      value += peak.height * Math.exp(-(delta * delta) / (2 * peak.width * peak.width));
    }
    return value;
  };
}

// A continuous noisy heightfield ring reads as a real mountain range from every angle.
function createMountainRing({
  innerRadius,
  outerRadius,
  heightScale,
  baseY = 0,
  segments = 512,
  rings = 54,
  seed = 0,
  rockColor = 0x1b2a34,
  forestColor = 0x12251e,
  snowAmount = 1,
}) {
  const fieldA = makeRidgeField(isMobile ? 9 : 13);
  const fieldB = makeRidgeField(isMobile ? 14 : 22);
  const vertices = [];
  const indices = [];
  const colors = [];

  for (let r = 0; r <= rings; r += 1) {
    const u = r / rings;
    const radius = lerp(innerRadius, outerRadius, u);
    const shape =
      smoothstep(0, 0.16, u) *
      (1 - smoothstep(0.68, 1, u)) *
      (0.82 + 0.18 * Math.sin(u * Math.PI));
    for (let a = 0; a <= segments; a += 1) {
      const theta = (a / segments) * Math.PI * 2;
      const ridgeA = fieldA(theta);
      const ridgeB = fieldB(theta + seed);
      const detail =
        Math.sin(theta * 19 + u * 8 + seed) * 0.5 +
        Math.sin(theta * 41 - u * 15 + seed * 2.1) * 0.27 +
        Math.sin(theta * 83 + u * 31 + seed * 0.7) * 0.13;
      const height =
        baseY +
        shape *
          (heightScale * (0.34 + ridgeA * 0.78 + ridgeB * 0.22) + detail * heightScale * 0.16);
      const x = Math.sin(theta) * radius;
      const z = Math.cos(theta) * radius;
      vertices.push(x, height, z);
    }
  }

  const row = segments + 1;
  for (let r = 0; r < rings; r += 1) {
    for (let a = 0; a < segments; a += 1) {
      const i0 = r * row + a;
      const i1 = i0 + 1;
      const i2 = i0 + row;
      const i3 = i2 + 1;
      indices.push(i0, i2, i1, i1, i2, i3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const normals = geometry.attributes.normal;
  const rock = new THREE.Color(rockColor);
  const forest = new THREE.Color(forestColor);
  const snow = new THREE.Color(0xddeef4);
  const snowBlue = new THREE.Color(0xa9c9d9);
  const position = geometry.attributes.position;

  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    const x = position.getX(i);
    const z = position.getZ(i);
    const yNorm = clamp(y / heightScale, 0, 1);
    const slope = clamp(normals.getY(i), 0, 1);
    const grain =
      Math.sin(x * 0.31 + z * 0.17 + seed) * 0.5 + Math.sin(x * 0.09 - z * 0.23 + seed * 2) * 0.5;
    const snowMask =
      smoothstep(0.28, 0.66, yNorm) * smoothstep(0.14, 0.6, slope) * snowAmount +
      smoothstep(0.66, 0.92, yNorm) * 0.34 +
      grain * 0.055;
    const forestMask =
      (1 - smoothstep(0.05, 0.29, yNorm + grain * 0.045)) * smoothstep(0.4, 0.9, slope);

    const color = rock.clone().lerp(forest, forestMask * 0.72);
    color.lerp(grain > 0.22 ? snow : snowBlue, clamp(snowMask, 0, 0.97));
    const shade = 0.83 + (grain * 0.5 + 0.5) * 0.2;
    color.multiplyScalar(shade);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.93,
    metalness: 0.015,
    flatShading: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

const mountainLayers = [
  {
    innerRadius: 72,
    outerRadius: 116,
    heightScale: isMobile ? 20 : 26,
    baseY: -1.2,
    rings: isMobile ? 34 : 48,
    seed: 2.6,
    rockColor: 0x1d2e37,
    forestColor: 0x11261f,
    snowAmount: 0.78,
  },
  {
    innerRadius: 108,
    outerRadius: 178,
    heightScale: isMobile ? 30 : 41,
    baseY: -2.5,
    rings: isMobile ? 38 : 52,
    seed: 8.4,
    rockColor: 0x223743,
    forestColor: 0x152a23,
    snowAmount: 0.92,
  },
  {
    innerRadius: 154,
    outerRadius: 286,
    heightScale: isMobile ? 38 : 56,
    baseY: -4,
    rings: isMobile ? 38 : 52,
    seed: 15.1,
    rockColor: 0x314b5a,
    forestColor: 0x1d302d,
    snowAmount: 1,
  },
];

for (const layer of mountainLayers) {
  const mountain = createMountainRing({
    ...layer,
    segments: isMobile ? 300 : 512,
  });
  world.add(mountain);
}

/* -------------------------------------------------------------------------- */
/*                                 Frozen lake                                */
/* -------------------------------------------------------------------------- */

const lakeMaterial = new THREE.MeshPhysicalMaterial({
  map: iceTexture,
  color: 0x7798a7,
  roughness: 0.27,
  metalness: 0.16,
  clearcoat: 0.92,
  clearcoatRoughness: 0.18,
  envMapIntensity: 0.35,
});
const lake = new THREE.Mesh(new THREE.CircleGeometry(175, 128), lakeMaterial);
lake.rotation.x = -Math.PI / 2;
lake.position.y = -0.04;
lake.receiveShadow = true;
world.add(lake);

const lakeShadow = new THREE.Mesh(
  new THREE.CircleGeometry(175, 96),
  new THREE.MeshBasicMaterial({ color: 0x040d15, transparent: true, opacity: 0.24, depthWrite: false }),
);
lakeShadow.rotation.x = -Math.PI / 2;
lakeShadow.position.y = -0.14;
world.add(lakeShadow);

// Thin fractures catching the moonlight.
const crackMaterial = new THREE.LineBasicMaterial({
  color: 0xa7d6e8,
  transparent: true,
  opacity: 0.2,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const crackRoot = new THREE.Group();
for (let i = 0; i < 18; i += 1) {
  const angle = rand() * Math.PI * 2;
  const length = range(12, 55);
  const start = range(8, 18);
  const points = [];
  let a = angle;
  for (let j = 0; j < 8; j += 1) {
    const radius = start + (length * j) / 7;
    a += range(-0.04, 0.04);
    points.push(new THREE.Vector3(Math.sin(a) * radius, 0.012, Math.cos(a) * radius));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const line = new THREE.Line(geometry, crackMaterial);
  crackRoot.add(line);

  if (i % 3 === 0) {
    const branchAngle = angle + range(-0.8, 0.8);
    const branchStart = range(start + 5, length * 0.65);
    const branchPoints = [];
    for (let j = 0; j < 4; j += 1) {
      const radius = branchStart + j * range(2, 4.5);
      branchPoints.push(
        new THREE.Vector3(Math.sin(branchAngle) * radius, 0.013, Math.cos(branchAngle) * radius),
      );
    }
    crackRoot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(branchPoints), crackMaterial));
  }
}
world.add(crackRoot);

function makeSnowPatch(x, z, size, seed = 1) {
  const shape = new THREE.Shape();
  const points = 18;
  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2;
    const wobble =
      0.82 +
      Math.sin(angle * 3 + seed) * 0.08 +
      Math.sin(angle * 7 + seed * 2.1) * 0.06 +
      Math.sin(angle * 11 + seed * 0.7) * 0.04;
    const radius = size * wobble;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius * range(0.48, 0.7);
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape, 3);
  const material = new THREE.MeshStandardMaterial({
    color: rand() > 0.4 ? 0xdcebf1 : 0xc9dee8,
    roughness: 0.95,
    metalness: 0,
    transparent: true,
    opacity: range(0.64, 0.94),
    depthWrite: false,
  });
  const patch = new THREE.Mesh(geometry, material);
  patch.rotation.x = -Math.PI / 2;
  patch.rotation.z = rand() * Math.PI;
  patch.position.set(x, 0.009 + rand() * 0.008, z);
  patch.receiveShadow = true;
  return patch;
}

for (let i = 0; i < (isMobile ? 28 : 46); i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = range(9.5, 48);
  const patch = makeSnowPatch(
    Math.sin(angle) * radius,
    Math.cos(angle) * radius,
    range(0.8, 5.6),
    i + 0.7,
  );
  world.add(patch);
}

// A warm pool of reflected tree light on the ice.
const iceGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 38),
  new THREE.MeshBasicMaterial({
    map: glowTexture,
    color: 0xffb765,
    transparent: true,
    opacity: 0.1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
);
iceGlow.rotation.x = -Math.PI / 2;
iceGlow.position.set(0, 0.018, 8);
world.add(iceGlow);
animated.iceGlow = iceGlow;

/* -------------------------------------------------------------------------- */
/*                                   Island                                   */
/* -------------------------------------------------------------------------- */

const island = new THREE.Group();
world.add(island);

const rockMaterial = new THREE.MeshStandardMaterial({
  color: 0x18252d,
  roughness: 0.94,
  metalness: 0.02,
  flatShading: true,
});
const islandBase = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 7.7, 1.6, 48, 3), rockMaterial);
islandBase.position.y = -0.03;
islandBase.castShadow = true;
islandBase.receiveShadow = true;
island.add(islandBase);

const snowGroundMaterial = new THREE.MeshStandardMaterial({
  color: 0xe3edf2,
  roughness: 0.94,
  metalness: 0,
});
const islandSnow = new THREE.Mesh(new THREE.CylinderGeometry(8.48, 8.7, 0.34, 48, 3), snowGroundMaterial);
islandSnow.position.y = 0.79;
islandSnow.castShadow = true;
islandSnow.receiveShadow = true;
island.add(islandSnow);

for (let i = 0; i < 20; i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = range(6.9, 8.7);
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(range(0.25, 0.8), 0),
    new THREE.MeshStandardMaterial({
      color: rand() > 0.5 ? 0x26353d : 0x1c2d35,
      roughness: 0.98,
      flatShading: true,
    }),
  );
  rock.position.set(Math.sin(angle) * radius, range(0.45, 0.85), Math.cos(angle) * radius);
  rock.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
  rock.scale.y = range(0.45, 1.1);
  rock.castShadow = true;
  rock.receiveShadow = true;
  island.add(rock);
}

for (let i = 0; i < 19; i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = range(1.8, 7.9);
  const drift = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), snowGroundMaterial);
  drift.scale.set(range(0.45, 1.5), range(0.08, 0.18), range(0.32, 0.9));
  drift.position.set(Math.sin(angle) * radius, 0.97, Math.cos(angle) * radius);
  drift.rotation.y = rand() * Math.PI;
  drift.receiveShadow = true;
  island.add(drift);
}

/* -------------------------------------------------------------------------- */
/*                                   Tree                                     */
/* -------------------------------------------------------------------------- */

const interactives = [];
const treeGroup = new THREE.Group();
treeGroup.position.y = 0.94;
world.add(treeGroup);
const proceduralTreeVisuals = new THREE.Group();
proceduralTreeVisuals.name = 'ProceduralTreeFallback';
treeGroup.add(proceduralTreeVisuals);
const externalTreeGroup = new THREE.Group();
externalTreeGroup.name = 'BlenderTree';
treeGroup.add(externalTreeGroup);

function registerInteractive(root, entry) {
  entry.root = root;
  entry.baseScale = root.scale.clone();
  entry.basePosition = root.position.clone();
  root.userData.entry = entry;
  interactives.push(entry);
  return entry;
}

const trunkMaterial = new THREE.MeshStandardMaterial({
  color: 0x3d2818,
  roughness: 0.98,
  metalness: 0,
});
const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.86, 4.6, 14, 4), trunkMaterial);
trunk.position.y = 2.25;
trunk.castShadow = true;
trunk.receiveShadow = true;
proceduralTreeVisuals.add(trunk);

for (let i = 0; i < 9; i += 1) {
  const branchRoot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.24, range(1.2, 2.2), 5),
    trunkMaterial,
  );
  const angle = (i / 9) * Math.PI * 2 + range(-0.2, 0.2);
  branchRoot.position.set(Math.sin(angle) * 0.6, range(0.25, 0.9), Math.cos(angle) * 0.6);
  branchRoot.rotation.z = Math.cos(angle) * 0.8;
  branchRoot.rotation.x = Math.sin(angle) * 0.8;
  branchRoot.castShadow = true;
  proceduralTreeVisuals.add(branchRoot);
}

const foliageMaterials = [
  new THREE.MeshStandardMaterial({ color: 0x1a4a36, roughness: 0.94, metalness: 0, flatShading: true, emissive: 0x061b12, emissiveIntensity: 0.55 }),
  new THREE.MeshStandardMaterial({ color: 0x205941, roughness: 0.93, metalness: 0, flatShading: true, emissive: 0x071f15, emissiveIntensity: 0.52 }),
  new THREE.MeshStandardMaterial({ color: 0x26664b, roughness: 0.92, metalness: 0, flatShading: true, emissive: 0x082417, emissiveIntensity: 0.5 }),
  new THREE.MeshStandardMaterial({ color: 0x2b7354, roughness: 0.9, metalness: 0, flatShading: true, emissive: 0x092819, emissiveIntensity: 0.48 }),
];

const tierCount = 11;
const treeTiers = [];
for (let i = 0; i < tierCount; i += 1) {
  const t = i / (tierCount - 1);
  const baseY = 2.55 + t * 19.1;
  const radius = 7.35 * Math.pow(1 - t, 0.83) + 0.28;
  const height = 4.2 - t * 1.35;
  const geometry = new THREE.ConeGeometry(radius, height, 24, 5, false);
  const position = geometry.attributes.position;
  for (let v = 0; v < position.count; v += 1) {
    const x = position.getX(v);
    const y = position.getY(v);
    const z = position.getZ(v);
    const angle = Math.atan2(z, x);
    const yn = (y + height / 2) / height;
    const fringe = yn < 0.26 ? 1 + Math.sin(angle * 11 + i * 2.4) * 0.16 + Math.sin(angle * 23 + i) * 0.07 : 1;
    const radial =
      1 +
      Math.sin(angle * 7 + i * 1.9) * 0.075 * (1 - yn * 0.35) +
      Math.sin(angle * 13 + i * 0.8) * 0.035;
    position.setX(v, x * radial);
    position.setZ(v, z * radial);
    if (yn < 0.26) {
      position.setX(v, x * radial * fringe);
      position.setZ(v, z * radial * fringe);
      position.setY(v, y + Math.sin(angle * 9 + i) * 0.2 - (fringe - 1) * 0.45);
    }
  }
  geometry.computeVertexNormals();
  const tier = new THREE.Mesh(geometry, foliageMaterials[i % foliageMaterials.length]);
  tier.position.y = baseY + height / 2;
  tier.rotation.y = rand() * Math.PI;
  tier.castShadow = true;
  tier.receiveShadow = true;
  proceduralTreeVisuals.add(tier);
  treeTiers.push({ y: baseY, height, radius, mesh: tier });
}

function treeRadiusAt(localY) {
  const t = clamp((localY - 2.6) / 19.2, 0, 1);
  return 7.35 * Math.pow(1 - t, 0.83) + 0.28;
}

// Instanced silhouetted branch tips make the cone tiers feel like fir boughs.
const sprigGeometry = new THREE.ConeGeometry(0.19, 1.15, 3, 1, false);
sprigGeometry.translate(0, 0.52, 0);
const sprigMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.93,
  metalness: 0,
  flatShading: true,
  emissive: 0x04160f,
  emissiveIntensity: 0.6,
});
const sprigCount = isMobile ? 240 : 390;
const sprigs = new THREE.InstancedMesh(sprigGeometry, sprigMaterial, sprigCount);
sprigs.castShadow = true;
const dummy = new THREE.Object3D();
const sprigColors = [0x1b4e37, 0x215b40, 0x286a4a, 0x2f7853, 0x34815a];
for (let i = 0; i < sprigCount; i += 1) {
  const y = range(3.2, 22.5);
  const angle = rand() * Math.PI * 2;
  const radius = treeRadiusAt(y) * range(0.86, 1.02);
  const outward = new THREE.Vector3(Math.sin(angle), range(-0.38, -0.08), Math.cos(angle)).normalize();
  dummy.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
  dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outward);
  const s = range(0.75, 1.6) * (1 - (y / 26) * 0.3);
  dummy.scale.set(range(0.85, 1.9), s, range(0.85, 1.75));
  dummy.updateMatrix();
  sprigs.setMatrixAt(i, dummy.matrix);
  sprigs.setColorAt(i, new THREE.Color(sprigColors[Math.floor(rand() * sprigColors.length)]));
}
sprigs.instanceMatrix.needsUpdate = true;
if (sprigs.instanceColor) sprigs.instanceColor.needsUpdate = true;
proceduralTreeVisuals.add(sprigs);

// Soft snow resting on the outer branches.
const snowClumpGeometry = new THREE.SphereGeometry(1, 7, 5);
const snowClumpMaterial = new THREE.MeshStandardMaterial({
  color: 0xf3fbff,
  roughness: 0.85,
  metalness: 0,
  emissive: 0x1a2c36,
  emissiveIntensity: 0.18,
});
const snowClumpCount = isMobile ? 80 : 126;
const snowClumps = new THREE.InstancedMesh(snowClumpGeometry, snowClumpMaterial, snowClumpCount);
snowClumps.castShadow = true;
const snowPalette = [0xffffff, 0xf1fafe, 0xe0f0f7];
for (let i = 0; i < snowClumpCount; i += 1) {
  const y = range(3.4, 22.8);
  const angle = rand() * Math.PI * 2;
  const radius = treeRadiusAt(y) * range(0.92, 1.03);
  dummy.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
  dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
  const s = range(0.06, 0.21);
  dummy.scale.set(s * range(1, 2.1), s * 0.45, s * range(1, 1.6));
  dummy.updateMatrix();
  snowClumps.setMatrixAt(i, dummy.matrix);
  snowClumps.setColorAt(i, new THREE.Color(snowPalette[Math.floor(rand() * snowPalette.length)]));
}
snowClumps.instanceMatrix.needsUpdate = true;
if (snowClumps.instanceColor) snowClumps.instanceColor.needsUpdate = true;
proceduralTreeVisuals.add(snowClumps);

// A golden ribbon spiralling around the fir.
const garlandPoints = [];
const garlandTurns = 7.5;
for (let i = 0; i <= 210; i += 1) {
  const t = i / 210;
  const y = 3.35 + t * 19.1;
  const angle = t * Math.PI * 2 * garlandTurns + 0.3;
  const radius = treeRadiusAt(y) * 1.02 + 0.05;
  garlandPoints.push(new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius));
}
const garlandCurve = new THREE.CatmullRomCurve3(garlandPoints);
const garland = new THREE.Mesh(
  new THREE.TubeGeometry(garlandCurve, 520, 0.035, 5, false),
  new THREE.MeshStandardMaterial({
    color: 0xd8aa66,
    roughness: 0.28,
    metalness: 0.82,
    emissive: 0x5f3a12,
    emissiveIntensity: 0.35,
  }),
);
garland.castShadow = true;
treeGroup.add(garland);

// Hundreds of tiny bulbs with real HDR colour for the bloom pass.
const bulbGeometry = new THREE.SphereGeometry(0.092, 6, 5);
const bulbMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
const bulbCount = isMobile ? 230 : 340;
const bulbs = new THREE.InstancedMesh(bulbGeometry, bulbMaterial, bulbCount);
const bulbPalette = [0xffe4a9, 0xffc46f, 0xfff1ca, 0xff8e7a, 0x9fd6ff, 0xffb4d0];
for (let i = 0; i < bulbCount; i += 1) {
  const t = i / bulbCount;
  const y = 3.15 + t * 19.55;
  const angle = t * Math.PI * 2 * 8.2 + 1.1 + Math.sin(t * 41) * 0.08;
  const radius = treeRadiusAt(y) * 1.035 + 0.085;
  dummy.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
  dummy.rotation.set(0, 0, 0);
  const s = range(0.72, 1.45);
  dummy.scale.setScalar(s);
  dummy.updateMatrix();
  bulbs.setMatrixAt(i, dummy.matrix);
  bulbs.setColorAt(i, new THREE.Color(bulbPalette[Math.floor(rand() * bulbPalette.length)]));
}
bulbs.instanceMatrix.needsUpdate = true;
if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
treeGroup.add(bulbs);

for (let i = 0; i < 32; i += 1) {
  const t = rand();
  const y = 3.8 + t * 18.2;
  const angle = t * Math.PI * 2 * 8.2 + 1.1;
  const radius = treeRadiusAt(y) * 1.04;
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: bulbPalette[i % bulbPalette.length],
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
  halo.scale.setScalar(range(0.55, 1.1));
  treeGroup.add(halo);
}

// A small dusting of snow at the foot of the tree.
for (let i = 0; i < 13; i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = range(0.7, 4.1);
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), snowGroundMaterial);
  mound.scale.set(range(0.6, 1.7), range(0.1, 0.23), range(0.4, 1.15));
  mound.position.set(Math.sin(angle) * radius, 1.02, Math.cos(angle) * radius);
  mound.receiveShadow = true;
  island.add(mound);
}

/* -------------------------------------------------------------------------- */
/*                                 Ornaments                                  */
/* -------------------------------------------------------------------------- */

const ornamentStories = [
  {
    name: '红宝石球',
    kicker: '第 01 颗 · 来自旧冬夜',
    symbol: '◆',
    color: 0xc72f43,
    text: '愿你被爱包围，也始终保留爱自己的能力。那些没能说出口的温柔，今晚都被雪听见了。',
    sign: '—— 给正在认真生活的人',
  },
  {
    name: '金色玻璃球',
    kicker: '第 02 颗 · 灯光之下',
    symbol: '✦',
    color: 0xd9a74f,
    text: '当金色的光在树梢亮起，请相信，总有一盏灯在等你回家，总有一个人把你的名字念得很轻。',
    sign: '—— 给仍相信奇迹的人',
  },
  {
    name: '珍珠雪球',
    kicker: '第 03 颗 · 湖心的回声',
    symbol: '○',
    color: 0xcfdce4,
    text: '雪落下来的时候，世界会突然变得很安静。愿你也有一小块不被打扰的地方，用来安放自己。',
    sign: '—— 今夜，慢一点也没关系',
  },
  {
    name: '胡桃棕球',
    kicker: '第 04 颗 · 森林的礼物',
    symbol: '❋',
    color: 0x8d5a34,
    text: '所有漫长的等待，都会在某个冬天长出答案。别急着抵达，你走过的每一步都算数。',
    sign: '—— 来自北方森林',
  },
  {
    name: '蓝晶球',
    kicker: '第 05 颗 · 冰层之下',
    symbol: '◇',
    color: 0x4d9fc7,
    text: '愿你的心像这片冰湖：表面平静，底下仍有流动的光。即使最冷的日子里，也不要忘记发光。',
    sign: '—— 给温柔的坚持',
  },
  {
    name: '象牙白球',
    kicker: '第 06 颗 · 雪线之上',
    symbol: '✧',
    color: 0xe1d2bb,
    text: '愿你走很远的路，也记得回家的方向。世界那么大，总有一扇窗为你留着暖黄的光。',
    sign: '—— 给远行的人',
  },
  {
    name: '雾蓝雪球',
    kicker: '第 07 颗 · 不会重复的雪',
    symbol: '❄',
    color: 0xa8d8ec,
    text: '没有两片雪是相同的，就像没有第二个你。你无需成为别人眼里的完美，只要成为自己的光。',
    sign: '—— 给独一无二的你',
  },
  {
    name: '奶油白球',
    kicker: '第 08 颗 · 甜一点',
    symbol: '⌁',
    color: 0xe7e0d2,
    text: '生活偶尔苦涩，所以更需要一点甜。愿有人记得你喜欢的口味，也愿你有能力给自己买一颗糖。',
    sign: '—— 给今天辛苦的你',
  },
  {
    name: '银灰月球',
    kicker: '第 09 颗 · 抬头就能看见',
    symbol: '☾',
    color: 0xc9d8e8,
    text: '如果今晚睡不着，就看看月亮。它也在看着你，替所有远方的人，说一句晚安。',
    sign: '—— GOOD NIGHT',
  },
  {
    name: '赤陶红球',
    kicker: '第 10 颗 · 写给明年',
    symbol: '✉',
    color: 0xb94a44,
    text: '把想说的话系在这颗红球上吧。等春天冰面融化的时候，它们会顺着湖水，漂到该去的地方。',
    sign: '—— 给未来的自己',
  },
];

const ornamentPositions = [
  [5.0, 0.18, 0.48],
  [7.0, -0.42, 0.84],
  [9.1, 0.52, 0.72],
  [11.1, -0.18, 0.92],
  [13.0, 0.82, 0.78],
  [14.9, -0.56, 0.68],
  [16.7, 0.28, 0.66],
  [18.4, -0.88, 0.58],
  [20.1, 0.56, 0.5],
  [21.7, -0.26, 0.46],
];

function makeWishCardTexture() {
  const width = 256;
  const height = 336;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, '#b8172f');
  background.addColorStop(1, '#780a1d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255,214,138,.92)';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, width - 24, height - 24);
  ctx.strokeStyle = 'rgba(255,214,138,.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(27, 27, width - 54, height - 54);

  ctx.save();
  ctx.translate(width / 2, 104);
  ctx.strokeStyle = 'rgba(255,232,178,.92)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 6; i += 1) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -40);
    ctx.moveTo(0, -24);
    ctx.lineTo(13, -34);
    ctx.moveTo(0, -24);
    ctx.lineTo(-13, -34);
    ctx.stroke();
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,234,184,.96)';
  ctx.font = '600 42px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText('心 愿', width / 2, 214);
  ctx.font = '400 15px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(255,226,170,.6)';
  ctx.fillText('MERRY CHRISTMAS', width / 2, 266);

  ctx.beginPath();
  ctx.arc(width / 2, 26, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#4d0611';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,138,.85)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createOrnament(story, y, angle, index, isWish = false) {
  const radius = treeRadiusAt(y) * (isWish ? 1.17 : 1.12) + (isWish ? 0.58 : 0.35);
  const group = new THREE.Group();
  group.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
  if (isWish) group.rotation.y = angle;

  let size;
  let sphere;
  let material;
  if (isWish) {
    size = 0.62;
    material = new THREE.MeshStandardMaterial({
      map: makeWishCardTexture(),
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.04,
      emissive: 0x6b0d1c,
      emissiveIntensity: 0.42,
    });
    sphere = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.34), material);
    sphere.castShadow = true;
    sphere.rotation.z = -0.04;
    group.add(sphere);

    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.045, 0.012, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0xffcf82, metalness: 0.92, roughness: 0.22 }),
    );
    tie.position.y = size + 0.04;
    group.add(tie);
  } else {
    material = new THREE.MeshStandardMaterial({
      color: story.color,
      metalness: 0.58,
      roughness: 0.24,
      emissive: new THREE.Color(story.color).multiplyScalar(0.18),
      emissiveIntensity: 0.65,
    });
    size = range(0.3, 0.43);
    sphere = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 18), material);
    sphere.castShadow = true;
    group.add(sphere);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0xd9b26d, metalness: 0.9, roughness: 0.22 }),
    );
    cap.position.y = size + 0.04;
    group.add(cap);
  }

  const threadLength = isWish ? 0.34 : 0.38;
  const thread = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, threadLength, 4),
    new THREE.MeshBasicMaterial({ color: 0xd9c89f, transparent: true, opacity: 0.45 }),
  );
  thread.position.y = size + 0.05 + threadLength / 2;
  group.add(thread);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: isWish ? 0xffb45c : story.color,
      transparent: true,
      opacity: isWish ? 0.56 : 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.scale.setScalar(isWish ? 2.2 : range(1.2, 1.65));
  halo.position.z = 0.04;
  group.add(halo);

  const entry = {
    kind: isWish ? 'wish' : 'ornament',
    index,
    title: story.name,
    kicker: story.kicker,
    symbol: story.symbol,
    text: story.text,
    sign: story.sign,
    ornament: { halo, sphere, material, phase: rand() * Math.PI * 2, size },
    interactRadius: isWish ? 0.85 : 0.65,
  };
  registerInteractive(group, entry);
  if (!isWish) treeGroup.add(group);
  animated.ornaments.push(entry);
  return { group, entry };
}

ornamentStories.forEach((story, i) => {
  const [y, angle] = ornamentPositions[i];
  createOrnament(story, y, angle, i);
});

/* -------------------------------------------------------------------------- */
/*                                 Tree topper                                */
/* -------------------------------------------------------------------------- */

const starShape = new THREE.Shape();
for (let i = 0; i < 10; i += 1) {
  const angle = Math.PI / 2 + (i * Math.PI) / 5;
  const radius = i % 2 === 0 ? 1.05 : 0.44;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;
  if (i === 0) starShape.moveTo(x, y);
  else starShape.lineTo(x, y);
}
starShape.closePath();
const topperGroup = new THREE.Group();
topperGroup.position.set(0, 25.4, 0);
const starGeometry = new THREE.ExtrudeGeometry(starShape, {
  depth: 0.18,
  bevelEnabled: true,
  bevelSegments: 2,
  bevelSize: 0.05,
  bevelThickness: 0.05,
});
starGeometry.center();
const starMaterial = new THREE.MeshStandardMaterial({
  color: 0xffdda0,
  metalness: 0.72,
  roughness: 0.16,
  emissive: 0xffb84c,
  emissiveIntensity: 1.5,
  toneMapped: false,
});
const starMesh = new THREE.Mesh(starGeometry, starMaterial);
starMesh.castShadow = true;
topperGroup.add(starMesh);

const topperHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffd48a,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
);
topperHalo.scale.set(3.4, 3.4, 1);
topperHalo.position.z = -0.1;
topperGroup.add(topperHalo);
treeGroup.add(topperGroup);

const starEntry = {
  kind: 'star',
  index: 100,
  title: '树顶星',
  kicker: '今夜最高的愿望',
  symbol: '✦',
  text: '传说当树顶星亮起的时候，所有抬头许愿的人都会被看见。愿你今年的愿望，不用太用力，也能慢慢实现。',
  sign: '—— MERRY CHRISTMAS',
  interactRadius: 1.4,
};
registerInteractive(topperGroup, starEntry);
animated.starTopper = { mesh: starMesh, halo: topperHalo, group: topperGroup };

starLight.position.set(0, 26.3, 0);

/* -------------------------------------------------------------------------- */
/*                          Replaceable Blender tree model                    */
/* -------------------------------------------------------------------------- */

let treeModelReady = false;

function createNeedleMaterial() {
  const material = new THREE.MeshStandardMaterial({
    color: 0x2e6b4b,
    roughness: 0.91,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: 0x195535,
    emissiveIntensity: 0.85,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vTreePos;\nvarying vec3 vTreeNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vTreePos = position;\n  vTreeNormal = normal;',
      );
    shader.fragmentShader =
      'varying vec3 vTreePos;\nvarying vec3 vTreeNormal;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 treeNormal = normalize(vTreeNormal);
        float upward = smoothstep(0.12, 0.84, treeNormal.y);
        float fine = sin(vTreePos.x * 39.0 + vTreePos.z * 31.0) * sin(vTreePos.y * 17.0 + vTreePos.x * 11.0);
        float snowNoise = fine * 0.5 + 0.5;
        float snow = smoothstep(0.52, 0.95, upward * 0.82 + snowNoise * 0.2) * 0.62;
        float tint = 0.8 + (sin(vTreePos.x * 12.0 + vTreePos.z * 9.0 + vTreePos.y * 7.0) * 0.5 + 0.5) * 0.3;
        diffuseColor.rgb *= tint;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.83, 0.86), snow);
        `,
      );
  };
  material.customProgramCacheKey = () => 'frozen-lake-needles-v1';
  return material;
}

const needleMaterial = createNeedleMaterial();
needleMaterial.name = 'NeedleWeb';
const woodMaterial = new THREE.MeshStandardMaterial({
  color: 0x4a2d19,
  roughness: 0.92,
  metalness: 0,
  emissive: 0x180b04,
  emissiveIntensity: 0.45,
});
woodMaterial.name = 'WoodWeb';
const goldMaterial = new THREE.MeshStandardMaterial({
  color: 0xf0c36d,
  roughness: 0.23,
  metalness: 0.82,
  emissive: 0xa75b15,
  emissiveIntensity: 0.92,
});
goldMaterial.name = 'GoldWeb';

function applyTreeMaterials(root) {
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = false;
    object.frustumCulled = true;
    const replaceMaterial = (source) => {
      const name = source?.name || '';
      if (name.includes('Needle') || name.includes('Emission')) return needleMaterial;
      if (name.includes('Wood')) {
        object.visible = true;
        object.scale.x = 0.55;
        object.scale.z = 0.55;
        return woodMaterial;
      }
      if (name.includes('Gold') || name.includes('Star')) {
        object.visible = false;
        return goldMaterial;
      }
      return woodMaterial;
    };
    if (Array.isArray(object.material)) {
      object.material = object.material.map(replaceMaterial);
    } else {
      object.material = replaceMaterial(object.material);
    }
  });
}

function makeFirSprigTexture() {
  const width = 256;
  const height = 512;
  const canvasTexture = document.createElement('canvas');
  canvasTexture.width = width;
  canvasTexture.height = height;
  const ctx = canvasTexture.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  const stem = ctx.createLinearGradient(0, height, 0, 0);
  stem.addColorStop(0, 'rgba(40,48,31,.98)');
  stem.addColorStop(1, 'rgba(74,92,57,.86)');
  ctx.strokeStyle = stem;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(width / 2, height - 12);
  ctx.bezierCurveTo(width / 2 - 5, height * 0.7, width / 2 + 4, height * 0.4, width / 2, 22);
  ctx.stroke();

  const needleColors = ['#173f2d', '#1d4a34', '#245a3e', '#2a6748', '#347653', '#3f815d'];
  ctx.globalAlpha = 0.22;
  const silhouette = ctx.createLinearGradient(width / 2, height, width / 2, 30);
  silhouette.addColorStop(0, '#153828');
  silhouette.addColorStop(0.7, '#24543a');
  silhouette.addColorStop(1, '#356c4b');
  ctx.fillStyle = silhouette;
  ctx.beginPath();
  ctx.moveTo(width / 2, height - 8);
  ctx.quadraticCurveTo(width * 0.16, height * 0.62, width * 0.43, 50);
  ctx.quadraticCurveTo(width / 2, 18, width * 0.57, 50);
  ctx.quadraticCurveTo(width * 0.84, height * 0.62, width / 2, height - 8);
  ctx.fill();
  ctx.globalAlpha = 1;

  for (let i = 0; i < 72; i += 1) {
    const t = i / 72;
    const y = height - 28 - t * (height - 88);
    const stemX = width / 2 + Math.sin(t * 7.4) * 4;
    const length = (0.32 + Math.sin(t * Math.PI) * 0.68) * range(52, 112);
    const droop = range(10, 30);
    for (const side of [-1, 1]) {
      const tipX = stemX + side * length;
      const tipY = y - droop * range(0.2, 0.75);
      ctx.strokeStyle = needleColors[Math.floor(rand() * needleColors.length)];
      ctx.globalAlpha = range(0.82, 1);
      ctx.lineWidth = range(2.2, 5.2);
      ctx.beginPath();
      ctx.moveTo(stemX, y);
      ctx.quadraticCurveTo(stemX + side * length * 0.55, y - droop * 0.15, tipX, tipY);
      ctx.stroke();
      if (i % 7 === 0) {
        ctx.strokeStyle = 'rgba(232,244,247,.9)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tipX - side * 8, tipY + 1);
        ctx.lineTo(tipX, tipY - 2);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvasTexture);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

const firSprigTexture = makeFirSprigTexture();

function createFoliageLayer({
  count,
  name,
  radiusMin,
  radiusMax,
  widthMin,
  widthMax,
  heightMin,
  heightMax,
  palette,
  emissive = 0x0a2a18,
  emissiveIntensity = 0.95,
  castShadow = true,
}) {
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.translate(0, 0.5, 0);
  const crossPlane = plane.clone();
  crossPlane.rotateY(Math.PI / 2);
  const geometry = mergeGeometries([plane, crossPlane], false);
  const material = new THREE.MeshStandardMaterial({
    map: firSprigTexture,
    color: 0xffffff,
    alphaTest: 0.32,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.89,
    metalness: 0,
    emissive,
    emissiveIntensity,
  });
  material.name = name;
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3();

  for (let i = 0; i < count; i += 1) {
    const y = range(3.3, 23.1);
    const angle = rand() * Math.PI * 2;
    const radius = treeRadiusAt(y) * range(radiusMin, radiusMax);
    direction
      .set(Math.sin(angle), range(-0.32, -0.04), Math.cos(angle))
      .normalize();
    quaternion.setFromUnitVectors(up, direction);
    quaternion.multiply(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
    );
    position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
    const heightScale = range(heightMin, heightMax) * (1 - (y / 26) * 0.14);
    scale.set(range(widthMin, widthMax), heightScale, 1);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, new THREE.Color(palette[Math.floor(rand() * palette.length)]));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function createSnowDust() {
  const count = isMobile ? 110 : 180;
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const material = new THREE.MeshStandardMaterial({
    color: 0xf1fbff,
    roughness: 0.9,
    metalness: 0,
    emissive: 0x223039,
    emissiveIntensity: 0.2,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const palette = [0xffffff, 0xe4f3f8, 0xd3e7f0];
  for (let i = 0; i < count; i += 1) {
    const y = range(3.6, 22.6);
    const angle = rand() * Math.PI * 2;
    const radius = treeRadiusAt(y) * range(0.9, 1.03);
    position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
    rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    quaternion.setFromEuler(rotation);
    const size = range(0.06, 0.18);
    scale.set(size * range(1, 2.2), size * 0.52, size * range(1, 1.6));
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, new THREE.Color(palette[Math.floor(rand() * palette.length)]));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function createCentralTrunk() {
  const height = 21.6;
  const geometry = new THREE.CylinderGeometry(0.1, 0.56, height, 12, 12, true);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    const yn = (y + height / 2) / height;
    position.setX(i, position.getX(i) + Math.sin(yn * 8.5) * 0.06);
    position.setZ(i, position.getZ(i) + Math.cos(yn * 6.8) * 0.05);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    color: 0x412715,
    roughness: 0.96,
    metalness: 0,
    emissive: 0x140a03,
    emissiveIntensity: 0.38,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'CentralTrunk';
  mesh.position.y = height / 2 + 0.55;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function installTreeModel(gltf) {
  const model = gltf.scene;
  model.scale.set(8.85, 7.35, 8.85);
  model.position.set(0, 0.02, 0);
  applyTreeMaterials(model);
  externalTreeGroup.add(model);
  const depthFoliage = createFoliageLayer({
    count: isMobile ? 1500 : 3000,
    name: 'DepthFoliage',
    radiusMin: 0.24,
    radiusMax: 0.9,
    widthMin: 0.48,
    widthMax: 1.05,
    heightMin: 0.6,
    heightMax: 1.35,
    palette: [0x102f20, 0x163c29, 0x1b4831, 0x20533a, 0x123422],
    emissive: 0x06160d,
    emissiveIntensity: 0.45,
    castShadow: false,
  });
  treeGroup.add(depthFoliage);
  const foliageFill = createFoliageLayer({
    count: isMobile ? 2600 : 4800,
    name: 'FoliageFill',
    radiusMin: 0.76,
    radiusMax: 1.04,
    widthMin: 0.62,
    widthMax: 1.3,
    heightMin: 0.9,
    heightMax: 1.9,
    palette: [0x24543a, 0x2a6142, 0x306d4a, 0x377a53, 0x3d815a, 0x1e4933],
  });
  treeGroup.add(foliageFill);
  const snowDust = createSnowDust();
  treeGroup.add(snowDust);
  treeGroup.add(trunk);
  trunk.visible = true;
  treeGroup.add(createCentralTrunk());
  proceduralTreeVisuals.visible = false;
  if (animated.starTopper) {
    animated.starTopper.mesh.visible = true;
    animated.starTopper.group.position.y = 24.55;
  }
  starLight.position.y = 25.2;
  treeModelReady = true;
}

const treeLoadPromise = new Promise((resolve) => {
  const standalone = import.meta.env.MODE === 'single';
  const highDetail = !isMobile && !standalone;
  const loader = new GLTFLoader();
  if (!standalone) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    loader.setDRACOLoader(dracoLoader);
  }

  const primaryUrl = standalone
    ? portableTreeUrl
    : `${import.meta.env.BASE_URL}models/${
        highDetail ? 'christmas-tree.glb' : 'christmas-tree-mobile.glb'
      }`;

  loader.load(
    primaryUrl,
    (gltf) => {
      installTreeModel(gltf);
      resolve(true);
    },
    undefined,
    (error) => {
      console.warn('Compressed Blender tree failed to load. Trying raw fallback.', error);
      const rawLoader = new GLTFLoader();
      rawLoader.load(
        portableTreeUrl,
        (gltf) => {
          installTreeModel(gltf);
          resolve(true);
        },
        undefined,
        (rawError) => {
          console.warn('Blender tree model failed to load; using procedural fallback.', rawError);
          resolve(false);
        },
      );
    },
  );
});

/* -------------------------------------------------------------------------- */
/*                                   Gifts                                    */
/* -------------------------------------------------------------------------- */

const giftStories = [
  {
    name: '给未来的信',
    kicker: '树脚 · 第一份礼物',
    symbol: '✉',
    text: '等春天冰面融化的时候，请记得今晚的灯光。你现在担心的很多事情，明年再回头看，都会变成很小的一粒雪。',
    sign: '—— 请放心长大',
  },
  {
    name: '给家人的礼物',
    kicker: '树脚 · 第二份礼物',
    symbol: '⌂',
    text: '愿家里的灯一直亮着，愿每一次推门而入，都有人问你冷不冷。那些没说出口的牵挂，都包在这只盒子里了。',
    sign: '—— 给永远的归处',
  },
  {
    name: '给朋友的礼物',
    kicker: '树脚 · 第三份礼物',
    symbol: '∞',
    text: '谢谢你在很多个普通的日子里，愿意听我讲完那些不重要的小事。新的一年，我们还要一起看很多场雪。',
    sign: '—— 给并肩的人',
  },
  {
    name: '给陌生人的礼物',
    kicker: '树脚 · 第四份礼物',
    symbol: '✧',
    text: '愿你在某个疲惫的晚上，刚好遇见一班不用等的车、一盏为你留的灯，和一个愿意对你笑的人。',
    sign: '—— 来自一个陌生人',
  },
  {
    name: '给坚持的礼物',
    kicker: '树脚 · 第五份礼物',
    symbol: '△',
    text: '你已经走了很远。那些无人看见的努力不会消失，它们只是暂时埋在雪下，等一个合适的清晨发芽。',
    sign: '—— 再走一步就好',
  },
  {
    name: '给爱的礼物',
    kicker: '树脚 · 第六份礼物',
    symbol: '♡',
    text: '爱不是盛大的证明，是有人记得你怕冷，记得你喜欢的歌，记得在下雪的时候给你发一句“外面下雪了”。',
    sign: '—— 给心里有光的人',
  },
  {
    name: '给自己的礼物',
    kicker: '树脚 · 最小的礼物',
    symbol: '✦',
    text: '今年也请对自己好一点。允许自己慢，允许自己累，允许自己在没有理由的时候，也值得被温柔对待。',
    sign: '—— 给亲爱的自己',
  },
  {
    name: '给梦想的礼物',
    kicker: '树脚 · 最高的盒子',
    symbol: '☆',
    text: '梦想不用一次就实现。它像树顶的星，远远亮着，你每靠近一点，它就再亮一点。',
    sign: '—— KEEP GOING',
  },
  {
    name: '给重逢的礼物',
    kicker: '树脚 · 湖边的礼物',
    symbol: '◎',
    text: '愿所有走散的人，都能在某个冬天重新遇见。到那时，雪会停，灯会亮，你们还有很多话可以慢慢说。',
    sign: '—— 等到那天',
  },
];

function makeWrappingTexture(base, accent, pattern) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  if (pattern === 'dots') {
    for (let y = 12; y < size; y += 26) {
      for (let x = 12; x < size; x += 26) {
        ctx.beginPath();
        ctx.arc(x + (y % 52 === 12 ? 13 : 0), y, 2.1, 0, Math.PI * 2);
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.3;
        ctx.fill();
      }
    }
  } else if (pattern === 'stars') {
    for (let i = 0; i < 75; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = accent;
      ctx.globalAlpha = range(0.08, 0.26);
      ctx.fillRect(-0.8, -3, 1.6, 6);
      ctx.fillRect(-3, -0.8, 6, 1.6);
      ctx.restore();
    }
  } else if (pattern === 'lines') {
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    for (let x = -size; x < size * 2; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + size, size);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 0.1;
  for (let i = 0; i < 600; i += 1) {
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#000000';
    ctx.fillRect(rand() * size, rand() * size, 1, 1);
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.4, 1.4);
  return texture;
}

const wrapPatterns = ['dots', 'stars', 'lines', 'plain'];

function createBow(ribbonColor) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.55,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const loopGeometry = new THREE.TorusGeometry(0.2, 0.052, 7, 20, Math.PI * 1.55);
  const left = new THREE.Mesh(loopGeometry, material);
  left.position.x = -0.18;
  left.rotation.z = 0.4;
  left.rotation.y = 0.12;
  const right = new THREE.Mesh(loopGeometry, material);
  right.position.x = 0.18;
  right.rotation.z = -0.4;
  right.rotation.y = -0.12;
  right.scale.x = -1;
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), material);
  group.add(left, right, knot);
  return group;
}

const giftConfigs = [
  { x: -5.5, z: 4.35, w: 1.7, h: 0.96, d: 1.42, rot: 0.2, base: '#8e2331', accent: '#d6b47b', ribbon: 0xd8b77a, story: 0, pattern: 'dots' },
  { x: 4.95, z: 4.25, w: 1.28, h: 1.62, d: 1.18, rot: -0.25, base: '#1d4b3c', accent: '#d8cba8', ribbon: 0xd9c8a2, story: 1, pattern: 'stars' },
  { x: -6.25, z: 0.1, w: 1.4, h: 1.05, d: 1.35, rot: -0.1, base: '#2e4b73', accent: '#e0c47e', ribbon: 0xe0c47e, story: 2, pattern: 'lines' },
  { x: 6.15, z: -1.15, w: 1.45, h: 0.82, d: 1.1, rot: 0.55, base: '#e3d9c6', accent: '#9f5d64', ribbon: 0xa45d68, story: 3, pattern: 'dots' },
  { x: -3.25, z: -5.25, w: 1.02, h: 1.38, d: 1.0, rot: -0.4, base: '#6e2a43', accent: '#dab177', ribbon: 0xd7ad70, story: 4, pattern: 'plain' },
  { x: 2.95, z: -5.65, w: 1.32, h: 0.78, d: 1.24, rot: 0.15, base: '#a0343f', accent: '#f0dfc2', ribbon: 0xe8d9bb, story: 5, pattern: 'stars' },
  { x: -7.1, z: 5.55, w: 0.92, h: 0.78, d: 0.88, rot: 0.6, base: '#c9a765', accent: '#f4e6c8', ribbon: 0xf1e1c3, story: 6, pattern: 'plain' },
  { x: 7.15, z: 2.75, w: 0.96, h: 1.85, d: 0.9, rot: -0.5, base: '#3a5237', accent: '#d3bd8c', ribbon: 0xd8c18b, story: 7, pattern: 'lines' },
  { x: 0.9, z: 6.55, w: 1.25, h: 0.82, d: 1.0, rot: 0.05, base: '#963a43', accent: '#c4d6dd', ribbon: 0xe7dcc9, story: 8, pattern: 'dots' },
];

const giftSlots = [];

function createGift(config, index) {
  const group = new THREE.Group();
  group.position.set(config.x, 1.01, config.z);
  group.rotation.y = config.rot;

  const wrap = makeWrappingTexture(
    config.base,
    config.accent,
    wrapPatterns[index % wrapPatterns.length],
  );
  const boxMaterial = new THREE.MeshStandardMaterial({
    map: wrap,
    color: 0xffffff,
    roughness: 0.69,
    metalness: 0.03,
  });
  const ribbonMaterial = new THREE.MeshStandardMaterial({
    color: config.ribbon,
    roughness: 0.47,
    metalness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(config.w, config.h, config.d), boxMaterial);
  base.position.y = config.h / 2;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const stripe = 0.11 * Math.min(config.w, config.d);
  const front = new THREE.Mesh(new THREE.BoxGeometry(stripe, config.h + 0.012, 0.032), ribbonMaterial);
  front.position.set(0, config.h / 2, config.d / 2 + 0.018);
  const back = front.clone();
  back.position.z = -config.d / 2 - 0.018;
  const side = new THREE.Mesh(new THREE.BoxGeometry(0.032, config.h + 0.012, stripe), ribbonMaterial);
  side.position.set(config.w / 2 + 0.018, config.h / 2, 0);
  const sideOpposite = side.clone();
  sideOpposite.position.x = -config.w / 2 - 0.018;
  group.add(front, back, side, sideOpposite);

  const lid = new THREE.Group();
  lid.position.y = config.h;
  const lidSlab = new THREE.Mesh(
    new THREE.BoxGeometry(config.w + 0.06, 0.13, config.d + 0.06),
    boxMaterial,
  );
  lidSlab.position.y = 0.065;
  lidSlab.castShadow = true;
  lid.add(lidSlab);
  const topRibbon = new THREE.Mesh(
    new THREE.BoxGeometry(stripe + 0.03, 0.035, config.d + 0.13),
    ribbonMaterial,
  );
  topRibbon.position.y = 0.145;
  lid.add(topRibbon);
  const topRibbonCross = new THREE.Mesh(
    new THREE.BoxGeometry(config.w + 0.13, 0.035, stripe + 0.03),
    ribbonMaterial,
  );
  topRibbonCross.position.y = 0.148;
  lid.add(topRibbonCross);
  const bow = createBow(config.ribbon);
  bow.position.y = 0.24;
  bow.scale.setScalar(0.9 * Math.min(1.3, config.w));
  lid.add(bow);
  group.add(lid);

  const entry = {
    kind: 'giftSlot',
    index,
    config,
    group,
    gift: { lid, open: 0, target: 0, baseY: config.h },
    filled: false,
    item: null,
    wish: null,
    anchor: new THREE.Vector3(),
    title: '空礼物盒',
    kicker: '树下的礼物',
    symbol: '🎁',
    text: '点“挂一个礼物”，可以把一份礼物放进这个盒子里。',
    sign: '',
    interactRadius: Math.max(config.w, config.d) * 0.78,
  };
  island.add(group);
  group.updateMatrixWorld(true);
  group.localToWorld(entry.anchor.set(0, config.h * 0.7, 0));
  registerInteractive(group, entry);
  animated.gifts.push(entry);
  giftSlots.push(entry);
}

giftConfigs.forEach(createGift);

const giftWrapColors = [
  0xd94b5f, 0xe8b45a, 0x5fb98c, 0x6f9fd8, 0xd9d2c0, 0xb46ad9,
];

function placeGiftInSlot(slot, wish, animate = true) {
  if (!slot || slot.filled) return false;
  const config = slot.config;
  const size = Math.min(config.w, config.d) * 0.52;
  const color = giftWrapColors[slot.index % giftWrapColors.length];
  const item = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.62,
    metalness: 0.05,
    emissive: new THREE.Color(color).multiplyScalar(0.14),
  });
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(size, size * 0.82, size),
    material,
  );
  box.position.y = size * 0.41;
  box.castShadow = true;
  item.add(box);

  const ribbonMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd489,
    roughness: 0.4,
    metalness: 0.32,
  });
  const ribbonA = new THREE.Mesh(
    new THREE.BoxGeometry(size * 0.16, size * 0.84, size * 1.02),
    ribbonMaterial,
  );
  ribbonA.position.y = size * 0.42;
  item.add(ribbonA);
  const ribbonB = new THREE.Mesh(
    new THREE.BoxGeometry(size * 1.02, size * 0.84, size * 0.16),
    ribbonMaterial,
  );
  ribbonB.position.y = size * 0.42;
  item.add(ribbonB);
  const bow = createBow(0xffd489);
  bow.scale.setScalar(size * 0.85);
  bow.position.y = size * 0.84;
  item.add(bow);

  item.position.y = config.h - 0.02;
  item.scale.setScalar(animate ? 0.08 : 1);
  slot.group.add(item);
  slot.item = item;
  slot.filled = true;
  slot.wish = wish;
  slot.title = wish.name ? `${wish.name}的礼物` : '一份礼物';
  slot.text = wish.text;
  slot.sign = `—— ${wish.name || '匿名旅人'}`;
  slot.gift.target = 1;
  return true;
}

/* -------------------------------------------------------------------------- */
/*                              Lanterns & details                            */
/* -------------------------------------------------------------------------- */

const darkWoodMaterial = new THREE.MeshStandardMaterial({
  color: 0x2b2119,
  roughness: 0.92,
  metalness: 0.02,
});
const lampMetalMaterial = new THREE.MeshStandardMaterial({
  color: 0x4a3a27,
  roughness: 0.48,
  metalness: 0.62,
});
const lampGlassMaterial = new THREE.MeshStandardMaterial({
  color: 0xffd18a,
  emissive: 0xffa84f,
  emissiveIntensity: 2.2,
  roughness: 0.23,
  metalness: 0.05,
  transparent: true,
  opacity: 0.96,
});

function createLantern(x, z, index) {
  const group = new THREE.Group();
  group.position.set(x, 0.94, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 3.5, 8), darkWoodMaterial);
  pole.position.y = 1.75;
  pole.castShadow = true;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.08), lampMetalMaterial);
  arm.position.set(0.18, 3.4, 0);
  group.add(arm);
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 6), lampMetalMaterial);
  hook.position.set(0.46, 3.23, 0);
  group.add(hook);

  const cage = new THREE.Group();
  cage.position.set(0.46, 2.98, 0);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.46), lampGlassMaterial);
  cage.add(glass);
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.24, 4), lampMetalMaterial);
  top.position.y = 0.41;
  top.rotation.y = Math.PI / 4;
  cage.add(top);
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.52), lampMetalMaterial);
  bottom.position.y = -0.32;
  cage.add(bottom);
  for (const sx of [-0.24, 0.24]) {
    for (const sz of [-0.24, 0.24]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.62, 0.03), lampMetalMaterial);
      bar.position.set(sx, 0, sz);
      cage.add(bar);
    }
  }
  group.add(cage);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffb45f,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.position.copy(cage.position);
  halo.scale.set(4.2, 4.2, 1);
  group.add(halo);

  const light = new THREE.PointLight(0xffac58, 9, 13, 2);
  light.position.copy(cage.position);
  group.add(light);

  if (index === 0) {
    const entry = {
      kind: 'lantern',
      index: 300,
      title: '湖心灯',
      kicker: '为你留的一盏灯',
      symbol: '☼',
      text: '如果今天过得不太顺利，就在这盏灯下站一会儿。雪会落，风会停，而你不需要马上振作。',
      sign: '—— 灯一直亮着',
      interactRadius: 1.2,
    };
    registerInteractive(group, entry);
  }
  island.add(group);
}

createLantern(-7.2, -3.4, 0);
createLantern(6.8, -4.8, 1);
createLantern(2.8, 7.5, 2);

// Snowman on the ice, just off the island.
const snowman = new THREE.Group();
snowman.position.set(11.4, 0, 7.1);
snowman.rotation.y = -0.75;
const snowmanWhite = new THREE.MeshStandardMaterial({ color: 0xe6eef2, roughness: 0.92 });
const coal = new THREE.MeshStandardMaterial({ color: 0x131617, roughness: 0.75 });
const carrot = new THREE.MeshStandardMaterial({ color: 0xd87835, roughness: 0.8 });
const scarfMat = new THREE.MeshStandardMaterial({ color: 0x9c2f38, roughness: 0.85 });
const snowBody = [
  [0, 1.02, 0, 1.04],
  [0, 2.06, 0, 0.76],
  [0, 2.94, 0, 0.55],
];
snowBody.forEach(([x, y, z, r]) => {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), snowmanWhite);
  ball.position.set(x, y, z);
  ball.castShadow = true;
  ball.receiveShadow = true;
  snowman.add(ball);
});
for (const x of [-0.19, 0.19]) {
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), coal);
  eye.position.set(x, 3.08, 0.48);
  snowman.add(eye);
}
const nose = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 9), carrot);
nose.rotation.x = Math.PI / 2;
nose.position.set(0, 2.98, 0.76);
snowman.add(nose);
const smile = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 6, 16, Math.PI * 0.8), coal);
smile.rotation.z = Math.PI;
smile.position.set(0, 2.86, 0.52);
snowman.add(smile);
const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.1, 8, 28), scarfMat);
scarf.rotation.x = Math.PI / 2;
scarf.position.y = 2.56;
snowman.add(scarf);
const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.08), scarfMat);
scarfTail.position.set(0.36, 2.25, 0.22);
scarfTail.rotation.z = -0.16;
snowman.add(scarfTail);
const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.07, 20), coal);
hatBrim.position.y = 3.47;
snowman.add(hatBrim);
const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.37, 0.62, 20), coal);
hat.position.y = 3.77;
snowman.add(hat);
const armMaterial = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 1 });
for (const dir of [-1, 1]) {
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 1.2, 5), armMaterial);
  arm.position.set(dir * 1.02, 2.38, 0);
  arm.rotation.z = dir * 1.03;
  snowman.add(arm);
}
const snowmanEntry = {
  kind: 'snowman',
  index: 301,
  title: '雪人先生',
  kicker: '湖边的看守人',
  symbol: '☃',
  text: '它已经在这里站了很久，围巾被风吹歪也没有走。它说，今晚你可以不用那么勇敢，进来烤烤火吧。',
  sign: '—— 一个不会离开的拥抱',
  interactRadius: 1.5,
};
registerInteractive(snowman, snowmanEntry);
world.add(snowman);

// Snow-covered pines around the frozen shore.
function createMiniPine(scale, snowHeavy = true) {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 1 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 2.1, 6), trunkMat);
  trunk.position.y = 1.05;
  trunk.castShadow = true;
  group.add(trunk);
  const greens = [0x173a2d, 0x1b4335, 0x20503d];
  for (let i = 0; i < 4; i += 1) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.6 - i * 0.33, 2.1 - i * 0.28, 8, 2),
      new THREE.MeshStandardMaterial({ color: greens[i % greens.length], roughness: 0.95, flatShading: true }),
    );
    cone.position.y = 1.75 + i * 0.88;
    cone.castShadow = true;
    group.add(cone);
    if (snowHeavy) {
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(1.48 - i * 0.32, 0.58, 8, 1),
        new THREE.MeshStandardMaterial({ color: 0xe1edf2, roughness: 0.94, flatShading: true }),
      );
      cap.position.y = cone.position.y + 0.53;
      group.add(cap);
    }
  }
  group.scale.setScalar(scale);
  return group;
}

const pinePositions = [
  [-17, 0, -16, 1.25],
  [18, 0, -13, 1.6],
  [-26, 0, -6, 1.0],
  [28, 0, 5, 1.15],
  [-14, 0, 19, 0.9],
  [20, 0, 18, 0.82],
  [-31, 0, 14, 1.45],
  [35, 0, -18, 1.3],
  [12, 0, -28, 1.2],
  [-12, 0, -28, 1.05],
];
pinePositions.forEach(([x, y, z, scale], i) => {
  const pine = createMiniPine(scale, i % 3 !== 0);
  pine.position.set(x, y, z);
  pine.rotation.y = rand() * Math.PI;
  world.add(pine);
});

// Two small firs on the island edge.
for (const [x, z, s] of [[-6.4, 5.1, 0.46], [6.1, 5.5, 0.38]]) {
  const pine = createMiniPine(s, true);
  pine.position.set(x, 0.92, z);
  island.add(pine);
}

// A few ice shards and stones breaking through the lake.
for (let i = 0; i < 24; i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = range(11, 50);
  const shard = new THREE.Mesh(
    new THREE.ConeGeometry(range(0.12, 0.36), range(0.35, 1.25), 4),
    new THREE.MeshStandardMaterial({
      color: 0x8fb9ca,
      roughness: 0.32,
      metalness: 0.15,
      transparent: true,
      opacity: 0.76,
      flatShading: true,
    }),
  );
  shard.position.set(Math.sin(angle) * radius, 0.18, Math.cos(angle) * radius);
  shard.rotation.set(range(-0.2, 0.2), rand() * Math.PI, range(-0.2, 0.2));
  world.add(shard);
}

/* -------------------------------------------------------------------------- */
/*                              Falling snow                                  */
/* -------------------------------------------------------------------------- */

const snowCount = isMobile ? 1300 : 2400;
const snowPositions = new Float32Array(snowCount * 3);
const snowSpeed = new Float32Array(snowCount);
const snowPhase = new Float32Array(snowCount);
const snowSize = new Float32Array(snowCount);
for (let i = 0; i < snowCount; i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = Math.sqrt(rand()) * 62;
  snowPositions[i * 3] = Math.sin(angle) * radius;
  snowPositions[i * 3 + 1] = rand() * 46;
  snowPositions[i * 3 + 2] = Math.cos(angle) * radius;
  snowSpeed[i] = range(1.4, 5.8);
  snowPhase[i] = rand() * 12;
  snowSize[i] = range(0.35, 2.2);
}
const snowGeometry = new THREE.BufferGeometry();
snowGeometry.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
snowGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(snowSpeed, 1));
snowGeometry.setAttribute('aPhase', new THREE.BufferAttribute(snowPhase, 1));
snowGeometry.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1));

const snowMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 },
    uFade: { value: 1 },
    uPixelRatio: { value: renderer.getPixelRatio() },
  },
  vertexShader: `
    attribute float aSpeed;
    attribute float aPhase;
    attribute float aSize;
    uniform float uTime;
    uniform float uFade;
    uniform float uPixelRatio;
    varying float vAlpha;
    void main() {
      vec3 p = position;
      float fall = mod(position.y - uTime * aSpeed + aPhase * 1.7, 46.0);
      p.y = fall - 1.0;
      p.x += sin(uTime * 0.22 + aPhase) * 1.25 + sin(fall * 0.17 + aPhase) * 0.55;
      p.z += cos(uTime * 0.17 + aPhase * 1.2) * 0.85;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(aSize * uPixelRatio * (180.0 / max(4.0, -mv.z)), 0.8, 18.0);
      vAlpha = uFade * smoothstep(0.0, 2.5, fall) * (0.5 + 0.5 * sin(aPhase * 7.0));
    }
  `,
  fragmentShader: `
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      float alpha = smoothstep(0.5, 0.06, d) * vAlpha * 0.72;
      gl_FragColor = vec4(vec3(0.86, 0.94, 1.0), alpha);
    }
  `,
});
const snowfall = new THREE.Points(snowGeometry, snowMaterial);
snowfall.frustumCulled = false;
world.add(snowfall);
animated.snow = snowMaterial;

// Tiny sparks glinting on the ice surface.
const sparkleCount = 260;
const sparklePositions = new Float32Array(sparkleCount * 3);
const sparklePhases = new Float32Array(sparkleCount);
for (let i = 0; i < sparkleCount; i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = range(2.5, 46);
  sparklePositions[i * 3] = Math.sin(angle) * radius;
  sparklePositions[i * 3 + 1] = range(0.03, 0.18);
  sparklePositions[i * 3 + 2] = Math.cos(angle) * radius;
  sparklePhases[i] = rand() * Math.PI * 2;
}
const sparkleGeometry = new THREE.BufferGeometry();
sparkleGeometry.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
sparkleGeometry.setAttribute('aPhase', new THREE.BufferAttribute(sparklePhases, 1));
const sparkleMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
  vertexShader: `
    attribute float aPhase;
    uniform float uTime;
    uniform float uPixelRatio;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = (1.2 + 1.7 * sin(aPhase * 3.0)) * uPixelRatio * (55.0 / max(3.0, -mv.z));
      vAlpha = smoothstep(0.35, 1.0, sin(uTime * 1.3 + aPhase));
    }
  `,
  fragmentShader: `
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      float alpha = smoothstep(0.5, 0.05, d) * vAlpha * 0.55;
      gl_FragColor = vec4(vec3(0.72, 0.9, 1.0), alpha);
    }
  `,
});
world.add(new THREE.Points(sparkleGeometry, sparkleMaterial));

/* -------------------------------------------------------------------------- */
/*                              Camera controls                               */
/* -------------------------------------------------------------------------- */

const defaultRadius = isMobile ? 49 : 42.5;
const introRadius = isMobile ? 64 : 58;
const view = {
  theta: 0.18,
  phi: 1.405,
  radius: introRadius,
  thetaTarget: 0.18,
  phiTarget: 1.405,
  radiusTarget: introRadius,
  thetaVelocity: 0,
  phiVelocity: 0,
  idle: 0,
  dragging: false,
  targetX: 0,
  targetY: 11.5,
  targetZ: 0,
  minRadius: 20.5,
  focusUntil: 0,
  pinch: null,
  lastPinchDistance: 0,
  pinchStartRadius: 0,
  suppressClick: false,
};

function updateCamera(dt) {
  if (!view.dragging) {
    view.thetaTarget += view.thetaVelocity;
    view.phiTarget += view.phiVelocity;
    view.thetaVelocity *= 0.93;
    view.phiVelocity *= 0.93;
    view.idle += dt;
    if (view.idle > 7 && !reduceMotion && !document.body.classList.contains('photo-mode')) {
      view.thetaTarget += dt * 0.018;
    }
  } else {
    view.idle = 0;
  }

  view.phiTarget = clamp(view.phiTarget, 1.12, 1.535);
  view.thetaTarget %= Math.PI * 2;
  view.radiusTarget = clamp(view.radiusTarget, view.minRadius, 63);

  const smoothing = 1 - Math.pow(0.001, dt);
  if (view.focusUntil && performance.now() > view.focusUntil) {
    view.targetX = 0;
    view.targetY = 11.5;
    view.targetZ = 0;
    view.minRadius = 20.5;
    view.radiusTarget = defaultRadius;
    view.focusUntil = 0;
  }
  const targetEase = 1 - Math.pow(0.002, dt);
  cameraTarget.x = lerp(cameraTarget.x, view.targetX, targetEase);
  cameraTarget.y = lerp(cameraTarget.y, view.targetY, targetEase);
  cameraTarget.z = lerp(cameraTarget.z, view.targetZ, targetEase);
  view.theta = lerp(view.theta, view.thetaTarget, smoothing);
  view.phi = lerp(view.phi, view.phiTarget, smoothing);
  view.radius = lerp(view.radius, view.radiusTarget, smoothing);

  const horizontal = Math.sin(view.phi) * view.radius;
  camera.position.set(
    cameraTarget.x + Math.sin(view.theta) * horizontal,
    cameraTarget.y + Math.cos(view.phi) * view.radius,
    cameraTarget.z + Math.cos(view.theta) * horizontal,
  );
  camera.lookAt(cameraTarget);

  const percent = Math.round((defaultRadius / view.radiusTarget) * 100);
  if (zoomLevel) zoomLevel.textContent = `${percent}%`;
}

let zoomLevel = null;
let started = false;
let hoveredEntry = null;
let pointerDownAt = null;
const pointers = new Map();
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const hoverLabel = document.querySelector('#hover-label');

function findEntry(object) {
  let current = object;
  while (current) {
    if (current.userData.entry) return current.userData.entry;
    current = current.parent;
  }
  return null;
}

function pick(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
  const roots = interactives.map((entry) => entry.root);
  const hits = raycaster.intersectObjects(roots, true);
  for (const hit of hits) {
    const entry = findEntry(hit.object);
    if (entry) return entry;
  }
  return null;
}

function setHovered(entry, event) {
  if (hoveredEntry === entry) {
    if (entry && event) {
      hoverLabel.style.left = `${event.clientX}px`;
      hoverLabel.style.top = `${event.clientY}px`;
    }
    return;
  }
  hoveredEntry = entry;
  canvas.classList.toggle('is-pointing', Boolean(entry));
  if (entry && event) {
    hoverLabel.textContent = entry.title;
    hoverLabel.style.left = `${event.clientX}px`;
    hoverLabel.style.top = `${event.clientY}px`;
    hoverLabel.classList.add('is-visible');
  } else {
    hoverLabel.classList.remove('is-visible');
  }
}

function distanceBetweenPointers() {
  const list = [...pointers.values()];
  if (list.length < 2) return 0;
  return Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
}

function cancelCameraFocus() {
  if (!view.focusUntil) return;
  view.focusUntil = 0;
  view.targetX = cameraTarget.x;
  view.targetY = cameraTarget.y;
  view.targetZ = cameraTarget.z;
}

canvas.addEventListener('pointerdown', (event) => {
  if (!started) return;
  cancelCameraFocus();
  if (document.body.classList.contains('photo-mode')) return;
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  pointerDownAt = { x: event.clientX, y: event.clientY, time: performance.now(), distance: 0 };
  if (pointers.size === 1) {
    view.dragging = true;
    view.thetaVelocity = 0;
    view.phiVelocity = 0;
    view.idle = 0;
    canvas.classList.add('is-dragging');
  } else if (pointers.size === 2) {
    view.dragging = false;
    view.suppressClick = true;
    view.lastPinchDistance = distanceBetweenPointers();
    view.pinchStartRadius = view.radiusTarget;
    canvas.classList.remove('is-dragging');
  }
});

canvas.addEventListener('pointermove', (event) => {
  if (!started) return;
  const previous = pointers.get(event.pointerId);
  if (previous) {
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size === 2) {
      const distance = distanceBetweenPointers();
      if (view.lastPinchDistance > 0) {
        view.radiusTarget = clamp(
          view.pinchStartRadius * (view.lastPinchDistance / Math.max(20, distance)),
          20.5,
          63,
        );
      }
      view.lastPinchDistance = distance;
      return;
    }

    if (view.dragging) {
      view.thetaTarget -= dx * 0.0042;
      view.phiTarget -= dy * 0.0036;
      view.thetaVelocity = -dx * 0.00042;
      view.phiVelocity = -dy * 0.00032;
      if (pointerDownAt) pointerDownAt.distance += Math.abs(dx) + Math.abs(dy);
      setHovered(null);
      return;
    }
  }

  if (event.pointerType === 'mouse' && !view.dragging) {
    const entry = pick(event.clientX, event.clientY);
    setHovered(entry, event);
  }
});

function endPointer(event) {
  const wasSingle = pointers.size === 1;
  const traveled = pointerDownAt ? pointerDownAt.distance : 99;
  pointers.delete(event.pointerId);
  view.dragging = false;
  view.lastPinchDistance = 0;
  canvas.classList.remove('is-dragging');
  if (
    wasSingle &&
    !view.suppressClick &&
    traveled < 10 &&
    started &&
    !document.body.classList.contains('photo-mode')
  ) {
    const entry = pick(event.clientX, event.clientY);
    if (entry) openEntry(entry);
  }
  if (pointers.size === 0) {
    view.suppressClick = false;
    pointerDownAt = null;
  }
}

canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (event) => {
  pointers.delete(event.pointerId);
  view.dragging = false;
  view.lastPinchDistance = 0;
  canvas.classList.remove('is-dragging');
  setHovered(null);
});
canvas.addEventListener('pointerleave', () => {
  if (!view.dragging) setHovered(null);
});

canvas.addEventListener(
  'wheel',
  (event) => {
    if (!started) return;
    cancelCameraFocus();
    event.preventDefault();
    view.radiusTarget = clamp(view.radiusTarget + event.deltaY * 0.021, 20.5, 63);
    view.idle = 0;
  },
  { passive: false },
);

/* -------------------------------------------------------------------------- */
/*                                  Audio                                     */
/* -------------------------------------------------------------------------- */

class WinterAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = false;
    this.chimeTimer = null;
  }

  init() {
    if (this.context) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.context.destination);

    const bufferSize = this.context.sampleRate * 5;
    const noiseBuffer = this.context.createBuffer(1, bufferSize, this.context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.985 + white * 0.015;
      data[i] = last * 3.2;
    }
    const wind = this.context.createBufferSource();
    wind.buffer = noiseBuffer;
    wind.loop = true;
    const windFilter = this.context.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 520;
    windFilter.Q.value = 0.4;
    const windGain = this.context.createGain();
    windGain.gain.value = 0.12;
    wind.connect(windFilter).connect(windGain).connect(this.master);
    wind.start();

    const drone = this.context.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = 55;
    const droneGain = this.context.createGain();
    droneGain.gain.value = 0.012;
    drone.connect(droneGain).connect(this.master);
    drone.start();
  }

  async enable() {
    this.init();
    if (!this.context) return false;
    await this.context.resume();
    this.enabled = true;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.setTargetAtTime(0.2, this.context.currentTime, 0.8);
    this.queueChime(1.6);
    return true;
  }

  disable() {
    this.enabled = false;
    if (this.master && this.context) {
      this.master.gain.cancelScheduledValues(this.context.currentTime);
      this.master.gain.setTargetAtTime(0.0, this.context.currentTime, 0.5);
    }
    if (this.chimeTimer) {
      clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
  }

  queueChime(delay) {
    if (!this.enabled) return;
    this.chimeTimer = setTimeout(() => {
      this.chime(0.6);
      this.queueChime(3 + Math.random() * 6);
    }, delay * 1000);
  }

  chime(intensity = 0.3) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const notes = [523.25, 659.25, 783.99, 880, 987.77, 1174.66, 1318.51];
    const frequency = notes[Math.floor(Math.random() * notes.length)];
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.045 * intensity, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    const osc = this.context.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const shimmer = this.context.createOscillator();
    shimmer.type = 'triangle';
    shimmer.frequency.value = frequency * 2.01;
    const shimmerGain = this.context.createGain();
    shimmerGain.gain.value = 0.15;
    const panner = this.context.createStereoPanner ? this.context.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.random() * 1.4 - 0.7;
      osc.connect(gain).connect(panner).connect(this.master);
      shimmer.connect(shimmerGain).connect(gain);
    } else {
      osc.connect(gain).connect(this.master);
      shimmer.connect(shimmerGain).connect(gain);
    }
    osc.start(now);
    shimmer.start(now);
    osc.stop(now + 2.7);
    shimmer.stop(now + 2.7);
  }
}

const audio = new WinterAudio();

/* -------------------------------------------------------------------------- */
/*                               Wishes & bursts                              */
/* -------------------------------------------------------------------------- */

const WISH_KEY = 'frozen-lake-wishes-v2';
try {
  localStorage.removeItem('frozen-lake-wishes-v1');
} catch {
  // Older wish data is intentionally cleared once; storage may be unavailable.
}
const wishColors = [0xffd27a, 0xffb8c4, 0xa8d8ff, 0xd2f5c5, 0xe6c6ff];
const wishBursts = [];
let wishList = [];

const SINGLE_FILE_MODE = import.meta.env.MODE === 'single';
const WISH_API = '/api/gifts';
const renderedWishIds = new Set();

function normalizeWish(item, index) {
  const fallbackColor = wishColors[index % wishColors.length];
  const color = Number(item?.color);
  const y = Number(item?.y);
  const angle = Number(item?.angle);
  return {
    id: Number.isInteger(item?.id) ? item.id : null,
    text: String(item?.text || '').trim().slice(0, 72),
    name: typeof item?.name === 'string' ? item.name.trim().slice(0, 12) : '',
    color: Number.isFinite(color) ? color : fallbackColor,
    y: Number.isFinite(y) ? y : 10.5 + ((index * 2.35) % 9.2),
    angle: Number.isFinite(angle) ? angle : -0.55 + ((index * 0.39) % 1.1),
    slot: Number.isInteger(item?.slot) ? item.slot : null,
    createdAt: item?.createdAt || item?.created_at || new Date().toISOString(),
  };
}

function loadWishes() {
  try {
    const parsed = JSON.parse(localStorage.getItem(WISH_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.text === 'string' && item.text.trim())
      .slice(-17)
      .map(normalizeWish);
  } catch {
    return [];
  }
}

function saveWishes() {
  try {
    localStorage.setItem(WISH_KEY, JSON.stringify(wishList));
  } catch {
    // The scene still works when storage is unavailable.
  }
}

function renderWishes(list) {
  list.forEach((wish, index) => {
    if (Number.isInteger(wish.id)) renderedWishIds.add(wish.id);
    const slot = Number.isInteger(wish.slot) ? giftSlots[wish.slot] : null;
    if (slot && !slot.filled) {
      placeGiftInSlot(slot, wish, false);
    } else {
      addWishToTree(wish, index, false);
    }
  });
}

async function fetchWishes(timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(WISH_API, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data?.gifts)) throw new Error('bad payload');
    return data.gifts.map(normalizeWish);
  } finally {
    window.clearTimeout(timer);
  }
}

/** 只补云端新增的礼物（挂礼物是只增不删的操作）。 */
async function pullNewWishes() {
  if (SINGLE_FILE_MODE) return;
  try {
    const remote = await fetchWishes();
    const signatures = new Set(
      wishList.map((wish) => `${wish.text}|${wish.name}|${wish.slot ?? ''}`),
    );
    const fresh = remote.filter((wish) => {
      if (Number.isInteger(wish.id) && renderedWishIds.has(wish.id)) return false;
      return !signatures.has(`${wish.text}|${wish.name}|${wish.slot ?? ''}`);
    });
    if (!fresh.length) return;
    const base = wishList.length;
    fresh.forEach((wish, index) => {
      if (Number.isInteger(wish.id)) renderedWishIds.add(wish.id);
      const slot = Number.isInteger(wish.slot) ? giftSlots[wish.slot] : null;
      if (slot && !slot.filled) {
        placeGiftInSlot(slot, wish, true);
      } else {
        addWishToTree(wish, base + index, true);
      }
      wishList.push(wish);
    });
    saveWishes();
    refreshPlaceChoice();
  } catch {
    // 静默失败，下次轮询或提交前会再试。
  }
}

async function loadOnlineWishes() {
  try {
    const remote = await fetchWishes();
    wishList = remote;
    renderWishes(remote);
    saveWishes();
  } catch {
    wishList = loadWishes();
    renderWishes(wishList);
    if (wishList.length) showToast('云端暂时连不上，先显示本机缓存');
  } finally {
    refreshPlaceChoice();
  }
}

function addWishToTree(wish, index, animateIn = false) {
  const y = clamp(wish.y, 6.2, 21.9);
  const angle = wish.angle;
  const story = {
    name: wish.name ? `${wish.name}的愿望` : `第 ${index + 1} 个愿望`,
    kicker: `你挂上的愿望 · NO.${String(index + 1).padStart(2, '0')}`,
    symbol: '✦',
    color: wish.color || wishColors[index % wishColors.length],
    text: wish.text,
    sign: `—— ${wish.name || '匿名旅人'}`,
  };
  const { group, entry } = createOrnament(story, y, angle, 400 + index, true);
  entry.kind = 'wish';
  entry.wish = wish;
  treeGroup.add(group);
  animated.wishes.push({ entry, group, phase: rand() * Math.PI * 2 });

  if (animateIn) {
    focusWish(group);
    group.scale.setScalar(0.05);
    setTimeout(() => {
      group.scale.setScalar(1);
    }, 50);
    group.updateMatrixWorld(true);
    const worldPosition = new THREE.Vector3();
    group.getWorldPosition(worldPosition);
    createWishBurst(worldPosition);
  }
  return entry;
}

const wishFlashes = [];

function focusPoint(position) {
  const isBox = position.y < 6;
  view.targetX = position.x * (isBox ? 0.92 : 0.72);
  view.targetZ = position.z * (isBox ? 0.92 : 0.72);
  view.thetaTarget = Math.atan2(position.x, position.z);
  view.phiTarget = isBox ? 1.47 : 1.372;
  view.minRadius = isBox ? 10.5 : 20.5;
  view.radiusTarget = isBox ? 13.5 : 20.5;
  view.thetaVelocity = 0;
  view.phiVelocity = 0;
  view.idle = 0;
  view.targetY = clamp(position.y, isBox ? 2.2 : 8, 20.5);
  view.focusUntil = performance.now() + 3400;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffc86a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sprite.position.copy(position);
  sprite.scale.setScalar(isBox ? 3.2 : 2.6);
  world.add(sprite);
  wishFlashes.push({
    sprite,
    life: 0,
    duration: 3.1,
    baseScale: isBox ? 3.2 : 2.6,
  });
}

function focusWish(root) {
  const position = new THREE.Vector3();
  root.getWorldPosition(position);
  focusPoint(position);
}

function focusSlot(slot) {
  const position = new THREE.Vector3();
  slot.group.getWorldPosition(position);
  position.y += slot.config.h;
  focusPoint(position);
}

function updateWishFlashes(dt) {
  for (let i = wishFlashes.length - 1; i >= 0; i -= 1) {
    const flash = wishFlashes[i];
    flash.life += dt;
    const fade = Math.max(0, 1 - flash.life / flash.duration);
    flash.sprite.material.opacity =
      (0.32 + 0.42 * Math.max(0, Math.sin(flash.life * 11))) * fade;
    flash.sprite.scale.setScalar(
      flash.baseScale * (0.88 + 0.22 * Math.sin(flash.life * 7)),
    );
    if (flash.life >= flash.duration) {
      world.remove(flash.sprite);
      flash.sprite.material.dispose();
      wishFlashes.splice(i, 1);
    }
  }
}

function createWishBurst(position) {
  const count = 44;
  const positions = new Float32Array(count * 3);
  const velocity = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = position.x;
    positions[i * 3 + 1] = position.y;
    positions[i * 3 + 2] = position.z;
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(range(-0.65, 0.92));
    const speed = range(0.9, 3.2);
    velocity[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
    velocity[i * 3 + 1] = Math.cos(phi) * speed;
    velocity[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    map: glowTexture,
    color: 0xffd391,
    size: 0.42,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geometry, material);
  world.add(points);
  wishBursts.push({ points, positions, velocity, life: 0, geometry, material });
}

function updateWishBursts(dt) {
  for (let b = wishBursts.length - 1; b >= 0; b -= 1) {
    const burst = wishBursts[b];
    burst.life += dt;
    const positions = burst.geometry.attributes.position.array;
    for (let i = 0; i < positions.length / 3; i += 1) {
      positions[i * 3] += burst.velocity[i * 3] * dt;
      positions[i * 3 + 1] += burst.velocity[i * 3 + 1] * dt;
      positions[i * 3 + 2] += burst.velocity[i * 3 + 2] * dt;
      burst.velocity[i * 3] *= 0.982;
      burst.velocity[i * 3 + 1] = burst.velocity[i * 3 + 1] * 0.982 + 0.22 * dt;
      burst.velocity[i * 3 + 2] *= 0.982;
    }
    burst.geometry.attributes.position.needsUpdate = true;
    burst.material.opacity = Math.max(0, 1 - burst.life / 1.75);
    if (burst.life > 1.8) {
      world.remove(burst.points);
      burst.geometry.dispose();
      burst.material.dispose();
      wishBursts.splice(b, 1);
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                                 UI bindings                                */
/* -------------------------------------------------------------------------- */

const topbar = document.querySelector('.topbar');
const dock = document.querySelector('.dock');
const storyPanel = document.querySelector('#story');
const storyClose = document.querySelector('#story-close');
const storyKicker = document.querySelector('#story-kicker');
const storyIcon = document.querySelector('#story-icon');
const storyTitle = document.querySelector('#story-title');
const storyText = document.querySelector('#story-text');
const storySign = document.querySelector('#story-sign');
const soundButton = document.querySelector('#sound-btn');
const snowButton = document.querySelector('#snow-btn');
const photoButton = document.querySelector('#photo-btn');
const fullscreenButton = document.querySelector('#fullscreen-btn');
const wishButton = document.querySelector('#wish-btn');
const wishCta = document.querySelector('#wish-cta');
const wishModal = document.querySelector('#wish-modal');
const wishInput = document.querySelector('#wish-input');
const wishName = document.querySelector('#wish-name');
const wishCount = document.querySelector('#wish-count');
const hangWishButton = document.querySelector('#hang-wish');
const placeBoxButton = document.querySelector('#place-box');
const placeTreeButton = document.querySelector('#place-tree');
const placeBoxNote = document.querySelector('#place-box-note');
const placeTreeNote = document.querySelector('#place-tree-note');
const TREE_GIFT_CAPACITY = 8;
let wishPlace = 'box';
const toast = document.querySelector('#toast');
const hint = document.querySelector('#hint');
zoomLevel = document.querySelector('#zoom-level');

let toastTimer = null;
let storyIsOpen = false;
let snowOn = true;

const musicWrap = document.querySelector('.music-wrap');
const musicButton = document.querySelector('#music-btn');
const musicVolume = document.querySelector('#music-volume');
const musicVolumeValue = document.querySelector('#music-volume-value');
const MUSIC_VOLUME_KEY = 'frozen-lake-music-volume';
const music = new Audio(musicUrl);
music.loop = true;
music.preload = 'metadata';
let musicVolumePercent = 15;
try {
  const rawVolume = localStorage.getItem(MUSIC_VOLUME_KEY);
  if (rawVolume !== null) {
    const storedVolume = Number(rawVolume);
    if (
      Number.isFinite(storedVolume) &&
      storedVolume >= 0 &&
      storedVolume <= 100
    ) {
      musicVolumePercent = storedVolume;
    }
  }
} catch {
  // Keep the default volume when storage is unavailable.
}
music.volume = musicVolumePercent / 100;

function applyMusicVolume(value) {
  const next = clamp(Math.round(value), 0, 100);
  musicVolumePercent = next;
  music.volume = next / 100;
  if (musicVolume) musicVolume.value = String(next);
  if (musicVolumeValue) musicVolumeValue.textContent = `${next}%`;
  try {
    localStorage.setItem(MUSIC_VOLUME_KEY, String(next));
  } catch {
    // Ignore storage failures.
  }
}

if (musicVolume) musicVolume.value = String(musicVolumePercent);
if (musicVolumeValue) musicVolumeValue.textContent = `${musicVolumePercent}%`;

function showToast(message, duration = 2600) {
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), duration);
}

function setPhotoMode(on) {
  document.body.classList.toggle('photo-mode', on);
  if (on) {
    closeStory();
    showToast('纯净模式 · 点击任意位置退出', 3200);
  }
}

function openEntry(entry) {
  if (!entry) return;
  if (entry.kind === 'giftSlot') {
    if (!entry.filled) {
      openWishModal('box');
      return;
    }
    animated.gifts.forEach((gift) => {
      gift.gift.target = gift === entry ? 1 : 0;
    });
    storyKicker.textContent = '树下的礼物';
    storyIcon.textContent = '🎁';
    storyTitle.textContent = entry.title;
    storyText.textContent = entry.text;
    storySign.textContent = entry.sign;
    storyPanel.classList.add('is-open');
    storyPanel.setAttribute('aria-hidden', 'false');
    storyIsOpen = true;
    if (audio.enabled) audio.chime(0.5);
    return;
  }
  if (entry.kind === 'gift') {
    animated.gifts.forEach((gift) => {
      gift.gift.target = gift === entry ? 1 : 0;
    });
  } else {
    animated.gifts.forEach((gift) => {
      gift.gift.target = 0;
    });
  }
  storyKicker.textContent = entry.kicker;
  storyIcon.textContent = entry.symbol;
  storyTitle.textContent = entry.title;
  storyText.textContent = entry.text;
  storySign.textContent = entry.sign;
  storyPanel.classList.add('is-open');
  storyPanel.setAttribute('aria-hidden', 'false');
  storyIsOpen = true;
  if (audio.enabled) audio.chime(0.5);
}

function closeStory() {
  storyPanel.classList.remove('is-open');
  storyPanel.setAttribute('aria-hidden', 'true');
  storyIsOpen = false;
  animated.gifts.forEach((gift) => {
    gift.gift.target = 0;
  });
}

function openModal(modal) {
  document.querySelectorAll('.modal.is-open').forEach((item) => {
    item.classList.remove('is-open');
    item.setAttribute('aria-hidden', 'true');
  });
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
}

function closeModal(modal) {
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
}

function freeSlotCount() {
  return giftSlots.filter((slot) => !slot.filled).length;
}

function treeGiftCount() {
  return wishList.filter((wish) => !Number.isInteger(wish.slot)).length;
}

function refreshPlaceChoice(preferred) {
  const free = freeSlotCount();
  const treeUsed = treeGiftCount();
  const boxAvailable = free > 0;
  const treeAvailable = treeUsed < TREE_GIFT_CAPACITY;
  if (preferred === 'box' || preferred === 'tree') wishPlace = preferred;
  if (wishPlace === 'box' && !boxAvailable) wishPlace = 'tree';
  if (wishPlace === 'tree' && !treeAvailable) wishPlace = 'box';
  if (placeBoxButton) {
    placeBoxButton.disabled = !boxAvailable;
    placeBoxButton.classList.toggle('is-active', wishPlace === 'box');
  }
  if (placeTreeButton) {
    placeTreeButton.disabled = !treeAvailable;
    placeTreeButton.classList.toggle('is-active', wishPlace === 'tree');
  }
  if (placeBoxNote) {
    placeBoxNote.textContent = boxAvailable
      ? `树下还有 ${free} 个空位`
      : '礼物盒已经放满';
  }
  if (placeTreeNote) {
    placeTreeNote.textContent = treeAvailable
      ? `树梢还能挂 ${TREE_GIFT_CAPACITY - treeUsed} 张贺卡`
      : '树梢也挂满了';
  }
}

function openWishModal(preferred = 'box') {
  if (freeSlotCount() === 0 && treeGiftCount() >= TREE_GIFT_CAPACITY) {
    showToast('树下和树上都已经放满了礼物。');
    return;
  }
  refreshPlaceChoice(preferred);
  openModal(wishModal);
  setTimeout(() => wishInput.focus(), 350);
}

function togglePhoto() {
  setPhotoMode(!document.body.classList.contains('photo-mode'));
}

function resetView() {
  view.thetaTarget = 0.18;
  view.phiTarget = 1.405;
  view.radiusTarget = defaultRadius;
  view.thetaVelocity = 0;
  view.phiVelocity = 0;
  view.idle = 0;
  closeStory();
  showToast('视角已回到湖心');
}

function enterExperience() {
  if (started) return;
  started = true;
  topbar.classList.remove('ui-hidden');
  dock.classList.remove('ui-hidden');
  storyPanel.classList.remove('ui-hidden');
  view.radius = defaultRadius;
  view.radiusTarget = defaultRadius;
  view.phi = 1.405;
  view.phiTarget = 1.405;
  view.theta = 0.18;
  view.thetaTarget = 0.18;
  window.setTimeout(() => {
    hint.style.opacity = '0';
  }, 11000);
}

let musicPanelTimer = null;

function showMusicPanel() {
  if (!musicWrap) return;
  musicWrap.classList.add('is-visible');
  clearTimeout(musicPanelTimer);
  musicPanelTimer = setTimeout(() => {
    musicWrap.classList.remove('is-visible');
  }, 5200);
}

musicButton?.addEventListener('click', async () => {
  if (!musicUrl) {
    showToast('这个版本没有内置音乐，可放入你有权使用的音频');
    return;
  }
  if (music.paused) {
    try {
      await music.play();
    } catch {
      showToast('浏览器拦截了播放，请再点一次');
    }
  } else {
    music.pause();
  }
  showMusicPanel();
});

music.addEventListener('play', () => musicButton?.classList.add('is-playing'));
music.addEventListener('pause', () => musicButton?.classList.remove('is-playing'));
musicVolume?.addEventListener('input', () => {
  applyMusicVolume(Number(musicVolume.value));
  showMusicPanel();
});

document.addEventListener('click', (event) => {
  if (musicWrap && !musicWrap.contains(event.target)) {
    musicWrap.classList.remove('is-visible');
  }
});

soundButton.addEventListener('click', async () => {
  if (audio.enabled) {
    audio.disable();
    soundButton.classList.remove('is-active');
    soundButton.setAttribute('aria-label', '开启环境音');
    showToast('环境音已关闭');
    return;
  }
  const ok = await audio.enable();
  if (ok) {
    soundButton.classList.add('is-active');
    soundButton.setAttribute('aria-label', '关闭环境音');
    showToast('风声与远处的铃音已开启');
  } else {
    showToast('当前浏览器无法播放环境音');
  }
});

snowButton.addEventListener('click', () => {
  snowOn = !snowOn;
  snowButton.classList.toggle('is-active', snowOn);
  snowButton.setAttribute('aria-pressed', String(snowOn));
  showToast(snowOn ? '雪又落了下来' : '风雪暂歇');
});

photoButton.addEventListener('click', (event) => {
  event.stopPropagation();
  togglePhoto();
});

fullscreenButton.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    showToast('当前浏览器不支持全屏');
  }
});

wishButton.addEventListener('click', () => openWishModal('box'));
wishCta.addEventListener('click', () => openWishModal('box'));
placeBoxButton?.addEventListener('click', () => refreshPlaceChoice('box'));
placeTreeButton?.addEventListener('click', () => refreshPlaceChoice('tree'));
storyClose.addEventListener('click', closeStory);

document.querySelectorAll('[data-close-modal]').forEach((el) => {
  el.addEventListener('click', () => closeModal(wishModal));
});

document.querySelector('#zoom-in').addEventListener('click', () => {
  view.radiusTarget = clamp(view.radiusTarget - 4.5, 20.5, 63);
  view.idle = 0;
});
document.querySelector('#zoom-out').addEventListener('click', () => {
  view.radiusTarget = clamp(view.radiusTarget + 4.5, 20.5, 63);
  view.idle = 0;
});
document.querySelector('#reset-view').addEventListener('click', resetView);

wishInput.addEventListener('input', () => {
  wishCount.textContent = String(wishInput.value.length);
});

hangWishButton.addEventListener('click', async () => {
  const text = wishInput.value.trim();
  if (!text) {
    showToast('先在卡片上写下一句愿望');
    wishInput.focus();
    return;
  }
  refreshPlaceChoice();
  const wantBox = wishPlace === 'box';
  const freeSlot = wantBox ? giftSlots.find((slot) => !slot.filled) : null;
  if (!freeSlot && treeGiftCount() >= TREE_GIFT_CAPACITY) {
    showToast('礼物盒放满后，树梢也挂满了。');
    return;
  }
  const name = wishName.value.trim().slice(0, 12);
  const payload = {
    text: text.slice(0, 72),
    name,
    place: freeSlot ? 'box' : 'tree',
    slot: freeSlot ? freeSlot.index : null,
  };

  let wish = null;
  if (SINGLE_FILE_MODE) {
    wish = {
      text: payload.text,
      name,
      color: wishColors[wishList.length % wishColors.length],
      y: 10.8 + ((wishList.length * 2.15) % 8.8),
      angle: -0.52 + ((wishList.length * 0.41) % 1.04),
      slot: payload.slot,
      createdAt: new Date().toISOString(),
    };
  } else {
    hangWishButton.disabled = true;
    try {
      const response = await fetch(WISH_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409) {
        await pullNewWishes();
        showToast('这个位置刚被别人抢先了，换一个再试 ✦');
        return;
      }
      if (response.status === 429) {
        const wait = Number(data?.retryAfter);
        showToast(
          wait > 0
            ? `慢一点，${wait} 秒后再挂一份吧`
            : '今天挂得有点多，明天再来吧',
        );
        return;
      }
      if (!response.ok || !data?.gift) {
        showToast('礼物没挂上，网络恢复后再试一次');
        return;
      }
      wish = normalizeWish(data.gift, wishList.length);
    } catch {
      showToast('网络不太好，礼物没挂上，请再试一次');
      return;
    } finally {
      hangWishButton.disabled = false;
    }
  }

  wishList.push(wish);
  if (Number.isInteger(wish.id)) renderedWishIds.add(wish.id);
  saveWishes();
  closeModal(wishModal);
  wishInput.value = '';
  wishName.value = '';
  wishCount.textContent = '0';
  const targetSlot = Number.isInteger(wish.slot) ? giftSlots[wish.slot] : null;
  let entry = null;
  if (targetSlot && !targetSlot.filled) {
    placeGiftInSlot(targetSlot, wish, true);
    focusSlot(targetSlot);
  } else {
    entry = addWishToTree(wish, wishList.length - 1, true);
  }
  // The accent is intentionally delayed so the star bloom is visible.
  window.setTimeout(() => {
    if (audio.enabled) {
      audio.chime(0.8);
      window.setTimeout(() => audio.chime(0.5), 240);
    }
  }, 160);
  showToast(
    targetSlot ? '礼物已经放进树下的礼物盒 ✦' : '礼物已经挂上树梢 ✦',
  );
  refreshPlaceChoice();
  if (entry) entry.ornament.sphere.material.emissiveIntensity = 1.8;
});

document.addEventListener('click', (event) => {
  if (!document.body.classList.contains('photo-mode')) return;
  if (event.target.closest('#photo-btn')) return;
  setPhotoMode(false);
});

document.addEventListener('keydown', (event) => {
  const tag = event.target.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA';
  if (typing) return;
  if (starModeActive) {
    if (event.key === 'Escape') exitStarMode();
    else if (event.key.toLowerCase() === 'r') resetStarSequence();
    else if (event.key === 'ArrowLeft') {
      starView.thetaTarget -= 0.12;
      starView.idle = 0;
    } else if (event.key === 'ArrowRight') {
      starView.thetaTarget += 0.12;
      starView.idle = 0;
    } else if (event.key === 'ArrowUp') {
      starView.phiTarget -= 0.03;
      starView.idle = 0;
    } else if (event.key === 'ArrowDown') {
      starView.phiTarget += 0.03;
      starView.idle = 0;
    } else if (event.key === '+' || event.key === '=') {
      applyStarZoom(starView.radiusTarget - 3.5);
    } else if (event.key === '-' || event.key === '_') {
      applyStarZoom(starView.radiusTarget + 3.5);
    }
    return;
  }
  if (event.key === 'Escape') {
    if (wishModal.classList.contains('is-open')) closeModal(wishModal);
    else if (document.body.classList.contains('photo-mode')) setPhotoMode(false);
    else if (storyIsOpen) closeStory();
    return;
  }
  if (!started) return;
  if (event.key === 'ArrowLeft') {
    view.thetaTarget -= 0.12;
    view.idle = 0;
  } else if (event.key === 'ArrowRight') {
    view.thetaTarget += 0.12;
    view.idle = 0;
  } else if (event.key === 'ArrowUp') {
    view.phiTarget -= 0.03;
    view.idle = 0;
  } else if (event.key === 'ArrowDown') {
    view.phiTarget += 0.03;
    view.idle = 0;
  } else if (event.key === '+' || event.key === '=') {
    view.radiusTarget = clamp(view.radiusTarget - 3.5, 20.5, 63);
  } else if (event.key === '-' || event.key === '_') {
    view.radiusTarget = clamp(view.radiusTarget + 3.5, 20.5, 63);
  } else if (event.key.toLowerCase() === 'r') {
    resetView();
  }
});

window.addEventListener('resize', () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const mobileNow = width <= 820;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobileNow ? 1.5 : 1.8));
  renderer.setSize(width, height);
  if (typeof composer !== 'undefined') composer.setSize(width, height);
  const pixelRatio = renderer.getPixelRatio();
  animated.snow.uniforms.uPixelRatio.value = pixelRatio;
  animated.stars.uniforms.uPixelRatio.value = pixelRatio;
  sparkleMaterial.uniforms.uPixelRatio.value = pixelRatio;
});

/* -------------------------------------------------------------------------- */
/*                              Load saved wishes                             */
/* -------------------------------------------------------------------------- */

if (SINGLE_FILE_MODE) {
  wishList = loadWishes();
  renderWishes(wishList);
} else {
  // 线上版以 D1 为准；接口失败时回退到本机缓存。
  loadOnlineWishes();
  window.setInterval(pullNewWishes, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pullNewWishes();
  });
}

/* -------------------------------------------------------------------------- */
/*                                Post processing                             */
/* -------------------------------------------------------------------------- */

const composer = new EffectComposer(renderer);
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  isMobile ? 0.56 : 0.72,
  0.62,
  0.87,
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

/* -------------------------------------------------------------------------- */
/*                              Stellar tree mode                             */
/* -------------------------------------------------------------------------- */

const starScene = new THREE.Scene();
starScene.fog = new THREE.FogExp2(0x233c4a, 0.0105);

const starCamera = new THREE.PerspectiveCamera(
  44,
  window.innerWidth / window.innerHeight,
  0.1,
  500,
);
const starTarget = new THREE.Vector3(0, 10.8, 0);
const STAR_BEST_RADIUS = isMobile ? 41 : 39;
const STAR_DEFAULT_RADIUS = STAR_BEST_RADIUS;
const STAR_MIN_RADIUS = 21;
const STAR_MAX_RADIUS = isMobile ? 74 : 68;
const TREE_FADE_START = STAR_BEST_RADIUS + 5;
const TREE_FADE_END = STAR_BEST_RADIUS + 12;
const TEXT_FORM_START = TREE_FADE_END;
const TEXT_FORM_END = STAR_BEST_RADIUS + 21;
const starView = {
  theta: 0.2,
  phi: 1.405,
  radius: 52,
  thetaTarget: 0.2,
  phiTarget: 1.405,
  radiusTarget: STAR_DEFAULT_RADIUS,
  thetaVelocity: 0,
  phiVelocity: 0,
  idle: 0,
  dragging: false,
  pinchStart: 0,
  pinchRadius: 0,
};

const starSky = new THREE.Mesh(
  new THREE.SphereGeometry(230, 32, 24),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      void main() {
        vec3 dir = normalize(vWorld);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 horizon = vec3(0.028, 0.065, 0.085);
        vec3 mid = vec3(0.008, 0.025, 0.06);
        vec3 zenith = vec3(0.002, 0.004, 0.017);
        vec3 col = mix(horizon, mid, smoothstep(0.4, 0.6, h));
        col = mix(col, zenith, smoothstep(0.58, 0.95, h));
        float glow = pow(max(0.0, 1.0 - abs(dir.y)), 12.0);
        col += vec3(0.03, 0.07, 0.075) * glow * 0.55;

        float azimuth = atan(dir.z, dir.x);
        float ridge = 0.034
          + 0.018 * sin(azimuth * 3.0 + 1.1)
          + 0.009 * sin(azimuth * 7.0 + 3.7)
          + 0.004 * sin(azimuth * 13.0 + 5.2);
        float belowRidge = 1.0 - smoothstep(ridge - 0.0012, ridge + 0.0012, dir.y);
        float baseFade = smoothstep(0.004, 0.03, dir.y);
        vec3 ridgeColor = vec3(0.016, 0.036, 0.048);
        col = mix(col, ridgeColor, belowRidge * baseFade * 0.6);
        float snowRim = 1.0 - smoothstep(0.0, 0.0022, abs(dir.y - ridge));
        col += vec3(0.05, 0.08, 0.09) * snowRim * baseFade * 0.28;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }),
);
starSky.renderOrder = -100;
starScene.add(starSky);

const starAuroraMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.BackSide,
  blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec2 vUv;
    uniform float uTime;
    void main() {
      float x = vUv.x * 6.2831853;
      float wave = sin(x * 3.0 + sin(vUv.y * 8.0 + uTime * 0.05) * 2.0 + uTime * 0.025);
      wave += 0.55 * sin(x * 6.0 - vUv.y * 13.0 - uTime * 0.04);
      wave += 0.28 * sin(x * 11.0 + vUv.y * 19.0 + uTime * 0.02);
      float ribbon = smoothstep(0.4, 0.92, wave * 0.5 + 0.5);
      float band = smoothstep(0.26, 0.42, vUv.y) * (1.0 - smoothstep(0.72, 0.98, vUv.y));
      vec3 teal = vec3(0.12, 0.72, 0.65);
      vec3 ice = vec3(0.24, 0.56, 0.95);
      vec3 color = mix(teal, ice, smoothstep(0.1, 0.9, vUv.y + wave * 0.08));
      gl_FragColor = vec4(color, ribbon * band * 0.13);
    }
  `,
});
const starAurora = new THREE.Mesh(
  new THREE.CylinderGeometry(168, 168, 150, 64, 1, true),
  starAuroraMaterial,
);
starAurora.position.y = 40;
starAurora.renderOrder = -70;
starScene.add(starAurora);

const starSkyPointsGeometry = new THREE.BufferGeometry();
const starSkyPositions = new Float32Array((isMobile ? 700 : 1400) * 3);
for (let i = 0; i < starSkyPositions.length / 3; i += 1) {
  const theta = rand() * Math.PI * 2;
  const phi = Math.acos(range(0.15, 1));
  const radius = range(150, 285);
  starSkyPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
  starSkyPositions[i * 3 + 1] = Math.cos(phi) * radius;
  starSkyPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
}
starSkyPointsGeometry.setAttribute('position', new THREE.BufferAttribute(starSkyPositions, 3));
const starSkyPoints = new THREE.Points(
  starSkyPointsGeometry,
  new THREE.PointsMaterial({
    color: 0xbcd9ed,
    size: 0.55,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  }),
);
starScene.add(starSkyPoints);

function makeStarGroundTexture() {
  const size = 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.02,
    size / 2,
    size / 2,
    size * 0.52,
  );
  gradient.addColorStop(0, '#0b1b28');
  gradient.addColorStop(0.45, '#0e2433');
  gradient.addColorStop(0.78, '#123143');
  gradient.addColorStop(1, '#163a4e');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 96; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const length = range(60, 320);
    ctx.strokeStyle = `rgba(172,216,236,${range(0.02, 0.07)})`;
    ctx.lineWidth = range(1, 2.4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length, y + range(-7, 7));
    ctx.stroke();
  }

  for (let i = 0; i < 2600; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const alpha = rand() * 0.1;
    const radius = rand() < 0.9 ? 1 : 2;
    ctx.fillStyle = `rgba(206, 234, 248, ${alpha})`;
    ctx.fillRect(x, y, radius, radius);
  }

  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.2,
    size / 2,
    size / 2,
    size * 0.5,
  );
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.74, 'rgba(255,255,255,1)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const starGround = new THREE.Mesh(
  new THREE.CircleGeometry(1100, 128),
  new THREE.MeshBasicMaterial({
    map: makeStarGroundTexture(),
    color: 0xffffff,
    transparent: true,
    fog: true,
  }),
);
starGround.rotation.x = -Math.PI / 2;
starGround.position.y = -0.04;
starScene.add(starGround);

const starGroundSparkCount = isMobile ? 420 : 900;
const starGroundSparkPositions = new Float32Array(starGroundSparkCount * 3);
for (let i = 0; i < starGroundSparkCount; i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = Math.sqrt(rand()) * 96;
  starGroundSparkPositions[i * 3] = Math.sin(angle) * radius;
  starGroundSparkPositions[i * 3 + 1] = 0.05 + rand() * 0.1;
  starGroundSparkPositions[i * 3 + 2] = Math.cos(angle) * radius;
}
const starGroundSparkGeometry = new THREE.BufferGeometry();
starGroundSparkGeometry.setAttribute(
  'position',
  new THREE.BufferAttribute(starGroundSparkPositions, 3),
);
const starGroundSparkMaterial = new THREE.PointsMaterial({
  color: 0xcfe9f8,
  size: 0.14,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  sizeAttenuation: true,
});
const starGroundSparks = new THREE.Points(starGroundSparkGeometry, starGroundSparkMaterial);
starScene.add(starGroundSparks);

const starHazeMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.BackSide,
  uniforms: {
    uColor: { value: new THREE.Color(0x233c4a) },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec2 vUv;
    uniform vec3 uColor;
    uniform float uTime;
    void main() {
      float fade = 1.0 - smoothstep(0.0, 0.58, vUv.y);
      float drift = 0.86 + 0.14 * sin(vUv.x * 18.0 + uTime * 0.06);
      float alpha = pow(fade, 1.55) * 0.62 * drift;
      gl_FragColor = vec4(uColor, alpha);
    }
  `,
});
const starHaze = new THREE.Mesh(
  new THREE.CylinderGeometry(206, 206, 88, 72, 1, true),
  starHazeMaterial,
);
starHaze.position.y = 26;
starHaze.renderOrder = -60;
starScene.add(starHaze);

const barkPalette = [0x8a6238, 0x6f4c2b, 0xa97a48, 0x543a22, 0xc79a66];
const starTrunkParticleCount = isMobile ? 2400 : 4600;
const starTrunkPositions = new Float32Array(starTrunkParticleCount * 3);
const starTrunkColors = new Float32Array(starTrunkParticleCount * 3);
const starTrunkSizes = new Float32Array(starTrunkParticleCount);
const starTrunkPhases = new Float32Array(starTrunkParticleCount);
for (let i = 0; i < starTrunkParticleCount; i += 1) {
  const y = Math.pow(rand(), 0.9) * 22.6;
  let radius = lerp(0.76, 0.1, y / 22.6) * range(0.5, 1.02);
  let angle = rand() * Math.PI * 2;
  if (y < 1.3 && rand() < 0.5) {
    const rootAngle =
      (Math.floor(rand() * 7) / 7) * Math.PI * 2 + range(-0.14, 0.14);
    radius = range(0.55, 1.85) * (1 - y / 1.5);
    angle = rootAngle;
  }
  starTrunkPositions[i * 3] = Math.sin(angle) * radius;
  starTrunkPositions[i * 3 + 1] = y;
  starTrunkPositions[i * 3 + 2] = Math.cos(angle) * radius;
  const color = new THREE.Color(
    barkPalette[Math.floor(rand() * barkPalette.length)],
  );
  color.multiplyScalar(range(0.85, 1.3));
  starTrunkColors[i * 3] = color.r;
  starTrunkColors[i * 3 + 1] = color.g;
  starTrunkColors[i * 3 + 2] = color.b;
  starTrunkSizes[i] = range(0.055, 0.12) * lerp(1, 0.5, y / 22.6);
  starTrunkPhases[i] = rand() * Math.PI * 2;
}
const starTrunkGeometry = new THREE.BufferGeometry();
starTrunkGeometry.setAttribute(
  'position',
  new THREE.BufferAttribute(starTrunkPositions, 3),
);
starTrunkGeometry.setAttribute(
  'aColor',
  new THREE.BufferAttribute(starTrunkColors, 3),
);
starTrunkGeometry.setAttribute(
  'aSize',
  new THREE.BufferAttribute(starTrunkSizes, 1),
);
starTrunkGeometry.setAttribute(
  'aPhase',
  new THREE.BufferAttribute(starTrunkPhases, 1),
);
const starTrunkMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
  },
  vertexShader: `
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aPhase;
    uniform float uTime;
    uniform float uOpacity;
    uniform float uPixelRatio;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec3 p = position;
      p.x += sin(uTime * 0.55 + aPhase) * 0.014;
      p.z += cos(uTime * 0.48 + aPhase * 1.3) * 0.014;
      p.y += sin(uTime * 0.4 + aPhase * 2.1) * 0.006;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(aSize * uPixelRatio * (128.0 / max(2.0, -mv.z)), 0.6, 7.0);
      vColor = aColor;
      vAlpha = uOpacity * (0.66 + 0.28 * sin(uTime * 1.9 + aPhase * 3.4));
    }
  `,
  fragmentShader: `
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      float alpha = smoothstep(0.5, 0.14, d) * vAlpha;
      if (alpha < 0.012) discard;
      gl_FragColor = vec4(vColor, alpha);
    }
  `,
});
const starTrunkParticles = new THREE.Points(
  starTrunkGeometry,
  starTrunkMaterial,
);
starTrunkParticles.frustumCulled = false;
starScene.add(starTrunkParticles);

const starHemi = new THREE.HemisphereLight(0x6d91ad, 0x02050a, 0.48);
starScene.add(starHemi);
const starMoon = new THREE.DirectionalLight(0x9fc4df, 0.75);
starMoon.position.set(-32, 55, -38);
starScene.add(starMoon);
const starTopLight = new THREE.PointLight(0xffd39a, 0, 34, 2);
starTopLight.position.set(0, 25.5, 0);
starScene.add(starTopLight);

const starBaseGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(32, 32),
  new THREE.MeshBasicMaterial({
    map: glowTexture,
    color: 0x4e9fc5,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
);
starBaseGlow.rotation.x = -Math.PI / 2;
starBaseGlow.position.y = 0.02;
starScene.add(starBaseGlow);

const starSnowCount = isMobile ? 2800 : 5400;
const starSnowPositions = new Float32Array(starSnowCount * 3);
const starSnowSpeeds = new Float32Array(starSnowCount);
const starSnowPhases = new Float32Array(starSnowCount);
const starSnowSizes = new Float32Array(starSnowCount);
for (let i = 0; i < starSnowCount; i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = Math.sqrt(rand()) * 38;
  starSnowPositions[i * 3] = Math.sin(angle) * radius;
  starSnowPositions[i * 3 + 1] = rand() * 44;
  starSnowPositions[i * 3 + 2] = Math.cos(angle) * radius;
  starSnowSpeeds[i] = range(0.45, 1.8);
  starSnowPhases[i] = rand() * Math.PI * 2;
  starSnowSizes[i] = range(0.55, 2.3);
}
const starSnowGeometry = new THREE.BufferGeometry();
starSnowGeometry.setAttribute('position', new THREE.BufferAttribute(starSnowPositions, 3));
starSnowGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(starSnowSpeeds, 1));
starSnowGeometry.setAttribute('aPhase', new THREE.BufferAttribute(starSnowPhases, 1));
starSnowGeometry.setAttribute('aSize', new THREE.BufferAttribute(starSnowSizes, 1));
const starSnowMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.NormalBlending,
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
  },
  vertexShader: `
    attribute float aSpeed;
    attribute float aPhase;
    attribute float aSize;
    uniform float uTime;
    uniform float uPixelRatio;
    varying float vAlpha;
    void main() {
      vec3 p = position;
      float fall = mod(position.y - uTime * aSpeed + aPhase * 3.0, 44.0) - 1.0;
      p.y = fall;
      p.x += sin(uTime * 0.2 + aPhase) * 1.4 + sin(fall * 0.23 + aPhase) * 0.5;
      p.z += cos(uTime * 0.16 + aPhase * 1.3) * 0.9;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(aSize * uPixelRatio * (165.0 / max(3.0, -mv.z)), 0.8, 7.0);
      vAlpha = 0.42 + 0.22 * sin(uTime * 0.8 + aPhase * 4.0);
    }
  `,
  fragmentShader: `
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      float alpha = smoothstep(0.5, 0.08, d) * vAlpha;
      gl_FragColor = vec4(0.88, 0.95, 1.0, alpha * 0.8);
    }
  `,
});
const starSnow = new THREE.Points(starSnowGeometry, starSnowMaterial);
starSnow.frustumCulled = false;
starScene.add(starSnow);

const starParticleCount = isMobile ? 18000 : 36000;
const starParticlePositions = new Float32Array(starParticleCount * 3);
const starParticleTargets = new Float32Array(starParticleCount * 3);
const starParticleColors = new Float32Array(starParticleCount * 3);
const starParticleSizes = new Float32Array(starParticleCount);
const starParticleAlphas = new Float32Array(starParticleCount);
const starParticleSpeeds = new Float32Array(starParticleCount);
const starParticlePhases = new Float32Array(starParticleCount);
const silverPalette = [0xeaf8ff, 0xd8edf9, 0xc4e1f1, 0xf7fdff, 0xb8d4e8];
const icePalette = [0x86d1f7, 0x9fe0ff, 0x72bce8, 0xb0e7ff, 0x60a9d3];
const ornamentPalette = [
  0xe0485e,
  0xf2c463,
  0x63c9a8,
  0x86bdff,
  0xfff0d2,
  0xff9ab0,
];
const starTextTargets = new Float32Array(starParticleCount * 3);

function sampleParticleText() {
  const width = 1200;
  const height = 600;
  const canvasTexture = document.createElement('canvas');
  canvasTexture.width = width;
  canvasTexture.height = height;
  const ctx = canvasTexture.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 175px "Microsoft YaHei", "SimHei", "Noto Sans SC", sans-serif';
  ctx.fillText('亲爱的', width / 2, 220);
  ctx.font = '700 145px "Microsoft YaHei", "SimHei", "Noto Sans SC", sans-serif';
  ctx.fillText('圣诞快乐', width / 2, 420);

  const pixels = ctx.getImageData(0, 0, width, height).data;
  const samples = [];
  for (let y = 40; y < height - 20; y += 2) {
    for (let x = 40; x < width - 40; x += 2) {
      const alpha = pixels[(y * width + x) * 4 + 3];
      if (alpha > 150) {
        samples.push({
          x: (x / width - 0.5) * 24.5,
          y: (0.5 - y / height) * 11.6 + 12.5,
        });
      }
    }
  }
  if (samples.length === 0) {
    for (let i = 0; i < 800; i += 1) {
      samples.push({ x: range(-10, 10), y: range(7, 18) });
    }
  }
  return samples;
}

const particleTextSamples = sampleParticleText();

for (let i = 0; i < starParticleCount; i += 1) {
  const angle = rand() * Math.PI * 2;
  const radius = Math.sqrt(rand()) * 42;
  starParticlePositions[i * 3] = Math.sin(angle) * radius;
  starParticlePositions[i * 3 + 1] = rand() * 42;
  starParticlePositions[i * 3 + 2] = Math.cos(angle) * radius;

  const sample = particleTextSamples[Math.floor(rand() * particleTextSamples.length)];
  starTextTargets[i * 3] = sample.x + range(-0.055, 0.055);
  starTextTargets[i * 3 + 1] = sample.y + range(-0.055, 0.055);
  starTextTargets[i * 3 + 2] = range(-0.07, 0.07);

  const layerCount = 13;
  const isGarland = i % 63 === 0;
  let t;
  let targetY;
  let targetAngle;
  let ridgedRadius;
  let surface;
  let tip = 0;

  if (isGarland) {
    t = 0.05 + Math.pow(rand(), 0.68) * 0.93;
    targetY = 2.45 + t * 20.7;
    targetAngle = t * Math.PI * 2 * 7.2 + 0.4;
    ridgedRadius = (6.9 * Math.pow(1 - t, 0.82) + 0.18) * 1.025;
    surface = 1;
    tip = 0.6;
  } else if (rand() < 0.7) {
    const layer = Math.floor(Math.pow(rand(), 1.2) * layerCount);
    const local = Math.pow(rand(), 0.82);
    t = (layer + 0.04 + local * 0.6) / layerCount;
    const baseRadius = 6.9 * Math.pow(1 - t, 0.82) + 0.18;
    const along = Math.pow(rand(), 0.7);
    const branchCount = Math.max(6, Math.round(14 - t * 7));
    const branchIndex = Math.floor(rand() * branchCount);
    const branchBase =
      (branchIndex / branchCount) * Math.PI * 2 + layer * 0.29;
    const fan = 0.028 + along * 0.14;
    targetAngle = branchBase + range(-fan, fan) + range(-0.018, 0.018);
    ridgedRadius = baseRadius * (0.12 + along * 0.92) * range(0.97, 1.03);
    targetY =
      2.45 +
      t * 20.7 -
      Math.pow(along, 1.5) * (0.4 + baseRadius * 0.08) +
      range(-0.12, 0.12);
    surface = 0.36 + along * 0.68;
    tip = smoothstep(0.55, 1, along);
  } else {
    t = 0.04 + Math.pow(rand(), 0.62) * 0.95;
    const baseRadius = 6.9 * Math.pow(1 - t, 0.82) + 0.18;
    surface = rand() < 0.58 ? range(0.8, 1.03) : range(0.22, 0.8);
    targetAngle = rand() * Math.PI * 2;
    ridgedRadius = baseRadius * surface * (1 + Math.sin(t * 17 + targetAngle * 2.2) * 0.06);
    targetY = 2.45 + t * 20.7 + range(-0.18, 0.18);
  }

  starParticleTargets[i * 3] = Math.sin(targetAngle) * ridgedRadius;
  starParticleTargets[i * 3 + 1] = targetY;
  starParticleTargets[i * 3 + 2] = Math.cos(targetAngle) * ridgedRadius;

  let color;
  if (isGarland) {
    color = new THREE.Color(0xc5edff).multiplyScalar(1.14);
    starParticleSizes[i] = range(1, 1.7);
    starParticleAlphas[i] = 0.5;
  } else if (rand() < 0.04) {
    color = new THREE.Color(0xf7fdff).multiplyScalar(1.14);
    starParticleSizes[i] = range(0.85, 1.4);
    starParticleAlphas[i] = 0.58;
  } else if (rand() < 0.46) {
    const base = new THREE.Color(icePalette[Math.floor(rand() * icePalette.length)]);
    const tipColor = new THREE.Color(silverPalette[Math.floor(rand() * silverPalette.length)]);
    color = base.lerp(tipColor, tip * 0.72).multiplyScalar(0.9 + tip * 0.24);
    starParticleSizes[i] = range(0.5, 0.9) + tip * 0.86;
    starParticleAlphas[i] = 0.2 + tip * 0.4 + (surface > 0.82 ? 0.07 : 0);
  } else {
    const base = new THREE.Color(silverPalette[Math.floor(rand() * silverPalette.length)]);
    color = base.multiplyScalar(0.82 + tip * 0.2);
    starParticleSizes[i] = range(0.4, 0.82) + tip * 0.38;
    starParticleAlphas[i] = 0.19 + tip * 0.28 + (surface > 0.82 ? 0.06 : 0);
  }
  starParticleColors[i * 3] = color.r;
  starParticleColors[i * 3 + 1] = color.g;
  starParticleColors[i * 3 + 2] = color.b;
  starParticleSpeeds[i] = range(0.55, 2.1);
  starParticlePhases[i] = rand() * Math.PI * 2;
}

const starParticleGeometry = new THREE.BufferGeometry();
starParticleGeometry.setAttribute('position', new THREE.BufferAttribute(starParticlePositions, 3));
starParticleGeometry.setAttribute('aTarget', new THREE.BufferAttribute(starParticleTargets, 3));
starParticleGeometry.setAttribute('aTextTarget', new THREE.BufferAttribute(starTextTargets, 3));
starParticleGeometry.setAttribute('aColor', new THREE.BufferAttribute(starParticleColors, 3));
starParticleGeometry.setAttribute('aSize', new THREE.BufferAttribute(starParticleSizes, 1));
starParticleGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(starParticleAlphas, 1));
starParticleGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(starParticleSpeeds, 1));
starParticleGeometry.setAttribute('aPhase', new THREE.BufferAttribute(starParticlePhases, 1));
const starParticleMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.NormalBlending,
  uniforms: {
    uTime: { value: 0 },
    uFormation: { value: 0 },
    uTextProgress: { value: 0 },
    uTextCenter: { value: new THREE.Vector3(0, 0, 0) },
    uTextRight: { value: new THREE.Vector3(1, 0, 0) },
    uTextUp: { value: new THREE.Vector3(0, 1, 0) },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uAlphaScale: { value: 1 },
  },
  vertexShader: `
    attribute vec3 aTarget;
    attribute vec3 aTextTarget;
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aAlpha;
    attribute float aSpeed;
    attribute float aPhase;
    uniform float uTime;
    uniform float uFormation;
    uniform float uTextProgress;
    uniform vec3 uTextCenter;
    uniform vec3 uTextRight;
    uniform vec3 uTextUp;
    uniform float uPixelRatio;
    uniform float uAlphaScale;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float fall = mod(position.y - uTime * aSpeed + 48.0, 46.0) - 1.0;
      vec3 snowPos = vec3(
        position.x + sin(uTime * 0.22 + aPhase) * 2.1 + sin(fall * 0.27 + aPhase) * 0.55,
        fall,
        position.z + cos(uTime * 0.18 + aPhase * 1.4) * 1.4
      );
      float delay = fract(aPhase * 0.137) * 0.2 + clamp((aTarget.y - 2.0) / 22.0, 0.0, 1.0) * 0.27;
      float p = smoothstep(delay, min(1.0, delay + 0.55), uFormation);
      vec3 target = aTarget;
      target.x += sin(uTime * 0.5 + aPhase * 15.0) * 0.012 * p;
      target.y += cos(uTime * 0.4 + aPhase * 11.0) * 0.016 * p;
      vec3 pos = mix(snowPos, target, p);
      float swirl = sin(p * 3.14159265) * (1.2 + fract(aPhase * 9.7) * 3.3);
      pos.x += cos(aPhase * 17.0 + p * 8.0) * swirl;
      pos.z += sin(aPhase * 17.0 + p * 8.0) * swirl;
      pos.y += sin(p * 3.14159265) * 0.8;
      vec3 textPos = uTextCenter + uTextRight * aTextTarget.x + uTextUp * aTextTarget.y;
      pos = mix(pos, textPos, uTextProgress);
      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mv;
      float treeSize = mix(aSize * 0.62, aSize, smoothstep(0.0, 1.0, uFormation));
      float textSize = 0.44 + aSize * 0.3;
      float size = mix(treeSize, textSize, uTextProgress);
      gl_PointSize = clamp(size * uPixelRatio * (108.0 / max(1.0, -mv.z)), 0.55, 6.5);
      vec3 treeColor = mix(vec3(0.82, 0.93, 1.0), aColor, smoothstep(0.0, 0.82, uFormation));
      vColor = mix(treeColor, vec3(0.88, 0.96, 1.0), uTextProgress);
      float baseAlpha = (0.42 + 0.22 * sin(uTime * 2.0 + aPhase * 21.0)) * (0.5 + 0.45 * p) * aAlpha;
      vAlpha = mix(baseAlpha, 0.62, uTextProgress) * uAlphaScale;
    }
  `,
  fragmentShader: `
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      float alpha = smoothstep(0.5, 0.08, d) * vAlpha;
      gl_FragColor = vec4(vColor, alpha);
    }
  `,
});
const starParticles = new THREE.Points(starParticleGeometry, starParticleMaterial);
starParticles.frustumCulled = false;
starScene.add(starParticles);

const starReflectionMaterial = starParticleMaterial.clone();
starReflectionMaterial.uniforms = THREE.UniformsUtils.clone(
  starParticleMaterial.uniforms,
);
starReflectionMaterial.uniforms.uAlphaScale.value = 0.34;
starReflectionMaterial.depthTest = false;
starReflectionMaterial.blending = THREE.AdditiveBlending;
const starReflection = new THREE.Points(
  starParticleGeometry,
  starReflectionMaterial,
);
starReflection.scale.y = -0.36;
starReflection.position.y = 0.06;
starReflection.frustumCulled = false;
starScene.add(starReflection);

const starOrnamentCount = isMobile ? 34 : 56;
const starOrnamentPositions = new Float32Array(starOrnamentCount * 3);
const starOrnamentColors = new Float32Array(starOrnamentCount * 3);
for (let i = 0; i < starOrnamentCount; i += 1) {
  const t = range(0.08, 0.9);
  const y = 2.45 + t * 20.7;
  const radius = (6.9 * Math.pow(1 - t, 0.82) + 0.18) * range(1.01, 1.06);
  const angle = rand() * Math.PI * 2;
  starOrnamentPositions[i * 3] = Math.sin(angle) * radius;
  starOrnamentPositions[i * 3 + 1] = y;
  starOrnamentPositions[i * 3 + 2] = Math.cos(angle) * radius;
  const color = new THREE.Color(
    ornamentPalette[Math.floor(rand() * ornamentPalette.length)],
  );
  starOrnamentColors[i * 3] = color.r;
  starOrnamentColors[i * 3 + 1] = color.g;
  starOrnamentColors[i * 3 + 2] = color.b;
}
const starOrnamentGeometry = new THREE.BufferGeometry();
starOrnamentGeometry.setAttribute('position', new THREE.BufferAttribute(starOrnamentPositions, 3));
starOrnamentGeometry.setAttribute('color', new THREE.BufferAttribute(starOrnamentColors, 3));
const starOrnaments = new THREE.Points(
  starOrnamentGeometry,
  new THREE.PointsMaterial({
    map: glowTexture,
    color: 0xffffff,
    size: 0.84,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true,
    blending: THREE.NormalBlending,
  }),
);
starOrnaments.frustumCulled = false;
starScene.add(starOrnaments);

function sampleParticleShape(draw, size, step) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  draw(ctx, size);
  const data = ctx.getImageData(0, 0, size, size).data;
  const points = [];
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      if (data[(y * size + x) * 4 + 3] > 140) {
        points.push({ x: x / size - 0.5, y: 0.5 - y / size });
      }
    }
  }
  return points;
}

const starShapeDrawers = {
  bell(ctx, size) {
    const scale = size / 128;
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(64, 18);
    ctx.bezierCurveTo(80, 18, 86, 34, 86, 50);
    ctx.lineTo(90, 78);
    ctx.quadraticCurveTo(98, 84, 98, 92);
    ctx.lineTo(30, 92);
    ctx.quadraticCurveTo(30, 84, 38, 78);
    ctx.lineTo(42, 50);
    ctx.bezierCurveTo(42, 34, 48, 18, 64, 18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 100, 8, 0, Math.PI * 2);
    ctx.fill();
  },
  gift(ctx, size) {
    const scale = size / 128;
    ctx.scale(scale, scale);
    ctx.fillRect(24, 46, 80, 66);
    ctx.beginPath();
    ctx.ellipse(50, 36, 16, 10, -0.5, 0, Math.PI * 2);
    ctx.ellipse(78, 36, 16, 10, 0.5, 0, Math.PI * 2);
    ctx.fill();
  },
  star(ctx, size) {
    ctx.translate(size / 2, size / 2);
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = Math.PI / 2 + (i * Math.PI) / 5;
      const radius = i % 2 === 0 ? size * 0.36 : size * 0.15;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  },
  ball(ctx, size) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.3, 0, Math.PI * 2);
    ctx.fill();
  },
};

const starDecoKinds = ['bell', 'gift', 'star', 'ball'];
const starDecoShapes = {};
for (const kind of starDecoKinds) {
  starDecoShapes[kind] = sampleParticleShape(starShapeDrawers[kind], 96, 2);
}

const starDecoPalette = [
  0xe0485e, 0xf2c463, 0x63c9a8, 0x86bdff, 0xfff0d2, 0xff9ab0,
];
const starDecoPositions = [];
const starDecoColors = [];
const starDecoSizes = [];
const starDecoPhases = [];
const starDecoCount = isMobile ? 10 : 16;
for (let i = 0; i < starDecoCount; i += 1) {
  const kind = starDecoKinds[i % starDecoKinds.length];
  const shape = starDecoShapes[kind];
  const t = range(0.12, 0.88);
  const y = 2.45 + t * 20.7;
  const baseRadius = 6.9 * Math.pow(1 - t, 0.82) + 0.18;
  const angle = rand() * Math.PI * 2;
  const radius = baseRadius * range(1.02, 1.07);
  const centerX = Math.sin(angle) * radius;
  const centerZ = Math.cos(angle) * radius;
  const rightX = Math.cos(angle);
  const rightZ = -Math.sin(angle);
  const normalX = Math.sin(angle);
  const normalZ = Math.cos(angle);
  const scale = range(0.8, 1.05);
  const baseColor = new THREE.Color(
    starDecoPalette[i % starDecoPalette.length],
  );
  for (const point of shape) {
    starDecoPositions.push(
      centerX +
        rightX * point.x * scale +
        normalX * range(-0.015, 0.03) +
        range(-0.008, 0.008),
      y + point.y * scale + range(-0.008, 0.008),
      centerZ +
        rightZ * point.x * scale +
        normalZ * range(-0.015, 0.03) +
        range(-0.008, 0.008),
    );
    const color = baseColor.clone().multiplyScalar(range(0.82, 1.18));
    starDecoColors.push(color.r, color.g, color.b);
    starDecoSizes.push(range(0.026, 0.05));
    starDecoPhases.push(rand() * Math.PI * 2);
  }
}

const starDecoGeometry = new THREE.BufferGeometry();
starDecoGeometry.setAttribute(
  'position',
  new THREE.Float32BufferAttribute(starDecoPositions, 3),
);
starDecoGeometry.setAttribute(
  'aColor',
  new THREE.Float32BufferAttribute(starDecoColors, 3),
);
starDecoGeometry.setAttribute(
  'aSize',
  new THREE.Float32BufferAttribute(starDecoSizes, 1),
);
starDecoGeometry.setAttribute(
  'aPhase',
  new THREE.Float32BufferAttribute(starDecoPhases, 1),
);
const starDecoMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
  },
  vertexShader: `
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aPhase;
    uniform float uTime;
    uniform float uOpacity;
    uniform float uPixelRatio;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec3 p = position;
      p.x += sin(uTime * 0.7 + aPhase) * 0.01;
      p.z += cos(uTime * 0.6 + aPhase * 1.3) * 0.01;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(aSize * uPixelRatio * (150.0 / max(2.0, -mv.z)), 0.55, 7.5);
      vColor = aColor;
      vAlpha = uOpacity * (0.68 + 0.3 * sin(uTime * 2.4 + aPhase * 3.0));
    }
  `,
  fragmentShader: `
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      float alpha = smoothstep(0.5, 0.12, d) * vAlpha;
      if (alpha < 0.012) discard;
      gl_FragColor = vec4(vColor, alpha);
    }
  `,
});
const starDecoParticles = new THREE.Points(
  starDecoGeometry,
  starDecoMaterial,
);
starDecoParticles.frustumCulled = false;
starScene.add(starDecoParticles);


function makeStarEmblemTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const glow = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  glow.addColorStop(0, 'rgba(248,253,255,1)');
  glow.addColorStop(0.18, 'rgba(255,224,160,.72)');
  glow.addColorStop(0.56, 'rgba(245,178,70,.2)');
  glow.addColorStop(1, 'rgba(226,150,48,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.translate(size / 2, size / 2);
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? size * 0.39 : size * 0.155;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const starGradient = ctx.createLinearGradient(0, -size * 0.4, 0, size * 0.4);
  starGradient.addColorStop(0, '#fffdf2');
  starGradient.addColorStop(0.48, '#ffe6a8');
  starGradient.addColorStop(1, '#e8a63f');
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = starGradient;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.shadowColor = 'rgba(255,206,120,.95)';
  ctx.shadowBlur = 26;
  ctx.strokeStyle = 'rgba(255,248,214,.98)';
  ctx.lineWidth = 7;
  ctx.stroke();

  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const starEmblemTexture = makeStarEmblemTexture();
const starGroup = new THREE.Group();
starGroup.visible = false;
const starCore = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: starEmblemTexture,
    color: 0xffe9bd,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  }),
);
starCore.scale.set(1.5, 1.5, 1);
const starHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffb45c,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  }),
);
starHalo.scale.set(3.0, 3.0, 1);
starGroup.add(starCore, starHalo);
starScene.add(starGroup);

const impactFlash = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffd08a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  }),
);
impactFlash.position.set(0, 24.4, 0);
impactFlash.scale.set(6, 6, 1);
starScene.add(impactFlash);

const starTrailCount = 24;
const starTrailHistory = [];
const starTrailPositions = new Float32Array(starTrailCount * 3);
const starTrailGeometry = new THREE.BufferGeometry();
starTrailGeometry.setAttribute('position', new THREE.BufferAttribute(starTrailPositions, 3));
const starTrail = new THREE.Line(
  starTrailGeometry,
  new THREE.LineBasicMaterial({
    color: 0xffd17b,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
);
starTrail.frustumCulled = false;
starTrail.visible = false;
starScene.add(starTrail);

const starBurstCount = 120;
const starBurstPositions = new Float32Array(starBurstCount * 3);
const starBurstVelocities = new Float32Array(starBurstCount * 3);
const starBurstGeometry = new THREE.BufferGeometry();
starBurstGeometry.setAttribute(
  'position',
  new THREE.BufferAttribute(starBurstPositions, 3),
);
const starBurstMaterial = new THREE.PointsMaterial({
  map: glowTexture,
  color: 0xffd28a,
  size: 0.7,
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  sizeAttenuation: true,
});
const starBurst = new THREE.Points(starBurstGeometry, starBurstMaterial);
starBurst.visible = false;
starBurst.frustumCulled = false;
starScene.add(starBurst);
let starBurstLife = -1;

const starComposer = new EffectComposer(renderer);
starComposer.setSize(window.innerWidth, window.innerHeight);
starComposer.addPass(new RenderPass(starScene, starCamera));
const starBloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  isMobile ? 0.2 : 0.24,
  0.42,
  0.92,
);
starComposer.addPass(starBloom);
starComposer.addPass(new OutputPass());

const starTimeline = {
  elapsed: 0,
  startTime: performance.now(),
  impacted: false,
  finalShown: false,
  captionKey: '',
};
let starModeActive = false;
let starTransitioning = false;
let starSkipVisible = true;

function starBezier(t) {
  const start = new THREE.Vector3(16, 45, 16);
  const control = new THREE.Vector3(6, 32, 7);
  const end = new THREE.Vector3(0, 24.45, 0);
  const u = 1 - t;
  return new THREE.Vector3(
    u * u * start.x + 2 * u * t * control.x + t * t * end.x,
    u * u * start.y + 2 * u * t * control.y + t * t * end.y,
    u * u * start.z + 2 * u * t * control.z + t * t * end.z,
  );
}

function triggerStarImpact() {
  starTimeline.impacted = true;
  starGroup.position.set(0, 24.45, 0);
  starTopLight.intensity = 7;
  impactFlash.visible = true;
  impactFlash.material.opacity = 0.7;
  impactFlash.scale.set(3.2, 3.2, 1);
  for (let i = 0; i < starBurstCount; i += 1) {
    starBurstPositions[i * 3] = 0;
    starBurstPositions[i * 3 + 1] = 24.45;
    starBurstPositions[i * 3 + 2] = 0;
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(range(-0.75, 0.95));
    const speed = range(2, 8);
    starBurstVelocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
    starBurstVelocities[i * 3 + 1] = Math.cos(phi) * speed;
    starBurstVelocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
  }
  starBurstGeometry.attributes.position.needsUpdate = true;
  starBurst.material.opacity = 1;
  starBurst.visible = true;
  starBurstLife = 0;
  starTrail.visible = false;
  if (audio.enabled) {
    audio.chime(1.1);
    window.setTimeout(() => audio.chime(0.7), 220);
  }
}

function updateStarBurst(dt) {
  if (starBurstLife < 0) return;
  starBurstLife += dt;
  const position = starBurstGeometry.attributes.position.array;
  for (let i = 0; i < starBurstCount; i += 1) {
    position[i * 3] += starBurstVelocities[i * 3] * dt;
    position[i * 3 + 1] += starBurstVelocities[i * 3 + 1] * dt;
    position[i * 3 + 2] += starBurstVelocities[i * 3 + 2] * dt;
    starBurstVelocities[i * 3] *= 0.975;
    starBurstVelocities[i * 3 + 1] = starBurstVelocities[i * 3 + 1] * 0.975 - 1.6 * dt;
    starBurstVelocities[i * 3 + 2] *= 0.975;
  }
  starBurstGeometry.attributes.position.needsUpdate = true;
  starBurst.material.opacity = Math.max(0, 1 - starBurstLife / 1.45);
  if (starBurstLife > 1.5) {
    starBurst.visible = false;
    starBurstLife = -1;
  }
}

function setStarCaption() {
  const t = starTimeline.elapsed;
  let phase;
  let title;
  if (t < 1.9) {
    phase = '初雪落白';
    title = '雪落在没有声音的夜里。';
  } else if (t < 4.75) {
    phase = '星屑汇聚';
    title = '万千片雪，正沿着同一个愿望聚拢。';
  } else if (t < 6.9) {
    phase = '星落';
    title = '抬头，星星正在赶来。';
  } else {
    phase = '树成';
    title = '今夜的树顶，替你把光留住了。';
  }
  const key = `${phase}|${title}`;
  if (key !== starTimeline.captionKey) {
    starTimeline.captionKey = key;
    if (starPhase) starPhase.textContent = phase;
    if (starTitle) starTitle.textContent = title;
  }
  if (starProgressFill) {
    starProgressFill.style.width = `${Math.min(100, (t / 7.4) * 100)}%`;
  }
  if (t >= 7.1 && starSkipVisible) {
    starSkipVisible = false;
    starSkipButton.style.opacity = '0';
    starSkipButton.style.pointerEvents = 'none';
  }
}

function resetStarSequence() {
  starTimeline.elapsed = 0;
  starTimeline.startTime = performance.now();
  starTimeline.impacted = false;
  starTimeline.finalShown = false;
  starTimeline.captionKey = '';
  starParticleMaterial.uniforms.uFormation.value = 0;
  starParticleMaterial.uniforms.uTextProgress.value = 0;
  starParticleMaterial.uniforms.uTime.value = 0;
  starGroup.visible = false;
  starGroup.position.set(16, 45, 16);
  starTrail.visible = false;
  starTrailHistory.length = 0;
  starBurst.visible = false;
  starBurstLife = -1;
  impactFlash.visible = false;
  impactFlash.material.opacity = 0;
  starOrnaments.material.opacity = 0;
  starTopLight.intensity = 0;
  starBaseGlow.material.opacity = 0;
  starView.radiusTarget = STAR_DEFAULT_RADIUS;
  starView.idle = 0;
  starZoomHoldUntil = 0;
  starZoomQueued = 0;
  starBestHoldUsed = false;
  starButtonReset();
  setStarCaption();
}

function starButtonReset() {
  starSkipVisible = true;
  starSkipButton.style.opacity = '';
  starSkipButton.style.pointerEvents = '';
}

function updateStarCamera(dt) {
  if (!starView.dragging) {
    starView.thetaTarget += starView.thetaVelocity;
    starView.phiTarget += starView.phiVelocity;
    starView.thetaVelocity *= 0.93;
    starView.phiVelocity *= 0.93;
    starView.idle += dt;
    if (starView.idle > 7 && !reduceMotion) {
      starView.thetaTarget += dt * 0.014;
    }
  } else {
    starView.idle = 0;
  }
  starView.phiTarget = clamp(starView.phiTarget, 1.1, 1.55);
  starView.radiusTarget = clamp(starView.radiusTarget, STAR_MIN_RADIUS, STAR_MAX_RADIUS);
  const smoothing = 1 - Math.pow(0.001, dt);
  starView.theta = lerp(starView.theta, starView.thetaTarget, smoothing);
  starView.phi = lerp(starView.phi, starView.phiTarget, smoothing);
  starView.radius = lerp(starView.radius, starView.radiusTarget, smoothing);
  const horizontal = Math.sin(starView.phi) * starView.radius;
  starCamera.position.set(
    starTarget.x + Math.sin(starView.theta) * horizontal,
    starTarget.y + Math.cos(starView.phi) * starView.radius,
    starTarget.z + Math.cos(starView.theta) * horizontal,
  );
  starCamera.lookAt(starTarget);
}

function updateStarScene(dt) {
  const t = Math.max(0, (performance.now() - starTimeline.startTime) / 1000);
  starTimeline.elapsed = t;
  updateStarCamera(dt);
  starParticleMaterial.uniforms.uTime.value = t;
  starSnowMaterial.uniforms.uTime.value = t;
  starAuroraMaterial.uniforms.uTime.value = t;
  starHazeMaterial.uniforms.uTime.value = t;
  const formation = smoothstep(1.9, 5.15, t);
  const sequenceReady = t >= 5.15;
  const treeLevel = sequenceReady
    ? 1 - smoothstep(TREE_FADE_START, TREE_FADE_END, starView.radius)
    : formation;
  const textLevel = sequenceReady
    ? smoothstep(TEXT_FORM_START, TEXT_FORM_END, starView.radius)
    : 0;
  starParticleMaterial.uniforms.uFormation.value = treeLevel;
  starParticleMaterial.uniforms.uTextProgress.value = textLevel;
  starCamera.updateMatrixWorld();
  starParticleMaterial.uniforms.uTextRight.value.setFromMatrixColumn(starCamera.matrixWorld, 0);
  starParticleMaterial.uniforms.uTextUp.value.setFromMatrixColumn(starCamera.matrixWorld, 1);
  const reflectionUniforms = starReflectionMaterial.uniforms;
  reflectionUniforms.uTime.value = t;
  reflectionUniforms.uFormation.value = treeLevel;
  reflectionUniforms.uTextProgress.value = textLevel;
  reflectionUniforms.uTextRight.value.copy(starParticleMaterial.uniforms.uTextRight.value);
  reflectionUniforms.uTextUp.value.copy(starParticleMaterial.uniforms.uTextUp.value);
  reflectionUniforms.uPixelRatio.value = starParticleMaterial.uniforms.uPixelRatio.value;
  reflectionUniforms.uAlphaScale.value = 0.55 * treeLevel;
  starTrunkMaterial.uniforms.uTime.value = t;
  starTrunkMaterial.uniforms.uPixelRatio.value =
    starParticleMaterial.uniforms.uPixelRatio.value;
  starTrunkMaterial.uniforms.uOpacity.value = smoothstep(0.06, 0.42, treeLevel);
  starDecoMaterial.uniforms.uTime.value = t;
  starDecoMaterial.uniforms.uPixelRatio.value =
    starParticleMaterial.uniforms.uPixelRatio.value;
  starDecoMaterial.uniforms.uOpacity.value =
    smoothstep(4.2, 5.4, t) * treeLevel;
  starOrnaments.material.opacity = smoothstep(4.35, 5.5, t) * 0.88 * treeLevel;
  starBaseGlow.material.opacity =
    treeLevel * 0.17 + Math.sin(t * 0.8) * 0.012 * treeLevel;
  starSkyPoints.rotation.y += dt * 0.003;

  if (t >= 4.65 && treeLevel > 0.03) {
    const p = clamp((t - 4.65) / 1.95, 0, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    const point = starBezier(eased);
    starGroup.visible = true;
    starGroup.position.copy(point);
    starGroup.scale.setScalar(0.9 + eased * 0.22);
    starHalo.material.opacity = 0.22 + Math.sin(t * 3.2) * 0.05;
    const trailPoint = point.clone();
    starTrailHistory.unshift(trailPoint);
    if (starTrailHistory.length > starTrailCount) starTrailHistory.pop();
    for (let i = 0; i < starTrailCount; i += 1) {
      const trailPoint_ = starTrailHistory[i] || trailPoint;
      starTrailPositions[i * 3] = trailPoint_.x;
      starTrailPositions[i * 3 + 1] = trailPoint_.y;
      starTrailPositions[i * 3 + 2] = trailPoint_.z;
    }
    starTrailGeometry.setDrawRange(0, Math.max(2, starTrailHistory.length));
    starTrailGeometry.attributes.position.needsUpdate = true;
    starTrail.visible = starTrailHistory.length > 1;
    if (p >= 1 && !starTimeline.impacted) triggerStarImpact();
  }

  if (starTimeline.impacted) {
    starGroup.position.set(0, 24.45, 0);
    const pulse = 1 + Math.sin(t * 2.2) * 0.08;
    const starFade = smoothstep(0.18, 0.6, treeLevel);
    starHalo.scale.set(3.0 * pulse, 3.0 * pulse, 1);
    starCore.material.opacity = starFade;
    starHalo.material.opacity =
      (0.22 + Math.sin(t * 3.2) * 0.05) * starFade;
    starGroup.visible = starFade > 0.02;
    impactFlash.material.opacity = Math.max(0, impactFlash.material.opacity - dt * 1.4);
    impactFlash.scale.multiplyScalar(1 + dt * 0.65);
    if (impactFlash.material.opacity <= 0) impactFlash.visible = false;
    starTopLight.intensity = lerp(
      starTopLight.intensity,
      (3.4 + Math.sin(t * 1.8) * 0.6) * treeLevel,
      0.08,
    );
    updateStarBurst(dt);
    if (t >= 7.1 && !starTimeline.finalShown) {
      starTimeline.finalShown = true;
      if (audio.enabled) audio.chime(0.65);
    }
  }
  if (treeLevel <= 0.03) {
    starGroup.visible = false;
    starTrail.visible = false;
    starTopLight.intensity = 0;
  }
  setStarCaption();
}

const starModeButton = document.querySelector('#star-mode-btn');
const starUi = document.querySelector('#star-ui');
const starInteraction = document.querySelector('#star-interaction');
const starBackButton = document.querySelector('#star-back');
const starReplayButton = document.querySelector('#star-replay');
const starSkipButton = document.querySelector('#star-skip');
const starPhase = document.querySelector('#star-phase');
const starTitle = document.querySelector('#star-title');
const starProgressFill = document.querySelector('#star-progress-fill');
const starZoomHint = document.querySelector('#star-zoom-hint');
const modeFade = document.querySelector('#mode-fade');
let starZoomHoldUntil = 0;
let starBestHoldUsed = false;
let starZoomQueued = 0;
let starZoomHintTimer = null;

function showStarZoomHint() {
  if (!starZoomHint) return;
  starZoomHint.classList.add('is-visible');
  clearTimeout(starZoomHintTimer);
  starZoomHintTimer = setTimeout(() => {
    starZoomHint.classList.remove('is-visible');
  }, 900);
  if (audio.enabled) audio.chime(0.35);
}

function applyStarZoom(next) {
  const now = performance.now();
  next = clamp(next, STAR_MIN_RADIUS, STAR_MAX_RADIUS);
  const previous = starView.radiusTarget;
  if (now < starZoomHoldUntil) {
    starZoomQueued += next - previous;
    return;
  }
  if (
    starBestHoldUsed &&
    (previous > STAR_BEST_RADIUS + 4 || previous < STAR_BEST_RADIUS - 4)
  ) {
    starBestHoldUsed = false;
  }
  const crossingOut =
    previous < STAR_BEST_RADIUS && next >= STAR_BEST_RADIUS;
  const crossingIn =
    previous > STAR_BEST_RADIUS && next <= STAR_BEST_RADIUS;
  if (!starBestHoldUsed && (crossingOut || crossingIn)) {
    starView.radiusTarget = STAR_BEST_RADIUS;
    starBestHoldUsed = true;
    starZoomHoldUntil = now + 520;
    starZoomQueued = next - STAR_BEST_RADIUS;
    showStarZoomHint();
    window.setTimeout(() => {
      if (!starZoomQueued) return;
      starView.radiusTarget = clamp(
        starView.radiusTarget + starZoomQueued,
        STAR_MIN_RADIUS,
        STAR_MAX_RADIUS,
      );
      starZoomQueued = 0;
    }, 540);
    return;
  }
  starView.radiusTarget = clamp(
    next + starZoomQueued,
    STAR_MIN_RADIUS,
    STAR_MAX_RADIUS,
  );
  starZoomQueued = 0;
}

function enterStarMode() {
  if (starModeActive || starTransitioning) return;
  starTransitioning = true;
  closeStory();
  document.body.classList.remove('photo-mode');
  modeFade.classList.add('is-on');
  window.setTimeout(() => {
    starModeActive = true;
    starView.theta = 0.2;
    starView.phi = 1.405;
    starView.radius = 52;
    starView.thetaTarget = 0.2;
    starView.phiTarget = 1.405;
    starView.radiusTarget = STAR_DEFAULT_RADIUS;
    starView.thetaVelocity = 0;
    starView.phiVelocity = 0;
    starView.idle = 0;
    document.body.classList.add('star-mode');
    starUi.classList.add('is-open');
    starUi.setAttribute('aria-hidden', 'false');
    resetStarSequence();
    window.setTimeout(() => {
      modeFade.classList.remove('is-on');
      starTransitioning = false;
    }, 80);
  }, 540);
}

function exitStarMode() {
  if (!starModeActive || starTransitioning) return;
  starTransitioning = true;
  modeFade.classList.add('is-on');
  window.setTimeout(() => {
    starModeActive = false;
    document.body.classList.remove('star-mode');
    starUi.classList.remove('is-open');
    starUi.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => {
      modeFade.classList.remove('is-on');
      starTransitioning = false;
    }, 80);
  }, 540);
}

function skipStarSequence() {
  if (!starModeActive) return;
  starTimeline.startTime = performance.now() - 7500;
  starTimeline.elapsed = 7.5;
  if (!starTimeline.impacted) {
    starParticleMaterial.uniforms.uFormation.value = 1;
    starGroup.visible = true;
    triggerStarImpact();
  }
  setStarCaption();
}

starModeButton.addEventListener('click', enterStarMode);
starBackButton.addEventListener('click', exitStarMode);
starReplayButton.addEventListener('click', () => {
  resetStarSequence();
});
starSkipButton.addEventListener('click', skipStarSequence);

const starPointers = new Map();
let starPointerStart = null;
let starPinchStart = 0;
let starPinchRadius = 0;

starInteraction.addEventListener('pointerdown', (event) => {
  starInteraction.setPointerCapture(event.pointerId);
  starPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  starPointerStart = { x: event.clientX, y: event.clientY, moved: 0 };
  if (starPointers.size === 1) {
    starView.dragging = true;
    starView.thetaVelocity = 0;
    starView.phiVelocity = 0;
    starView.idle = 0;
    starInteraction.classList.add('is-dragging');
  } else if (starPointers.size === 2) {
    starView.dragging = false;
    const points = [...starPointers.values()];
    starPinchStart = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    starPinchRadius = starView.radiusTarget;
    starInteraction.classList.remove('is-dragging');
  }
});

starInteraction.addEventListener('pointermove', (event) => {
  const previous = starPointers.get(event.pointerId);
  if (!previous) return;
  const dx = event.clientX - previous.x;
  const dy = event.clientY - previous.y;
  starPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (starPointers.size === 2) {
    const points = [...starPointers.values()];
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    if (starPinchStart > 0) {
      applyStarZoom(starPinchRadius * (starPinchStart / Math.max(20, distance)));
    }
    return;
  }
  if (starView.dragging) {
    starView.thetaTarget -= dx * 0.0042;
    starView.phiTarget -= dy * 0.0036;
    starView.thetaVelocity = -dx * 0.0004;
    starView.phiVelocity = -dy * 0.0003;
    starView.idle = 0;
  }
});

function endStarPointer(event) {
  starPointers.delete(event.pointerId);
  starView.dragging = false;
  starPinchStart = 0;
  starInteraction.classList.remove('is-dragging');
}
starInteraction.addEventListener('pointerup', endStarPointer);
starInteraction.addEventListener('pointercancel', endStarPointer);
starInteraction.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    applyStarZoom(starView.radiusTarget + event.deltaY * 0.022);
    starView.idle = 0;
  },
  { passive: false },
);

window.addEventListener('resize', () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  starCamera.aspect = width / height;
  starCamera.updateProjectionMatrix();
  starComposer.setSize(width, height);
  const pixelRatio = renderer.getPixelRatio();
  starParticleMaterial.uniforms.uPixelRatio.value = pixelRatio;
  starSnowMaterial.uniforms.uPixelRatio.value = pixelRatio;
  starReflectionMaterial.uniforms.uPixelRatio.value = pixelRatio;
  starTrunkMaterial.uniforms.uPixelRatio.value = pixelRatio;
  starDecoMaterial.uniforms.uPixelRatio.value = pixelRatio;
});

/* -------------------------------------------------------------------------- */
/*                                  Animation                                 */
/* -------------------------------------------------------------------------- */

let elapsed = 0;
let lastFrameTime = performance.now();

function updateScene(dt) {
  elapsed += dt;

  updateCamera(dt);

  sky.material.uniforms.uTime.value = elapsed;
  animated.stars.uniforms.uTime.value = elapsed;
  animated.aurora.uniforms.uTime.value = elapsed;
  skyWish.material.opacity = 0.84 + Math.sin(elapsed * 0.7) * 0.06;
  animated.snow.uniforms.uTime.value = elapsed;
  sparkleMaterial.uniforms.uTime.value = elapsed;

  const snowTarget = snowOn ? 1 : 0;
  animated.snow.uniforms.uFade.value = lerp(
    animated.snow.uniforms.uFade.value,
    snowTarget,
    1 - Math.pow(0.02, dt),
  );
  animated.iceGlow.material.opacity = 0.085 + Math.sin(elapsed * 0.6) * 0.018;
  moonGlow.material.opacity = 0.29 + Math.sin(elapsed * 0.32) * 0.025;

  if (animated.starTopper) {
    const topper = animated.starTopper;
    topper.mesh.quaternion.copy(camera.quaternion);
    topper.mesh.rotateZ(Math.sin(elapsed * 0.48) * 0.035);
    const pulse = 1 + Math.sin(elapsed * 1.1) * 0.035;
    topper.halo.scale.set(3.4 * pulse, 3.4 * pulse, 1);
    topper.halo.material.opacity = 0.36 + Math.sin(elapsed * 1.2) * 0.07;
    starLight.intensity = 16 + Math.sin(elapsed * 1.3) * 3.5;
  }

  for (const entry of interactives) {
    if (entry.kind === 'gift' || entry.kind === 'giftSlot') continue;
    const hoverFactor = entry === hoveredEntry ? (entry.kind === 'star' ? 1.1 : 1.07) : 1;
    const s = entry.baseScale.x * hoverFactor;
    entry.root.scale.x = lerp(entry.root.scale.x, s, 1 - Math.pow(0.001, dt));
    entry.root.scale.y = entry.root.scale.x;
    entry.root.scale.z = entry.root.scale.x;
  }

  for (const entry of animated.ornaments) {
    const ornament = entry.ornament;
    if (!ornament) continue;
    const baseOpacity = entry.kind === 'wish' ? 0.64 : 0.38;
    ornament.halo.material.opacity =
      baseOpacity + Math.sin(elapsed * 1.25 + ornament.phase) * (entry.kind === 'wish' ? 0.13 : 0.09);
    ornament.material.emissiveIntensity =
      (entry.kind === 'wish' ? 1.15 : 0.62) + Math.sin(elapsed * 1.4 + ornament.phase) * 0.12;
    if (entry.kind === 'wish') {
      entry.root.position.y =
        entry.basePosition.y + Math.sin(elapsed * 0.9 + ornament.phase) * 0.028;
    }
  }

  for (const entry of animated.gifts) {
    const gift = entry.gift;
    gift.open = lerp(gift.open, gift.target, 1 - Math.pow(0.0015, dt));
    gift.lid.position.y = gift.baseY + 0.02 + gift.open * 0.42;
    gift.lid.rotation.z = gift.open * 0.045;
    gift.lid.rotation.x = gift.open * -0.025;
    if (entry.item) {
      const scale = lerp(entry.item.scale.x, 1, 1 - Math.pow(0.001, dt));
      entry.item.scale.setScalar(scale);
    }
  }

  updateWishBursts(dt);
  updateWishFlashes(dt);
}

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;
  if (starModeActive) {
    renderer.toneMappingExposure = 1.0;
    updateStarScene(dt);
    starComposer.render();
  } else {
    renderer.toneMappingExposure = 1.08;
    updateScene(dt);
    composer.render();
  }
}

enterExperience();
updateCamera(0);
animate();

window.__FROZEN_LAKE__ = {
  THREE,
  scene,
  camera,
  renderer,
  interactives,
  view,
  starView,
  enter: enterExperience,
  enterStar: enterStarMode,
  exitStar: exitStarMode,
  resetStar: resetStarSequence,
  setStarRadius(radius) {
    const next = clamp(Number(radius) || STAR_DEFAULT_RADIUS, STAR_MIN_RADIUS, STAR_MAX_RADIUS);
    starView.radius = next;
    starView.radiusTarget = next;
    starView.idle = 0;
  },
  seekStar(seconds) {
    if (!starModeActive) return;
    const t = clamp(Number(seconds) || 0, 0, 12);
    starTimeline.startTime = performance.now() - t * 1000;
    starTimeline.elapsed = t;
    starTimeline.impacted = false;
    starTimeline.finalShown = false;
    starTimeline.captionKey = '';
    starParticleMaterial.uniforms.uFormation.value = smoothstep(1.9, 5.15, t);
    starGroup.visible = t >= 4.65;
    starTrail.visible = false;
    starTrailHistory.length = 0;
    starBurst.visible = false;
    starBurstLife = -1;
    impactFlash.visible = false;
    impactFlash.material.opacity = 0;
  starOrnaments.material.opacity = 0;
    starTopLight.intensity = 0;
    starBaseGlow.material.opacity = 0;
    if (t >= 6.6) {
      starGroup.position.set(0, 24.45, 0);
      triggerStarImpact();
    }
    setStarCaption();
  },
  openIndex(index) {
    const entry = interactives.find((item) => item.index === index);
    if (entry) openEntry(entry);
    return Boolean(entry);
  },
  openTitle(title) {
    const entry = interactives.find((item) => item.title === title);
    if (entry) openEntry(entry);
    return Boolean(entry);
  },
  state() {
    return {
      started,
      storyOpen: storyIsOpen,
      zoom: Math.round((defaultRadius / view.radiusTarget) * 100),
      wishes: wishList.length,
      giftSlotsFilled: giftSlots.filter((slot) => slot.filled).length,
      interactives: interactives.length,
      audio: audio.enabled,
      snow: snowOn,
      musicPlaying: !music.paused,
      musicVolume: musicVolumePercent,
      musicDuration: Number.isFinite(music.duration)
        ? Math.round(music.duration)
        : 0,
      treeModel: treeModelReady,
      starMode: starModeActive,
      starElapsed: Number(starTimeline.elapsed.toFixed(2)),
      starRadius: Number(starView.radius.toFixed(2)),
      starTarget: Number(starView.radiusTarget.toFixed(2)),
      starFormation: Number(
        starParticleMaterial.uniforms.uFormation.value.toFixed(2),
      ),
      starText: Number(starParticleMaterial.uniforms.uTextProgress.value.toFixed(2)),
    };
  },
  resetView,
  closeStory,
  setPhotoMode,
  openWishModal,
};
