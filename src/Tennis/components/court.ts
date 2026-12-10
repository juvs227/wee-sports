import * as THREE from 'three';
import {TENNIS_COURT} from '../tennisRules';
import type {TennisArenaId} from '../../../shared/tennisArenas.js';
import {paintedTexture} from '../../bowling/scenery/architecture';

const COURT_WIDTH = 20;
const COURT_LENGTH = 50;

// Paint the run-off, surface finish and dressing only. The rules still supply
// every painted line below, including the singles sidelines and service boxes.
function playingSurface(arena: TennisArenaId, anisotropy: number) {
  const palette = {
    park: ['#477d62', '#377754'],
    citrus: ['#a94f32', '#a64729'],
    skyline: ['#497d7b', '#325797'],
  }[arena];
  const map = paintedTexture(768, 1536, ctx => {
    const {width, height} = ctx.canvas;
    const px = width / COURT_WIDTH;
    const pz = height / COURT_LENGTH;
    const left = width / 2 - TENNIS_COURT.halfWidth * px;
    const top = height / 2 - TENNIS_COURT.halfLength * pz;
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = palette[1];
    ctx.fillRect(left, top, width - 2 * left, height - 2 * top);
    if (arena === 'park') {
      ctx.fillStyle = 'rgba(233,251,191,0.035)';
      for (let i = 0; i < 12; i += 2) {
        ctx.fillRect(left, top + (height - 2 * top) * i / 12, width - 2 * left, (height - 2 * top) / 12);
      }
    }
    if (arena === 'citrus') {
      // The drag broom leaves fine overlapping arcs in the clay.
      for (let pass = 0; pass < 7; pass++) {
        for (let tooth = 0; tooth < 16; tooth++) {
          ctx.strokeStyle = tooth % 3 === 0 ? '#703c2b27' : '#e09c671d';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.ellipse((pass % 2 ? 0.81 : 0.2) * width, height * pass / 6, 160 + tooth * 2.8, 74 + tooth * 1.7, pass * 0.37, 0.2, 4.5);
          ctx.stroke();
        }
      }
    }
    const pixels = ctx.getImageData(0, 0, width, height);
    let seed = 17;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grit = (seed / 4294967296 - 0.5) * (arena === 'citrus' ? 19 : 9);
      pixels.data[i] += grit;
      pixels.data[i + 1] += grit;
      pixels.data[i + 2] += grit;
    }
    ctx.putImageData(pixels, 0, 0);
  });
  map.anisotropy = Math.min(anisotropy, 8);
  return new THREE.MeshStandardMaterial({map, roughness: arena === 'citrus' ? 1 : 0.84});
}

export function createCourt(arena: TennisArenaId = 'park', anisotropy = 1): THREE.Group {
  const group = new THREE.Group();
  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT_WIDTH, COURT_LENGTH),
    playingSurface(arena, anisotropy),
  );
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.02;
  court.receiveShadow = true;
  group.add(court);
  const {halfWidth, halfLength, serviceLine, lineWidth} = TENNIS_COURT;
  const paint = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  });
  const line = (x: number, z: number, width: number, depth: number): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), paint);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.025, z);
    group.add(mesh);
  };
  for (const x of [-1, 1])
    line(x * (halfWidth - lineWidth / 2), 0, lineWidth, halfLength * 2);
  for (const z of [-1, 1]) {
    line(0, z * (halfLength - lineWidth / 2), halfWidth * 2, lineWidth);
    line(0, z * (serviceLine - lineWidth / 2), halfWidth * 2, lineWidth);
    line(0, z * (halfLength - 0.1), lineWidth, 0.2);
  }
  line(0, 0, lineWidth, serviceLine * 2);
  return group;
}
