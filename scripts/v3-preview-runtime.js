// Preview-only runtime. The existing 3D renderer and puzzle mechanics are retained.
const V3_ROOMS=Array.from({length:10},(_,r)=>V3_DATA.filter(q=>q.room===r));
const V3_REVIEWED=V3_ROOMS.map(room=>room.filter(q=>q.reviewed));
const V3_SECTION_GROUPS=[
 ["Πρώτη περίοδος (10ος αι.–1453)","Δημοτικό τραγούδι","Παραλογές","Ακριτικά τραγούδια","Του Χάροντα – Του Κάτω Κόσμου","Ιστορικά τραγούδια","Κλέφτικα τραγούδια","Η λόγια δημιουργία","Έπος του Διγενή Ακρίτα","Πτωχοπροδρομικά","Ιπποτικά μυθιστορήματα","Χρονικά","Θρήνοι"],
 ["Δεύτερη περίοδος (1453–1669)","Καταλόγια","Κυπριακά","Κρητική λογοτεχνία"],
 ["Τρίτη περίοδος (1669–1830)","Λαϊκές αφηγήσεις","Εκκλησιαστική ρητορική","Νεοελληνικός Διαφωτισμός","Οι πρόδρομοι","Απομνημονεύματα"],
 ["Επτανησιακή Σχολή"],
 ["Φαναριώτες και Ρομαντική Σχολή των Αθηνών","Ποίηση του Ρομαντισμού","Η πεζογραφία – Το μυθιστόρημα"],
 ["Ξένη λογοτεχνία"],
 ["Νέα Αθηναϊκή Σχολή","Ποίηση της Νέας Αθηναϊκής Σχολής","Δημοτικισμός"],
 ["Θεωρία λογοτεχνίας"]
];
const V3_PERIODS=[...new Set(V3_DATA.flatMap(q=>q.periods))];
const v3NameParts=name=>{
 const base=name.replace(/\s*\([^)]*\)\s*$/,'').trim(), suffix=name.slice(base.length);
 const unchanged=['Δημοτικό τραγούδι','Πρωτότυπο διδακτικό παράδειγμα','Κοσμάς Αιτωλός','Ευθύμιος'];
 if(unchanged.includes(base)||!base.includes(' '))return {key:base,label:name};
 const words=base.split(/\s+/),last=words.pop();
 return {key:last+' '+words.join(' '),label:last+', '+words.join(' ')+suffix};
};
const v3AuthorCompare=(a,b)=>v3NameParts(a).key.localeCompare(v3NameParts(b).key,'el')||a.localeCompare(b,'el');
const v3Authors=q=>q.authors||[q.author];
const v3AuthorMatches=(q,a)=>a==='all'||v3Authors(q).includes(a);
const V3_SEEN='literary-room-v3-preview-seen';
let v3Seen=new Set();
try{const old=JSON.parse(getStore(V3_SEEN)||'[]');if(Array.isArray(old))v3Seen=new Set(old.filter(id=>typeof id==='string'));}catch{}
bankFor=function(collection){return collection==='v3-all'?V3_ROOMS:V3_REVIEWED};
const v3PeriodMatches=(q,p)=>p==='all'||q.periods.includes(p);
available=function(){
 const bank=bankFor($('collection').value),p=$('period').value,a=$('author').value,w=$('work').value,d=$('level').value,n=$('count').value;
 return [...document.querySelectorAll('[data-room]:checked')].map(x=>+x.value).map(r=>({r,questions:bank[r].filter(q=>v3PeriodMatches(q,p)&&v3AuthorMatches(q,a)&&(w==='all'||q.work===w)&&(d==='all'||q.level===+d))})).filter(x=>x.questions.length).map(x=>({...x,count:n==='all'?x.questions.length:Math.min(+n,x.questions.length)}));
};
filterValues=function(){
 const b=bankFor($('collection').value).flat().filter(q=>v3PeriodMatches(q,$('period').value)),prevA=$('author').value,prevW=$('work').value;
 const fill=(id,values,prev,label)=>{
  const el=$(id);el.replaceChildren(new Option(label,'all'));
  for(const v of [...new Set(values)].filter(Boolean).sort(id==='author'?v3AuthorCompare:(a,b)=>a.localeCompare(b,'el')))el.add(new Option(id==='author'?v3NameParts(v).label:v,v));
  if([...el.options].some(x=>x.value===prev))el.value=prev;
 };
 fill('author',b.flatMap(v3Authors),prevA,'Όλοι οι συγγραφείς');
 fill('work',b.filter(q=>v3AuthorMatches(q,$('author').value)).map(q=>q.work),prevW,'Όλα τα έργα');
 updateMenu();
};
const v3SafeSource=url=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&((u.hostname==='ebooks.edu.gr'&&u.pathname.startsWith('/ebooks/'))||(u.hostname==='dev.old.ebooks.edu.gr'&&u.pathname.startsWith('/modules/ebook/show.php/DSGL-A111/')));}catch{return false}};
const legacyV3Passage=passage;
const V3_BY_ID=new Map(V3_DATA.map(q=>[q.id,q]));
passage=function(q){
 if(!q.periods)return legacyV3Passage(q);
 // Restore older saved games without embedding stale reading material.
 const canonical=V3_BY_ID.get(q.id)||q;
 const refs=canonical.readingRefs||canonical.sourceRefs||[{url:canonical.sourceUrl,locator:canonical.sourceLocator,work:canonical.work,author:canonical.author}];
 if(q.category==='theory'){
  const r=refs[0], title=esc(r.locator||'Θεωρία λογοτεχνίας');
  return '<p class="source"><strong>Πρωτότυπο διδακτικό παράδειγμα</strong></p><blockquote class="quote" style="white-space:pre-wrap">'+esc(q.text)+'</blockquote><p class="source">Πηγή θεωρίας: '+esc(q.source)+'</p><p class="source">'+(v3SafeSource(r.url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(r.url)+'">'+title+'</a>':title)+'</p>';
 }
 const excerpts=canonical.excerpts||[];
 const cards=refs.map((r,i)=>{
  const label=refs.length>1?'Κείμενο '+(i+1)+': ':'';
  const title=esc(r.locator||'Σχολικό κείμενο');
  const heading=esc([r.author,r.work].filter(Boolean).join(' — '));
  const selected=excerpts.filter(e=>e.url===r.url&&e.work===(r.work||canonical.work));
  const blocks=selected.map(e=>'<figure style="margin:.65em 0"><blockquote class="quote v3-excerpt" style="white-space:pre-wrap;overflow-wrap:anywhere;margin:.25em 0">'+esc(e.text)+'</blockquote><figcaption class="source">'+(e.kind==='school_paratext'?'Σχολικό σημείωμα':'Αυτούσιο χωρίο')+' · '+esc(e.locator)+'</figcaption></figure>').join('');
  const verified=selected.find(e=>e.verifiedUrl&&v3SafeSource(e.verifiedUrl));
  const readingUrl=verified?verified.verifiedUrl:r.url;
  const link=v3SafeSource(readingUrl)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(readingUrl)+'">'+title+'</a>':title;
  return '<section class="v3-reading-card" style="border:1px solid #8d7858;border-radius:8px;padding:.65em .8em;margin:.5em 0"><p class="source" style="margin:0 0 .35em"><strong>'+label+heading+'</strong></p>'+ (blocks||'<p class="source">Διάβασε το σχετικό χωρίο από το σχολικό ανθολόγιο.</p>')+(blocks?'<p class="source v3-context-note">Για τα πλήρη συμφραζόμενα, συμβουλεύσου το σχολικό κείμενο.</p>':'')+'<p class="source">Σχολικό ανθολόγιο: '+link+'</p></section>';
 }).join('');
 const guide=!excerpts.length&&canonical.text?'<div class="note v3-reading-guide"><strong>Οδηγός ανάγνωσης</strong><p>'+esc(canonical.text)+'</p><p class="source">Ο οδηγός δεν είναι αυτούσιο απόσπασμα. Άνοιξε το σχολικό κείμενο από τον σύνδεσμο.</p></div>':'';
 return '<div class="v3-reading" aria-label="Κείμενα προς μελέτη"><p class="source"><strong>Κείμενα προς μελέτη</strong></p>'+guide+cards+'</div>';
};
const v3OldMenu=menu;
menu=function(){
 v3OldMenu();
 const el=$('collection');el.replaceChildren(new Option('Πλήρης συλλογή','v3-reviewed'));el.style.display='none';for(const label of document.querySelectorAll('label[for="collection"]'))label.style.display='none';if(el.parentElement?.tagName==='LABEL')el.parentElement.style.display='none';
 const periodEl=$('period');periodEl.replaceChildren(new Option('Όλες οι ενότητες','all'));for(const label of document.querySelectorAll('label[for="period"]'))label.textContent='Λογοτεχνική περίοδος / ενότητα';for(const group of V3_SECTION_GROUPS){const [period,...sections]=group;if(!V3_PERIODS.includes(period))continue;periodEl.add(new Option(period,period));for(const section of sections)if(V3_PERIODS.includes(section))periodEl.add(new Option('　'+section,section));}for(const p of V3_PERIODS)if(![...periodEl.options].some(o=>o.value===p))periodEl.add(new Option(p,p));
 const all=$('count').querySelector('option[value="all"]');if(all)all.textContent='Όλες οι διαθέσιμες';
 $('legacyImport')?.remove();
 // Retain file-import functionality internally, but do not expose technical controls in the student menu.
 for(const node of $('dialogBody').querySelectorAll('label,button,a,span,p,summary')){
  const t=node.textContent.trim();
  if(/^(Εισαγωγή|Εξαγωγή) προόδου(?:\s+JSON)?$/i.test(t)||/^(Εισαγωγή|Εξαγωγή)\s+JSON$/i.test(t)||/πρώτη φιλολογική επιμέλεια|εκκρεμούν ανεξάρτητη αξιολόγηση/i.test(t)){
   const control=node.closest('button,label,a,summary')||node;
   control.style.display='none';
   if(control.tagName==='LABEL'&&control.htmlFor){const target=document.getElementById(control.htmlFor);if(target?.type==='file')target.style.display='none';}
  }
 }
 filterValues();
};
function selectV3Rooms(rows,level,seen=v3Seen,storeKey=V3_SEEN){
 const workCounts=new Map(),sessionLevelCounts={1:0,2:0,3:0};
 const out=rows.map(({r,questions,count})=>{
  const pool=shuffle(questions),picked=[],used=new Set(),levelCounts={1:0,2:0,3:0};
  // Reset this eligible pool only when its previous cycle has ended.
  if(pool.every(q=>seen.has(q.id)))for(const q of pool)seen.delete(q.id);
  while(picked.length<count){
   const candidates=pool.filter(q=>!used.has(q.id));
   // Prefer unseen questions; balance difficulty locally, then across the whole session.
   candidates.sort((a,b)=>Number(seen.has(a.id))-Number(seen.has(b.id))
    || (level==='all'?levelCounts[a.level]-levelCounts[b.level]:0)
    || (level==='all'?sessionLevelCounts[a.level]-sessionLevelCounts[b.level]:0)
    || (workCounts.get(a.work)||0)-(workCounts.get(b.work)||0));
   const q=candidates[0];if(!q)break;used.add(q.id);picked.push(q);levelCounts[q.level]++;sessionLevelCounts[q.level]++;workCounts.set(q.work,(workCounts.get(q.work)||0)+1);
  }
  for(const q of picked)seen.add(q.id);
  if(level==='all')picked.sort((a,b)=>a.level-b.level);
  return {r,questions:picked};
 });
 if(storeKey)putStore(storeKey,JSON.stringify([...seen]));return out;
}
const v3OldRestore=restore;
restore=function(data){
 const ids=new Set(V3_DATA.map(q=>q.id));
 if(!data?.s?.rooms?.every(r=>Array.isArray(r.questions)&&r.questions.every(q=>ids.has(q.id))))throw Error('Η αποθήκευση δεν ανήκει στην τράπεζα v3.');
 return v3OldRestore(data);
};

// Long readings must open at their beginning, before the answer controls.
const v3OldShow=show;
show=function(title,html){
 v3OldShow(title,html);
 if($('dialogBody').querySelector('.v3-reading-card')){
  const heading=$('dialogTitle');
  heading.tabIndex=-1;
  heading.focus({preventScroll:true});
  heading.closest('.dialog').scrollTop=0;
  $('overlay').scrollTop=0;
 }
};


// Quick session controls: preserve existing filters, room order and save format.
const v3BaseUpdateMenu=updateMenu;
updateMenu=function(){
 v3BaseUpdateMenu();
 const count=$('count'), estimate=$('estimate');
 if(!count||!estimate)return;
 const rows=available(), total=rows.reduce((n,r)=>n+r.count,0);
 estimate.setAttribute('role','status');
 estimate.setAttribute('aria-live','polite');
 estimate.setAttribute('aria-atomic','true');
 estimate.textContent=total?rows.length+' αίθουσες · '+total+' γρίφοι στην παρτίδα':'Δεν υπάρχουν γρίφοι με αυτά τα φίλτρα. Άλλαξε τα φίλτρα ή επίλεξε αίθουσες.';
 for(const b of document.querySelectorAll('[data-v3-preset]'))b.setAttribute('aria-pressed',String(b.dataset.v3Preset===count.value));
};
const v3BaseSessionMenu=menu;
menu=function(){
 v3BaseSessionMenu();
 const count=$('count'), label=document.querySelector('label[for="count"]');
 if(!count||!label)return;
 const panel=document.createElement('div');
 panel.id='v3-session-controls';
 panel.className='panel';
 panel.style.margin='0 0 12px';
 panel.innerHTML='<p style="margin:0 0 8px"><strong>Γρήγορη επιλογή παρτίδας</strong></p><div class="row" role="group" aria-label="Αριθμός γρίφων ανά αίθουσα"><button type="button" class="small" data-v3-preset="1" aria-pressed="false">Σύντομη · 1</button><button type="button" class="small" data-v3-preset="3" aria-pressed="false">Κανονική · 3</button><button type="button" class="small" data-v3-preset="5" aria-pressed="false">Εκτεταμένη · 5</button></div><p class="muted" style="margin:8px 0">Μέγιστος αριθμός γρίφων ανά επιλεγμένη αίθουσα. Ο συνολικός αριθμός υπολογίζεται με βάση τα φίλτρα.</p><button type="button" id="v3-reset-filters" class="small">Επαναφορά φίλτρων και αιθουσών</button>';
 label.before(panel);
 panel.querySelectorAll('[data-v3-preset]').forEach(b=>b.onclick=()=>{
  count.value=b.dataset.v3Preset;
  updateMenu();
 });
 $('v3-reset-filters').onclick=()=>{
  $('period').value='all';
  $('author').value='all';
  $('work').value='all';
  $('level').value='all';
  count.value='3';
  document.querySelectorAll('[data-room]').forEach(b=>b.checked=true);
  filterValues();
 };
 const style=document.createElement('style');
 style.id='v3-session-controls-style';
 style.textContent='#v3-session-controls [aria-pressed="true"]{background:var(--gold);color:#241d13;border-color:var(--gold);font-weight:700}#v3-session-controls button{min-height:44px;white-space:normal}';
 if(!document.getElementById(style.id))document.head.append(style);
 updateMenu();
};


// Independent reading practice: question IDs only, no mutation of the 3D game.
const V3_PRACTICE_STORE='literary-room-v3-reading-practice';
let v3Practice=null, v3PracticeStored=true;
function v3ValidPractice(data){
 return !!data&&data.version===1&&Array.isArray(data.ids)&&data.ids.length>0&&data.ids.length<=V3_DATA.length&&new Set(data.ids).size===data.ids.length&&data.ids.every(id=>V3_BY_ID.has(id))&&Array.isArray(data.answers)&&data.answers.length<=data.ids.length&&data.answers.every((a,i)=>typeof a==='string'&&V3_BY_ID.get(data.ids[i]).options.includes(a));
}
try{const data=JSON.parse(getStore(V3_PRACTICE_STORE)||'null');if(v3ValidPractice(data))v3Practice=data;}catch{}
function v3SavePractice(){v3PracticeStored=putStore(V3_PRACTICE_STORE,JSON.stringify(v3Practice));}
function v3PracticeShow(title,html){
 show(title,html);
 const heading=$('dialogTitle');
 heading.tabIndex=-1;
 heading.focus({preventScroll:true});
 heading.closest('.dialog').scrollTop=0;
 $('overlay').scrollTop=0;
}
function v3PracticeStorageNotice(){
 return v3PracticeStored?'':'<p class="notice" role="status">Η πρόοδος διατηρείται μόνο όσο παραμένει ανοιχτή η σελίδα. Η αποθήκευση στη συσκευή δεν ήταν διαθέσιμη.</p>';
}
function v3StartPractice(ids){
 if(!ids.length)return;
 if(v3Practice&&v3Practice.answers.length<v3Practice.ids.length&&!confirm('Να αντικατασταθεί η προηγούμενη εξάσκηση; Η παρτίδα 3D δεν επηρεάζεται.'))return;
 v3Practice={version:1,ids:[...ids],answers:[]};
 v3SavePractice();
 v3PracticeQuestion();
}
function v3PracticeQuestion(){
 if(!v3ValidPractice(v3Practice)){menu();return;}
 const index=v3Practice.answers.length,total=v3Practice.ids.length;
 if(index===total){v3PracticeResults();return;}
 const q=V3_BY_ID.get(v3Practice.ids[index]),opts=shuffle([...q.options]);
 v3PracticeShow('Λογοτεχνική εξάσκηση · '+(index+1)+'/'+total,
  '<div class="meta"><span>'+esc(ROOM_NAMES[q.room])+' · '+esc(labels[q.level-1]||'Γρίφος')+'</span><span>Απαντήθηκαν '+index+' / '+total+'</span></div>'+
  '<progress aria-label="Πρόοδος εξάσκησης" value="'+index+'" max="'+total+'" style="width:100%;accent-color:var(--gold)"></progress>'+
  passage(q)+'<p><strong>'+esc(q.prompt)+'</strong></p><div class="answers">'+opts.map((a,i)=>'<button type="button" data-practice-answer="'+i+'">'+esc(a)+'</button>').join('')+
  '</div><div id="v3-practice-feedback" aria-live="polite"></div><div id="v3-practice-storage">'+v3PracticeStorageNotice()+'</div><div class="row">'+button('v3-practice-next',index+1===total?'Αποτελέσματα':'Επόμενος γρίφος','primary')+button('v3-practice-pause','Επιστροφή στο μενού')+'</div>');
 $('v3-practice-next').disabled=true;
 $('v3-practice-next').onclick=v3PracticeQuestion;
 $('v3-practice-pause').onclick=menu;
 let answered=false;
 document.querySelectorAll('[data-practice-answer]').forEach(b=>b.onclick=()=>{
  if(answered)return;
  answered=true;
  const answer=opts[+b.dataset.practiceAnswer],ok=answer===q.correct;
  v3Practice.answers.push(answer);
  v3SavePractice();
  document.querySelectorAll('[data-practice-answer]').forEach(x=>{x.disabled=true;if(opts[+x.dataset.practiceAnswer]===q.correct)x.classList.add('good');});
  if(!ok)b.classList.add('bad');
  $('v3-practice-feedback').innerHTML='<p class="'+(ok?'good':'bad')+'"><strong>'+ (ok?'Σωστή απάντηση.':'Λανθασμένη απάντηση. Ορθή: '+esc(q.correct))+'</strong></p><p>'+esc(q.why)+'</p>';
  $('v3-practice-storage').innerHTML=v3PracticeStorageNotice();
  $('v3-practice-next').disabled=false;
 });
}
function v3PracticeResults(){
 const rows=v3Practice.ids.map((id,i)=>({q:V3_BY_ID.get(id),answer:v3Practice.answers[i]}));
 const wrong=rows.filter(r=>r.answer!==r.q.correct),right=rows.length-wrong.length;
 v3PracticeShow('Αποτελέσματα λογοτεχνικής εξάσκησης',
 '<div class="grid"><div class="stat"><strong id="v3-practice-score">'+right+'/'+rows.length+'</strong>Σωστές απαντήσεις</div><div class="stat"><strong>'+Math.round(100*right/rows.length)+'%</strong>Ποσοστό επιτυχίας</div><div class="stat"><strong>'+wrong.length+'</strong>Λάθη</div></div><h3>Ανά θεματική ενότητα</h3>'+
 [...new Set(rows.map(r=>r.q.room))].map(roomId=>{const group=rows.filter(r=>r.q.room===roomId);return '<p>'+esc(ROOM_NAMES[roomId])+': '+group.filter(r=>r.answer===r.q.correct).length+'/'+group.length+'</p>';}).join('')+
 '<div class="row">'+button('v3-practice-review','Ανασκόπηση απαντήσεων')+button('v3-practice-retry','Επανάληψη λαθών')+button('v3-practice-menu','Επιστροφή στο αρχικό μενού','primary')+'</div><div id="v3-practice-review-list" hidden></div>'+v3PracticeStorageNotice());
 $('v3-practice-menu').onclick=menu;
 $('v3-practice-retry').disabled=!wrong.length;
 $('v3-practice-retry').onclick=()=>v3StartPractice(wrong.map(r=>r.q.id));
 $('v3-practice-review').onclick=()=>{
  const el=$('v3-practice-review-list');
  el.hidden=!el.hidden;
  if(!el.hidden&&!el.hasChildNodes())for(const row of rows){
   const item=document.createElement('details');item.className='review';
   item.innerHTML='<summary>'+esc(row.q.prompt)+' · '+(row.answer===row.q.correct?'Σωστά':'Λάθος')+'</summary>'+passage(row.q)+'<p>Απάντησή σου: '+esc(row.answer)+'</p><p>Ορθή απάντηση: '+esc(row.q.correct)+'</p><p>'+esc(row.q.why)+'</p>';
   el.append(item);
  }
 };
}
const v3PracticeBaseUpdateMenu=updateMenu;
updateMenu=function(){v3PracticeBaseUpdateMenu();if($('v3-practice-start'))$('v3-practice-start').disabled=$('go').disabled;};
const v3PracticeBaseMenu=menu;
menu=function(){
 v3PracticeBaseMenu();
 const go=$('go');if(!go)return;
 const panel=document.createElement('div');panel.className='panel';panel.id='v3-practice-entry';
 panel.innerHTML='<h3>Λογοτεχνική εξάσκηση</h3><p>Ατομική μελέτη με τα ίδια φίλτρα και τον επιλεγμένο αριθμό γρίφων, χωρίς περιήγηση ή μηχανισμούς απόδρασης. Η πρόοδος του παιχνιδιού 3D παραμένει χωριστή.</p><div class="row">'+button('v3-practice-start','Έναρξη εξάσκησης','primary')+(v3Practice?button('v3-practice-resume',v3Practice.answers.length===v3Practice.ids.length?'Προηγούμενα αποτελέσματα':'Συνέχεια εξάσκησης'):'')+'</div>';
 go.closest('.row').after(panel);
 $('v3-practice-start').onclick=()=>{
  const rows=available();
  const ids=selectV3Rooms(rows,$('level').value,new Set(),null).flatMap(r=>r.questions.map(q=>q.id));
  v3StartPractice(ids);
 };
 if($('v3-practice-resume'))$('v3-practice-resume').onclick=v3PracticeQuestion;
 updateMenu();
};


// Optional navigation guidance: route through walkable cells, never teleport or solve puzzles.
function v3NavPath(l,from,to){
 if(!l||!from||!to||!isClear(l,...from,.18)||!isClear(l,...to,.18))return [];
 const sx=Math.floor(from[0]),sz=Math.floor(from[1]),tx=Math.floor(to[0]),tz=Math.floor(to[1]);
 const key=(x,z)=>z*W+x, start=key(sx,sz),end=key(tx,tz);
 const queue=[start],parents=new Map([[start,null]]);
 for(let i=0;i<queue.length&&!parents.has(end);i++){
  const n=queue[i],x=n%W,z=Math.floor(n/W);
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nx=x+dx,nz=z+dz,k=key(nx,nz);
   if(nx<0||nx>=W||nz<0||nz>=H||parents.has(k)||!isClear(l,nx+.5,nz+.5,.22))continue;
   parents.set(k,n);queue.push(k);
  }
 }
 if(!parents.has(end))return [];
 const points=[];
 for(let n=end;n!==null;n=parents.get(n))points.push([n%W+.5,Math.floor(n/W)+.5]);
 return points.reverse();
}
let v3NavCache=null,v3NavEnabled=false,v3NavExpanded=false;
function v3NavGoal(){
 if(!s||s.done||!target)return null;
 const stairsNeeded=s.floor!==s.targetFloor&&room()&&upperRooms.includes(room().r);
 return {point:stairsNeeded?stairEntry():target,kind:stairsNeeded?'stairs':isGate()?'gate':'question',floor:s.targetFloor};
}
function v3NavRoute(goal){
 if(!goal)return [];
 const key=[Math.floor(cam.x),Math.floor(cam.z),...goal.point].join(',');
 if(!v3NavCache||v3NavCache.layout!==layout||v3NavCache.key!==key){
  v3NavCache={layout,key,path:v3NavPath(layout,[cam.x,cam.z],goal.point)};
 }
 return v3NavCache.path;
}
function v3NavWaypoint(goal,path){
 if(!path.length)return null;
 const first=path[0];
 if(Math.hypot(cam.x-first[0],cam.z-first[1])>.35)return first;
 return path[1]||goal.point;
}
function v3NavDirection(goal,path){
 const point=v3NavWaypoint(goal,path);if(!point)return 'Δεν βρέθηκε βατή διαδρομή. Χρησιμοποίησε τον χάρτη ή τη λειτουργία χωρίς πλοήγηση.';
 if(goal.kind==='stairs'&&Math.hypot(cam.x-goal.point[0],cam.z-goal.point[1])<.82)return 'Βρίσκεσαι στη σκάλα. Άλλαξε όροφο.';
 if(goal.kind!=='stairs'&&near())return 'Ο στόχος είναι κοντά. Πάτησε E ή Αλληλεπίδραση.';
 const a=Math.atan2(point[1]-cam.z,point[0]-cam.x)-cam.a;
 const d=Math.atan2(Math.sin(a),Math.cos(a));
 return Math.abs(d)<Math.PI/8?'Κινήσου εμπρός.':Math.abs(d)>Math.PI*7/8?'Στρέψου προς τα πίσω.':d>0?'Στρέψου δεξιά.':'Στρέψου αριστερά.';
}
// Cache the floor plan, not the moving player, stairs or target.
let v3MapBackground=null;
function v3MapBase(){
 const map=$('map');if(map.hidden)return;
 const c=map.getContext('2d'),w=map.width,h=map.height,sz=Math.min(w/W,h/H),ox=(w-W*sz)/2,oy=(h-H*sz)/2;
 const fingerprint=layout.map.map(row=>row.join('')).join('');
 if(!v3MapBackground||v3MapBackground.fingerprint!==fingerprint||v3MapBackground.w!==w||v3MapBackground.h!==h){
  const image=document.createElement('canvas');image.width=w;image.height=h;
  const bg=image.getContext('2d');bg.fillStyle='#131611';bg.fillRect(0,0,w,h);
  for(let z=0;z<H;z++)for(let x=0;x<W;x++){bg.fillStyle=layout.map[z][x]===2?'#92714b':layout.map[z][x]?'#4e4e45':'#333d33';bg.fillRect(ox+x*sz,oy+z*sz,sz-.4,sz-.4);}
  v3MapBackground={image,fingerprint,w,h};
 }
 c.drawImage(v3MapBackground.image,0,0);
 const px=ox+cam.x*sz,pz=oy+cam.z*sz;
 c.fillStyle='#f8e5b2';c.beginPath();c.arc(px,pz,3,0,Math.PI*2);c.fill();
 c.strokeStyle='#f8e5b2';c.beginPath();c.moveTo(px,pz);c.lineTo(px+Math.cos(cam.a)*7,pz+Math.sin(cam.a)*7);c.stroke();
 if(room()&&upperRooms.includes(room().r)){
  const [x,z]=stairEntry();c.fillStyle='#ba9ad9';c.fillRect(ox+x*sz-4,oy+z*sz-4,8,8);
  c.fillStyle='#fff';c.font='bold 9px sans-serif';c.fillText(s?.floor?'↓':'↑',ox+x*sz+5,oy+z*sz+3);
 }
 if(target&&s?.floor===s?.targetFloor&&!s?.done){
  const tx=ox+target[0]*sz,tz=oy+target[1]*sz;c.beginPath();c.arc(tx,tz,4.5,0,Math.PI*2);c.fillStyle='#ffd34f';c.fill();
  c.lineWidth=1.3;c.strokeStyle='#fff3b0';c.stroke();c.lineWidth=1;
 }
}
drawMap=function(){
 v3MapBase();
 const goal=v3NavGoal(),active=!!goal,map=$('map'),bar=$('v3-nav-panel');
 if(!bar)return;
 bar.hidden=!active;
 if(!active)return;
 const path=v3NavEnabled?v3NavRoute(goal):[];
 const floorText='Τρέχων όροφος: '+(s.floor?'άνω όροφος':'ισόγειο')+' · Στόχος: '+(goal.kind==='stairs'?'κλίμακα προς '+(goal.floor?'τον άνω όροφο':'το ισόγειο'):goal.kind==='gate'?'θύρα':'επόμενος γρίφος');
 if($('v3-nav-status').textContent!==floorText)$('v3-nav-status').textContent=floorText;
 $('v3-nav-direction').textContent=v3NavEnabled?v3NavDirection(goal,path):'Η διαδρομή είναι προαιρετική. Μπορείς να εξερευνήσεις ελεύθερα.';
 $('v3-nav-turn').disabled=!v3NavEnabled||!path.length||modal||!!opening;
 $('v3-nav-toggle').setAttribute('aria-pressed',String(v3NavEnabled));
 $('v3-map-expand').disabled=map.hidden;
 $('v3-map-expand').setAttribute('aria-pressed',String(v3NavExpanded&&!map.hidden));
 $('v3-map-large').hidden=!v3NavExpanded||map.hidden;
 if(path.length&&!map.hidden){
  const c=map.getContext('2d'),sz=Math.min(map.width/W,map.height/H),ox=(map.width-W*sz)/2,oy=(map.height-H*sz)/2;
  c.save();c.strokeStyle='#7ee9ff';c.lineWidth=2;c.lineJoin='round';c.lineCap='round';c.setLineDash([3,3]);
  c.beginPath();c.moveTo(ox+cam.x*sz,oy+cam.z*sz);
  for(const [x,z] of path)c.lineTo(ox+x*sz,oy+z*sz);
  c.lineTo(ox+goal.point[0]*sz,oy+goal.point[1]*sz);c.stroke();c.restore();
 }
 if(!$('v3-map-large').hidden){
  const large=$('v3-map-large'),ctx=large.getContext('2d');
  ctx.clearRect(0,0,large.width,large.height);ctx.drawImage(map,0,0,large.width,large.height);
 }
};
const v3NavPanel=document.createElement('section');
v3NavPanel.id='v3-nav-panel';v3NavPanel.className='panel';v3NavPanel.hidden=true;
v3NavPanel.setAttribute('aria-label','Προσανατολισμός στη βιβλιοθήκη');
v3NavPanel.innerHTML='<p id="v3-nav-status" role="status" style="margin:0 0 6px;font-weight:650"></p><div class="row"><button id="v3-nav-toggle" type="button" aria-pressed="false">Εμφάνιση διαδρομής</button><button id="v3-nav-turn" type="button" disabled>Στροφή προς τον στόχο</button><button id="v3-map-expand" type="button" aria-pressed="false">Μεγάλος χάρτης</button></div><p id="v3-nav-direction" style="margin:8px 0"></p><canvas id="v3-map-large" width="380" height="300" hidden aria-label="Μεγεθυμένος χάρτης της αίθουσας" style="display:block;width:min(100%,380px);height:auto;margin:auto;border:1px solid var(--line);border-radius:8px"></canvas><p class="muted" style="margin:8px 0 0">Χρυσό: γρίφος ή θύρα · μωβ: κλίμακα · ανοιχτόχρωμο βέλος: παίκτης · διακεκομμένη γαλάζια γραμμή: βατή διαδρομή.</p>';
$('stage').after(v3NavPanel);
$('v3-nav-toggle').onclick=()=>{v3NavEnabled=!v3NavEnabled;drawMap();};
$('v3-map-expand').onclick=()=>{v3NavExpanded=!v3NavExpanded;drawMap();};
$('v3-nav-turn').onclick=()=>{
 if(!s||s.done||modal||opening||!v3NavEnabled)return;
 const goal=v3NavGoal(),path=v3NavRoute(goal),point=goal&&v3NavWaypoint(goal,path);
 if(!point||Math.hypot(point[0]-cam.x,point[1]-cam.z)<.05)return;
 cam.a=Math.atan2(point[1]-cam.z,point[0]-cam.x);keys={};frame.drawn=false;drawMap();save();
};
const v3NavBaseUpdate=update;
update=function(){v3NavBaseUpdate();drawMap();};
const v3NavBaseMenu=menu;
menu=function(){v3NavPanel.hidden=true;v3NavBaseMenu();};


