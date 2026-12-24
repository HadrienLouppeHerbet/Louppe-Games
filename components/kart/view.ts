/** Course des engins de ferme : affichage 3D d'une course (caméra derrière l'engin suivi). */
import * as THREE from "three";
import { CHARGE, VEHICLES, type Race, type VehicleId } from "@/lib/kart/sim";
import { angle, ground as hill, locate } from "@/lib/kart/track";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box, tube, world } from "./models";
import { gallop, materials, SHADE, vehicle, type Rig } from "./vehicles";

/** hauteur de la caméra : plus haut derrière les gros engins, pour voir la route */
const CAMERA: Record<VehicleId, number> = { tractor: 5.7, harvester: 5.9, pickup: 5, quad: 4.8, sled: 5.6 };
export const COLORS = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0x8e24aa, 0xfb8c00];

export function createView(canvas: HTMLCanvasElement, race: Race, follow: number, online?: { tags: (string | null)[]; drift: { x: number; z: number; h: number }[] }) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const ground = (x: number, z: number) => hill(x, z) * race.track.relief, snow = race.track.theme === "snow";
  let ratio = Math.min(window.devicePixelRatio || 1, 1.75);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 700);
  const { scene, spin } = world(race.track), mats = materials(gl);
  const rigs: Rig[] = race.karts.map((k) => { const r = vehicle(k.vehicle, COLORS[k.id % 6], COLORS[(k.id + 1) % 6], mats); scene.add(r.group); return r; });
  const dust = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 6, 5), new THREE.MeshLambertMaterial({ color: snow ? 0xffffff : race.track.theme === "forest" ? 0x8a6a48 : 0xcfae7c, transparent: true, opacity: 0.55 }), 60);
  dust.frustumCulled = false; scene.add(dust);
  const puffs = Array.from({ length: 60 }, () => ({ x: 0, y: -50, z: 0, life: 0 }));
  // caisses bonus, pièges lâchés, bulles des boucliers, neige qui tombe
  const face = document.createElement("canvas"); face.width = face.height = 128;
  const fc = face.getContext("2d")!;
  fc.fillStyle = "#7b3ff2"; fc.fillRect(0, 0, 128, 128); fc.lineWidth = 14; fc.strokeStyle = "#ffd23b"; fc.strokeRect(7, 7, 114, 114); fc.fillStyle = "#fff"; fc.font = "900 92px sans-serif"; fc.textAlign = "center"; fc.textBaseline = "middle"; fc.fillText("?", 64, 70);
  const skin = new THREE.CanvasTexture(face); skin.colorSpace = THREE.SRGBColorSpace;
  const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), new THREE.MeshLambertMaterial({ map: skin, emissive: 0x3a2270 }), Math.max(1, race.crates.length));
  const lost = new THREE.InstancedMesh(mergeGeometries([tube(1.05, 1.05, 1.9, 0xf0c558, 0, 1.02, 0, 0, Math.PI / 2, 16), ...[-0.5, 0.5].map((x) => tube(1.08, 1.08, 0.14, 0x7b3ff2, x, 1.02, 0, 0, Math.PI / 2, 16)), box(0.01, 0.01, 0.01, 0, 0, 0, 0)]), new THREE.MeshLambertMaterial({ vertexColors: true }), 40);
  const splash = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.7, 2.9, 0.16, 14), new THREE.MeshStandardMaterial({ color: 0x4a2c12, roughness: 0.2 }), 40);
  const bubbles = race.karts.map(() => { const b = new THREE.Mesh(new THREE.SphereGeometry(2.6, 20, 14), new THREE.MeshBasicMaterial({ color: 0x6fe0ff, transparent: true, opacity: 0.28, depthWrite: false })); b.visible = false; scene.add(b); return b; });
  for (const o of [crates, lost, splash]) { o.frustumCulled = false; scene.add(o); }
  const dot = document.createElement("canvas"); dot.width = dot.height = 32;
  const dc = dot.getContext("2d")!; dc.fillStyle = "#fff"; dc.beginPath(); dc.arc(16, 16, 14, 0, 7); dc.fill();
  const flakes = snow ? new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, map: new THREE.CanvasTexture(dot), alphaTest: 0.4, transparent: true, opacity: 0.9 })) : null, fall = Float32Array.from({ length: 1500 }, () => Math.random() * 50);
  if (flakes) { flakes.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(1500), 3)); flakes.frustumCulled = false; scene.add(flakes); }
  // à plusieurs : le nom des autres joueurs au-dessus de leur engin
  const tags = (online?.tags ?? []).map((name, i) => {
    if (!name || i === follow) return null;
    const cv = document.createElement("canvas"); cv.width = 320; cv.height = 72;
    const c = cv.getContext("2d")!; c.font = "800 40px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    const w = Math.min(310, c.measureText(name).width + 40); c.fillStyle = "#0b1a38cc"; c.beginPath(); c.roundRect(160 - w / 2, 6, w, 60, 30); c.fill();
    c.fillStyle = "#" + COLORS[i % 6].toString(16).padStart(6, "0"); c.fillRect(160 - w / 2 + 24, 58, w - 48, 5); c.fillStyle = "#fff"; c.fillText(name, 160, 35, 280);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, sizeAttenuation: false })); s.scale.set(0.2, 0.045, 1); scene.add(s); return s;
  });
  const up = new THREE.Vector3(0, 1, 0), turnQ = new THREE.Quaternion(), at = new THREE.Vector3(), scale = new THREE.Vector3(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
  const stride = race.karts.map((_, i) => i);
  const flip = race.karts.map(() => 0), clampTilt = (v: number) => Math.max(-0.3, Math.min(0.3, v));
  let next = 0, heading = race.karts[follow].heading, fov = 62, slow = 0, last = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();

  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; gl.setPixelRatio(ratio); gl.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); };
  resize();
  const watch = new ResizeObserver(resize); watch.observe(canvas);

  return {
    /** nombre d'objets et de triangles dessinés (essais) */
    cost: () => `${gl.info.render.calls} dessins, ${gl.info.render.triangles} triangles`,
    draw(now: number) {
      // recalage sur le serveur : l'écart est montré puis s'efface, sans toucher au calcul de la course
      const true_ = online && race.karts.map((k) => [k.x, k.z, k.heading]);
      if (online) race.karts.forEach((k, i) => { const d = online.drift[i]; k.x += d.x; k.z += d.z; k.heading += d.h; });
      const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
      // appareil lent : on baisse la finesse de l'image plutôt que la fluidité
      slow = dt > 0.028 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 45 && ratio > 0.6) { ratio *= 0.8; slow = 0; resize(); }
      for (const s of spin) s.rotation.z += dt * 0.7;
      race.karts.forEach((k, i) => {
        const r = rigs[i], y = ground(k.x, k.z), ahead = ground(k.x + Math.sin(k.heading), k.z + Math.cos(k.heading));
        r.group.position.set(k.x, y + 0.06 + k.y, k.z); tags[i]?.position.set(k.x, y + 4.9 + k.y, k.z);
        r.shadow.position.y = 0.06 - k.y; r.shadow.scale.setScalar(1).multiply(new THREE.Vector3(...SHADE[k.vehicle], 1)).multiplyScalar(1 / (1 + k.y * 0.25));
        r.group.rotation.set(-Math.atan(ahead - y) - (k.y > 0 ? clampTilt(k.vy * 0.03) : 0), k.heading, 0, "YXZ");
        // figure en l'air : un tour complet sur soi-même
        flip[i] = k.trick ? Math.min(Math.PI * 2, flip[i] + dt * 11) : 0;
        const b = bubbles[i]; b.visible = k.shield > 0 && (k.shield > 1.5 || Math.sin(now * 0.02) > 0); if (b.visible) { b.position.set(k.x, y + 1.4 + k.y, k.z); b.scale.setScalar(1 + Math.sin(now * 0.006) * 0.03); }
        const shake = (k.grass ? 0.06 : 0.018) * Math.min(1, Math.abs(k.speed) / 10);
        r.body.position.y = Math.sin(now * 0.045 + i) * shake;
        r.body.rotation.y = k.spin > 0 ? (1 - k.spin / 0.9) * Math.PI * 4 : flip[i];
        r.body.rotation.z += ((k.drift ? -k.drift * 0.13 : k.steer * Math.min(1, k.speed / 20) * 0.07) - r.body.rotation.z) * Math.min(1, dt * 9);
        const rear = k.vehicle === "harvester" ? 1 : -1;
        r.front.forEach((f) => (f.rotation.y = k.steer * 0.42 * rear));
        r.wheels.forEach((w) => (w.mesh.rotation.x += (k.speed * dt) / w.r));
        stride[i] += k.speed * dt * 0.62; gallop(r, stride[i], Math.min(1, Math.abs(k.speed) / 9), k.steer);
        if (r.reel) r.reel.rotation.x += k.speed * dt * 0.5;
        r.flames.forEach((f, j) => { f.visible = k.boost > 0; f.scale.setScalar(0.8 + Math.sin(now * 0.06 + j) * 0.25); });
        r.sparks.forEach((s) => { s.visible = !!k.drift && k.charge > 0.25; (s.material as THREE.MeshBasicMaterial).color.setHex(k.charge > CHARGE[1] ? 0xff7a1a : k.charge > CHARGE[0] ? 0x4db8ff : 0xfff6c8); s.rotation.y = now * 0.03; s.scale.setScalar(0.6 + Math.random() * 0.8); });
        if ((k.drift || k.grass || k.mud) && Math.abs(k.speed) > 6 && Math.random() < dt * 28) { const p = puffs[next++ % 60]; p.x = k.x - Math.sin(k.heading) * 1.5 + Math.random() - 0.5; p.z = k.z - Math.cos(k.heading) * 1.5 + Math.random() - 0.5; p.y = y + 0.4; p.life = 1; }
      });
      puffs.forEach((p, i) => { p.life = Math.max(0, p.life - dt * 1.6); p.y += dt * 1.3; dust.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3().setScalar(p.life ? (1.6 - p.life) * 1.1 : 0))); });
      dust.instanceMatrix.needsUpdate = true;
      race.crates.forEach((c, i) => {
        const s = race.track.samples[c.at], x = s.x - Math.cos(s.heading) * c.side, z = s.z + Math.sin(s.heading) * c.side;
        crates.setMatrixAt(i, c.gone > 0.3 ? HIDE : m.compose(at.set(x, ground(x, z) + 1.5 + Math.sin(now * 0.003 + i) * 0.2, z), turnQ.setFromAxisAngle(up, now * 0.0015 + i), scale.setScalar(1 - c.gone * 3)));
      });
      crates.instanceMatrix.needsUpdate = true;
      for (const [mesh, kind, lift] of [[lost, "bale", 0], [splash, "mud", 0.1]] as const) {
        const list = race.drops.filter((d) => d.kind === kind);
        for (let i = 0; i < 40; i++) { const d = list[i]; mesh.setMatrixAt(i, d ? m.compose(at.set(d.x, ground(d.x, d.z) + lift, d.z), turnQ.setFromAxisAngle(up, race.track.samples[d.at].heading), scale.setScalar(Math.min(1, d.life))) : HIDE); }
        mesh.instanceMatrix.needsUpdate = true;
      }
      const k = race.karts[follow], look = k.finish !== null ? k.heading + Math.PI * 0.8 : k.heading + angle(k.course - k.heading) * 0.5;
      heading = angle(heading + angle(look - heading) * Math.min(1, dt * (k.finish !== null ? 1.2 : 5.5)));
      const back = 7.6 + (k.boost > 0 ? 1.1 : 0), cx = k.x - Math.sin(heading) * back, cz = k.z - Math.cos(heading) * back;
      // école : la caméra reste entre les murs
      let px = cx, pz = cz;
      if (race.track.theme === "school") { const l = locate(race.track, cx, cz, k.at), s = race.track.samples[l.i], over = l.side - Math.max(-s.left - 0.1, Math.min(s.right + 0.1, l.side)); px += Math.cos(s.heading) * over; pz -= Math.sin(s.heading) * over; }
      camera.position.set(px, Math.max(ground(cx, cz) + 2.2, ground(k.x, k.z) + CAMERA[k.vehicle] + k.y * 0.6), pz);
      camera.lookAt(k.x + Math.sin(heading) * 6, ground(k.x, k.z) + 1.5 + k.y * 0.6, k.z + Math.cos(heading) * 6);
      const want = (camera.aspect < 1 ? 76 : 60) + (k.speed / VEHICLES[k.vehicle].top) * 8 + (k.boost > 0 ? 9 : 0) + (k.draft > 0.7 ? 3 : 0);
      fov += (want - fov) * Math.min(1, dt * 4);
      camera.fov = fov; camera.updateProjectionMatrix();
      if (flakes) {
        // les flocons suivent la caméra : un cube de 50 m qui se replie sur lui-même
        const a = flakes.geometry.attributes.position as THREE.BufferAttribute, wrap = (v: number, c: number) => c - 25 + ((((v - c + 25) % 50) + 50) % 50);
        for (let i = 0; i < 500; i++) a.setXYZ(i, wrap(fall[i * 3] + Math.sin(now * 0.0006 + i) * 1.5, camera.position.x), wrap(fall[i * 3 + 1] - now * 0.004, camera.position.y), wrap(fall[i * 3 + 2], camera.position.z));
        a.needsUpdate = true;
      }
      gl.render(scene, camera);
      if (true_) race.karts.forEach((k, i) => { [k.x, k.z, k.heading] = true_[i]; });
    },
    dispose() { watch.disconnect(); scene.traverse((o) => { const x = o as THREE.Mesh; x.geometry?.dispose(); }); gl.dispose(); },
  };
}
