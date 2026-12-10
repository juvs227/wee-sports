import * as THREE from 'three';
import {buildBowlingVenue} from './scenery/venues';
import {DEFAULT_BOWLING_ARENA, type BowlingArenaId} from '../../shared/bowlingArenas.js';
import {BowlingMatch, BowlingMatchCheckpoint, BowlingPlayer, BowlingState} from './match';
import {createBall, type BallController} from './ball';
import {BowlingPhysics, LANE, PIN_COM, RollControls, RollSettlement, SettledPin, validRoll} from './physics';
import {createPlayer as createBowlingPlayer, type PlayerController} from './player';

import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

export type { BowlingPlayer, BowlingState } from './match';
export interface BowlingRoll extends RollControls {
  player: number;
}
export interface BowlingCheckpoint {
  version: 1;
  boundary: 'settled';
  match: BowlingMatchCheckpoint;
  pins: SettledPin[];
  settings: {aim: number};
}
export type BowlingSoundEvent =
  | 'release'
  | 'roll'
  | 'roll-end'
  | 'pin'
  | 'gutter'
  | 'strike'
  | 'spare'
  | 'result'
  | 'match';

/** A TV-owned scene. Phones only request deliveries; all pinfall is simulated here. */
export class BowlingWorld {
  onState: ((state: BowlingState) => void) | null = null;
  onPinHit: ((player: number) => void) | null = null;
  onSoundEvent: ((event: BowlingSoundEvent) => void) | null = null;
  private match: BowlingMatch;
  private players: BowlingPlayer[];
  private physics = new BowlingPhysics();
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.03, 80);
  private renderer: THREE.WebGLRenderer;
  private pins = new Map<number, THREE.Group>();
  private bowlingPlayers = new Map<number, PlayerController>();
  private activePlayer: number | null = null;
  private ballController!: BallController;
  private ball!: THREE.Group;
  private aimLine: Line2;
  private trail: THREE.Line;
  private trailPositions = new Float32Array(512 * 3);
  private trailCount = 0;
  private observer: ResizeObserver;
  private running = false;
  private disposed = false;
  private rolling = false;
  private rollSoundActive = false;
  private pendingRoll: BowlingRoll | null = null;
  private releaseDelay = 0;
  private settlement: RollSettlement | null = null;
  private revealTime = 0;
  private animation = 0;
  private lastTime = 0;
  private cameraPosition = new THREE.Vector3(0.1, 2.25, -5);
  private cameraTarget = new THREE.Vector3(0, 0.05, 7.8);
  private aim = 0;

  constructor(
    private container: HTMLElement,
    players: BowlingPlayer[],
    arenaId: BowlingArenaId = DEFAULT_BOWLING_ARENA,
  ) {
    this.players = players.map(player => ({ ...player }));
    this.match = new BowlingMatch(players);
    this.physics.onPinHit = () => this.pinContact();
    this.physics.onGutter = () => this.gutterContact();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = arenaId === 'breakwater' ? 1.13 : 1.25;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Three-dimensional bowling lane and pins',
    );
    this.container.append(this.renderer.domElement);
    buildBowlingVenue(this.scene, arenaId, Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8), () => {
      if (!this.disposed && !this.running) this.render();
    });
    this.buildPins();
    this.buildBall();
    this.ball.visible = false;
    this.syncBallColor();
    this.syncPlayerModels(this.players);
    this.setActivePlayer(this.match.getState().currentPlayer);
    const geometry = new LineGeometry().setPositions([0, 0, 0, 0, 0, 7]);
    const material = new LineMaterial({
      color: 0x496c25,
      linewidth: 4, // <-- Set your thickness here (in pixels)
      dashed: true, // <-- Required for dashes in LineMaterial
      dashSize: 0.15,
      gapSize: 0.13,
      transparent: true,
      opacity: 0.65,
    });

    // 3. LineMaterial requires screen resolution to calculate thickness
    material.resolution.set(window.innerWidth, window.innerHeight);

    this.aimLine = new Line2(geometry, material);
    this.aimLine.position.set(0, 0.012, 0.35);
    this.aimLine.computeLineDistances();
    this.scene.add(this.aimLine);
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.trailPositions, 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    trailGeometry.setDrawRange(0, 0);
    this.trail = new THREE.Line(
      trailGeometry,
      new THREE.LineBasicMaterial({
        color: '#edffbd',
        transparent: true,
        opacity: 0.72,
      }),
    );
    this.trail.frustumCulled = false;
    this.scene.add(this.trail);
    this.setAim(0);
    this.camera.position.copy(this.cameraPosition);
    this.camera.lookAt(this.cameraTarget);
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(container);
    this.resize();
    this.syncBodies();
    this.render();
  }

  getState(): BowlingState {
    return this.match.getState(this.rolling);
  }

  exportCheckpoint(): BowlingCheckpoint | null {
    if (this.rolling || this.disposed) return null;
    const pins = this.physics.exportSettledPins(this.match.getState().pinsStanding);
    if (!pins) return null;
    return {
      version: 1,
      boundary: 'settled',
      match: this.match.exportCheckpoint(),
      pins,
      settings: {aim: this.aim},
    };
  }

  restoreCheckpoint(value: unknown): boolean {
    const data = value as BowlingCheckpoint;
    if (
      this.rolling || this.disposed ||
      data?.version !== 1 || data.boundary !== 'settled' ||
      !Number.isFinite(data.settings?.aim) || Math.abs(data.settings.aim) > 1
    ) return false;
    let match: BowlingMatch;
    try {
      match = BowlingMatch.fromCheckpoint(data.match, this.players);
    } catch {
      return false;
    }
    const state = match.getState();
    if (!this.physics.restoreSettledPins(data.pins, state.pinsStanding)) return false;
    this.match = match;
    this.setAim(data.settings.aim);
    this.aimLine.visible = !state.complete;
    this.setActivePlayer(state.currentPlayer);
    this.syncBallColor();
    this.syncBodies();
    this.render();
    this.onState?.(state);
    return true;
  }

  setBallColor(color: THREE.ColorRepresentation): void {
    this.ballController.setColor(color);
    if (!this.running) this.render();
  }

  start(): void {
    if (this.disposed || this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.animation = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.animation);
    this.endRollingSound();
    // Neither physical time nor the result-reveal timer advances while paused.
  }

  roll(roll: BowlingRoll): { ok: boolean; error?: string } {
    if (this.disposed || !this.running)
      return {
        ok: false,
        error: 'The game is paused. Reconnect all players to continue.',
      };
    const state = this.getState();
    if (state.complete)
      return {
        ok: false,
        error: 'This match is finished. Start a new match in game options.',
      };
    if (state.currentPlayer !== roll.player)
      return { ok: false, error: 'Wait for your turn.' };
    if (this.rolling)
      return { ok: false, error: 'Wait for the ball and pins to settle.' };
    if (!validRoll(roll))
      return { ok: false, error: 'Choose a valid aim, power, and spin.' };
    // Inputs use the player's left/right. This camera faces world +Z, so
    // screen-right is world -X. Keep the physics' world coordinates unchanged.
    this.pendingRoll = {...roll, aim: -roll.aim, spin: -roll.spin};
    this.releaseDelay = 5 / 60;
    this.bowlingPlayers?.get(roll.player)?.playSwing();
    this.rolling = true;
    this.trailCount = 0;
    this.trail.geometry.setDrawRange(0, 0);
    this.trail.visible = false;
    this.aimLine.visible = false;
    this.onState?.(this.getState());
    return { ok: true };
  }

  /** Optional TV preview; the phone's authenticated roll remains authoritative. */
  setAim(aim: number): void {
    if (!Number.isFinite(aim)) return;
    this.aim = THREE.MathUtils.clamp(aim, -1, 1);
    // Rotate around the foul line. All preview packets share one GPU buffer.
    this.aimLine.rotation.y = -this.aim * 0.06;
  }

  reset(players: BowlingPlayer[] = this.players): void {
    this.endRollingSound();
    this.players = players.map(player => ({ ...player }));
    this.match = new BowlingMatch(players);
    if (this.bowlingPlayers) {
      this.syncPlayerModels(this.players);
    }
    this.pendingRoll = null;
    this.releaseDelay = 0;
    this.physics.resetRack();
    if (this.ball) this.ball.visible = false;
    this.rolling = false;
    this.settlement = null;
    this.revealTime = 0;
    this.aimLine.visible = true;
    this.trail.visible = false;
    this.syncBallColor();
    this.syncBodies();
    this.render();
    this.onState?.(this.getState());
  }

  setPlayerHandedness(playerNumber: number, handedness: 'left' | 'right'): void {
    const player = this.players.find(candidate => candidate.player === playerNumber);
    if (!player || player.handedness === handedness) return;
    player.handedness = handedness;
    this.bowlingPlayers.get(playerNumber)?.setHandedness(handedness);
  }

  dispose(): void {
    if (this.disposed) return;
    this.stop();
    this.disposed = true;
    this.observer.disconnect();
    this.bowlingPlayers.forEach(player => player.dispose());
    this.ballController.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    this.scene.traverse(object => {
      if (object instanceof THREE.InstancedMesh) object.dispose();
      if (object instanceof THREE.DirectionalLight) object.dispose();
      if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
        geometries.add(object.geometry);
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material]) {
          materials.add(material);
          if ('map' in material && material.map instanceof THREE.Texture)
            textures.add(material.map);
        }
      }
    });
    this.scene.environment?.dispose();
    textures.forEach(texture => texture.dispose());
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.onState = null;
    this.onPinHit = null;
    this.onSoundEvent = null;
    this.physics.onPinHit = null;
    this.physics.onGutter = null;
  }

  private resize = (): void => {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.render();
  };

  private endRollingSound(): void {
    if (!this.rollSoundActive) return;
    this.rollSoundActive = false;
    this.onSoundEvent?.('roll-end');
  }

  private pinContact(): void {
    const player = this.match.getState().currentPlayer;
    if (!this.running || !this.rolling || player === null) return;
    // The lane bed ends at impact, not after every pin has finished settling.
    this.endRollingSound();
    this.onPinHit?.(player);
    this.onSoundEvent?.('pin');
  }

  private gutterContact(): void {
    if (!this.running || !this.rolling) return;
    this.endRollingSound();
    this.onSoundEvent?.('gutter');
  }

  private tick = (time: number): void => {
    if (!this.running) return;
    const dt = Math.min(Math.max((time - this.lastTime) / 1000, 0), 0.1);
    this.lastTime = time;
    if (this.activePlayer !== null) this.bowlingPlayers?.get(this.activePlayer)?.update(dt);
    this.advanceDelivery(dt);
    this.syncBodies();
    this.updateTrail();
    const advance = this.rolling ? Math.max(0, Math.min(this.physics.ball.position.z - 2.2, 15.4)) : 0;
    this.cameraPosition.set(0.1, this.rolling ? 2.35 : 2.25, advance - (this.rolling ? 3.9 : 5));
    this.cameraTarget.set(0, 0.05, Math.min(advance + 7.8, 18.8));
    this.camera.position.lerp(this.cameraPosition, 1 - Math.exp(-dt * 3));
    const target = new THREE.Vector3();
    this.camera.getWorldDirection(target);
    target
      .multiplyScalar(10)
      .add(this.camera.position)
      .lerp(this.cameraTarget, 1 - Math.exp(-dt * 5));
    this.camera.lookAt(target);
    this.render();
    this.animation = requestAnimationFrame(this.tick);
  };

  /** Advance deliveries independently of rendering; only real transitions produce sound. */
  private advanceDelivery(dt: number): void {
    if (!this.running || this.disposed) return;
    if (this.pendingRoll) {
      this.releaseDelay -= dt;
      if (this.releaseDelay > 1e-6) return;
      const controls = this.pendingRoll;
      this.pendingRoll = null;
      this.releaseDelay = 0;
      if (!this.physics.roll(controls)) {
        this.rolling = false;
        this.bowlingPlayers?.get(controls.player)?.holdBall();
        this.aimLine.visible = true;
        this.onState?.(this.getState());
        console.error('Bowling delivery failed to start after the swing.');
        return;
      }
      this.bowlingPlayers?.get(controls.player)?.releaseBall();
      if (this.ball) this.ball.visible = true;
      this.trail.visible = true;
      this.onSoundEvent?.('release');
      this.rollSoundActive = true;
      this.onSoundEvent?.('roll');
    }
    if (this.rolling && !this.settlement) {
      this.settlement = this.physics.step(dt);
      if (this.physics.ball.position.z > LANE.deckEnd) this.endRollingSound();
      if (this.settlement) {
        this.revealTime = 0.1;
        this.endRollingSound();
      }
    } else if (this.settlement) {
      this.revealTime -= dt;
      if (this.revealTime <= 0) {
        const transition = this.match.record(this.settlement.remaining);
        if (transition.resetRack) this.physics.resetRack();
        else if (!this.match.getState().complete)
          this.physics.sweep(this.settlement.remaining);
        this.settlement = null;
        this.rolling = false;
        if (this.ball) this.ball.visible = false;
        this.setActivePlayer(this.match.getState().currentPlayer);
        this.trail.visible = false;
        this.aimLine.visible = !this.match.getState().complete;
        this.syncBallColor();
        this.onState?.(this.getState());
        this.onSoundEvent?.(
          this.match.getState().complete
            ? 'match'
            : transition.result.strike
              ? 'strike'
              : transition.result.spare
                ? 'spare'
                : 'result',
        );
      }
    }
  }

  private syncBodies(): void {
    const visible = new Set(this.physics.pins.map(pin => pin.id));
    for (const [id, mesh] of this.pins) mesh.visible = visible.has(id);
    for (const { id, body } of this.physics.pins) {
      const mesh = this.pins.get(id)!;
      mesh.position.copy(body.position as unknown as THREE.Vector3);
      mesh.quaternion.copy(body.quaternion as unknown as THREE.Quaternion);
    }
    this.ball.position.copy(
      this.physics.ball.position as unknown as THREE.Vector3,
    );
    this.ball.quaternion.copy(
      this.physics.ball.quaternion as unknown as THREE.Quaternion,
    );
  }

  /** Draw the measured path, so players can read their wrist-created hook. */
  private updateTrail(): void {
    const { x, z } = this.physics.ball.position;
    if (
      !this.rolling ||
      z > LANE.length ||
      Math.abs(x) > LANE.width / 2 ||
      this.trailCount >= 512
    )
      return;
    const previous = (this.trailCount - 1) * 3;
    if (
      this.trailCount &&
      Math.hypot(
        x - this.trailPositions[previous],
        z - this.trailPositions[previous + 2],
      ) < 0.06
    )
      return;
    this.trailPositions.set([x, 0.014, z], this.trailCount++ * 3);
    this.trail.geometry.getAttribute('position').needsUpdate = true;
    this.trail.geometry.setDrawRange(0, this.trailCount);
  }

  private render(): void { this.renderer.render(this.scene, this.camera); }

  private syncBallColor(): void {
    const currentPlayer = this.match.getState().currentPlayer;
    const player = this.players.find(
      candidate => candidate.player === currentPlayer,
    );
    this.ballController.setColor(
      player?.ballColor ?? player?.color ?? '#6e47ad',
    );
  }

  private syncPlayerModels(players: BowlingPlayer[]): void {
    const playerIds = new Set(players.map(player => player.player));
    for (const [id, player] of this.bowlingPlayers) {
      if (playerIds.has(id)) continue;
      player.dispose();
      this.scene.remove(player.group);
      this.bowlingPlayers.delete(id);
    }

    const colors = [0x3b82f6, 0xef4444, 0x2b9a66, 0xe0a100];
    for (const player of players) {
      const existing = this.bowlingPlayers.get(player.player);
      if (existing) {
        existing.setHandedness(player.handedness ?? 'right');
        continue;
      }
      const color = player.color
        ? new THREE.Color(player.color).getHex()
        : colors[player.player - 1] ?? 0x6e47ad;
      const model = createBowlingPlayer(0.4, 0.1, -0.35, color, {
        handedness: player.handedness ?? 'right',
        ballColor: player.ballColor ?? player.color ?? '#6e47ad',
        onLoad: () => this.render(),
      });
      model.group.rotation.y = Math.PI;
      model.group.visible = false;
      this.scene.add(model.group);
      this.bowlingPlayers.set(player.player, model);
    }
  }

  private setActivePlayer(player: number | null): void {
    this.activePlayer = player;
    this.bowlingPlayers?.forEach((model, id) => {
      model.group.visible = id === player;
      if (id === player) model.holdBall();
      else model.releaseBall();
    });
  }

  private buildPins(): void {
    const profile = [
      [0, 0],
      [0.027, 0],
      [0.034, 0.025],
      [0.051, 0.07],
      [0.0605, 0.12],
      [0.058, 0.15],
      [0.046, 0.19],
      [0.029, 0.23],
      [0.0215, 0.265],
      [0.022, 0.3],
      [0.029, 0.326],
      [0.031, 0.35],
      [0.024, 0.371],
      [0.012, 0.379],
      [0, 0.381],
    ];
    const geometry = new THREE.LatheGeometry(
      profile.map(
        ([radius, height]) => new THREE.Vector2(radius, height - PIN_COM),
      ),
      24,
    );
    const white = new THREE.MeshStandardMaterial({
      color: '#fffff6',
      roughness: 0.23,
      metalness: 0.03,
    });
    const red = new THREE.MeshStandardMaterial({
      color: '#da3b3f',
      roughness: 0.3,
    });
    const band = new THREE.TorusGeometry(0.0227, 0.0037, 8, 24);
    for (let id = 1; id <= 10; id++) {
      const group = new THREE.Group();
      const pin = new THREE.Mesh(geometry, white);
      pin.castShadow = true;
      pin.receiveShadow = true;
      group.add(pin);
      for (const height of [0.273, 0.292]) {
        const stripe = new THREE.Mesh(band, red);
        stripe.rotation.x = Math.PI / 2;
        stripe.position.y = height - PIN_COM;
        group.add(stripe);
      }
      this.scene.add(group);
      this.pins.set(id, group);
    }
  }

  private buildBall(): void {
    this.ballController = createBall();
    this.ball = this.ballController.group;
    this.scene.add(this.ball);
  }
}
