import * as THREE from 'three';
import type {TennisArenaId} from '../../../../shared/tennisArenas.js';
import {Architecture, paintedTexture} from '../../../bowling/scenery/architecture';
import {createCourt} from '../court';
import {createNet} from '../net';
import {buildParkClub} from '../parkClub';
import {buildCitrusCourt} from './citrus';
import {buildSkylineCourt} from './skyline';

const vistas = {
  park: new URL('./park-vista.webp', import.meta.url).href,
  citrus: new URL('./citrus-vista.webp', import.meta.url).href,
  skyline: new URL('./skyline-vista.webp', import.meta.url).href,
};

function horizon(parts: Architecture, id: TennisArenaId) {
  const texture = new THREE.TextureLoader().load(vistas[id]);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.MirroredRepeatWrapping;
  texture.repeat.x = 4;
  // Each baseline looks into the middle of a vista; the mirrored joins sit
  // around the sides. Skylines stay outside the fenced, playable 3D scene.
  texture.offset.x = .50;
  const view = new THREE.MeshBasicMaterial({map: texture, toneMapped: false, fog: false, side: THREE.BackSide});
  const height = id === 'citrus' ? 30 : 38;
  const radius = 65;
  const panorama = new THREE.CylinderGeometry(radius, radius, height, 80, 24, true);
  const position = panorama.getAttribute('position');
  const uv = panorama.getAttribute('uv');
  // The whole landscape stays on the upright wall in the baseline cameras.
  // Only the very last row wraps overhead when the orbit camera looks up.
  for (let i = 0; i < position.count; i++) {
    const v = uv.getY(i);
    const arc = Math.max(0, (v - .955) / .045) * Math.PI / 2;
    const inset = Math.cos(arc);
    const lowerEdge = Math.max(0, (.15 - v) / .15) * 16;
    position.setXYZ(i, position.getX(i) * inset, position.getY(i) + Math.sin(arc) * radius * .48 - lowerEdge,
      position.getZ(i) * inset);
  }
  panorama.computeBoundingSphere();
  const y = id === 'skyline' ? .7 : id === 'citrus' ? 5.4 : .9;
  parts.part(view, panorama, 0, y, 0);
}

export function buildTennisVenue(scene: THREE.Scene, arena: TennisArenaId, anisotropy: number) {
  const night = arena === 'skyline', clay = arena === 'citrus';
  const sky = night ? '#303557' : clay ? '#95bfdd' : '#a8cfe2';
  scene.background = new THREE.Color(sky);
  // A broad sky reflection keeps metal rackets and the glossy player models
  // readable, including on the side of the court facing away from the sun.
  const environment = paintedTexture(256, 128, ctx => {
    const skyLight = ctx.createLinearGradient(0, 0, 0, 128);
    skyLight.addColorStop(0, night ? '#b9cae4' : '#d6e6f9');
    skyLight.addColorStop(.46, night ? '#abb5c5' : '#ffedd6');
    skyLight.addColorStop(.65, night ? '#697484' : '#949782');
    skyLight.addColorStop(1, night ? '#627081' : '#9b9382');
    ctx.fillStyle = skyLight;
    ctx.fillRect(0, 0, 256, 128);
  });
  environment.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = environment;
  scene.environmentIntensity = night ? .58 : .65;
  const parts = new Architecture();
  horizon(parts, arena);
  if (clay) buildCitrusCourt(parts);
  else if (night) buildSkylineCourt(parts);
  else buildParkClub(parts);
  const first = scene.children.length;
  parts.install(scene);
  scene.add(createCourt(arena, anisotropy), createNet());
  scene.add(new THREE.HemisphereLight(night ? '#ced8ec' : '#fff5e2', night ? '#667488' : '#84927d', night ? 1.12 : 1.38));
  const sun = new THREE.DirectionalLight(night ? '#fff0d4' : clay ? '#ffe0ae' : '#fff0ce', night ? 1.5 : 2.15);
  sun.position.set(-14, 23, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left: -18, right: 18, top: 24, bottom: -24, near: 1, far: 75});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .025;
  sun.shadow.bias = -.0002;
  scene.add(sun);
  if (night) {
    const fill = new THREE.DirectionalLight('#d1e3ff', .62);
    fill.position.set(9, 13, -15);
    scene.add(fill);
    for (const z of [-12, 12]) {
      const pool = new THREE.PointLight('#ffc28e', 45, 18, 2);
      pool.position.set(z < 0 ? -8.5 : 8.5, 4.4, z);
      scene.add(pool);
    }
  }
  const scenery = scene.children.slice(first);
  return () => {
    const geometry = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
    for (const item of scenery) {
      item.traverse(object => {
        if (object instanceof THREE.DirectionalLight) object.dispose();
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          geometry.add(object.geometry);
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            materials.add(material);
            if ('map' in material && material.map instanceof THREE.Texture) textures.add(material.map);
          }
        }
      });
      item.removeFromParent();
    }
    for (const map of textures) map.dispose();
    for (const mat of materials) mat.dispose();
    for (const shape of geometry) shape.dispose();
    scene.environment = null;
    environment.dispose();
  };
}
