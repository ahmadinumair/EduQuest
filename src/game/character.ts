import * as THREE from 'three';
import { COSMETICS } from '../data/knowledgeData';
import type { HatId, OutfitColorId, PlayerCosmetics } from '../types/game';
import { createContactShadowTexture, createNameplateTexture } from './textures';

export type CharacterArchetype = 'boy' | 'scholar' | 'monk' | 'ranger';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  sleeveMats: THREE.MeshStandardMaterial[];
  hatContainer: THREE.Group;
  nameplateSprite: THREE.Sprite | null;
  currentNameplateKey: string;
  animTime: number;
  currentHat: HatId;
  currentOutfit: OutfitColorId;
  archetype: CharacterArchetype;
}

const OUTFIT_COLORS: Record<OutfitColorId, number> = {
  biru_samudra: 0x6fb098, // Default mint-teal sleeve palette matching reference boy
  hijau_rimba: 0x4ca664,
  emas_surya: 0xd99b38,
  merah_nusantara: 0xd45542,
  ungu_galaksi: 0x7c5bc7,
};

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getShadowTex(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

function flatMat(color: number, roughness = 0.82, metalness = 0.02): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    envMapIntensity: 0.3,
    flatShading: true,
  });
}

function buildBoyHair(): THREE.Group {
  const hair = new THREE.Group();
  const hairMain = flatMat(0x69462b, 0.78);
  const hairHighlight = flatMat(0x7d5536, 0.74);

  // Back & side crown base
  const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.275, 0), hairMain);
  crown.position.set(0, 0.06, -0.04);
  crown.scale.set(1.04, 0.92, 1.08);
  hair.add(crown);

  // Sculpted tousled low-poly hair spikes matching Reference Image 1
  const spikes: { pos: [number, number, number]; rot: [number, number, number]; scale: [number, number, number]; hi?: boolean }[] = [
    { pos: [0, 0.31, 0.04], rot: [0.35, 0.2, 0.1], scale: [0.14, 0.22, 0.14], hi: true },
    { pos: [-0.12, 0.28, 0.12], rot: [0.55, -0.3, 0.4], scale: [0.12, 0.2, 0.12], hi: true },
    { pos: [0.13, 0.29, 0.09], rot: [0.45, 0.35, -0.35], scale: [0.13, 0.21, 0.12], hi: true },
    { pos: [-0.04, 0.24, 0.2], rot: [0.95, 0.1, 0.2], scale: [0.11, 0.18, 0.11] },
    { pos: [0.11, 0.21, 0.19], rot: [0.9, -0.25, -0.3], scale: [0.1, 0.16, 0.1], hi: true },
    { pos: [-0.21, 0.18, -0.02], rot: [0.1, 0.2, 0.9], scale: [0.12, 0.19, 0.12] },
    { pos: [0.21, 0.19, -0.02], rot: [0.1, -0.2, -0.9], scale: [0.12, 0.19, 0.12] },
    { pos: [-0.14, 0.22, -0.18], rot: [-0.7, 0.2, 0.45], scale: [0.13, 0.2, 0.13] },
    { pos: [0.12, 0.22, -0.18], rot: [-0.75, -0.2, -0.45], scale: [0.13, 0.2, 0.13] },
    { pos: [0, 0.14, -0.24], rot: [-1.1, 0, 0], scale: [0.14, 0.2, 0.14] },
    { pos: [-0.18, 0.06, -0.15], rot: [-0.7, 0.5, 0.7], scale: [0.1, 0.16, 0.1] },
    { pos: [0.18, 0.06, -0.15], rot: [-0.7, -0.5, -0.7], scale: [0.1, 0.16, 0.1] },
  ];

  const spikeGeo = new THREE.ConeGeometry(1, 1.5, 5);
  for (const s of spikes) {
    const m = new THREE.Mesh(spikeGeo, s.hi ? hairHighlight : hairMain);
    m.position.set(...s.pos);
    m.rotation.set(...s.rot);
    m.scale.set(...s.scale);
    hair.add(m);
  }
  return hair;
}

