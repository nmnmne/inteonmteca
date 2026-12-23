import { createDigitalBoundary } from './digital-boundary.js?v=holo-city-1';
import { createWallWordmark } from './wall-wordmark.js';
import * as THREE from "./vendor/three.module.js";
import { batchStaticDecoration } from './static-batches.js';
import { addFiveStoreyReference } from './five-storey-reference.js?v=lawn-pipe-correction-20261031';
import { addHouseRelief } from "./house14-relief.js?v=refinement-20261009-2";
import { addTowerReference } from './tower-reference.js?v=20261009-2';
import { facadeNormal } from "./facade-frame.js";
import { addRoof, createRoofPerches } from "./roof-geometry.js";
import {addNeighbourCourtyards} from './neighbour-courtyards.js';
import { addRoofWetness } from "./roof-wetness.js";
import { createYardMaterials } from "./materials.js";
import { facadeSpec, openingsForFacade } from "./models.js?v=refinement-20261009-2";
import { addHruDetails } from "./hru-details.js";
import { addRoadDetails } from "./road-details.js";
import { addCourtyardTrees, addLandscaping } from "./landscaping.js";
import { addUralskCourtyard } from './uralsk-courtyard.js';
import { addCourtyardClouds } from "./clouds.js";
import { addCourtyardFurniture } from './courtyard-furniture.js';
import { createRoofPigeons } from './roof-pigeons.js';
import { addCourtyardWeather } from "./courtyard-weather.js";
import { addReferenceUtilities, addUtilityStructures } from "./site-structures.js";
import { addGasPipes, addSiteEntrances } from "./site-details.js?v=five-storey-20261006-2";
import { fixedSunForLayout } from "./baked-lighting.js";

function outwardNormal(a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dz, -dx) || 1;
  return [-dz / length, dx / length];
}


function addWall(scene, solids, a, b, height, material, { lift = 0, facadeId = "unknown-facade", outset = 0 } = {}) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz) || 1;
  const overhang = 0.03;
  const span = length + overhang * 2;
  const normal = outwardNormal(a, b);
  material.side = THREE.DoubleSide;
  const geometry = new THREE.PlaneGeometry(span, height);
  const [tileWidth, tileHeight] = facadeSpec(facadeId).tileM;
  const uv = geometry.getAttribute("uv");
  for (let index = 0; index < uv.count; index += 1) {
    uv.setXY(index, uv.getX(index) * (span / tileWidth), uv.getY(index) * (height / tileHeight));
  }
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geometry, material);
  const gap = 0.02 + outset;
  mesh.position.set((a[0] + b[0]) / 2 + normal[0] * gap, lift + height / 2, (a[1] + b[1]) / 2 + normal[1] * gap);
  mesh.rotation.y = Math.atan2(normal[0], normal[1]);
  scene.add(mesh);
  solids.push(mesh);
  return mesh;
}

function collectOpenings(list, a, b, building, edgeIndex) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  if (length < (building.id === 'house-14' ? 2 : 8) || (building.floors || 0) < 2) return;
  const tx = dx / length;
  const tz = dz / length;
  const normal = facadeNormal(a, b, building.footprint);
  const plan = openingsForFacade(building, length, edgeIndex);
  for (const item of plan.windows) {
    list.windows.push({
      x: a[0] + tx * item.along + normal[0] * 0.08,
      y: item.y,
      z: a[1] + tz * item.along + normal[1] * 0.08,
      yaw: Math.atan2(normal[0], normal[1]),
      width: item.width,
      height: item.height,
    });
  }
  for (const item of plan.balconies) {
    list.balconies.push({
      x: a[0] + tx * item.along + normal[0] * 0.48,
      y: item.y,
      z: a[1] + tz * item.along + normal[1] * 0.48,
      yaw: Math.atan2(normal[0], normal[1]),
      width: item.width,
      depth: item.depth,
      railHeight: item.railHeight,
      nx: normal[0],
      nz: normal[1],
      variant: item.variant || "open",
    });
  }

}

