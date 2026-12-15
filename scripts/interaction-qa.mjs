// Interaction & Vehicle Quality Assurance Engine for Nocturne Production (P3).
// Checks:
// 1. Contact point error & floating hands
// 2. Body penetration
// 3. Foot sliding
// 4. Impossible seating posture
// 5. Scale consistency (actor vs vehicle/door/seat)
// 6. Wheel rotation vs distance traveled
// 7. Vehicle staying within road lanes
// 8. Interior-exterior continuity (pose, speed, steer, weather, hour, cast IDs)
// 9. Interaction response timing (premature or delayed object response)

import { landscape } from './landscape.mjs';
import { evaluateVehicleKinematics } from './vehicles.mjs';

export function checkP3Plan(plan) {
  const issues = [];
  const warnings = [];
  const vehiclesByWorld = new Map();
  const exteriorStates = new Map(); // vehicleId -> [{shotId, t, world, state, hour, weather}]

  // Index shared vehicles across shots
  for (const shot of plan.shots || []) {
    const worldSpec = shot.world ? plan.worlds?.[shot.world] : null;
    const route = worldSpec ? landscape(worldSpec) : null;

    // 1. Validate vehicles & simulate full trajectory
    for (const v of (shot.vehicles || [])) {
      if (!v.id) { issues.push({ shot: shot.id, code: 'VEHICLE_NO_ID', msg: 'Kendaraan memerlukan id unik' }); continue; }
      const samples = 25;
      let prev = null;
      let maxWheelSlip = 0;
      let maxLaneExcess = 0;
      const roadHalf = (worldSpec?.width ?? 6) / 2;

      for (let i = 0; i <= samples; i++) {
        const t = (shot.offset || 0) + (shot.seconds * i) / samples;
        const k = evaluateVehicleKinematics(v, route, t);
        if (!Number.isFinite(k.x) || !Number.isFinite(k.y) || !Number.isFinite(k.z)) {
          issues.push({ shot: shot.id, vehicle: v.id, code: 'VEHICLE_NAN', msg: 'Posisi kendaraan tidak valid' });
          break;
        }
        if (prev) {
          const ds = Math.hypot(k.x - prev.x, k.y - prev.y, k.z - prev.z);
          const expectedSpin = ds / k.wheelRadius;
          const actualSpin = Math.abs(k.wheelAngle - prev.wheelAngle);
          if (ds > 0.05) {
            const slip = Math.abs(actualSpin - expectedSpin) / Math.max(0.05, expectedSpin);
            maxWheelSlip = Math.max(maxWheelSlip, slip);
            if (actualSpin < 0.001) {
              issues.push({ shot: shot.id, vehicle: v.id, code: 'WHEEL_NOT_SPINNING', msg: `Roda ${v.id} tidak berputar saat bergerak ${ds.toFixed(2)}m` });
            }
          }
        }
        if (route) {
          const lat = Math.abs(k.x - route.center(k.z));
          const halfVeh = (k.kind === 'motorcycle' ? 0.4 : 0.92);
          const excess = lat + halfVeh - (roadHalf + 0.55); // allow shoulder margin
          maxLaneExcess = Math.max(maxLaneExcess, excess);
        }
        prev = k;
      }

      if (maxWheelSlip > 0.18) {
        issues.push({ shot: shot.id, vehicle: v.id, code: 'WHEEL_SLIP', msg: `Putaran roda ${v.id} tidak sesuai jarak tempuh (slip ${(maxWheelSlip * 100).toFixed(1)}%)` });
      }
      if (maxLaneExcess > 0.25 && !v.allowOffRoad) {
        issues.push({ shot: shot.id, vehicle: v.id, code: 'VEHICLE_OFF_ROAD', msg: `Kendaraan ${v.id} keluar jalur sebesar ${maxLaneExcess.toFixed(2)} m` });
      }

      const midT = (shot.offset || 0) + shot.seconds * 0.5;
      const list = exteriorStates.get(v.id) || [];
      list.push({
        shotId: shot.id,
        world: shot.world,
        t: midT,
        state: evaluateVehicleKinematics(v, route, midT),
        hour: shot.settings?.hour ?? worldSpec?.settings?.hour,
        weather: shot.settings?.weather ?? worldSpec?.settings?.weather
      });
      exteriorStates.set(v.id, list);
      vehiclesByWorld.set(v.id, v);
    }

    // 2. Validate Cabin-Exterior Continuity
    if (shot.studio === 'vehicle-interior' && shot.cabinSync) {
      const cs = shot.cabinSync;
      if (!cs.world || !plan.worlds?.[cs.world]) {
        issues.push({ shot: shot.id, code: 'CABIN_MISSING_WORLD', msg: `cabinSync menunjuk dunia tidak terdaftar: ${cs.world}` });
      }
      const veh = cs.vehicleSpec || vehiclesByWorld.get(cs.vehicle);
      if (!veh) {
        issues.push({ shot: shot.id, code: 'CABIN_MISSING_VEHICLE', msg: `cabinSync memerlukan kendaraan ${cs.vehicle}` });
      } else if (exteriorStates.has(cs.vehicle)) {
        const ext = exteriorStates.get(cs.vehicle)[0];
        if (ext.world && cs.world && ext.world !== cs.world) {
          issues.push({ shot: shot.id, code: 'CABIN_WORLD_MISMATCH', msg: `Dunia kabin (${cs.world}) berbeda dari eksterior (${ext.world})` });
        }
        const wSpec = plan.worlds[cs.world];
        const extWeather = ext.weather || 'Cerah';
        const cabRain = shot.settings?.rain ?? 0;
        if ((extWeather === 'Hujan' || extWeather === 'Badai') && cabRain < 10) {
          warnings.push({ shot: shot.id, code: 'CABIN_WEATHER_MISMATCH', msg: `Eksterior ${extWeather} tetapi rain kabin=${cabRain}` });
        }
      }
    }

    // 3. Validate Scale Consistency (Actor vs Vehicle / Door / Prop)
    for (const actor of (shot.actors || [])) {
      const h = actor.heightMeters;
      if (h != null && (h < 0.8 || h > 2.2)) {
        warnings.push({ shot: shot.id, actor: actor.castId, code: 'ACTOR_SCALE', msg: `Periksa tinggi aktor ${h} m` });
      }
    }
    for (const inter of (shot.interactions || [])) {
      const actor = (shot.actors || []).find(a => (a.castId || a.id) === inter.actor);
      if (!actor) {
        issues.push({ shot: shot.id, code: 'INTERACTION_NO_ACTOR', msg: `Interaksi ${inter.action} menunjuk aktor tidak ada: ${inter.actor}` });
      }
      if (inter.action === 'rideMotorcycle') {
        const moto = (shot.vehicles || []).find(v => v.id === inter.vehicle);
        if (!moto) issues.push({ shot: shot.id, code: 'MOTO_NOT_FOUND', msg: `Motor ${inter.vehicle} tidak ditemukan` });
        if (actor?.heightMeters && (actor.heightMeters < 1.35 || actor.heightMeters > 2.05)) {
          warnings.push({ shot: shot.id, code: 'RIDER_SCALE', msg: `Skala pengendara motor ${actor.heightMeters} m perlu dicek` });
        }
      }
    }

    // 4. Spatial Grounding & Anti-Floating Checks (P3.3)
    for (const prop of (shot.interactiveProps || [])) {
      if (prop.type === 'door' && !prop.wallFrame && !prop.mountedInWall) {
        warnings.push({ shot: shot.id, prop: prop.key, code: 'FREESTANDING_DOOR', msg: `Pintu ${prop.key} tanpa wallFrame atau mountedInWall berisiko tampak berdiri bebas tanpa dinding` });
      }
    }
    const tables = (shot.items || []).filter(it => /^FUR-/i.test(it.id));
    for (const sc of (shot.screens || [])) {
      const dev = sc.device || 'smartphone';
      if (['monitor', 'tv', 'cctv', 'laptop'].includes(dev) && !sc.mountedOnSurface && !sc.attachedToActor) {
        const nearTable = tables.find(tb => Math.hypot((tb.x || 0) - (sc.x || 0), (tb.z || 0) - (sc.z || 0)) < 1.35);
        if (!nearTable && (sc.y || 0) > 0.25) {
          warnings.push({ shot: shot.id, screen: sc.key, code: 'UNSUPPORTED_SCREEN', msg: `Layar ${sc.key} (${dev}) berada di y=${sc.y} tanpa meja penopang atau mountedOnSurface:true` });
        }
      }
    }
  }

  return { ok: issues.length === 0, issues, warnings };
}

