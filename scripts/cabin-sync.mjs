// Vehicle Interior Continuity Engine for Nocturne Production (P3).
// Synchronizes Vehicle_Interior_Studio.html (transparent glass foreground + live dashboard +
// cabin passengers + real-world rear-view mirror + exterior streetlamp lighting sweeps)
// directly with the REAL procedural exterior world at the exact vehicle pose!

import { evaluateVehicleKinematics } from './vehicles.mjs';
import { landscape } from './landscape.mjs';

export function setupSyncedCabinHtml(rawHtml) {
  return rawHtml
    .replace("const b=$('stage').getBoundingClientRect()", "const b={width:innerWidth,height:innerHeight}")
    .replace('new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})',
      'new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})')
    .replace('renderer.render(scene,cam);requestAnimationFrame(draw)', 'renderer.render(scene,cam)')
    .replace('resize();build();showCues();requestAnimationFrame(draw)', String.raw`
      window.cabinInit = cfg => {
        s = { ...defaults, ...cfg.settings, id: cfg.preset, sound: false };
        resize(); build(); go(cfg.cam || 0, true);
        if (cfg.cabinCam) {
          if (cfg.cabinCam.x != null) position.x = cfg.cabinCam.x;
          if (cfg.cabinCam.y != null) position.y = cfg.cabinCam.y;
          if (cfg.cabinCam.z != null) position.z = cfg.cabinCam.z;
          if (cfg.cabinCam.yaw != null) yaw = cfg.cabinCam.yaw;
          if (cfg.cabinCam.pitch != null) pitch = cfg.cabinCam.pitch;
          if (cfg.cabinCam.fov != null) s.fov = cfg.cabinCam.fov;
          transition = null;
        }
        if (cfg.cabinSync) {
          world.visible = false;
          scene.background = null;
          scene.fog = new T.FogExp2(0x000000, 0);
          renderer.setClearColor(0x000000, 0);
        }
        last = 0;
        // Expose cabin internals for passengers, real-world mirror, and lighting sync
        window.cabinAPI = {
          T, scene, cam, renderer, parts, root, world, poses,
          get dims() { return { W, H, L, driver }; },
          setMirrorCanvas(mirrorCanvas) {
            if (!parts.mirror) return;
            if (!window._extMirrorTex) {
              window._extMirrorTex = new T.CanvasTexture(mirrorCanvas);
              window._extMirrorTex.colorSpace = T.SRGBColorSpace;
              parts.mirror.traverse(o => {
                if (o.isMesh && o.material?.map === mirrorTarget.texture) {
                  o.material = new T.MeshBasicMaterial({ map: window._extMirrorTex });
                }
              });
            } else {
              window._extMirrorTex.image = mirrorCanvas;
              window._extMirrorTex.needsUpdate = true;
            }
          },
          setExternalLight(ext) {
            // Modulate cabin ambient/sun/passing-lamp flash from real exterior world!
            const night = ext.night ?? 0;
            hemi.intensity = Math.max(0.18, 0.92 - night * 0.62) * (s.light / 100);
            sun.intensity = Math.max(0.1, 0.78 - night * 0.62) * (s.light / 100);
            if (ext.skyColor) hemi.color.set(ext.skyColor);
            bulb.intensity = (s.lamp ? 1.15 : 0.15) + (ext.domeBoost || 0);
            flash.position.set(ext.lampSide ?? -1.2, 1.45, ext.lampZ ?? -1.5);
            flash.intensity = (ext.lampIntensity ?? 0) + (s.head * 0.35);
            flash.color.set(ext.lampColor || '#ffdf9e');
          },
          applyVehicleState(k, extDash) {
            s.speed = k.kmh;
            s.steer = -k.steerAngle * 180 / Math.PI * 2.4;
            s.brake = !!k.brake;
            s.head = k.headlights === 'high' ? 2 : k.headlights === 'off' ? 0 : 1;
            s.signal = k.signal === 'left' ? 1 : k.signal === 'right' ? 2 : k.signal === 'hazard' ? 3 : 0;
            s.wiper = k.wiper ?? s.wiper;
            s.gear = k.gear === 'R' ? 0 : k.gear === 'P' || k.gear === 'N' ? 1 : 2;
            velocity = k.kmh;
            distance = k.distance;
            if (extDash && parts.digital && window.paintNocturneScreen) {
              const map = parts.digital.material.map;
              const c = map.image.getContext('2d');
              window.paintNocturneScreen(c, map.image.width, map.image.height, extDash, {
                mode: 'dashboard', power: 1, speed: k.kmh, gear: k.gear || 'D',
                rpm: Math.min(1, 0.15 + k.kmh / 140), clockStart: extDash.clockStart ?? 79200,
                clockFrozen: extDash.clockFrozen ?? false, warning: extDash.warning || ''
              }, elapsed, null);
              map.needsUpdate = true;
            }
          },
          getCameraTransform() {
            cam.updateMatrixWorld(true);
            return {
              pos: [cam.position.x, cam.position.y, cam.position.z],
              rot: [cam.rotation.x, cam.rotation.y, cam.rotation.z],
              fov: cam.fov
            };
          }
        };
        window.cabinFrame = (t, skipMirrorRender = false) => {
          const targetMs = t * 1000;
          if (targetMs < last) { last = 0; elapsed = 0; }
          while (last + 1000 / 30 < targetMs - 0.001) {
            last += 1000 / 30; elapsed += 1 / 30;
            animate(1 / 30); camera(1 / 30);
          }
          if (!skipMirrorRender) {
            dirtyMirror = true;
            draw(targetMs);
          } else {
            elapsed = t;
            animate(1 / 30); camera(1 / 30);
            if (scene.fog) scene.fog.density = 0;
            renderer.render(scene, cam);
          }
          return renderer.domElement;
        };
      };`);
}

