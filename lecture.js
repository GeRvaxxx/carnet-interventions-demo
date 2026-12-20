'use strict';
const REF=/^[0-9][0-9A-Z]*(?:[./_-][0-9A-Z]+)*$/i;
const isRef=v=>v.length<=60&&(v.match(/\d/g)||[]).length>=3&&REF.test(v);
const trimPrefix=v=>v.replace(/^\s*(?:réf(?:érence)?\.?\s*[:#-]?\s*|n[°º]\s*)/i,'').trim();
const cleanName=v=>v.replace(/^\s*SSDH\s*\/\s*/i,'').trim().slice(0,100);
function parse(text,mode){
 const rows=[],skipped=[];
 for(const raw of text.split(/\r?\n/)){
   const line=raw.trim(); if(!line)continue;
   if(rows.length>=60){skipped.push(line);continue;}
   const lead=trimPrefix(line);
   const fields=lead.match(/^([0-9][0-9A-Za-z./_-]*)(?:\s*[,|;:]\s*|\s+-\s+|\s+)?(.*)$/);
   if(!fields||!isRef(fields[1])){skipped.push(line);continue;}
   let name=cleanName(fields[2]);
   if(name&&!/[\p{L}]/u.test(name)){skipped.push(line);continue;}
   if(name&&isRef(name)){skipped.push(line);continue;}
   rows.push({ref:fields[1],name:mode==='debtor'?name:''});
 }
 return {rows,skipped};
}
const $=id=>document.getElementById(id);
let candidates=[],active=null,lastText='',k=0,inFlight=false,chosenFile=null;
const manifest={"worker": {"url": "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js", "integrity": "sha384-iUyp1FxLBc4DYaSwxT1/G6elMdSh3vvQffNSmMiySoXDpk2XfS9ZcM4RjPSiqiw3"}, "core": {"url": "https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/tesseract-core-lstm.wasm.js", "integrity": "sha384-ljppwjVnA7rpAU/v9enQiR6pXDStaEAYw9I+7ddiEynJcmDNnjHCmcvizBeO3cSA"}, "lang": {"url": "https://cdn.jsdelivr.net/npm/@tesseract.js-data/fra@1.0.0/4.0.0_best_int/fra.traineddata.gz", "integrity": "sha384-17mFcIab6O9tDbGEStxwnT8sNuUpPvMJ4a3PAfC3QNRobMzxAsQECc4h+tHWGcFK"}, "client": {"url": "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js", "integrity": "sha384-2BQ3U3OdKOb0Uczxqr41I9UvZkzr4V9Hv8uSzMMZAlmhsFClvdZX5wi5fDCzG+tM"}};
let assets=null;
function b64From(bytes){const sections=[];for(let i=0;i<bytes.length;i+=16000)sections.push(String.fromCharCode(...bytes.subarray(i,i+16000)));return btoa(sections.join(''));}
async function prepare(){
 const load=async entry=>{const response=await fetch(entry.url,{integrity:entry.integrity,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});if(!response.ok)throw Error('Moteur non chargé');return response.arrayBuffer();};
 try{
  const [worker,core,lang]=await Promise.all([load(manifest.worker),load(manifest.core),load(manifest.lang),new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=manifest.client.url;script.integrity=manifest.client.integrity;
    script.crossOrigin='anonymous';script.referrerPolicy='no-referrer';script.onload=resolve;script.onerror=reject;document.head.append(script);
  })]);
  assets={worker:new TextDecoder().decode(worker),core:new TextDecoder().decode(core),lang:b64From(new Uint8Array(lang))};
  $('galleryButton').disabled=false;$('cameraButton').disabled=false;$('sample').disabled=false;$('status').textContent='Prêt. Choisis une image ou essaie l’exemple fictif.';
 }catch{$('status').textContent='Le moteur n’a pas pu être téléchargé. Recharge cette page dans Safari avec une connexion, puis réessaie.';}
}
async function decodePhoto(blob){
 if(typeof createImageBitmap==='function'){try{return await createImageBitmap(blob,{imageOrientation:'from-image'});}catch{}}
 const url=URL.createObjectURL(blob);
 try{const img=new Image();await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=url;});
   return img;
 }finally{URL.revokeObjectURL(url);}
}

