import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {normalizeAssetName, PUBLIC_FIGURES} from './gitbook-transform.mjs';
import {legacy, repo} from '../audit-migration.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const load = name => JSON.parse(fs.readFileSync(path.join(repo,'data',name+'.json'),'utf8'));
const masks = load('media-safety');
const remote = new Map(load('remote-images').map(r=>[r.url,r]));
const origin = path.join(legacy,'.gitbook','assets');
const cache = process.env.PORTSIP_MEDIA_CACHE || path.resolve(repo, '../portsip-media-checks');
const jpgDir = path.join(repo,'static/img');

export function createMediaPlan(){
  const originals=new Map(), byInput=new Map(), outputs=new Map();
  for (const rel of fs.readdirSync(jpgDir,{recursive:true})) {
    if (!rel.endsWith('.png')) continue;
    const digest=sha(fs.readFileSync(path.join(jpgDir,rel)));
    if (!masks[digest]) originals.set(digest,'/img/'+rel.replaceAll('\\','/'));
  }
  function resolve(raw) {
    let input=raw.trim().replace(/^<|>$/g,'').replaceAll('&amp;','&');
    if(input.startsWith('/img/'))return input;
    if(byInput.has(input))return byInput.get(input);
    let file, expected;
    if(/^https?:/.test(input)){
      const u=new URL(input);
      if(u.origin==='https://support.portsip.com' && u.pathname==='/~gitbook/image'){
        assert(decodeURIComponent(u.searchParams.get('url').split('?')[0]).endsWith('/ai_transcription_result.png'));
        file=path.join(origin,'ai_transcription_result.png');
      }else{
        const entry=remote.get(u.origin+u.pathname);
        assert(entry && path.basename(entry.name)===entry.name,'Unreviewed image from '+u.hostname);
        file=path.join(cache,entry.name);
        expected=entry.sha256;
      }
    }else{
      assert(input.includes('.gitbook/assets/'),'Unexpected local media location');
      let name=decodeURIComponent(input.split('.gitbook/assets/').pop()).replace(/\\([_()])/g,'$1');
      assert(/^[^/\\:]+[.](png|jpeg|jpg|svg|webp|gif)$/i.test(name) && name===path.basename(name));
      if(/^portsip-one-mobile-2[23]\.png$/.test(name)) name+='.png';
      const replacement=PUBLIC_FIGURES.get(normalizeAssetName(name));
      if(replacement)return replacement.src;
      file=path.join(origin,name);
    }
    const bytes=fs.readFileSync(file);
    const digest=sha(bytes);
    if(expected)assert.equal(digest,expected,'Remote image drift');
    if(originals.has(digest))return originals.get(digest);
    const boxes=masks[digest] || [];
    const id=sha(digest+JSON.stringify(boxes)).slice(0,14);
    if(!outputs.has(id)){
      const ext=path.extname(file).toLowerCase();
      const stem=normalizeAssetName(path.basename(file)).replace(/\.[^.]*$/,'').replace(/\.png$/,'').slice(0,56).replace(/[-.]+$/,'');
      const target='/img/guides/'+stem+'-'+id+(ext==='.svg'?'.svg':'.webp');
      outputs.set(id,{file,digest,boxes,target});
    }
    const target=outputs.get(id).target;
    byInput.set(input,target);
    return target;
  }
  async function writeAll(){
    fs.mkdirSync(path.join(jpgDir,'guides'),{recursive:true});
    const queue=[...outputs.values()];
    async function worker(){
      while(queue.length){
        const item=queue.pop();
        const data=fs.readFileSync(item.file);
        assert.equal(sha(data),item.digest);
        const out=path.join(repo,'static',item.target);
        if(item.target.endsWith('.svg')){
          assert(!/<script|onload=|javascript:|<foreignObject|href=["']https?:/i.test(data.toString()));
          fs.writeFileSync(out,data);continue;
        }
        const image=sharp(data);
        const {width,height}=await image.metadata();
        if(item.boxes.length)image.composite(item.boxes.map(([,left,top,w,h])=>{
          assert(left>=0 && top>=0 && w>0 && h>0 && left+w<=width && top+h<=height);
          return {left,top,input:{create:{width:w,height:h,channels:3,background:'#465666'}}};
        }));
        await image.webp({quality:91,effort:4,smartSubsample:true}).toFile(out);
      }
    }
    await Promise.all(Array.from({length:4},worker));
  }
  return {resolve,outputs,writeAll};
}
