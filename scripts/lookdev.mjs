// Global LookDev Engine for Nocturne Production (All 27 Environment Studios).
// Built for cinematic, high-contrast, hand-drawn horror illustration:
// 1. Eliminates harsh diagonal //////// sinus hatch across ALL surfaces (buildings, walls, floors,
//    rocks, trees, foliage, props) in ALL 22 studios that use filteredHatch — while preserving
//    organic painterly textures, ink outlines, and native Bank Style atmosphere.
// 2. Preserves native deep Nocturne contrast (NoToneMapping by default — NO washed-out ACES lift).
// 3. Generates a rich dark-moody 360-degree PBR reflection map (PMREMGenerator -> scene.environment)
//    so glossy clearcoat car paint, chrome, brass, and tinted glass gleam with twilight/moonlight
//    streaks and crisp specular highlights without looking flat black or milky pastel.
// 4. Installs genuine high-contrast angled 2048x2048 soft cast shadows in indoor rooms by crushing
//    shadowless ambient/point fill (~18-22%) and letting the primary shadow-casting key light (~78%)
//    drive modeling so every table leg, chair, monitor, TV, suitcase, and 2D character casts an
//    unmistakable, grounded directional shadow across floors, carpets, tabletops, and walls.

export function patchStudioLookDev(html) {
  let out = html;
  // A. Globally eliminate harsh diagonal //////// sinus hatch on ALL surfaces across ALL 22 studios!
  //    (Trees, buildings, room walls, floors, roofs, roads, rocks, and props — zero exceptions.)
  //    Replaces filteredHatch with subtle smooth tonal depth (5%) while keeping organic textures & ink lines.
  out = out.replace(
    /outgoingLight\*=1\.-etchInk\*(?:\([^;]{1,40}\)\*|shade\*)filteredHatch;/g,
    'outgoingLight*=1.-shade*.05;'
  );
  // B. Upgrade sun/moon shadow map resolution, tight crisp bias, and generous shadow frustum across all studios.
  out = out
    .replaceAll('sun.shadow.mapSize.set(1024,1024)', 'sun.shadow.mapSize.set(2048,2048)')
    .replaceAll('sun.shadow.bias=-.0009;sun.shadow.normalBias=.014;', 'sun.shadow.bias=-.00025;sun.shadow.normalBias=.010;')
    .replaceAll('left:-13,right:13,top:13,bottom:-13', 'left:-18,right:18,top:18,bottom:-18');
  return out;
}

