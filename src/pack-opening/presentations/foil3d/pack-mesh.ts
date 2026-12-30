import * as THREE from "three";
import { type Cut, PACK_HEIGHT, PACK_WIDTH } from "./cut";

function film(side: number) {
  const geometry = new THREE.PlaneGeometry(PACK_WIDTH, PACK_HEIGHT, 56, 112);
  const positions = geometry.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    const x = (positions.getX(i) * 2) / PACK_WIDTH;
    const y = (positions.getY(i) * 2) / PACK_HEIGHT;
    // 圧着部との境目で傾きが急変しないよう、両端を滑らかにつなぐ。
    const shoulder = 1 - THREE.MathUtils.smoothstep(Math.abs(y), 0.6, 0.84);
    const bulge = Math.sqrt(Math.max(0, 1 - x * x));
    const depth = shoulder * bulge * (0.063 - 0.006 * y * y);
    positions.setZ(i, side * (0.005 + depth));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function embossedFilm() {
  // 圧着部は横筋、印刷面は小さな点の型押し。縮小時はミップマップで筋のちらつきを抑える。
  const width = 512;
  const height = 840;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const seal = Math.abs((2 * y) / height - 1) > 0.84;
    const v = (y * Math.PI) / 4;
    for (let x = 0; x < width; x++) {
      const u = (x * Math.PI) / 4;
      const dx = seal ? 0 : 2 * Math.sin(u) * (1 + Math.cos(v));
      const dy = seal ? 42 * Math.sin(v) : 2 * Math.sin(v) * (1 + Math.cos(u));
      pixels.set([128 + dx, 128 + dy, 255, 255], (y * width + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const clipping = `
  float edge = 10.;
  for (int i=0; i<textureSize(cuts,0).x; ++i) {
    vec3 line=texelFetch(cuts,ivec2(i,0),0).xyz;
    float along=dot(sheet,vec2(line.y,-line.x));
    float noise=fract(sin(floor(along*290.)*37.1)*43758.5);
    float d=line.z-dot(sheet,line.xy)+.008*(noise-.5);
    if (fragmentPiece && i==textureSize(cuts,0).x-1) d=-d;
    if (d<0.) discard;
    edge=min(edge,d);
  }
`;

export function createPack(url?: string) {
  const art = url ? new THREE.TextureLoader().load(url) : null;
  if (art) art.colorSpace = THREE.SRGBColorSpace;
  const normalMap = embossedFilm();
  const front = film(1);
  const back = film(-1);
  // 最初の一行は袋の外側。切るたびに残す半平面を追加する。
  const cuts = {
    value: new THREE.DataTexture(
      new Float32Array([0, 1, 2, 0]),
      1,
      1,
      THREE.RGBAFormat,
      THREE.FloatType,
    ),
  };
  cuts.value.needsUpdate = true;
  function material(silver: boolean, piece: boolean) {
    const mat = new THREE.MeshPhysicalMaterial({
      map: silver ? null : art,
      normalMap,
      metalness: silver ? 0.95 : 0.28,
      roughness: 0.43,
      clearcoatRoughness: 0.32,
      envMapIntensity: silver ? 1 : 0.38,
      clearcoat: 0.4,
      iridescence: 0.52,
      side: THREE.DoubleSide,
      transparent: piece,
    });
    mat.customProgramCacheKey = () => "foil3d";
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.cuts = cuts;
      shader.uniforms.fragmentPiece = { value: piece };
      shader.vertexShader =
        "varying vec2 sheet;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nsheet=position.xy;",
        );
      shader.fragmentShader =
        `
        varying vec2 sheet;
        uniform highp sampler2D cuts;
        uniform bool fragmentPiece;
      ` +
        shader.fragmentShader.replace("#include <clipping_planes_fragment>", clipping).replace(
          "#include <opaque_fragment>",
          `
          #ifdef USE_MAP
            // 印刷の色を残し、傾きに合わせて縦長の面光源が映り込む。
            vec3 filmNormal = mix(normalize(vNormal), normal, .18);
            float stripe = filmNormal.x + filmNormal.y * .45 - .068;
            float gloss = .23 * exp(-stripe * stripe * 450.);
            gloss += .14 * smoothstep(.2, .55, abs(filmNormal.x));
            outgoingLight = mix(outgoingLight, diffuseColor.rgb, .55) + vec3(gloss);
          #endif
          if(edge<.009) outgoingLight=vec3(.98);
          #include <opaque_fragment>
        `,
        );
    };
    return mat;
  }
  const materials: THREE.MeshPhysicalMaterial[] = [];
  function pair(piece: boolean) {
    const group = new THREE.Group();
    const face = material(false, piece);
    const lining = material(true, piece);
    materials.push(face, lining);
    group.add(new THREE.Mesh(front, face), new THREE.Mesh(back, lining));
    return group;
  }
  const bag = pair(false);
  const scrap = pair(true);
  scrap.visible = false;
  return {
    bag,
    scrap,
    cut(history: Cut[]) {
      const data = new Float32Array(
        history.flatMap(({ normal, offset }) => [normal.x, normal.y, offset, 0]),
      );
      cuts.value.dispose();
      cuts.value = new THREE.DataTexture(
        data,
        history.length,
        1,
        THREE.RGBAFormat,
        THREE.FloatType,
      );
      cuts.value.needsUpdate = true;
    },
    fly({ direction, normal, offset }: Cut, t: number) {
      scrap.visible = t < 1;
      // 切り口を軸に、最初の約 300 ms は絵を正面に残してから裏返す。
      const spin = Math.max(0, (t - 0.47) / 0.53);
      const pivot = new THREE.Vector3(normal.x * offset, normal.y * offset, 0);
      scrap.quaternion.copy(bag.quaternion);
      scrap.rotateZ(t * (direction.x - direction.y) * 0.38);
      scrap.rotateOnAxis(new THREE.Vector3(direction.x, direction.y, 0), spin * spin * 4);
      scrap.position.set(
        t * (direction.x * 0.45 + normal.x * 0.65),
        t * (direction.y * 0.45 + normal.y * 0.65) - t * t * 0.72 - spin * spin * 1.2,
        t * 0.16,
      );
      scrap.position.add(pivot.clone().applyQuaternion(bag.quaternion));
      scrap.position.sub(pivot.applyQuaternion(scrap.quaternion));
      for (const mat of materials) if (mat.transparent) mat.opacity = 1 - t * t;
    },
    dispose() {
      front.dispose();
      back.dispose();
      for (const mat of materials) mat.dispose();
      cuts.value.dispose();
      normalMap.dispose();
      art?.dispose();
    },
  };
}
