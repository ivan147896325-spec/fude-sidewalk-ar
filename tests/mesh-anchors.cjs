'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const anchors = JSON.parse(fs.readFileSync(path.join(root, 'assets/field-anchors.json')));
const glb = fs.readFileSync(path.join(root, anchors.asset));
const jsonLength = glb.readUInt32LE(12);
const model = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
const binaryOffset = 28 + jsonLength;
function vertex(source) {
  const node = model.nodes.find(n => n.name === source.node);
  assert.ok(node, `missing mesh node ${source.node}`);
  const accessorIndex = model.meshes[node.mesh].primitives[0].attributes.POSITION;
  assert.equal(accessorIndex, source.positionAccessor);
  const accessor = model.accessors[accessorIndex];
  assert.equal(accessor.componentType, 5126);
  assert.equal(accessor.type, 'VEC3');
  assert.ok(source.vertexIndex >= 0 && source.vertexIndex < accessor.count);
  const view = model.bufferViews[accessor.bufferView];
  const offset = binaryOffset + (view.byteOffset || 0) + (accessor.byteOffset || 0) + source.vertexIndex * (view.byteStride || 12);
  return [0, 4, 8].map(i => glb.readFloatLE(offset + i));
}
const length = v => Math.hypot(...v);
const subtract = (a, b) => a.map((v, i) => v - b[i]);
const near = (a, b, tolerance = 1e-7) => assert.ok(length(subtract(a, b)) < tolerance, `${a} != ${b}`);
assert.equal(crypto.createHash('sha256').update(glb).digest('hex'), anchors.assetSha256, 'model changed; re-extract anchor provenance');
for (const group of anchors.groups) {
  assert.equal(group.zone, '5');
  assert.equal(group.anchors.length, 2);
  for (const anchor of group.anchors) {
    // The paint controls must be on BOTH the model curb and the AC surface,
    // not an interpolated walking-path/station point inside the sidewalk.
    near(anchor.position, vertex(anchor.source));
    near(anchor.position, vertex(anchor.groundSource));
  }
  const [roadward, white] = group.anchors;
  assert.equal(roadward.id, 'roadward-corner');
  assert.equal(roadward.imageRole, 'lane-side');
  assert.equal(white.id, 'white-line-turn');
  assert.equal(white.imageRole, 'outside-white');
  assert.ok(roadward.position[0] < white.position[0]);
  const baseline = length(subtract(white.position, roadward.position));
  assert.ok(Math.abs(baseline - group.baselineMeters) < 1e-9);
  assert.ok(baseline > 2.54 && baseline < 2.56, 'do not restore the 3.08 m station-point pair');
  const source = group.roadDirectionSource;
  const [a, b] = source.vertexIndices.map(vertexIndex => vertex({...source, vertexIndex}));
  near(a, source.positions[0]); near(b, source.positions[1]);
  const v = subtract(b, a); v[1] = 0;
  near(v.map(x => x / length(v)), group.roadDirection);
  assert.ok(Math.abs(length(group.roadDirection) - 1) < 1e-9);
}
console.log('mesh anchors: exact original curb/AC vertices, fixed roles, 2.547 m baseline and road direction verified');
