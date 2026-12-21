// Keep the barrel stable while allowing each shoulder and thigh to rotate.
// Fall off towards the belly, the centreline and the top of the back.
export function refine(doc) {
  const p = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const skin = doc.getRoot().listSkins()[0];
  const joints = skin.listJoints().map((n) => n.getName());
  const positions = p.getAttribute('POSITION').getArray();
  const ids = p.getAttribute('JOINTS_0').getArray();
  const weights = p.getAttribute('WEIGHTS_0').getArray();
  function smooth(lo, hi, x) {
    const u = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
    return u * u * (3 - 2 * u);
  }
  for (let k = 0; k < positions.length / 3; k++) {
    const x = Math.abs(positions[k * 3]),
      y = positions[k * 3 + 1],
      z = positions[k * 3 + 2];
    if (y < 0.736 || y > 1.56) continue;
    let sum = 0;
    const mix = new Map();
    for (let j = 4 * k; j < 4 * k + 4; j++) {
      const id = ids[j],
        name = joints[id],
        w = weights[j];
      const front = name.startsWith('front');
      let keep = 1;
      if (front || name.startsWith('rear')) {
        const local = front ? smooth(0.15, 0.368, z) : smooth(0.23, 0.506, -z);
        const width = smooth(0.027, 0.158, x);
        const high = front ? smooth(1.02, 1.38, y) : smooth(1.02, 1.45, y);
        const mask = (0.13 + 0.87 * local) * (0.12 + 0.88 * width) * (1 - 0.8 * high);
        keep = 1 - (1 - mask) * smooth(0.736, front ? 0.88 : 0.92, y);
      }
      if (w * keep > 0.00001) mix.set(id, (mix.get(id) || 0) + w * keep);
      sum += w * (1 - keep);
    }
    if (sum < 0.00001) continue;
    const base = joints.indexOf('root');
    mix.set(base, (mix.get(base) || 0) + sum);
    const list = [...mix].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = list.reduce((a, b) => a + b[1], 0);
    for (let j = 0; j < 4; j++) {
      ids[4 * k + j] = list[j]?.[0] ?? 0;
      weights[4 * k + j] = (list[j]?.[1] ?? 0) / total;
    }
  }
}
