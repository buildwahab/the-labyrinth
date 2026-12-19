// WebGPU mirror of the WebGL 2 atmosphere pass. Three's shadow depth
// attachment is compare-only on WebGPU and screen coordinates are top-left.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, clamp, cos, cross, dFdx, dFdy, dot, float, fract,
  getViewPosition, length, mat2, max, min, normalize, pow, sin,
  smoothstep, texture, uniform, uv, vec2, vec3, vec4
} from 'three/tsl';

export function buildPost(renderer, camera, sun, quality) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const depth = new THREE.DepthTexture(size.x, size.y);
  const target = new THREE.RenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
    depthTexture: depth,
  });
  const toShadow = uniform(new THREE.Matrix4());
  const sunDir = uniform(new THREE.Vector3());
  const radiance = uniform(new THREE.Color());
  const invProj = uniform(camera.projectionMatrixInverse);
  const spread = uniform(new THREE.Vector2());
  const aoSamples = [0,6,10,16][quality];
  const steps = [0,8,17,29][quality];
  // Build lazily once the first shadow map has been drawn.
  function createQuad() {
    const mat = new THREE.NodeMaterial();
    mat.depthTest = mat.depthWrite = false;
    mat.fragmentNode = Fn(() => {
      const st = uv();
      const surface = coords => getViewPosition(coords, texture(depth,coords).level(0), invProj);
      const p = surface(st).toVar();
      const n = normalize(cross(dFdx(p), dFdy(p))).toVar();
      const rnd = fract(fract(dot(st.mul(uniform(size)), vec2(.06711056,.00583715))).mul(52.982)).toVar();
      const radius = clamp(float(.55).div(max(p.z.negate(),.1)).div(invProj[1][1]),.008,.16);
      const angle = rnd.mul(6.283185);
      const dir = vec2(cos(angle),sin(angle)).toVar();
      const occ = float(0).toVar();
      const bounce = vec3(0).toVar();
      // Match the GL distance cutoff and skip all taps on sky and distant walls.
      If(p.z.greaterThan(-48.),()=>{
        Loop(aoSamples, ({i})=>{
          const r = float(i).add(.8).div(aoSamples);
          const coords = st.add(dir.mul(r).mul(r.mul(.65).add(.35)).mul(radius).mul(spread)).clamp(0,1);
          const delta = surface(coords).sub(p).toVar();
          const len2 = max(dot(delta,delta),.00001);
          const facing = max(dot(delta,n).div(len2.sqrt()).sub(.065),0.);
          const projected = facing.mul(max(len2.mul(.54).oneMinus(),0.));
          occ.addAssign(projected);
          if (quality >= 2) {
            const irradiance = min(texture(target.texture, coords).level(2).rgb, vec3(.85));
            bounce.addAssign(irradiance.mul(projected));
          }
          dir.assign(mat2(-.73737,.67549,-.67549,-.73737).mul(dir));
        });
      });
      const fade = smoothstep(36,48,p.z.negate()).oneMinus().toVar();
      const visibility = max(.25,occ.mul(fade).mul(2.19/aoSamples).oneMinus());
      const col = texture(target.texture,st).rgb.mul(visibility).toVar();

      if (quality >= 2) col.addAssign(bounce.mul(fade).mul(.22/aoSamples));
      const soft = texture(target.texture, st).level(1.2).rgb;
      col.addAssign(clamp(col.sub(soft),col.mul(-.40),col.mul(.4)).mul(.19));
      if (sun.shadow.map?.depthTexture) {
        If(radiance.g.greaterThan(0),()=>{
          const view = normalize(p);
          const len = min(length(p),48.);
          const stepV = toShadow.mul(vec4(view.mul(len.div(steps)),0.)).xyz;
          const s = toShadow[3].xyz.add(stepV.mul(rnd)).toVar();
          const lit = float(0).toVar();
          Loop(steps,()=>{
            const z = s.z.mul(2).sub(1);
            const projected = vec2(s.x,s.y.oneMinus());
            lit.addAssign(texture(sun.shadow.map.depthTexture,projected).compare(z));
            s.addAssign(stepV);
          });
          const phase = pow(max(dot(view,sunDir),0.),6).add(.032);
          col.addAssign(radiance.mul(phase).mul(lit).mul(min(len,38.)).mul(.00095/steps));
        });
      }
      const glare = texture(target.texture,st).level(3).rgb.add(texture(target.texture,st).level(5).rgb);
      col.addAssign(max(glare.sub(1.16),0.).mul(.048));
      const edge = st.sub(.5);
      col.mulAssign(float(1.03).sub(dot(edge,edge).mul(.49)));
      return vec4(col,1.);
    })();
    return new THREE.QuadMesh(mat);
  }
  let quad;
  return {
    resize(w,h) {
      size.set(w,h);
      target.setSize(w,h);
    },
    render(scene) {
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      quad ??= createQuad();
      toShadow.value.multiplyMatrices(sun.shadow.matrix,camera.matrixWorld);
      sunDir.value.copy(sun.position).sub(sun.target.position).transformDirection(camera.matrixWorldInverse);
      const lowAir = 1 - THREE.MathUtils.smoothstep(camera.position.y,75,170);
      radiance.value.copy(sun.color).multiplyScalar(sun.intensity * lowAir);
      spread.value.set(size.y/size.x,1);
      quad.render(renderer);
    },
    dispose() {
      quad?.material.dispose();
      target.dispose();
    }
  };
}
