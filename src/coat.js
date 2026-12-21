import * as T from 'three';

// The packed mesh stores rest positions in [-1,1], centered on its bounding box.
const rest = `
  vec3 rest = position*1.199761+vec3(.000049,1.038125,-.00008);
  float side = sign(rest.x);
  float ear = smoothstep(1.965,2.065,rest.y)*smoothstep(.8,.88,rest.z);
  float twitch = sin(uTime*5.5+side*1.2)*pow(.5+.5*cos(uTime*1.61+side*1.18),12.);
  transformed.z += ear*(.048*twitch+.021*uLook);
  transformed.x += side*ear*(.011*twitch-.012*uLook);
  float ribs = (1.-smoothstep(.03,.38,abs(rest.z+.075))) * (1.-smoothstep(.04,.33,abs(rest.y-1.16)));
  transformed.x += ribs*side*.006*sin(uTime*1.72);
`;

const pigment = `
  #include <map_fragment>
  vec3 p = vRest;
  float lightness = dot(diffuseColor.rgb, vec3(.26,.62,.12));
  float eye = 1.-smoothstep(.55,1.,length((vec3(abs(p.x),p.yz)-vec3(.107,1.822,.975))/vec3(.037,.022,.039)));
  float muzzle = smoothstep(1.004,1.148,p.z)*(1.-smoothstep(1.65,1.725,p.y));
  float hoof = 1.-smoothstep(.071,.096,p.y);
  float pigment = (1.-hoof)*(1.-eye)*(1.-muzzle*.98);
  float tail = smoothstep(.735,.815,-p.z+.18*smoothstep(1.45,1.58,p.y));
  float crest = p.y - 1.389 - min(p.z*.735,.545);
  float mane = smoothstep(-.127,.023,crest)*smoothstep(.025,.19,p.z)*(1.-smoothstep(.72,.88,p.z));
  float locks = max(tail,mane);
  float life = pow(max(lightness,.001),.70);
  vec3 sorrel = mix(vec3(.46,.164,.079),vec3(.25,.070,.030),locks)*life;
  vec3 bay = mix(vec3(.243,.077,.037),vec3(.032,.025,.024),max(locks,1.-smoothstep(.32,.79,p.y)))*life;
  vec3 black = vec3(.06,.056,.059)*life;
  vec3 original = diffuseColor.rgb * vec3(.99,.99,1.);
  diffuseColor.rgb = mix(original,original*uCoat.x+sorrel*uCoat.y+bay*uCoat.z+black*uCoat.w,pigment);
  diffuseColor.rgb *= mix(1.,.69,1.-smoothstep(.085,.34,p.y));
`;

export function coat(mesh) {
  const m = mesh.material;
  m.metalness = 0;
  m.roughness = 0.92;
  m.normalScale.set(0.77, 0.77);
  m.vertexColors = true;
  m.map.anisotropy = 4;
  const u = { uTime: { value: 0 }, uLook: { value: 0 }, uCoat: { value: new T.Vector4(1, 0, 0, 0) } };
  const target = new T.Vector4(1, 0, 0, 0);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader =
      'uniform float uTime,uLook;varying vec3 vRest;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' + rest + '\nvRest=rest;',
      );
    s.fragmentShader =
      'uniform vec4 uCoat;varying vec3 vRest;\n' +
      s.fragmentShader
        .replace('#include <map_fragment>', pigment)
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
      roughnessFactor=mix(clamp(roughnessFactor,.46,.83),.2,eye);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Cool skylight at grazing angles and a warm, fine hair rim.
      float edge=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
      vec3 worldN=inverseTransformDirection(normal,viewMatrix);
      outgoingLight+=edge*(.024*vec3(.83,.90,1.)+vec3(.26,.141,.058)*max(0.,dot(worldN,normalize(vec3(-.49,.56,1.))))) * vColor.rgb;
      vec2 glint = vec2(abs(p.x)-.112,p.y-1.828);
      outgoingLight+=eye*(.058*vec3(.75,.89,1.)*smoothstep(1.817,1.832,p.y)+1.34*exp(-dot(glint,glint)*175000.)*smoothstep(.96,.98,p.z));
      #include <opaque_fragment>`,
        );
  };
  // Use the same silhouette for the depth pass.
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader =
      'uniform float uTime,uLook;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + rest);
  };
  mesh.customDepthMaterial = depth;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return (dt, state, id) => {
    target.set(0, 0, 0, 0).setComponent(id, 1);
    u.uCoat.value.lerp(target, 1 - Math.exp(-dt * 11));
    u.uTime.value = state.time;
    u.uLook.value = state.attention;
    return u.uCoat.value.getComponent(id) < 0.99999;
  };
}
