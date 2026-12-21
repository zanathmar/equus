import * as T from 'three';

export const azimuth = 0.423;
export function stage(scene, renderer, images) {
  const [mountains, soil, grain] = images;
  // Limit panoramic parallax to the generated field of view.
  mountains.wrapS = T.ClampToEdgeWrapping;
  mountains.colorSpace = soil.colorSpace = T.SRGBColorSpace;
  for (const t of [soil, grain]) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { land: { value: mountains } },
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec3 ray;varying vec2 skyCoord;
    void main(){
      ray=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
      vec3 viewAxis=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
      float heading=atan(-viewAxis.z,-viewAxis.x)-${azimuth};
      float frame=min(.45,atan(1./projectionMatrix[0][0])*.96);
      skyCoord=vec2(.5+(.482-frame)*sin(heading)+position.x*frame,frame);
      gl_Position=vec4(position.xy,1.,1.);
    }`,
      fragmentShader: `uniform sampler2D land;
    varying vec3 ray;varying vec2 skyCoord;
    void main(){
      vec3 r=normalize(ray);
      float u=skyCoord.x;
      float v=.279+asin(r.y)*2.09;
      float skyV=v<.876?v:1.-.124*exp((.876-v)/.124);
      vec3 col=texture2D(land,vec2(u,max(.001,skyV)),.74).rgb;
      col=mix(col,vec3(.038,.083,.126),smoothstep(.94,1.48,v));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -20;
  scene.add(sky);

  const sun = new T.DirectionalLight(0xffcc8d, 3.6);
  sun.position.set(-3.6, 3.5, 6.8);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  Object.assign(sun.shadow.camera, {
    left: -3.2,
    right: 3.2,
    top: 2.9,
    bottom: -2.6,
    near: 0.1,
    far: 16,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00022;
  sun.shadow.normalBias = 0.007;
  sun.shadow.radius = 2.25;
  const skyLight = new T.HemisphereLight(0xfff8f5, 0xbd8e70, 1.29);
  const fill = new T.DirectionalLight(0xdae8ff, 1.04);
  fill.position.set(4, 5, -1);
  const edge = new T.DirectionalLight(0xffe2b9, 1.03);
  edge.position.set(-2, 2, -5);
  scene.add(sun, skyLight, fill, edge);

  const uniforms = {
    scroll: { value: 0 },
    feet: { value: Array.from({ length: 4 }, () => new T.Vector3()) },
    clock: { value: 0 },
  };
  const floorMat = new T.MeshStandardMaterial({
    map: soil,
    normalMap: grain,
    normalScale: new T.Vector2(1.22, 1.22),
    color: 0xb2ada3,
    roughness: 1,
    transparent: true,
    depthWrite: false,
  });
  floorMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader =
      'varying vec3 terrain; uniform float scroll;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      terrain=(modelMatrix*vec4(position,1.)).xyz;
      vMapUv=vNormalMapUv=vec2(terrain.x,-terrain.z-scroll)/3.75;
    `,
      );
    s.fragmentShader =
      'varying vec3 terrain; uniform vec3 feet[4];\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 p=terrain.xz;
      float shade=1.-.36*exp(-dot(p*vec2(2.,1.),p*vec2(2.,1.)));
      for(int i=0;i<4;i++){
        vec2 delta=(p-feet[i].xz)*vec2(1.,.84);
        float q=dot(delta,delta);
        shade*=(1.-exp(-feet[i].y*14.)*(.82*exp(-q*172.)+.18*exp(-q*18.)));
      }
      outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.28,.61,.11))),.18)*shade;
      float dst=length(p);
      float margin=smoothstep(1.,3.4,abs(p.x));
      outgoingLight*=mix(vec3(1.),vec3(.77,.62,.42),margin);
      // Extend the ground to cover the entire lower hemisphere, even at steep camera angles.
      float below=normalize(cameraPosition-terrain).y;
      diffuseColor.a=max(1.-smoothstep(2.1,7.8,dst),smoothstep(.079,.133,below));
      #include <opaque_fragment>
    `,
      );
  };
  const floor = new T.Mesh(new T.PlaneGeometry(290, 290), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.renderOrder = -8;
  scene.add(floor);
  meadow(scene, uniforms);
  const air = dust(scene, uniforms);
  return {
    step: air.step,
    update(state) {
      uniforms.scroll.value = state.travel % 60;
      uniforms.clock.value = state.time;
      state.legs.forEach((l, i) => uniforms.feet.value[i].copy(l.contact));
      air.update(state);
    },
  };
}

function meadow(scene, uniforms) {
  // Windblown clumps on either side of the track, with sparse short shoots at its edges.
  const rand = T.MathUtils.seededRandom;
  rand(812);
  const verts = [],
    attrs = [],
    colors = [],
    inds = [];
  for (let i = 0; i < 5200; i++) {
    const x = (rand() > 0.5 ? 1 : -1) * (0.81 + rand() * 5.5),
      z = (rand() - 0.5) * 15;
    const h = (0.055 + rand() ** 2 * 0.215) * T.MathUtils.smoothstep(Math.abs(x), 0.81, 2.38);
    const shade = 0.32 + rand() * 0.9;
    for (let j = 0; j < 10; j++) {
      const d = rand() * 6.283,
        l = (0.26 + rand() * 0.76) * h;
      const x0 = x + (rand() - 0.5) * 0.14,
        z0 = z + (rand() - 0.5) * 0.14;
      const k = verts.length / 3,
        lean = 0.85 * rand(),
        w = 0.001 + rand() * 0.005;
      const dx = Math.sin(d) * w,
        dz = Math.cos(d) * w;
      const lit = shade * (0.4 + rand() * 0.8);
      for (const [t, side] of [
        [0, -1],
        [0, 1],
        [0.6, -0.54],
        [0.6, 0.54],
        [1, 0],
      ]) {
        verts.push(
          x0 + dx * side + Math.cos(d) * l * lean * t,
          l * t - 0.018,
          dz * side + Math.sin(d) * l * lean * t - l * 0.36 * t * t,
        );
        attrs.push(z0, t);
        colors.push(lit * (0.089 + t * 0.69), lit * (0.042 + t * 0.324), lit * (0.016 + t * 0.079));
      }
      inds.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
    }
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geom.setAttribute('root', new T.Float32BufferAttribute(attrs, 2));
  geom.setAttribute('tint', new T.Float32BufferAttribute(colors, 3));
  geom.setIndex(inds);
  const field = new T.Mesh(
    geom,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
      depthWrite: true,
      vertexShader: `attribute vec2 root;attribute vec3 tint; uniform float scroll,clock;
      varying vec4 blade;
      void main(){
        vec3 p=position;
        p.z+=mod(root.x-scroll+7.5,15.)-7.5;
        p.z+=root.y*root.y*.025*sin(clock*1.9+p.x*3.+root.x);
        float d=length(p.xz);
        float dist=distance(cameraPosition,p);
        blade=vec4(tint,(1.-smoothstep(3.4,6.8,d))*smoothstep(1.65,3.95,dist));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `varying vec4 blade;
      void main(){
        if(blade.a<.025)discard;
        gl_FragColor=blade;
        #include <colorspace_fragment>
      }`,
    }),
  );
  field.renderOrder = -2;
  field.frustumCulled = false;
  scene.add(field);
}

function dust(scene, uniforms) {
  const n = 300,
    points = new Float32Array(3 * n),
    seed = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) seed[i * 4] = -100;
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.BufferAttribute(points, 3));
  geom.setAttribute('seed', new T.BufferAttribute(seed, 4));
  const fog = new T.Points(
    geom,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float clock,scroll; attribute vec4 seed;varying float opacity;
    void main(){
      float age=clock-seed.x;
      float travel=mod(scroll-seed.y+60.,60.);
      vec3 p=position+vec3(seed.z*age,.28*age-.1*age*age,-travel-seed.w*age);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp((.22+age)*560.*abs(seed.z+.53)/max(1.,-mv.z),1.,240.);
      opacity=.093*(1.-smoothstep(.02,1.05,age))*smoothstep(-.1,.08,age);
    }`,
      fragmentShader: `varying float opacity;
    void main(){
      float a=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(.84,.66,.45,a*a*opacity);
    }`,
    }),
  );
  fog.frustumCulled = false;
  fog.renderOrder = 2;
  scene.add(fog);
  let next = 0;
  return {
    update(state) {
      fog.visible = state.velocity > 0.1 || state.time - seed[((next + n - 1) % n) * 4] < 1.2;
    },
    step(leg, gait) {
      for (let i = 0; i < [0, 5, 10, 18][gait]; i++) {
        points.set(
          [
            leg.contact.x + (Math.random() - 0.5) * 0.12,
            0.028,
            leg.contact.z + (Math.random() - 0.5) * 0.14,
          ],
          3 * next,
        );
        seed.set(
          [
            uniforms.clock.value,
            uniforms.scroll.value,
            (Math.random() - 0.5) * 0.74,
            Math.random() * 0.72,
          ],
          4 * next,
        );
        next = (next + 1) % n;
      }
      geom.attributes.position.needsUpdate = geom.attributes.seed.needsUpdate = true;
    },
  };
}