// Browser-side Cinematic PBR Environment Map & High-Contrast Real Shadow System.
export function installLookDev(shot) {
  const prod = window.production;
  if (!prod || !prod.T || !prod.scene || !prod.renderer) return;
  const { T, scene, renderer } = prod;

  // 1. Preserve native Bank Style deep contrast (NoToneMapping) + crisp PCFSoftShadowMap
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = true;
  if (T.NoToneMapping != null && !shot.lookdev?.toneMapping) {
    renderer.toneMapping = T.NoToneMapping;
  }

  // Determine scene time-of-day & indoor status cleanly across all 27 studios
  const anthologyTime = shot.studio === 'interior-anthology' ? (shot.settings?.time ?? 5) : null;
  const hour = shot.settings?.hour ?? shot.landscape?.settings?.hour ??
    (anthologyTime != null ? [5.5, 8.5, 13, 16.8, 18.2, 21.5, 23.5, 2.5][anthologyTime] ?? 21.5 : 18.2);
  const isNight = hour >= 19.0 || hour <= 5.2;
  const isDusk = !isNight && (hour >= 16.5 || hour <= 7.2);
  const isIndoor =
    shot.studio === 'nocturne-317' ||
    shot.studio === 'interior-anthology' ||
    shot.studio === 'house-interior' ||
    shot.studio === 'interior-hospital' ||
    !!prod.F?.inside ||
    !!prod.F?.indoor;

  // 2. RICH DARK-CONTRAST PBR Reflection Map (PMREMGenerator -> scene.environment)
  // Gives dark metallic car paint, chrome, brass, and glass a crisp twilight/moonlight horizon
  // reflection ribbon + warm hotel/lamp glints while keeping underside reflections deep & velvety.
  if (typeof T.PMREMGenerator === 'function') {
    const envCanvas = document.createElement('canvas');
    envCanvas.width = 512;
    envCanvas.height = 256;
    const ctx = envCanvas.getContext('2d');

    const base = ctx.createLinearGradient(0, 0, 0, 256);
    if (isNight) {
      base.addColorStop(0.0, '#0a1222');
      base.addColorStop(0.32, '#162640');
      base.addColorStop(0.46, '#2f4b70');
      base.addColorStop(0.495, '#6d8db0'); // crisp moonlight horizon sheen for glossy hood/roof!
      base.addColorStop(0.525, '#0c1112');
      base.addColorStop(1.0, '#040608');
    } else if (isDusk) {
      base.addColorStop(0.0, '#121b30');
      base.addColorStop(0.30, '#263452');
      base.addColorStop(0.45, '#59423d');
      base.addColorStop(0.495, '#e89d5e'); // rich golden-amber dusk horizon streak!
      base.addColorStop(0.525, '#121814');
      base.addColorStop(1.0, '#06080a');
    } else {
      base.addColorStop(0.0, '#254a75');
      base.addColorStop(0.40, '#5a84a8');
      base.addColorStop(0.49, '#d6e3e6');
      base.addColorStop(0.525, '#1b2619');
      base.addColorStop(1.0, '#0a0f0a');
    }
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle upper-canopy specular band so curved car roofs & motorcycle tanks show crisp form
    const skyBand = ctx.createLinearGradient(0, 24, 0, 108);
    skyBand.addColorStop(0.0, 'rgba(195,220,255,0)');
    skyBand.addColorStop(0.5, isNight ? 'rgba(135,175,230,0.22)' : isDusk ? 'rgba(245,205,165,0.26)' : 'rgba(245,250,255,0.28)');
    skyBand.addColorStop(1.0, 'rgba(195,220,255,0)');
    ctx.fillStyle = skyBand;
    ctx.fillRect(0, 24, 512, 84);

    // Crisp key specular highlight (moon / sun glint)
    const kx = 340, ky = isNight ? 58 : 90;
    const kg = ctx.createRadialGradient(kx, ky, 3, kx, ky, 46);
    kg.addColorStop(0.0, isNight ? 'rgba(240,248,255,1.0)' : 'rgba(255,246,214,1.0)');
    kg.addColorStop(0.32, isNight ? 'rgba(145,190,245,0.62)' : 'rgba(255,206,135,0.62)');
    kg.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = kg;
    ctx.fillRect(kx - 48, ky - 48, 96, 96);

    // Warm streetlamp / hotel window reflection pins
    const lampAlpha = isNight ? 0.96 : isDusk ? 0.88 : 0.32;
    for (const [lx, ly, r] of [[68, 114, 18], [174, 106, 15], [268, 115, 17], [442, 108, 20]]) {
      const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, r);
      lg.addColorStop(0.0, `rgba(255,235,175,${lampAlpha})`);
      lg.addColorStop(0.38, `rgba(255,178,88,${lampAlpha * 0.48})`);
      lg.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(lx - r, ly - r, r * 2, r * 2);
    }

    const envTex = new T.CanvasTexture(envCanvas);
    envTex.mapping = T.EquirectangularReflectionMapping;
    if ('colorSpace' in envTex) envTex.colorSpace = T.SRGBColorSpace;
    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(envTex);
    scene.environment = envRT.texture;
    envTex.dispose();
    pmrem.dispose();
  }

  // 3. REAL HIGH-CONTRAST CAST SHADOWS (Indoor & Outdoor)
  const isDarkTime = hour >= 19.0 || hour <= 5.5;
  let hemiLight = null;
  let dirLight = null;
  const studioPointLights = [];

  scene.traverse(obj => {
    if (obj.isHemisphereLight) hemiLight = obj;
    if (obj.isDirectionalLight) {
      dirLight = obj;
      obj.castShadow = true;
      obj.shadow.mapSize.set(2048, 2048);
      obj.shadow.bias = -0.00025;
      obj.shadow.normalBias = 0.012;
      if (obj.shadow.map) { obj.shadow.map.dispose(); obj.shadow.map = null; }
    }
    if (obj.isPointLight && isIndoor) {
      studioPointLights.push(obj);
    }
    if ((obj.isMesh || obj.isInstancedMesh) && !obj.isSprite) {
      obj.receiveShadow = true;
    }
  });

  // For custom-shader interior studios (House_Interior / Interior_Hospital) that have no Three.js
  // lights in scene yet, create a subtle ambient HemisphereLight so 2D actors & 3D props are lit!
  if (isIndoor && !hemiLight && (shot.studio === 'house-interior' || shot.studio === 'interior-hospital')) {
    hemiLight = new T.HemisphereLight(isDarkTime ? 0x6c84a8 : 0xffeacc, 0x261d19, isDarkTime ? 0.35 : 0.65);
    scene.add(hemiLight);
  }

  // Inside closed rooms (nocturne-317, interior-anthology, house-interior, interior-hospital, etc.):
  // Shadowless fill lights (HemisphereLight + unshadowed studio PointLights) previously supplied ~90%
  // of room illumination, completely erasing cast shadows!
  // Fix: crush shadowless fill down to ~18% and drive ~80% of room illumination through ONE cinematic
  // angled (38-48 deg) 2048x2048 PCFSoft shadow-casting key SpotLight positioned safely inside the room!
  let indoorKey = null;
  const isAnthology = shot.studio === 'interior-anthology';
  if (isIndoor && shot.studio !== 'vehicle-interior' && shot.lookdev?.indoorShadowKey !== false) {
    const floorY = shot.studio === 'nocturne-317' ? 0.44 : 0;
    const targetPos = shot.lookdev?.keyTarget || [0.35, floorY, 0.35];
    const keyPos = shot.lookdev?.keyLightPos || [targetPos[0] - 2.15, floorY + 2.55, targetPos[2] + 1.85];
    indoorKey = new T.SpotLight(
      shot.lookdev?.keyLightColor || (isDarkTime ? '#ffe0b2' : '#fff2d8'),
      shot.lookdev?.keyLightIntensity ?? (isAnthology ? (isDarkTime ? 2.15 : 1.75) : (isDarkTime ? 2.95 : 2.35)),
      16,
      shot.lookdev?.keyLightAngle ?? Math.PI * 0.38,
      shot.lookdev?.keyLightPenumbra ?? 0.42,
      shot.lookdev?.keyLightDecay ?? 0.85
    );
    indoorKey.position.set(...keyPos);
    indoorKey.target.position.set(...targetPos);
    indoorKey.castShadow = true;
    indoorKey.shadow.mapSize.set(2048, 2048);
    indoorKey.shadow.camera.near = 0.35;
    indoorKey.shadow.camera.far = 14;
    indoorKey.shadow.bias = -0.00022;
    indoorKey.shadow.normalBias = 0.008;
    scene.add(indoorKey);
    scene.add(indoorKey.target);
    window.lookdevKeyLight = indoorKey;
  }

  // Wrap renderer.render ONCE so studio's advance(t)/animate() cannot flood out indoor shadows
  // or flatten outdoor twilight directional contrast!
  if (!renderer._nocturneLookDevWrapped && shot.studio !== 'vehicle-interior') {
    renderer._nocturneLookDevWrapped = true;
    const origRender = renderer.render.bind(renderer);
    const hemiFactor = shot.lookdev?.hemiScale ?? (
      isAnthology ? (isDarkTime ? 0.62 : 0.78) :
      isIndoor ? (isDarkTime ? 0.18 : 0.36) :
      (isDarkTime ? 0.72 : 0.84)
    );
    const lampFactor = shot.lookdev?.studioLampScale ?? (
      isAnthology ? (isDarkTime ? 0.55 : 0.70) :
      isIndoor ? (isDarkTime ? 0.16 : 0.28) :
      1.0
    );
    const dirBoost = shot.lookdev?.sunScale ?? (
      isAnthology ? 1.55 :
      isIndoor ? 0.55 :
      (isDarkTime ? 1.35 : 1.18)
    );

    renderer.render = (sc, cm) => {
      if (sc === scene) {
        const savedHemi = hemiLight ? hemiLight.intensity : null;
        const savedDir = dirLight ? dirLight.intensity : null;
        const savedLamps = studioPointLights.map(l => l.intensity);
        if (hemiLight) hemiLight.intensity = savedHemi * hemiFactor;
        if (dirLight) dirLight.intensity = savedDir * dirBoost;
        for (let i = 0; i < studioPointLights.length; i++) {
          studioPointLights[i].intensity = savedLamps[i] * lampFactor;
        }
        try {
          origRender(sc, cm);
        } finally {
          if (hemiLight) hemiLight.intensity = savedHemi;
          if (dirLight) dirLight.intensity = savedDir;
          for (let i = 0; i < studioPointLights.length; i++) {
            studioPointLights[i].intensity = savedLamps[i];
          }
        }
      } else {
        origRender(sc, cm);
      }
    };
  }
}
