/** Course des engins de ferme : affichage 3D d'une course (caméra derrière l'engin suivi). */
import * as THREE from "three";
import { CHARGE, ranking, VEHICLES, type Race, type VehicleId } from "@/lib/kart/sim";
import { angle, ground as hill, locate } from "@/lib/kart/track";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box, tube, world } from "./models";
import { detail, gallop, materials, SHADE, vehicle, wag, type Rig } from "./vehicles";
import { createParticles, type Look } from "./particles";
import { createPost, LEVELS, type Pool } from "./post";

/** Qualité de l'image choisie dans le menu Pause ; « auto » : baisse toute seule si l'appareil peine. */
export type Quality = "low" | "auto" | "hd";

/** hauteur de la caméra : plus haut derrière les gros engins, pour voir la route */
const CAMERA: Record<VehicleId, number> = { geometrie: 5, minibus: 5.6, crayon: 5.1, cartable: 5.2, bureau: 5.3, traineau: 5.4, canin: 5.8, toutou: 5.1 };
/** pot d'échappement : à droite, en haut, en avant (m) ; le bureau connecté et le traîneau ne fument pas */
const PIPE: Partial<Record<VehicleId, [number, number, number]>> = { geometrie: [0.65, 0.62, -0.85], minibus: [0.5, 0.4, -2], crayon: [0.46, 0.66, -1.8], cartable: [0.45, 0.4, -1.3], canin: [0.6, 0.5, -2.2], toutou: [0.45, 0.45, -1.5] };
export const COLORS = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0x8e24aa, 0xfb8c00];

