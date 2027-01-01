import * as THREE from 'three';
export function tint(g, hex) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const c = new THREE.Color(hex),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export const cyl = (r1, r2, h, hex, x = 0, y = 0, z = 0, s = 7) =>
  tint(new THREE.CylinderGeometry(r1, r2, h, s).translate(x, y, z), hex);
export const box = (w, h, d, hex, x = 0, y = 0, z = 0) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
export function tube(a, b, r, hex) {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A),
    g = new THREE.CylinderGeometry(r, r, d.length(), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate(...A.add(B).multiplyScalar(0.5));
  return tint(g, hex);
}
