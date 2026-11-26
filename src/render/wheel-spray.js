// Lean wheel dust / drift spray. Used on the High quality tier only. Procedural texture, no paid assets.
import * as THREE from 'three';

function softDot() {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  grd.addColorStop(0, 'rgba(230, 220, 200, 0.85)');
  grd.addColorStop(0.45, 'rgba(180, 160, 130, 0.4)');
  grd.addColorStop(1, 'rgba(120, 100, 80, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MAX = 280;
const LOOSE = new Set(['dirt', 'mud', 'gravel', 'sand', 'grass', 'snow']);

export function createWheelSpray(scene) {
  const positions = new Float32Array(MAX * 3);
  const colors = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  const vx = new Float32Array(MAX);
  const vy = new Float32Array(MAX);
  const vz = new Float32Array(MAX);
  let cursor = 0;
  let enabled = false;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    map: softDot(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    size: 0.85,
    sizeAttenuation: true,
    opacity: 0.85,
    blending: THREE.NormalBlending
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.name = 'WheelSpray';
  scene.add(points);

  function spawn(x, y, z, dx, dy, dz, r, g, b, amount) {
    const n = Math.min(amount, 6);
    for (let i = 0; i < n; i++) {
      const k = cursor;
      cursor = (cursor + 1) % MAX;
      positions[k * 3] = x + (Math.random() - 0.5) * 0.25;
      positions[k * 3 + 1] = y + Math.random() * 0.12;
      positions[k * 3 + 2] = z + (Math.random() - 0.5) * 0.25;
      vx[k] = dx + (Math.random() - 0.5) * 0.8;
      vy[k] = dy + Math.random() * 0.6;
      vz[k] = dz + (Math.random() - 0.5) * 0.8;
      life[k] = 0.45 + Math.random() * 0.4;
      colors[k * 3] = r;
      colors[k * 3 + 1] = g;
      colors[k * 3 + 2] = b;
    }
  }

  function setEnabled(on) {
    enabled = !!on;
    points.visible = enabled;
    if (!enabled) {
      life.fill(0);
      geo.attributes.position.needsUpdate = true;
    }
  }

  function update(cars, dt) {
    if (!enabled) return;
    for (const c of cars) {
      const v = c.v;
      if (!v || !v.slip || !v.wheelPoses) continue;
      let wp;
      try { wp = v.wheelPoses(); } catch { continue; }
      if (!wp || wp.length < 4) continue;
      const tl = v.telemetry ? v.telemetry() : null;
      const speed = Math.abs(tl?.speed || 0);
      const surfaces = tl?.surfaces || [];
      const loose = surfaces.some((s) => LOOSE.has(s));
      // Dust colour: slightly warmer on dirt/sand, greyer on gravel, lighter on snow.
      let cr = 0.62, cg = 0.54, cb = 0.42;
      if (surfaces.includes('sand')) { cr = 0.82; cg = 0.7; cb = 0.48; }
      else if (surfaces.includes('snow')) { cr = 0.9; cg = 0.92; cb = 0.95; }
      else if (surfaces.includes('mud')) { cr = 0.32; cg = 0.24; cb = 0.16; }
      else if (surfaces.includes('gravel')) { cr = 0.7; cg = 0.68; cb = 0.62; }
      for (let i = 0; i < 4; i++) {
        const p = wp[i]?.position;
        if (!p) continue;
        const slip = v.slip[i] || 0;
        const want = (slip > 0.45 ? 1 : 0) + (loose && speed > 7 && slip > 0.18 ? 1 : 0);
        if (!want) continue;
        const back = 0.35 + Math.min(1.6, speed * 0.08 + slip * 0.7);
        const f = typeof v.forward === 'function' ? v.forward() : { x: 0, z: 1 };
        const dx = -f.x * back * 0.5;
        const dz = -f.z * back * 0.5;
        spawn(p.x, p.y, p.z, dx, 0.35 + slip * 0.4, dz, cr, cg, cb, slip > 0.9 ? 4 : 2);
      }
    }
    let live = 0;
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) {
        life[i] = 0;
        positions[i * 3 + 1] = -20;
        continue;
      }
      positions[i * 3] += vx[i] * dt;
      positions[i * 3 + 1] += vy[i] * dt;
      positions[i * 3 + 2] += vz[i] * dt;
      vy[i] += 0.35 * dt;
      vx[i] *= 0.92;
      vz[i] *= 0.92;
      colors[i * 3] *= 0.995;
      colors[i * 3 + 1] *= 0.995;
      colors[i * 3 + 2] *= 0.995;
      // shrink via colour fade only; size is shared
      live++;
    }
    points.visible = live > 0;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  function dispose() {
    scene.remove(points);
    geo.dispose();
    mat.map?.dispose();
    mat.dispose();
  }

  return { update, setEnabled, isEnabled: () => enabled, dispose };
}
