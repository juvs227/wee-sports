import * as THREE from 'three';
import {Architecture, finish, paintedTexture, timberFinish} from '../../bowling/scenery/architecture';
import {benches, Garden, plaque} from './scenery/furniture';

/** The original green park, rebuilt as a garden club with twin timber pavilions. */
export function buildParkClub(parts: Architecture) {
  const lawn = paintedTexture(256, 256, ctx => {
    ctx.fillStyle = '#6b8858';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 25000; i++) {
      ctx.fillStyle = ['#879c62', '#68825b', '#a4ab71', '#536e4d'][i % 4];
      const x = (i * 141.352 + Math.cos(i * 17.4) * 42) % 256;
      const y = (i * 53.678 + Math.sin(i * 11.73) * 37) % 256;
      ctx.fillRect(x, y, 1, 1.7);
    }
  });
  lawn.wrapS = lawn.wrapT = THREE.RepeatWrapping;
  lawn.repeat.set(25, 25);
  const grass = new THREE.MeshStandardMaterial({map: lawn, roughness: 1}), path = finish('#b6a78c');
  const hedge = finish('#355b40'), screen = finish('#244f42');
  const ivory = finish('#e7dbc1'), cedar = timberFinish('#9b724f'), roof = finish('#49675d');
  const name = plaque('Park Club', '#214f43', '#f9eac1', 'bold italic 99px Georgia', '#c1ab74');
  const brass = finish('#bc9d5b', .42, .25);
  const garden = new Garden(parts, '#54734d', '#86a061');
  const siding = finish('#c8ba99'), glass = finish('#81999a', .33);
  const stone = finish('#ae9a83'), bloom = finish('#c17997'), golden = finish('#f1c579');
  parts.casts.add(roof);
  parts.casts.add(cedar);
  parts.box(grass, 0, -.19, 0, 145, .31, 145);
  parts.box(path, 0, -.029, 0, 23, .047, 55);
  benches(parts, '#9d734e', '#345346', 8.9);
  for (const end of [-1, 1]) {
    parts.box(screen, 0, 1.16, end * 19.4, 18.1, 2.32, .28);
    parts.box(cedar, 0, 2.35, end * 19.4, 18.3, .12, .40);
    parts.part(name, parts.panel, 0, 1.37, end * 19.23, 6.3, .99, 1, 0, end < 0 ? 0 : Math.PI);
    for (let pier = -3; pier <= 3; pier++) {
      parts.box(hedge, pier * 2.8, 1.00, end * 20.05, 2.72, 2, .85);
    }
    // Open veranda overlooking the far baseline, cream posts and a pitched roof.
    parts.box(cedar, 0, .42, end * 23.7, 15.5, .84, 4.3);
    parts.box(siding, 0, 2.8, end * 24.8, 14.4, 4.1, 1.7);
    parts.box(ivory, 0, 4.75, end * 23.6, 15.35, .26, 4.4);
    for (let bay = -3; bay <= 3; bay++) {
      const x = bay * 2.23;
      parts.box(ivory, x, 2.91, end * 21.85, .17, 3.62, .17);
      parts.box(brass, x, 4.53, end * 21.85, .29, .09, .29);
      if (bay < 3) {
        const wx = x + 1.12;
        parts.box(ivory, wx, 3.24, end * 23.91, 1.70, 2.1, .16);
        parts.box(glass, wx, 3.24, end * 23.78, 1.45, 1.84, .16);
        parts.box(ivory, wx, 3.24, end * 23.65, .084, 1.90, .14);
        parts.box(ivory, wx, 3.24, end * 23.65, 1.5, .08, .14);
        parts.box(ivory, x + 1.12, 1.85, end * 21.91, 2.1, .10, .10);
        parts.box(ivory, x + 1.12, 1.39, end * 21.91, 2.30, .062, .075, 0, 0, .32);
        parts.box(ivory, x + 1.12, 1.39, end * 21.91, 2.30, .062, .075, 0, 0, -.32);
      }
    }
    for (const side of [-1, 1]) {
      parts.box(roof, 0, 5.32, end * 23.6 + side * 1.3, 16, .20, 2.93, side * .39);
      parts.box(stone, side * 9.85, .24, end * 10.4, 1.30, .48, 19.8);
      parts.box(stone, side * 8.34, .21, end * 15.23, .8, .42, 3.2);
      for (let bed = 0; bed < 17; bed++) {
        const z = end * (bed * 1.2 + .9);
        garden.shrub(side * 9.85, .89, z, .67, .55 + .16 * Math.sin(bed), .8);
        if (bed % 2 === 0) garden.flowers(bed % 4 ? bloom : golden, side * 9.5, 1.20, z, .4, .8);
      }
      for (let depth = -1; depth <= 1; depth++) {
        const z = end * (15.23 + depth * 1.04);
        garden.shrub(side * 8.34, .78, z, .42, .43, .62);
        garden.flowers(golden, side * 8.34, 1.04, z, .36, .48);
      }
      garden.tree(side * 14.2, end * 12, 0, 6.3, 2.1);
      garden.tree(side * 15.7, end * 22, 0, 8.1, 2.8);
      for (let row = 0; row < 4; row++) {
        const z = end * (1.5 + row * 8.0);
        garden.tree(side * (19.8 + 2.2 * Math.sin(row)), z, 0, 5.5 + row % 3, 2.6);
        garden.shrub(side * 14.3, 1, z + end * 1.6, 2.4, 1.4, 2.3);
      }
    }
  }
}
