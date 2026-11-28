import * as THREE from 'three';
import { CLUE_CRYSTALS, NPCS, REGIONS } from '../data/knowledgeData';
import type { RegionId } from '../types/game';
import { animateCharacterRig, CharacterArchetype, CharacterRig, createStylizedCharacter } from './character';
import { ColliderCircle, groundHeightAt, pathFactorAt } from './terrain';
import {
  createClockFaceTexture,
  createCobbleTextureSet,
  createMarbleTextureSet,
  createRoofShingleTextureSet,
  createSignTexture,
  createWaterNormalTexture,
  createWoodTextureSet,
} from './textures';

export interface InteractableTarget {
  id: string;
  kind: 'npc' | 'clue' | 'coop_pillar';
  label: string;
  sublabel: string;
  position: THREE.Vector3;
  radius: number;
  regionId: RegionId;
  questId?: string;
  clueId?: string;
  pillarIndex?: 1 | 2;
}

export interface WorldRefs {
  colliders: ColliderCircle[];
  interactables: InteractableTarget[];
  npcRigs: { id: string; rig: CharacterRig; basePos: THREE.Vector3; baseYaw: number }[];
  crystalMeshes: Map<string, THREE.Group>;
  regionGates: Map<RegionId, THREE.Group>;
  coopRings: { ring1: THREE.Mesh; ring2: THREE.Mesh };
  skyMat: THREE.ShaderMaterial;
  cloudMat: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshPhysicalMaterial;
  update: (
    elapsed: number,
    delta: number,
    unlockedRegions: Set<RegionId>,
    collectedClues: Set<string>,
    nightFactor?: number
  ) => void;
  dispose: () => void;
}

function createSkyDome(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const geo = new THREE.SphereGeometry(260, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x2d74c4) },
      midColor: { value: new THREE.Color(0x7cc4f0) },
      horizonColor: { value: new THREE.Color(0xdcf0fa) },
      sunsetColor: { value: new THREE.Color(0xff8e47) },
      sunDir: { value: new THREE.Vector3(0.55, 0.45, 0.35).normalize() },
      sunGlow: { value: 1.0 },
      sunsetTint: { value: 0.0 },
      moonDir: { value: new THREE.Vector3(-0.55, -0.45, -0.35).normalize() },
      moonGlow: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunsetColor;
      uniform vec3 sunDir;
      uniform float sunGlow;
      uniform float sunsetTint;
      uniform vec3 moonDir;
      uniform float moonGlow;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.26, 0.86, h));

        // Directional dawn/dusk horizon glow toward sun azimuth
        float sunAmt = max(dot(dir, sunDir), 0.0);
        float horizonBand = 1.0 - smoothstep(0.0, 0.42, h);
        col = mix(col, sunsetColor, sunsetTint * horizonBand * (0.35 + 0.65 * pow(sunAmt, 2.2)));

        // Solar corona & soft sun disc when above horizon (kept gentle to avoid bloom blowout)
        float sunVis = smoothstep(-0.08, 0.08, sunDir.y) * sunGlow;
        col += mix(vec3(1.0, 0.92, 0.72), vec3(1.0, 0.65, 0.35), sunsetTint) * pow(sunAmt, 20.0) * 0.22 * sunVis;
        col += vec3(1.0, 0.96, 0.86) * pow(sunAmt, 200.0) * 0.45 * sunVis;

        // Soft lunar sky glow around moon
        float moonAmt = max(dot(dir, moonDir), 0.0);
        float moonVis = smoothstep(-0.06, 0.12, moonDir.y) * moonGlow;
        col += vec3(0.55, 0.72, 1.0) * pow(moonAmt, 16.0) * 0.22 * moonVis;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  return { mesh, mat };
}