function addOpeningMeshes(scene, materials, list) {
  const windowMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.05, 1.35),
    materials.window(),
    Math.max(1, list.windows.length),
  );
  const balconyMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 0.12, 0.75),
    materials.balcony(),
    Math.max(1, list.balconies.length),
  );
  const balconyRail = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 0.06, 0.06),
    materials.balcony(),
    Math.max(1, list.balconies.length),
  );
  const balconyPost = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.06, 0.86, 0.06),
    materials.balcony(),
    Math.max(1, list.balconies.length * 2),
  );
  const dummy = new THREE.Object3D();
  list.windows.forEach((item, index) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(0, item.yaw, 0);
    dummy.scale.set(item.width / 1.05, item.height / 1.35, 1);
    dummy.updateMatrix();
    windowMesh.setMatrixAt(index, dummy.matrix);
  });
  list.balconies.forEach((item, index) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(0, item.yaw, 0);
    dummy.scale.set(item.width / 1.5, 1, item.depth / 0.75);
    dummy.updateMatrix();
    balconyMesh.setMatrixAt(index, dummy.matrix);

    dummy.position.set(item.x + item.nx * (item.depth * 0.45), item.y + item.railHeight, item.z + item.nz * (item.depth * 0.45));
    dummy.rotation.set(0, item.yaw, 0);
    dummy.scale.set(item.width / 1.5, 1, 1);
    dummy.updateMatrix();
    balconyRail.setMatrixAt(index, dummy.matrix);

    for (const side of [-0.46, 0.46]) {
      dummy.position.set(
        item.x + item.nx * (item.depth * 0.45) + Math.cos(item.yaw) * item.width * side,
        item.y + item.railHeight * 0.5,
        item.z + item.nz * (item.depth * 0.45) - Math.sin(item.yaw) * item.width * side,
      );
      dummy.rotation.set(0, item.yaw, 0);
      dummy.scale.set(1, item.railHeight / 0.86, 1);
      dummy.updateMatrix();
      balconyPost.setMatrixAt(index * 2 + (side > 0 ? 1 : 0), dummy.matrix);
    }
  });
  windowMesh.count = list.windows.length;
  balconyMesh.count = list.balconies.length;
  balconyRail.count = list.balconies.length;
  balconyPost.count = list.balconies.length * 2;
  scene.add(windowMesh);
  scene.add(balconyMesh);
  scene.add(balconyRail);
  scene.add(balconyPost);
}

function edgeFrame(a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz) || 1;
  const tx = dx / length;
  const tz = dz / length;
  let nx = tz;
  let nz = -tx;
  const midX = (a[0] + b[0]) / 2;
  const midZ = (a[1] + b[1]) / 2;
  if (nx * -midX + nz * -midZ < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { tx, tz, nx, nz, length, yaw: Math.atan2(nx, nz) };
}

function pointOnEdge(frame, a, distance, y, offset) {
  return {
    x: a[0] + frame.tx * distance + frame.nx * offset,
    y,
    z: a[1] + frame.tz * distance + frame.nz * offset,
  };
}

function addCornerDetails(scene, materials, layout, street) {
  const nearA = layout.musicWall.segment[0];
  const nearB = layout.musicWall.segment[1];
  const blankA = layout.musicWall.blank[0];
  const blankB = layout.musicWall.blank[1];
  const near = edgeFrame(nearA, nearB);
  const blank = edgeFrame(blankA, blankB);
  addWall(scene, [], nearA, nearB, 0.9, materials.mineral(0xc4b6a2), { outset: 0.016 });
  addWall(scene, [], blankA, blankB, 0.9, materials.mineral(0xc4897a), { outset: 0.016 });
  if (street) return;

  const signCanvas = document.createElement("canvas");
  signCanvas.width = 128;
  signCanvas.height = 160;
  const signPaint = signCanvas.getContext("2d");
  signPaint.fillStyle = "#f7f4ee";
  signPaint.fillRect(0, 0, 128, 160);
  signPaint.fillStyle = "#1d4e89";
  signPaint.font = "700 96px sans-serif";
  signPaint.textAlign = "center";
  signPaint.fillText("14", 64, 112);
  const signMap = new THREE.CanvasTexture(signCanvas);
  signMap.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.7),
    new THREE.MeshBasicMaterial({ map: signMap }),
  );
  const signAt = pointOnEdge(near, nearA, Math.max(0.4, near.length - 0.55), 4.6, 0.2);
  sign.position.set(signAt.x, signAt.y, signAt.z);
  sign.rotation.y = near.yaw;
  scene.add(sign);

  const air = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.35), materials.paintedMetal(0xe7e4dc));
  const airAt = pointOnEdge(blank, blankA, 2.4, 2.7, 0.28);
  air.position.set(airAt.x, airAt.y, airAt.z);
  air.rotation.y = blank.yaw;
  scene.add(air);

}