function buildHatMesh(hat: HatId): THREE.Group {
  const g = new THREE.Group();

  if (hat === 'petualang') {
    // Reference Image 1 signature: tousled hair silhouette with small brass explorer goggles/pin tucked cleanly?
    // Keep clean hair unobstructed so the boy closely matches Reference Image 1!
    return g;
  } else if (hat === 'penjaga_hutan') {
    const capMat = flatMat(0x2d5e3a, 0.72);
    const leafMat = flatMat(0x63c75a, 0.5);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.05, 8), capMat);
    brim.position.y = 0.06;
    const dome = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.34, 7), capMat);
    dome.position.y = 0.24;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.03), leafMat);
    leaf.position.set(0.22, 0.24, 0.08);
    leaf.rotation.z = -0.5;
    g.add(brim, dome, leaf);
  } else if (hat === 'kacamata_ilmuwan') {
    const brassMat = flatMat(0xeab308, 0.22, 0.88);
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.1,
      metalness: 0.15,
      clearcoat: 1.0,
      flatShading: true,
    });
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 6, 12), brassMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.y = 0.02;
    const lensL = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.055, 8), lensMat);
    lensL.rotation.x = Math.PI / 2;
    lensL.position.set(-0.1, 0.06, 0.26);
    const lensR = lensL.clone();
    lensR.position.x = 0.1;
    g.add(strap, lensL, lensR);
  } else if (hat === 'baret_seniman') {
    const beretMat = flatMat(0xbe185d, 0.78);
    const stemMat = flatMat(0x1e293b, 0.65);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.13, 9), beretMat);
    disc.position.set(0.03, 0.13, 0);
    disc.rotation.z = -0.18;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 6), stemMat);
    stem.position.set(0.05, 0.21, 0);
    g.add(disc, stem);
  } else if (hat === 'mahkota_cendekia') {
    const goldMat = flatMat(0xfbbf24, 0.2, 0.9);
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      flatShading: true,
    });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.1, 8), goldMat);
    ring.position.y = 0.11;
    g.add(ring);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.17, 5), goldMat);
      spike.position.set(Math.cos(a) * 0.22, 0.22, Math.sin(a) * 0.22);
      g.add(spike);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), gemMat);
    gem.position.set(0, 0.13, 0.25);
    g.add(gem);
  }

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

