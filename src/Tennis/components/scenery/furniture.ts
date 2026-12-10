import * as THREE from 'three';
import {Architecture, finish, paintedTexture, timberFinish} from '../../../bowling/scenery/architecture';

export function plaque(text: string, background: string, ink: string, font: string, accent = ink) {
  const texture = paintedTexture(1024, 160, ctx => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 1024, 160);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 1008, 144);
    ctx.lineWidth = 1;
    ctx.strokeRect(16, 16, 992, 128);
    ctx.fillStyle = ink;
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, 512, 82, 890);
    for (const x of [54, 970]) {
      ctx.save();
      ctx.translate(x, 80);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
  });
  return new THREE.MeshBasicMaterial({map: texture, toneMapped: false});
}

/** Slatted seats and backrests face the court from each sideline. */
export function benches(parts: Architecture, seatColor: string, legColor: string, offset: number) {
  const wood = timberFinish(seatColor);
  const leg = finish(legColor, 0.56);
  parts.casts.add(wood);
  for (const side of [-1, 1]) {
    for (const z of [-8.1, 8.1]) {
      const x = side * offset;
      for (let slat = 0; slat < 4; slat++) {
        parts.box(wood, x + side * (slat - 1.5) * .135, .52, z, .116, .085, 3.5);
      }
      for (const h of [.78, 1, 1.22]) {
        parts.box(wood, x + side * (.3 + h * .09), h, z, .078, .155, 3.5, 0, 0, -side * .09);
      }
      for (const end of [-1.3, 1.3]) {
        for (const foot of [-.2, .23]) parts.box(leg, x + foot, .23, z + end, .10, .49, .105);
        parts.box(leg, x + side * .34, .85, z + end, .075, .91, .092, 0, 0, -side * .09);
        parts.box(leg, x, .46, z + end, .65, .10, .105);
      }
    }
  }
}

function foliageGeometry() {
  const shape = new THREE.IcosahedronGeometry(1, 2);
  const vertices = shape.getAttribute('position');
  const normals = shape.getAttribute('normal');
  const colors = [];
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const noise = Math.sin(x * 13 + y * 21) * Math.cos(z * 16 - x * 8);
    const radius = .98 + noise * .085;
    vertices.setXYZ(i, x * radius, y * radius, z * radius);
    normals.setXYZ(i, x, y, z);
    const shade = .86 + y * .07 + noise * .08;
    colors.push(shade, shade, shade * .94);
  }
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return shape;
}

/** Speckled foliage, reused on shrubs, topiary and individual tree crowns. */
function leafTexture() {
  const map = paintedTexture(256, 128, ctx => {
    ctx.fillStyle = '#d5d9b8';
    ctx.fillRect(0, 0, 256, 128);
    let seed = 78401;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 6200; i++) {
      ctx.fillStyle = ['#949d7b', '#f7f3c7', '#adb394', '#e6e8ba'][i % 4];
      ctx.beginPath();
      ctx.ellipse(random() * 256, random() * 128, 0.6 + random() * 1.8, .55 + random() * .7,
        random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  return map;
}

export class Garden {
  private readonly leaf = foliageGeometry();
  // Oranges and flowers span only a few pixels from either baseline.
  private readonly fruit = new THREE.IcosahedronGeometry(1, 0);
  private readonly orange = finish('#fa9134');
  private readonly wood = finish('#655137');
  private readonly dark: THREE.MeshStandardMaterial;
  private readonly light: THREE.MeshStandardMaterial;
  constructor(private readonly parts: Architecture, dark: string, light: string) {
    const map = leafTexture();
    this.dark = new THREE.MeshStandardMaterial({map, color: dark, vertexColors: true});
    this.light = new THREE.MeshStandardMaterial({map, color: light, vertexColors: true});
    parts.casts.add(this.dark);
    parts.casts.add(this.light);
    parts.casts.add(this.wood);
  }

  shrub(x: number, y: number, z: number, width: number, height: number, depth: number) {
    this.parts.part(this.dark, this.leaf, x, y, z, width, height, depth, 0, x * .3);
    this.parts.part(this.light, this.leaf, x - width * .21, y + height * .35, z,
      width * .83, height * .76, depth * .82, 0, x * .4);
  }

  flowers(petal: THREE.Material, x: number, y: number, z: number, width: number, depth: number) {
    for (let i = 0; i < 21; i++) {
      const angle = i * 2.40;
      const r = Math.sqrt(i / 21);
      const size = .065 + (i % 4) * .017;
      this.parts.part(petal, this.fruit, x + width * r * Math.sin(angle), y + .10 * Math.cos(angle * 2),
        z + depth * r * Math.cos(angle), size, size * .8, size);
    }
  }

  tree(x: number, z: number, floor: number, height: number, radius: number, oranges = false) {
    const {parts} = this;
    parts.cylinder(this.wood, x, floor + height * .3, z, height * .038, height * .6);
    const cy = floor + height * .73;
    parts.part(this.dark, this.leaf, x, cy, z, radius, height * .27, radius);
    for (let i = 0; i < 11; i++) {
      const angle = i * 2.4 + z;
      const r = radius * (i % 3 === 0 ? .53 : .68);
      const lx = x + Math.sin(angle) * r, lz = z + Math.cos(angle) * r;
      parts.part(i % 3 ? this.dark : this.light, this.leaf, lx, cy + Math.sin(i * 5.3) * height * .11, lz,
        radius * .58, height * .18, radius * .56, 0, angle);
      if (oranges) {
        for (let n = 0; n < 4; n++) {
          const around = angle + .25 * n;
          const dist = radius * (1.00 + .07 * Math.sin(i - n));
          parts.part(this.orange, this.fruit, x + Math.sin(around) * dist,
            cy - height * .055 + Math.sin(i * 3.5 + n * 1.6) * height * .14,
            z + Math.cos(around) * dist, .088, .095, .089);
        }
      }
    }
  }

  cypress(x: number, z: number, height: number) {
    this.parts.cylinder(this.wood, x, .55, z, .11, 1.2);
    this.parts.part(this.dark, this.leaf, x, height * .48, z, .64, height * .42, .66);
    this.parts.part(this.light, this.leaf, x - .08, height * .72, z, .42, height * .27, .45);
  }
}

/** A cutout mesh stays legible through both cameras, without modeling each wire. */
export function meshFence(parts: Architecture, x: number, length: number, height: number, color: string) {
  const texture = paintedTexture(64, 64, ctx => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.8;
    for (const base of [-64, 0, 64]) {
      ctx.beginPath();
      ctx.moveTo(base, 0); ctx.lineTo(base + 64, 64);
      ctx.moveTo(base, 64); ctx.lineTo(base + 64, 0);
      ctx.stroke();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(length * 3.4, height * 3.4);
  const mesh = new THREE.MeshBasicMaterial({map: texture, transparent: true, opacity: .67, depthWrite: false, side: THREE.DoubleSide});
  const frame = finish(color, .45);
  for (const side of [-1, 1]) {
    parts.part(mesh, parts.panel, side * x, 1.1 + height / 2, 0, length, height, 1, 0, -side * Math.PI / 2);
    parts.box(frame, side * x, 1.1 + height, 0, .073, .071, length);
    for (let z = -length / 2; z <= length / 2 + .01; z += length / 10) {
      parts.box(frame, side * x, .55 + height / 2, z, .082, height + 1.14, .083);
    }
  }
}
