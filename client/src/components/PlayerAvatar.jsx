import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import {defaultPlayerColor} from '../../../shared/playerColors.js';

/** Render the same player model used by tennis in a compact ready-screen view. */
export function TennisPlayerAvatar({ slot, name, color, size = 96 }) {
  const canvasRef = useRef(null);
  const tint = color ?? defaultPlayerColor(slot);
  const currentTint = useRef(tint);
  const coloredMaterials = useRef([]);

  // Swatches can change several times while one preview is open. Keep the
  // same renderer and model, including a load that is still in flight.
  useEffect(() => {
    currentTint.current = tint;
    for (const material of coloredMaterials.current) material.color.set(tint);
  }, [tint]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 1.15, 5.5);
    camera.lookAt(0, 1.05, 0);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    } catch {
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x445547, 2.3));
    const light = new THREE.DirectionalLight(0xffffff, 2.4);
    light.position.set(-3, 5, 4);
    scene.add(light);

    const modelRoot = new THREE.Group();
    scene.add(modelRoot);
    let disposed = false;
    let model;

    new GLTFLoader().load('/assets/player.glb', (gltf) => {
      if (disposed) return;
      model = gltf.scene;
      model.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const recolor = (material) => {
          const cloned = material.clone();
          // The unpainted GLB defaults to fully metallic. A matte finish in
          // the preview's small light rig keeps the selected colors legible.
          if (cloned.isMeshStandardMaterial) {
            cloned.metalness = 0.1;
            cloned.roughness = 0.55;
          }
          if ('color' in cloned) {
            cloned.color.set(currentTint.current);
            coloredMaterials.current.push(cloned);
          }
          return cloned;
        };
        child.material = Array.isArray(child.material)
          ? child.material.map(recolor)
          : recolor(child.material);
      });

      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = 2.1 / Math.max(size.x, size.y, size.z);
      model.scale.setScalar(scale);
      model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      modelRoot.add(model);
      canvas.dataset.loaded = 'true';
    });

    let frame;
    const animate = () => {
      if (disposed) return;
      if (model) model.rotation.y = Math.sin(performance.now() / 1800) * 0.15;
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      disposed = true;
      coloredMaterials.current = [];
      delete canvas.dataset.loaded;
      cancelAnimationFrame(frame);
      renderer.dispose();
      modelRoot.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      });
    };
  }, [size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ display: 'block', width: `${size}px`, height: `${size}px`, maxWidth: '100%', maxHeight: '100%', flex: 'none' }}
      role="img"
      aria-label={`${name ?? `Player ${slot + 1}`} avatar`}
    />
  );
}