function buildHead(archetype: CharacterArchetype, skinMat: THREE.MeshStandardMaterial): THREE.Group {
  const headGroup = new THREE.Group();

  // Faceted low-poly chiseled head
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.255, 1), skinMat);
  head.scale.set(0.95, 1.06, 0.98);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Sculpted ears
  for (const sx of [-0.24, 0.24]) {
    const ear = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), skinMat);
    ear.position.set(sx, -0.02, -0.01);
    ear.scale.set(0.55, 1.0, 0.75);
    headGroup.add(ear);
  }

  // Subtle nose bridge
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.085, 4), skinMat);
  nose.rotation.x = Math.PI * 0.45;
  nose.position.set(0, -0.03, 0.245);
  headGroup.add(nose);

  // Expressive Eyes & Brows
  const browMat = flatMat(archetype === 'scholar' ? 0x64748b : 0x3b2416, 0.75);
  const eyeWhiteMat = flatMat(0xffffff, 0.25);
  const irisMat = flatMat(0x52341e, 0.25);
  const pupilMat = flatMat(0x0f172a, 0.12);

  if (archetype === 'ranger') {
    // Hooded ranger face mask & shadowed eyes (Image 4)
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.21, 0.17, 8), flatMat(0x272a30, 0.85));
    mask.position.set(0, -0.08, 0.03);
    headGroup.add(mask);
  }

  if (archetype !== 'monk') {
    for (const ex of [-0.088, 0.088]) {
      const eyeG = new THREE.Group();
      eyeG.position.set(ex, 0.015, 0.22);
      const sclera = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.03), eyeWhiteMat);
      const iris = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.056, 0.02), irisMat);
      iris.position.z = 0.012;
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.032, 0.015), pupilMat);
      pupil.position.z = 0.02;
      const glint = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.01), eyeWhiteMat);
      glint.position.set(0.014, 0.014, 0.025);
      eyeG.add(sclera, iris, pupil, glint);
      headGroup.add(eyeG);
    }
  }

  // Faceted eyebrows
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.028, 0.035), browMat);
    brow.position.set(side * 0.088, 0.08, 0.235);
    brow.rotation.z = side * (archetype === 'monk' ? -0.18 : -0.1);
    headGroup.add(brow);
  }

  // Archetype-specific hair / beard / hood
  if (archetype === 'boy') {
    headGroup.add(buildBoyHair());
  } else if (archetype === 'scholar') {
    const silverMat = flatMat(0x9ea7b3, 0.78);
    const silverDark = flatMat(0x6e7785, 0.8);
    // Silver hair crown
    const hairCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.265, 0), silverMat);
    hairCrown.position.set(0, 0.1, -0.03);
    hairCrown.scale.set(1.02, 0.75, 1.05);
    headGroup.add(hairCrown);
    // Angular low-poly beard (Image 2)
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 6), silverDark);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.22, 0.13);
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.07), silverMat);
    stache.position.set(0, -0.09, 0.23);
    // Glasses
    const frameMat = flatMat(0x3f2e21, 0.35, 0.6);
    for (const gx of [-0.088, 0.088]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 4, 8), frameMat);
      rim.position.set(gx, 0.018, 0.255);
      headGroup.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.015), frameMat);
    bridge.position.set(0, 0.02, 0.255);
    headGroup.add(beard, stache, bridge);
  } else if (archetype === 'ranger') {
    // Draped ranger hood over head (Image 4)
    const hoodMat = flatMat(0xc49f71, 0.82);
    const hood = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), hoodMat);
    hood.position.set(0, 0.04, -0.04);
    hood.scale.set(1.04, 1.12, 1.15);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.24, 5), hoodMat);
    peak.rotation.x = -Math.PI * 0.45;
    peak.position.set(0, 0.1, -0.28);
    headGroup.add(hood, peak);
  }

  return headGroup;
}

