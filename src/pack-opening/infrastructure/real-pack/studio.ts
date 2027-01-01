import * as T from "three";

function studio(renderer: T.WebGLRenderer) {
  const room = new T.Scene();
  const box = new T.Mesh(
    new T.BoxGeometry(20, 20, 20),
    new T.MeshBasicMaterial({ side: T.BackSide, color: 0x393942 }),
  );
  room.add(box);
  const panel = new T.PlaneGeometry();
  const light = new T.MeshBasicMaterial({ color: new T.Color(4, 4, 4) });
  function add(x: number, y: number, z: number, w: number, h: number) {
    const plane = new T.Mesh(panel, light);
    plane.position.set(x, y, z);
    plane.scale.set(w, h, 1);
    plane.lookAt(0, 0, 0);
    room.add(plane);
  }
  add(0, 5, 4, 8, 2);
  add(-5, 0, 3, 1.8, 8);
  add(5, 0, 2, 1, 7);
  add(0, -5, 4, 7, 1);
  add(2, 1, 8, 1.2, 1);
  const generator = new T.PMREMGenerator(renderer);
  const env = generator.fromScene(room);
  generator.dispose();
  for (const r of [box.geometry, box.material, panel, light]) r.dispose();
  return env;
}

export function studioScene(renderer: T.WebGLRenderer) {
  const scene = new T.Scene();
  scene.background = new T.Color(0xffffff);
  const env = studio(renderer);
  scene.environment = env.texture;
  const key = new T.DirectionalLight(0xfff4e7, 1.65);
  key.position.set(-4, 5, 5);
  const fill = new T.DirectionalLight(0xd8eaff, 0.68);
  fill.position.set(5, 1, 3);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.8, 0.23),
    new T.ShaderMaterial({
      uniforms: { density: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p;
 void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float density; varying vec2 p;
 void main(){
 float d=dot(p,p);
 gl_FragColor=vec4(.05,.09,.17,density*(.17*exp(-22.*d)+.25*exp(-65.*d)));
 }`,
    }),
  );
  shadow.position.set(0, -0.869, -0.12);
  scene.add(key, fill, new T.AmbientLight(0xffffff, 0.25), shadow);
  return {
    scene,
    shadow,
    moveShadow(t: number) {
      shadow.position.y = -0.869 + 0.086 * t;
      shadow.scale.set(1 - 0.12 * t, 1 - 0.24 * t, 1);
      const density = shadow.material.uniforms.density;
      if (density) density.value = 1 - 0.32 * t;
    },
    dispose() {
      env.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
    },
  };
}
