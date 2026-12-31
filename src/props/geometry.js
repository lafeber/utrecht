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
export function blob(r, x, y, z, hex, det = 2) {
  const g = tint(new THREE.IcosahedronGeometry(r, det), hex),
    p = g.attributes.position,
    c = g.attributes.color,
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin((v.x * 5.1) / r) * Math.sin((v.y * 4.3) / r + 1) * Math.sin((v.z * 5.7) / r + 2),
      k = 1 + n * 0.22,
      l = 0.62 + 0.42 * ((v.y / r) * 0.5 + 0.5) + n * 0.2;
    p.setXYZ(i, v.x * k + x, v.y * k * 0.88 + y, v.z * k + z);
    c.setXYZ(i, c.getX(i) * l, c.getY(i) * l, c.getZ(i) * l);
  }
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) - x, p.getY(i) - y, p.getZ(i) - z).normalize();
    g.attributes.normal.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
export const wheel = z =>
  tint(new THREE.TorusGeometry(0.34, 0.022, 5, 20).rotateY(Math.PI / 2).translate(0, 0.36, z), 0x151515);