export function createStylizedCharacter(options: {
  name: string;
  subtitle?: string;
  cosmetics: PlayerCosmetics;
  showNameplate?: boolean;
  accentColor?: string;
  customOutfitHex?: number;
  archetype?: CharacterArchetype;
}): CharacterRig {
  const archetype: CharacterArchetype = options.archetype ?? 'boy';
  const root = new THREE.Group();

  // Soft radial contact shadow grounded at y = 0.02
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.4),
    new THREE.MeshBasicMaterial({
      map: getShadowTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = flatMat(0xe8b48a, 0.68);
  const sleeveHex = options.customOutfitHex ?? OUTFIT_COLORS[options.cosmetics.outfit] ?? 0x6fb098;
  const sleeveMat = flatMat(sleeveHex, 0.68);
  const sleeveMats: THREE.MeshStandardMaterial[] = [sleeveMat];

  // Shared outfit palettes grounded in Reference Images 1-4
  const vestMat = flatMat(
    archetype === 'scholar'
      ? 0x69452c
      : archetype === 'monk'
      ? 0xa47d58
      : archetype === 'ranger'
      ? 0x5c3c24
      : 0x6e6045, // Reference boy olive-brown vest
    0.78
  );
  const trimMat = flatMat(
    archetype === 'scholar' ? 0xd9cbb8 : archetype === 'ranger' ? 0xd6c3a5 : 0xc4a15a,
    0.72
  );
  const hoodMat = flatMat(
    archetype === 'scholar' ? 0x593a24 : archetype === 'ranger' ? 0xc49f71 : 0xd9583f, // Coral-red hood (Image 1)
    0.76
  );
  const shirtMat = flatMat(0xf4ede0, 0.78);
  const pantsMat = flatMat(
    archetype === 'ranger' ? 0x26282e : archetype === 'monk' ? 0x6b4b32 : 0x2f525c, // Slate-teal trousers (Image 1)
    0.8
  );
  const gaiterMat = flatMat(0x74593d, 0.78);
  const bootUpperMat = flatMat(archetype === 'boy' ? 0xb84530 : 0x5e3c23, 0.66);
  const bootSoleMat = flatMat(archetype === 'boy' ? 0xc9ae6d : 0x3b2617, 0.78);
  const brassMat = flatMat(0xd99b26, 0.25, 0.82);

  // 1. Torso & Layered Vest / Robe (Primary silhouette)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.64, 7), shirtMat);
  torso.position.y = 1.04;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  if (archetype === 'boy') {
    // Orange chest stripe + layered olive vest halves + tan trim + small chest badge (Image 1)
    const collarStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.1, 7), hoodMat);
    collarStripe.position.y = 1.29;
    bodyGroup.add(collarStripe);

    for (const side of [-1, 1]) {
      const vestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.44), vestMat);
      vestPanel.position.set(side * 0.16, 1.03, -0.01);
      vestPanel.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.61, 0.46), trimMat);
      trim.position.set(side * 0.08, 1.03, 0.0);
      bodyGroup.add(vestPanel, trim);
    }
    const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.16), vestMat);
    vestBack.position.set(0, 1.03, -0.17);
    vestBack.castShadow = true;
    const chestBadge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.04), trimMat);
    chestBadge.position.set(-0.16, 1.15, 0.22);
    // Draped coral-red hood collar around neck & back (Image 1)
    const hoodRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.085, 6, 9), hoodMat);
    hoodRing.rotation.x = Math.PI * 0.55;
    hoodRing.position.set(0, 1.35, -0.03);
    const hoodBack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), hoodMat);
    hoodBack.position.set(0, 1.28, -0.23);
    hoodBack.scale.set(1.25, 0.85, 0.85);
    bodyGroup.add(vestBack, chestBadge, hoodRing, hoodBack);
  } else if (archetype === 'scholar') {
    // Layered Scholar Robes + Coat Tail + Sash + Held Books (Image 2)
    const robeCoat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.72, 8), vestMat);
    robeCoat.position.set(0, 1.02, -0.01);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.58, 8), vestMat);
    skirt.position.set(0, 0.56, -0.02);
    const cowl = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 5, 8), hoodMat);
    cowl.rotation.x = Math.PI * 0.5;
    cowl.position.set(0, 1.35, -0.02);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.305, 0.1, 8), flatMat(0x3f291a, 0.75));
    belt.position.y = 0.78;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.05), brassMat);
    buckle.position.set(0, 0.78, 0.29);
    // Held stacked books in left hand
    const book1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.2), flatMat(0x20523c, 0.65));
    book1.position.set(-0.34, 0.86, 0.15);
    const book2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.18), flatMat(0x8f332c, 0.65));
    book2.position.set(-0.27, 0.9, 0.16);
    bodyGroup.add(robeCoat, skirt, cowl, belt, buckle, book1, book2);
  } else if (archetype === 'monk') {
    // Crossed tunic + wide belt sash + pouch (Image 3)
    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.72, 7), vestMat);
    tunic.position.y = 1.02;
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.34), vestMat);
    flap.position.y = 0.62;
    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.305, 0.11, 7), flatMat(0x4a3321, 0.8));
    sash.position.y = 0.8;
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.1), flatMat(0x5c3e26, 0.75));
    pouch.position.set(0.24, 0.66, 0.14);
    bodyGroup.add(tunic, flap, sash, pouch);
  } else if (archetype === 'ranger') {
    // Leather jerkin + diagonal strap + shoulder pauldrons + waist pouches (Image 4)
    const jerkin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.66, 7), vestMat);
    jerkin.position.y = 1.03;
    const cowl = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.1, 5, 8), hoodMat);
    cowl.rotation.x = Math.PI * 0.5;
    cowl.position.y = 1.35;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.52), flatMat(0x7a3b1e, 0.72));
    strap.rotation.z = 0.58;
    strap.position.y = 1.05;
    const steelMat = flatMat(0x8893a1, 0.32, 0.75);
    for (const sx of [-0.34, 0.34]) {
      const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.2, 5), steelMat);
      pauldron.position.set(sx, 1.32, 0);
      pauldron.rotation.z = sx < 0 ? 0.5 : -0.5;
      bodyGroup.add(pauldron);
    }
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.28, 0.1, 7), flatMat(0x472c1b, 0.75));
    belt.position.y = 0.75;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.05), steelMat);
    buckle.position.set(0, 0.75, 0.27);
    bodyGroup.add(jerkin, cowl, strap, belt, buckle);
  }

  // 2. Articulated Faceted Legs + Chunky Rolled Gaiters + Boots (Image 1)
  const makeLeg = (xOffset: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.72, 0);

    const upperLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.34, 6), pantsMat);
    upperLeg.position.y = -0.17;
    upperLeg.castShadow = true;

    // Chunky rolled gaiter cuff around shin (Image 1!)
    const gaiter = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), gaiterMat);
    gaiter.scale.set(1.0, 1.35, 1.05);
    gaiter.position.set(0, -0.4, 0.01);
    gaiter.castShadow = true;

    // Boot ankle collar
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.1, 6), bootSoleMat);
    ankle.position.set(0, -0.55, 0.01);

    // Boot upper + thick cream-tan sole
    const bootBody = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.12, 0.3), bootUpperMat);
    bootBody.position.set(0, -0.62, 0.045);
    bootBody.castShadow = true;
    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.07, 0.34), bootSoleMat);
    bootSole.position.set(0, -0.685, 0.05);
    bootSole.castShadow = true;

    legPivot.add(upperLeg, gaiter, ankle, bootBody, bootSole);
    return legPivot;
  };
  const leftLeg = makeLeg(-0.145);
  const rightLeg = makeLeg(0.145);
  bodyGroup.add(leftLeg, rightLeg);

  // 3. Articulated Faceted Arms + Folded Cuffs + Sculpted Low-Poly Hands
  const makeArm = (xOffset: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 1.28, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, 0.38, 6), sleeveMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 6), flatMat(0x27353d, 0.75));
    cuff.position.y = -0.37;

    // Faceted low-poly hand (palm + thumb)
    const hand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), skinMat);
    hand.scale.set(0.95, 1.1, 1.0);
    hand.position.y = -0.46;
    hand.castShadow = true;

    armPivot.add(sleeve, cuff, hand);
    return armPivot;
  };
  const leftArm = makeArm(-0.35);
  const rightArm = makeArm(0.35);
  bodyGroup.add(leftArm, rightArm);

  // 4. Faceted Head + Archetype Details
  const headGroup = buildHead(archetype, skinMat);
  headGroup.position.y = 1.62;
  bodyGroup.add(headGroup);

  // Hat container (sits atop hair for unlockable accessories)
  const hatContainer = new THREE.Group();
  hatContainer.position.y = 0.24;
  hatContainer.add(buildHatMesh(options.cosmetics.hat));
  headGroup.add(hatContainer);

  const initialSub = options.subtitle || 'Petualang';
  const initialAccent = options.accentColor || '#38bdf8';

  // Floating Nameplate (for player, remote players & NPCs)
  let nameplateSprite: THREE.Sprite | null = null;
  let currentNameplateKey = '';
  if (options.showNameplate) {
    const tex = createNameplateTexture(options.name, initialSub, initialAccent);
    const spriteMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: true,
    });
    nameplateSprite = new THREE.Sprite(spriteMat);
    nameplateSprite.position.y = 2.48;
    nameplateSprite.scale.set(2.15, 0.58, 1);
    root.add(nameplateSprite);
    currentNameplateKey = `${options.name}|${initialSub}|${initialAccent}`;
  }

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    sleeveMats,
    hatContainer,
    nameplateSprite,
    currentNameplateKey,
    animTime: Math.random() * 10,
    currentHat: options.cosmetics.hat,
    currentOutfit: options.cosmetics.outfit,
    archetype,
  };
}

