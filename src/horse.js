import * as T from 'three';

const { sin, cos, atan2, hypot, acos, sqrt, max, PI } = Math;
const { lerp, clamp, smoothstep } = T.MathUtils;
const tau = PI * 2;
const angle = (v) => atan2(v.z, -v.y);
const length = (v) => hypot(v.z, v.y);
// A smooth limit avoids a velocity discontinuity as a joint approaches full extension.
function softMax(a, b, width) {
  const t = max(0, width - Math.abs(a - b)) / width;
  return max(a, b) + t * t * width * 0.25;
}
const safeAcos = (v) => acos(clamp(v, -1, 1));

// Time of hoof strike in fractions of a cycle. Left front, right front, left hind, right hind.
const gaits = [
  { period: 4.2, stride: 0, duty: 1, lift: 0, beats: [0, 0, 0, 0] },
  { period: 1.12, stride: 1.29, duty: 0.595, lift: 0.129, beats: [0.25, 0.75, 0, 0.5] },
  { period: 0.74, stride: 2.08, duty: 0.395, lift: 0.24, beats: [0, 0.5, 0.5, 0] },
  { period: 0.61, stride: 3.72, duty: 0.225, lift: 0.36, beats: [0.495, 0.334, 0.16, 0] },
];

function trajectory(leg, gait, phase) {
  const { front, sign, index } = leg;
  const { stride, duty, lift, beats } = gaits[gait];
  const u = (phase + 1 - beats[index]) % 1;
  const swing = clamp((u - duty) / (1 - duty || 1), 0, 1);
  // Periodic cubic, with continuous longitudinal velocity at landing and breakover.
  const s = swing * swing * (3 - 2 * swing);
  const z = stride * (duty / 2 - u + s);
  const arch = sin(PI * swing);
  const flex = arch ** 1.55 * (1 + 0.38 * cos(PI * swing));
  const high = arch ** 1.4 * (1 + 0.26 * cos(PI * swing));
  return {
    z:
      z +
      (stride
        ? (front ? 0.015 : -0.005) + (gait === 3 ? 0.082 * sign : 0)
        : sign * (front ? -0.078 : -0.076)),
    h: high * lift * (front ? 1 : 0.87),
    bend: flex * [0, 0.86, 1.23, 1.64][gait],
    toe: flex * [0, 0.56, 0.79, 1.04][gait],
    stance: u < duty,
  };
}

