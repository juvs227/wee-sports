import * as THREE from 'three';
import {LANE, pinSpot} from '../physics';
import {Architecture, finish, paintedTexture} from './architecture';
import type {BowlingArenaId} from '../../../shared/bowlingArenas.js';

/** Board joints and grain run along the actual length of the bowling lane. */
function maple(anisotropy: number) {
  const texture = paintedTexture(512, 2048, ctx => {
    ctx.fillStyle = '#bf905c';
    ctx.fillRect(0, 0, 512, 2048);
    let seed = 775;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const boardWidth = 512 / 39;
    for (let board = 0; board < 39; board++) {
      const x = board * boardWidth;
      const tone = 62 + random() * 5;
      for (let y = -random() * 260; y < 2048;) {
        const length = 250 + random() * 350;
        ctx.fillStyle = `hsl(${32 + random() * 3}, 49%, ${tone + random() * 4}%)`;
        ctx.fillRect(x, y + 0.5, boardWidth - 0.45, length - 0.5);
        y += length;
      }
      for (let line = 0; line < 8; line++) {
        const gx = x + random() * boardWidth;
        ctx.strokeStyle = line % 3 ? '#915c361f' : '#f5d0a22b';
        ctx.lineWidth = 0.45 + random() * 0.55;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.bezierCurveTo(gx + 3, 630, gx - 4, 1410, gx + 1, 2048);
        ctx.stroke();
      }
    }
  });
  texture.anisotropy = anisotropy;
  return texture;
}

const THEMES = {
  clubhouse: {gutter: '#3e4e45', rail: '#9a7549', marker: '#d1b26a', fascia: '#224137', sign: '#153c30'},
  breakwater: {gutter: '#355852', rail: '#c3b398', marker: '#65b7a6', fascia: '#1e5957', sign: '#124943'},
  orbit: {gutter: '#383d4b', rail: '#657080', marker: '#d98a45', fascia: '#343945', sign: '#e6a554'},
};

