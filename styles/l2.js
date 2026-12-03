// Render style of level 2: an illustrated textbook. Clean matte surfaces, soft light, a light studio, no outlines.
import * as THREE from 'three';
import { setupEnvironment } from './environment.js';
import { C } from '../assets/shared/util.js';

export const PAL = {
  plain: '#f4f1ea', stand: '#fbfaf7', grass: '#8cc56a', leaf: '#5fa862', soil: '#a9805e', wood: '#c69a6b', skin: '#f1c7a3', cloth: '#4f8fd6',
  wall: '#f4ecdf', roof: '#d9654a', stone: '#b8bcc8', water: '#4b97d8', land: '#8ec26d', ice: '#f5f9fc', sand: '#e6cf96',
  metal: '#aeb8c8', brass: '#d2a857', glass: '#cfeaf7', glow: '#ffd24a', ink: '#27324d',
  day: '#ffcf4a', night: '#33427a', warm: '#e8483f', cool: '#3d7fe0', fresh: '#3fae6a',
};

const PRESETS = {
  // light studio for exhibits on a stand
  lab: { top: '#cfdff2', hor: '#f4f2ee', bot: '#e2e5ec', glowAmt: 0,
    sun: '#fff6e8', sunI: 2.2, sky: '#dfe8ff', gnd: '#d8c8d8', hemiI: 1.9, rim: '#ffffff', rimI: .4, fog: '#f4f2ee' },
  // darkened studio: the exhibit's own lamp does the lighting, so day and night on a globe read clearly
  dim: { top: '#1b2443', hor: '#33406b', bot: '#232c50', glow: '#ffd9a0', glowAmt: .22, glowPow: 2.5,
    sun: '#fff3dc', sunI: 3.0, sky: '#5a6cb0', gnd: '#3c4a86', hemiI: .95, rim: '#9fb4ff', rimI: .3, fog: '#33406b', stars: .0 },
  day: { top: '#4f9fe6', hor: '#d8ecfb', bot: '#c9e2f5', glow: '#fff6d8', glowAmt: .3, glowPow: 12,
    sun: '#fff4e0', sunI: 2.2, sky: '#d6e6ff', gnd: '#d0c0e0', hemiI: 2.0, rim: '#ffffff', rimI: .45, fog: '#d8ecfb', fogD: .006 },
};

const mats = new Map();
/** Material by meaning. opts: color, map, opacity, emissive, emissiveIntensity, rough, metal, side. */
function mat(L, name, o) {
  const color = o.color || PAL[name] || PAL.plain;
  const key = [name, C(color).getHexString(), o.map ? o.map.uuid : '', o.opacity ?? 1, o.emissive ? C(o.emissive).getHexString() : '', o.emissiveIntensity ?? 1, o.rough ?? '', o.metal ?? '', o.side ?? 0].join('|');
  if (mats.has(key)) return mats.get(key);
  let m;
  if (name === 'glow') m = new THREE.MeshBasicMaterial({ color, map: o.map || null, transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide });
  else {
    const glass = name === 'glass', shiny = name === 'metal' || name === 'brass';
    m = new THREE.MeshStandardMaterial({
      color: o.map ? '#ffffff' : color, map: o.map || null,
      roughness: o.rough ?? (shiny ? .42 : name === 'water' || glass ? .3 : .82), metalness: o.metal ?? (shiny ? .55 : 0),
      emissive: o.emissive || '#000000', emissiveIntensity: o.emissiveIntensity ?? 1,
      transparent: glass || (o.opacity ?? 1) < 1, opacity: glass ? (o.opacity ?? .4) : (o.opacity ?? 1), side: o.side ?? THREE.FrontSide,
    });
  }
  mats.set(key, m);
  return m;
}

export default {
  id: 2, fov: 36, tone: THREE.NeutralToneMapping, PAL,
  init(L) { setupEnvironment(L, PRESETS, { first: 'lab' }); },
  mat,
  render(L) { L.renderer.render(L.scene, L.camera); },
};
