// Expand each journey once before world offsets, cast and camera validation.
export function expandJourneys(plan) {
  const trips = new Map();
  for (const [key, trip] of Object.entries(plan.journeys || {})) {
    if (!trip.vehicle?.id) throw Error('ID kendaraan hilang '+key);
    plan.vehicles ??= [];
    const duplicate = plan.vehicles.find(v => v.id === trip.vehicle.id);
    if (duplicate && JSON.stringify(duplicate) !== JSON.stringify(trip.vehicle))
      throw Error('Konfigurasi kendaraan bertentangan '+key);
    if (!duplicate) plan.vehicles.push(trip.vehicle);
    trips.set(key, new Set(trip.initiallyOutside || []));
  }
  for (const shot of plan.shots) {
    if (!shot.journey) continue;
    const trip = plan.journeys?.[shot.journey];
    if (!trip) throw Error('Perjalanan tidak dikenal '+shot.journey);
    const outside = trips.get(shot.journey);
    const cast = trip.actors || [];
    const ids = new Set(cast.map(a => a.castId));
    for (const id of Object.keys(shot.boarding || {}))
      if (!ids.has(id)) throw Error('Penumpang tidak terdaftar '+id);
    if (shot.studio === 'vehicle-interior') {
      if (shot.cabinSync?.vehicle !== trip.vehicle.id) throw Error('Kabin berbeda '+shot.id);
      const present = new Set((shot.actors || []).map(a => a.castId));
      for (const id of ids)
        if (present.has(id) === outside.has(id)) throw Error('Cek penumpang kabin '+id);
      continue;
    }
    shot.vehicles = [...(shot.vehicles || []), structuredClone(trip.vehicle)];
    const passengers = [];
    for (const actor of structuredClone(cast)) {
      const track = shot.boarding?.[actor.castId];
      if (track) {
        const expected = outside.has(actor.castId) ? 'enter' : 'exit';
        if (track.action !== expected || !(track.seconds > 0) ||
            !Number.isFinite(track.start) || track.start < 0 ||
            track.start + track.seconds > shot.seconds)
          throw Error('Periksa urutan naik/turun '+actor.castId);
        actor.boarding = track;
        if (expected === 'exit') outside.add(actor.castId);
        else outside.delete(actor.castId);
      } else if (outside.has(actor.castId)) continue;
      passengers.push(actor);
    }
    shot.actors = [...(shot.actors || []), ...passengers];
    const active = new Set(passengers.map(a => a.castId));
    shot.interactions = [...(shot.interactions || []),
      ...structuredClone((trip.interactions || []).filter(i => active.has(i.actor)))];
  }
}
