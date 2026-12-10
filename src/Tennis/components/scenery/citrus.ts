import * as THREE from 'three';
import {Architecture, finish, paintedTexture} from '../../../bowling/scenery/architecture';
import {benches, Garden, plaque} from './furniture';

/** Each arcade has a vaulted opening and deep, shaded portico behind it. */
function arcadeBay(width: number, height: number) {
  const half = width / 2, radius = half - .25, shoulder = height * .44;
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0);
  shape.lineTo(-radius, 0);
  shape.lineTo(-radius, shoulder);
  shape.absarc(0, shoulder, radius, Math.PI, 0, true);
  shape.lineTo(radius, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, height);
  shape.lineTo(-half, height);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {depth: .5, bevelEnabled: false, curveSegments: 16});
}

function ceramicTiles() {
  const texture = paintedTexture(256, 64, ctx => {
    ctx.fillStyle = '#f9ead0';
    ctx.fillRect(0, 0, 256, 64);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#496694';
    ctx.strokeRect(1.5, 2, 253, 60);
    for (let x = 16; x < 256; x += 32) {
      ctx.fillStyle = '#416397';
      ctx.beginPath(); ctx.moveTo(x - 13, 32); ctx.lineTo(x, 13); ctx.lineTo(x + 13, 32); ctx.lineTo(x, 51); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e4b263';
      ctx.beginPath(); ctx.arc(x, 32, 4, 0, Math.PI * 2); ctx.fill();
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = 4;
  return new THREE.MeshStandardMaterial({map: texture, roughness: .42});
}

export function buildCitrusCourt(parts: Architecture) {
  const stucco = finish('#e0b184'), stone = finish('#f1d4a1'), tile = ceramicTiles();
  const cotta = finish('#ab5837'), rim = finish('#ce8451'), backstop = finish('#465940');
  const floor = finish('#ac9571'), ochre = finish('#a67e54'), joinery = finish('#4c6661');
  const bronze = finish('#b79655'), blossom = finish('#cd5980');
  const shade = finish('#304c75'), cream = finish('#f1dfbb');
  const garden = new Garden(parts, '#587948', '#8ca154');
  const label = plaque('Citrus Court', '#f0dbb3', '#254c82', 'bold italic 92px Georgia', '#42689b');
  const bayWidth = 3.70;
  const bay = arcadeBay(bayWidth, 4.8);
  const pot = new THREE.CylinderGeometry(1, .65, 1, 24);
  const rotundaRoof = new THREE.ConeGeometry(1, 1, 48);
  const globe = new THREE.SphereGeometry(1, 12, 10);
  parts.casts.add(stucco);
  parts.casts.add(cream);
  parts.casts.add(shade);
  parts.box(floor, 0, -.51, 0, 132, .96, 132);
  parts.box(cotta, 0, -.12, 0, 35, .21, 60);
  benches(parts, '#8e6542', '#5e5945', 8.8);
  for (const end of [-1, 1]) {
    const angle = end < 0 ? 0 : Math.PI;
    parts.box(backstop, 0, 1.54, end * 19.7, 20.1, 3.08, .44);
    parts.box(stone, 0, 3.11, end * 19.7, 20.3, .14, .55);
    parts.part(label, parts.panel, -end * 5.7, 1.94, end * 19.45, 4.36, .685, 1, 0, angle);
    parts.box(stone, 0, 1.7, end * 25.2, 27.2, 3.4, 7.3);
    parts.box(ochre, 0, 4.76, end * 26.1, 25.8, 5.85, .75);
    for (let i = -3; i <= 3; i++) {
      const x = i * bayWidth;
      parts.part(stucco, bay, x, 2.65, end * 22.75, 1, 1, 1.8, 0, angle);
      parts.box(stone, x - 1.66, 4.8, end * 22.03, .60, .15, 1.2);
      parts.box(stone, x - 1.66, 3.47, end * 22.1, .63, .43, 1.18);
      parts.box(joinery, x, 4.78, end * 25.68, 1.34, 2.75, .12);
      parts.box(stone, x, 6.20, end * 25.67, 1.52, .13, .15);
      parts.cylinder(bronze, x, 6.54, end * 23.7, .06, .85);
      parts.part(cream, globe, x, 6.02, end * 23.7, .16, .25, .16);
      parts.part(cotta, pot, x + .64, 3.66, end * 22.1, .38, .56, .38);
      garden.tree(x + .64, end * 22.1, 3.92, 1.64, .61, true);
    }
    parts.box(stone, 0, 7.49, end * 22.8, 26.5, .19, 2.2);
    parts.part(tile, parts.panel, 0, 7.16, end * 21.78, 25.8, .39, 1, 0, angle);
    parts.box(cotta, 0, 7.71, end * 24.55, 26.8, .23, 5.8, -end * .11);
    // The corner belvedere rises above the tiled colonnade.
    const towerX = -end * 8.8, towerZ = end * 25.0;
    parts.cylinder(stucco, towerX, 6.55, towerZ, 3.1, 3.1);
    parts.cylinder(tile, towerX, 8.05, towerZ, 3.17, .53);
    parts.cylinder(stone, towerX, 8.43, towerZ, 3.28, .22);
    parts.part(cotta, rotundaRoof, towerX, 9.06, towerZ, 3.48, 1.25, 3.48);
    for (const side of [-1, 1]) {
      garden.cypress(side * 13.7, end * 21.8, 7.8);
      garden.cypress(side * 15.6, end * 24.9, 9.1);
      for (const depth of [2.6, 15.5]) {
        const x = side * 8.32, z = end * depth;
        parts.part(cotta, pot, x, .52, z, .65, 1.04, .65);
        parts.cylinder(rim, x, .99, z, .69, .14);
        garden.tree(x, z, 1.03, 2.7, .88, true);
      }
      for (let vine = 0; vine < 8; vine++) {
        const x = side * (5.24 + vine * .64), z = end * (19.40 - .10 * Math.sin(vine));
        const y = 3.17 + .18 * Math.sin(vine * 3);
        garden.shrub(x, y, z, .69, .39 + .25 * Math.cos(vine), .32);
        garden.flowers(blossom, x, y + .10, z - end * .21, .62, .19);
      }
      for (let step = 0; step < 10; step++) {
        const h = (step + 1) * .32;
        parts.box(stone, side * 9.45, h / 2, end * (16.2 + step * .42), 1.90, h, .45);
      }
      // Individually striped awnings shade the bench bays against the stucco.
      for (let stripe = 0; stripe < 13; stripe++) {
        const sz = end * 8.1 + (stripe - 6) * .33;
        const cloth = stripe % 2 === 0 ? shade : cream;
        parts.box(cloth, side * 9.63, 2.83, sz, 2.38, .07, .335, 0, 0, side * .22);
        parts.box(cloth, side * 8.47, 2.46, sz, .065, .27, .335);
      }
      parts.box(stucco, side * 10.76, 1.65, end * 9.9, .48, 3.30, 19.84);
      parts.box(cotta, side * 10.76, 3.34, end * 9.9, .69, .18, 19.9);
      parts.box(stone, side * 10.76, 3.18, end * 9.9, .60, .08, 19.9);
      for (let row = 0; row < 3; row++) {
        const oz = end * (4 + row * 6.7);
        garden.tree(side * (15.2 + row % 2), oz, 0, 5.4 + row % 2, 1.68, true);
        garden.cypress(side * 21, oz - end * 2.0, 7.6 + row);
      }
    }
  }
}
