import * as THREE from "three";
import { cardHeight } from "../../domain/board-layout";
import { progress, scrapAt, scrapCount, slashAt } from "../../domain/staging/effects";

type Piece = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
type Hit = { point: THREE.Vector3; age: number; direction?: THREE.Vector3 };

export function createSlashLayer(scene: THREE.Scene, track: (mesh: Piece) => Piece) {
  const hits: Hit[] = [];
  const groups: Piece[][] = [];
  function makePieces() {
    const lens = new THREE.Shape();
    lens.moveTo(-0.5, 0);
    lens.quadraticCurveTo(0, 1, 0.5, 0);
    lens.quadraticCurveTo(0, -1, -0.5, 0);
    return Array.from({ length: scrapCount + 2 }, (_, i) => {
      const geometry = i < 2 ? new THREE.ShapeGeometry(lens) : new THREE.PlaneGeometry();
      const mesh = track(
        new THREE.Mesh(
          geometry,
          new THREE.MeshBasicMaterial({
            color: i % 2 ? 0xf3edca : 0xf08a24,
            transparent: true,
            toneMapped: false,
            depthTest: false,
            depthWrite: false,
          }),
        ),
      );
      mesh.name = i < 2 ? "斬り跡" : "紙片";
      mesh.renderOrder = 103 + i;
      scene.add(mesh);
      return mesh;
    });
  }
  function trim(count: number) {
    for (const group of groups.splice(count)) {
      for (const mesh of group) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  }
  function draw(hit: Hit, pieces: Piece[], camera: THREE.PerspectiveCamera, labels: string[]) {
    const { point, age, direction } = hit;
    const up = direction ?? new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const angle = Math.atan2(-up.z, up.x);
    const edge = Math.min(
      0.5 / Math.abs(Math.cos(angle)),
      cardHeight / 2 / Math.abs(Math.sin(angle)),
    );
    const slash = slashAt(age);
    if (slash) labels.push(`斬り跡:${progress("斬り跡", age)}`);
    labels.push(`紙片:${progress("紙片", age)}`);
    drawPieces(pieces, point, angle, edge, slash, age);
  }
  function drawPieces(
    pieces: Piece[],
    point: THREE.Vector3,
    angle: number,
    edge: number,
    slash: ReturnType<typeof slashAt>,
    age: number,
  ) {
    pieces.forEach((mesh, i) => {
      mesh.visible = false;
      mesh.position.set(point.x, 0.09, point.z);
      mesh.rotation.set(-Math.PI / 2, 0, angle);
      if (i < 2) {
        if (!slash) return;
        mesh.rotateZ(THREE.MathUtils.degToRad(35));
        mesh.translateX(slash.offset);
        mesh.scale.set(slash.length, slash.width * (1 - 0.48 * i), 1);
        mesh.material.opacity = slash.opacity;
      } else {
        const scrap = scrapAt(i - 2, age);
        if (!scrap) return;
        mesh.translateX(-edge);
        mesh.rotateZ(scrap.angle);
        mesh.translateX(scrap.distance);
        mesh.rotateZ(scrap.spin);
        mesh.scale.set(scrap.width, scrap.size, 1);
        mesh.material.opacity = scrap.opacity;
      }
      mesh.visible = true;
    });
  }
  return {
    start(hit: Hit) {
      hits.push(hit);
    },
    begin(dt: number, clear: boolean) {
      if (clear) hits.length = 0;
      for (const hit of hits) hit.age += dt;
    },
    update(camera: THREE.PerspectiveCamera, labels: string[]) {
      let count = 0;
      for (const hit of hits) {
        if (progress("紙片", hit.age) === undefined || !(camera.aspect > 0)) continue;
        hits[count] = hit;
        const pieces = groups[count] ?? makePieces();
        groups[count++] = pieces;
        draw(hit, pieces, camera, labels);
      }
      hits.length = count;
      if (groups.length > count) trim(count);
    },
    dispose() {
      trim(0);
    },
  };
}
