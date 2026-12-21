'use strict';
const OLD='carnet-interventions-atlas-v1', PREV='carnet-interventions-atlas-v2', KEY='carnet-interventions-atlas-v4';
const TYPES=['PVD','Saisie','Constat','Reprise','Visite','Expulsion'], PROFILES='carnet-interventions-atlas-study-profiles-v1';
const localDate=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const dateOrToday=v=>validDay(v)?v:localDate();
const billDate=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?v:null;
const part=v=>({ref:clean(v.ref,60),type:clean(v.type??v.op,80),lock:clean(v.lock,140),debtor:clean(v.debtor,100),billedAt:billDate(v.billedAt)});
const modeValue=v=>["ref","debtor"].includes(v)?v:"count";
function readStudySetup(hash){
 if(!hash.startsWith('#etudes='))return null;
 try{const values=JSON.parse(decodeURIComponent(hash.slice(8)));if(!Array.isArray(values)||values.length>50||!values.every(x=>Array.isArray(x)&&x.length===2&&typeof x[0]==='string'&&x[0].length<=80&&['ref','debtor','count'].includes(x[1])))return null;
 return values.map(([name,mode])=>[normalized(name),mode]).filter(([name])=>name);}
 catch{return null;}
}
const normalized=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("fr").trim().replace(/\s+/g," ");
const debtorText=v=>{const name=clean(v,100).replace(/^(?:ssdh\s*\/\s*)+/i,"").trim();return name?"SSDH/"+name:"";};
const casePart=v=>({ref:clean(v?.ref,60),debtor:clean(v?.debtor,100)});
function standard(v){return {kind:'standard',id:v.id,study:clean(v.study,80),date:dateOrToday(v.date),mode:modeValue(v.mode),...part(v)}}
function tour(v){return {kind:'tour',id:v.id,study:clean(v.study,80),date:dateOrToday(v.date),count:Math.max(1,Math.min(9999,Math.floor(Number(v.count)||1))),mode:modeValue(v.mode),billedAt:billDate(v.billedAt),cases:Array.isArray(v.cases)?v.cases.slice(0,9999).map(casePart):[],extras:Array.isArray(v.extras)?v.extras.filter(x=>x&&clean(x.type,80)).map((x,i)=>({...part(x),id:clean(x.id,200)||v.id+'-extra-'+i})):[]}}
const plural={PVD:['PVD','PVD'],Saisie:['saisie','saisies'],Reprise:['reprise','reprises'],Constat:['constat','constats'],Expulsion:['expulsion','expulsions'],Visite:['visite','visites']};
function tourSummary(r){
 const parts=r.showBase===false?[]:[r.count+' '+(r.count===1?'saisie':'saisies')];
 const counts=new Map();
 for(const {type} of r.extras||[]){
  const key=normalized(type), entry=counts.get(key);
  if(entry)entry.count++;
  else counts.set(key,{type,count:1});
 }
 for(const [key,{type,count}] of counts){
  const labels=plural[TYPES.find(t=>normalized(t)===key)];
  parts.push(labels?count+' '+labels[count===1?0:1]:count+' × '+type);
 }
 return parts.join(' + ');
}
const extraRef=r=>r.ref?'Réf. '+r.ref:'Sans référence';
const extraLine=r=>[r.type,extraRef(r),r.lock,debtorText(r.debtor)].filter(Boolean).join(' - ');
function sample(v){
 return /^demo-[1-5]$/.test(v.id)&&v.study==='Étude Démo'&&(/^Client [ABC]$/.test(v.client??'')||/^TEST-104[1-5]$/.test(v.ref??''))||
 (v.study==='Étude test'&&v.client==='Client test'&&v.ref==='TEST-2040')||
 (v.study==='Étude fictive'&&v.ref==='TEST-V2-01')||
 (v.study==='Étude fictive A'&&v.ref==='TEST-V3-01')||
 (v.study==='Étude fictive B'&&v.ref==='TEST-V3-02');
}
function restore(current, prior, oldest){
 const get=v=>Array.isArray(v)?v.filter(x=>x&&typeof x.id==='string'):[];
 const old=get(oldest), lookup=new Map(old.map(v=>[v.id,v]));
 const source=current!==null?get(current):prior!==null?get(prior):old;
 return source.filter(v=>!sample(v)&&!sample(lookup.get(v.id)??{})).map(v=>{
  const legacy=lookup.get(v.id), type=v.type??v.op??legacy?.op;
  if(v.kind==='tour'||(!v.kind&&type==='Saisie'))return tour({...v,count:v.count??legacy?.count});
  const lock=v.lock??(legacy?.detail?(legacy.locks>1?legacy.locks+' × ':'')+legacy.detail:'');
  return standard({...v,type,lock});
 });
}
function isTestRef(ref){
 const s=String(ref??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 return /^(?:tests?|demo|fictif|fictive|exemple)(?=$|[\s:._#-]|\d)/i.test(s);
}
const TRIAL_IDS=new Set(['romu-essai-20261220-1','romu-essai-20261220-2','romu-essai-20261220-3']);
function addTrial(input,day,at){
 const [a,b,c]=[...TRIAL_IDS];
 const demo=[
  standard({id:a,study:'Étude Fictive Aurore',date:day,ref:'TEST-ROMU-01',type:'Reprise',lock:'HQ2'}),
  standard({id:b,study:'Étude Fictive Azur',date:day,ref:'TEST-ROMU-02',type:'Constat',billedAt:at}),
  tour({id:c,study:'Étude Fictive Azur',date:day,count:12,extras:[
    {ref:'TEST-ROMU-03',type:'Expulsion',lock:'HQ2'},
    {ref:'TEST-ROMU-04',type:'Visite',billedAt:at}
  ]})
 ];
 const existing=new Set(input.map(r=>r.id));
 return [...input,...demo.filter(r=>!existing.has(r.id))];
}
function withoutTests(input){
 let count=0;const rows=[];
 for(const r of input){
  if(TRIAL_IDS.has(r.id)){count+=1+(r.kind==='tour'?r.extras.length:0);continue;}
  if(r.kind==='tour'){const extras=r.extras.filter(x=>!isTestRef(x.ref));count+=r.extras.length-extras.length;rows.push(extras.length===r.extras.length?r:{...r,extras});}
  else if(isTestRef(r.ref))count++;
  else rows.push(r);
 }
 return {rows,count};
}
function grouped(rows,date){
 const m=new Map();for(const r of rows){if(date&&r.date!==date)continue;const key=r.study.toLocaleLowerCase('fr');if(!m.has(key))m.set(key,{study:r.study||'Étude non renseignée',rows:[]});m.get(key).rows.push(r)}
 return Array.from(m.values()).sort((a,b)=>a.study.localeCompare(b.study,'fr'));
}
const STUDY_TINTS=[
 ['#e5effb','#6f98c1'],['#e3f3e9','#6e9a80'],['#fbe8e2','#be8478'],['#eee8fa','#9780b4'],
 ['#fff0d6','#b29756'],['#e0f3f2','#619d9b'],['#f8e6f0','#b77e9c'],['#edf2dc','#869957'],
 ['#e4e9fa','#7e8eb9'],['#fbe9d8','#bc8a5e'],['#e6f0e2','#809b74'],['#f1e7ed','#a08396']
];
const studyKey=name=>name.normalize('NFC').toLocaleLowerCase('fr');
function studyTints(rows){
 const assigned=new Map(), occupied=new Set();
 for(const {study} of rows){
  const key=studyKey(study);if(!key||assigned.has(key))continue;
  let hash=0;for(const ch of key)hash=(Math.imul(hash,31)+ch.codePointAt(0))>>>0;
  let i=hash%STUDY_TINTS.length;
  if(occupied.size<STUDY_TINTS.length)while(occupied.has(i))i=(i+1)%STUDY_TINTS.length;
  occupied.add(i);assigned.set(key,STUDY_TINTS[i]);
 }
 return assigned;
}
function billingRows(rows,arch){
 return rows.flatMap(r=>{
  if(r.kind==="standard")return Boolean(r.billedAt)===arch?[r]:[];
  const showBase=Boolean(r.billedAt)===arch, extras=r.extras.filter(x=>Boolean(x.billedAt)===arch);
  return showBase||extras.length?[{...r,showBase,extras}]:[];
 });
}
function dailyReport(rows,date){
 if(!date)return '';
 const groups=grouped(billingRows(rows,false),date);
 if(!groups.length)return '';
 const longDate=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
 const blocks=['Récapitulatif Romuald — '+longDate];
 for(const g of groups){
  const lines=[g.study];
  for(const r of g.rows.filter(x=>x.kind==='standard')){
   lines.push('• '+[r.ref?'Réf. '+r.ref:'Sans référence',r.type,debtorText(r.debtor),r.lock].filter(Boolean).join(' — '));
  }
  for(const r of g.rows.filter(x=>x.kind==='tour')){
   lines.push((r.showBase?'Tournée de saisies':'Tournée de saisies (opérations en plus)')+' : '+tourSummary(r));
   if(r.showBase)for(const d of r.cases)lines.push('  • '+[d.ref,debtorText(d.debtor)].filter(Boolean).join(' · '));
   for(const x of r.extras) lines.push('  • '+extraLine(x));
  }
  blocks.push(lines.join('\n'));
 }
 return blocks.join('\n\n');
}
if(typeof module!=='undefined')module.exports={standard,tour,restore,sample,tourSummary,extraLine,grouped,isTestRef,withoutTests,dailyReport,billingRows,readStudySetup,addTrial};
const PROJECT='https://bndafixjjqcimumhdmyj.supabase.co', PUBLIC_KEY="sb_publishable_RTKDpkz0DqOYohT19l61Fw_hpFGUpSd";
const TEAM_SESSION='carnet-interventions-equipe-session-v2';
const TEAM_SESSION_MS=30*24*60*60*1000;
function teamClient(http,storage=null,locks=null){
 let session=null, refreshWork, rows=new Map(), remembered=null;
 function saved(){try{const x=JSON.parse(storage?.getItem(TEAM_SESSION));return x&&typeof x.id==='string'&&typeof x.refresh==='string'&&Number.isFinite(x.expires)?x:null;}catch{return null;}}
 function writeSaved(x){try{if(!storage)return false;if(x)storage.setItem(TEAM_SESSION,JSON.stringify(x));else storage.removeItem(TEAM_SESSION);return true;}catch{return false;}}
 function locked(fn){return locks?.request?locks.request(TEAM_SESSION,fn):fn();}
 function forget(){if(remembered&&saved()?.id===remembered.id)writeSaved(null);remembered=null;}
 async function checkRole(){
  const roles=await request('/rest/v1/carnet_access?select=can_edit',{},session.token);
  if(!Array.isArray(roles)||roles.length!==1||!roles[0].can_edit)throw new TeamError('Ce compte n’a pas accès au carnet partagé.',403);
 }
 const table='/rest/v1/carnet_shared_rows';
 const fields='id,day,kind,content,revision,updated_at,deleted_at';
 class TeamError extends Error{constructor(message,status){super(message);this.status=status;}}
 async function request(url,opts={},token){
  const res=await http(PROJECT+url,{...opts,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
   headers:{apikey:PUBLIC_KEY, ...(token?{Authorization:'Bearer '+token}:{}), ...(opts.body?{'Content-Type':'application/json'}:{}),...opts.headers}});
  let data=null;try{data=await res.json();}catch{}
  if(!res.ok)throw new TeamError(res.status===401?'Connexion expirée ou identifiants incorrects.':res.status===403?'Accès non autorisé.':'Le service n’a pas pu enregistrer ou charger les données.',res.status);
  return data;
 }
 function keep(data){if(!data?.access_token||!data?.refresh_token)throw new TeamError('Connexion indisponible.',401);session={token:data.access_token,refresh:data.refresh_token,until:Date.now()+1000*(Number(data.expires_in)||3600)};}
 async function refreshFrom(value){
  try{keep(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:value})}));}
  catch(e){if([400,401,403].includes(e.status))throw new TeamError('Session expirée. Reconnecte-toi.',401);throw e;}
 }
 async function refreshRemembered(){
  const latest=saved();
  if(!latest||latest.id!==remembered?.id||latest.expires<=Date.now())throw new TeamError('Session expirée. Reconnecte-toi.',401);
  await refreshFrom(latest.refresh);
  if(saved()?.id!==latest.id)throw new TeamError('Session fermée sur cet appareil.',401);
  remembered={...latest,refresh:session.refresh,expires:Date.now()+TEAM_SESSION_MS};
  if(!writeSaved(remembered)){forget();}
 }
 async function token(){
  if(!session)throw new TeamError('Connecte-toi au carnet.',401);
  if(remembered&&(saved()?.id!==remembered.id||remembered.expires<=Date.now()))throw new TeamError('Session expirée. Reconnecte-toi.',401);
  if(session.until>Date.now()+60000)return session.token;
  if(!refreshWork)refreshWork=locked(async()=>{if(remembered)await refreshRemembered();else await refreshFrom(session.refresh);}).finally(()=>{refreshWork=null;});
  await refreshWork;return session.token;
 }
 async function start(email,password,remember=false){
  return locked(async()=>{
   keep(await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})}));
   try{await checkRole();}catch(e){await stop();throw e;}
   writeSaved(null);
   if(remember){
    const value={id:crypto.randomUUID(),refresh:session.refresh,expires:Date.now()+TEAM_SESSION_MS};
    if(writeSaved(value))remembered=value;
   }
  });
 }
 async function resume(){
  return locked(async()=>{
   const value=saved();if(!value)return false;
   remembered=value;
   if(value.expires<=Date.now()){forget();return false;}
   try{await refreshRemembered();await checkRole();return true;}
   catch(e){if([401,403].includes(e.status)){await stop();return false;}session=null;remembered=null;throw e;}
  });
 }
 async function stop(){
  const old=session;forget();session=null;rows.clear();
  if(old){try{await request('/auth/v1/logout?scope=local',{method:'POST',signal:AbortSignal.timeout(6000)},old.token);}catch{}}
 }
 async function all(){
  const auth=await token(), next=new Map();
  for(let page=0;page<20;page++){
   const list=await request(table+'?select='+fields+'&order=id.asc&limit=200&offset='+page*200,{},auth);
   if(!Array.isArray(list))throw Error('Réponse incomplète.');
   for(const u of list)next.set(u.id,u);
   if(list.length<200){rows=next;return current();}
  }
  throw Error('Trop de lignes pour charger le carnet sans risque de résultat partiel.');
 }
 function current(){return Array.from(rows.values()).filter(r=>!r.deleted_at).map(r=>({...r.content,id:r.id,date:r.day,kind:r.kind}));}
 function signature(){return Array.from(rows.values()).map(r=>r.id+':'+r.revision).join('|');}
 async function change(entry,id,revision,deletedAt){
  const auth=await token();
  let options;
  if(entry){const {id,date,kind,...content}=entry;
   options=revision===null?{method:'POST',body:JSON.stringify({id,day:date,kind,content})}:{method:'PATCH',body:JSON.stringify({day:date,content})};
  }else options={method:'PATCH',body:JSON.stringify({deleted_at:deletedAt})};
  const query=revision===null?'?select='+fields:'?id=eq.'+encodeURIComponent(id)+'&revision=eq.'+revision+'&select='+fields;
  const result=await request(table+query,{...options,headers:{Prefer:'return=representation'}},auth);
  if(!Array.isArray(result)||result.length!==1)throw new TeamError('Cette ligne a changé sur l’autre appareil. Actualise avant de réessayer.',409);
  rows.set(result[0].id,result[0]);return current();
 }
 return {start,resume,stop,all,current,signature,change,revision:id=>rows.get(id)?.revision??null,ready:()=>Boolean(session),remembered:()=>Boolean(remembered)};
}
if(typeof module!=='undefined')module.exports.teamClient=teamClient;
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);
 const node=(tag,text,klass)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(klass)e.className=klass;return e};
 const msg=t=>{$('status').textContent=t};
 const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
 const params=typeof location!=='undefined'?new URLSearchParams(location.search):null;
 const romuald=params?.get('vue')==='romuald';
 const deviceStorage=(()=>{try{return window.localStorage;}catch{return null;}})();
 const cloud=teamClient(fetch.bind(globalThis),deviceStorage,navigator.locks);
 let rows=[], edit=null, editVersion=null, extraId=0, undo=null, openView='saisie', cases=[], caseIndex=0, busy=false, loading=false;
 let profiles=new Map(Array.isArray(read(PROFILES))?read(PROFILES).filter(x=>Array.isArray(x)&&x.length===2):[]);
 function view(name){openView=name;for(const [id,tab] of [['saisie','saisieTab'],['tour','tourTab'],['recap','recapTab'],['archive','archiveTab']]){$(id).hidden=id!==name;$(tab).setAttribute('aria-pressed',String(id===name))}if(name==='recap'||name==='archive')render()}
 function button(label,fn,klass='edit'){const b=node('button',label,klass);b.type='button';b.onclick=fn;return b}
 function error(e){msg(e.message||'La synchronisation a échoué. Rien n’a été confirmé.');}
 async function write(entry,id,revision,deletedAt){
  if(!cloud.ready())return false;
  if(busy||loading){msg('Une synchronisation est déjà en cours. Réessaie dans un instant.');return false;}
  busy=true;
  try{rows=await cloud.change(entry,id,revision,deletedAt);$('teamSyncStatus').textContent='Synchronisé avec le carnet partagé.';return true;}
  catch(e){error(e);return false;}finally{busy=false;}
 }
 async function deleteOne(r){
  const original=rows.find(x=>x.id===r.id);
  if(original?.billedAt||original?.extras?.some(x=>x.billedAt)){msg('Décoche d’abord les lignes facturées dans Archives.');return;}
  if(!confirm('Retirer cette entrée du récapitulatif partagé ?'))return;
  if(await write(null,r.id,cloud.revision(r.id),new Date().toISOString())){undo={id:r.id,revision:cloud.revision(r.id)};render();updateStudies();msg('Retiré du récapitulatif.');}
 }
 $('clearTests').hidden=true;
 $('undoDelete').onclick=async()=>{if(!undo)return;
  if(await write(null,undo.id,undo.revision,null)){undo=null;render();updateStudies();msg('Suppression annulée.');}
 };
 async function mark(entry,partId,checked){
  const at=checked?new Date().toISOString():null, original=rows.find(r=>r.id===entry.id);
  if(!original)return false;
  const next=partId?{...original,extras:original.extras.map(x=>x.id===partId?{...x,billedAt:at}:x)}:{...original,billedAt:at};
  const saved=await write(next,entry.id,cloud.revision(entry.id));if(saved)undo=null;return saved;
 }
 function tick(entry,part){
  const label=node('label',null,'billing-check'), c=node('input');c.type='checkbox';c.checked=Boolean((part||entry).billedAt);
  c.setAttribute('aria-label','Facturé : '+(part?.ref||entry.ref||entry.study||'tournée'));
  label.append(c,node('span','Facturé'));
  c.onchange=async()=>{const checked=c.checked;c.disabled=true;if(!await mark(entry,part?.id,checked)){c.checked=!checked;c.disabled=false;return;}
   label.classList.add('billing-flash');c.disabled=true;
   const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
   setTimeout(()=>{render();msg(checked?'Déplacé dans Archives.':'Remis dans le récapitulatif.');},reduce?0:150);
  };return label;
 }
 function stamp(r){
  if(!r.billedAt)return null;
  const f=new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeZone:'Europe/Paris'});
  return node('small','Intervention : '+f.format(new Date(r.date+'T12:00:00Z'))+' · Facturé : '+f.format(new Date(r.billedAt)),'bill-date');
 }
 function render(){
  const n=withoutTests(rows).count;$('cleanup').hidden=true;
  $('cleanupHint').textContent=n+(n===1?' référence repérée':' références repérées')+' sur cet appareil, toutes dates confondues.';
  $('undoDelete').hidden=!undo;
  const arch=openView==='archive', day=$(arch?'archiveDay':'day').value, query=arch?normalized($('archiveQuery').value):'',
   groups=(!arch&&!day?[]:grouped(billingRows(rows,arch),day)).filter(g=>!query||normalized(g.study).includes(query)),
   list=$(arch?'archivePreview':'preview'), tints=studyTints(rows);list.replaceChildren();
  function tint(section,group){const pair=tints.get(studyKey(group.rows[0].study));if(pair){section.style.setProperty('--study-tint',pair[0]);section.style.setProperty('--study-outline',pair[1]);}}
  $('copyReport').disabled=!groups.length;$('copyFallback').hidden=true;$('copyText').value='';
  if(!groups.length){list.append(node('p',arch?'Aucun résultat dans les archives.':day?'Aucune opération à facturer à cette date.':'Choisis une date.','card empty'));return}
  for(const g of groups){
   const regular=g.rows.filter(r=>r.kind==='standard');if(!regular.length)continue;
   const section=node('section',null,'card study'), head=node('header',null,'study-head'), ul=node('ul',null,'rows');
   tint(section,g);head.append(node('h3',g.study),node('span',regular.length+(regular.length===1?' opération':' opérations')));section.append(head,ul);
   for(const r of regular){
    const row=node('li',null,'row'), info=node('div');
    info.append(node('strong',(r.type||'Opération')+' :','reference operation-title'));
    const details=[r.ref?'Réf. '+r.ref:'Sans référence',r.lock].filter(Boolean).join(' / ');
    info.append(node('p',details,'op-info'));
    if(debtorText(r.debtor))info.append(node('small',debtorText(r.debtor),'bill-date'));
    if(arch&&stamp(r))info.append(stamp(r));
    const b=button('Modifier',()=>load(r),'edit edit-action');b.setAttribute('aria-label','Modifier '+(r.ref?'la référence '+r.ref:'l’opération sans référence'));
    const actions=node('div',null,'row-actions'), del=button('Supprimer',()=>deleteOne(r),'danger');
    del.setAttribute('aria-label','Supprimer '+(r.ref?'la référence '+r.ref:'l’opération sans référence'));
    actions.append(tick(r));if(!arch)actions.append(b,del);row.append(info,actions);ul.append(row);
   }
   list.append(section);
  }
  const touring=groups.filter(g=>g.rows.some(r=>r.kind==='tour'));
  if(touring.length){
   const recap=node('section',null,'romuald');recap.setAttribute('aria-label','Tournées de saisies');
   recap.append(node('h2','Tournées de saisies','romuald-title'));
   for(const g of touring){
    const section=node('section',null,'card study'),head=node('header',null,'study-head');
    tint(section,g);head.append(node('h3',g.study));section.append(head);
    for(const r of g.rows.filter(x=>x.kind==='tour')){
     const block=node('div',null,'tour-block'), ul2=node('ul',null,'tour-items');
     block.append(node('h4','Tournée de saisies','tour-title'));
     if(arch)block.append(node('small','Intervention : '+r.date,'bill-date'));
     if(r.showBase){
      block.append(node('p',tourSummary(r),'tour-summary'),tick(r));
      if(arch&&stamp(r))block.append(stamp(r));
      if(r.cases.length){const d=node('details'),ol=node('ol');d.append(node('summary','Dossiers de la tournée'),ol);for(const v of r.cases)ol.append(node('li',[v.ref,debtorText(v.debtor)].filter(Boolean).join(' · ')));block.append(d);}
     }else block.append(node('p',arch?'Saisies dans le récapitulatif.':'Saisies déjà dans Archives.','muted'));
     if(!r.showBase&&r.extras.length)block.append(node('p',tourSummary(r),'tour-summary'));
     for(const x of r.extras){const li=node('li',null,'extra-billing');const summary=node('div',null,'extra-summary'), title=node('span',null,'extra-highlight');
      title.append(node('span',x.type+' - '),node('strong',extraRef(x)));
      if(x.lock)title.append(node('span',' - '),node('em',x.lock));
      summary.append(title);
      if(debtorText(x.debtor))summary.append(node('small',debtorText(x.debtor),'bill-date'));
      li.append(summary,tick(r,x));if(arch&&stamp({...x,date:r.date}))li.append(stamp({...x,date:r.date}));ul2.append(li);}
     if(r.extras.length){const sub=node('div',null,'billing-extras');sub.append(node('h5','Opérations en plus'),ul2);block.append(sub);}
     const b=button('Modifier',()=>load(r),'edit edit-action');b.setAttribute('aria-label','Modifier la tournée de '+g.study);
     const actions=node('div',null,'tour-actions'), del=button('Supprimer',()=>deleteOne(r),'danger');
     del.setAttribute('aria-label','Supprimer la tournée de '+g.study);if(!arch){actions.append(b,del);block.append(actions);}section.append(block);
    }
    recap.append(section);
   }
   list.append(recap);
  }
 }
 function updateStudies(){$('studies').replaceChildren(...Array.from(new Set(rows.map(r=>r.study).filter(Boolean))).map(s=>{const el=node('option');el.value=s;return el}))}
 const setup=typeof location!=='undefined'?readStudySetup(location.hash):null;
 if(setup?.length){
  try{const next=new Map([...profiles,...setup]);localStorage.setItem(PROFILES,JSON.stringify([...next]));profiles=next;
   if(typeof history!=='undefined')history.replaceState(null,'',location.pathname+location.search);
   msg('Règles des études activées sur cet appareil.');
  }catch{msg('Impossible d’activer les règles sur cet appareil.');}
 }
 function profileFor(study,entry){const key=normalized(study);return profiles.has(key)?modeValue(profiles.get(key)):key===normalized(entry?.study)?modeValue(entry?.mode):'count';}
 function rememberProfile(entry){
  if(!entry.study)return;const next=new Map(profiles);next.set(normalized(entry.study),entry.mode);
  try{localStorage.setItem(PROFILES,JSON.stringify([...next]));profiles=next;}catch{}
 }
 function syncOpProfile(){const needed=$('opProfile').value==='debtor';$('opDebtorField').hidden=!needed;$('opDebtor').disabled=!needed;$('opDebtor').required=needed;$('ref').required=needed;}
 const count=()=>Math.min(9999,Math.max(1,Math.floor(Number($('tourCount').value)||1)));
 function paintCases(){
  const m=$('tourProfile').value,n=count();caseIndex=Math.min(caseIndex,n-1);
  $('dossierFields').hidden=m==='count';$('caseDebtorField').hidden=m!=='debtor';
  $('caseProgress').textContent='Dossier '+(caseIndex+1)+'/'+n;$('caseRef').value=cases[caseIndex]?.ref||'';$('caseDebtor').value=m==='debtor'?(cases[caseIndex]?.debtor||''):'';
  $('prevCase').disabled=caseIndex===0;$('nextCase').disabled=caseIndex===n-1;
  for(const fs of $('extraFields').querySelectorAll('fieldset')){const debtor=fs.querySelector('[data-field=debtor]');debtor.parentElement.hidden=m!=='debtor';debtor.disabled=m!=='debtor';debtor.required=m==='debtor';fs.querySelector('[data-field=ref]').required=m==='debtor';}
 }
 $('study').oninput=$('study').onchange=()=>{$('opProfile').value=profileFor($('study').value,rows.find(r=>r.id===edit));syncOpProfile();};
 $('tourStudy').oninput=$('tourStudy').onchange=()=>{$('tourProfile').value=profileFor($('tourStudy').value,rows.find(r=>r.id===edit));paintCases();};
 $('opProfile').onchange=syncOpProfile;$('tourProfile').onchange=$('tourCount').oninput=paintCases;
 $('caseRef').oninput=()=>{cases[caseIndex]={...cases[caseIndex],ref:$('caseRef').value};};
 $('caseDebtor').oninput=()=>{cases[caseIndex]={...cases[caseIndex],debtor:$('caseDebtor').value};};
 function stepCase(n){caseIndex=Math.min(count()-1,Math.max(0,caseIndex+n));paintCases();$('caseRef').focus();}
 $('prevCase').onclick=()=>stepCase(-1);$('nextCase').onclick=()=>stepCase(1);
 $('applyCases').onclick=()=>{const refs=$('pasteCases').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);let j=0;for(let i=0;i<count()&&j<refs.length;i++){if(!clean(cases[i]?.ref,60))cases[i]={...cases[i],ref:refs[j++].slice(0,60)};}paintCases();msg(j+' référence(s) ajoutée(s).');};
 function syncType(){const other=$('opType').value==='other';$('otherField').hidden=!other;$('otherType').disabled=!other;$('otherType').required=other}
 $('opType').onchange=()=>{syncType();if($('opType').value==='other')$('otherType').focus()};
 function resetNormal(){edit=null;$('form').reset();$('date').value=localDate();$('titreSaisie').textContent='Ajouter une opération';$('save').textContent='Ajouter au récapitulatif';$('cancel').hidden=true;syncType();syncOpProfile();updateStudies()}
 function resetTour(){edit=null;$('tourForm').reset();$('tourDate').value=localDate();$('extraFields').replaceChildren();cases=[];caseIndex=0;$('pasteCases').value='';paintCases();$('titreTour').textContent='Tournée de saisies';$('saveTour').textContent='Ajouter la tournée au récapitulatif';$('cancelTour').hidden=true}
 function labelField(fs,label,id,input){
  const l=node('label',label);l.htmlFor=id;input.id=id;fs.append(l,input);return input;
 }
 function addExtra(value={},focus=true){
  const key='extra-'+(++extraId), fs=node('fieldset',null,'extra');fs.dataset.extraId=value.id||crypto.randomUUID();
  fs.append(node('legend','Opération en plus'));
  const r=labelField(fs,'Référence',key+'-ref',node('input'));r.dataset.field='ref';r.maxLength=60;r.value=value.ref||'';
  const t=labelField(fs,'Type d’opération',key+'-type',node('select'));t.dataset.field='type';t.required=true;
  const empty=node('option','Choisir un type');empty.value='';t.append(empty);for(const type of TYPES)t.append(node('option',type));const other=node('option','Autre (saisie libre)');other.value='other';t.append(other);t.value=TYPES.includes(value.type)?value.type:value.type?'other':'';
  const customWrap=node('div'), dWrap=node('div');
  const custom=labelField(customWrap,'Préciser le type',key+'-type-extra',node('input'));custom.dataset.field='custom';custom.maxLength=80;custom.value=t.value==='other'?value.type:'';
  function sync(){const other=t.value==='other';customWrap.hidden=!other;custom.required=other;custom.disabled=!other;}
  t.onchange=sync;sync();fs.append(customWrap);
  const debtor=labelField(dWrap,'SSDH / Nom du débiteur',key+'-debtor',node('input'));debtor.dataset.field='debtor';debtor.maxLength=100;debtor.value=value.debtor||'';fs.append(dWrap);
  const l=labelField(fs,'Serrure',key+'-lock',node('input'));l.dataset.field='lock';l.maxLength=140;l.value=value.lock||'';l.placeholder='Facultatif';
  const remove=button('Retirer cette opération',()=>{fs.remove();$('addExtra').focus()},'danger');remove.disabled=Boolean(value.billedAt);fs.append(remove);
  $('extraFields').append(fs);paintCases();if(focus)r.focus();
 }
 function load(r){r=rows.find(x=>x.id===r.id)||r;msg('');editVersion=cloud.revision(r.id);
  if(r.kind==='tour'){resetTour();edit=r.id;$('tourStudy').value=r.study;$('tourDate').value=r.date;$('tourCount').value=r.count;$('tourProfile').value=profileFor(r.study,r);cases=r.cases.map(x=>({...x}));paintCases();for(const x of r.extras)addExtra(x,false);$('titreTour').textContent='Modifier une tournée';$('saveTour').textContent='Enregistrer la modification';$('cancelTour').hidden=false;view('tour');$('tourStudy').focus();return}
  resetNormal();edit=r.id;for(const k of ['ref','study','lock','date'])$(k).value=r[k];$('opProfile').value=profileFor(r.study,r);$('opDebtor').value=r.debtor;syncOpProfile();$('opType').value=TYPES.includes(r.type)?r.type:r.type?'other':'';$('otherType').value=$('opType').value==='other'?r.type:'';syncType();$('titreSaisie').textContent='Modifier une opération';$('save').textContent='Enregistrer la modification';$('cancel').hidden=false;view('saisie');$('ref').focus();
 }
 async function persist(entry){
  if(!await write(entry,entry.id,edit?editVersion:null))return;
  rememberProfile(entry);undo=null;$('day').value=entry.date;resetNormal();resetTour();view('recap');msg(entry.kind==='tour'?'Tournée partagée.':'Opération partagée.');
 }
 $('form').onsubmit=e=>{e.preventDefault();persist(standard({id:edit||crypto.randomUUID(),ref:$('ref').value,study:$('study').value,type:$('opType').value==='other'?$('otherType').value:$('opType').value,mode:$('opProfile').value,debtor:$('opProfile').value==='debtor'?$('opDebtor').value:'',billedAt:rows.find(r=>r.id===edit)?.billedAt,lock:$('lock').value,date:$('date').value}))};
 $('tourForm').onsubmit=e=>{e.preventDefault();const study=$('tourStudy').value.trim();if(!study){msg('Renseigne l’étude de la tournée.');$('tourStudy').focus();return}
  const mode=$('tourProfile').value, prior=rows.find(r=>r.id===edit), n=count();
  const details=mode==='count'?[]:Array.from({length:n},(_,i)=>casePart({...cases[i],debtor:mode==='debtor'?cases[i]?.debtor:''}));
  const missing=details.findIndex(d=>!d.ref||(mode==='debtor'&&!debtorText(d.debtor)));
  if(missing!==-1){caseIndex=missing;paintCases();msg('Complète le dossier '+(missing+1)+' avant d’enregistrer.');$(details[missing].ref?'caseDebtor':'caseRef').focus();return;}
  const extras=Array.from($('extraFields').querySelectorAll('fieldset'),fs=>{
   const x=Object.fromEntries(Array.from(fs.querySelectorAll('[data-field]'),el=>[el.dataset.field,el.value]));
   return {...x,id:fs.dataset.extraId,type:x.type==='other'?x.custom:x.type,debtor:mode==='debtor'?x.debtor:'',billedAt:prior?.extras?.find(e=>e.id===fs.dataset.extraId)?.billedAt};
  });
  persist(tour({id:edit||crypto.randomUUID(),study,count:n,date:$('tourDate').value,mode,cases:details,billedAt:prior?.billedAt,extras}));
 };
 $('addExtra').onclick=()=>addExtra();
 $('cancel').onclick=$('cancelTour').onclick=()=>{resetNormal();resetTour();view('recap');msg('')};
 $('copyReport').onclick=async()=>{
  const text=dailyReport(rows,$('day').value);if(!text)return;
  try{await navigator.clipboard.writeText(text);$('copyFallback').hidden=true;$('copyText').value='';msg('Compte rendu copié. Tu peux le coller dans votre note.')}
  catch{$('copyFallback').hidden=false;const box=$('copyText');box.value=text;box.focus();box.select();msg('Sélectionne le texte pour le copier manuellement.')}
 };
 $('saisieTab').onclick=()=>{if(edit&&$('saisie').hidden){resetNormal();resetTour()}view('saisie');msg('')};
 $('tourTab').onclick=()=>{if(edit&&$('tour').hidden){resetNormal();resetTour()}view('tour');msg('')};
 $('recapTab').onclick=()=>{view('recap');msg('');void pull(true)};$('day').onchange=()=>{render();msg('')};$('archiveTab').onclick=()=>{view('archive');msg('');void pull(true)};$('archiveDay').onchange=render;$('archiveQuery').oninput=render;
 async function pull(force=false){
  if(!cloud.ready()||busy||loading||(!force&&!['recap','archive'].includes(openView))||document.hidden)return;
  loading=true;
  try{
   const before=cloud.signature();rows=await cloud.all();$('teamSyncStatus').textContent='Synchronisé avec le carnet partagé.';
   if(force||before!==cloud.signature()){
    updateStudies();if(['recap','archive'].includes(openView))render();
   }
  }catch(e){if(e.status===401){await signOut();$('teamAuthStatus').textContent='Session expirée. Reconnecte-toi.';}else {$('teamSyncStatus').textContent='Actualisation indisponible. Les données affichées peuvent dater.';}}
  finally{loading=false;}
 }
 async function signOut(){
  $('teamApp').hidden=true;$('teamLogin').hidden=false;rows=[];edit=null;undo=null;
  $('preview').replaceChildren();$('archivePreview').replaceChildren();$('copyText').value='';resetNormal();resetTour();msg('');await cloud.stop();
 }
 async function openTeam(){
  rows=await cloud.all();
  $('teamLogin').hidden=true;$('teamApp').hidden=false;$('teamAuthStatus').textContent='';
  $('day').value=localDate();resetNormal();resetTour();
  if(romuald){$('saisieTab').hidden=true;$('tourTab').hidden=true;view('recap');}else view('saisie');
  $('teamSyncStatus').textContent='Synchronisé avec le carnet partagé.';
 }
 $('teamAuthForm').onsubmit=async e=>{
  e.preventDefault();$('teamSubmit').disabled=true;$('teamAuthStatus').textContent='Connexion et synchronisation…';
  let password=$('teamPassword').value;$('teamPassword').value='';
  try{
   const remember=Boolean($('teamRemember')?.checked);
   await cloud.start($('teamEmail').value.trim(),password,remember);await openTeam();
   if(remember&&!cloud.remembered())$('teamSyncStatus').textContent='Synchronisé. Ce navigateur ne mémorise pas la connexion.';
  }catch(e){await cloud.stop();$('teamAuthStatus').textContent=e.message||'Connexion impossible.';}finally{password='';$('teamSubmit').disabled=false;}
 };
 async function restoreTeam(){
  $('teamSubmit').disabled=true;$('teamAuthStatus').textContent='Vérification de la connexion…';
  try{if(await cloud.resume()){await openTeam();}else $('teamAuthStatus').textContent='';}
  catch(e){if([401,403].includes(e.status))await cloud.stop();$('teamAuthStatus').textContent='Reconnexion indisponible. Recharge la page ou reconnecte-toi.';}
  finally{$('teamSubmit').disabled=false;}
 }
 void restoreTeam();
 $('teamReload').onclick=()=>pull(true);$('teamSignOut').onclick=()=>{if(!busy&&!loading)signOut();};
 window.setInterval(()=>pull(),15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void pull(true);});
 window.addEventListener('storage',e=>{if((e.key===TEAM_SESSION||e.key===null)&&cloud.remembered()&&!e.newValue)void signOut();});
}