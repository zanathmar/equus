// Bake diffuse occlusion by projecting the mesh onto a set of depth buffers.
export function bake(doc) {
  const p = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const pos = p.getAttribute('POSITION').getArray(),
    nor = p.getAttribute('NORMAL').getArray(),
    tri = p.getIndices().getArray();
  const count = pos.length / 3,
    size = 1024;
  const [x, y, z, exposed, area] = Array.from({ length: 5 }, () => new Float32Array(count));
  const depth = new Float32Array(size * size);
  const samples = 148;
  for (let k = 0; k < samples; k++) {
    const v = ((k + 0.5) * 2) / samples - 1,
      w = Math.sqrt(1 - v * v);
    const c = Math.cos(k * 2.39996323),
      s = Math.sin(k * 2.39996323);
    for (let j = 0; j < count; j++) {
      let a = pos[3 * j],
        b = pos[3 * j + 1] - 1,
        d = pos[3 * j + 2];
      x[j] = size * (0.5 + (a * c + d * s) * 0.3);
      y[j] = size * (0.5 + (v * (-a * s + d * c) + b * w) * 0.3);
      z[j] = (a * s - d * c) * w + b * v;
    }
    depth.fill(-10);
    for (let j = 0; j < tri.length; j += 3) {
      const i0 = tri[j],
        i1 = tri[j + 1],
        i2 = tri[j + 2];
      const x0 = x[i0],
        x1 = x[i1],
        x2 = x[i2],
        y0 = y[i0],
        y1 = y[i1],
        y2 = y[i2];
      const d1 = x1 - x0,
        d2 = x2 - x0,
        e1 = y1 - y0,
        e2 = y2 - y0,
        det = d1 * e2 - d2 * e1;
      if (Math.abs(det) < 0.001) continue;
      const l = Math.ceil(Math.min(x0, x1, x2)),
        r = Math.max(x0, x1, x2),
        b = Math.max(y0, y1, y2);
      for (let row = Math.ceil(Math.min(y0, y1, y2)); row <= b; row++)
        for (let col = l; col <= r; col++) {
          const a = ((col - x0) * e2 - (row - y0) * d2) / det;
          const b = ((row - y0) * d1 - (col - x0) * e1) / det;
          if (a < 0 || b < 0 || a + b > 1) continue;
          const idx = row * size + col;
          depth[idx] = Math.max(depth[idx], z[i0] * (1 - a - b) + z[i1] * a + z[i2] * b);
        }
    }
    for (let j = 0; j < count; j++) {
      const dot = (nor[3 * j] * s - nor[3 * j + 2] * c) * w + nor[3 * j + 1] * v;
      if (dot < 0.04) continue;
      const gap = depth[Math.round(y[j]) * size + Math.round(x[j])] - z[j];
      area[j] += dot;
      if (gap < 0.0035 / dot) exposed[j] += dot;
    }
  }
  const ao = new Uint8Array(count * 3);
  for (let j = 0; j < count; j++)
    ao.fill(Math.round(255 * (0.24 + (0.76 * exposed[j]) / area[j])), j * 3, j * 3 + 3);
  p.setAttribute(
    'COLOR_0',
    doc
      .createAccessor('Ambient occlusion')
      .setType('VEC3')
      .setNormalized(true)
      .setArray(ao)
      .setBuffer(doc.getRoot().listBuffers()[0]),
  );
}
