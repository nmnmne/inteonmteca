const test = require('node:test');
const assert = require('node:assert/strict');

const attention = import('../yard/crow-street-attention.js');
const three = import('../yard/vendor/three.module.js');

function bird(id) {
  return {id, x: 0, y: 1, z: 0, yaw: 0};
}

function advance(update, seconds, outdoors = true) {
  for (let frame = 0; frame < Math.round(seconds * 40); frame++) update(1 / 40, outdoors);
}

test('only flockmates turn their heads and they use the live world coordinates of both pedestrians and cars', async () => {
  const {createCrowStreetAttention} = await attention;
  const {Vector3} = await three;
  const person = {kind: 'adult', x: 5, y: 1.65, z: -6, position: 945};
  const car = {kind: 'car', position: new Vector3(5, .04, -6)};
  for (const [actor, coordinates] of [[person, person], [car, car.position]]) {
    const leader = Object.freeze(bird(0));
    const follower = bird(1);
    const update = createCrowStreetAttention([follower, leader], [actor], [], () => 0);
    advance(update, .8);
    assert.ok(follower.streetLook > .4, actor.kind);
    coordinates.x = -5;
    advance(update, .6);
    assert.ok(follower.streetLook < -.4, actor.kind);
    assert.deepEqual(leader, bird(0));
    const {streetLook, ...flight} = follower;
    assert.deepEqual(flight, bird(1));
  }
});

test('a building blocks the nearer target, a line of sight above its roof stays open and distant actors are ignored', async () => {
  const {createCrowStreetAttention} = await attention;
  const wall = {footprint: [[1, -6], [3, -6], [3, 0], [1, 0]], heightM: 4};
  const hidden = {x: 4, y: 1, z: -4};
  const visible = {x: -5, y: 1, z: -6};
  const follower = bird(1);
  const update = createCrowStreetAttention([follower], [hidden, visible], [wall], () => 0);
  advance(update, 1);
  assert.ok(follower.streetLook < -.4);
  const highBird = {...bird(1), y: 6};
  const overRoof = createCrowStreetAttention([highBird], [{...hidden, y: 5}], [wall], () => 0);
  advance(overRoof, 1);
  assert.ok(highBird.streetLook > .4);
  const alone = bird(1);
  const noTarget = createCrowStreetAttention([alone], [{x: 80, y: 1, z: -2}, hidden], [wall], () => 0);
  advance(noTarget, 1);
  assert.equal(alone.streetLook, 0);
});

test('existing poses and indoor scenes interrupt a street glance and the bird recovers after returning to free flight', async () => {
  const {createCrowStreetAttention} = await attention;
  const target = {x: 7, y: 1, z: -5};
  for (const pose of ['gazePose', 'storyPose', 'encounterPose', 'prankPose', 'authorityFocus', 'indoors']) {
    const follower = bird(1);
    const update = createCrowStreetAttention([follower], [target], [], () => 0);
    advance(update, .9);
    assert.ok(follower.streetLook > .6, pose);
    if (pose !== 'indoors') follower[pose] = true;
    advance(update, 3.2, pose !== 'indoors');
    assert.ok(Math.abs(follower.streetLook) < .001, pose);
    if (pose !== 'indoors') follower[pose] = false;
    advance(update, .6);
    assert.ok(follower.streetLook > .6, pose);
    advance(update, 1.25);
    assert.ok(Math.abs(follower.streetLook) < .05, 'the completed glance should relax');
  }
});
