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
function selectV3Rooms(rows,level){
 const workCounts=new Map(),sessionLevelCounts={1:0,2:0,3:0};
 const out=rows.map(({r,questions,count})=>{
  const pool=shuffle(questions),picked=[],used=new Set(),levelCounts={1:0,2:0,3:0};
  // Reset this eligible pool only when its previous cycle has ended.
  if(pool.every(q=>v3Seen.has(q.id)))for(const q of pool)v3Seen.delete(q.id);
  while(picked.length<count){
   const candidates=pool.filter(q=>!used.has(q.id));
   // Prefer unseen questions; balance difficulty locally, then across the whole session.
   candidates.sort((a,b)=>Number(v3Seen.has(a.id))-Number(v3Seen.has(b.id))
    || (level==='all'?levelCounts[a.level]-levelCounts[b.level]:0)
    || (level==='all'?sessionLevelCounts[a.level]-sessionLevelCounts[b.level]:0)
    || (workCounts.get(a.work)||0)-(workCounts.get(b.work)||0));
   const q=candidates[0];if(!q)break;used.add(q.id);picked.push(q);levelCounts[q.level]++;sessionLevelCounts[q.level]++;workCounts.set(q.work,(workCounts.get(q.work)||0)+1);
  }
  for(const q of picked)v3Seen.add(q.id);
  if(level==='all')picked.sort((a,b)=>a.level-b.level);
  return {r,questions:picked};
 });
 putStore(V3_SEEN,JSON.stringify([...v3Seen]));return out;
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
