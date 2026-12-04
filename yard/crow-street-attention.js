// A passer-by can catch a bird's eye without changing the route of the camera or the flock.
export function createCrowStreetAttention(birds, actors, buildings, random = Math.random) {
  const positions = actors.map(actor => actor.position?.isVector3 ? actor.position : actor);
  const observers = birds.filter(bird => bird.id !== 0).map(bird => ({
    bird, actor: null, next: .4 + random() * 3, end: 0,
  }));
  const walls = buildings.map(({footprint, heightM}) => ({footprint, heightM,
    left: Math.min(...footprint.map(p => p[0])), right: Math.max(...footprint.map(p => p[0])),
    near: Math.min(...footprint.map(p => p[1])), far: Math.max(...footprint.map(p => p[1])),
  }));
  function inSight(bird, target) {
    for (const wall of walls) {
      if (Math.min(bird.y, target.y) > wall.heightM || Math.max(bird.x, target.x) < wall.left ||
          Math.min(bird.x, target.x) > wall.right || Math.max(bird.z, target.z) < wall.near ||
          Math.min(bird.z, target.z) > wall.far) continue;
      const dx = target.x - bird.x, dz = target.z - bird.z;
      for (let i = 0, j = wall.footprint.length-1; i < wall.footprint.length; j = i++) {
        const [x,z] = wall.footprint[j], [x2,z2] = wall.footprint[i];
        const ex = x2-x, ez = z2-z, cross = dx*ez - dz*ex;
        if (Math.abs(cross) < .001) continue;
        const t = ((x-bird.x)*ez-(z-bird.z)*ex)/cross;
        const u = ((x-bird.x)*dz-(z-bird.z)*dx)/cross;
        if (t > .01 && t < .99 && u >= 0 && u <= 1 && bird.y + t*(target.y-bird.y) < wall.heightM) return false;
      }
    }
    return true;
  }
  let time = 0;
  return function update(dt, outdoors) {
    time += dt;
    const ease = 1 - Math.exp(-5 * dt);
    for (const watch of observers) {
      const b = watch.bird;
      const available = outdoors && !b.gazePose && !b.storyPose && !b.encounterPose && !b.prankPose && !b.authorityFocus;
      if (!available || time > watch.end) watch.actor = null;
      if (available && time >= watch.next) {
        let best = Infinity;
        for (const target of positions) {
          const distance = Math.hypot(target.x-b.x, target.z-b.z, target.y-b.y);
          if (distance > 29 || distance < .6) continue;
          const score = distance * (.55 + random());
          if (score < best && inSight(b,target)) { best = score; watch.actor = target; }
        }
        watch.end = time + 1.1 + random()*2.2;
        watch.next = watch.end + 1.6 + random()*4;
      }
      let yaw = 0;
      if (watch.actor) {
        const bearing = Math.atan2(watch.actor.x - b.x, b.z - watch.actor.z) - b.yaw;
        yaw = Math.max(-.85, Math.min(.85, Math.atan2(Math.sin(bearing), Math.cos(bearing))));
      }
      b.streetLook = (b.streetLook || 0) + (yaw - (b.streetLook || 0)) * ease;
    }
  };
}