// Teacher workspace: deterministic prepared sessions and local-only reporting.
const V3_TEACHER_STORE='literary-room-v3-teacher-session';
let v3Teacher=null,v3TeacherStored=true;
function v3ValidTeacher(data){
 return !!data&&data.version===1&&typeof data.title==='string'&&data.title.length<=120&&Array.isArray(data.ids)&&data.ids.length>0&&data.ids.length<=V3_DATA.length&&new Set(data.ids).size===data.ids.length&&data.ids.every(id=>V3_BY_ID.has(id));
}
try{const stored=JSON.parse(getStore(V3_TEACHER_STORE)||'null');if(v3ValidTeacher(stored))v3Teacher=stored;}catch{}
function v3TeacherReport(){
 if(!v3ValidPractice(v3Practice))return null;
 const rows=v3Practice.ids.map((id,i)=>({q:V3_BY_ID.get(id),answer:i<v3Practice.answers.length?v3Practice.answers[i]:null}));
 return {rows,answered:rows.filter(r=>r.answer!==null).length,right:rows.filter(r=>r.answer===r.q.correct).length};
}
function v3SheetOptions(q){
 let seed=17;
 for(const ch of q.id)seed=(seed*31+ch.codePointAt(0))>>>0;
 const opts=q.options.slice();
 for(let j=opts.length-1;j>0;j--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const k=Math.floor((seed/4294967296)*(j+1));
  [opts[j],opts[k]]=[opts[k],opts[j]];
 }
 return opts;
}
function v3TeacherWorksheet(withKey=false){
 if(!v3ValidTeacher(v3Teacher))return;
 const qs=v3Teacher.ids.map(id=>V3_BY_ID.get(id));
 v3PracticeShow(withKey?'Οδηγός απαντήσεων εκπαιδευτικού':'Φύλλο εργασίας',
 '<div id="v3-print-sheet"><h3>'+esc(v3Teacher.title)+'</h3><p>Λογοτεχνία Α΄ Λυκείου · '+qs.length+' ερωτήσεις</p>'+
 (withKey?'':'<p>Ονοματεπώνυμο: ........................................... &nbsp; Ημερομηνία: ...................</p>')+
 qs.map((q,i)=>{
  const opts=v3SheetOptions(q);
  return '<section class="v3-print-question"><h3>'+(i+1)+'. '+esc(q.work)+'</h3>'+passage(q)+'<p><strong>'+esc(q.prompt)+'</strong></p><ol type="A">'+opts.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ol>'+
   (withKey?'<p class="v3-key"><strong>Ορθή απάντηση: '+esc(q.correct)+'</strong></p><p>'+esc(q.why)+'</p>':'<p>Απάντηση: ..........</p>')+'</section>';
 }).join('')+'</div><div class="row">'+button('v3-teacher-print','Εκτύπωση / αποθήκευση PDF','primary')+button('v3-teacher-back','Πίνακας εκπαιδευτικού')+'</div>');
 $('v3-teacher-print').onclick=()=>window.print();
 $('v3-teacher-back').onclick=()=>v3TeacherDashboard();
}
function v3TeacherCSV(){
 const report=v3TeacherReport();if(!report)return;
 const rows=[['ID','Θεματική','Έργο','Δυσκολία','Ερώτηση','Απάντηση','Ορθή απάντηση','Αποτέλεσμα'],...report.rows.map(r=>[r.q.id,ROOM_NAMES[r.q.room],r.q.work,r.q.level,r.q.prompt,r.answer??'',r.q.correct,r.answer===null?'Εκκρεμεί':r.answer===r.q.correct?'Σωστή':'Λάθος'])];
 download('library-escape-practice-results.csv','\uFEFF'+rows.map(csvRow).join('\r\n'),'text/csv;charset=utf-8');
}
function v3TeacherDashboard(candidate=null){
 const report=v3TeacherReport(),prepared=v3ValidTeacher(v3Teacher);
 const counts=prepared?Array.from({length:10},(_,i)=>v3Teacher.ids.filter(id=>V3_BY_ID.get(id).room===i).length):[];
 v3PracticeShow('Πίνακας εκπαιδευτικού',
 '<p>Οργάνωση διδακτικών συνεδριών με βάση τα φίλτρα του αρχικού μενού. Τα δεδομένα μένουν στη συσκευή· δεν υπάρχει λογαριασμός ή απομακρυσμένη παρακολούθηση μαθητών.</p>'+
 (candidate?.length?'<section class="panel"><h3>Νέα διδακτική συνεδρία</h3><p>'+candidate.length+' γρίφοι από την τρέχουσα επιλογή ύλης.</p><label for="v3-teacher-title">Τίτλος συνεδρίας</label><input id="v3-teacher-title" maxlength="120" value="Λογοτεχνική εξάσκηση" style="max-width:100%"><div class="row" style="margin-top:8px">'+button('v3-teacher-create','Αποθήκευση επιλογής','primary')+'</div></section>':'<p class="muted">Για νέα συνεδρία, επίλεξε πρώτα την ύλη στο αρχικό μενού.</p>')+
 (prepared?'<section class="panel"><h3>Προετοιμασμένη συνεδρία</h3><p><strong>'+esc(v3Teacher.title)+'</strong> · '+v3Teacher.ids.length+' γρίφοι</p>'+counts.map((n,i)=>n?'<p>'+esc(ROOM_NAMES[i])+': '+n+'</p>':'').join('')+
 '<div class="row">'+button('v3-teacher-launch','Έναρξη ίδιας συνεδρίας','primary')+button('v3-teacher-sheet','Φύλλο εργασίας')+button('v3-teacher-key','Οδηγός απαντήσεων')+'</div>'+(!v3TeacherStored?'<p role="status">Η συνεδρία παραμένει μόνο στην ανοιχτή σελίδα.</p>':'')+'</section>':'')+
 '<section class="panel"><h3>Τελευταία ατομική εξάσκηση στη συσκευή</h3>'+(report?'<p>'+report.answered+'/'+report.rows.length+' απαντημένες · '+report.right+' σωστές</p>'+
 [...new Set(report.rows.map(r=>r.q.room))].map(i=>{const group=report.rows.filter(r=>r.q.room===i),answered=group.filter(r=>r.answer!==null),right=answered.filter(r=>r.answer===r.q.correct).length;return '<p>'+esc(ROOM_NAMES[i])+': '+right+' σωστές / '+answered.length+' απαντημένες / '+group.length+' σύνολο</p>';}).join('')+
 button('v3-teacher-csv','Εξαγωγή αποτελεσμάτων CSV'):'<p>Δεν έχει καταγραφεί ατομική εξάσκηση.</p>')+
 '</section><div class="row">'+button('v3-teacher-menu','Επιστροφή στο αρχικό μενού')+button('v3-teacher-full','Πλήρης οθόνη')+'</div><p id="v3-teacher-full-status" role="status"></p>');
 if($('v3-teacher-create'))$('v3-teacher-create').onclick=()=>{
  const title=$('v3-teacher-title').value.trim()||'Λογοτεχνική εξάσκηση';
  if(v3Teacher&&!confirm('Να αντικατασταθεί η αποθηκευμένη διδακτική συνεδρία;'))return;
  v3Teacher={version:1,title,ids:[...candidate]};
  v3TeacherStored=putStore(V3_TEACHER_STORE,JSON.stringify(v3Teacher));
  v3TeacherDashboard();
 };
 if(prepared){
  $('v3-teacher-launch').onclick=()=>v3StartPractice(v3Teacher.ids);
  $('v3-teacher-sheet').onclick=()=>v3TeacherWorksheet(false);
  $('v3-teacher-key').onclick=()=>v3TeacherWorksheet(true);
 }
 if(report)$('v3-teacher-csv').onclick=v3TeacherCSV;
 $('v3-teacher-menu').onclick=menu;
 $('v3-teacher-full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('v3-teacher-full-status').textContent='Η πλήρης οθόνη δεν υποστηρίζεται από τον φυλλομετρητή.';}};
}
const v3TeacherBaseMenu=menu;
menu=function(){
 v3TeacherBaseMenu();
 const entry=$('v3-practice-entry');if(!entry)return;
 const b=document.createElement('button');b.type='button';b.id='v3-teacher-entry';b.textContent='Πίνακας εκπαιδευτικού';
 entry.after(b);
 b.onclick=()=>{
  const candidate=selectV3Rooms(available(),$('level').value,new Set(),null).flatMap(r=>r.questions.map(q=>q.id));
  v3TeacherDashboard(candidate);
 };
};
const v3PrintStyle=document.createElement('style');
v3PrintStyle.textContent='@media print{body:has(#v3-print-sheet){background:white!important;color:black!important}body:has(#v3-print-sheet)>:not(#overlay){display:none!important}body:has(#v3-print-sheet) #overlay{position:static;display:block;padding:0;background:white;overflow:visible}body:has(#v3-print-sheet) .dialog{width:auto;max-height:none;overflow:visible;border:0;box-shadow:none;background:white;color:black;padding:0}body:has(#v3-print-sheet) #dialogBody>:not(#v3-print-sheet){display:none!important}#v3-print-sheet .quote,#v3-print-sheet .note,#v3-print-sheet .source,#v3-print-sheet a{background:white!important;color:black!important}#v3-print-sheet .v3-print-question{break-before:auto}#v3-print-sheet h3{break-after:avoid}#v3-print-sheet{font-size:11pt}#v3-print-sheet .quote{font-size:11pt}}';
document.head.append(v3PrintStyle);


// Performance profiles: movement simulation is unchanged; only visual refresh is capped.
function v3FrameInterval(){return preferences.quality==='low'?1000/30:1000/60;}
function v3IdleInterval(){return preferences.quality==='low'?250:100;}
function v3MarkerInterval(){return preferences.quality==='low'?160:80;}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden){frame.drawn=false;frame.markers=0;last=0;frame.prev=performance.now();}
});
const v3PerfSettings=settingsDialog;
settingsDialog=function(back=hide){
 v3PerfSettings(back);
 const select=$('quality2');if(!select)return;
 const low=select.querySelector('option[value="low"]');if(low)low.textContent='Οικονομική — 640 × 360 · έως 30 fps';
 const medium=select.querySelector('option[value="medium"]');if(medium)medium.textContent='Κανονική — 960 × 540 · έως 60 fps';
 const high=select.querySelector('option[value="high"]');if(high)high.textContent='Υψηλή — 1280 × 720 · έως 60 fps';
 const hint=document.createElement('p');hint.className='muted';hint.textContent='Για παλαιότερους υπολογιστές ή κινητά, επίλεξε οικονομική ανάλυση και περιορισμό κίνησης. Η ταχύτητα του παίκτη και οι γρίφοι δεν αλλάζουν.';
 select.after(hint);
};
$('settingsBtn').onclick=()=>settingsDialog(hide);