function signArtwork(id: BowlingArenaId) {
  return paintedTexture(1536, 256, ctx => {
    const orbit = id === 'orbit';
    const coast = id === 'breakwater';
    ctx.fillStyle = THEMES[id].sign;
    ctx.fillRect(0, 0, 1536, 256);
    ctx.fillStyle = orbit ? '#fff0cb' : coast ? '#ffdda6' : '#eac77e';
    if (orbit) {
      ctx.beginPath();
      ctx.moveTo(146, 26);
      ctx.arcTo(1444, 26, 1444, 230, 54);
      ctx.arcTo(1444, 230, 92, 230, 54);
      ctx.arcTo(92, 230, 92, 26, 54);
      ctx.arcTo(92, 26, 1444, 26, 54);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#a35d30';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#242731';
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = coast ? 'bold italic 160px Georgia, serif' : orbit ? '900 168px Arial, sans-serif' : 'bold 139px Georgia, serif';
    ctx.fillText(coast ? 'Breakwater Lanes' : orbit ? 'ORBIT BOWL' : 'CLUBHOUSE', 768, coast ? 107 : 124);
    ctx.lineWidth = 5;
    ctx.strokeStyle = coast ? '#8bd2c5' : orbit ? '#b96530' : '#c9a469';
    if (coast) {
      ctx.beginPath();
      ctx.moveTo(475, 208);
      ctx.bezierCurveTo(680, 139, 782, 249, 1050, 182);
      ctx.bezierCurveTo(795, 274, 684, 165, 475, 208);
      ctx.closePath();
      ctx.fillStyle = '#8bd2c5';
      ctx.fill();
    } else if (orbit) {
      ctx.beginPath();
      ctx.ellipse(1328, 127, 64, 14, -0.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1328, 127, 21, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.font = 'bold 30px Arial, sans-serif';
      ctx.fillText('W E E   S P O R T S   •   L A N E S', 768, 213);
      for (const x of [100, 1436]) {
        ctx.beginPath();
        ctx.moveTo(x, 89);
        ctx.lineTo(x + 23, 124);
        ctx.lineTo(x, 159);
        ctx.lineTo(x - 23, 124);
        ctx.closePath();
        ctx.stroke();
      }
    }
  });
}

export function buildLanes(parts: Architecture, id: BowlingArenaId, anisotropy: number) {
  const theme = THEMES[id];
  const wood = new THREE.MeshStandardMaterial({map: maple(anisotropy), color: id === 'breakwater' ? '#f9e6ce' : '#ffffff', roughness: 0.31, metalness: 0.03});
  const gutter = finish(theme.gutter, 0.36, 0.18);
  const rail = finish(theme.rail, 0.38, 0.16);
  const accent = finish(theme.marker, 0.42);
  const fascia = finish(theme.fascia);
  const dark = finish('#191e21');
  const furniture = finish(id === 'breakwater' ? '#ae8562' : '#49454a');

  parts.box(furniture, 0, -0.49, 8.2, 11.9, 0.18, 29);
  // A flush approach spans the room before the recessed gutters begin.
  const approachMap = wood.map!.clone();
  approachMap.repeat.set(1, 0.30);
  const approach = wood.clone();
  approach.map = approachMap;
  for (let piece = -3; piece <= 3; piece++)
    parts.box(approach, piece * 1.18, -0.12, -2.95, 1.18, 0.23, 5.9);
  for (let lane = -2; lane <= 2; lane++) {
    const x = lane * 1.6;
    parts.box(wood, x, -0.1, LANE.deckEnd / 2, LANE.width, 0.2, LANE.deckEnd);
    for (const side of [-1, 1]) {
      const edge = x + side * (LANE.width / 2 + LANE.gutterWidth + 0.025);
      parts.box(gutter, x + side * (LANE.width + LANE.gutterWidth) / 2,
        -0.14, LANE.deckEnd / 2, LANE.gutterWidth, 0.06, LANE.deckEnd);
      parts.box(rail, edge, -0.04, LANE.deckEnd / 2, 0.045, 0.24, LANE.deckEnd);
      if (lane === 0) parts.box(accent, edge, 0.086, LANE.deckEnd / 2, 0.016, 0.012, LANE.deckEnd);
    }
    parts.box(dark, x, 0.003, 0.02, LANE.width, 0.004, 0.027);
    // Dark individual pinsetter openings with a lighted number over each bay.
    parts.box(dark, x, 0.14, 20.53, 1.58, 1.45, 0.24);
    parts.box(fascia, x + 0.78, 0.2, 20.13, 0.13, 1.14, 0.74);
  }
  parts.box(fascia, 0, 1.56, 20.34, 9.3, 1.76, 0.82);
  parts.box(rail, 0, 2.47, 20.25, 9.42, 0.09, 0.96);
  parts.box(rail, 0, 0.74, 19.88, 9.3, 0.045, 0.10);
  const sign = new THREE.MeshBasicMaterial({map: signArtwork(id), toneMapped: false});
  parts.part(sign, parts.panel, 0, 1.72, 19.914, 7.4, 1.23, 1, 0, Math.PI);
  const numbers = paintedTexture(1280, 64, ctx => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 42px Arial, sans-serif';
    for (let i = 0; i < 5; i++) {
      const x = 128 + i * 256;
      ctx.fillStyle = i === 2 ? '#ffdda2' : '#cccec5';
      ctx.fillText('0' + (i + 1), x, 34);
    }
  });
  parts.part(new THREE.MeshBasicMaterial({map: numbers, transparent: true, toneMapped: false}), parts.panel,
    0, 0.91, 19.91, 8, 0.32, 1, 0, Math.PI);

  const inlay = new THREE.MeshBasicMaterial({color: '#695039'});
  const arrow = new THREE.Shape();
  arrow.moveTo(-0.022, 0);
  arrow.lineTo(0, 0.12);
  arrow.lineTo(0.022, 0);
  arrow.closePath();
  const arrowShape = new THREE.ShapeGeometry(arrow);
  for (let index = -3; index <= 3; index++) {
    parts.part(inlay, arrowShape, index * 0.127, 0.006, 4.2 + Math.abs(index) * 0.18, 1, 1, 1, -Math.PI / 2);
  }
  const dot = new THREE.CircleGeometry(0.0285, 14);
  for (let id = 1; id <= 10; id++) {
    const {x, z} = pinSpot(id);
    parts.part(inlay, dot, x, 0.004, z, 1, 1, 1, -Math.PI / 2);
  }
}
