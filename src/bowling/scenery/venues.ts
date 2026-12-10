import * as THREE from 'three';
import type {BowlingArenaId} from '../../../shared/bowlingArenas.js';
import {Architecture, finish, paintedTexture, timberFinish} from './architecture';
import {buildLanes} from './laneFinish';

const COAST = new URL('./breakwater-vista.webp', import.meta.url).href;
const MOON = new URL('./orbit-vista.webp', import.meta.url).href;
const sideWalls = [-1, 1];

function vista(parts: Architecture, url: string, onLoad: () => void) {
  // An open, curved cyclorama covers the entire playable camera path. Its
  // horizon stays behind the physical railings/windows during a delivery.
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= 64; i++) {
    const u = i / 64;
    const offset = 0.5 - u;
    // Keep the lunar disc circular in the observation windows, then widen
    // the outer wings to cover the camera as it tracks down the approach.
    const angle = url === MOON
      ? offset * (1.5 + 0.95 * (2 * offset) ** 4) + 0.105
      : offset * Math.PI * 0.78;
    const x = 48 * Math.sin(angle);
    const z = 3 + 48 * Math.cos(angle);
    positions.push(x, -12, z, x, 12, z);
    uvs.push(u, 0, u, 1);
    const n = i * 2;
    if (i < 64) indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const texture = new THREE.TextureLoader().load(url, onLoad);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({map: texture, side: THREE.DoubleSide, toneMapped: false, fog: false});
  parts.part(material, geometry, 0, url === MOON ? -1.7 : 0, 0);
}

/** A curved timber structural rib and its thinner concentric roof skin. */
function pavilionArch(radius: number, rise: number, thickness: number, depth: number) {
  const shape = new THREE.Shape();
  shape.moveTo(radius, 0);
  shape.absellipse(0, 0, radius, rise, 0, Math.PI, false, 0);
  shape.lineTo(-radius + thickness, 0);
  shape.absellipse(0, 0, radius - thickness, rise - thickness, Math.PI, 0, true, 0);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: false, curveSegments: 28});
  const pos = geom.getAttribute('position');
  const normal = geom.getAttribute('normal');
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / radius;
    const y = pos.getY(i) / rise;
    const along = Math.atan2(y, x) / Math.PI;
    const across = Math.abs(normal.getZ(i)) > 0.5 ? (1 - Math.hypot(x, y)) * rise / thickness : pos.getZ(i) / depth;
    uv.setXY(i, along * 6, across);
  }
  return geom;
}

function breakwater(parts: Architecture, onLoad: () => void) {
  vista(parts, COAST, onLoad);
  const timber = timberFinish('#ba8859');
  const shell = finish('#f0dcca');
  const slat = finish('#ba9974');
  const post = finish('#579a90', 0.48);
  const cap = finish('#e2d3ae', 0.48);
  const coral = finish('#cb6049');
  const brass = finish('#927640', 0.37, 0.35);
  const lamp = new THREE.MeshBasicMaterial({color: '#ffe9b4', toneMapped: false});
  const arch = pavilionArch(5.05, 2.0, 0.25, 0.22);
  const roof = pavilionArch(5.18, 2.16, 0.14, 28.7);
  const columnTop = 2.65;
  parts.part(shell, roof, 0, columnTop, -6.3);
  // Narrow boards follow the barrel roof between the laminated timber ribs.
  for (let i = 1; i < 46; i++) {
    const angle = Math.PI * i / 46;
    parts.box(slat, 5.033 * Math.cos(angle), columnTop + 2.018 * Math.sin(angle),
      8.05, 0.018, 0.021, 28.7);
  }
  const shade = new THREE.ConeGeometry(0.29, 0.16, 32);
  parts.casts.add(timber);
  parts.casts.add(post);
  parts.casts.add(coral);
  for (const z of [-4.8, -0.4, 4, 8.4, 12.8, 17.2, 21.6]) {
    parts.part(timber, arch, 0, columnTop, z);
    for (const side of sideWalls) {
      const x = side * 4.91;
      parts.cylinder(post, x, 1.19, z + 0.11, 0.16, 2.94);
      parts.cylinder(cap, x, 2.59, z + 0.11, 0.217, 0.16);
      parts.cylinder(brass, x, 0.03, z + 0.11, 0.181, 0.14);
      parts.cylinder(cap, x, 0.15, z + 0.11, 0.173, 0.075);
    }
    parts.cylinder(brass, 0, 4.13, z + 0.12, 0.015, 0.53);
    parts.part(brass, shade, 0, 3.85, z + 0.12);
    parts.cylinder(lamp, 0, 3.762, z + 0.12, 0.263, 0.041);
  }
  for (const side of sideWalls) {
    const x = 5.43 * side;
    for (const y of [0.18, 0.51, 0.85]) parts.box(coral, x, y, 8.15, 0.045, y === 0.85 ? 0.077 : 0.038, 28.8);
    for (let z = -5.85; z <= 22; z += 2.2) parts.box(coral, x, 0.23, z, 0.058, 1.28, 0.058);
    for (let i = 0; i < 8; i++) parts.box(slat, side * (4.13 + i * 0.21), -0.14, 8, 0.203, 0.15, 28.8);
  }
}

