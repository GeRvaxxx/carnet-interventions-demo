'use strict';
const OLD='carnet-interventions-atlas-v1', PREV='carnet-interventions-atlas-v2', KEY='carnet-interventions-atlas-v4';
const TYPES=['PVD','Saisie','Constat','Reprise','Visite','Expulsion'], EXTRAS=['Expulsion','Constat','Reprise'];
const localDate=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const dateOrToday=v=>validDay(v)?v:localDate();
const part=v=>({ref:clean(v.ref,60),type:clean(v.type??v.op,80),lock:clean(v.lock,140)});
function standard(v){return {kind:'standard',id:v.id,study:clean(v.study,80),date:dateOrToday(v.date),...part(v)}}
function tour(v){return {kind:'tour',id:v.id,study:clean(v.study,80),date:dateOrToday(v.date),count:Math.max(1,Math.min(9999,Math.floor(Number(v.count)||1))),extras:Array.isArray(v.extras)?v.extras.filter(x=>x&&EXTRAS.includes(x.type)).map(part):[]}}
const plural={Reprise:['reprise','reprises'],Constat:['constat','constats'],Expulsion:['expulsion','expulsions']};
function tourSummary(r){const totals=new Map();for(const x of r.extras)totals.set(x.type,(totals.get(x.type)??0)+1);return [r.count+' '+(r.count===1?'saisie':'saisies'),...[...totals].map(([type,n])=>n+' '+plural[type][n===1?0:1])].join(' + ')}
const extraLine=r=>[r.ref||'Sans référence',r.type,r.lock].filter(Boolean).join(' · ');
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
function withoutTests(input){
 let count=0;const rows=[];
 for(const r of input){
  if(r.kind==='tour'){const extras=r.extras.filter(x=>!isTestRef(x.ref));count+=r.extras.length-extras.length;rows.push(extras.length===r.extras.length?r:{...r,extras});}
  else if(isTestRef(r.ref))count++;
  else rows.push(r);
 }
 return {rows,count};
}
function grouped(rows,date){
 const m=new Map();for(const r of rows){if(r.date!==date)continue;const key=r.study.toLocaleLowerCase('fr');if(!m.has(key))m.set(key,{study:r.study||'Étude non renseignée',rows:[]});m.get(key).rows.push(r)}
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
function dailyReport(rows,date){
 const groups=grouped(rows,date);
 if(!groups.length)return '';
 const longDate=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
 const blocks=['Récapitulatif Romuald — '+longDate];
 for(const g of groups){
  const lines=[g.study];
  for(const r of g.rows.filter(x=>x.kind==='standard')){
   lines.push('• '+[r.ref?'Réf. '+r.ref:'Sans référence',r.type,r.lock].filter(Boolean).join(' — '));
  }
  for(const r of g.rows.filter(x=>x.kind==='tour')){
   lines.push('Tournée de saisies : '+tourSummary(r));
   for(const x of r.extras) lines.push('• '+extraLine(x));
  }
  blocks.push(lines.join('\n'));
 }
 return blocks.join('\n\n');
}
if(typeof module!=='undefined')module.exports={standard,tour,restore,sample,tourSummary,extraLine,grouped,isTestRef,withoutTests,dailyReport};
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);
 const node=(tag,text,klass)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(klass)e.className=klass;return e};
 const msg=t=>{$('status').textContent=t};
 const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
 let rows=restore(read(KEY),read(PREV),read(OLD)), edit=null, extraId=0, undo=null;
 try{localStorage.setItem(KEY,JSON.stringify(rows))}catch{}
 function view(name){for(const [id,tab] of [['saisie','saisieTab'],['tour','tourTab'],['recap','recapTab']]){$(id).hidden=id!==name;$(tab).setAttribute('aria-pressed',String(id===name))}if(name==='recap')render()}
 function button(label,fn,klass='edit'){const b=node('button',label,klass);b.type='button';b.onclick=fn;return b}
 function deleteRows(next,message){
  const before=rows;
  try{localStorage.setItem(KEY,JSON.stringify(next));rows=next}catch{msg('Suppression impossible sur cet appareil. Rien n’a été supprimé.');return}
  undo=before;render();updateStudies();msg(message);
 }
 function deleteOne(r){
  const label=r.kind==='tour'?'cette tournée et ses opérations associées':r.ref?'l’opération '+r.ref:'cette opération sans référence';
  if(confirm('Supprimer '+label+' ?'))deleteRows(rows.filter(x=>x.id!==r.id),'Supprimé.');
 }
 $('clearTests').onclick=()=>{
  const result=withoutTests(rows);if(!result.count)return;
  if(confirm('Retirer '+result.count+(result.count===1?' opération marquée comme test':' opérations marquées comme tests')+
    ', toutes dates confondues ? Les tournées et les autres références sont conservées.')){
   deleteRows(result.rows,result.count+(result.count===1?' opération de test supprimée.':' opérations de test supprimées.'));
  }
 };
 $('undoDelete').onclick=()=>{
  if(!undo)return;
  try{localStorage.setItem(KEY,JSON.stringify(undo));rows=undo;undo=null}catch{msg('Impossible d’annuler la suppression.');return}
  render();updateStudies();msg('Suppression annulée.');
 };
 function render(){
  const n=withoutTests(rows).count;$('cleanup').hidden=!n;
  $('cleanupHint').textContent=n+(n===1?' référence repérée':' références repérées')+' sur cet appareil, toutes dates confondues.';
  $('undoDelete').hidden=!undo;
  const day=$('day').value, groups=grouped(rows,day), list=$('preview'), tints=studyTints(rows);list.replaceChildren();
  function tint(section,group){const pair=tints.get(studyKey(group.rows[0].study));if(pair){section.style.setProperty('--study-tint',pair[0]);section.style.setProperty('--study-outline',pair[1]);}}
  $('copyReport').disabled=!groups.length;$('copyFallback').hidden=true;$('copyText').value='';
  if(!groups.length){list.append(node('p',day?'Aucune opération enregistrée à cette date.':'Choisis une date pour afficher les opérations.','card empty'));return}
  for(const g of groups){
   const regular=g.rows.filter(r=>r.kind==='standard');if(!regular.length)continue;
   const section=node('section',null,'card study'), head=node('header',null,'study-head'), ul=node('ul',null,'rows');
   tint(section,g);head.append(node('h3',g.study),node('span',regular.length+(regular.length===1?' opération':' opérations')));section.append(head,ul);
   for(const r of regular){
    const row=node('li',null,'row'), info=node('div');
    if(r.ref)info.append(node('span','Référence','ref-label'));
    info.append(node('strong',r.ref||'Sans référence','reference'));
    const details=[r.type,r.lock].filter(Boolean).join(' / ');if(details)info.append(node('p',details,'op-info'));
    const b=button('Modifier',()=>load(r));b.setAttribute('aria-label','Modifier '+(r.ref?'la référence '+r.ref:'l’opération sans référence'));
    const actions=node('div',null,'row-actions'), del=button('Supprimer',()=>deleteOne(r),'danger');
    del.setAttribute('aria-label','Supprimer '+(r.ref?'la référence '+r.ref:'l’opération sans référence'));
    actions.append(b,del);row.append(info,actions);ul.append(row);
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
     block.append(node('h4','Tournée de saisies','tour-title'),node('p',tourSummary(r),'tour-summary'));
     for(const x of r.extras)ul2.append(node('li',extraLine(x)));if(r.extras.length)block.append(ul2);
     const b=button('Modifier',()=>load(r));b.setAttribute('aria-label','Modifier la tournée de '+g.study);
     const actions=node('div',null,'tour-actions'), del=button('Supprimer',()=>deleteOne(r),'danger');
     del.setAttribute('aria-label','Supprimer la tournée de '+g.study);actions.append(b,del);block.append(actions);section.append(block);
    }
    recap.append(section);
   }
   list.append(recap);
  }
 }
 function updateStudies(){$('studies').replaceChildren(...Array.from(new Set(rows.map(r=>r.study).filter(Boolean))).map(s=>{const el=node('option');el.value=s;return el}))}
 function syncType(){const other=$('opType').value==='other';$('otherField').hidden=!other;$('otherType').disabled=!other;$('otherType').required=other}
 $('opType').onchange=()=>{syncType();if($('opType').value==='other')$('otherType').focus()};
 function resetNormal(){edit=null;$('form').reset();$('date').value=localDate();$('titreSaisie').textContent='Ajouter une opération';$('save').textContent='Ajouter au récapitulatif';$('cancel').hidden=true;syncType();updateStudies()}
 function resetTour(){edit=null;$('tourForm').reset();$('tourDate').value=localDate();$('extraFields').replaceChildren();$('titreTour').textContent='Tournée de saisies';$('saveTour').textContent='Ajouter la tournée au récapitulatif';$('cancelTour').hidden=true}
 function labelField(fs,label,id,input){
  const l=node('label',label);l.htmlFor=id;input.id=id;fs.append(l,input);return input;
 }
 function addExtra(value={},focus=true){
  const key='extra-'+(++extraId), fs=node('fieldset',null,'extra');
  fs.append(node('legend','Opération en plus'));
  const r=labelField(fs,'Référence',key+'-ref',node('input'));r.dataset.field='ref';r.maxLength=60;r.value=value.ref||'';
  const t=labelField(fs,'Type d’opération',key+'-type',node('select'));t.dataset.field='type';t.required=true;
  const empty=node('option','Choisir un type');empty.value='';t.append(empty);for(const type of EXTRAS)t.append(node('option',type));t.value=value.type||'';
  const l=labelField(fs,'Serrure',key+'-lock',node('input'));l.dataset.field='lock';l.maxLength=140;l.value=value.lock||'';l.placeholder='Facultatif';
  fs.append(button('Retirer cette opération',()=>{fs.remove();$('addExtra').focus()}));
  $('extraFields').append(fs);if(focus)r.focus();
 }
 function load(r){msg('');
  if(r.kind==='tour'){resetTour();edit=r.id;$('tourStudy').value=r.study;$('tourDate').value=r.date;$('tourCount').value=r.count;for(const x of r.extras)addExtra(x,false);$('titreTour').textContent='Modifier une tournée';$('saveTour').textContent='Enregistrer la modification';$('cancelTour').hidden=false;view('tour');$('tourStudy').focus();return}
  resetNormal();edit=r.id;for(const k of ['ref','study','lock','date'])$(k).value=r[k];$('opType').value=TYPES.includes(r.type)?r.type:r.type?'other':'';$('otherType').value=$('opType').value==='other'?r.type:'';syncType();$('titreSaisie').textContent='Modifier une opération';$('save').textContent='Enregistrer la modification';$('cancel').hidden=false;view('saisie');$('ref').focus();
 }
 function persist(entry){const next=edit?rows.map(r=>r.id===edit?entry:r):[...rows,entry];try{localStorage.setItem(KEY,JSON.stringify(next));rows=next}catch{msg('Impossible d’enregistrer sur cet appareil. Rien n’a été ajouté.');return}
  undo=null;$('day').value=entry.date;resetNormal();resetTour();view('recap');msg(entry.kind==='tour'?'Tournée enregistrée.':'Opération enregistrée.');
 }
 $('form').onsubmit=e=>{e.preventDefault();persist(standard({id:edit||crypto.randomUUID(),ref:$('ref').value,study:$('study').value,type:$('opType').value==='other'?$('otherType').value:$('opType').value,lock:$('lock').value,date:$('date').value}))};
 $('tourForm').onsubmit=e=>{e.preventDefault();const study=$('tourStudy').value.trim();if(!study){msg('Renseigne l’étude de la tournée.');$('tourStudy').focus();return}
  const extras=Array.from($('extraFields').querySelectorAll('fieldset'),fs=>Object.fromEntries(Array.from(fs.querySelectorAll('[data-field]'),x=>[x.dataset.field,x.value])));
  persist(tour({id:edit||crypto.randomUUID(),study,count:$('tourCount').value,date:$('tourDate').value,extras}));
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
 $('recapTab').onclick=()=>{view('recap');msg('')};$('day').onchange=()=>{render();msg('')};
 $('day').value=localDate();resetNormal();resetTour();render();
}