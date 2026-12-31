import * as THREE from 'three';
import { scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';

/** Ground below everything, so the world has no edge while tiles load. */
export const beyond = new THREE.Mesh(new THREE.CircleGeometry(4500, 48).rotateX(-Math.PI / 2), mats.beyond);
scene.add(beyond);
// It lies behind everything else. So draw it first and let nothing hide behind it: with triangles of kilometres long, some
// renderers get its depth wrong, and then it covered the canals.
beyond.renderOrder = -0.5;
beyond.material.depthWrite = false;