function addPlayground(scene, materials, playground) {
  if (!playground) return;
  const metal = materials.paintedMetal(0x76856f);
  const wood = materials.flat(0x917859);
  const sand = materials.flat(0xc4ad79);
  const yellow = materials.paintedMetal(0xd6b34d);
  const box = playground.sandbox;
  if (box) {
    const half = box.size / 2;
    const board = 0.22;
    for (const [x, z, width, depth] of [
      [box.x, box.z - half + board / 2, box.size, board],
      [box.x, box.z + half - board / 2, box.size, board],
      [box.x - half + board / 2, box.z, board, box.size],
      [box.x + half - board / 2, box.z, board, box.size],
    ]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(width, box.height, depth), wood);
      rim.position.set(x, box.height / 2, z);
      scene.add(rim);
    }
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(box.size - board * 2, box.size - board * 2), sand);
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(box.x, box.height + 0.012, box.z);
    scene.add(fill);
  }
  const bars = playground.bars;
  if (bars) {
    const group = new THREE.Group();
    group.name = "courtyard-pullup-bars";
    group.position.set(bars.x, 0, bars.z);
    group.rotation.y = bars.yaw || 0;
    const span = bars.span || 4.2;
    const bay = span / bars.heights.length;
    for (let index = 0; index <= bars.heights.length; index++) {
      const height = Math.max(bars.heights[index - 1] || 0, bars.heights[index] || 0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, height, 8), metal);
      post.position.set(-span / 2 + index * bay, height / 2, 0);
      group.add(post);
    }
    bars.heights.forEach((height, index) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, bay, 8), metal);
      rail.position.set(-span / 2 + (index + .5) * bay, height, 0);
      rail.rotation.z = Math.PI / 2;
      group.add(rail);
    });
    scene.add(group);
  }
  const slide = playground.slide;
  if (slide) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(slide.width, 0.12, 1.15), yellow);
    deck.position.set(slide.x, slide.platform, slide.z);
    scene.add(deck);
    for (const side of [-0.42, 0.42]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, slide.platform, 8), metal);
      leg.position.set(slide.x + side * slide.width, slide.platform / 2, slide.z);
      scene.add(leg);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, slide.platform, 8), metal);
      rail.position.set(slide.x + side * slide.width, slide.platform + 0.3, slide.z - 0.2);
      scene.add(rail);
    }
    const chute = new THREE.Mesh(new THREE.BoxGeometry(slide.width * 0.72, 0.1, slide.length), yellow);
    chute.position.set(slide.x, slide.platform * 0.45, slide.z + slide.length * 0.45);
    chute.rotation.x = -0.35;
    scene.add(chute);
    for (let step = 0; step < 3; step += 1) {
      const stair = new THREE.Mesh(new THREE.BoxGeometry(slide.width * 0.75, 0.12, 0.34), wood);
      stair.position.set(slide.x, 0.15 + step * 0.22, slide.z - 0.62 - step * 0.28);
      scene.add(stair);
    }
  }
}