export function updateCharacterNameplate(
  rig: CharacterRig,
  name: string,
  subtitle = 'Petualang',
  accentColor = '#38bdf8'
) {
  const key = `${name}|${subtitle}|${accentColor}`;
  if (rig.currentNameplateKey === key) return;
  rig.currentNameplateKey = key;

  const tex = createNameplateTexture(name, subtitle, accentColor);
  if (rig.nameplateSprite) {
    const mat = rig.nameplateSprite.material as THREE.SpriteMaterial;
    if (mat.map) mat.map.dispose();
    mat.map = tex;
    mat.needsUpdate = true;
  } else {
    const spriteMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: true,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.y = 2.48;
    sprite.scale.set(2.15, 0.58, 1);
    rig.root.add(sprite);
    rig.nameplateSprite = sprite;
  }
}

export function updateCharacterCosmetics(rig: CharacterRig, cosmetics: PlayerCosmetics) {
  if (rig.currentOutfit !== cosmetics.outfit) {
    rig.currentOutfit = cosmetics.outfit;
    const hex = OUTFIT_COLORS[cosmetics.outfit] ?? 0x6fb098;
    for (const m of rig.sleeveMats) {
      m.color.setHex(hex);
    }
  }
  if (rig.currentHat !== cosmetics.hat) {
    rig.currentHat = cosmetics.hat;
    while (rig.hatContainer.children.length > 0) {
      const child = rig.hatContainer.children[0];
      rig.hatContainer.remove(child);
    }
    rig.hatContainer.add(buildHatMesh(cosmetics.hat));
  }
}

