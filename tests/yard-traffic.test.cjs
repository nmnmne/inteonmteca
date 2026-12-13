const test = require('node:test');
const assert = require('node:assert/strict');
const layout = require('../yard/data/site-layout.json');

function inHouse(x, z, polygon) {
  let interior = false;
  for (let i=0, j=polygon.length-1;i<polygon.length;j=i++) {
    const [ax,az]=polygon[i], [bx,bz]=polygon[j];
    if ((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax) interior=!interior;
  }
  return interior;
}

test('two tuned cars circulate independently on the mapped drives and corner without entering the houses',async()=>{
  const {createYardTraffic}=await import('../yard/yard-traffic.js');
  const THREE=await import('../yard/vendor/three.module.js');
  let seed=1123;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera();
  const traffic=createYardTraffic(scene,layout,random), visited=new Set(), houses=new Set();
  assert.deepEqual(traffic.actors.map(actor=>actor.id),['vaz-2109','bmw-320-e36']);
  const cars=traffic.actors.map(actor=>traffic.group.getObjectByName(actor.id));
  let drifted=false, looked=false;
  for(let i=0;i<60*15*10;i++) {
    traffic.update(.1,camera,7);
    const [a,b]=traffic.actors;
    assert.ok(a.position.distanceTo(b.position)>1.95,'oncoming traffic keeps separate lanes');
    for (const [j,car] of cars.entries()) {
      const {x,z}=car.position,yaw=car.rotation.y;
      if(i%10===0) {
        visited.add(Math.round(x/8)+','+Math.round(z/8));
        for(const house of layout.buildings) {
          if(house.footprint.some(([bx,bz])=>Math.hypot(x-bx,z-bz)<26)) houses.add(house.id);
          for(const [u,v] of [[-.9,-2],[-.9,2],[.9,2],[.9,-2]]) {
            assert.equal(inHouse(x+Math.cos(yaw)*u+Math.sin(yaw)*v,
              z-Math.sin(yaw)*u+Math.cos(yaw)*v,house.footprint),false,house.id);
          }
        }
      }
      drifted ||= Math.abs(car.rotation.z)>.004;
      looked ||= Math.abs(car.getObjectByName(traffic.actors[j].id+'-driver').rotation.y)>.2;
    }
  }
  assert.ok(drifted && looked);
  assert.ok(visited.size>100);
  assert.equal(houses.size,layout.buildings.length);
  camera.position.set(1e5,100,1e5); traffic.update(.1,camera,1);
  assert.ok(cars.every(car=>!car.visible));
});

test('distant wheel silhouettes and left and right indicators follow the live drive',async()=>{
  const {createYardTraffic}=await import('../yard/yard-traffic.js');
  const THREE=await import('../yard/vendor/three.module.js');
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera();
  const traffic=createYardTraffic(scene,layout,()=>.46);
  const car=traffic.group.getObjectByName('vaz-2109');
  const wheels=car.getObjectByName('vaz-2109-wheels');
  camera.position.copy(car.position);
  traffic.update(0,camera,3);
  const near=wheels.geometry.index.count;
  camera.position.x+=80;
  traffic.update(0,camera,3);
  assert.ok(wheels.geometry.index.count<near/3);
  const shader={uniforms:{},vertexShader:'#include <color_vertex>'};
  car.getObjectByName('vaz-2109-running-lights').material.onBeforeCompile(shader);
  const seen=new Set(), lights=shader.uniforms.indicators.value;
  for(let i=0;i<1800;i++) {
    camera.position.copy(car.position);
    traffic.update(.1,camera,3);
    assert.ok(!(lights.x && lights.y));
    seen.add(lights.x?'left':lights.y?'right':'off');
  }
  assert.deepEqual(seen,new Set(['left','right','off']));
});
