import type { RoomView } from "@/lib/mega-splinter/logic";
import { ANCHORS, CHARACTERS, OBSTACLES, TRACK, VIEW, type Character } from "@/lib/mega-splinter/track";

const ROOT = "/games/mega-splinter";

function load(path: string) {
  const img = new Image();
  img.src = `${ROOT}/${path}.png`;
  return img;
}

function ready(img: HTMLImageElement) {
  return img.complete && img.naturalWidth > 0;
}

const clips = {
  idle: { row: 0, frames: 4, fps: 5, loop: true },
  run: { row: 1, frames: 8, fps: 13, loop: true },
  jump: { row: 2, frames: 4, fps: 12, loop: false },
  fall: { row: 3, frames: 4, fps: 12, loop: false },
  grapple: { row: 4, frames: 6, fps: 12, loop: true },
};

type Pilot = RoomView["players"][number];
type Pose = keyof typeof clips;
export type PilotArt = { pose: Pose; since: number; facing: number };

export function poseFor(player: Pilot, time: number, previous?: PilotArt): PilotArt {
  let pose: Pose = "idle";
  if (player.hook !== null) pose = "grapple";
  else if (!player.grounded) pose = player.vy < 0 ? "jump" : "fall";
  else if (Math.abs(player.vx) > 25) pose = "run";

  return {
    pose,
    since: previous?.pose === pose ? previous.since : time,
    facing: Math.abs(player.vx) > 20 ? Math.sign(player.vx) : previous?.facing ?? player.facing,
  };
}

export function loadRaceArt() {
  const pilots = new Map<Character, HTMLImageElement>();
  for (const id of Object.keys(CHARACTERS) as Character[]) pilots.set(id, load(`pilots/${id}-sheet`));
  return {
    pilots, sky: load("track/sky"), distant: load("track/distant"),
    platform: load("track/platform"), left: load("track/platform-left"), right: load("track/platform-right"),
    crate: load("track/crate"), ring: load("track/grapple-ring"), chevrons: load("track/chevrons"),
    up: load("track/up-marker"), down: load("track/down-marker"),
  };
}

type RaceArt = ReturnType<typeof loadRaceArt>;

export function paintBackground(ctx: CanvasRenderingContext2D, art: RaceArt, camera: { x: number; y: number }) {
  ctx.fillStyle = "#10212d";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = Math.max(0, Math.min(1, (camera.x - TRACK.left) / (TRACK.right - TRACK.left)));
  const y = Math.max(0, Math.min(1, (camera.y - 100) / 550));
  for (const [layer, pan] of [[art.sky, 0.35], [art.distant, 0.9]] as const) {
    if (!ready(layer)) continue;
    const sourceWidth = 1312;
    const sourceHeight = 738;
    ctx.drawImage(layer, (layer.naturalWidth - sourceWidth) * (0.5 + (x - 0.5) * pan),
      (layer.naturalHeight - sourceHeight) * y, sourceWidth, sourceHeight, 0, 0, VIEW.width, VIEW.height);
  }
  ctx.fillStyle = "#0e192e44";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

export function paintTrack(ctx: CanvasRenderingContext2D, art: RaceArt) {
  for (const floor of [TRACK.upper, TRACK.lower]) {
    const tileWidth = 88;
    const capWidth = 22;
    const end = TRACK.right - capWidth;
    ctx.fillStyle = "#2c5061";
    ctx.fillRect(TRACK.left, floor, TRACK.right - TRACK.left, 22);
    if (ready(art.platform)) {
      for (let x = TRACK.left + capWidth; x < end; x += tileWidth) {
        const width = Math.min(tileWidth, end - x);
        ctx.drawImage(art.platform, 0, 0, art.platform.naturalWidth * width / tileWidth, art.platform.naturalHeight,
          x, floor, width, 22);
      }
    }
    if (ready(art.left)) ctx.drawImage(art.left, TRACK.left, floor, capWidth, 22);
    if (ready(art.right)) ctx.drawImage(art.right, end, floor, capWidth, 22);
    for (let x = 300; x < TRACK.right; x += 220) {
      ctx.save();
      ctx.translate(x, floor + 34);
      if (floor === TRACK.lower) ctx.scale(-1, 1);
      if (ready(art.chevrons)) ctx.drawImage(art.chevrons, -32, 0, 64, 27);
      else {
        ctx.fillStyle = "#83b4be";
        ctx.font = "bold 22px system-ui";
        ctx.fillText("→", -8, 20);
      }
      ctx.restore();
    }
  }

  ctx.save();
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = "#64d7d2";
  ctx.beginPath();
  for (const x of [TRACK.left, TRACK.right]) {
    ctx.moveTo(x, TRACK.upper);
    ctx.lineTo(x, TRACK.lower);
  }
  ctx.stroke();
  ctx.restore();

  for (const [marker, x, arrow] of [[art.up, TRACK.left - 46, "↑"], [art.down, TRACK.right + 8, "↓"]] as const) {
    if (ready(marker)) ctx.drawImage(marker, x, 470, 38, 38);
    else {
      ctx.fillStyle = "#83b4be";
      ctx.font = "bold 22px system-ui";
      ctx.fillText(arrow, x + 12, 497);
    }
  }

  for (const { x, y, width, height } of OBSTACLES) {
    if (ready(art.crate)) ctx.drawImage(art.crate, x, y - height, width, height);
    else {
      ctx.fillStyle = "#e99b5b";
      ctx.fillRect(x, y - height, width, height);
    }
  }
  for (const { x, y } of ANCHORS) {
    if (ready(art.ring)) ctx.drawImage(art.ring, x - 16, y - 16, 32, 32);
    else {
      ctx.strokeStyle = "#80ede0";
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
}

export function paintPilot(ctx: CanvasRenderingContext2D, art: RaceArt, player: Pilot, pose: PilotArt, time: number, x: number, y: number) {
  const color = player.character ? CHARACTERS[player.character].color : "#ffffff";
  const sheet = player.character && art.pilots.get(player.character);
  if (!sheet || !ready(sheet)) {
    ctx.fillStyle = color;
    ctx.fillRect(x - 9, y - 26, 18, 26);
    return;
  }
  const clip = clips[pose.pose];
  const elapsed = Math.floor((time - pose.since) * clip.fps / 1000);
  const frame = clip.loop ? elapsed % clip.frames : Math.min(elapsed, clip.frames - 1);
  const scale = 0.8;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pose.facing, 1);
  // Source frames are 64 px square with a shared sole baseline at y = 58.
  ctx.drawImage(sheet, frame * 64, clip.row * 64, 64, 64, -32 * scale, -58 * scale, 64 * scale, 64 * scale);
  ctx.restore();
}

export function prepareTrack(art: RaceArt) {
  const layer = document.createElement("canvas");
  layer.width = 2160;
  layer.height = 780;
  const surface = layer.getContext("2d");
  const tiles = [art.platform, art.left, art.right, art.crate, art.ring, art.chevrons, art.up, art.down];
  let loaded = -1;

  return (ctx: CanvasRenderingContext2D) => {
    if (!surface) {
      paintTrack(ctx, art);
      return;
    }
    const available = tiles.filter(ready).length;
    if (available !== loaded) {
      loaded = available;
      surface.clearRect(0, 0, layer.width, layer.height);
      paintTrack(surface, art);
    }
    ctx.drawImage(layer, 0, 0);
  };
}