function pointInsideBoundary(x, z, ring) {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const a = ring[index];
    const b = ring[previous];
    const crosses = (a[1] > z) !== (b[1] > z);
    if (crosses && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function distanceToBoundary(x, z, ring) {
  let nearest = Infinity;
  for (let index = 0; index < ring.length; index += 1) {
    const a = ring[index];
    const b = ring[(index + 1) % ring.length];
    const abx = b[0] - a[0];
    const abz = b[1] - a[1];
    const lengthSq = abx * abx + abz * abz;
    const t = lengthSq > 0
      ? Math.max(0, Math.min(1, ((x - a[0]) * abx + (z - a[1]) * abz) / lengthSq))
      : 0;
    nearest = Math.min(nearest, Math.hypot(x - (a[0] + abx * t), z - (a[1] + abz * t)));
  }
  return nearest;
}

export function createYardScene(layout, fixedSun = fixedSunForLayout(layout), {
  progressive = false, origin = layout.spawn, passThroughBuildings = false, street = false,
} = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(fixedSun.skyColor);
  scene.fog = new THREE.Fog(fixedSun.fogColor, 90, 260);
  if (!street) addCourtyardClouds(scene);
  const materials = createYardMaterials();
  scene.userData.windowNight = materials.windowNight;
  const roofs = materials.roofs();
  const solids = [];

  const outside = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), materials.soil(1200, 1200));
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.05;
  outside.userData.bakedShadowCaster = false;
  scene.add(outside);

  const groundShape = new THREE.Shape();
  groundShape.moveTo(layout.walkable[0][0], -layout.walkable[0][1]);
  for (let index = 1; index < layout.walkable.length; index += 1) {
    groundShape.lineTo(layout.walkable[index][0], -layout.walkable[index][1]);
  }
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(groundShape), materials.asphalt());
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  const edgeEffect = street ? null : createDigitalBoundary(scene, layout, fixedSun, outside, [outside.material, ground.material], { passThroughBuildings });

  for (const surface of layout.surfaces || []) {
    const shape = new THREE.Shape();
    shape.moveTo(surface.polygon[0][0], -surface.polygon[0][1]);
    for (let index = 1; index < surface.polygon.length; index += 1) {
      shape.lineTo(surface.polygon[index][0], -surface.polygon[index][1]);
    }
    const material = surface.kind === "asphalt" ? materials.asphalt() : materials.concrete(1, 1);
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.025;
    scene.add(mesh);
  }
  addRoadDetails(scene, materials, layout.roads || []);
  addLandscaping(scene, materials, layout.landscaping);
  if (!street) {
    addCourtyardWeather(scene, layout, ground.material);
    addRoofWetness(scene, roofs);
  }
  const buildingStart = scene.children.length;
  const pendingDetails = [];
  const detailState = scene.userData.detailLoading = {
    status: 'loading', completed: [], total: layout.buildings.length,
  };
  for (const building of layout.buildings) {
    const ring = building.footprint;
    const openings = { windows: [], balconies: [], entrances: [] };
    const facadeId = building.facadeMaterialId || "unknown-facade";
    // Distant silhouettes and collision walls exist on the first frame. Their
    // procedural facade maps and dense balcony geometry follow nearest first.
    const facade = progressive
      ? new THREE.MeshStandardMaterial({ color: facadeSpec(facadeId).baseColor })
      : materials.facade(facadeId);
    const walls = [];
    for (let index = 0; index < ring.length; index += 1) {
      const a = ring[index];
      const b = ring[(index + 1) % ring.length];
      const mesh = addWall(scene, solids, a, b, building.heightM, facade, { facadeId });
      walls.push(mesh);
      const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.2;
      const music = layout.musicWall;
      const onSegment = (same(a, music.segment[0]) && same(b, music.segment[1])) || (same(a, music.segment[1]) && same(b, music.segment[0]));
      const isMusic = building.id === music.buildingId && onSegment;
      if (building.id === music.buildingId && onSegment) mesh.name = "music-wall";
      if (!isMusic && building.id !== 'tower-34' && !building.facadeProject?.referenceStyle && !building.facadeProject?.reliefSections?.some(section => section.edgeIndex === index)) collectOpenings(openings, a, b, building, index);
    }
    addRoof(scene, building, roofs);
    pendingDetails.push({ building, add() {
      if (progressive) {
        const textured = materials.facade(facadeId);
        textured.side = THREE.DoubleSide;
        for (const wall of walls) {
          // Keep the digital-boundary shader attached to the existing material.
          wall.material.color.copy(textured.color);
          wall.material.map = textured.map;
          wall.material.bumpMap = textured.bumpMap;
          wall.material.bumpScale = textured.bumpScale;
          wall.material.roughnessMap = textured.roughnessMap;
          wall.material.roughness = textured.roughness;
          wall.material.metalness = textured.metalness;
          wall.material.needsUpdate = true;
        }
      }
      const start = scene.children.length;
      addHouseRelief(scene, solids, materials, layout, building);
      if (building.id === 'tower-34') addTowerReference(scene, materials, building);
      addFiveStoreyReference(scene, materials, building);
      addOpeningMeshes(scene, materials, openings);
      addHruDetails(scene, materials, openings);
      scene.children.slice(start).forEach(mesh => { mesh.userData.digitalBuilding = true; });
      detailState.completed.push(building.id);
    } });
  }
  scene.children.slice(buildingStart).forEach(mesh => { mesh.userData.digitalBuilding = true; });
  const addNearestDetails = (position) => {
    pendingDetails.sort((a, b) => distanceToBoundary(position.x, position.z, a.building.footprint)
      - distanceToBoundary(position.x, position.z, b.building.footprint));
    pendingDetails.shift()?.add();
    detailState.status = pendingDetails.length ? 'loading' : 'ready';
  };
  if (progressive) addNearestDetails(origin);
  else while (pendingDetails.length) addNearestDetails(origin);
  addUtilityStructures(scene, materials, layout.utilityStructures || []);
  addReferenceUtilities(scene, materials);
  addSiteEntrances(scene, materials, layout);
  addGasPipes(scene, layout, materials);

  addCornerDetails(scene, materials, layout, street);

  const near = edgeFrame(layout.musicWall.segment[0], layout.musicWall.segment[1]);
  const logoAt = pointOnEdge(near, layout.musicWall.segment[0], 5.6, 1.9, 0.2);
  const logo = street ? null : createWallWordmark({ clock: () => scene.userData.animationTimeMs ?? performance.now() });
  if (logo) {
    logo.position.set(logoAt.x, logoAt.y, logoAt.z);
    logo.rotation.y = near.yaw;
    scene.add(logo);
    solids.push(logo);
  }

  addPlayground(scene, materials, layout.playground);
  addCourtyardFurniture(scene, materials, layout.obstacles);
  addCourtyardTrees(scene, materials, (layout.circles || []).filter(item => item.id.startsWith('tree-')));
  addUralskCourtyard(scene, layout, materials, {walkable: street});
  // Offline depth textures are loaded explicitly by main.js after geometry construction.

  scene.add(new THREE.AmbientLight(fixedSun.ambientColor || 0xfff6ea, fixedSun.ambientIntensity));
  scene.add(new THREE.HemisphereLight(fixedSun.hemisphereSkyColor || 0xbfd8ee, fixedSun.hemisphereGroundColor || 0x8d7048, fixedSun.hemisphereIntensity));
  const sun = new THREE.DirectionalLight(fixedSun.sunColor || 0xfff1d6, fixedSun.sunIntensity);
  sun.position.set(
    fixedSun.sunVectorXYZ[0] * 84,
    fixedSun.sunVectorXYZ[1] * 84,
    fixedSun.sunVectorXYZ[2] * 84,
  );
  scene.add(sun);

  const neighbours = addNeighbourCourtyards(scene,layout,ground);
  edgeEffect?.setNeighbours(neighbours);
  batchStaticDecoration(scene, solids);
  const perches = createRoofPerches(layout);
  if (street) perches.push(
    {x:-2.2, y:7.64, z:21.8, heading:1.04},
    {x:-8.77, y:.53, z:13.33, heading:-1.34},
    {x:-8.25, y:.53, z:13.04, heading:2.55},
    {x:-9.29, y:.53, z:13.63, heading:-1.74}
  );
  const roofPigeons = createRoofPigeons(perches);
  scene.add(roofPigeons.group);
  edgeEffect?.attachBuildings();

  const loadNextDetail = (position = origin) => {
    if (!pendingDetails.length) return false;
    const start = scene.children.length;
    addNearestDetails(position);
    // Batch each new block before displaying it, retaining existing batches.
    batchStaticDecoration(scene, solids, 24, start);
    edgeEffect?.attachBuildings();
    return pendingDetails.length > 0;
  };
  return { scene, solids, logo, edgeEffect, loadNextDetail, roofPigeons, materials, sun };
}