function makeLeg(skeleton, index) {
  const front = index < 2,
    sign = index % 2 === 0 ? 1 : -1;
  const id = sign === 1 ? 'L' : 'R';
  const nodes = [];
  for (
    let node = skeleton.getBoneByName((front ? 'frontUpr' : 'rearUpr') + id);
    node;
    node = node.children[0]
  )
    nodes.push(node);
  const offsets = nodes.map((n) => n.position.clone());
  // Bring the widely splayed rest rig into a natural, narrower stance.
  for (let j = 1; j < 6; j++)
    offsets[j].x -=
      sign *
      (front ? [0, 0.021, 0.032, 0.025, 0.011, 0.007] : [0, 0.045, 0.042, 0.047, 0.015, 0.012])[j];
  const lengths = offsets.map(length),
    start = offsets.map(angle);
  const pos = new T.Vector3();
  const contact = new T.Vector3();
  const leg = { nodes, front, sign, index, contact, onFloor: true };
  leg.pose = ({ z, h, bend, toe }, pitch) => {
    const [upper, lower, cannon, ankle, pastern, foot] = nodes;
    // Translate the shoulder girdle slightly with the stride.
    const follow = front ? 0.205 : 0.09;
    const reachBias = z * (front ? 0.045 : 0.017) - 0.2 * z * z;
    upper.position.z = offsets[0].z + z * follow;
    upper.position.y = offsets[0].y + reachBias;
    upper.getWorldPosition(pos);
    const footY = 0.0944 + h,
      footZ = (front ? 0.549 : -0.623) + z;
    let dz = footZ - pos.z;
    let down = pos.y - footY;
    // Roll the foot from the fetlock, accounting for the pastern in the target.
    for (const i of [4, 5]) {
      dz -= lengths[i] * sin(start[i] - toe);
      down -= lengths[i] * cos(start[i] - toe);
    }
    const [, A, B, C] = lengths;
    const reach = hypot(dz, down);
    const aim = atan2(dz, down);
    let a,
      b,
      c,
      scale = 1;
    if (front) {
      // Solve a folding carpus and shoulder as a two-link chain with variable lower length.
      const fold = bend;
      const lowerLen = sqrt(B * B + C * C + 2 * B * C * cos(fold));
      scale = softMax(1, reach / (A + lowerLen), 0.049);
      const r = reach / scale;
      a = aim - safeAcos((A * A + r * r - lowerLen * lowerLen) / (2 * A * r));
      b =
        aim +
        safeAcos((lowerLen * lowerLen + r * r - A * A) / (2 * lowerLen * r)) +
        atan2(C * sin(fold), B + C * cos(fold));
      c = b - fold;
    } else {
      // Solve stifle and hock in the opposite direction. The hock flexes on the upstroke.
      c = aim + 0.069 - 0.32 * bend;
      const v = dz - C * sin(c),
        w = down - C * cos(c),
        r = hypot(v, w);
      scale = softMax(1, r / (A + B), 0.064);
      a = atan2(v, w) + safeAcos((A * A + (r / scale) ** 2 - B * B) / ((2 * A * r) / scale));
      b = atan2(v, w) - safeAcos((B * B + (r / scale) ** 2 - A * A) / ((2 * B * r) / scale));
    }
    for (let i = 1; i <= 3; i++) {
      const k = !front && i === 3 ? 1 : scale;
      nodes[i].position.set(offsets[i].x, offsets[i].y * k, offsets[i].z * k);
    }
    const ra = start[1] - a,
      rb = start[2] - b,
      rc = start[3] - c;
    upper.rotation.x = ra - pitch;
    lower.rotation.x = rb - ra;
    cannon.rotation.x = rc - rb;
    ankle.rotation.x = toe - rc;
    pastern.rotation.x = 0;
    foot.rotation.x = 0;
    pastern.position.copy(offsets[4]);
    foot.position.copy(offsets[5]);
    foot.getWorldPosition(contact);
    contact.z += 0.018;
    contact.y = h;
  };
  return leg;
}

