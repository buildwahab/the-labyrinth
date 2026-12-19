import * as THREE from 'three';

// WebGL 2 linear HDR pass. Reconstruct view positions from the scene depth
// so the ambient occlusion and shaft march need no additional geometry draws.
export function buildPost(renderer, camera, sun, quality) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const depth = new THREE.DepthTexture(size.x, size.y);
  const target = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipMapLinearFilter,
    generateMipmaps: true,
    depthTexture: depth,
  });
  const uniforms = {
    tScene: { value: target.texture },
    tZ: { value: depth },
    tShadow: { value: null },
    invProj: { value: camera.projectionMatrixInverse },
    toShadow: { value: new THREE.Matrix4() },
    sunDir: { value: new THREE.Vector3() },
    radiance: { value: new THREE.Color() },
    resolution: { value: size }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    defines: {
      OCCLUSION_SAMPLES: [0,6,10,16][quality],
      MARCH_STEPS: [0,8,17,29][quality],
      COLOR_BLEED: quality >= 2 ? 1 : 0
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      #include <packing>
      varying vec2 vUv;
      uniform sampler2D tScene, tZ, tShadow;
      uniform mat4 invProj, toShadow;
      uniform vec3 sunDir, radiance;
      uniform vec2 resolution;

      float noise(vec2 p) {
        return fract(52.982 * fract(dot(p,vec2(.06711056,.00583715))));
      }

      vec3 surface(vec2 uv) {
        vec4 v = invProj * vec4(uv * 2.-1., textureLod(tZ, uv, 0.).r * 2.-1., 1.);
        return v.xyz / v.w;
      }

      float occlusion(vec3 p, vec3 n, float rnd, out vec3 bounce) {
        bounce = vec3(0.);
        if (p.z < -48.) return 1.;
        // Obscurance in a disk of radius ~1.1 m projected into texture UV.
        float radius = clamp(1.1 / (max(-p.z, .1) * 2. * invProj[1][1]), .008, .16);
        vec2 d = vec2(cos(rnd*6.2832), sin(rnd*6.2832));
        float occ = 0.;
        for (int i=0; i<OCCLUSION_SAMPLES; ++i) {
          float r = (float(i) + .8) / float(OCCLUSION_SAMPLES);
          // More samples at the centre for thin railings, roots and feet.
          vec2 offset = d * r * (.35 + .65*r) * radius * vec2(resolution.y/resolution.x, 1.);
          vec2 coords = clamp(vUv + offset, 0., 1.);
          vec3 delta = surface(coords) - p;
          float len2 = max(dot(delta, delta), .00001);
          float angle = max(dot(delta,n) * inversesqrt(len2) - .065, 0.);
          float projected = angle * max(1. - len2 * .54, 0.);
          occ += projected;
          #if COLOR_BLEED == 1
            // A low-frequency diffuse transfer between neighbouring surfaces.
            // Limit fireflies from the torch and emissive terminal screens.
            vec3 irradiance = min(textureLod(tScene, coords, 2.).rgb, vec3(.85));
            bounce += irradiance * projected;
          #endif
          d = mat2(-.73737, .67549, -.67549, -.73737) * d;
        }
        // Ease out in the last twelve metres so a moving wall never
        // crosses a hard boundary between shaded and unshaded geometry.
        float fade = 1. - smoothstep(36.,48.,-p.z);
        bounce *= fade * .22 / float(OCCLUSION_SAMPLES);
        return max(.25, 1. - fade * 2.19 * occ / float(OCCLUSION_SAMPLES));
      }

      vec3 shafts(vec3 p, float rnd) {
        vec3 view = normalize(p);
        float phase = .032 + pow(max(dot(view, sunDir),0.), 6.);
        float distanceToSurface = min(length(p), 48.);
        // Even a completely unobstructed shaft would add less than the
        // film grain here. Avoid shadow samples on hands and dark corridors.
        float energy = phase * min(distanceToSurface, 38.) * .00095;
        if(energy * radiance.g < .0008) return vec3(0.);
        vec3 start = toShadow[3].xyz;
        vec3 stepV = mat3(toShadow) * view * distanceToSurface / float(MARCH_STEPS);
        vec3 s = start + rnd * stepV;
        float lit = 0.;
        for(int i=0; i<MARCH_STEPS; ++i) {
          float lightDepth = unpackRGBAToDepth(textureLod(tShadow,s.xy,0.));
          lit += step(s.z, lightDepth);
          s += stepV;
        }
        return radiance * energy * (lit / float(MARCH_STEPS));
      }

      void main() {
        vec3 p = surface(vUv);
        vec3 n = normalize(cross(dFdx(p), dFdy(p)));
        float rnd = noise(gl_FragCoord.xy);
        vec3 col = texture2D(tScene, vUv).rgb;
        vec3 bounce;
        float visibility = occlusion(p,n,rnd,bounce);
        col = col * visibility + bounce;
        // Small clarity boost for worn concrete and the edges of foliage.
        vec3 soft = textureLod(tScene, vUv, 1.2).rgb;
        col += clamp(col - soft, -col*.40, col*.4) * .19;
        if (radiance.g > .0) col += shafts(p,rnd);
        vec3 glare = textureLod(tScene, vUv, 3.).rgb + textureLod(tScene, vUv, 5.).rgb;
        col += max(glare - 1.16, 0.) * .048;
        vec2 edge = vUv-.5;
        col *= 1.03 - dot(edge,edge) * .49;
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (rnd-.5)*.007;
      }
    `
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2), mat);
  quad.frustumCulled = false;
  const camera2D = new THREE.OrthographicCamera(-1,1,1,-1,0,2);
  return {
    resize(w,h) {
      size.set(w,h);
      target.setSize(w,h);
    },
    async warm(scene) {
      // Compile the linear scene pass, not a second set of display-space variants.
      renderer.setRenderTarget(target);
      try { await renderer.compileAsync(scene,camera); }
      finally { renderer.setRenderTarget(null); }
    },
    render(scene) {
      const reset = renderer.info.autoReset;
      if (reset) renderer.info.reset();
      renderer.info.autoReset = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      uniforms.tShadow.value = sun.shadow.map?.texture;
      uniforms.toShadow.value.multiplyMatrices(sun.shadow.matrix, camera.matrixWorld);
      uniforms.sunDir.value.copy(sun.position).sub(sun.target.position).transformDirection(camera.matrixWorldInverse);
      // Do not march through the empty upper atmosphere in the survey view.
      const lowAir = 1 - THREE.MathUtils.smoothstep(camera.position.y,75,170);
      uniforms.radiance.value.copy(sun.color).multiplyScalar(sun.intensity * lowAir);
      renderer.render(quad, camera2D);
      renderer.info.autoReset = reset;
    },
    dispose() {
      mat.dispose();
      quad.geometry.dispose();
      target.dispose();
    }
  };
}
