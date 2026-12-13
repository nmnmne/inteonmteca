const assert = require('node:assert/strict');
const test = require('node:test');

test('each view skips only the off-screen tail of the flock and restores all instance IDs', async () => {
  const THREE = await import('../yard/vendor/three.module.js');
  const {createCrowModels} = await import('../yard/crow-models.js');
  const models = createCrowModels(null, 4);
  const mesh = models.group.getObjectByName('crow-plumage');
  const camera = new THREE.PerspectiveCamera(90, 1, .1, 70);
  const matrix = new THREE.Matrix4();
  // Instance 2 is just outside the edge, but its near wing can reach into view.
  for (const [id, x, z] of [[0,-100,-10], [1,0,-10], [2,11.3,-10], [3,0,10]]) {
    mesh.setMatrixAt(id,matrix.makeTranslation(x,0,z));
  }
  models.group.position.set(5,0,0);
  models.group.updateMatrixWorld();
  camera.position.set(5,0,0);
  function drawAt(yaw) {
    camera.rotation.y=yaw;
    camera.updateMatrixWorld();
    mesh.onBeforeRender(null,null,camera);
    const submitted=mesh.count;
    mesh.onAfterRender();
    assert.equal(mesh.count,4,'the next view, shadows and raycasts can see all slots');
    return submitted;
  }
  assert.equal(drawAt(0),3,'the partially visible bird keeps its own slot');
  assert.equal(drawAt(Math.PI),4,'the reverse view can see the last bird');
  camera.position.y=100;
  assert.equal(drawAt(0),0,'a clear view submits no plumage');
  mesh.count=1;
  mesh.onBeforeRender(null,null,camera);
  mesh.onAfterRender();
  assert.equal(mesh.count,1,'a shorter caller-specified flock is preserved');
  models.dispose();
});

test('a render view compacts interleaved birds and changes feather detail with projected size',async()=>{
  const T=await import('../yard/vendor/three.module.js');
  const {createCrowModels}=await import('../yard/crow-models.js');
  const scene=new T.Scene(), models=createCrowModels(null,5);
  const camera=new T.PerspectiveCamera(60,1,.05,160), transform=new T.Matrix4();
  const source=models.group.getObjectByName('crow-plumage');
  const near=source.getObjectByName('crow-near-plumage'), far=source.getObjectByName('crow-distant-plumage');
  const previous=scene.onBeforeRender;
  scene.add(models.group);
  for (const [i,x,z] of [[0,0,-80],[1,80,-3],[2,0,-4],[3,80,40],[4,2,-30]]) {
    source.setMatrixAt(i,transform.makeTranslation(x,0,z));
    source.geometry.attributes.crowStride.setXYZW(i,i,0,0,0);
  }
  scene.updateMatrixWorld(); camera.updateMatrixWorld();
  const renderer={getDrawingBufferSize:v=>v.set(500,500)};
  function draw(view=camera) {scene.onBeforeRender(renderer,scene,view,null);}
  draw();
  assert.equal(near.count,1); assert.equal(far.count,2);
  assert.equal(near.geometry.attributes.crowStride.getX(0),2);
  assert.equal(far.geometry.attributes.crowStride.getX(1),4);
  assert.ok(far.geometry.index.count<source.geometry.index.count*.25);
  near.getMatrixAt(0,transform); assert.equal(transform.elements[14],-4);
  source.onBeforeRender(renderer,scene,camera); assert.equal(source.count,0);
  source.onAfterRender(); assert.equal(source.count,5);
  camera.position.z=-77; camera.updateMatrixWorld(); draw();
  assert.equal(near.count,1); assert.equal(near.geometry.attributes.crowStride.getX(0),0);
  assert.equal(far.visible,false);
  camera.position.set(0,0,0); camera.lookAt(80,0,-3); camera.updateMatrixWorld();
  const other=new T.PerspectiveCamera(60,1,.05,160);
  other.updateMatrixWorld();
  draw(new T.ArrayCamera([other,camera]));
  assert.equal(near.count+far.count,5,'stereo keeps birds seen by either eye');
  models.dispose();
  assert.equal(scene.onBeforeRender,previous);
});
