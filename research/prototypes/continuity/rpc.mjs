// node rpc.mjs LAB DEV METHOD JSON  -> calls server RPC as owner
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const [lab, dev, method, params] = process.argv.slice(2);
const s = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${lab}/lab.json`));
let cookie="";
const call=async(m,p,b)=>{const r=await fetch(`${s.origin}${p}${p.includes("?")?"&":"?"}appVersion=${s.version}`,{method:m,headers:{origin:s.origin,cookie,...(b?{"content-type":"application/json"}:{})},body:b&&JSON.stringify(b)});const t=await r.text();cookie=r.headers.getSetCookie()[0]?.split(";")[0]??cookie;return {status:r.status,body:t}};
await call("POST","/api/login",{password:s.password});
const d=JSON.parse((await call("GET","/api/devices")).body).devices;
if(method==="devices"){console.log(JSON.stringify(d.map(x=>({id:x.id,name:x.name,status:x.status,version:x.version})),null,1));process.exit()}
const id=JSON.parse(readFileSync(s.devices[dev].home+"/connection.json")).deviceId;
const r=await call("POST",`/api/devices/${id}/rpc`,{id:crypto.randomUUID(),method,params:JSON.parse(params||"{}")});
console.log(r.status,r.body.slice(0,4000));
