const playwright=require('playwright');
const engine=process.env.BROWSER_ENGINE||'chromium';
if(!['chromium','firefox','webkit'].includes(engine))throw Error('Unsupported browser engine: '+engine);
const mobileOptions={viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2,...(engine==='firefox'?{}:{isMobile:true})};
const assert=require('node:assert/strict');
(async()=>{
 const browser=await playwright[engine].launch({headless:true,...(engine==='chromium'?{args:['--enable-unsafe-swiftshader']}:{})});
 console.log('Testing browser engine:',engine);
 try{
  const context=await browser.newContext({viewport:{width:1280,height:800}});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8766');
  await page.locator('#collection').waitFor({state:'attached'});
  assert.equal(await page.locator('#collection').isVisible(),false);
  assert.equal(await page.getByText('Εισαγωγή προόδου JSON',{exact:true}).filter({visible:true}).count(),0);
  assert.equal(await page.getByText(/εκκρεμούν ανεξάρτητη αξιολόγηση/).filter({visible:true}).count(),0);
  assert.equal(await page.locator('#collection').inputValue(),'v3-reviewed');
  assert.equal(await page.evaluate(()=>V3_DATA.length),1414);
  assert.equal(await page.evaluate(()=>V3_REVIEWED.flat().length),1414);
  assert.equal(await page.evaluate(()=>available().reduce((n,r)=>n+r.count,0)),30);
  // Quick session choices use the actual menu and never override the selected syllabus.
  assert.equal(await page.locator('#estimate').getAttribute('aria-live'),'polite');
  assert.equal(await page.locator('[data-v3-preset="3"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-v3-preset="1"]').click();
  assert.equal(await page.locator('#count').inputValue(),'1');
  assert.equal(await page.evaluate(()=>available().reduce((n,r)=>n+r.count,0)),10);
  assert.equal(await page.locator('[data-v3-preset="1"]').getAttribute('aria-pressed'),'true');
  await page.selectOption('#period','Ξένη λογοτεχνία');
  await page.locator('[data-v3-preset="5"]').click();
  assert.equal(await page.locator('#period').inputValue(),'Ξένη λογοτεχνία');
  assert.equal(await page.locator('#count').inputValue(),'5');
  assert(await page.evaluate(()=>available().every(r=>r.count<=5&&r.questions.every(q=>q.periods.includes('Ξένη λογοτεχνία')))));
  await page.click('#toggleRooms');
  assert(await page.locator('#go').isDisabled());
  assert((await page.locator('#estimate').textContent()).includes('Δεν υπάρχουν γρίφοι'));
  await page.click('#v3-reset-filters');
  assert.equal(await page.locator('#period').inputValue(),'all');
  assert.equal(await page.locator('#author').inputValue(),'all');
  assert.equal(await page.locator('#work').inputValue(),'all');
  assert.equal(await page.locator('#level').inputValue(),'all');
  assert.equal(await page.locator('#count').inputValue(),'3');
  assert.equal(await page.locator('[data-room]:checked').count(),10);
  assert.equal(await page.locator('[data-v3-preset="3"]').getAttribute('aria-pressed'),'true');
  assert(await page.locator('#go').isEnabled());
  assert.equal(await page.evaluate(()=>available().reduce((n,r)=>n+r.count,0)),30);
  await page.selectOption('#count','8');
  assert.equal(await page.locator('[data-v3-preset][aria-pressed="true"]').count(),0);
  await page.click('#v3-reset-filters');
  console.log('PASS: session presets, filtered counts, empty-state feedback and reset');

  // Validate rendering of every school reference, not just a random session.
  const missingSources=await page.evaluate(()=>V3_DATA.filter(q=>{const div=document.createElement('div');div.innerHTML=passage(q);const links=[...div.querySelectorAll('a[href]')];const refs=q.sourceRefs?.length?q.sourceRefs:[{url:q.sourceUrl}];return links.length!==refs.length||links.some(a=>!v3SafeSource(a.href))}).map(q=>q.id));
  assert.deepEqual(missingSources,[]);
  // Opening a long paired reading must not jump to the first answer button.
  const readingPage=await context.newPage();
  await readingPage.goto('http://127.0.0.1:8766');
  for(const width of [1280,390]){
   await readingPage.setViewportSize({width,height:844});
   const opening=await readingPage.evaluate(()=>{
    const q=V3_DATA.find(q=>q.id==='v3-compare-dusk-theatre-02');
    show('Ανάγνωση δύο ποιημάτων',passage(q)+'<button>Απάντηση</button>');
    const dialog=document.querySelector('.dialog');dialog.scrollTop=dialog.scrollHeight;
    show('Ανάγνωση δύο ποιημάτων',passage(q)+'<button>Απάντηση</button>');
    const heading=$('dialogTitle'),rect=heading.getBoundingClientRect();
    const result={scroll:dialog.scrollTop,focused:document.activeElement===heading,visible:rect.top>=0&&rect.bottom<=innerHeight};
    hide();return result;
   });
   assert.deepEqual(opening,{scroll:0,focused:true,visible:true});
  }
  await readingPage.close();
  // Force the supported non-WebGL renderer in a separate context.
  const fallbackContext=await browser.newContext({viewport:{width:1024,height:768}});
  await fallbackContext.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    if(['webgl','webgl2','experimental-webgl'].includes(type))return null;
    return original.call(this,type,...args);
   };
  });
  const fallbackPage=await fallbackContext.newPage(),fallbackErrors=[];
  fallbackPage.on('pageerror',e=>fallbackErrors.push(e.message));
  await fallbackPage.goto('http://127.0.0.1:8766');
  await fallbackPage.locator('#go').waitFor();
  assert.equal(await fallbackPage.evaluate(()=>renderer.mode),'2D');
  await fallbackPage.locator('[data-v3-preset="1"]').click();
  await fallbackPage.click('#go');
  await fallbackPage.waitForFunction(()=>frame.drawn);
  assert(await fallbackPage.evaluate(()=>!!renderer.ctx&&renderer.ctx.canvas===view));
  await fallbackPage.click('#v3-nav-toggle');
  assert(await fallbackPage.evaluate(()=>v3NavRoute(v3NavGoal()).length>0));
  await fallbackPage.click('#accessBtn');
  assert(await fallbackPage.locator('[data-answer]').count()>0);
  await fallbackPage.evaluate(()=>{
   const q=room().questions[s.k];
   [...document.querySelectorAll('[data-answer]')].find(b=>b.textContent===q.correct).click();
  });
  await fallbackPage.click('#next');
  assert.equal(await fallbackPage.evaluate(()=>s.right),1);
  await fallbackPage.click('#menuBtn');
  await fallbackPage.reload();
  await fallbackPage.click('#resumeGame');
  assert.equal(await fallbackPage.evaluate(()=>s.right),1);
  assert.deepEqual(fallbackErrors,[]);
  await fallbackContext.close();
  console.log('PASS: forced non-WebGL renderer, route, puzzle and persisted progress');

  // Low-cost rendering profile: check real settings, frame suspension, and map reuse.
  const perfContext=await browser.newContext({viewport:{width:1280,height:800}});
  const perfPage=await perfContext.newPage(),perfErrors=[];
  perfPage.on('pageerror',e=>perfErrors.push(e.message));
  await perfPage.goto('http://127.0.0.1:8766');
  await perfPage.click('#menuSettings');
  await perfPage.selectOption('#quality2','low');
  await perfPage.locator('#motion2').check();
  await perfPage.click('#settingsApply');
  assert.deepEqual(await perfPage.evaluate(()=>[view.width,view.height,preferences.motion,v3FrameInterval(),v3IdleInterval()]),[640,360,true,1000/30,250]);
  await perfPage.locator('[data-v3-preset="1"]').click();
  await perfPage.click('#go');
  await perfPage.waitForFunction(()=>frame.drawn);
  const cache=await perfPage.evaluate(()=>{
   drawMap();const first=v3MapBackground;drawMap();return !!first&&first===v3MapBackground;
  });assert(cache,'static floor plan must be reused');
  await perfPage.evaluate(()=>{
   window.testDrawCount=0;const old=renderer.draw.bind(renderer);
   renderer.draw=(...args)=>{window.testDrawCount++;return old(...args);};
  });
  await perfPage.waitForTimeout(500);
  assert.equal(await perfPage.evaluate(()=>window.testDrawCount),0,'stationary reduced-motion scene should not redraw');
  await perfPage.keyboard.down('ArrowLeft');
  await perfPage.waitForTimeout(250);
  await perfPage.keyboard.up('ArrowLeft');
  await perfPage.waitForTimeout(120);
  assert(await perfPage.evaluate(()=>window.testDrawCount>0),'movement must still render');
  await perfPage.click('#menuBtn');
  const pausedCount=await perfPage.evaluate(()=>window.testDrawCount);
  await perfPage.waitForTimeout(400);
  assert.equal(await perfPage.evaluate(()=>window.testDrawCount),pausedCount,'modal must suspend scene redraw');
  await perfPage.click('#resumeGame');
  await perfPage.waitForFunction(n=>window.testDrawCount>n,pausedCount);
  await perfPage.reload();
  assert.deepEqual(await perfPage.evaluate(()=>[view.width,view.height,preferences.motion]),[640,360,true]);
  assert.deepEqual(perfErrors,[]);
  await perfContext.close();
  console.log('PASS: economic graphics, map cache, idle/modal rendering suspension, movement, resume and persisted profile');

  // Independent practice uses actual menu, leaves 3D state intact, and resumes after reload.
  const practiceContext=await browser.newContext(mobileOptions);
  const practicePage=await practiceContext.newPage(),practiceErrors=[];
  practicePage.on('pageerror',e=>practiceErrors.push(e.message));
  await practicePage.goto('http://127.0.0.1:8766');
  await practicePage.locator('[data-v3-preset="1"]').click();
  await practicePage.click('#go');
  await practicePage.click('#menuBtn');
  const original3D=await practicePage.evaluate(()=>({save:getStore(STORE),seen:getStore(V3_SEEN)}));
  assert(original3D.save);
  await practicePage.click('#toggleRooms');
  assert(await practicePage.locator('#v3-practice-start').isDisabled());
  await practicePage.locator('[data-room][value="0"]').check();
  await practicePage.locator('[data-room][value="1"]').check();
  await practicePage.locator('[data-v3-preset="1"]').click();
  await practicePage.click('#v3-practice-start');
  const practiceIds=await practicePage.evaluate(()=>v3Practice.ids);
  assert.equal(practiceIds.length,2);
  assert.equal(new Set(practiceIds).size,2);
  assert.deepEqual(await practicePage.evaluate(()=>v3Practice.ids.map(id=>V3_BY_ID.get(id).room)),[0,1]);
  assert(await practicePage.locator('#v3-practice-next').isDisabled());
  assert.equal(await practicePage.evaluate(()=>document.activeElement.id),'dialogTitle');
  const firstAnswer=await practicePage.evaluate(()=>V3_BY_ID.get(v3Practice.ids[0]).options.find(a=>a!==V3_BY_ID.get(v3Practice.ids[0]).correct));
  await practicePage.getByRole('button',{name:firstAnswer,exact:true}).click();
  assert.equal(await practicePage.locator('[data-practice-answer]:disabled').count(),3);
  assert((await practicePage.locator('#v3-practice-feedback').textContent()).includes('Λανθασμένη'));
  await practicePage.click('#v3-practice-pause');
  await practicePage.reload();
  await practicePage.click('#v3-practice-resume');
  assert((await practicePage.locator('#dialogTitle').textContent()).includes('2/2'));
  const correct=await practicePage.evaluate(()=>V3_BY_ID.get(v3Practice.ids[1]).correct);
  await practicePage.getByRole('button',{name:correct,exact:true}).click();
  await practicePage.click('#v3-practice-next');
  assert.equal(await practicePage.locator('#v3-practice-score').textContent(),'1/2');
  await practicePage.click('#v3-practice-review');
  assert.equal(await practicePage.locator('#v3-practice-review-list details').count(),2);
  await practicePage.click('#v3-practice-retry');
  assert.deepEqual(await practicePage.evaluate(()=>v3Practice.ids),[practiceIds[0]]);
  assert.equal(await practicePage.evaluate(()=>v3Practice.answers.length),0);
  assert.deepEqual(await practicePage.evaluate(()=>({save:getStore(STORE),seen:getStore(V3_SEEN)})),original3D);
  await practicePage.click('#v3-practice-pause');
  assert(await practicePage.locator('#resumeGame').isVisible());
  // Teacher workspace uses the chosen syllabus and stores a reusable session.
  await practicePage.click('#toggleRooms');
  await practicePage.locator('[data-room][value="0"]').check();
  await practicePage.locator('[data-v3-preset="1"]').click();
  await practicePage.click('#v3-teacher-entry');
  await practicePage.fill('#v3-teacher-title','Δοκιμή αφηγητή');
  await practicePage.click('#v3-teacher-create');
  const prepared=await practicePage.evaluate(()=>v3Teacher);
  assert.equal(prepared.title,'Δοκιμή αφηγητή');assert.equal(prepared.ids.length,1);
  assert.equal(await practicePage.evaluate(()=>V3_BY_ID.get(v3Teacher.ids[0]).room),0);
  await practicePage.click('#v3-teacher-sheet');
  assert.equal(await practicePage.locator('#v3-print-sheet .v3-print-question').count(),1);
  assert.equal(await practicePage.locator('#v3-print-sheet .v3-key').count(),0);
  await practicePage.emulateMedia({media:'print'});
  assert(!(await practicePage.locator('main').isVisible()));
  assert(await practicePage.locator('#v3-print-sheet').isVisible());
  await practicePage.emulateMedia({media:'screen'});
  await practicePage.click('#v3-teacher-back');
  await practicePage.click('#v3-teacher-key');
  assert.equal(await practicePage.locator('#v3-print-sheet .v3-key').count(),1);
  await practicePage.reload();
  await practicePage.click('#v3-teacher-entry');
  assert.deepEqual(await practicePage.evaluate(()=>v3Teacher),prepared);
  practicePage.once('dialog',d=>d.accept());
  await practicePage.click('#v3-teacher-launch');
  assert.deepEqual(await practicePage.evaluate(()=>v3Practice.ids),prepared.ids);
  const teacherAnswer=await practicePage.evaluate(()=>V3_BY_ID.get(v3Practice.ids[0]).correct);
  await practicePage.getByRole('button',{name:teacherAnswer,exact:true}).click();
  await practicePage.click('#v3-practice-next');
  await practicePage.click('#v3-practice-menu');
  await practicePage.click('#v3-teacher-entry');
  const [csv]=await Promise.all([practicePage.waitForEvent('download'),practicePage.click('#v3-teacher-csv')]);
  assert.equal(csv.suggestedFilename(),'library-escape-practice-results.csv');
  const csvText=require('node:fs').readFileSync(await csv.path(),'utf8');
  assert(csvText.includes(prepared.ids[0])&&csvText.includes('Σωστή'));
  assert.deepEqual(await practicePage.evaluate(()=>({save:getStore(STORE),seen:getStore(V3_SEEN)})),original3D);
  console.log('PASS: teacher session, reload, separate worksheet and answer key, print media and local CSV results');
  assert.deepEqual(practiceErrors,[]);
  await practiceContext.close();
  console.log('PASS: independent practice, mobile controls, scoring, review, retry, reload and separate 3D persistence');


  const reading=await page.evaluate(()=>{
   let count=0,paired=0,fallback=0,failures=[];
   for(const q of V3_DATA){
    const div=document.createElement('div');div.innerHTML=passage(q);
    const cards=[...div.querySelectorAll('.v3-reading-card')],quotes=[...div.querySelectorAll('.v3-excerpt')];
    if(q.category==='theory'){if(!div.textContent.includes('Πρωτότυπο διδακτικό παράδειγμα'))failures.push(q.id);continue;}
    if(cards.length!==q.readingRefs.length)failures.push(q.id);
    if(q.excerpts?.length){
     count++;if(q.category==='comparative'&&cards.every(c=>c.querySelector('.v3-excerpt')))paired++;
     if(quotes.length!==q.excerpts.length||q.excerpts.some(e=>!quotes.some(x=>x.textContent===e.text)))failures.push(q.id);
     if(q.excerpts.some(e=>e.kind==='school_paratext')&&!div.textContent.includes('Σχολικό σημείωμα'))failures.push(q.id+' paratext label');
     if(quotes.some(x=>x.style.whiteSpace!=='pre-wrap')||cards.filter(c=>c.querySelector('.v3-excerpt')).some(c=>!c.querySelector('.v3-context-note')))failures.push(q.id);
     const old={...q};delete old.excerpts;delete old.readingRefs;
     if(passage(old)!==passage(q))failures.push(q.id+' saved-game reading');
    }else{fallback++;if(quotes.length||!div.textContent.includes('Διάβασε το σχετικό χωρίο από το σχολικό ανθολόγιο.')||!div.querySelector('.v3-reading-guide')?.textContent.includes(q.text))failures.push(q.id);
     const stale={...q,text:'OLD SAVED GUIDE'};if(passage(stale)!==passage(q))failures.push(q.id+' stale guide');}
   }
   return {count,paired,fallback,failures};
  });
  assert.deepEqual(reading.failures,[]);
  // Compute the exact expected coverage from the checked-in question bank.
  // Keep a regression floor, but allow the ongoing enrichment to increase it.
  const fs=require('node:fs'),path=require('node:path');
  const bankDir=path.resolve(__dirname,'../question-bank-v3');
  const bank=fs.readdirSync(bankDir).filter(f=>/^(bank|comparative|theory)-draft-\d+\.json$/.test(f))
   .flatMap(f=>JSON.parse(fs.readFileSync(path.join(bankDir,f),'utf8')).questions);
  const literary=bank.filter(q=>q.category!=='theory');
  const expected={count:literary.filter(q=>q.excerpts?.length).length,
   paired:literary.filter(q=>q.category==='comparative'&&q.excerpts?.length&&q.sourceRefs?.length===2&&q.sourceRefs.every((r,i)=>q.excerpts.some(e=>e.url===r.url&&e.work===(r.work||q.work.split(' / ')[i])))).length,
   fallback:literary.filter(q=>!q.excerpts?.length).length};
  assert.equal(bank.length,1414);
  assert.equal(literary.length,1314);
  assert(expected.count>=655&&expected.paired>=32,JSON.stringify(expected));
  assert.deepEqual({count:reading.count,paired:reading.paired,fallback:reading.fallback},expected);
  console.log('PASS: reading cards, exact excerpt rendering, comparative pairs and saved-game references:',reading);
  assert.equal(await page.evaluate(()=>v3SafeSource('https://dev.old.ebooks.edu.gr/modules/ebook/show.php/DSGL-A111/262/1917,6376/')),true);
  assert.equal(await page.evaluate(()=>v3SafeSource('https://ebooks.edu.gr.example.org/ebooks/')),false);
  await page.selectOption('#count','all');
  assert.equal(await page.evaluate(()=>available().reduce((n,r)=>n+r.count,0)),1414);
  const sections=await page.evaluate(()=>[...$('period').options].map(o=>o.value));
  for(const name of ['Δημοτικό τραγούδι','Παραλογές','Ακριτικά τραγούδια','Του Χάροντα – Του Κάτω Κόσμου','Ιστορικά τραγούδια','Κλέφτικα τραγούδια','Η λόγια δημιουργία','Κρητική λογοτεχνία','Νεοελληνικός Διαφωτισμός','Απομνημονεύματα','Δημοτικισμός'])assert(sections.includes(name),name);
  for(const section of sections.filter(x=>x!=='all')){
   await page.selectOption('#period',section);
   const result=await page.evaluate(p=>({n:available().flatMap(r=>r.questions).length,valid:available().flatMap(r=>r.questions).every(q=>q.periods.includes(p))}),section);
   assert(result.n>0&&result.valid,section);
  }
  await page.selectOption('#period','all');
  const authorList=await page.evaluate(()=>[...$('author').options].slice(1).map(o=>({value:o.value,label:o.textContent})));
  assert(authorList.some(o=>o.label==='Βικέλας, Δημήτριος'));
  assert(authorList.some(o=>o.label==='Μπεργαδής'));
  assert(authorList.some(o=>o.label==='Κοσμάς Αιτωλός'));
  assert.deepEqual(authorList.map(o=>o.value),await page.evaluate(()=>[...new Set(V3_DATA.flatMap(v3Authors))].sort(v3AuthorCompare)));
  assert(authorList.every(o=>!o.value.includes(' / ')));
  await page.selectOption('#period','Ξένη λογοτεχνία');
  assert(await page.evaluate(()=>available().flatMap(r=>r.questions).every(q=>q.periods.includes('Ξένη λογοτεχνία'))));
  await page.selectOption('#period','all');
  await page.selectOption('#author','Δημήτριος Βικέλας');
  assert(await page.evaluate(()=>available().flatMap(r=>r.questions).length>0&&available().flatMap(r=>r.questions).every(q=>v3Authors(q).includes('Δημήτριος Βικέλας'))));
  await page.selectOption('#author','all');
  await page.selectOption('#work','all');
  await page.selectOption('#count','3');
  for(const level of ['1','2','3']){
   await page.selectOption('#level',level);
   assert.equal(await page.evaluate(()=>available().reduce((n,r)=>n+r.count,0)),30);
   assert(await page.evaluate(l=>available().flatMap(r=>r.questions).every(q=>q.level===+l),level));
  }
  await page.selectOption('#level','all');
  // Two short sessions from the actual game selection function, not its replica.
  const selection=await page.evaluate(()=>{
   v3Seen.clear();delStore(V3_SEEN);
   const a=selectV3Rooms(available(),'all').flatMap(r=>r.questions);
   const b=selectV3Rooms(available(),'all').flatMap(r=>r.questions);
   return {a:a.map(q=>q.id),b:b.map(q=>q.id),levels:a.reduce((o,q)=>(o[q.level]=(o[q.level]||0)+1,o),{})};
  });
  assert.equal(selection.a.length,30);assert.equal(selection.b.length,30);
  assert.equal(new Set([...selection.a,...selection.b]).size,60);
  assert.deepEqual(selection.levels,{1:10,2:10,3:10});
  // Mixed sessions with one question per room must not favour one level.
  await page.selectOption('#count','1');
  const short=await page.evaluate(()=>{
   v3Seen.clear();delStore(V3_SEEN);
   const a=selectV3Rooms(available(),'all').flatMap(r=>r.questions);
   const b=selectV3Rooms(available(),'all').flatMap(r=>r.questions);
   const counts=qs=>[1,2,3].map(l=>qs.filter(q=>q.level===l).length);
   return {a:a.map(q=>q.id),b:b.map(q=>q.id),levelsA:counts(a),levelsB:counts(b)};
  });
  assert.equal(short.a.length,10);assert.equal(short.b.length,10);
  assert.equal(new Set([...short.a,...short.b]).size,20);
  for(const counts of [short.levelsA,short.levelsB])assert(Math.max(...counts)-Math.min(...counts)<=1,JSON.stringify(counts));
  console.log('PASS: globally balanced one-question-per-room sessions:',short.levelsA,short.levelsB);
  // A filtered pool need not contain all levels. Never invent or repeat items
  // inside a session just to meet an artificial quota.
  const constrained=await page.evaluate(()=>{
   v3Seen.clear();delStore(V3_SEEN);
   const pool=V3_ROOMS[0].filter(q=>q.level===1).slice(0,2);
   return selectV3Rooms([{r:0,questions:pool,count:2}],'all')[0].questions.map(q=>({id:q.id,level:q.level}));
  });
  assert.equal(constrained.length,2);assert.equal(new Set(constrained.map(q=>q.id)).size,2);
  assert(constrained.every(q=>q.level===1));
  await page.selectOption('#count','3');
  await page.evaluate(()=>{v3Seen.clear();delStore(V3_SEEN)});
  await page.click('#go');
  assert.equal(await page.evaluate(()=>s.total),30);
  // Guidance is optional, respects position, and directs the player to the correct floor.
  assert(await page.locator('#v3-nav-panel').isVisible());
  assert.equal(await page.locator('#v3-nav-toggle').getAttribute('aria-pressed'),'false');
  await page.click('#v3-nav-toggle');
  assert.equal(await page.locator('#v3-nav-toggle').getAttribute('aria-pressed'),'true');
  assert((await page.locator('#v3-nav-status').textContent()).includes('ισόγειο'));
  assert((await page.locator('#v3-nav-status').textContent()).includes('επόμενος γρίφος'));
  assert(await page.evaluate(()=>v3NavRoute(v3NavGoal()).length>0));
  const position=await page.evaluate(()=>[cam.x,cam.z,s.k,s.right]);
  await page.click('#v3-nav-turn');
  assert.deepEqual(await page.evaluate(()=>[cam.x,cam.z,s.k,s.right]),position);
  await page.click('#v3-map-expand');
  assert(await page.locator('#v3-map-large').isVisible());
  await page.click('#v3-map-expand');
  assert(!(await page.locator('#v3-map-large').isVisible()));
  // Third puzzle in room zero is upstairs. Simulate only its target selection.
  const floorGuide=await page.evaluate(()=>{
   const old={k:s.k,floor:s.targetFloor,target:[...target]};
   s.k=2;chooseTarget();drawMap();
   const goal=v3NavGoal(),res={kind:goal.kind,point:goal.point,route:v3NavRoute(goal).length,status:$('v3-nav-status').textContent};
   s.k=old.k;s.targetFloor=old.floor;target=old.target;renderer.puzzleKind=puzzleKind();drawMap();
   return res;
  });
  assert.equal(floorGuide.kind,'stairs');assert.deepEqual(floorGuide.point,[25.5,16.5]);assert(floorGuide.route>0);assert(floorGuide.status.includes('άνω όροφο'));
  await page.click('#v3-nav-toggle');
  assert.equal(await page.locator('#v3-nav-toggle').getAttribute('aria-pressed'),'false');
  console.log('PASS: optional guidance, enlarged map, floor-aware route and non-teleporting orientation');

  const positions=[0,0,0];
  for(let i=0;i<30;i++){
   await page.evaluate(()=>ask());
   const answer=await page.evaluate(()=>{
    const q=room().questions[s.k],buttons=[...document.querySelectorAll('[data-answer]')];
    const idx=buttons.findIndex(b=>b.textContent===q.correct);
    if(idx<0)throw Error('Correct answer missing');
    const links=[...document.querySelectorAll('#dialogBody a[href]')];
    if(!links.length||links.some(a=>!v3SafeSource(a.href)))throw Error('Missing source link');
    buttons[idx].click();return idx;
   });positions[answer]++;
   await page.click('#next');
   if(i===10){
    const before=await page.evaluate(()=>({right:s.right,pos:s.pos,k:s.k,target,cam}));
    await page.reload();await page.click('#resumeGame');
    assert.deepEqual(await page.evaluate(()=>({right:s.right,pos:s.pos,k:s.k,target,cam})),before);
   }
   if(await page.evaluate(()=>isGate())){
    await page.evaluate(()=>gate());
    await page.fill('#gateCode',await page.evaluate(()=>s.marks.slice(-3).join('')));
    await page.click('#unlock');await page.evaluate(()=>hide());
   }
  }
  assert.equal(await page.evaluate(()=>s.right),30);
  assert.equal(await page.evaluate(()=>s.fragments.length),10);
  await page.evaluate(()=>finalGate());
  await page.evaluate(()=>{[...document.querySelectorAll('[data-frag]')].sort((a,b)=>parseInt(a.textContent)-parseInt(b.textContent)).forEach(b=>b.click())});
  await page.click('#finishGate');assert.equal(await page.evaluate(()=>s.done),true);
  assert.deepEqual(errors,[]);
  // Mobile viewport: choose and answer via the visible puzzle controls.
  const phone=await browser.newContext(mobileOptions);
  const p=await phone.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:8766');
  await p.locator('[data-v3-preset="1"]').click();
  assert.equal(await p.locator('#count').inputValue(),'1');
  await p.click('#go');
  await p.click('#v3-map-expand');
  assert(await p.locator('#v3-map-large').isVisible());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'mobile map horizontal overflow');
  await p.click('#v3-map-expand');
  await p.evaluate(()=>ask());
  const mobile=await p.evaluate(()=>{
   const q=room().questions[s.k],buttons=[...document.querySelectorAll('[data-answer]')],idx=buttons.findIndex(b=>b.textContent===q.correct);
   return {idx,kind:puzzleKind(),scroll:document.documentElement.scrollWidth,width:innerWidth};
  });assert(mobile.idx>=0);assert(mobile.scroll<=mobile.width+2,'mobile horizontal overflow');
  if(mobile.kind===0)await p.locator('[data-answer="'+mobile.idx+'"]').click();
  else if(mobile.kind===1||mobile.kind===4){await p.locator('[data-pick="'+mobile.idx+'"]').click();await p.click('#confirmPick')}
  else{for(let i=0;i<mobile.idx;i++)await p.click('#dialNext');await p.click('#dialSelect')}
  assert.equal(await p.evaluate(()=>s.right),1);
  assert.deepEqual(errors,[]);
  console.log('PASS: v3 menu, 1414/1414 counts, school sections, surname order, individual author and level filters, 60 unique selections, 30-answer 10-room escape, source links, save/resume, mobile visible controls. Correct positions:',positions);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