export function createView(canvas: HTMLCanvasElement, race: Race, follow: number, online?: { tags: (string | null)[]; drift: { x: number; z: number; h: number }[] }, quality: Quality = "auto", en = false) {
  // avec les effets, l'image est déjà lissée avant d'arriver à l'écran : inutile de la lisser deux fois
  const gl = new THREE.WebGLRenderer({ canvas, antialias: quality === "low", powerPreference: "high-performance" }), touch = window.matchMedia("(pointer: coarse)").matches, calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  gl.toneMapping = THREE.NeutralToneMapping; gl.info.autoReset = false;
  // sans images à grande plage de lumière, on reste sur l'affichage simple
  const able = gl.extensions.has("EXT_color_buffer_float") || gl.extensions.has("EXT_color_buffer_half_float");
  const first = (q: Quality) => (!able || q === "low" ? 4 : q === "hd" ? 0 : touch ? 2 : 1);
  let rank = first(quality);
  const ground = (x: number, z: number) => hill(x, z) * race.track.relief, snow = race.track.theme === "snow";
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 700);
  const place = world(race.track, gl, !touch), { scene, spin, sun, common, pools } = place, mats = materials(gl, place.sky.env), post = createPost(gl, sun, common, place.grade, place.glow); camera.layers.enable(1);
  const rigs: Rig[] = race.karts.map((k) => { const r = vehicle(k.vehicle, COLORS[k.id % 6], COLORS[(k.id + 1) % 6], mats); scene.add(r.group); return r; });
  // ombre précise et reflet : seulement pour les engins proches de la caméra, les autres ont la tache au sol
  const solid = rigs.map((r) => { const list: THREE.Mesh[] = []; r.group.traverse((o) => { const x = o as THREE.Mesh, m = x.material as THREE.Material | undefined; if (m === mats.sculpt || m === mats.matte) { x.receiveShadow = true; list.push(x); } }); return list; });
  const close = rigs.map(() => false), near = (i: number, on: boolean) => { if (close[i] === on) return; close[i] = on; for (const x of solid[i]) { x.castShadow = on; x.layers.set(on ? 0 : 1); detail(x, on); } for (const x of rigs[i].marks) x.visible = on; };
  // particules : couleur de la poussière, de la boue et des projections selon le décor
  const bits = createParticles(common.uGrain, place.sky.sun, touch ? 420 : 760), theme = race.track.theme, school = theme === "school"; bits.mesh.layers.set(1); scene.add(bits.mesh); bits.uniforms.uFog.value.setHex(place.fog); bits.uniforms.uNear.value = place.near;
  const DUST = snow ? 0xf4f9ff : theme === "forest" ? 0x9a7a58 : school ? 0xb9b6b0 : 0xd9b98a, MUD = snow ? 0xdff4ff : school ? 0xbfe6f5 : theme === "forest" ? 0x4a3018 : 0x5e3c1c, TURF = snow ? 0xffffff : theme === "forest" ? 0x4d8a3a : 0x79b342, n = race.track.samples.length;
  const wet = race.track.jumps.map((j) => { const i = Math.round(j.at * n); return [i + 1, i + 1 + Math.round(j.water / race.track.step)]; }), inWater = (at: number) => wet.some(([a, b]) => at >= a && at <= b);
  const spray = (count: number, x: number, y: number, z: number, vx: number, vz: number, color: number, look: Look, o: { up?: number; wide?: number; size?: number; life?: number; pull?: number; grow?: number; a?: number; floor?: number } = {}) => {
    const w = o.wide ?? 2;
    for (let i = 0; i < count; i++) bits.add({ x: x + (Math.random() - 0.5) * 0.7, y: y + Math.random() * 0.3, z: z + (Math.random() - 0.5) * 0.7, vx: vx + (Math.random() - 0.5) * w, vz: vz + (Math.random() - 0.5) * w, vy: (o.up ?? 1) * (0.5 + Math.random()), color, look, size: (o.size ?? 0.3) * (0.7 + Math.random() * 0.6), life: (o.life ?? 0.8) * (0.7 + Math.random() * 0.6), pull: o.pull ?? 0, grow: o.grow ?? 0, a: o.a ?? 1, floor: o.floor ?? -99 });
  };
  const flew = race.karts.map(() => 0), gone = race.crates.map((c) => c.gone > 0);
  // caisses bonus, pièges lâchés, bulles des boucliers, neige qui tombe
  const face = document.createElement("canvas"); face.width = face.height = 128;
  const fc = face.getContext("2d")!;
  fc.fillStyle = "#7b3ff2"; fc.fillRect(0, 0, 128, 128); fc.lineWidth = 14; fc.strokeStyle = "#ffd23b"; fc.strokeRect(7, 7, 114, 114); fc.fillStyle = "#fff"; fc.font = "900 92px sans-serif"; fc.textAlign = "center"; fc.textBaseline = "middle"; fc.fillText("?", 64, 70);
  const skin = new THREE.CanvasTexture(face); skin.colorSpace = THREE.SRGBColorSpace;
  const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), new THREE.MeshStandardMaterial({ map: skin, emissive: 0x3a2270, roughness: 0.35 }), Math.max(1, race.crates.length));
  const lost = new THREE.InstancedMesh(mergeGeometries([tube(1.05, 1.05, 1.9, 0xf0c558, 0, 1.02, 0, 0, Math.PI / 2, 16), ...[-0.5, 0.5].map((x) => tube(1.08, 1.08, 0.14, 0x7b3ff2, x, 1.02, 0, 0, Math.PI / 2, 16)), box(0.01, 0.01, 0.01, 0, 0, 0, 0)]), new THREE.MeshLambertMaterial({ vertexColors: true }), 40);
  const splash = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.7, 2.9, 0.16, 14), new THREE.MeshStandardMaterial({ color: 0x4a2c12, roughness: 0.2 }), 40);
  const bubbles = race.karts.map(() => { const b = new THREE.Mesh(new THREE.SphereGeometry(2.6, 20, 14), new THREE.MeshBasicMaterial({ color: 0x6fe0ff, transparent: true, opacity: 0.28, depthWrite: false })); b.visible = false; scene.add(b); return b; });
  for (const o of [crates, lost, splash]) { o.frustumCulled = false; o.receiveShadow = true; scene.add(o); } crates.castShadow = lost.castShadow = true;
  const dot = document.createElement("canvas"); dot.width = dot.height = 32;
  const dc = dot.getContext("2d")!; dc.fillStyle = "#fff"; dc.beginPath(); dc.arc(16, 16, 14, 0, 7); dc.fill();
  const flakes = snow ? new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, map: new THREE.CanvasTexture(dot), alphaTest: 0.4, transparent: true, opacity: 0.9 })) : null, fall = Float32Array.from({ length: 1500 }, () => Math.random() * 50);
  if (flakes) { flakes.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(1500), 3)); flakes.frustumCulled = false; flakes.layers.set(1); scene.add(flakes); }
  // à plusieurs : le nom des autres joueurs au-dessus de leur engin
  const tags = (online?.tags ?? []).map((name, i) => {
    if (!name || i === follow) return null;
    const cv = document.createElement("canvas"); cv.width = 320; cv.height = 72;
    const c = cv.getContext("2d")!; c.font = "800 40px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    const w = Math.min(310, c.measureText(name).width + 40); c.fillStyle = "#0b1a38cc"; c.beginPath(); c.roundRect(160 - w / 2, 6, w, 60, 30); c.fill();
    c.fillStyle = "#" + COLORS[i % 6].toString(16).padStart(6, "0"); c.fillRect(160 - w / 2 + 24, 58, w - 48, 5); c.fillStyle = "#fff"; c.fillText(name, 160, 35, 280);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, sizeAttenuation: false })); s.scale.set(0.2, 0.045, 1); s.layers.set(1); scene.add(s); return s;
  });
  const up = new THREE.Vector3(0, 1, 0), turnQ = new THREE.Quaternion(), at = new THREE.Vector3(), scale = new THREE.Vector3(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
  const stride = race.karts.map((_, i) => i);
  const flip = race.karts.map(() => 0), clampTilt = (v: number) => Math.max(-0.3, Math.min(0.3, v));
  let heading = race.karts[follow].heading, fov = 62, slow = 0, last = 0, frames = 0, ratio = 1, pool: Pool | null = null, fade = 0, mist = 1;
  const m = new THREE.Matrix4(), far = new THREE.Vector3(), side = new THREE.Vector3(), over = new THREE.Vector3(), aim = new THREE.Vector3();

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; ratio = Math.min(window.devicePixelRatio || 1, LEVELS[rank].ratio * (touch ? 1.4 : 1));
    gl.setPixelRatio(ratio); gl.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); post.setup(LEVELS[rank], w * ratio, h * ratio);
  };
  /** passe au niveau d'image `rank` : matières, ombres, effets, finesse */
  const apply = () => {
    const l = LEVELS[rank], on = l.shadow > 0; place.plain(l.plain); bits.keep = l.keep; slow = frames = 0;
    if (gl.shadowMap.enabled !== on) { gl.shadowMap.enabled = sun.castShadow = on; scene.traverse((o) => { const x = (o as THREE.Mesh).material as THREE.Material | undefined; if (x && "needsUpdate" in x) x.needsUpdate = true; }); }
    if (on) { sun.shadow.mapSize.setScalar(l.shadow); const r = l.shadow > 1600 ? 58 : 46; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 20, far: 300 }); sun.shadow.camera.updateProjectionMatrix(); }
    for (const r of rigs) r.shadow.userData.on = on;
    resize();
  };
  apply(); let told = -999;
  const watch = new ResizeObserver(resize); watch.observe(canvas);

  return {
    /** nombre d'objets et de triangles dessinés (essais) */
    cost: () => `${gl.info.render.calls} dessins, ${gl.info.render.triangles} triangles, niveau ${rank}, finesse ${ratio.toFixed(2)}`,
    quality(q: Quality) { quality = q; const r = first(q); if (r !== rank) { rank = r; apply(); } },
    draw(now: number) {
      // recalage sur le serveur : l'écart est montré puis s'efface, sans toucher au calcul de la course
      const true_ = online && race.karts.map((k) => [k.x, k.z, k.heading]);
      if (online) race.karts.forEach((k, i) => { const d = online.drift[i]; k.x += d.x; k.z += d.z; k.heading += d.h; });
      const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
      // appareil lent : on baisse la finesse de l'image plutôt que la fluidité ; les effets ne partent que si ça rame vraiment
      if (++frames > 40 && quality !== "hd") { slow = dt > 0.026 ? slow + 1 : Math.max(0, slow - (rank < 2 ? 0.12 : 0.5)); if (slow > 45 && rank < LEVELS.length - 1) { rank++; apply(); } }
      gl.info.reset(); common.uNow.value = now / 1000;
      for (const s of spin) s.rotation.z += dt * 0.7;
      // écrans des bureaux connectés : prénom, tour et place
      if (now - told > 250) { told = now; const order = rigs.some((r) => r.panel) ? ranking(race) : []; rigs.forEach((r, i) => { const k = race.karts[i]; r.panel?.write(k.name, `${en ? "Lap" : "Tour"} ${Math.min(race.track.laps, Math.max(1, k.lap + 1))} / ${race.track.laps}`, order.indexOf(k) + 1, en); }); }
      race.karts.forEach((k, i) => {
        const r = rigs[i], y = ground(k.x, k.z), ahead = ground(k.x + Math.sin(k.heading), k.z + Math.cos(k.heading));
        r.group.position.set(k.x, y + 0.06 + k.y, k.z); tags[i]?.position.set(k.x, y + 4.9 + k.y, k.z);
        near(i, i === follow || Math.hypot(k.x - camera.position.x, k.z - camera.position.z) < 34); (r.shadow.material as THREE.MeshBasicMaterial).opacity = r.shadow.userData.on && close[i] ? 0.16 : 0.32; r.shadow.position.y = 0.06 - k.y; r.shadow.scale.setScalar(1).multiply(new THREE.Vector3(...SHADE[k.vehicle], 1)).multiplyScalar(1 / (1 + k.y * 0.25));
        r.group.rotation.set(-Math.atan(ahead - y) - (k.y > 0 ? clampTilt(k.vy * 0.03) : 0), k.heading, 0, "YXZ");
        // figure en l'air : un tour complet sur soi-même
        flip[i] = k.trick ? Math.min(Math.PI * 2, flip[i] + dt * 11) : 0;
        const b = bubbles[i]; b.visible = k.shield > 0 && (k.shield > 1.5 || Math.sin(now * 0.02) > 0); if (b.visible) { b.position.set(k.x, y + 1.4 + k.y, k.z); b.scale.setScalar(1 + Math.sin(now * 0.006) * 0.03); }
        const shake = (k.grass ? 0.06 : 0.018) * Math.min(1, Math.abs(k.speed) / 10);
        r.body.position.y = Math.sin(now * 0.045 + i) * shake;
        r.body.rotation.y = k.spin > 0 ? (1 - k.spin / 0.9) * Math.PI * 4 : flip[i];
        r.body.rotation.z += ((k.drift ? -k.drift * 0.13 : k.steer * Math.min(1, k.speed / 20) * 0.07) - r.body.rotation.z) * Math.min(1, dt * 9);
        r.front.forEach((f) => (f.rotation.y = -k.steer * 0.42));
        r.wheels.forEach((w) => (w.mesh.rotation.x += (k.speed * dt) / w.r));
        stride[i] += k.speed * dt * 0.62; gallop(r, stride[i], Math.min(1, Math.abs(k.speed) / 9), k.steer);
        wag(r, race.time, Math.min(1, Math.abs(k.speed) / 25), k.boost > 0);
        r.flames.forEach((f, j) => { f.visible = k.boost > 0; f.scale.setScalar(0.8 + Math.sin(now * 0.06 + j) * 0.25); });
        r.sparks.forEach((s) => { s.visible = !!k.drift && k.charge > 0.25; (s.material as THREE.MeshBasicMaterial).color.setHex(k.charge > CHARGE[1] ? 0xff7a1a : k.charge > CHARGE[0] ? 0x4db8ff : 0xfff6c8); s.rotation.y = now * 0.03; s.scale.setScalar(0.6 + Math.random() * 0.8); });
        // --- particules : seulement près de l'engin suivi
        const me = race.karts[follow]; if (Math.hypot(k.x - me.x, k.z - me.z) > 70) { flew[i] = k.y; return; }
        const sx = Math.sin(k.heading), sz = Math.cos(k.heading), v = Math.abs(k.speed), bx = k.x - sx * 1.6, bz = k.z - sz * 1.6, chance = (perSecond: number) => Math.random() < dt * perSecond, w = Math.random() < 0.5 ? -0.9 : 0.9, gx = bx - sz * w, gz = bz + sx * w;
        if (k.y < 0.1 && v > 5) {
          if (inWater(k.at) && theme !== "school") { if (chance(70)) spray(3, gx, y + 0.2, gz, sx * v * 0.3, sz * v * 0.3, 0xd8f1ff, "drop", { up: 3.6, wide: 5, size: 0.16, pull: 11, floor: y }); if (chance(16)) spray(1, gx, y + 0.3, gz, 0, 0, 0xeaf8ff, "cloud", { up: 1.4, size: 0.9, grow: 2.2, a: 0.4 }); }
          else if (k.mud) { if (chance(60)) spray(3, gx, y + 0.1, gz, sx * v * 0.2, sz * v * 0.2, MUD, "drop", { up: 3.4, wide: 4, size: 0.17, pull: 11, floor: y + 0.03 }); }
          else if (k.grass) { if (chance(34)) spray(2, gx, y + 0.1, gz, sx * v * 0.25, sz * v * 0.25, TURF, snow ? "drop" : "leaf", { up: 3, wide: 3, size: 0.14, pull: 9, life: 0.7, floor: y }); if (chance(12)) spray(1, gx, y + 0.3, gz, sx * v * 0.2, sz * v * 0.2, DUST, "cloud", { size: 0.8, grow: 2, a: 0.35 }); }
          else if (!school || k.drift) { if (chance(k.drift ? 34 : v * 0.55)) spray(1, gx, y + 0.25, gz, sx * v * 0.22, sz * v * 0.22, DUST, "cloud", { up: 0.9, size: k.drift ? 0.9 : 0.55, grow: k.drift ? 2.6 : 2, life: k.drift ? 1 : 0.8, a: k.drift ? 0.5 : 0.26 }); }
        }
        if (k.drift && k.y < 0.1 && k.charge > 0.25 && chance(40)) spray(1, gx, y + 0.15, gz, sx * v * 0.5, sz * v * 0.5, k.charge > CHARGE[1] ? 0xff7a1a : k.charge > CHARGE[0] ? 0x4db8ff : 0xffe9a0, "fire", { up: 3, wide: 5, size: 0.24, pull: 10, life: 0.4, floor: y + 0.05 });
        if (k.boost > 0 && chance(55)) spray(1, k.x - sx * 2.6, y + 0.9 + k.y, k.z - sz * 2.6, sx * v * 0.45, sz * v * 0.45, Math.random() < 0.5 ? 0xff7a1a : 0xffc53b, "fire", { up: 0.6, wide: 1.6, size: 0.5, life: 0.35 });
        if (PIPE[k.vehicle] && chance(k.speed < 8 ? 9 : 5)) { const [px, py, pz] = PIPE[k.vehicle]!; spray(1, k.x + sx * pz - sz * px, y + py + k.y, k.z + sz * pz + sx * px, sx * v * 0.6, sz * v * 0.6, 0x55585e, "cloud", { up: 1.8, wide: 0.4, size: 0.3, grow: 1.1, life: 0.8, a: 0.3 }); }
        if (flew[i] > 0.4 && k.y < 0.1) spray(14, k.x, y + 0.2, k.z, sx * v * 0.3, sz * v * 0.3, DUST, "cloud", { up: 1, wide: 7, size: 0.8, grow: 2.4, a: 0.45 });
        flew[i] = Math.max(k.y, k.y < 0.1 ? 0 : flew[i]);
      });
      race.crates.forEach((c, i) => {
        const s = race.track.samples[c.at], x = s.x - Math.cos(s.heading) * c.side, z = s.z + Math.sin(s.heading) * c.side;
        if (c.gone > 0 && !gone[i] && Math.hypot(x - camera.position.x, z - camera.position.z) < 50) for (const color of [0x9b6bff, 0xffd23b, 0xffffff]) spray(5, x, ground(x, z) + 1.4, z, 0, 0, color, "fire", { up: 3, wide: 9, size: 0.3, pull: 8, life: 0.6 });
        gone[i] = c.gone > 0;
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
      // dans l'air : feuilles qui tombent en forêt, pollen à la ferme
      if (theme === "forest" || theme === "farm") if (Math.random() < dt * (theme === "forest" ? 9 : 6)) { const a = heading + (Math.random() - 0.5) * 1.8, d = 8 + Math.random() * 30, x = k.x + Math.sin(a) * d, z = k.z + Math.cos(a) * d, y = ground(x, z); if (theme === "forest") bits.add({ x, z, y: y + 5 + Math.random() * 5, vy: -1.1, vx: 0.6, color: [0xc98a2c, 0xa8b03a, 0xb5622a][Math.floor(Math.random() * 3)], look: "leaf", size: 0.3, life: 6, floor: y + 0.05 }); else bits.add({ x, z, y: y + 1 + Math.random() * 4, vx: 0.8, vy: 0.2, color: 0xfff3c4, look: "drop", size: 0.07, life: 4, a: 0.8 }); }
      bits.update(dt, canvas.height, camera.fov);
      // l'ombre suit l'engin, calée sur sa grille pour ne pas trembler
      if (sun.castShadow) {
        const r = sun.shadow.camera.right, cell = (r * 2) / sun.shadow.mapSize.x, d = place.sky.sun; aim.set(k.x + Math.sin(heading) * r * 0.72, ground(k.x, k.z), k.z + Math.cos(heading) * r * 0.72);
        side.crossVectors(up, d).normalize(); over.crossVectors(d, side); const a = aim.dot(side), b = aim.dot(over); aim.addScaledVector(side, Math.round(a / cell) * cell - a).addScaledVector(over, Math.round(b / cell) * cell - b);
        sun.target.position.copy(aim); sun.position.copy(aim).addScaledVector(d, 150);
      }
      // le miroir : l'eau la plus proche devant la caméra ; le reflet s'installe et s'efface en douceur
      if (LEVELS[rank].mirror) {
        let best: Pool | null = null, near = 65; camera.getWorldDirection(far);
        for (const p of pools) { if (p.r > 1000) { best = p; break; } side.copy(p.at).sub(camera.position); const d = side.length() - p.r; if (d < near && side.dot(far) > -p.r) { near = d; best = p; } }
        if (best !== pool) { fade -= dt * 5; if (fade <= 0) { pool = best; fade = 0; } } else fade = Math.min(1, fade + dt * 4);
      }
      const inside = school && k.at / n > 0.33 && k.at / n < 0.745; mist += ((inside ? 0 : 1) - mist) * Math.min(1, dt * 2.5);
      post.render(scene, camera, { karts: rigs.map((r) => r.group), pool, fade: Math.max(0, fade), shut: calm ? 0 : Math.min(1, 1 / 80 / dt), mist });
      if (true_) race.karts.forEach((k, i) => { [k.x, k.z, k.heading] = true_[i]; });
    },
    dispose() { watch.disconnect(); scene.traverse((o) => { const x = o as THREE.Mesh; x.geometry?.dispose(); }); bits.dispose(); mats.marks.map?.dispose(); for (const r of rigs) r.panel?.texture.dispose(); post.dispose(); place.dispose(); gl.dispose(); },
  };
}