export function buildKnowledgeIslandWorld(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): WorldRefs {
  const colliders: ColliderCircle[] = [];
  const interactables: InteractableTarget[] = [];
  const npcRigs: { id: string; rig: CharacterRig; basePos: THREE.Vector3; baseYaw: number }[] = [];
  const crystalMeshes = new Map<string, THREE.Group>();
  const regionGates = new Map<RegionId, THREE.Group>();

  // Procedural PBR texture sets (Albedo sRGB + Tangent Normal Linear)
  const cobbleSet = createCobbleTextureSet(maxAnisotropy);
  const woodSet = createWoodTextureSet(maxAnisotropy, '#8d5b34');
  const darkWoodSet = createWoodTextureSet(maxAnisotropy, '#56361f');
  const marbleSet = createMarbleTextureSet(maxAnisotropy);
  const redRoofSet = createRoofShingleTextureSet(maxAnisotropy, '#8f3a2e');
  const slateRoofSet = createRoofShingleTextureSet(maxAnisotropy, '#334155');
  const waterNormalTex = createWaterNormalTexture(maxAnisotropy);
  const clockTex = createClockFaceTexture(maxAnisotropy);

  // Shared PBR Materials with crisp roughness contrast & balanced non-glaring stylized shading
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodSet.map,
    normalMap: woodSet.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.3,
    flatShading: true,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: darkWoodSet.map,
    normalMap: darkWoodSet.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.3,
    flatShading: true,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: cobbleSet.map,
    normalMap: cobbleSet.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.28,
    flatShading: true,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: marbleSet.map,
    normalMap: marbleSet.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.58,
    metalness: 0.05,
    envMapIntensity: 0.36,
    flatShading: true,
  });
  const redRoofMat = new THREE.MeshStandardMaterial({
    map: redRoofSet.map,
    normalMap: redRoofSet.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.3,
    flatShading: true,
  });
  const slateRoofMat = new THREE.MeshStandardMaterial({
    map: slateRoofSet.map,
    normalMap: slateRoofSet.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.72,
    metalness: 0.08,
    envMapIntensity: 0.34,
    flatShading: true,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdca414,
    roughness: 0.36,
    metalness: 0.85,
    clearcoat: 0.12,
    clearcoatRoughness: 0.35,
    envMapIntensity: 0.55,
    flatShading: true,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262f3d,
    roughness: 0.48,
    metalness: 0.72,
    envMapIntensity: 0.45,
    flatShading: true,
  });
  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xebe4d8,
    normalMap: marbleSet.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.24,
    flatShading: true,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xffb347,
    emissiveIntensity: 0.5,
    roughness: 0.25,
    flatShading: true,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0xffb85c,
    emissiveIntensity: 0.15,
    roughness: 0.25,
    metalness: 0.12,
    flatShading: true,
  });

  // 1. Sky Dome & Faceted Low-Poly Drifting Clouds (Image 5)
  const { mesh: sky, mat: skyMat } = createSkyDome();
  scene.add(sky);

  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf7ece2,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.16,
    flatShading: true,
    transparent: true,
    opacity: 0.92,
  });
  const clouds: { mesh: THREE.Group; speed: number; radius: number; angle: number }[] = [];
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2 + (p % 2) * 2.1, 1), cloudMat);
      puff.position.set((p - 1) * 4.4, ((p + i) % 2 - 0.5) * 1.1, (p % 2 - 0.5) * 2.0);
      puff.scale.set(1.35, 0.65, 1.0);
      cg.add(puff);
    }
    const angle = (i / 16) * Math.PI * 2;
    const radius = 105 + (i % 4) * 22;
    cg.position.set(Math.cos(angle) * radius, 42 + (i % 3) * 7, Math.sin(angle) * radius);
    cloudGroup.add(cg);
    clouds.push({ mesh: cg, speed: 0.008 + (i % 3) * 0.004, radius, angle });
  }
  scene.add(cloudGroup);

  // 2. Clean Stylized Cerulean Ocean Water + Shoreline Foam (Glare-Free)
  const waterGeo = new THREE.PlaneGeometry(540, 540, isSoftwareGl ? 36 : 84, isSoftwareGl ? 36 : 84);
  waterGeo.rotateX(-Math.PI / 2);
  const waterUniforms = { uTime: { value: 0 } };
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x168fd1,
    normalMap: waterNormalTex,
    normalScale: new THREE.Vector2(0.12, 0.12),
    roughness: 0.48,
    metalness: 0.02,
    clearcoat: 0.0,
    envMapIntensity: 0.24,
    flatShading: false,
    transparent: true,
    opacity: 0.93,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         varying vec3 vWaterWorld;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float wave = sin(transformed.x * 0.22 + uTime * 1.35) * 0.08 +
                      cos(transformed.z * 0.2 + uTime * 1.1) * 0.08;
         transformed.y += wave;
         vWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         varying vec3 vWaterWorld;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float shimmer = sin(vViewPosition.x * 0.3 + uTime * 1.6) * cos(vViewPosition.z * 0.3 - uTime * 1.2);
         diffuseColor.rgb += vec3(0.02, 0.05, 0.07) * max(shimmer, 0.0);
         float coastDist = length(vec2(vWaterWorld.x / 1.0, (vWaterWorld.z + 16.0) / 1.12));
         float shallow = smoothstep(106.0, 62.0, coastDist);
         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb + vec3(0.04, 0.13, 0.11), shallow * 0.55);
         float foamPulse = sin(coastDist * 0.55 - uTime * 2.2) * 0.5 + 0.5;
         float foamBand = smoothstep(82.0, 70.0, coastDist) * smoothstep(55.0, 68.0, coastDist);
         diffuseColor.rgb += vec3(0.28, 0.33, 0.36) * foamBand * (0.35 + 0.65 * foamPulse);`
      );
  };
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0.0;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // 3. Faceted Low-Poly Island Terrain with Terracotta Stepped Cliff Slopes (Image 5)
  const terrainSize = 250;
  const terrainSegs = isSoftwareGl ? 88 : 124;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cSand = new THREE.Color(0xe6c88a);
  const cGrass = new THREE.Color(0x74c443); // Bright sunlit meadow green (Image 5)
  const cForest = new THREE.Color(0x47963d);
  const cCliff = new THREE.Color(0x9e663d); // Terracotta stepped cliff face (Image 5)
  const cRock = new THREE.Color(0x8a8378);
  const cPath = new THREE.Color(0xd2a878);
  const tempCol = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = groundHeightAt(vx, vz);
    posAttr.setY(i, vy);

    const dhx = groundHeightAt(vx + 1.4, vz) - vy;
    const dhz = groundHeightAt(vx, vz + 1.4) - vy;
    const slope = Math.hypot(dhx, dhz) / 1.4;

    const pathF = pathFactorAt(vx, vz);
    if (vy < 1.35) {
      tempCol.copy(cSand);
    } else if (vy > 9.2) {
      tempCol.copy(cGrass).lerp(cRock, Math.min(1, (vy - 9.2) / 3.8));
    } else {
      const forestTint = vx < -20 && vz > -30 ? 0.56 : 0.18;
      tempCol.copy(cGrass).lerp(cForest, forestTint);
    }
    if (vy > 1.2 && pathF > 0.02) {
      tempCol.lerp(cPath, pathF * 0.85);
    }
    // Terracotta earthen cliff faces on steeper slopes (Image 5)
    if (vy > 0.4 && slope > 0.28) {
      const cliffBlend = Math.min(1, (slope - 0.28) / 0.35);
      tempCol.lerp(cCliff, cliffBlend * 0.9);
    }

    colors[i * 3] = tempCol.r;
    colors[i * 3 + 1] = tempCol.g;
    colors[i * 3 + 2] = tempCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.2,
    flatShading: true,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 4. Instanced Foliage & Rocks (Pines, Tropical Broadleaf, Coastal Palms, Bushes, Wildflowers, Grass Tufts)
  const pinePositions: { x: number; z: number; scale: number }[] = [];
  const broadleafPositions: { x: number; z: number; scale: number }[] = [];
  const palmPositions: { x: number; z: number; scale: number }[] = [];
  const bushPositions: { x: number; z: number; scale: number }[] = [];
  const flowerPositions: { x: number; z: number; scale: number }[] = [];
  const tuftPositions: { x: number; z: number; scale: number }[] = [];
  const rockPositions: { x: number; z: number; scale: number }[] = [];

  // Deterministic pseudo-random generator so world looks consistent across multiplayer clients!
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 280; i++) {
    const rx = (rand() - 0.5) * 190;
    const rz = (rand() - 0.5) * 200 - 12;
    const h = groundHeightAt(rx, rz);
    if (h < 1.1 || h > 11.8) continue;
    if (pathFactorAt(rx, rz) > 0.18) continue;

    // Keep plazas & pier clear
    const nearPlaza = REGIONS.some(
      (r) => Math.hypot(rx - r.center.x, rz - r.center.z) < (r.id === 'hutan_pengetahuan' ? 14.5 : 17.5)
    );
    if (nearPlaza) continue;
    if (Math.hypot(rx, rz - 42) < 11.5) continue;

    if (h < 2.2) {
      palmPositions.push({ x: rx, z: rz, scale: 0.9 + rand() * 0.38 });
      colliders.push({ x: rx, z: rz, radius: 0.55 });
    } else if (rx < -10 || h > 6.2) {
      pinePositions.push({ x: rx, z: rz, scale: 0.85 + rand() * 0.42 });
      colliders.push({ x: rx, z: rz, radius: 0.65 });
    } else {
      broadleafPositions.push({ x: rx, z: rz, scale: 0.88 + rand() * 0.4 });
      colliders.push({ x: rx, z: rz, radius: 0.65 });
    }
  }

  // Lush Bushes & Wildflowers & Grass Tufts
  for (let i = 0; i < 220; i++) {
    const rx = (rand() - 0.5) * 180;
    const rz = (rand() - 0.5) * 190 - 10;
    const h = groundHeightAt(rx, rz);
    if (h < 1.5 || h > 12.2) continue;
    if (pathFactorAt(rx, rz) > 0.25) continue;
    const nearPlaza = REGIONS.some((r) => Math.hypot(rx - r.center.x, rz - r.center.z) < 12.0);
    if (nearPlaza) continue;
    bushPositions.push({ x: rx, z: rz, scale: 0.65 + rand() * 0.7 });
  }

  for (let i = 0; i < 240; i++) {
    const rx = (rand() - 0.5) * 165;
    const rz = (rand() - 0.5) * 175 - 10;
    const h = groundHeightAt(rx, rz);
    if (h < 1.6 || h > 10.5) continue;
    if (pathFactorAt(rx, rz) > 0.35) continue;
    flowerPositions.push({ x: rx, z: rz, scale: 0.75 + rand() * 0.55 });
  }

  for (let i = 0; i < 420; i++) {
    const rx = (rand() - 0.5) * 180;
    const rz = (rand() - 0.5) * 190 - 10;
    const h = groundHeightAt(rx, rz);
    if (h < 1.5 || h > 11.5) continue;
    if (pathFactorAt(rx, rz) > 0.22) continue;
    tuftPositions.push({ x: rx, z: rz, scale: 0.7 + rand() * 0.65 });
  }

  for (let i = 0; i < 110; i++) {
    const rx = (rand() - 0.5) * 198;
    const rz = (rand() - 0.5) * 204 - 10;
    const h = groundHeightAt(rx, rz);
    if (h < 0.35 || h > 14.0) continue;
    if (pathFactorAt(rx, rz) > 0.25) continue;
    const nearPlaza = REGIONS.some((r) => Math.hypot(rx - r.center.x, rz - r.center.z) < 13);
    if (nearPlaza) continue;
    rockPositions.push({ x: rx, z: rz, scale: 0.7 + rand() * 0.95 });
  }

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.22,
    flatShading: true,
  });

  // 4A. Layered Stylized Pine & Teal-Spruce Trees (Image 5)
  if (pinePositions.length > 0) {
    const count = pinePositions.length;
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 3.0, 6);
    trunkGeo.translate(0, 1.5, 0);
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, darkWoodMat, count);
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;

    const cone1Geo = new THREE.ConeGeometry(1.95, 2.7, 7);
    cone1Geo.translate(0, 2.9, 0);
    const cone2Geo = new THREE.ConeGeometry(1.52, 2.4, 7);
    cone2Geo.translate(0, 4.15, 0);
    const cone3Geo = new THREE.ConeGeometry(1.08, 2.1, 7);
    cone3Geo.translate(0, 5.3, 0);
    const cone4Geo = new THREE.ConeGeometry(0.62, 1.6, 7);
    cone4Geo.translate(0, 6.25, 0);

    const c1 = new THREE.InstancedMesh(cone1Geo, foliageMat, count);
    const c2 = new THREE.InstancedMesh(cone2Geo, foliageMat, count);
    const c3 = new THREE.InstancedMesh(cone3Geo, foliageMat, count);
    const c4 = new THREE.InstancedMesh(cone4Geo, foliageMat, count);
    for (const cm of [c1, c2, c3, c4]) {
      cm.castShadow = true;
      cm.receiveShadow = true;
    }

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const pinePalettes = [0x3d8f44, 0x2f8776, 0x4ca346, 0x87c9bc]; // Green, pine teal, bright green, frosted sage (Image 5)

    pinePositions.forEach((tp, idx) => {
      const y = groundHeightAt(tp.x, tp.z);
      dummy.position.set(tp.x, y - 0.12, tp.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(tp.scale, tp.scale * 1.15, tp.scale);
      dummy.updateMatrix();

      trunkMesh.setMatrixAt(idx, dummy.matrix);
      c1.setMatrixAt(idx, dummy.matrix);
      c2.setMatrixAt(idx, dummy.matrix);
      c3.setMatrixAt(idx, dummy.matrix);
      c4.setMatrixAt(idx, dummy.matrix);

      tint.setHex(pinePalettes[idx % pinePalettes.length]).offsetHSL(0, 0, (rand() - 0.5) * 0.05);
      c1.setColorAt(idx, tint);
      c2.setColorAt(idx, tint.clone().offsetHSL(0, 0, 0.03));
      c3.setColorAt(idx, tint.clone().offsetHSL(0, 0, 0.06));
      c4.setColorAt(idx, tint.clone().offsetHSL(0, 0, 0.09));
    });

    for (const m of [trunkMesh, c1, c2, c3, c4]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    scene.add(trunkMesh, c1, c2, c3, c4);
  }

  // 4B. Sculpted Faceted Round-Canopy Broadleaf Trees (Lime, Emerald, Golden-Yellow - Image 5)
  if (broadleafPositions.length > 0) {
    const count = broadleafPositions.length;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 3.0, 6);
    trunkGeo.translate(0, 1.5, 0);
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, woodMat, count);
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;

    const crownMainGeo = new THREE.IcosahedronGeometry(1.9, 1);
    crownMainGeo.scale(1.08, 0.9, 1.08);
    crownMainGeo.translate(0, 4.0, 0);

    const crownSideGeo = new THREE.IcosahedronGeometry(1.2, 1);
    crownSideGeo.translate(1.0, 3.45, 0.55);

    const crownTopGeo = new THREE.IcosahedronGeometry(1.12, 1);
    crownTopGeo.translate(-0.78, 4.25, -0.5);

    const m1 = new THREE.InstancedMesh(crownMainGeo, foliageMat, count);
    const m2 = new THREE.InstancedMesh(crownSideGeo, foliageMat, count);
    const m3 = new THREE.InstancedMesh(crownTopGeo, foliageMat, count);
    m1.castShadow = true;
    m1.receiveShadow = true;
    m2.castShadow = true;
    m2.receiveShadow = true;
    m3.castShadow = true;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const canopyPalettes = [0x78c744, 0x4b9e3b, 0x67b83c, 0xd9c75b]; // Sunlit lime, deep forest, golden-yellow (Image 5)

    broadleafPositions.forEach((tp, idx) => {
      const y = groundHeightAt(tp.x, tp.z);
      dummy.position.set(tp.x, y - 0.12, tp.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(tp.scale);
      dummy.updateMatrix();

      trunkMesh.setMatrixAt(idx, dummy.matrix);
      m1.setMatrixAt(idx, dummy.matrix);
      m2.setMatrixAt(idx, dummy.matrix);
      m3.setMatrixAt(idx, dummy.matrix);

      tint.setHex(canopyPalettes[idx % canopyPalettes.length]).offsetHSL(0, 0, (rand() - 0.5) * 0.04);
      m1.setColorAt(idx, tint);
      m2.setColorAt(idx, tint.clone().offsetHSL(-0.02, 0, 0.04));
      m3.setColorAt(idx, tint.clone().offsetHSL(0.02, 0, 0.07));
    });

    for (const m of [trunkMesh, m1, m2, m3]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    scene.add(trunkMesh, m1, m2, m3);
  }

  // 4C. Coastal Coconut Palms
  if (palmPositions.length > 0) {
    const count = palmPositions.length;
    const palmTrunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 4.4, 8);
    palmTrunkGeo.translate(0, 2.2, 0);
    const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, woodMat, count);
    palmTrunks.castShadow = true;
    palmTrunks.receiveShadow = true;

    const frondGeo = new THREE.ConeGeometry(0.45, 2.4, 5);
    frondGeo.scale(1.2, 1.0, 0.25);
    frondGeo.rotateX(Math.PI * 0.38);
    frondGeo.translate(0, 0, 1.05);

    const frondInst = new THREE.InstancedMesh(frondGeo, foliageMat, count * 6);
    frondInst.castShadow = true;
    frondInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const fDummy = new THREE.Object3D();
    const tint = new THREE.Color();

    palmPositions.forEach((pp, idx) => {
      const y = groundHeightAt(pp.x, pp.z);
      const lean = (rand() - 0.5) * 0.18;
      const yaw = rand() * Math.PI * 2;
      dummy.position.set(pp.x, y - 0.1, pp.z);
      dummy.rotation.set(lean, yaw, (rand() - 0.5) * 0.12);
      dummy.scale.setScalar(pp.scale);
      dummy.updateMatrix();
      palmTrunks.setMatrixAt(idx, dummy.matrix);

      const topX = pp.x;
      const topY = y + 4.2 * pp.scale;
      const topZ = pp.z;
      tint.setHSL(0.28 + (rand() - 0.5) * 0.04, 0.62, 0.36 + rand() * 0.07);
      for (let f = 0; f < 6; f++) {
        const fa = yaw + (f / 6) * Math.PI * 2;
        fDummy.position.set(topX, topY, topZ);
        fDummy.rotation.set(0, fa, 0);
        fDummy.scale.setScalar(pp.scale);
        fDummy.updateMatrix();
        const fi = idx * 6 + f;
        frondInst.setMatrixAt(fi, fDummy.matrix);
        frondInst.setColorAt(fi, tint);
      }
    });

    palmTrunks.instanceMatrix.needsUpdate = true;
    palmTrunks.computeBoundingSphere();
    frondInst.instanceMatrix.needsUpdate = true;
    if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
    frondInst.computeBoundingSphere();
    scene.add(palmTrunks, frondInst);
  }

  // 4D. Instanced Shrubs, Wildflowers & Grass Tufts
  if (bushPositions.length > 0) {
    const bushGeo = new THREE.IcosahedronGeometry(0.75, 1);
    bushGeo.scale(1.2, 0.8, 1.1);
    const bushInst = new THREE.InstancedMesh(bushGeo, foliageMat, bushPositions.length);
    bushInst.castShadow = true;
    bushInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    bushPositions.forEach((bp, idx) => {
      const y = groundHeightAt(bp.x, bp.z);
      dummy.position.set(bp.x, y + bp.scale * 0.32, bp.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(bp.scale);
      dummy.updateMatrix();
      bushInst.setMatrixAt(idx, dummy.matrix);
      col.setHSL(0.29 + (rand() - 0.5) * 0.06, 0.55, 0.34 + rand() * 0.1);
      bushInst.setColorAt(idx, col);
    });
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    bushInst.computeBoundingSphere();
    scene.add(bushInst);
  }

  if (flowerPositions.length > 0) {
    const flGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const flMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, flatShading: true });
    const flInst = new THREE.InstancedMesh(flGeo, flMat, flowerPositions.length);
    const dummy = new THREE.Object3D();
    const palette = [0xfacc15, 0xfb7185, 0xc084fc, 0x38bdf8, 0xfb923c];
    const col = new THREE.Color();
    flowerPositions.forEach((fp, idx) => {
      const y = groundHeightAt(fp.x, fp.z);
      dummy.position.set(fp.x, y + 0.18, fp.z);
      dummy.rotation.set(rand(), rand() * 3, rand());
      dummy.scale.setScalar(fp.scale);
      dummy.updateMatrix();
      flInst.setMatrixAt(idx, dummy.matrix);
      col.setHex(palette[idx % palette.length]);
      flInst.setColorAt(idx, col);
    });
    flInst.instanceMatrix.needsUpdate = true;
    if (flInst.instanceColor) flInst.instanceColor.needsUpdate = true;
    flInst.computeBoundingSphere();
    scene.add(flInst);
  }

  if (tuftPositions.length > 0) {
    const tuftGeo = new THREE.ConeGeometry(0.22, 0.58, 5);
    tuftGeo.translate(0, 0.26, 0);
    const tuftInst = new THREE.InstancedMesh(tuftGeo, foliageMat, tuftPositions.length);
    tuftInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    tuftPositions.forEach((tp, idx) => {
      const y = groundHeightAt(tp.x, tp.z);
      dummy.position.set(tp.x, y - 0.04, tp.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(tp.scale, tp.scale * (0.8 + rand() * 0.5), tp.scale);
      dummy.updateMatrix();
      tuftInst.setMatrixAt(idx, dummy.matrix);
      col.setHSL(0.28 + (rand() - 0.5) * 0.05, 0.58, 0.42 + rand() * 0.1);
      tuftInst.setColorAt(idx, col);
    });
    tuftInst.instanceMatrix.needsUpdate = true;
    if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
    tuftInst.computeBoundingSphere();
    scene.add(tuftInst);
  }

  // Instanced Rocks
  if (rockPositions.length > 0) {
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    rockPositions.forEach((rp, idx) => {
      const y = groundHeightAt(rp.x, rp.z);
      dummy.position.set(rp.x, y + rp.scale * 0.25, rp.z);
      dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
      dummy.scale.set(rp.scale * 1.2, rp.scale * 0.72, rp.scale);
      dummy.updateMatrix();
      rockInst.setMatrixAt(idx, dummy.matrix);
      col.setHex(0x7c7974).offsetHSL(0, 0, (rand() - 0.5) * 0.12);
      rockInst.setColorAt(idx, col);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    scene.add(rockInst);
  }

  // Helper to ground a composite group & enable shadow casting/receiving cleanly
  const placeGrounded = (group: THREE.Object3D, x: number, z: number, rotY = 0, colliderR = 0) => {
    group.position.set(x, groundHeightAt(x, z), z);
    group.rotation.y = rotY;
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.name !== 'barrier') {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    scene.add(group);
    if (colliderR > 0) colliders.push({ x, z, radius: colliderR });
  };

  // Helper for composite 3D Path Lanterns (warm night glow!)
  const addLanternPost = (x: number, z: number) => {
    const lg = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.45, 8), stoneMat);
    plinth.position.y = 0.22;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.5, 8), ironMat);
    pole.position.y = 1.65;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.07), ironMat);
    arm.position.set(0.22, 2.85, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 6), brassMat);
    cap.position.set(0.42, 2.78, 0);
    const glass = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), lanternGlowMat);
    glass.position.set(0.42, 2.56, 0);
    lg.add(plinth, pole, arm, cap, glass);
    placeGrounded(lg, x, z, Math.atan2(-x, -z), 0.3);
  };

  const lanternSpots: [number, number][] = [
    [-2.6, 41],
    [2.6, 41],
    [-8.5, 18],
    [8.5, 18],
    [-8.5, 2],
    [8.5, 2],
    [-39, 10],
    [-42, -5],
    [42, 7],
    [43, -5],
    [-28, -50],
    [27, -51],
  ];
  for (const [lx, lz] of lanternSpots) {
    addLanternPost(lx, lz);
  }

  // Strategic warm PointLights for cozy evening/night pools of light (castShadow=false for speed)
  const nightLights: { light: THREE.PointLight; baseIntensity: number }[] = [];
  const addNightPoolLight = (x: number, z: number, color: number, baseIntensity: number, distance: number) => {
    const pl = new THREE.PointLight(color, 0, distance, 1.6);
    pl.position.set(x, groundHeightAt(x, z) + 4.2, z);
    scene.add(pl);
    nightLights.push({ light: pl, baseIntensity });
  };
  addNightPoolLight(0, 10, 0x38bdf8, 4.5, 26); // Alun-Alun crystal glow
  addNightPoolLight(-45, 12, 0xffb35c, 4.2, 22); // Ranger cabin warm glow
  addNightPoolLight(48, 4, 0xffc06e, 4.2, 24); // Math Town plaza glow
  addNightPoolLight(-33, -55, 0xffb35c, 4.2, 24); // Desa Bahasa Pendopo glow
  addNightPoolLight(34, -56, 0xffcb80, 4.6, 26); // Museum Sejarah glow
  addNightPoolLight(0, -90, 0x22d3ee, 4.5, 24); // Summit Beacon glow

  // Helper for composite 3D Signboards
  const addSignboard = (x: number, z: number, rotY: number, title: string, sub: string, accent: string) => {
    const sg = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.2, 8), darkWoodMat);
    post.position.y = 1.1;
    post.castShadow = true;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.25, 0.16), darkWoodMat);
    frame.position.y = 2.05;
    frame.castShadow = true;
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 1.12),
      new THREE.MeshStandardMaterial({
        map: createSignTexture(title, sub, accent, maxAnisotropy),
        roughness: 0.5,
      })
    );
    board.position.set(0, 2.05, 0.085);
    const boardBack = board.clone();
    boardBack.rotation.y = Math.PI;
    boardBack.position.z = -0.085;
    sg.add(post, frame, board, boardBack);
    placeGrounded(sg, x, z, rotY, 0.4);
  };

  // 5. LANDING PIER & SHIPWRECKED BOAT (South Beach x:0, z:44..60)
  {
    const pier = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.35, 22), woodMat);
    deck.position.set(0, 1.5, 51);
    deck.castShadow = true;
    deck.receiveShadow = true;
    pier.add(deck);

    for (let pz = 42; pz <= 60; pz += 4.5) {
      for (const px of [-2.2, 2.2]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.8, 10), darkWoodMat);
        piling.position.set(px, 0.6, pz);
        piling.castShadow = true;
        pier.add(piling);
      }
    }

    // Docked Stylized Sailboat
    const boat = new THREE.Group();
    boat.position.set(4.6, 0.35, 58);
    boat.rotation.y = -0.35;
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.7, 4.4, 8), woodMat);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1.0, 1.0, 0.65);
    hull.castShadow = true;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 8), darkWoodMat);
    mast.position.y = 1.9;
    const sail = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 2.4),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, side: THREE.DoubleSide, roughness: 0.8 })
    );
    sail.position.set(0.4, 2.1, 0);
    sail.rotation.y = 0.25;
    boat.add(hull, mast, sail);
    pier.add(boat);
    scene.add(pier);
  }

  // 6. ALUN-ALUN PENGETAHUAN (0, 10): Plaza, Central Obelisk, Cooperative Pillars
  const obeliskCrystalGroup = new THREE.Group();
  {
    const plazaY = groundHeightAt(0, 10);
    const plazaDisc = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 14.2, 0.25, 36), stoneMat);
    plazaDisc.position.set(0, plazaY + 0.03, 10);
    plazaDisc.receiveShadow = true;
    scene.add(plazaDisc);

    // Central Knowledge Obelisk (Composite 6-part monument)
    const obelisk = new THREE.Group();
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.45, 8), marbleMat);
    step1.position.y = 0.22;
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.45, 8), stoneMat);
    step2.position.y = 0.65;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.35, 5.2, 6), marbleMat);
    shaft.position.y = 3.45;
    shaft.castShadow = true;
    const brassCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.3, 12), brassMat);
    brassCollar.position.y = 6.1;

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        roughness: 0.12,
        metalness: 0.2,
        clearcoat: 1.0,
      })
    );
    crystal.position.y = 7.6;
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.06, 10, 32), brassMat);
    haloRing.position.y = 7.6;
    obeliskCrystalGroup.add(crystal, haloRing);

    obelisk.add(step1, step2, shaft, brassCollar, obeliskCrystalGroup);
    placeGrounded(obelisk, 0, 10, 0, 2.4);

    // Directional Signboards at Plaza
    addSignboard(-10, 14, Math.PI * 0.4, 'Hutan Pengetahuan', 'IPA & Tata Surya (Barat)', '#22c55e');
    addSignboard(10, 14, -Math.PI * 0.4, 'Kota Matematika', 'Butuh 40 KP (Timur)', '#f59e0b');
    addSignboard(-7, -1, Math.PI * 0.18, 'Desa Bahasa', 'Butuh 90 KP (Barat Laut)', '#ec4899');
    addSignboard(7, -1, -Math.PI * 0.18, 'Museum Sejarah', 'Butuh 140 KP (Timur Laut)', '#a855f7');
  }

  // Cooperative Pillars (Alun-Alun x: ±5.5, z: 16)
  const coopRingMat1 = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  const coopRingMat2 = coopRingMat1.clone();
  const makeCoopPillar = (x: number, z: number, mat: THREE.MeshStandardMaterial, idx: 1 | 2) => {
    const pg = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.18, 24), stoneMat);
    base.position.y = 0.09;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 10, 32), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.22;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.5, 10), marbleMat);
    post.position.set(0, 0.8, -1.35);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), mat);
    orb.position.set(0, 1.65, -1.35);
    pg.add(base, ring, post, orb);
    placeGrounded(pg, x, z, 0, 0);

    interactables.push({
      id: `coop_pillar_${idx}`,
      kind: 'coop_pillar',
      label: `Pilar Kerja Sama ${idx}`,
      sublabel: 'Berdiri berdua dengan teman di Pilar 1 & 2',
      position: new THREE.Vector3(x, groundHeightAt(x, z), z),
      radius: 2.3,
      regionId: 'alun_alun',
      pillarIndex: idx,
    });
    return ring;
  };
  const coopRing1 = makeCoopPillar(-5.5, 16, coopRingMat1, 1);
  const coopRing2 = makeCoopPillar(5.5, 16, coopRingMat2, 2);

  // 7. HUTAN PENGETAHUAN (-48, 0): Ranger Cabin, 3D Solar System Orrery, 5-Pedestal Food Chain
  const solarSystemGroup = new THREE.Group();
  const solarOrbits: { pivot: THREE.Group; speed: number }[] = [];
  {
    // Ranger Outpost Cabin at (-45, 10)
    const cabin = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.5, 5.6), stoneMat);
    base.position.y = 0.25;
    const walls = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.2, 4.8), woodMat);
    walls.position.y = 2.1;
    walls.castShadow = true;
    walls.receiveShadow = true;
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.2, 2.2), darkWoodMat);
    porchRoof.position.set(0, 3.2, 3.0);
    for (const px of [-2.8, 2.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.8, 8), darkWoodMat);
      col.position.set(px, 1.8, 3.8);
      cabin.add(col);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.9, 2.4, 4), redRoofMat);
    roof.position.y = 4.9;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.8, 0.7), stoneMat);
    chimney.position.set(1.8, 4.9, -1.0);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.16), darkWoodMat);
    door.position.set(0, 1.55, 2.42);
    // Warm lit cabin windows with timber frames
    for (const wx of [-1.75, 1.75]) {
      const wFrame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.0, 0.14), darkWoodMat);
      wFrame.position.set(wx, 2.25, 2.42);
      const wPane = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.78), windowGlowMat);
      wPane.position.set(wx, 2.25, 2.5);
      cabin.add(wFrame, wPane);
    }
    cabin.add(base, walls, porchRoof, roof, chimney, door);
    placeGrounded(cabin, -45, 12, 0.25, 3.8);

    // 3D Solar System Orrery at (-56, -4)
    const orreryBase = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 0.9, 16), stoneMat);
    orreryBase.position.y = 0.45;
    solarSystemGroup.add(orreryBase);
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 20, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      })
    );
    sun.position.y = 3.1;
    solarSystemGroup.add(sun);

    const planets = [
      { r: 1.7, size: 0.16, color: 0x94a3b8, speed: 1.5 },
      { r: 2.3, size: 0.24, color: 0xfde047, speed: 1.1 },
      { r: 3.0, size: 0.27, color: 0x3b82f6, speed: 0.85 },
      { r: 3.7, size: 0.22, color: 0xef4444, speed: 0.65 }, // Mars!
      { r: 4.6, size: 0.44, color: 0xd97706, speed: 0.42 },
      { r: 5.5, size: 0.36, color: 0xeab308, speed: 0.3, hasRing: true },
    ];
    for (const pl of planets) {
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(pl.r, 0.02, 6, 48),
        new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 })
      );
      orbitRing.rotation.x = Math.PI / 2;
      orbitRing.position.y = 3.1;
      solarSystemGroup.add(orbitRing);

      const pivot = new THREE.Group();
      pivot.position.y = 3.1;
      const pm = new THREE.Mesh(
        new THREE.SphereGeometry(pl.size, 14, 12),
        new THREE.MeshStandardMaterial({ color: pl.color, roughness: 0.5 })
      );
      pm.position.x = pl.r;
      pm.castShadow = true;
      pivot.add(pm);
      if (pl.hasRing) {
        const satRing = new THREE.Mesh(
          new THREE.RingGeometry(pl.size * 1.35, pl.size * 2.1, 24),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, side: THREE.DoubleSide, roughness: 0.6 })
        );
        satRing.rotation.x = Math.PI / 2.6;
        satRing.position.x = pl.r;
        pivot.add(satRing);
      }
      solarSystemGroup.add(pivot);
      solarOrbits.push({ pivot, speed: pl.speed });
    }
    placeGrounded(solarSystemGroup, -56, -4, 0, 2.2);

    // 5-Pedestal Food Chain Altar at (-46, -10)
    const chainColors = [0x22c55e, 0x84cc16, 0x10b981, 0xf97316, 0xef4444];
    for (let i = 0; i < 5; i++) {
      const ped = new THREE.Group();
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 1.1, 10), stoneMat);
      col.position.y = 0.55;
      col.castShadow = true;
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: chainColors[i],
          emissive: chainColors[i],
          emissiveIntensity: 0.45,
          roughness: 0.25,
        })
      );
      orb.position.y = 1.5;
      ped.add(col, orb);
      placeGrounded(ped, -50 + i * 2.6, -10, 0, 0.6);
    }
  }

  // 8. KOTA MATEMATIKA (48, 0): Cobble Plaza, Clocktower with Gears, Fraction Balance, Geometry Statues
  const spinningGears: THREE.Mesh[] = [];
  {
    const mathPlaza = new THREE.Mesh(new THREE.CylinderGeometry(15, 15.5, 0.24, 32), stoneMat);
    mathPlaza.position.set(48, groundHeightAt(48, 0) + 0.02, 0);
    mathPlaza.receiveShadow = true;
    scene.add(mathPlaza);

    // Menara Jam Matematika at (52, 8)
    const tower = new THREE.Group();
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.4, 4.4), stoneMat);
    tBase.position.y = 0.7;
    const tShaft = new THREE.Mesh(new THREE.BoxGeometry(3.4, 7.0, 3.4), plasterMat);
    tShaft.position.y = 4.9;
    tShaft.castShadow = true;
    const tRoof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 3.0, 4), slateRoofMat);
    tRoof.position.y = 9.9;
    tRoof.rotation.y = Math.PI / 4;
    tRoof.castShadow = true;
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 24),
      new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.4 })
    );
    clockFace.position.set(0, 6.8, 1.72);
    const clockFace2 = clockFace.clone();
    clockFace2.rotation.y = -Math.PI / 2;
    clockFace2.position.set(-1.72, 6.8, 0);

    // Brass decorative spinning gears
    const gearMat = brassMat;
    const gear1 = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.14, 8, 12), gearMat);
    gear1.position.set(0, 4.2, 1.78);
    const gear2 = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.11, 8, 10), gearMat);
    gear2.position.set(0.95, 3.3, 1.78);
    spinningGears.push(gear1, gear2);

    // Lit arched windows on clocktower sides
    for (const [wx, wz, ry] of [
      [0, -1.73, Math.PI],
      [1.73, 0, Math.PI / 2],
    ] as [number, number, number][]) {
      const wPane = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5), windowGlowMat);
      wPane.position.set(wx, 4.4, wz);
      wPane.rotation.y = ry;
      tower.add(wPane);
    }

    tower.add(tBase, tShaft, tRoof, clockFace, clockFace2, gear1, gear2);
    placeGrounded(tower, 52, 9, -0.4, 2.8);

    // Geometric Monuments (Cube, Pyramid, Sphere) at (43, -9)
    const geoSpecs: { geo: THREE.BufferGeometry; color: number; x: number }[] = [
      { geo: new THREE.BoxGeometry(1.1, 1.1, 1.1), color: 0xf59e0b, x: 42 },
      { geo: new THREE.ConeGeometry(0.75, 1.3, 4), color: 0x0ea5e9, x: 45 },
      { geo: new THREE.SphereGeometry(0.65, 18, 14), color: 0x10b981, x: 48 },
    ];
    for (const gs of geoSpecs) {
      const mg = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 1.1, 12), marbleMat);
      plinth.position.y = 0.55;
      const shape = new THREE.Mesh(
        gs.geo,
        new THREE.MeshStandardMaterial({ color: gs.color, roughness: 0.3, metalness: 0.25 })
      );
      shape.position.y = 1.85;
      shape.castShadow = true;
      mg.add(plinth, shape);
      placeGrounded(mg, gs.x, -10, 0, 0.9);
    }

    // Market Stall at (56, -6)
    const stall = new THREE.Group();
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.0, 1.6), woodMat);
    counter.position.y = 0.5;
    for (const sx of [-1.6, 1.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8), darkWoodMat);
      p.position.set(sx, 1.3, -0.6);
      stall.add(p);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 2.2), redRoofMat);
    awning.position.set(0, 2.5, 0.1);
    awning.rotation.x = 0.18;
    stall.add(counter, awning);
    placeGrounded(stall, 56, -7, -0.5, 2.0);
  }

  // 9. DESA BAHASA (-32, -55): Nusantara Pendopo & Word Pedestals
  {
    const pendopo = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.6, 8.5), stoneMat);
    deck.position.y = 0.3;
    deck.receiveShadow = true;
    pendopo.add(deck);
    for (const px of [-3.4, 3.4]) {
      for (const pz of [-3.4, 3.4]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.6, 10), darkWoodMat);
        pillar.position.set(px, 2.1, pz);
        pillar.castShadow = true;
        pendopo.add(pillar);
      }
    }
    const roofLow = new THREE.Mesh(new THREE.ConeGeometry(6.8, 2.0, 4), redRoofMat);
    roofLow.position.y = 4.6;
    roofLow.rotation.y = Math.PI / 4;
    roofLow.castShadow = true;
    const roofTop = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.1, 4), darkWoodMat);
    roofTop.position.y = 6.1;
    roofTop.rotation.y = Math.PI / 4;
    roofTop.castShadow = true;
    pendopo.add(roofLow, roofTop);
    placeGrounded(pendopo, -33, -55, 0.35, 4.5);

    addSignboard(-24, -49, Math.PI * 0.7, 'Pendopo Bahasa', 'Susun Kalimat & Kosakata', '#ec4899');
  }

  // 10. MUSEUM SEJARAH (32, -55): Grand Neoclassical Museum + Mini Borobudur + Globe
  {
    const museum = new THREE.Group();
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.8, 8.2), marbleMat);
    terrace.position.y = 0.4;
    terrace.receiveShadow = true;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.2, 5.8), plasterMat);
    hall.position.set(0, 2.9, -0.4);
    hall.castShadow = true;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.35, metalness: 0.45, flatShading: true })
    );
    dome.position.set(0, 5.0, -0.4);
    for (let cx = -3.4; cx <= 3.4; cx += 1.7) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.2, 12), marbleMat);
      col.position.set(cx, 2.9, 3.2);
      col.castShadow = true;
      museum.add(col);
    }
    const pediment = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.7, 1.8), marbleMat);
    pediment.position.set(0, 5.2, 3.0);
    museum.add(terrace, hall, dome, pediment);
    placeGrounded(museum, 34, -56, -0.35, 5.2);

    // Miniatur Candi Borobudur at (24, -56)
    const candi = new THREE.Group();
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.6, 3.4), stoneMat);
    t1.position.y = 0.3;
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 2.4), stoneMat);
    t2.position.y = 0.9;
    const t3 = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 0.6, 16), stoneMat);
    t3.position.y = 1.5;
    const stupa = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 16), stoneMat);
    stupa.position.y = 2.4;
    candi.add(t1, t2, t3, stupa);
    placeGrounded(candi, 24, -56, 0, 2.0);
  }

  // 11. PUNCAK KEBIJAKSANAAN (0, -88): Summit Observatory Beacon
  {
    const summitPlaza = new THREE.Mesh(new THREE.CylinderGeometry(11, 12, 0.3, 28), marbleMat);
    summitPlaza.position.set(0, groundHeightAt(0, -88) + 0.02, -88);
    summitPlaza.receiveShadow = true;
    scene.add(summitPlaza);

    const beacon = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 1.4, 12), marbleMat);
    base.position.y = 0.7;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.14, 10, 32), brassMat);
    ring.position.y = 3.2;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.85, 0),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.75,
        roughness: 0.1,
      })
    );
    crystal.position.y = 3.2;
    beacon.add(base, ring, crystal);
    placeGrounded(beacon, 0, -92, 0, 2.4);
  }

  // 12. REGION UNLOCK GATES
  for (const reg of REGIONS) {
    if (!reg.gatePos || reg.requiredKp <= 0) continue;
    const gate = new THREE.Group();
    const pillarMat = stoneMat;
    const energyMat = new THREE.MeshStandardMaterial({
      color: reg.accentColor,
      emissive: reg.accentColor,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    });

    const pLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 4.8, 10), pillarMat);
    pLeft.position.set(-3.2, 2.4, 0);
    pLeft.castShadow = true;
    const pRight = pLeft.clone();
    pRight.position.x = 3.2;

    const beam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.5, 0.6), darkWoodMat);
    beam.position.set(0, 4.9, 0);

    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 4.4), energyMat);
    barrier.position.set(0, 2.3, 0);
    barrier.name = 'barrier';

    const gateSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.1),
      new THREE.MeshBasicMaterial({
        map: createSignTexture(reg.name, `Terbuka pada ${reg.requiredKp} KP`, reg.accentColor, maxAnisotropy),
      })
    );
    gateSign.position.set(0, 5.8, 0.35);
    const gateSignBack = gateSign.clone();
    gateSignBack.rotation.y = Math.PI;
    gateSignBack.position.z = -0.35;

    gate.add(pLeft, pRight, beam, barrier, gateSign, gateSignBack);
    placeGrounded(gate, reg.gatePos.x, reg.gatePos.z, reg.gatePos.rotY, 0);
    regionGates.set(reg.id, gate);
  }

  // 12B. LOW-POLY FOREST WILDLIFE (Deer & Foxes) + WOODEN FENCES + BUTTERFLIES (Image 5)
  const wildlifeList: {
    group: THREE.Group;
    head: THREE.Group;
    tail?: THREE.Mesh;
    baseX: number;
    baseZ: number;
    baseYaw: number;
    phase: number;
    isFox: boolean;
  }[] = [];

  const deerRustMat = new THREE.MeshStandardMaterial({ color: 0xc96e32, roughness: 0.78, flatShading: true });
  const creamFurMat = new THREE.MeshStandardMaterial({ color: 0xf5ead6, roughness: 0.8, flatShading: true });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0xede0c8, roughness: 0.65, flatShading: true });
  const darkNoseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, flatShading: true });

  const spawnDeer = (x: number, z: number, yaw: number, phase: number) => {
    const dg = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 1.15), deerRustMat);
    torso.position.y = 0.88;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.45), creamFurMat);
    chest.position.set(0, 0.84, 0.42);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 5), creamFurMat);
    tail.position.set(0, 1.0, -0.62);
    tail.rotation.x = -0.6;
    for (const [lx, lz] of [
      [-0.18, 0.42],
      [0.18, 0.42],
      [-0.18, -0.42],
      [0.18, -0.42],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.11), deerRustMat);
      leg.position.set(lx, 0.34, lz);
      dg.add(leg);
    }
    const head = new THREE.Group();
    head.position.set(0, 1.25, 0.55);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.46, 6), deerRustMat);
    neck.position.set(0, -0.08, -0.04);
    neck.rotation.x = 0.3;
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19, 0), deerRustMat);
    skull.position.set(0, 0.16, 0.08);
    skull.scale.set(0.85, 0.9, 1.25);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.18), creamFurMat);
    muzzle.position.set(0, 0.11, 0.26);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.04), darkNoseMat);
    nose.position.set(0, 0.13, 0.35);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 4), deerRustMat);
      ear.position.set(side * 0.15, 0.27, -0.02);
      ear.rotation.z = -side * 0.7;
      const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.45, 5), antlerMat);
      antler.position.set(side * 0.1, 0.42, 0.02);
      antler.rotation.z = -side * 0.32;
      const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.22, 5), antlerMat);
      prong.position.set(side * 0.18, 0.46, 0.08);
      prong.rotation.set(0.5, 0, -side * 0.5);
      head.add(ear, antler, prong);
    }
    head.add(neck, skull, muzzle, nose);
    dg.add(torso, chest, tail, head);
    placeGrounded(dg, x, z, yaw, 0);
    wildlifeList.push({ group: dg, head, tail, baseX: x, baseZ: z, baseYaw: yaw, phase, isFox: false });
  };

  const foxMat = new THREE.MeshStandardMaterial({ color: 0xd45228, roughness: 0.76, flatShading: true });
  const spawnFox = (x: number, z: number, yaw: number, phase: number) => {
    const fg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.72), foxMat);
    body.position.y = 0.42;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.26), creamFurMat);
    chest.position.set(0, 0.4, 0.26);
    for (const [lx, lz] of [
      [-0.12, 0.24],
      [0.12, 0.24],
      [-0.12, -0.24],
      [0.12, -0.24],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), darkNoseMat);
      leg.position.set(lx, 0.15, lz);
      fg.add(leg);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 6), foxMat);
    tail.position.set(0, 0.48, -0.56);
    tail.rotation.x = -1.15;
    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 6), creamFurMat);
    tailTip.position.set(0, 0.2, 0);
    tail.add(tailTip);

    const head = new THREE.Group();
    head.position.set(0, 0.58, 0.36);
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), foxMat);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 5), creamFurMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, -0.02, 0.18);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4), foxMat);
      ear.position.set(side * 0.1, 0.15, -0.02);
      head.add(ear);
    }
    head.add(skull, snout);
    fg.add(body, chest, tail, head);
    placeGrounded(fg, x, z, yaw, 0);
    wildlifeList.push({ group: fg, head, tail, baseX: x, baseZ: z, baseYaw: yaw, phase, isFox: true });
  };

  spawnDeer(-26, 22, 0.9, 0.2);
  spawnDeer(-32, 16, 2.2, 1.5);
  spawnDeer(-24, -18, 0.4, 2.8);
  spawnDeer(24, 20, -1.1, 0.9);
  spawnDeer(28, -22, -2.4, 3.4);
  spawnDeer(-14, -36, 1.2, 4.1);

  spawnFox(-36, 2, 1.4, 0.6);
  spawnFox(-16, 24, -0.8, 2.1);
  spawnFox(20, -28, 2.6, 3.5);
  spawnFox(14, 30, -1.7, 4.8);

  // Stylized Wooden Rail Fences near Shore & Trails (Image 5)
  const addFenceSegment = (x: number, z: number, rotY: number) => {
    const fn = new THREE.Group();
    for (const px of [-1.1, 1.1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), darkWoodMat);
      post.position.set(px, 0.57, 0);
      fn.add(post);
    }
    for (const py of [0.42, 0.84]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.1), woodMat);
      rail.position.set(0, py, 0);
      fn.add(rail);
    }
    placeGrounded(fn, x, z, rotY, 0);
  };
  addFenceSegment(-6, 36, 0.2);
  addFenceSegment(6, 36, -0.2);
  addFenceSegment(-18, 28, 0.55);
  addFenceSegment(18, 28, -0.55);

  // Fluttering Low-Poly Butterflies / Sky Sprites (Image 5)
  const butterflies: {
    group: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    cx: number;
    cz: number;
    cy: number;
    radius: number;
    speed: number;
    phase: number;
  }[] = [];
  const bfColors = [0xfacc15, 0xfb7185, 0x38bdf8, 0xfef08a, 0xc084fc];
  for (let i = 0; i < 14; i++) {
    const bg = new THREE.Group();
    const wMat = new THREE.MeshStandardMaterial({
      color: bfColors[i % bfColors.length],
      side: THREE.DoubleSide,
      roughness: 0.45,
      flatShading: true,
    });
    const wingGeo = new THREE.PlaneGeometry(0.28, 0.22);
    const wingL = new THREE.Mesh(wingGeo, wMat);
    wingL.position.x = -0.14;
    const wingR = new THREE.Mesh(wingGeo, wMat);
    wingR.position.x = 0.14;
    bg.add(wingL, wingR);
    const cx = (rand() - 0.5) * 90;
    const cz = (rand() - 0.5) * 90;
    const cy = Math.max(2.0, groundHeightAt(cx, cz)) + 1.8 + rand() * 3.5;
    bg.position.set(cx, cy, cz);
    scene.add(bg);
    butterflies.push({
      group: bg,
      wingL,
      wingR,
      cx,
      cz,
      cy,
      radius: 3 + rand() * 4,
      speed: 0.5 + rand() * 0.6,
      phase: rand() * Math.PI * 2,
    });
  }

  // 13. NPCs (all male adult scholar/monk/ranger archetypes matched to Reference Images 2-4)
  const npcArchetypes: Record<string, CharacterArchetype> = {
    npc_banyu: 'ranger',
    npc_sari: 'scholar',
    npc_arya: 'monk',
    npc_dewi: 'monk',
    npc_nara: 'ranger',
    npc_budi: 'scholar',
    npc_wira: 'scholar',
    npc_ratna: 'scholar',
    npc_candra: 'monk',
  };

  for (const npc of NPCS) {
    const rig = createStylizedCharacter({
      name: npc.name,
      subtitle: npc.role,
      cosmetics: { hat: npc.hat, outfit: 'biru_samudra' },
      showNameplate: true,
      accentColor: REGIONS.find((r) => r.id === npc.regionId)?.accentColor || '#38bdf8',
      customOutfitHex: parseInt(npc.outfitColor.replace('#', ''), 16),
      archetype: npcArchetypes[npc.id] ?? 'boy',
    });
    const y = groundHeightAt(npc.position.x, npc.position.z);
    rig.root.position.set(npc.position.x, y, npc.position.z);
    rig.root.rotation.y = npc.rotY;
    scene.add(rig.root);

    colliders.push({ x: npc.position.x, z: npc.position.z, radius: 0.7 });
    npcRigs.push({
      id: npc.id,
      rig,
      basePos: new THREE.Vector3(npc.position.x, y, npc.position.z),
      baseYaw: npc.rotY,
    });
    interactables.push({
      id: npc.id,
      kind: 'npc',
      label: `Bicara dengan ${npc.name}`,
      sublabel: npc.role,
      position: new THREE.Vector3(npc.position.x, y, npc.position.z),
      radius: 3.4,
      regionId: npc.regionId,
      questId: npc.questId,
    });
  }

  // 14. CLUE CRYSTALS (Prasasti Ilmu)
  for (const clue of CLUE_CRYSTALS) {
    const cg = new THREE.Group();
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 0.7, 8), stoneMat);
    ped.position.y = 0.35;
    ped.castShadow = true;
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.65,
        roughness: 0.15,
        metalness: 0.2,
      })
    );
    gem.position.y = 1.45;
    gem.name = 'crystal_gem';
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.04, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.4 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.45;
    ring.name = 'crystal_ring';

    cg.add(ped, gem, ring);
    const cy = groundHeightAt(clue.position.x, clue.position.z);
    cg.position.set(clue.position.x, cy, clue.position.z);
    scene.add(cg);

    crystalMeshes.set(clue.id, cg);
    interactables.push({
      id: clue.id,
      kind: 'clue',
      label: `Periksa ${clue.title}`,
      sublabel: clue.category,
      position: new THREE.Vector3(clue.position.x, cy, clue.position.z),
      radius: 2.8,
      regionId: clue.regionId,
      clueId: clue.id,
    });
  }

  const update = (
    elapsed: number,
    delta: number,
    unlockedRegions: Set<RegionId>,
    collectedClues: Set<string>,
    nightFactor = 0
  ) => {
    waterUniforms.uTime.value = elapsed;
    waterNormalTex.offset.x = (elapsed * 0.018) % 1;
    waterNormalTex.offset.y = (elapsed * 0.012) % 1;

    // Night-reactive warm lantern & window illumination
    lanternGlowMat.emissiveIntensity = THREE.MathUtils.lerp(0.35, 2.4, nightFactor);
    windowGlowMat.emissiveIntensity = THREE.MathUtils.lerp(0.12, 1.85, nightFactor);
    const poolFade = THREE.MathUtils.smoothstep(nightFactor, 0.15, 0.85);
    for (const nl of nightLights) {
      nl.light.intensity = nl.baseIntensity * poolFade;
    }

    // Drifting clouds
    for (const c of clouds) {
      c.angle += c.speed * delta;
      c.mesh.position.x = Math.cos(c.angle) * c.radius;
      c.mesh.position.z = Math.sin(c.angle) * c.radius;
    }

    // Obelisk crystal hover
    obeliskCrystalGroup.rotation.y = elapsed * 0.7;
    obeliskCrystalGroup.position.y = Math.sin(elapsed * 2.0) * 0.18;

    // Solar system orrery orbits
    for (const o of solarOrbits) {
      o.pivot.rotation.y = elapsed * o.speed;
    }

    // Math town gears
    if (spinningGears[0]) spinningGears[0].rotation.z = elapsed * 0.9;
    if (spinningGears[1]) spinningGears[1].rotation.z = -elapsed * 1.35;

    // Animate NPCs gently
    for (const n of npcRigs) {
      animateCharacterRig(n.rig, 'idle', delta);
    }

    // Animate Forest Wildlife (Deer grazing & Foxes looking around)
    for (const w of wildlifeList) {
      const t = elapsed + w.phase;
      w.head.rotation.x = w.isFox ? Math.sin(t * 1.4) * 0.14 : Math.max(0, Math.sin(t * 0.7)) * 0.42;
      w.head.rotation.y = Math.sin(t * 0.55) * 0.28;
      if (w.tail) {
        w.tail.rotation.y = Math.sin(t * 3.2) * 0.2;
      }
    }

    // Animate Fluttering Butterflies
    for (const b of butterflies) {
      const ang = elapsed * b.speed + b.phase;
      const nx = b.cx + Math.cos(ang) * b.radius;
      const nz = b.cz + Math.sin(ang) * b.radius;
      b.group.position.set(nx, b.cy + Math.sin(elapsed * 3.4 + b.phase) * 0.45, nz);
      b.group.rotation.y = -ang;
      const flap = Math.sin(elapsed * 16 + b.phase) * 0.85;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }

    // Clue crystals rotation & collected state
    crystalMeshes.forEach((group, id) => {
      const gem = group.getObjectByName('crystal_gem');
      const ring = group.getObjectByName('crystal_ring');
      const collected = collectedClues.has(id);
      if (gem) {
        gem.rotation.y = elapsed * (collected ? 0.4 : 1.4);
        gem.position.y = 1.45 + Math.sin(elapsed * 2.5) * (collected ? 0.04 : 0.15);
        gem.scale.setScalar(collected ? 0.65 : 1.0);
      }
      if (ring) {
        ring.visible = !collected;
        ring.rotation.z = elapsed * 0.9;
      }
    });

    // Update Region Unlock Gate barriers
    regionGates.forEach((gate, regId) => {
      const barrier = gate.getObjectByName('barrier');
      if (barrier) {
        barrier.visible = !unlockedRegions.has(regId);
      }
    });
  };

  const dispose = () => {
    cobbleSet.map.dispose();
    cobbleSet.normalMap.dispose();
    woodSet.map.dispose();
    woodSet.normalMap.dispose();
    darkWoodSet.map.dispose();
    darkWoodSet.normalMap.dispose();
    marbleSet.map.dispose();
    marbleSet.normalMap.dispose();
    redRoofSet.map.dispose();
    redRoofSet.normalMap.dispose();
    slateRoofSet.map.dispose();
    slateRoofSet.normalMap.dispose();
    waterNormalTex.dispose();
    clockTex.dispose();
  };

  return {
    colliders,
    interactables,
    npcRigs,
    crystalMeshes,
    regionGates,
    coopRings: { ring1: coopRing1, ring2: coopRing2 },
    skyMat,
    cloudMat,
    waterMat,
    update,
    dispose,
  };
}