function startText(text){
 lastText=text;const r=parse(text,$('mode').value);candidates=r.rows;
 $('skipped').textContent=r.skipped.join('\n');$('unknown').hidden=r.skipped.length===0;
 $('review').hidden=false;render();
}
function reflect(){
 const expected=Number($('expected').value);
 $('summary').textContent=candidates.length+' ligne'+(candidates.length===1?'':'s')+' à vérifier'+(expected?' sur '+expected+' attendues':'')+'. Compare avec le document avant de copier.';
 $('export').hidden=true;$('error').textContent='';
}
function render(){
 $('rows').replaceChildren();candidates.forEach((v,i)=>{
  const div=document.createElement('div');div.className='line'+($('mode').value==='ref'?' refs':'');
  function field(text,key,max){
   const label=document.createElement('label');label.textContent=text;const inp=document.createElement('input');inp.value=v[key];inp.maxLength=max;inp.autocomplete='off';
   inp.oninput=()=>{v[key]=inp.value;reflect();};label.append(inp);div.append(label);
  }
  field('Réf. '+(i+1),'ref',60);if($('mode').value==='debtor')field('Nom du débiteur','name',100);
  const remove=document.createElement('button');remove.type='button';remove.className='remove';remove.textContent='Retirer';remove.setAttribute('aria-label','Retirer la ligne '+(i+1));remove.onclick=()=>{candidates.splice(i,1);render();};div.append(remove);$('rows').append(div);
 });reflect();
}
async function scan(blob){
 if(!blob||!assets||inFlight)return;if(blob.size>18*1024*1024){$('status').textContent='Image trop lourde pour cet essai (18 Mo maximum).';return;}
 inFlight=true;$('galleryButton').disabled=true;$('cameraButton').disabled=true;$('scan').disabled=true;$('sample').disabled=true;$('mode').disabled=true;
 $('status').textContent='Lecture locale en cours…';$('review').hidden=true;
 const token=++k, urls=[];let worker,timer;
 const asBlob=(data,type)=>{const u=URL.createObjectURL(new Blob([data],{type}));urls.push(u);return u;};
 try{
  const bitmap=await decodePhoto(blob);
  if(token!==k){bitmap.close?.();return;}
  const scale=Math.min(1,2100/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
  const workerSource=assets.worker, lang=assets.lang;
  const localModel=`const oldfetch=self.fetch.bind(self);self.fetch=(url,opts)=>{const s=typeof url==='string'?url:url.url;if(s==='https://modele-local.invalid/fra.traineddata.gz')return Promise.resolve(new Response(Uint8Array.from(atob('${lang}'),x=>x.charCodeAt(0))));if(s.startsWith('blob:')||s.startsWith('data:'))return oldfetch(url,opts);return Promise.reject(new Error('Réseau désactivé'));};\n`;
  const workerPath=asBlob(localModel+assets.core+'\n;'+workerSource,'application/javascript');
  const pipeline=(async()=>{
   worker=await Tesseract.createWorker('fra',1,{workerPath,langPath:'https://modele-local.invalid',workerBlobURL:false,cacheMethod:'none',logger:p=>{
    if(token===k&&p.status==='recognizing text')$('status').textContent='Lecture locale : '+Math.round(p.progress*100)+' %';
   },errorHandler:err=>console.warn("worker",String(err))});
   if(token!==k){await worker.terminate();throw Error('Annulé');}
   active=worker;
   await worker.setParameters({tessedit_pageseg_mode:Tesseract.PSM.SINGLE_BLOCK});
   return worker.recognize(canvas);
  })();
  const outcome=await Promise.race([pipeline,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Délai dépassé')),45000);})]);
  canvas.width=0;canvas.height=0;
  if(token===k){startText(outcome.data.text);$('status').textContent='Lecture terminée. Rien n’a été enregistré.';}
 }catch(err){
  if(token===k){$('status').textContent='Lecture impossible. Essaie un PNG ou JPEG net, bien à plat et recadré.';console.warn(String(err));}
 }finally{
  clearTimeout(timer);if(worker)try{await worker.terminate();}catch{}if(active===worker)active=null;
  urls.forEach(URL.revokeObjectURL);if(token===k){inFlight=false;$('sample').disabled=false;$('mode').disabled=false;$('galleryButton').disabled=false;$('cameraButton').disabled=false;$('scan').disabled=!chosenFile;}
 }
}
$('galleryButton').onclick=()=>$('photo').click();
$('cameraButton').onclick=()=>$('camera').click();
function selected(input){
 const f=input.files[0];if(!f)return;
 chosenFile=f;$('fileStatus').textContent=f.name||'Image sélectionnée.';$('status').textContent='';$('scan').disabled=false;
}
$('photo').onchange=()=>selected($('photo'));
$('camera').onchange=()=>selected($('camera'));
$('scan').onclick=()=>scan(chosenFile);
$('sample').onclick=async()=>{
 const canvas=document.createElement('canvas');canvas.width=1150;canvas.height=380;const ctx=canvas.getContext('2d');
 ctx.fillStyle='white';ctx.fillRect(0,0,1150,380);ctx.fillStyle='#101010';ctx.font='36px Arial';
 ['RÉFÉRENCE | NOM DU DÉBITEUR','26372 | Exemple Aurore','26378 | Exemple Azur','26381 | Exemple Boréal'].forEach((l,i)=>ctx.fillText(l,36,68+i*72));
 canvas.toBlob(scan,'image/png');
};
$('clear').onclick=async()=>{++k;if(active)try{await active.terminate();}catch{}inFlight=false;active=null;candidates=[];lastText='';chosenFile=null;$('photo').value='';$('camera').value='';$('fileStatus').textContent='Aucune image sélectionnée.';$('galleryButton').disabled=false;$('cameraButton').disabled=false;$('scan').disabled=true;$('mode').disabled=false;$('sample').disabled=!assets;$('galleryButton').disabled=!assets;$('cameraButton').disabled=!assets;$('review').hidden=true;$('status').textContent='Essai effacé.';$('result').value='';$('skipped').textContent='';};
$('mode').onchange=()=>{if(!$('review').hidden&&lastText&&confirm('Relire le texte avec ce format ? Les corrections en cours seront remplacées.'))startText(lastText);else render();};
$('expected').oninput=reflect;
$('add').onclick=()=>{if(candidates.length<60){candidates.push({ref:'',name:''});render();$('rows').lastElementChild?.querySelector('input')?.focus();}};
$('copy').onclick=()=>{
 const expected=Number($('expected').value),withName=$('mode').value==='debtor';
 const rows=candidates.map(x=>({ref:trimPrefix(x.ref),name:cleanName(x.name)}));
 const err=(s)=>{$('error').textContent=s;};
 if(!rows.length)return err('Ajoute au moins une ligne.');
 if(expected&&expected!==rows.length)return err('Le nombre de lignes ne correspond pas au nombre attendu.');
 const bad=rows.findIndex(x=>!isRef(x.ref)||(withName&&!x.name));
 if(bad!==-1)return err('Vérifie la référence et les champs de la ligne '+(bad+1)+'.');
 if(new Set(rows.map(x=>x.ref.toUpperCase())).size!==rows.length)return err('Au moins une référence apparaît deux fois. Vérifie les doublons.');
 $('result').value=rows.map(x=>withName?x.ref+'\t'+x.name.replace(/[\t\r\n]/g,' '):x.ref).join('\n');
 $('export').hidden=false;$('result').focus();$('result').select();
};
$('clip').onclick=async()=>{try{await navigator.clipboard.writeText($('result').value);$('status').textContent='Texte copié.';}catch{$('result').focus();$('result').select();$('status').textContent='Texte sélectionné : utilise Copier.';}};

prepare();
