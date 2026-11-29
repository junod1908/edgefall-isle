// Turns the voxel grid into one Three.js mesh: only faces that touch open air are emitted,
// with baked face shading and a shared pixel-art atlas. Rebuilding is cheap enough to do
// after every block the player breaks or places.
import * as THREE from '../vendor/three.module.min.js';
import { atlasTileUvs, createBlockAtlasTexture, tileForFace } from './blocks.js';

/**
 * The six cube faces, in atlas order: +X, -X, +Y, -Y, +Z, -Z. Corners wind counter-clockwise
 * seen from outside; uvs pair with them so textures stand upright on the sides.
 */
const FACES = [
  { normal: [1, 0, 0], shade: 0.8, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { normal: [-1, 0, 0], shade: 0.72, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { normal: [0, 1, 0], shade: 1.0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { normal: [0, -1, 0], shade: 0.52, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { normal: [0, 0, 1], shade: 0.9, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { normal: [0, 0, -1], shade: 0.66, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];
const FACE_UVS = [[0, 0], [1, 0], [1, 1], [0, 1]];

let sharedMaterial = null;
function terrainMaterial() {
  if (sharedMaterial === null) {
    sharedMaterial = new THREE.MeshBasicMaterial({
      map: createBlockAtlasTexture(),
      vertexColors: true,
      fog: true,
    });
  }
  return sharedMaterial;
}

/** A stable 0.94 to 1.06 tint so neighbouring blocks of one kind do not look stamped. */
function blockTint(x, y, z) {
  const hash = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return 0.94 + (hash - Math.floor(hash)) * 0.12;
}

/** Build the buffer for every exposed block face in the world. */
export function buildTerrainGeometry(world) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let y = 0; y < world.height; y += 1) {
    for (let z = 0; z < world.depth; z += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const blockId = world.getBlock(x, y, z);
        if (blockId === 0) continue;
        const tint = blockTint(x, y, z);
        for (let faceIndex = 0; faceIndex < FACES.length; faceIndex += 1) {
          const face = FACES[faceIndex];
          const nx = x + face.normal[0];
          const ny = y + face.normal[1];
          const nz = z + face.normal[2];
          if (world.isSolid(nx, ny, nz)) continue;

          const tile = atlasTileUvs(tileForFace(blockId, faceIndex));
          const vertexStart = positions.length / 3;
          for (let corner = 0; corner < 4; corner += 1) {
            const [cx, cy, cz] = face.corners[corner];
            positions.push(x + cx, y + cy, z + cz);
            normals.push(face.normal[0], face.normal[1], face.normal[2]);
            const [u, v] = FACE_UVS[corner];
            uvs.push(tile.u0 + (tile.u1 - tile.u0) * u, tile.v0 + (tile.v1 - tile.v0) * v);
            const light = face.shade * tint;
            colors.push(light, light, light);
          }
          indices.push(vertexStart, vertexStart + 1, vertexStart + 2);
          indices.push(vertexStart, vertexStart + 2, vertexStart + 3);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Create the island's mesh and add it to the scene. */
export function createTerrainMesh(world, scene) {
  const mesh = new THREE.Mesh(buildTerrainGeometry(world), terrainMaterial());
  mesh.name = 'Isle terrain';
  scene.add(mesh);
  return mesh;
}

/** Swap in freshly built geometry after the world changed, and free the old buffers. */
export function rebuildTerrainMesh(terrainMesh, world) {
  const previous = terrainMesh.geometry;
  terrainMesh.geometry = buildTerrainGeometry(world);
  previous.dispose();
}