/** Octagonal glazing cut out of solid station sidewalls. */
function observationWindow() {
  const shape = new THREE.Shape();
  shape.moveTo(-4, -1.38);
  shape.lineTo(4, -1.38);
  shape.lineTo(4, 1.38);
  shape.lineTo(-4, 1.38);
  shape.closePath();
  const window = new THREE.Path();
  window.moveTo(-3.42, -1.08);
  window.lineTo(-3.78, -0.72);
  window.lineTo(-3.78, 0.76);
  window.lineTo(-3.44, 1.1);
  window.lineTo(3.44, 1.1);
  window.lineTo(3.78, 0.76);
  window.lineTo(3.78, -0.72);
  window.lineTo(3.42, -1.08);
  window.closePath();
  shape.holes.push(window);
  return new THREE.ExtrudeGeometry(shape, {depth: 0.12, bevelEnabled: true, bevelThickness: 0.038, bevelSize: 0.038, bevelSegments: 1});
}

function orbit(parts: Architecture, onLoad: () => void) {
  vista(parts, MOON, onLoad);
  const hull = finish('#535968', 0.52, 0.11);
  const shadow = finish('#373e4d');
  const seal = finish('#8b8f98', 0.43, 0.22);
  const orange = finish('#d28742', 0.45, 0.13);
  const upholstery = finish('#bfac8e', 0.71);
  const lamp = new THREE.MeshBasicMaterial({color: '#ffdc9a', toneMapped: false});
  const signal = new THREE.MeshBasicMaterial({color: '#ff9d3e', toneMapped: false});
  parts.casts.add(upholstery);
  parts.casts.add(orange);
  parts.box(shadow, 0, 3.63, 8.1, 11.8, 0.26, 29.4);
  parts.box(hull, 0, 1.48, 21.65, 11.7, 4.2, 0.35);
  const frame = observationWindow();
  for (const s of sideWalls) {
    const x = s * 5.72;
    parts.box(hull, s * 4.94, -0.19, 8, 1.72, 0.14, 29.4);
    parts.box(seal, s * 4.12, -0.113, 8, 0.038, 0.009, 29.4);
    parts.box(hull, x, -0.04, 8, 0.32, 1.25, 29.4);
    parts.box(hull, x, 3.43, 8, 0.36, 0.35, 29.4);
    parts.box(orange, x - s * 0.14, 0.56, 8, 0.12, 0.085, 29.4);
    for (const z of [-2, 6, 14, 22]) {
      parts.part(seal, frame, x, 1.95, z, 1, 1, 1, 0, s * Math.PI / 2);
      // Segmented ochre bench and service console beneath each observation bay.
      const seatX = s * 5.1;
      parts.part(shadow, parts.cushion, seatX, -0.02, z, 0.67, 0.45, 3.7);
      for (let i = 0; i < 7; i++) {
        const seatZ = z - 1.53 + i * 0.51;
        parts.part(upholstery, parts.cushion, seatX, 0.22, seatZ, 0.65, 0.15, 0.50);
        parts.part(upholstery, parts.cushion, seatX + s * 0.26, 0.43, seatZ, 0.14, 0.42, 0.50, 0, 0, s * -0.08);
      }
      parts.part(orange, parts.cushion, seatX, 0.06, z + 2.54, 0.83, 0.82, 0.72);
      parts.box(shadow, seatX, 0.49, z + 2.54, 0.65, 0.045, 0.55);
      for (let k = 0; k < 4; k++) parts.box(signal, seatX - s * 0.07, 0.523, z + 2.34 + k * 0.12, 0.31, 0.014, 0.036);
    }
  }
  for (let z = -4.5; z < 22; z += 2.85) {
    parts.box(hull, 0, 3.40, z, 11.45, 0.25, 0.29);
    for (const x of [-3.9, -1.97, 0, 1.97, 3.9]) {
      parts.box(hull, x, 3.49, z + 1.4, 1.72, 0.1, 2.22);
      if (x === 0) {
        parts.box(lamp, x, 3.41, z + 1.4, 1.21, 0.061, 1.24);
      } else if (Math.abs(x) > 3) {
        parts.box(signal, x, 3.41, z + 1.4, 0.36, 0.065, 1.46);
      } else {
        for (let vent = -2; vent <= 2; vent++) parts.box(shadow, x + vent * 0.14, 3.42, z + 1.41, 0.052, 0.035, 0.85);
      }
    }
  }
}