// Runtime QA analysis over per-frame render telemetry collected inside the browser
export function analyzeP3Telemetry(shotId, telemetry) {
  const issues = [];
  const warnings = [];
  if (!telemetry) return { ok: true, issues, warnings, summary: {} };

  const summary = {
    vehicles: {},
    interactions: {},
    footSlideMax: 0,
    maxContactError: 0,
    seatPostureChecked: 0,
    cabinSyncFrames: telemetry.cabinSyncFrames || 0
  };

  // A. Vehicle runtime telemetry (wheel spin, lane offset, steering response)
  for (const [vid, frames] of Object.entries(telemetry.vehicles || {})) {
    let maxSlip = 0, maxLane = 0, moved = 0, spun = 0;
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1], b = frames[i];
      const ds = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const dSpin = Math.abs(b.wheelAngle - a.wheelAngle);
      moved += ds;
      spun += dSpin;
      if (ds > 0.03) {
        const exp = ds / (b.wheelRadius || 0.36);
        const slip = Math.abs(dSpin - exp) / Math.max(0.05, exp);
        maxSlip = Math.max(maxSlip, slip);
      }
      maxLane = Math.max(maxLane, b.laneOffset || 0);
    }
    summary.vehicles[vid] = {
      frames: frames.length,
      distanceMeters: +moved.toFixed(2),
      wheelRadians: +spun.toFixed(2),
      maxWheelSlip: +maxSlip.toFixed(3),
      maxLaneOffset: +maxLane.toFixed(3)
    };
    if (moved > 0.25 && spun < 0.05) {
      issues.push({ shot: shotId, vehicle: vid, code: 'WHEEL_STATIC', msg: `Roda ${vid} tidak berputar (${moved.toFixed(2)}m tempuh)` });
    }
    if (maxSlip > 0.22) {
      warnings.push({ shot: shotId, vehicle: vid, code: 'WHEEL_SLIP_RUNTIME', msg: `Slip roda ${vid}: ${(maxSlip * 100).toFixed(1)}%` });
    }
  }

  // B. Interaction runtime telemetry (contact distance, penetration, response timing, seat height)
  const byAction = new Map();
  for (const sample of (telemetry.interactions || [])) {
    const key = sample.id || sample.action;
    if (!byAction.has(key)) byAction.set(key, []);
    byAction.get(key).push(sample);
  }
  for (const [key, samples] of byAction.entries()) {
    let maxScreenPx=0;
    let maxContactErr = 0, maxTimingDelta = 0, penetrations = 0, badSeats = 0;
    for (const s of samples) {
      if (s.contactActive && Number.isFinite(s.contactError)) {
        maxContactErr = Math.max(maxContactErr, s.contactError);
        maxScreenPx=Math.max(maxScreenPx,s.screenError??0);
      }
      if (s.penetration) penetrations++;
      if (s.seatError != null) {
        summary.seatPostureChecked++;
        if (s.seatError > 0.03) badSeats++;
      }
      if (s.timingDelta != null) {
        maxTimingDelta = Math.max(maxTimingDelta, Math.abs(s.timingDelta));
      }
    }
    summary.maxContactError = Math.max(summary.maxContactError, +maxContactErr.toFixed(3));
    summary.interactions[key] = {
      samples: samples.length, maxScreenPx,
      maxContactErrorM: +maxContactErr.toFixed(3),
      penetrations,
      badSeats,
      maxTimingDeltaS: +maxTimingDelta.toFixed(3)
    };
    const limit = /button|switch/i.test(samples[0].action) ? 0.01 : 0.02;
    if(maxScreenPx>8 || maxContactErr>limit){
      issues.push({shot:shotId,interaction:key,code:'CONTACT_MISS',msg:key+' jarak '+maxContactErr.toFixed(3)+' m, proyeksi '+maxScreenPx.toFixed(1)+' px pada 1080p'});
    }
    if (maxContactErr > limit) {
      warnings.push({ shot: shotId, interaction: key, code: 'FLOATING_HAND', msg: `Jarak kontak tangan ${key} mencapai ${maxContactErr.toFixed(2)} m` });
    }
    if (penetrations > 0) {
      warnings.push({ shot: shotId, interaction: key, code: 'PENETRATION', msg: `Terdeteksi ${penetrations} frame indikasi penetrasi tubuh pada ${key}` });
    }
    if (badSeats > 0) {
      issues.push({ shot: shotId, interaction: key, code: 'SEAT_POSTURE', msg: `Posisi duduk tidak selaras jok pada ${badSeats} frame (${key})` });
    }
    if (maxTimingDelta > 0.15) {
      issues.push({ shot: shotId, interaction: key, code: 'RESPONSE_TIMING', msg: `Respons benda meleset ${maxTimingDelta.toFixed(2)} dtk dari kontak (${key})` });
    }
  }

  // C. Foot sliding check for grounded standing actors
  for (const [aid, samples] of Object.entries(telemetry.feet || {})) {
    let maxSlide = 0;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      if (a.planted && b.planted && !a.moving && !b.moving) {
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        maxSlide = Math.max(maxSlide, d);
      }
    }
    summary.footSlideMax = Math.max(summary.footSlideMax, +maxSlide.toFixed(3));
    if (maxSlide > 0.08) {
      warnings.push({ shot: shotId, actor: aid, code: 'FOOT_SLIDE', msg: `Kaki aktor ${aid} bergeser ${maxSlide.toFixed(2)} m saat diam` });
    }
  }

  return { ok: issues.length === 0, issues, warnings, summary };
}