// Compute exact world-space camera pose (and rear-view mirror pose!) from vehicle kinematics + cabin camera
export function computeSyncedWorldCameras(vehicleSpec, worldSpec, cabinCam, t) {
  const route = worldSpec ? landscape(worldSpec) : null;
  const k = evaluateVehicleKinematics(vehicleSpec, route, t);

  // Transform cabin local camera offset into world coordinates using vehicle yaw/pitch/roll
  const cy = Math.cos(k.yaw), sy = Math.sin(k.yaw);
  const cp = Math.cos(k.pitch + k.divePitch), sp = Math.sin(k.pitch + k.divePitch);

  function localToWorld(lx, ly, lz) {
    // Cabin floor y=0 sits at vehicle floorY (~0.38m above road)
    const py = ly + 0.38 + k.heave;
    // Cabin z=1.345 is driver seat (~vehicle z=-0.14), cabin z=0 is windshield (~vehicle z=-1.0)
    const pz = lz - 1.25;
    // Rotate by pitch around X then yaw around Y
    const ry = py * cp - pz * sp;
    const rz = py * sp + pz * cp;
    const wx = k.x + lx * cy + rz * sy;
    const wy = k.y + ry;
    const wz = k.z - lx * sy + rz * cy;
    return [wx, wy, wz];
  }

  const eye = localToWorld(cabinCam.pos[0], cabinCam.pos[1], cabinCam.pos[2]);
  const worldYaw = k.yaw + cabinCam.rot[1];
  const worldPitch = k.pitch + k.divePitch + cabinCam.rot[0];

  // Convert to Road Highway Studio 6-value pose: [tx, ty, tz, azim, elev, dist]
  // Note: Studio computes cam = target + dist * [cos(e)*sin(a), sin(e), cos(e)*cos(a)]
  // Facing forward (-Z when worldYaw=0) means a = worldYaw, e = -worldPitch
  const dist = 12;
  const a = worldYaw;
  const e = -worldPitch;
  const fwdX = -Math.cos(e) * Math.sin(a);
  const fwdY = -Math.sin(e);
  const fwdZ = -Math.cos(e) * Math.cos(a);
  const frontPose = [
    eye[0] + fwdX * dist,
    eye[1] + fwdY * dist,
    eye[2] + fwdZ * dist,
    a, e, dist
  ];

  // Rear-view mirror camera looking backward (+Z in vehicle local space)!
  const mirEye = localToWorld(0, 1.38, 0.35);
  const mirA = worldYaw + Math.PI;
  const mirE = 0.04;
  const rearPose = [
    mirEye[0] - Math.cos(mirE) * Math.sin(mirA) * dist,
    mirEye[1] - Math.sin(mirE) * dist,
    mirEye[2] - Math.cos(mirE) * Math.cos(mirA) * dist,
    mirA, mirE, dist
  ];

  // Compute passing streetlamp illumination along route (roadLamp placed every 16m!)
  const hour = worldSpec?.settings?.hour ?? 18;
  const night = hour >= 18.5 || hour <= 5.5 ? 1 : hour >= 17 ? (hour - 17) / 1.5 : 0;
  const nearestLampZ = Math.round((k.z - 23) / 16) * 16 + 23;
  const dzLamp = Math.abs(k.z - nearestLampZ);
  const lampPulse = Math.exp(-(dzLamp * dzLamp) / 18) * (0.35 + night * 1.45);
  const lampSide = (nearestLampZ % 32 + 32) % 32 < 16 ? 1.4 : -1.4;

  return {
    kinematics: k,
    frontPose,
    rearPose,
    fov: cabinCam.fov,
    externalLight: {
      night,
      lampIntensity: lampPulse,
      lampSide,
      lampZ: Math.max(-2.5, Math.min(1.5, nearestLampZ - k.z)),
      lampColor: '#ffda94',
      skyColor: night > 0.6 ? '#424c6b' : '#ffe0b3'
    }
  };
}
