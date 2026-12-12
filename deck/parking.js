import * as T from "./three.js";
import {canvasMap} from "./surfaces.js";

export function loadCars() {
  const loader = new T.GLTFLoader();
  return Promise.all(["realistic-modern-car","red-crossover-suv"].map(async name=>{
    const {scene} = await loader.loadAsync(new URL(name+".glb",import.meta.url).href);
    const mesh = scene.getObjectByName("Mesh");
    mesh.geometry.computeBoundingBox();
    mesh.material.roughness = .75;
    mesh.material.envMapIntensity = 1.6;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }));
}

export function parkCars(scene,cars,positions) {
  const contact = canvasMap(128,256,(ctx,w,h)=>{
    ctx.filter="blur(10px)";
    ctx.fillStyle="#000e";
    ctx.fillRect(22,31,w-44,h-62);
  });
  const shade = new T.Mesh(new T.PlaneGeometry(3.05,6.1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false}));
  const plate = canvasMap(256,128,(ctx,w,h)=>{
    ctx.fillStyle = "#f2f0e4";
    ctx.fillRect(0,0,w,h);
    ctx.fillStyle = "#22457b";
    ctx.font = "bold 23px Arial";
    ctx.textAlign="center";
    ctx.fillText("ONTARIO",128,28);
    ctx.font = "bold 62px Arial";
    ctx.fillText("TO   416",128,96);
  });
  const licence = new T.Mesh(new T.PlaneGeometry(.32,.16),new T.MeshStandardMaterial({map:plate}));
  const rearLight = new T.Mesh(new T.PlaneGeometry(.37,.084),
    new T.MeshStandardMaterial({color:0x94101b,emissive:0x360409,roughness:.22}));
  const colours = [0xf5f7ff,0x53687a,0xffffff,0x1f2b37,0xbac2c5,0xeddfcc];
  positions.forEach(([x,z,angle],i)=>{
    const suv = i%4===0;
    const car = cars[suv?1:0].clone();
    car.material=car.material.clone();
    if (!suv) car.material.color.setHex(colours[i%colours.length]);
    car.scale.setScalar(suv ? 2.16 : 2.39);
    car.position.set(x,.018-car.geometry.boundingBox.min.y*car.scale.y,z);
    car.rotation.y=angle+Math.PI;
    // seat the details against the actual tailgate of each imported model
    const scale = car.scale.x;
    for (const side of [-1,0,1]) {
      const start = new T.Vector3(side*.63/scale,side ? .056 : -.005,-1.2);
      const ray = new T.Raycaster(start,new T.Vector3(0,0,1));
      const hit = ray.intersectObject(cars[suv?1:0],false)[0];
      if (!hit) continue;
      const detail = (side ? rearLight : licence).clone();
      detail.scale.setScalar(1/scale);
      detail.position.copy(hit.point);
      detail.position.z-=.014;
      detail.rotation.y = Math.PI-side*.23;
      car.add(detail);
    }
    const shadow = shade.clone();
    shadow.position.set(x,.032,z);
    shadow.rotation.y=angle;
    scene.add(car,shadow);
  });
}

// curved front panel in vehicle space so the reflections turn with the car
export function driverHood() {
  const mesh = new T.PlaneGeometry(1,1,112,32);
  const points = mesh.attributes.position;
  for (let i=0;i<points.count;i++) {
    const t = points.getX(i)*2;
    const s = points.getY(i)+.5;
    const edge = Math.abs(t);
    const crease = Math.exp(-((edge-.62-.18*s)**2)/.007);
    const arch = Math.exp(-((edge-.89)**2)/.009);
    const forward = .65+s*(1.41-.28*edge**4);
    const height = .91-.068*s-.127*s**5-.09*edge**4+.021*crease+.058*arch-.167*edge**30;
    points.setXYZ(i,.26+t*(.97-.06*s),height,-forward);
  }
  mesh.computeVertexNormals();
  const paint = new T.MeshStandardMaterial({color:0x3d566a,metalness:.86,roughness:.122,envMapIntensity:1.36});
  const hood = new T.Mesh(mesh,paint);
  hood.receiveShadow=true;
  return hood;
}
