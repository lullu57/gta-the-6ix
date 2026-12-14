// EXACT=/path/to/expo-exact node scene/bench-surface-browser.mjs /path/to/baseline
import { resolve } from "node:path";
const { chromium } = await import(resolve(
  process.env.EXACT ?? resolve(".exact/checkout"), "node_modules/playwright-core/index.mjs",
));
const baseline = resolve(process.argv[2], "deck/spatial.js");
const browser = await chromium.launch({executablePath:process.env.CHROME});
try {
  const page=await browser.newPage();
  const {createServer}=await import('node:http');
  const {createReadStream}=await import('node:fs');
  const server=createServer((req,res)=>{
    if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html>');}
    if(!['/baseline.js','/spatial.js','/three.js','/bremner.glb'].includes(req.url)){res.writeHead(404);return res.end();}
    res.setHeader('Content-Type',req.url.endsWith('.glb')?'model/gltf-binary':'text/javascript');
    return createReadStream(req.url==='/baseline.js'?baseline:'deck'+req.url).pipe(res);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  server.unref();
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  console.log(browser.version(),await page.evaluate(async()=>{
    const {Scene,GLTFLoader}=await import('/three.js');
    const {scene}=await new GLTFLoader().loadAsync('/bremner.glb');
    const path=scene.getObjectByName('path');
    const versions=[(await import('/baseline.js')).surfaceHeight,(await import('/spatial.js')).surfaceHeight];
    const times=[[],[]],first=[];
    const samples=[];
    for(let j=0;j<26;j++){
      for(const i of j%2?[1,0]:[0,1]){
        const source = new Scene();
        source.add(path.clone());
        const start=performance.now();
        const h=versions[i](source);
        samples[i]=h(21.745,-268.604);
        const elapsed=performance.now()-start;
        if(!j)first.push(elapsed);
        if(j>=5)times[i].push(elapsed);
      }
    }
    if(samples[0]!==samples[1]) throw Error("Spawn heights differ");
    const [before,after]=times.map(t=>t.sort((a,b)=>a-b)[10]);
    return {before,after,speedup:before/after,first,spawnHeight:samples[0]};
  }));
}finally{await browser.close()}