function clubhouse(parts: Architecture) {
  const darkGreen = finish('#173c34');
  const green = finish('#2c5549');
  const walnut = timberFinish('#845d40');
  const brass = finish('#b49358', 0.37, 0.43);
  const leather = finish('#965a42', 0.51);
  const plaster = finish('#b9aa87', 0.85);
  const lamp = new THREE.MeshBasicMaterial({color: '#ffe7a8', toneMapped: false});
  const globe = new THREE.SphereGeometry(1, 20, 12);
  const badge = paintedTexture(320, 420, ctx => {
    ctx.fillStyle = '#172f29';
    ctx.fillRect(0, 0, 320, 420);
    ctx.strokeStyle = '#be9e61';
    ctx.lineWidth = 5;
    ctx.strokeRect(13, 13, 294, 394);
    ctx.strokeRect(22, 22, 276, 376);
    ctx.translate(160, 204);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-77, -77, 154, 154);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#eed8a3';
    ctx.beginPath();
    ctx.moveTo(-13, 61);
    ctx.bezierCurveTo(-56, 42, -18, 2, -15, -13);
    ctx.bezierCurveTo(-8, -32, -28, -66, 0, -67);
    ctx.bezierCurveTo(27, -66, 8, -32, 15, -13);
    ctx.bezierCurveTo(18, 2, 56, 42, 13, 61);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a85845';
    ctx.fillRect(-13, -27, 26, 6);
    ctx.fillRect(-13, -17, 26, 5);
  });
  const artwork = new THREE.MeshBasicMaterial({map: badge, toneMapped: false});
  const pennant = paintedTexture(256, 360, ctx => {
    ctx.beginPath();
    ctx.moveTo(10, 10);
    ctx.lineTo(246, 10);
    ctx.lineTo(246, 224);
    ctx.lineTo(128, 348);
    ctx.lineTo(10, 224);
    ctx.closePath();
    ctx.fillStyle = '#9d503c';
    ctx.fill();
    ctx.strokeStyle = '#d4b77f';
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.fillStyle = '#ffe5ad';
    ctx.font = 'bold italic 112px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('W', 122, 172);
    ctx.fillRect(72, 201, 112, 6);
    ctx.fillRect(90, 215, 76, 4);
  });
  const banner = new THREE.MeshBasicMaterial({map: pennant, transparent: true, toneMapped: false});
  const upholstery = finish('#83543f', 0.59);
  parts.casts.add(leather);
  parts.casts.add(upholstery);
  const carpetMap = paintedTexture(128, 128, ctx => {
    ctx.fillStyle = '#343e35';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#4b5241';
    ctx.lineWidth = 2;
    for (const dx of [-64, 0, 64, 128]) {
      ctx.beginPath();
      ctx.moveTo(dx, 0);
      ctx.lineTo(dx + 64, 64);
      ctx.lineTo(dx, 128);
      ctx.stroke();
    }
  });
  carpetMap.wrapS = carpetMap.wrapT = THREE.RepeatWrapping;
  carpetMap.repeat.set(3, 48);
  const carpet = new THREE.MeshStandardMaterial({map: carpetMap, roughness: 1});

  parts.box(darkGreen, 0, 3.85, 8.3, 11.7, 0.23, 29.5);
  parts.box(green, 0, 1.76, 21.35, 11.7, 4.42, 0.3);
  for (const side of sideWalls) {
    const x = side * 5.62;
    parts.box(carpet, side * 4.94, -0.19, 8, 1.72, 0.14, 29.4);
    parts.box(green, x, 1.77, 8.25, 0.24, 4.44, 29.5);
    parts.box(walnut, x - side * 0.15, 0.16, 8, 0.12, 1.12, 29.3);
    for (const y of [0.62, 0.72, 3.33]) parts.box(brass, x - side * 0.22, y, 8, 0.065, 0.035, 29.3);
    for (let bay = 0; bay < 7; bay++) {
      const z = -4.2 + bay * 4.2;
      parts.box(darkGreen, x - side * 0.16, 2, z, 0.19, 2.7, 0.22);
      parts.box(brass, x - side * 0.27, 1.77, z, 0.025, 0.54, 0.13);
      parts.part(lamp, globe, x - side * 0.4, 2, z, 0.15, 0.18, 0.15);
      parts.part(bay % 2 ? banner : artwork, parts.panel, x - side * 0.14, 2.04,
        z + 2.1, 0.86, 1.16, 1, 0, -side * Math.PI / 2);
      parts.box(walnut, side * 5.02, -0.01, z + 2.1, 0.59, 0.38, 2.85);
      // Separate rounded cushions, armrests and brass foot rails make low club booths.
      for (let seat = -1; seat <= 1; seat++) {
        const seatZ = z + 2.1 + seat * 0.88;
        parts.part(leather, parts.cushion, side * 4.98, 0.215, seatZ, 0.72, 0.19, 0.87);
        parts.part(upholstery, parts.cushion, side * 5.22, 0.48, seatZ, 0.2, 0.55, 0.87, 0, 0, -side * 0.11);
      }
      for (const end of [-1.41, 1.41]) parts.part(leather, parts.cushion, side * 4.98, 0.31, z + 2.1 + end, 0.68, 0.31, 0.13);
      parts.box(brass, side * 4.68, 0.006, z + 2.1, 0.032, 0.038, 2.82);
    }
  }
  for (const z of [-4.2, 0, 4.2, 8.4, 12.6, 16.8, 21]) {
    parts.box(walnut, 0, 3.56, z, 11.38, 0.34, 0.24);
    for (const x of [-3.6, 0, 3.6]) {
      parts.box(plaster, x, 3.73, z + 2.03, 3.29, 0.11, 3.84);
      parts.box(walnut, x - 1.72, 3.55, z + 2.03, 0.13, 0.31, 4.04);
      parts.cylinder(brass, x, 3.42, z + 2.03, 0.023, 0.5);
      parts.cylinder(brass, x, 3.15, z + 2.03, 0.24, 0.10);
      parts.part(lamp, globe, x, 3.08, z + 2.03, 0.21, 0.115, 0.21);
    }
  }
  for (let i = -18; i <= 18; i++) {
    parts.box(walnut, i * 0.29, 1.76, 21.14, 0.095, 4.17, 0.10);
  }
}

