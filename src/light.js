import * as THREE from 'three';

// Art direction uses linear light units, with a sRGB color key at each phase.
const skyDay = new THREE.Color(0xe6f5ff).multiplyScalar(3.25);
const skyAmber = new THREE.Color(0xffb27f).multiplyScalar(2.4);
const skyNight = new THREE.Color(0x4f80a7).multiplyScalar(.51);
const sunDay = new THREE.Color(0xffe2ad);
const sunAmber = new THREE.Color(0xff9c42);
const sunNight = new THREE.Color(0xb4d5ff);
const airDay = new THREE.Color(0xa9c3ce);
const airAmber = new THREE.Color(0xc49478);
const airNight = new THREE.Color(0x365e78);
const diffuseDay = new THREE.Color(0xc6e3ff);
const diffuseAmber = new THREE.Color(0xe9d6cc);
const diffuseNight = new THREE.Color(0x92c8ee);

function reflector() {
  const size = 256;
  const pixel = new Uint8Array(size * size * 4);
  // Two LED lobes, Fresnel rings and an asymmetric reflector pattern.
  for (let i = 0; i < size * size; i++) {
    const x = 2 * (i % size) / size - 1;
    const y = 2 * Math.floor(i / size) / size - 1;
    const r = Math.hypot(x, y), a = Math.atan2(y, x);
    const core = Math.exp(-r*r*9);
    const ring = Math.exp(-((r - .61) ** 2) * 480);
    const caustic = .02 * (Math.sin(37*r+Math.cos(a*5)) + Math.cos(a*24)) * r;
    pixel.fill(255 * (.15 + core * .8 + ring * .095 + caustic), 4*i, 4*i+3);
    pixel[4*i+3] = 255;
  }
  const texture = new THREE.DataTexture(pixel, size, size);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export async function createLighting(renderer, scene, camera, quality, maze) {
  const accelerated = !!renderer.isWebGPURenderer;
  const baseNear = camera.near;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = quality ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
  const loader = new THREE.TextureLoader();
  const [clouds, env] = await Promise.all(['cirrus', 'daylight'].map(file =>
    loader.loadAsync('./assets/' + file + '.jpg')
  ));
  env.colorSpace = clouds.colorSpace = THREE.SRGBColorSpace;
  env.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = env;
  // Using a dome avoids a second high-res cubemap conversion at startup.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 56, 32),
    new THREE.MeshBasicMaterial({ map: clouds, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  sky.scale.setScalar(camera.far * .93);
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  // Blend the photographed sky into warm horizon light at dusk.
  // A rigid sphere keeps the clouds in their original angular proportions.
  const colors = new THREE.BufferAttribute(new Float32Array(
    sky.geometry.attributes.position.count * 3),3);
  const positions = sky.geometry.attributes.position;
  sky.geometry.setAttribute('color',colors);
  sky.material.vertexColors = true;
  const fog = scene.fog = new THREE.FogExp2(0xa9c3ce, .005);
  const sun = new THREE.DirectionalLight(0xffefd8, 5);
  const bounce = new THREE.HemisphereLight(0xc5dbed, 0xcaba92, 1);
  // Large sunlit wall opposite the sun acts as a secondary warm source.
  const returnLight = new THREE.DirectionalLight(0xffe6bf, .42);
  returnLight.position.set(-.97, .52, .37);
  sun.castShadow = true;
  const res = [1024, 1536, 2048, 4096][quality];
  sun.shadow.mapSize.set(res, res);
  const span = 55;
  Object.assign(sun.shadow.camera, {
    near: 1, far: 230, left: -span, right: span, top: span, bottom: -span
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .048;
  sun.shadow.bias = -.00013;
  sun.shadow.radius = 1.65;
  const torch = new THREE.SpotLight(0xffedcd, 0, 37, .54, .69, 1.64);
  torch.map = reflector();
  torch.castShadow = quality >= 2;
  torch.shadow.mapSize.set(512, 512);
  torch.shadow.bias = -.00035;
  torch.shadow.normalBias = .044;
  torch.shadow.camera.near = .1;
  torch.shadow.needsUpdate = true;
  scene.add(sky, bounce, returnLight, sun, sun.target, torch, torch.target);
  const dir = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const ray = new THREE.Vector3();
  const pitchAxis = new THREE.Vector3();
  const vertical = new THREE.Vector3();
  const disc = new THREE.Vector3(.8272, 0, -.562).normalize();
  // Keep sky and specular light maps aligned without resetting their UVs.
  const bearing = new THREE.Vector3();
  const tilt = new THREE.Quaternion();
  let lastDusk = NaN, lastAltitude = -1, lampAdaptation = 0;
  const lampTip = new THREE.Vector3(), sample = new THREE.Vector3();
  function lantern(enabled, time) {
    torch.shadow.autoUpdate = !!enabled;
    torch.target.position.copy(camera.position).addScaledVector(ray, 8);
    if (!enabled) {
      torch.position.copy(camera.position);
      torch.intensity = 0;
      return;
    }
    // The over-shoulder view uses the collision-tested lamp in the
    // avatar's hand. Its beam never originates behind the player's back.
    const mount=camera.userData.torchMount;
    if(mount){
      torch.position.copy(mount.origin);
      torch.target.position.copy(mount.origin).addScaledVector(mount.direction,8);
      torch.angle=.22+.32*(mount.reach??1);
      torch.intensity=122*(.005+.995*(mount.reach??1)**4);
      return;
    }
    // Project from just beyond the angled lamp and fingers. Sweep from the
    // eye to the lens against live wall poses, including moving shutters.
    // Retract and centre the emitter when braced against a surface.
    lampTip.set(.127, -.075, -.588).applyQuaternion(camera.quaternion);
    function free(k) {
      sample.copy(camera.position).addScaledVector(lampTip,k);
      if (camera.position.y > 0 && sample.y < .115) return false;
      return !maze?.clear || maze.clear(camera.position,sample,.115);
    }
    let reach = 1;
    if (!free(1)) {
      let lo = 0, hi = 1;
      for(let i=0; i<5; i++){
        const mid = (lo+hi)*.5;
        if(free(mid)) lo=mid;
        else hi=mid;
      }
      reach = lo;
    }
    torch.position.copy(camera.position).addScaledVector(lampTip,reach);
    // Reduce near-field flare and prevent a retracted lamp striking the
    // back of the grip. The projected lobe regains its full throw in open air.
    torch.angle = .22 + .32 * reach;
    const gain = .005 + .995 * reach**4;
    torch.intensity = 122 * gain * (1 + .009 * Math.sin(time*50));
  }
  const post = quality > 0 && !accelerated && renderer.extensions.has('EXT_color_buffer_float')
    ? (await import('./atmosphere.js')).buildPost(renderer, camera, sun, quality)
    : quality > 0 && renderer.backend?.isWebGPUBackend
      ? (await import('./atmosphereGPU.js')).buildPost(renderer,camera,sun,quality) : null;
  function update(dt, time, darkness, flashlight) {
    const dark = THREE.MathUtils.clamp(darkness, 0, 1);
    const evening = THREE.MathUtils.smoothstep(dark, .03, .62);
    const night = THREE.MathUtils.smoothstep(dark, .49, .845);
    const below = THREE.MathUtils.smoothstep(-camera.position.y, .4, 3);
    const daylight = (1 - night) * (1 - below);
    const x = camera.position.x - (maze?.center.x ?? 0);
    const z = camera.position.z - (maze?.center.z ?? 0);
    const meadow = maze?.radius ? 1 - THREE.MathUtils.smoothstep(
      Math.max(Math.abs(x),Math.abs(z)), maze.radius - 16, maze.radius + 6
    ) : 0;
    const high = THREE.MathUtils.smoothstep(camera.position.y, 18, 100);
    // Above the parapet the whole 1 km disk needs a single stable lighting
    // solution. Pull in the depth range so the rails and roof caps do not
    // compete for the same depth sample in oblique aerial views.
    const survey = THREE.MathUtils.smoothstep(camera.position.y, 78, 240);
    const near = THREE.MathUtils.lerp(baseNear, 6, survey);
    if (camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    const enclosed = (1 - meadow) * (1 - high);
    const dusk = evening * (1 - night);
    if (Math.abs(lastDusk - dusk) > .004 || Math.abs(lastAltitude - survey) > .01 || Number.isNaN(lastDusk)) {
      for (let i=0; i<colors.count; i++) {
        const h = THREE.MathUtils.smoothstep(positions.getY(i), .03, .88);
        // Neutral distant air below the horizon picks up the muted blue of
        // the high-altitude haze as the outside terrain fades into the sky.
        const low = survey * THREE.MathUtils.smoothstep(-positions.getY(i),.03,.91);
        colors.setXYZ(i,1 - .6*dusk*h - .51*low,1 - .31*dusk*h - .48*low,
          (1 + dusk*(.6*h - .21))*(1 - .45*low));
      }
      colors.needsUpdate = true;
      lastDusk = dusk;
      lastAltitude = survey;
    }
    sky.position.copy(camera.position);
    sky.material.color.copy(skyDay).lerp(skyAmber, evening).lerp(skyNight, night);
    sky.material.color.multiplyScalar(1 - .98 * below);
    sun.color.copy(sunDay).lerp(sunAmber, evening).lerp(sunNight, night);
    sun.intensity = (6.25 - .93*meadow - evening * 1.27) * daylight + 1.04 * night * (1 - below);
    bounce.color.copy(diffuseDay).lerp(diffuseAmber, evening).lerp(diffuseNight, night);
    bounce.groundColor.set(0xe0d89e).lerp(airAmber, .35*dusk).lerp(airNight, night);
    // A broad, cooler fill and subtly raised exposure preserve detail in shade.
    bounce.intensity = (1.5 + .48 * meadow - .61 * evening) * daylight + (.68+.09*enclosed) * night * (1 - below) + .15 * below;
    returnLight.color.set(0xffe4b6).lerp(sunAmber, evening*.55).lerp(sunNight, night);
    returnLight.intensity = (.78 - .11 * enclosed) * daylight + .126 * night * (1-below);
    scene.environmentIntensity = (.88 + .08*meadow - .52 * evening) * daylight + .094 * night * (1 - below) + .076 * below;
    // Let the eye recover more slowly than it contracts on a torch flash.
    lampAdaptation = THREE.MathUtils.damp(lampAdaptation,flashlight?1:0,flashlight?7:3,dt);
    renderer.toneMappingExposure = 1.096 + .087 * enclosed + .105 * evening + (.108-.066*lampAdaptation)*night - .073*below;
    fog.color.copy(airDay).lerp(airAmber, evening).lerp(airNight, night).multiplyScalar(1 - .94 * below);
    // The 330 m service run still shows the silhouette of its closing wall.
    // Preserve the darker blue night adaptation in shorter passages.
    const density = .00304 - .00024 * meadow + .00045 * dusk + .00164 * night;
    const aerialHaze = .00052 / Math.max(1, camera.position.y / 540);
    fog.density = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(density, .0017, high), aerialHaze, survey
    ) + .024 * below;

    // The panorama's sun is at u=.59497 and elevation 47.9 degrees.
    // Maintain an oblique afternoon angle to reveal concrete relief.
    // Use a small rigid pitch while the daylight source is high. Keep the
    // horizon level for the survey camera above the parapet.
    const lift = (.16 * (1 - evening) - .44 * evening + .86 * night) * (1 - high);
    const elevation = .836 + lift;
    bearing.set(1, 0, .22 - .63 * evening).normalize();
    sky.quaternion.setFromUnitVectors(disc,bearing);
    pitchAxis.set(-bearing.z, 0, bearing.x);
    sky.quaternion.premultiply(tilt.setFromAxisAngle(pitchAxis,lift));
    scene.environmentRotation.copy(sky.rotation);
    dir.copy(bearing).multiplyScalar(Math.cos(elevation));
    dir.y = Math.sin(elevation);
    camera.getWorldDirection(ray);
    focus.copy(camera.position).addScaledVector(ray, 12);
    focus.y = Math.min(camera.position.y, 34) + 12;
    // Snap to shadow texels so small footsteps do not make static edges shimmer.
    const extent = THREE.MathUtils.lerp(span - 13 * enclosed + 17 * meadow + high * 93, 535, survey);
    if (meadow) {
      focus.x = THREE.MathUtils.lerp(focus.x, maze.center.x, meadow * .75);
      focus.z = THREE.MathUtils.lerp(focus.z, maze.center.z, meadow * .75);
    }
    const lightDistance = THREE.MathUtils.lerp(116, 605, survey);
    if (survey) {
      focus.x = THREE.MathUtils.lerp(focus.x, maze?.center.x ?? 0, survey);
      focus.z = THREE.MathUtils.lerp(focus.z, maze?.center.z ?? 0, survey);
      focus.y = THREE.MathUtils.lerp(focus.y, 27, survey);
    }
    const frustum = sun.shadow.camera;
    if (frustum.top !== extent) {
      frustum.far = 2 * lightDistance - 2;
      sun.shadow.normalBias = .048 + .17 * survey;
      frustum.top = frustum.right = extent;
      frustum.bottom = frustum.left = -extent;
      frustum.updateProjectionMatrix();
    }
    const texel = 2*extent / res;
    pitchAxis.set(-dir.z,0,dir.x).normalize();
    vertical.crossVectors(dir, pitchAxis).normalize();
    focus.addScaledVector(vertical, Math.round(focus.dot(vertical)/texel)*texel - focus.dot(vertical));
    focus.addScaledVector(pitchAxis, Math.round(focus.dot(pitchAxis)/texel)*texel - focus.dot(pitchAxis));
    sun.position.copy(focus).addScaledVector(dir, lightDistance);
    sun.target.position.copy(focus);
    lantern(flashlight, time);
  }
  update(0, 0, 0, false);
  return {
    update,
    warm:()=>post?.warm ? post.warm(scene) : renderer.compileAsync(scene,camera),
    render() {
      if (post) post.render(scene);
      else renderer.render(scene, camera);
    },
    resize(w, h) { post?.resize(w, h); },
    dispose() {
      post?.dispose();
      camera.near = baseNear;
      camera.updateProjectionMatrix();
      scene.remove(sky, bounce, returnLight, sun, sun.target, torch, torch.target);
      scene.environment = scene.fog = null;
      sky.geometry.dispose();
      sky.material.dispose();
      clouds.dispose(); env.dispose(); torch.map.dispose();
      sun.dispose(); returnLight.dispose(); torch.dispose();
    }
  };
}
