import * as THREE from "three";
import type { SceneMarker } from "./types";

/** The synthetic room and the memory markers shown in it. */
export function createStudy() {
  const group = new THREE.Group();
  const geometry = new THREE.BufferGeometry(),
    positions: number[] = [],
    colors: number[] = [];
  // Deterministic architectural point study, never presented as recovered geometry.
  for (let i = 0; i < 14000; i++) {
    const a = ((i * 16807) % 2147483647) / 2147483647;
    const x = ((i * 73) % 997) / 997;
    const y = ((i * 131) % 991) / 991;
    let px = (x - 0.5) * 7,
      py = 0,
      pz = (y - 0.5) * 6;
    if (i % 3 === 0) {
      py = y * 3;
      pz = -3;
    } else if (i % 3 === 1) {
      px = -3.5;
      py = y * 3;
      pz = (x - 0.5) * 6;
    }
    positions.push(px, py, pz);
    colors.push(0.35 + a * 0.25, 0.31 + a * 0.2, 0.25 + a * 0.17);
  }
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.025,
    vertexColors: true,
    transparent: true,
    opacity: 0.7,
  });
  group.add(new THREE.Points(geometry, material));

  const markers = new THREE.Group();
  group.add(markers);
  const markerGeometry = new THREE.SphereGeometry(0.075, 12, 8);
  const markerMaterial = new THREE.MeshBasicMaterial({ color: 0xf2f2f0 });

  let selected = "";
  const showSelected = () => {
    for (const mesh of markers.children)
      mesh.scale.setScalar(mesh.userData.marker.id === selected ? 1.75 : 1);
  };

  return {
    group,
    select(id: string) {
      selected = id;
      showSelected();
    },
    setMarkers(items: SceneMarker[]) {
      markers.clear();
      for (const item of items) {
        const mesh = new THREE.Mesh(markerGeometry, markerMaterial);
        mesh.position.fromArray(item.position);
        mesh.userData.marker = item;
        markers.add(mesh);
      }
      showSelected();
    },
    markerAt(ray: THREE.Raycaster) {
      const hit = ray.intersectObjects(markers.children)[0];
      return hit?.object.userData.marker as SceneMarker | undefined;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      markerGeometry.dispose();
      markerMaterial.dispose();
    },
  };
}
