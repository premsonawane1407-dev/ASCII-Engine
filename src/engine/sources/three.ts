/**
 * Three.js scene source: render a 3D scene and convert it to ASCII like any other source.
 *
 *  - `ThreeSceneSource.createPrimitive('sphere' | 'cube' | …)` builds a lit, rotating object (owns its renderer).
 *  - `ThreeSceneSource.fromScene({ renderer, scene, camera, update })` wraps a scene you already have; the engine
 *    renders it every frame and never disposes what it does not own.
 *
 * Three.js is loaded lazily (dynamic import), so applications that never use 3D sources do not pay for it.
 * Original ASCII Engine code; Three.js itself is MIT (see THIRD_PARTY_NOTICES.md).
 */

import type { Camera, Scene, WebGLRenderer } from 'three';
import type { StudioSource } from '../asciify/asciify';
import type { FrameSource } from './types';

export type ThreeShape = 'sphere' | 'cube' | 'torusKnot' | 'icosahedron' | 'cone';

export const THREE_SHAPES: readonly { id: ThreeShape; label: string }[] = [
  { id: 'sphere', label: 'Sphere' },
  { id: 'cube', label: 'Cube' },
  { id: 'torusKnot', label: 'Torus knot' },
  { id: 'icosahedron', label: 'Icosahedron' },
  { id: 'cone', label: 'Cone' },
];

export interface ThreeSceneHandle {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: Camera;
  /** Advance the scene (animation, controls). Called once per engine frame before rendering. */
  update?: (time: number, dt: number) => void;
}

export class ThreeSceneSource implements FrameSource {
  readonly kind = 'three' as const;
  readonly duration = 0;
  readonly animated = true;
  readonly live = true;
  readonly selfPlaying = false;
  private destroyed = false;

  private constructor(
    readonly name: string,
    private readonly h: ThreeSceneHandle,
    private readonly owns: boolean,
    private readonly dispose: () => void,
  ) {}

  get width(): number {
    return this.h.renderer.domElement.width;
  }
  get height(): number {
    return this.h.renderer.domElement.height;
  }

  /** A lit, slowly rotating primitive on a transparent background. */
  static async createPrimitive(shape: ThreeShape, size = 768): Promise<ThreeSceneSource> {
    const THREE = await import('three');
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
    camera.position.set(0, 0, 4.2);
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(3, 4, 5);
    const fill = new THREE.DirectionalLight(0x8899bb, 0.7);
    fill.position.set(-4, -1, 2);
    scene.add(key, fill, new THREE.AmbientLight(0x303848, 0.9));
    const geometry = {
      sphere: () => new THREE.SphereGeometry(1.15, 64, 48),
      cube: () => new THREE.BoxGeometry(1.55, 1.55, 1.55),
      torusKnot: () => new THREE.TorusKnotGeometry(0.85, 0.3, 220, 32),
      icosahedron: () => new THREE.IcosahedronGeometry(1.25, 1),
      cone: () => new THREE.ConeGeometry(1, 2, 56),
    }[shape]();
    const material = new THREE.MeshStandardMaterial({ color: 0xd9d1c7, roughness: 0.42, metalness: 0.12, flatShading: shape === 'icosahedron' });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    const label = THREE_SHAPES.find((s) => s.id === shape)?.label ?? shape;
    return new ThreeSceneSource(
      `3D · ${label}`,
      {
        renderer,
        scene,
        camera,
        update: (time) => {
          mesh.rotation.y = time * 0.7;
          mesh.rotation.x = 0.35 + Math.sin(time * 0.4) * 0.25;
        },
      },
      true,
      () => {
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
      },
    );
  }

  /** Wrap an existing scene. The renderer must be created with `preserveDrawingBuffer: true`. */
  static fromScene(handle: ThreeSceneHandle, name = '3D scene'): ThreeSceneSource {
    return new ThreeSceneSource(name, handle, false, () => {});
  }

  tick(time: number, dt: number): void {
    if (this.destroyed) return;
    this.h.update?.(time, dt);
    this.h.renderer.render(this.h.scene, this.h.camera);
  }

  frame(): StudioSource {
    return this.h.renderer.domElement;
  }

  async seek(): Promise<void> {
    /* live: nothing to seek */
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.owns) this.dispose();
  }
}
