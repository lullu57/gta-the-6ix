import * as T from "./three.js";

export function randomStream(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}

export function canvasMap(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const map = new T.CanvasTexture(canvas);
  map.flipY = false;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

const signs = {
  rogers: ["ROGERS CENTRE", "#db1726", "#bdbbb1", 8],
  aquarium: ["Ripley’s   AQUARIUM OF CANADA", "#143864", "#d8e1e5", 6],
  banner: ["TORONTO", "#fafaff", "#093273", 0.4],
  parking: ["P", "#1e704e", "#fff", 0.68],
  bremner: ["Bremner  Blvd", "#fff", "#13558b", 4.6],
  rees: ["Rees  St", "#fff", "#13558b", 4.6],
  simcoe: ["Lower Simcoe  St", "#fff", "#13558b", 4.6],
};
for (const [name, label] of Object.entries({
  front:"Front St W", spadina:"Spadina Ave", york:"York St", quay:"Queens Quay W",
  bluejays:"Blue Jays Way", lakeshore:"Lake Shore Blvd W", navywharf:"Navy Wharf Ct", harbour:"Harbour St",
})) signs[name] = [label,"#fff","#13558b",4.6];
for (let i = 5; i <= 9; i++) signs["gate"+i] = ["GATE   "+i, "#fff", "#0d326c", 4.6];

function lettering([text, ink, background, ratio]) {
  return canvasMap(Math.round(256*ratio), 256, (ctx,w,h) => {
    ctx.fillStyle = background;
    ctx.fillRect(0,0,w,h);
    if (text === "TORONTO") {
      ctx.fillStyle = "#006fb2";
      ctx.beginPath();
      ctx.moveTo(0,0); ctx.lineTo(0,h); ctx.lineTo(w,h*.65); ctx.fill();
      ctx.fillStyle = "white";
      ctx.beginPath(); ctx.arc(w*.5,h*.22,w*.32,0,2*Math.PI); ctx.fill();
      ctx.fillStyle = "#da2837";
      ctx.font = "bold 42px Georgia";
      ctx.fillText("T",w*.35,h*.28);
      ctx.translate(w*.5,h*.65);
      ctx.rotate(-Math.PI/2);
      ctx.font = "bold 30px Arial";
      ctx.fillStyle = ink;
      ctx.textAlign = "center";
      ctx.fillText(text,0,10,h*.59);
      return;
    }
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.font = "bold "+(text === "ROGERS CENTRE" ? 242 : 172)+"px Arial";
    if (text === "ROGERS CENTRE") {
      ctx.shadowColor = "#372621";
      ctx.shadowOffsetY = 9;
      ctx.shadowOffsetX = -5;
      ctx.shadowBlur = 7;
      ctx.fillText(text,w*.5,h*.82,w*.96);
    } else {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.strokeRect(9,9,w-18,h-18);
      ctx.fillText(text,w*.5,h*.72,w*.89);
    }
  });
}

function windows(name) {
  const random = randomStream(758);
  const large = ["stadiumglass","entryglass","door"].includes(name);
  const cols = large ? 4 : 16, rows = large ? 2 : 9;
  const wall = {sand:"#bbb2a2",balcony:"#adc0c8",slate:"#485960",facade:"#8e999b"}[name] ?? "#82959e";
  return canvasMap(cols*64,rows*96,(ctx,w,h) => {
    ctx.fillStyle = wall;
    ctx.fillRect(0,0,w,h);
    for (let x=0; x<w; x+=64) for (let y=0; y<h; y+=96) {
      const gap = large ? 3 : name==="sand" ? 11 : 5;
      const frame = large ? 5 : name==="balcony" ? 23 : 14;
      const grey = random()*25;
      const gradient = ctx.createLinearGradient(0,y,0,y+96);
      gradient.addColorStop(0, "rgb("+(22+grey)+" "+(43+grey)+" "+(54+grey)+")");
      gradient.addColorStop(1, "rgb("+(63+grey)+" "+(92+grey)+" "+(107+grey)+")");
      ctx.fillStyle = gradient;
      ctx.fillRect(x+gap,y+frame,64-gap-2,96-frame-2);
      if (!large && random()<.36) {
        ctx.fillStyle = random()<.86 ? "#bdc1bc85" : "#ffc477a0";
        ctx.fillRect(x+gap,y+frame,62-gap,random()*(94-frame));
      }
      ctx.fillStyle = "#101e2c9c";
      ctx.fillRect(x,y,64,4);
      ctx.fillRect(x+gap,y+frame,62-gap,large?3:10);
      if (name==="balcony") {
        ctx.fillStyle = "#95afb999";
        ctx.fillRect(x,y+68,64,29);
        ctx.fillStyle = "#273647";
        ctx.fillRect(x,y+65,64,3);
        ctx.fillStyle = "#cfd2cc";
        ctx.fillRect(x,y,64,6);
      }
    }
  });
}

export async function textures() {
  const loader = new T.TextureLoader();
  const entries = {};
  const pending = [];
  function add(name,file,colour) {
    pending.push(loader.loadAsync(new URL("materials/"+file+".jpg", import.meta.url).href).then(map=>{
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.flipY = false;
      map.anisotropy = 8;
      if (colour) map.colorSpace = T.SRGBColorSpace;
      entries[name] = map;
    }));
  }
  for (const [key,name] of Object.entries({road:"asphalt_02", paving:"concrete_pavement_02",
    concrete:"concrete_wall_004", brick:"red_brick_03",grass:"grass_path_2"})) {
    add(key,name+"_Diffuse",true);
    if (key !== "grass") add(key+"Normal",name+"_nor_gl",false);
  }
  add("leaves","tree_small_02_leaves_diff",true);
  add("opacity","tree_small_02_leaves_alpha",false);
  add("bark","tree_small_02_branch_diff",true);
  await Promise.all(pending);
  return entries;
}

export function applyMaterials(model,maps) {
  function surface(map,colour,amount=.55) {
    return {color:colour,map:maps[map],normalMap:maps[map+"Normal"],normalScale:new T.Vector2(amount,amount)};
  }
  const settings = {
    asphalt:{...surface("road",0x92989d,.5),roughness:.63},
    white:surface("road",0xffffff,.2), yellow:surface("road",0xffae18,.2),
    gutter:surface("concrete",0x999694), stone:surface("concrete",0xc3c0bb),
    concrete:surface("concrete",0xe7dfd1),tower:surface("concrete",0xe9e4da,.16),
    path:surface("paving",0xe7e2dc), brick:surface("brick",0xffffff),
    lake:{color:0x195667,roughness:.25,metalness:.31,envMapIntensity:1.3},
    grass:{map:maps.grass,color:0x92ab6f}, roof:{color:0xedeff0,roughness:.6,metalness:.16},
    steel:{color:0x9ba3a7,metalness:.64,roughness:.36}, seam:{color:0x575451},
    roofedge:{color:0xbdc4c7,metalness:.5}, rim:{color:0xd5d8d8,metalness:.33,roughness:.38},
    dark:{color:0x22262b}, lift:{color:0x28343a,metalness:.5},
    glass:{color:0x20303d,metalness:.61,roughness:.14},
    navy:{color:0x1b3345},cladding:{color:0x80909b,metalness:.63,roughness:.48},
    wood:{map:maps.bark,color:0xb47d5c},hedge:{map:maps.grass,color:0x759755},drain:{color:0x292b29}, vent:{color:0x41474b},red:{color:0xc92e2c},
    beacon:{color:0xef3019,emissive:0xff240e},green:{color:0x07e581,emissive:0x02f964,emissiveIntensity:2},
    amber:{color:0xffae08},ivory:{color:0xf6f5e9},
  };
  for (const key of ["white","yellow"]) {
    // paint follows the aggregate roughness but stays visible against dark pavement
    settings[key].color = new T.Color(settings[key].color).multiplyScalar(4.8);
  }
  for (const key of ["entryglass","stadiumglass","door","balcony","facade","sand","slate"]) {
    settings[key] = {map:windows(key),metalness:.65,roughness:.115,envMapIntensity:1.15};
  }
  for (const [key,design] of Object.entries(signs)) settings[key] = {map:lettering(design)};
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const name = mesh.material.name;
    if (!settings[name]) throw new Error("Missing surface "+name);
    mesh.material.dispose();
    mesh.material = new T.MeshStandardMaterial({roughness:.81,side:T.DoubleSide,...settings[name]});
    if (["rogers","parking","aquarium","banner"].includes(name)) mesh.material.side = 0;
    mesh.castShadow = !["asphalt","white","yellow","grass","path","gutter","lake"].includes(name);
    mesh.receiveShadow = true;
  });
}
