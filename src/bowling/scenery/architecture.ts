import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

interface Batch {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  transforms: THREE.Matrix4[];
}

export function finish(color: string, roughness = 0.66, metalness = 0) {
  return new THREE.MeshStandardMaterial({color, roughness, metalness});
}

export function paintedTexture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Fine cathedrals in the wood show up on the close beams and fascias. */
export function timberFinish(color: string) {
  const map = paintedTexture(512, 128, ctx => {
    ctx.fillStyle = '#faf1e6';
    ctx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 115; i++) {
      const y = (i * 31.571) % 129;
      const amplitude = 0.45 + ((i * 7) % 10) / 6;
      ctx.strokeStyle = i % 3 ? '#77482731' : '#cf9b705c';
      ctx.lineWidth = i % 13 === 0 ? 2.0 : 0.7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 8) {
        ctx.lineTo(x, y + amplitude * (Math.sin(x / 34 + i) + Math.sin(x / 125 + i * 0.4)));
      }
      ctx.stroke();
    }
    for (let y = 10; y < 128; y += 22) {
      ctx.fillStyle = '#a07e5c38';
      ctx.fillRect(0, y, 512, 1.1);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({map, color, roughness: 0.53});
}

/** Architecture is fixed. Draw all occurrences of the same part and finish together. */
export class Architecture {
  readonly cube = new THREE.BoxGeometry();
  readonly cushion = new RoundedBoxGeometry(1, 1, 1, 2, 0.15);
  readonly round = new THREE.CylinderGeometry(1, 1, 1, 24);
  readonly panel = new THREE.PlaneGeometry();
  readonly casts = new Set<THREE.Material>();
  private batches = new Map<string, Batch>();
  private transform = new THREE.Object3D();

  part(material: THREE.Material, geometry: THREE.BufferGeometry,
    x: number, y: number, z: number, width = 1, height = 1, depth = 1,
    rx = 0, ry = 0, rz = 0) {
    const key = geometry.uuid + material.uuid;
    let batch = this.batches.get(key);
    if (!batch) {
      batch = {geometry, material, transforms: []};
      this.batches.set(key, batch);
    }
    this.transform.position.set(x, y, z);
    this.transform.scale.set(width, height, depth);
    this.transform.rotation.set(rx, ry, rz);
    this.transform.updateMatrix();
    batch.transforms.push(this.transform.matrix.clone());
  }

  box(material: THREE.Material, x: number, y: number, z: number,
    width: number, height: number, depth: number, rx = 0, ry = 0, rz = 0) {
    this.part(material, this.cube, x, y, z, width, height, depth, rx, ry, rz);
  }

  cylinder(material: THREE.Material, x: number, y: number, z: number, radius: number, height: number) {
    this.part(material, this.round, x, y, z, radius, height, radius);
  }

  install(scene: THREE.Scene) {
    for (const {geometry, material, transforms} of this.batches.values()) {
      let mesh: THREE.Mesh;
      if (transforms.length === 1) {
        mesh = new THREE.Mesh(geometry, material);
        mesh.applyMatrix4(transforms[0]);
      } else {
        const instances = new THREE.InstancedMesh(geometry, material, transforms.length);
        transforms.forEach((transform, index) => instances.setMatrixAt(index, transform));
        instances.computeBoundingSphere();
        mesh = instances;
      }
      mesh.receiveShadow = true;
      mesh.castShadow = this.casts.has(material);
      scene.add(mesh);
    }
  }
}