export function animateHorse(mesh, step) {
  const sk = mesh.skeleton;
  const bone = (name) => sk.getBoneByName(name);
  const legs = [0, 1, 2, 3].map((i) => makeLeg(sk, i));
  const neck = ['neck_01', 'neck_02', 'neck1', 'neck_04', 'neck2', 'neck_06'].map(bone);
  const tail = ['tail1', 'tail_03', 'tail2', 'tail3', 'tail_06', 'tail4', 'tail_08', 'tail_09'].map(
    bone,
  );
  const root = bone('root'),
    start = root.position.clone();
  let time = 0,
    phase = 0,
    travel = 0,
    turn = 0,
    turnSide = 1,
    petTime = -10;
  const weights = [1, 0, 0, 0];
  const targetWeights = weights.slice();
  let last = 0;
  const state = {
    legs,
    travel,
    velocity: 0,
    time,
    gait: 0,
    attention: 0,
    respond(side) {
      petTime = time;
      turnSide = side;
    },
    tick(dt) {
      time += dt;
      const selected = state.gait;
      if (selected !== last) {
        last = selected;
        targetWeights.fill(0);
        targetWeights[last] = 1;
      }
      let pace = 0,
        stride = 0;
      for (let i = 0; i < 4; i++) {
        weights[i] = lerp(weights[i], targetWeights[i], 1 - Math.exp(-dt * 10));
        pace += weights[i] / gaits[i].period;
        stride += weights[i] * gaits[i].stride;
      }
      phase = (phase + dt * pace) % 1;
      const [idle, walk, trot, gallop] = weights;
      const p = phase * tau;
      state.velocity = stride * pace;
      travel += state.velocity * dt;
      state.travel = travel;
      state.time = time;
      const breath = sin(time * 1.72);
      const bob =
        idle * (0.003 * breath - 0.007) +
        walk * (-0.037 + 0.014 * cos(2 * p + 0.2)) +
        trot * (-0.036 + 0.042 * cos(2 * p + 0.55)) +
        gallop * (-0.019 + 0.062 * cos(p + 0.98));
      const pitch =
        0.011 * walk * sin(2 * p) + 0.015 * trot * sin(2 * p) + 0.092 * gallop * sin(p - 1.35);
      root.position.copy(start);
      root.position.y += bob + pitch * 0.41;
      root.position.x += walk * 0.024 * sin(p) + idle * 0.006 * sin(time * 0.94);
      root.rotation.x = pitch;
      for (const leg of legs) {
        const pose = { z: 0, h: 0, bend: 0, toe: 0 };
        let contact = true;
        for (let i = 0; i < 4; i++) {
          if (weights[i] < 1e-5) continue;
          const a = trajectory(leg, i, phase);
          if (i === selected) contact = a.stance;
          for (const key in pose) pose[key] += a[key] * weights[i];
        }
        leg.pose(pose, pitch);
        if (!leg.onFloor && contact && selected && weights[selected] > 0.4) step(leg, selected);
        leg.onFloor = contact;
      }
      const since = time - petTime;
      const look = smoothstep(since, 0, 0.42) * (1 - smoothstep(since, 1.25, 2.8));
      state.attention = look;
      turn = lerp(turn, turnSide * look, 1 - Math.exp(-dt * 9));
      const restNod = 0.13 * Math.pow(0.5 + 0.5 * sin(time * 0.83 - 1.5), 5) + 0.017 * breath;
      const lean =
        idle * restNod +
        walk * (0.21 + 0.056 * sin(2 * p)) +
        trot * (0.15 + 0.027 * cos(2 * p)) +
        gallop * (0.34 + 0.095 * sin(p)) -
        0.047 * look;
      const yaw =
        0.36 * turn +
        idle * (0.045 * sin(0.87 * time) + 0.042 * sin(0.53 * time + 1.3)) +
        0.02 * sin(p) * walk;
      for (let j = 0; j < neck.length; j++) {
        const n = neck[j];
        n.rotation.x = lean * [0.39, 0.36, 0.25, 0.12, -0.08, -0.44][j];
        n.rotation.y = yaw * [0.05, 0.11, 0.19, 0.19, 0.24, 0.22][j];
        n.rotation.z = j === 5 ? -0.05 * turn : 0;
      }
      neck[5].rotation.x += -walk * 0.16 - trot * 0.09 - gallop * 0.27 + 0.083 * look * sin(7 * since);
      const lift = walk * 0.12 + trot * 0.27 + gallop * 0.52;
      const flick = Math.pow(0.5 + 0.5 * sin(time * 1.24 + 0.4), 7);
      for (let j = 0; j < tail.length; j++) {
        const joint = tail[j],
          lag = time - 0.11 * j;
        joint.rotation.x =
          (lift - 0.05) * [0.52, 0.19, 0.16, 0.14, 0.09, 0.04, 0.03, 0.03][j] +
          0.018 * sin(2 * lag) +
          (0.008 * walk + 0.021 * trot + 0.042 * gallop) * sin(2 * p - j * 0.65);
        joint.rotation.z =
          0.019 * sin(lag * 1.63) + 0.066 * flick * sin(lag * 5.9) + 0.012 * look * sin(lag * 7.2);
      }
      sk.bones[0].parent.updateMatrixWorld(true);
    },
  };
  state.tick(0);
  return state;
}
