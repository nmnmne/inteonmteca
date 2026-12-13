const test = require('node:test');
const assert = require('node:assert/strict');
const layout = require('../yard/data/site-layout.json');

async function setup() {
  const THREE=await import('../yard/vendor/three.module.js');
  const {createYardNeighbours}=await import('../yard/yard-neighbours.js');
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(54,16/9,.05,160);
  return {camera, ...createYardNeighbours(scene,layout)};
}

test('adults, youth, dogs and cats follow clear sidewalk runs throughout the block and its eight neighbours', async () => {
  const {actors,camera,group,update}=await setup();
  const {isWalkable}=await import('../yard/navigation.js');
  assert.deepEqual(new Set(actors.map(a=>a.kind)),new Set(['adult','youth','cat','dog']));
  assert.equal(new Set(actors.map(a=>a.ox+','+a.oz)).size,9);
  assert.equal(group.userData.dynamicYard,true);
  assert.ok(group.children.every(mesh=>mesh.isInstancedMesh));
  assert.ok(group.children.length<=8);
  const before=actors.map(a=>[a.x,a.z]);
  for(let i=0;i<200;i++) update(.04,camera,3);
  assert.ok(actors.filter((a,i)=>Math.hypot(a.x-before[i][0],a.z-before[i][1])>.1).length>actors.length*.60);
  assert.ok(actors.every(a=>isWalkable(layout,a.x-a.ox,a.z-a.oz,.32)));
});

test('distant coats and animals keep their joint poses when their full geometry comes into view',async()=>{
  const {actors,camera,group,update}=await setup();
  for (const kind of ['adult','dog','cat']) {
    const actor=actors.find(a=>a.kind===kind);
    const mesh=group.children[actor.profile], coarse=mesh.geometry;
    camera.position.set(actor.x,.75,actor.z+2.5);
    camera.lookAt(actor.x,actor.y*.7,actor.z);
    update(0,camera,5);
    assert.ok(mesh.visible && mesh.count>0);
    assert.ok(coarse.index.count<mesh.geometry.index.count*.30);
    assert.equal(coarse.attributes.frontLegs,mesh.geometry.attributes.frontLegs);
    assert.equal(coarse.attributes.motion,mesh.geometry.attributes.motion);
  }
});

test('at least half of people in view turn to face the camera without moving or steering the camera', async () => {
  const {actors,camera,update}=await setup();
  for (const person of actors.filter(a=>a.kind==='adult').slice(0,4)) {
    camera.position.set(person.x+3,1.35,person.z+5);
    camera.lookAt(person.x,1.15,person.z);
    const position=camera.position.clone(),orientation=camera.quaternion.clone();
    for(let i=0;i<100;i++) update(.035,camera,7);
    const seen=actors.filter(a=>a.visible && (a.kind==='adult'||a.kind==='youth'));
    assert.ok(seen.length);
    const facing=seen.filter(a=>{
      const desired=Math.atan2(camera.position.x-a.x,camera.position.z-a.z);
      return a.looking && Math.cos(desired-a.heading-a.head)>.8;
    });
    assert.ok(facing.length>=Math.ceil(seen.length/2),`${facing.length}/${seen.length} people facing viewer`);
    assert.ok(camera.position.equals(position) && camera.quaternion.equals(orientation));
  }
});
