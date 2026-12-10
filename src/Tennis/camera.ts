import * as THREE from 'three';

export class WorldCamera {
  public readonly primary: THREE.PerspectiveCamera;
  public readonly secondary: THREE.PerspectiveCamera;
  private splitScreen = false;
  private wideBaselineView = false;

  public get isSplitScreen(): boolean {
    return this.splitScreen;
  }

  public constructor() {
    this.primary = new THREE.PerspectiveCamera(51, 1, 0.1, 180);
    this.primary.position.set(0, 8, 21);
    this.primary.lookAt(0, 0, 1);

    this.secondary = new THREE.PerspectiveCamera(51, 1, 0.1, 180);
    this.secondary.position.set(0, 8, -21);
    this.secondary.lookAt(0, 0, -1);
  }

  public setSplitScreen(enabled: boolean, width: number, height: number): void {
    this.splitScreen = enabled;
    this.updateAspectRatios(width, height);
  }

  public resize(width: number, height: number): void {
    this.updateAspectRatios(width, height);
  }

  public render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    width: number,
    height: number,
  ): void {
    if (!this.splitScreen) {
      renderer.setViewport(0, 0, width, height);
      renderer.render(scene, this.primary);
      return;
    }

    const halfWidth = width / 2;
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, halfWidth, height);
    renderer.setViewport(0, 0, halfWidth, height);
    renderer.render(scene, this.primary);
    renderer.setScissor(halfWidth, 0, halfWidth, height);
    renderer.setViewport(halfWidth, 0, halfWidth, height);
    renderer.render(scene, this.secondary);
    renderer.setScissorTest(false);
  }

  private updateAspectRatios(width: number, height: number): void {
    const viewWidth = this.splitScreen ? width / 2 : width;
    const wide = !this.splitScreen && width / height >= 1.45;
    if (wide !== this.wideBaselineView) {
      this.wideBaselineView = wide;
      this.primary.position.set(0, wide ? 3.8 : 8, wide ? 19.8 : 21);
      this.primary.fov = wide ? 40 : 51;
      this.primary.lookAt(0, 0, 1);
    }
    this.primary.aspect = viewWidth / height;
    this.primary.updateProjectionMatrix();
    this.secondary.aspect = viewWidth / height;
    this.secondary.updateProjectionMatrix();
  }
}
