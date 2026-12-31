import * as THREE from 'three';
import { scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';

/** Ground below everything, so the world has no edge while tiles load. */
export const beyond = new THREE.Mesh(new THREE.CircleGeometry(1400, 48).rotateX(-Math.PI / 2), mats.beyond);
scene.add(beyond);