export function animateCharacterRig(
  rig: CharacterRig,
  state: 'idle' | 'walk' | 'run' | 'jump',
  delta: number
) {
  rig.animTime += delta;
  const t = rig.animTime;

  if (state === 'jump') {
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -2.2, 12, delta);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.2, 12, delta);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.45, 12, delta);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.35, 12, delta);
    rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, 0.05, 10, delta);
    return;
  }

  if (state === 'walk' || state === 'run') {
    const freq = state === 'run' ? 12.5 : 8.2;
    const amp = state === 'run' ? 0.85 : 0.55;
    const swing = Math.sin(t * freq) * amp;
    const bob = Math.abs(Math.cos(t * freq)) * (state === 'run' ? 0.09 : 0.045);

    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.85;
    rig.rightArm.rotation.x = swing * 0.85;
    rig.bodyGroup.position.y = bob;
    rig.bodyGroup.rotation.x = THREE.MathUtils.damp(
      rig.bodyGroup.rotation.x,
      state === 'run' ? 0.12 : 0.04,
      10,
      delta
    );
    rig.headGroup.rotation.y = Math.sin(t * freq * 0.5) * 0.04;
    return;
  }

  // Idle breathing & subtle look
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, delta);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, delta);
  rig.leftArm.rotation.x = THREE.MathUtils.damp(
    rig.leftArm.rotation.x,
    Math.sin(t * 1.8) * 0.04,
    10,
    delta
  );
  rig.rightArm.rotation.x = THREE.MathUtils.damp(
    rig.rightArm.rotation.x,
    -Math.sin(t * 1.8) * 0.04,
    10,
    delta
  );
  rig.bodyGroup.position.y = Math.sin(t * 2.2) * 0.018;
  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 0, 10, delta);
  rig.headGroup.rotation.y = Math.sin(t * 0.9) * 0.08;
}

export function getCosmeticName(id: HatId | OutfitColorId): string {
  return COSMETICS.find((c) => c.id === id)?.name || id;
}
