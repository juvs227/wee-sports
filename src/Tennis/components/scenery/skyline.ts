import * as THREE from 'three';
import {Architecture, finish, paintedTexture} from '../../../bowling/scenery/architecture';
import {benches, Garden, meshFence, plaque} from './furniture';

function brickwork() {
  const map = paintedTexture(256, 128, ctx => {
    ctx.fillStyle = '#947766';
    ctx.fillRect(0, 0, 256, 128);
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 8; col++) {
        ctx.fillStyle = ['#846055', '#795a51', '#8a665b', '#725850'][Math.abs(col * 3 + row * 5) % 4];
        ctx.fillRect(col * 32 + (row % 2) * 16, row * 16, 31, 15);
      }
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 2);
  return new THREE.MeshStandardMaterial({map, roughness: .93});
}

export function buildSkylineCourt(parts: Architecture) {
  const stone = finish('#404d55'), enamel = finish('#25494d', .55), copper = finish('#ad7c53', .41, .18);
  const brass = finish('#c69d67', .46, .2), fence = '#52616b', brick = brickwork();
  const glow = new THREE.MeshBasicMaterial({color: '#ffdaa0', toneMapped: false});
  const urn = finish('#afab9b'), soil = finish('#43443e');
  const garden = new Garden(parts, '#597349', '#8c9e61');
  const buildingMap = paintedTexture(256, 256, ctx => {
    ctx.fillStyle = '#373d50';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 10; col++) {
        const n = Math.abs(Math.floor(Math.sin(row * 61 + col * 107) * 724));
        ctx.fillStyle = ['#846d64', '#454b5a', '#a5896f', '#596175', '#c49d73', '#494e60'][n % 6];
        ctx.fillRect(col * 26 + 3, row * 22 + 3, 13, 12);
      }
    }
  });
  const facades = new THREE.MeshBasicMaterial({map: buildingMap});
  const lampShade = new THREE.ConeGeometry(1, 1, 20);
  const lampArm = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(.04, .41, 0),
    new THREE.Vector3(.30, .72, 0), new THREE.Vector3(.73, .78, 0), new THREE.Vector3(.96, .54, 0),
  ]), 16, .065, 8, false);
  const wordmark = plaque('Skyline Rally', '#21434a', '#ffddac', 'bold italic 98px Georgia', '#bd8d55');
  parts.box(stone, 0, -.63, 0, 22.25, 1.2, 51.1);
  benches(parts, '#c19b6f', '#39464b', 8.3);
  meshFence(parts, 10.1, 41, 3.22, fence);
  for (const side of [-1, 1]) {
    parts.box(brick, side * 10.13, .54, 0, .38, 1.08, 50.8);
    parts.box(copper, side * 10.13, 1.13, 0, .51, .10, 50.9);
    parts.box(brass, side * 10.13, 1.68, 0, .056, .055, 41);
    // Layered roofs and window grids sit below the rooftop coping and meet the skyline.
    for (let block = -4; block <= 4; block++) {
      const x = side * (17 + Math.abs(block % 3) * 2.1), z = block * 8.3;
      const height = 9 + Math.cos(block * 4.2) * 2.2;
      parts.box(facades, x, height / 2 - 10.6, z, 6.8, height, 7.8);
      parts.box(stone, x, height - 10.5, z, 7.03, .3, 8);
      parts.box(brick, x + .8 * side, height - 9.8, z + 1.3, 2.7, 1.22, 3.3);
    }
  }
  for (const end of [-1, 1]) {
    const z = end * 20.65, face = end < 0 ? 0 : Math.PI;
    parts.box(brick, 0, 1.64, z, 20.4, 3.28, .49);
    parts.box(copper, 0, 3.33, z, 20.58, .12, .61);
    parts.box(enamel, 0, 1.52, z - end * .25, 16.5, 2.94, .20);
    for (let step = 0; step < 3; step++) {
      const width = 10.35 - step * 1.38, h = 4.2 + step * .36;
      parts.box(enamel, 0, h / 2, end * (21.3 - step * .18), width, h, .64);
      parts.box(copper, 0, h, end * (21.3 - step * .18), width, .075, .78);
    }
    parts.part(wordmark, parts.panel, 0, 3.86, end * 20.59, 6.72, 1.05, 1, 0, face);
    for (const side of [-1, 1]) {
      const x = side * 6.25;
      for (const depth of [5.65, 15.7]) {
        const px = side * 8.78, pz = depth * end;
        parts.box(urn, px, .43, pz, 1.02, .84, 1.24);
        parts.box(urn, px, .83, pz, 1.13, .13, 1.35);
        parts.box(soil, px, .91, pz, .94, .065, 1.15);
        garden.shrub(px, 1.37, pz, .65, .66, .72);
      }
      // Fluted art-deco pilasters step up above the continuous backstop.
      for (let flute = -2; flute <= 2; flute++) {
        const h = 5.20 - Math.abs(flute) * .50;
        parts.box(enamel, x + flute * .31, h / 2, end * 21.1, .32, h, 1.75 - Math.abs(flute) * .16);
        parts.box(brass, x + flute * .31 - .11, h / 2, end * (20.2 + Math.abs(flute) * .08), .045, h, .065);
      }
      // Shielded court lights, set outside the field of play and camera path.
      for (const depth of [5.4, 16.7]) {
        const poleX = side * 9.82, poleZ = end * depth;
        parts.cylinder(stone, poleX, 2.18, poleZ, .095, 4.36);
        parts.part(stone, lampArm, poleX, 4.34, poleZ, 1, 1, 1, 0, side < 0 ? 0 : Math.PI);
        parts.part(stone, lampShade, poleX - side * .96, 4.82, poleZ, .41, .29, .41);
        parts.cylinder(glow, poleX - side * .96, 4.67, poleZ, .392, .09);
        parts.box(glow, poleX - side * .11, 1.83, poleZ, .085, .47, .16);
      }
    }
  }
}