export function drawScheme(canvas, layout) {
  const view = canvas.getContext("2d");
  const base = document.createElement("canvas");
  const context = base.getContext("2d");
  const points = [
    ...layout.walkable,
    ...layout.buildings.flatMap((building) => building.footprint),
    ...(layout.utilityStructures || []).flatMap((structure) => structure.footprint),
    ...(layout.roads || []).flatMap((road) => road.centerline),
  ];
  const xs = points.map((point) => point[0]);
  const zs = points.map((point) => point[1]);
  const minX = Math.min(...xs) - 12;
  const maxX = Math.max(...xs) + 12;
  const minZ = Math.min(...zs) - 12;
  const maxZ = Math.max(...zs) + 12;
  // Bake once at a bounded resolution, then crop the player's neighbourhood.
  const radiusM = 45;
  const scale = Math.min(4, 2048 / Math.max(maxX - minX, maxZ - minZ));
  base.width = Math.ceil((maxX - minX) * scale);
  base.height = Math.ceil((maxZ - minZ) * scale);
  const mapX = (x) => (x - minX) * scale;
  const mapZ = (z) => (z - minZ) * scale;
  const trace = (ring) => {
    context.beginPath();
    ring.forEach((point, index) => {
      const x = mapX(point[0]);
      const y = mapZ(point[1]);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
  };
  context.fillStyle = "#50574c";
  context.fillRect(0, 0, base.width, base.height);
  trace(layout.walkable);
  context.fillStyle = "rgba(141, 112, 72, 0.72)";
  context.fill();
  for (const patch of layout.landscaping?.patches || []) {
    trace(patch.polygon);
    for (const hole of patch.holes || []) {
      hole.forEach(([x,z],i) => i ? context.lineTo(mapX(x),mapZ(z)) : context.moveTo(mapX(x),mapZ(z)));
      context.closePath();
    }
    context.fillStyle = '#818660';
    context.fill('evenodd');
    context.strokeStyle = '#b1ada0';
    context.lineWidth = 1;
    context.stroke();
  }
  for (const road of layout.roads || []) {
    if (road.render === false || !road.centerline?.length) continue;
    context.beginPath();
    road.centerline.forEach((point, index) => {
      const x = mapX(point[0]);
      const y = mapZ(point[1]);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.strokeStyle = "rgba(79, 76, 69, 0.8)";
    context.lineWidth = Math.max(2, road.widthM * scale);
    context.stroke();
  }
  for (const building of layout.buildings) {
    trace(building.footprint);
    context.fillStyle = building.roof === "red" ? "rgba(163, 74, 58, 0.82)" : building.id === layout.musicWall.buildingId ? "rgba(217, 210, 196, 0.82)" : "rgba(141, 146, 152, 0.82)";
    context.fill();
  }
  for (const structure of layout.utilityStructures || []) {
    trace(structure.footprint);
    context.fillStyle = "rgba(102, 102, 95, 0.82)";
    context.fill();
  }
  context.strokeStyle = "rgba(47, 107, 58, 0.9)";
  context.lineWidth = 2;
  trace(layout.walkable);
  context.stroke();
  const drawMarker = (x, z, yaw) => {
    const size = radiusM * 2 * scale;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    view.clearRect(0, 0, canvas.width, canvas.height);
    view.save();
    view.beginPath();
    view.arc(cx, cy, Math.min(cx, cy), 0, Math.PI * 2);
    view.clip();
    view.fillStyle = "#50574c";
    view.fillRect(0, 0, canvas.width, canvas.height);
    view.drawImage(base, mapX(x) - size / 2, mapZ(z) - size / 2, size, size, 0, 0, canvas.width, canvas.height);
    // North stays up; the arrow shows viewing direction without spinning labels.
    view.translate(cx, cy);
    view.rotate(yaw);
    const marker = canvas.width * .032;
    view.beginPath();
    view.moveTo(0, -marker * 1.4);
    view.lineTo(marker, marker);
    view.lineTo(0, marker * .45);
    view.lineTo(-marker, marker);
    view.closePath();
    view.lineWidth = canvas.width * .009;
    view.strokeStyle = "rgba(15, 20, 18, .9)";
    view.stroke();
    view.fillStyle = "#fff";
    view.fill();
    view.restore();
  };
  return { drawMarker };
}
