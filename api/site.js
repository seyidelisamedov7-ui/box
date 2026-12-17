import {get,put} from '@vercel/blob';
import {createHash,timingSafeEqual} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest();
const text=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n;
const valid=d=>d&&text(d.brand,60)&&text(d.quality,5000)&&text(d.intro,900)&&Array.isArray(d.items)&&d.items.length>0&&d.items.length<=40&&d.items.every(i=>i&&text(i.name,80)&&text(i.desc,600)&&Number.isInteger(i.min)&&i.min>0&&i.min<=1000000&&Array.isArray(i.prices)&&i.prices.length===3&&i.prices.every(p=>Number.isFinite(p)&&p>=0&&p<=1000000)&&typeof i.photo==='string'&&(!i.photo||/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(i.photo)));
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 const fail=status=>res.status(status).json({error:status});
 const file='catalog-v1.json';
 try{
  if(req.method==='GET'){
   const r=await get(file,{access:'private',useCache:false});
   const state=r?await new Response(r.stream).json():{rev:0};
   res.setHeader('Vercel-CDN-Cache-Control','max-age=3');
   return res.json(state);
  }
  if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return fail(400);
  const secret=process.env.ADMIN_PASSWORD;
  if(!secret||secret.length<16)return fail(503);
  const {password,data,rev}=req.body||{};
  if(typeof password!=='string'||!timingSafeEqual(hash(password),hash(secret)))return fail(401);
  const r=await get(file,{access:'private',useCache:false});
  const state=r?await new Response(r.stream).json():{rev:0};
  if(!data)return res.json(state);
  if(state.rev!==rev)return fail(409);
  if(!valid(data))return fail(422);
  const next={rev:Date.now(),data};
  const body=JSON.stringify(next);
  if(Buffer.byteLength(body)>1800000)return fail(413);
  await put(file,body,{access:'private',allowOverwrite:true,addRandomSuffix:false,contentType:'application/json',...(r?{ifMatch:r.blob.etag}:{})});
  return res.json({rev:next.rev});
 }catch(e){return fail(e.name==='BlobPreconditionFailedError'?409:500)}
}