/** Softbox and skylight reflections give the lacquered boards, ball and trim a
 * common light source. Three derives a filtered environment from this tiny map. */
function reflectionMap(coast: boolean, orbiting: boolean) {
  const map = paintedTexture(256, 128, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0, coast ? '#e4d4bf' : '#969497');
    sky.addColorStop(0.42, coast ? '#d8e3e6' : '#384155');
    sky.addColorStop(0.55, coast ? '#70a8aa' : '#565054');
    sky.addColorStop(0.68, '#a68765');
    sky.addColorStop(1, '#514035');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = orbiting ? '#ffe5ba' : '#fff2d4';
    for (const x of [12, 78, 145, 211]) ctx.fillRect(x, 23, 20, 9);
    ctx.fillStyle = coast ? '#e3f4f6' : orbiting ? '#9caabf' : '#ae9471';
    ctx.fillRect(14, 47, 79, 12);
    ctx.fillRect(150, 48, 70, 10);
  });
  map.mapping = THREE.EquirectangularReflectionMapping;
  return map;
}

export function buildBowlingVenue(scene: THREE.Scene, id: BowlingArenaId, anisotropy: number, onLoad: () => void) {
  const parts = new Architecture();
  const coast = id === 'breakwater';
  const orbiting = id === 'orbit';
  scene.environment = reflectionMap(coast, orbiting);
  scene.environmentIntensity = coast ? 0.35 : 0.48;
  scene.background = new THREE.Color(coast ? '#a3cde3' : orbiting ? '#101a32' : '#25392f');
  scene.add(new THREE.HemisphereLight(coast ? 0xfff3de : orbiting ? 0xffeed7 : 0xffeacb,
    coast ? 0x719e9a : orbiting ? 0x666d87 : 0x667a6c, coast ? 1.32 : 1.9));
  const sun = new THREE.DirectionalLight(coast ? 0xffdcaa : orbiting ? 0xffdfb8 : 0xffdb9e, coast ? 2.65 : 1.75);
  sun.position.set(coast ? -12 : -3, coast ? 8 : 6, coast ? 3 : 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -13, right: 13, top: 12, bottom: -12, near: 0.1, far: 45});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.008;
  sun.target.position.set(0, 0, 9);
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(coast ? 0xcbeef8 : orbiting ? 0xbccaff : 0xcde9d7, 0.60);
  fill.position.set(4, 5, -3);
  scene.add(fill);
  // Local pools of light model the actual ceiling fixtures. The gloss varies
  // down the lane and still moves correctly as the delivery camera advances.
  for (const z of [1.1, 9, 17.1]) {
    const ceilingLight = new THREE.PointLight(coast ? 0xffe8c6 : orbiting ? 0xffe3b5 : 0xffd8a0,
      coast ? 7 : 16, 11, 2);
    ceilingLight.position.set(0, coast ? 3.6 : 3.15, z);
    scene.add(ceilingLight);
  }
  buildLanes(parts, id, anisotropy);
  if (coast) breakwater(parts, onLoad);
  else if (orbiting) orbit(parts, onLoad);
  else clubhouse(parts);
  parts.install(scene);
}
