const errs=[];const ok=(c,m)=>{if(!c)errs.push(m)};
window.onerror=(m,u,l)=>{errs.push(m+':'+l)};
// digits stand for the players' buttons here; tap() is a plain digit
const key=(c,o={})=>document.dispatchEvent(new KeyboardEvent('keydown',{code:c,bubbles:true,cancelable:true,shiftKey:/^Digit[1-4]$/.test(c),...o}));
const tap=(n,pad)=>key((pad?'Numpad':'Digit')+n,{shiftKey:false,key:String(n)});
const sc=()=>[0,1,2,3].map(i=>seatStats(F(),i).total).join();const V=()=>VALUES[F().q%5];
function seed(n){rnd=()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
GUARD_MS=0;const info=[],testPart=location.hash.slice(1);
try{
 if(testPart==='unit'){
 // before START presses are only button checks
 key('Digit1');advance(5100);ok(!F().started&&sc()==='0,0,0,0','test press');ok(document.querySelector('.seat').textContent.includes('✓'),'works label');
 key('KeyS');advance(740);key('Digit4');advance(120);key('Digit3');advance(200);key('Digit3');advance(50);key('Digit1');
 ok([...document.querySelectorAll('.seat .lag')].map(x=>x.textContent).join('|')==='+370 мс||+120 мс|','late '+document.querySelector('.note')?.textContent);
 key('ArrowRight',{shiftKey:true});ok(V()===20&&target().value===20,'question +1 '+V());key('ArrowLeft',{shiftKey:true});ok(target().value===10,'question -1');
 key('Minus');ok(sc()==='0,0,0,-10','minus');ok(document.querySelector('.seat .lag').textContent==='+370 мс'&&behind(8)==='+8 мс'&&behind(999)==='+999 мс'&&behind(1000)==='+1,0 с'&&behind(1420)==='+1,4 с','lag stays after a wrong answer');key('ArrowRight',{shiftKey:true});ok(sc()==='0,0,0,-10'&&V()===20,'marked answers stay '+sc());key('KeyZ',{ctrlKey:true});ok(sc()==='0,0,0,-10'&&V()===10,'ctrl z');
 key('KeyR');key('Digit4');ok(F().strays.length===2&&F().soft,'soft');advance(5100);ok(sc()==='0,0,0,-10','stray harmless');
 key('KeyS');advance(500);key('Digit4');ok(F().soft?.again,'again is stray');key('KeyR');key('KeyS');advance(300);key('Digit1');key('Equal');ok(sc()==='10,0,0,-10'&&V()===20,'plus');
 // forgotten mark, host goes on; late right moves the rest
 key('KeyR');key('KeyS');advance(300);key('Digit2');key('KeyR');advance(3000);key('KeyS');advance(300);key('Digit3');key('KeyY');ok(V()===30,'one q');
 const forgot=F().strays.find(a=>a.seat===1&&a.ms);ok(sc()==='10,20,0,-10'||sc()==='10,0,20,-10','unmarked is ignored '+sc());ok(!F().answers.some(isOpen),'nothing waits');document.querySelector(`.set [data-id="${forgot.id}"][data-r=ok]`).click();ok(sc()==='10,20,30,-10'&&V()===40,'late right shifts '+sc()+V());
 document.querySelector(`.set [data-id="${forgot.id}"][data-r=no]`).click();ok(sc()==='10,-20,30,-10'&&V()===40,'appeal keeps numbering '+sc()+V());
 // value of a past question
 const sel=[...document.querySelectorAll('.journal select')].find(x=>x.value==='2');sel.value='4';sel.dispatchEvent(new Event('change',{bubbles:true}));ok(sc()==='10,-20,50,-10'&&V()===40,'past value '+sc());key('KeyU');ok(sc()==='10,-20,30,-10','undo value');
 // false start counted as an answer, timeout, cut
 key('KeyR');key('Digit2');key('KeyY');ok(sc()==='10,20,30,-10'&&V()===50,'false start right '+sc());key('KeyR');key('KeyS');advance(10100);ok(F().q===5,'timeout');ok(document.querySelector('.journal').textContent.includes('никто не ответил'),'journal timeout');
 key('Digit1');key('KeyX');ok(F().q===6&&F().cut.includes(5),'cut');
 ok([...document.querySelectorAll('.pm')].map(x=>x.textContent).join()==='+40,+30,−20,−10,+10','journal '+[...document.querySelectorAll('.pm')].map(x=>x.textContent));
 // pointer: press acts once
 key('KeyR');const card=document.querySelector('[data-act=buzz][data-seat="0"]');const n0=F().log.length;card.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));document.querySelector('[data-act=buzz][data-seat="0"]').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));ok(F().log.length===n0+1,'one press');
 // nobody played one question and the plus went to it: shift from there on
 ACTIONS['sim-new']();room.clear();GUARD_MS=0;const play=(k)=>{key('KeyR');key('KeyS');advance(300);key(k);key('Equal')};
 play('Digit1');play('Digit2');play('Digit3');ok(sc()==='10,20,30,0','base '+sc());
 const sec=[...document.querySelectorAll('.journal section')].find(x=>x.textContent.includes('Малышка Мю'));sec.querySelector('[data-by="1"]').click();
 ok(sc()==='10,30,40,0'&&V()===50,'shift later '+sc()+V());key('KeyU');ok(sc()==='10,20,30,0'&&V()===40,'undo shift '+sc());
 // move one question across a theme
 const s2=[...document.querySelectorAll('.journal select')].find(x=>x.value==='2');s2.value='9';s2.dispatchEvent(new Event('change',{bubbles:true}));ok(sc()==='10,20,50,0'&&F().answers.at(-1).q===9&&V()===40,'move across '+sc());key('KeyU');ok(sc()==='10,20,30,0','undo move');
 // plus by hand where nobody pressed, then take it from the wrong player
 const C=(q,s)=>document.querySelector(`.c[data-q="${q}"][data-seat="${s}"]`);
 C(3,3).click();ok(sc()==='10,20,30,-40'&&V()===40&&C(3,3).textContent==='−','cell minus '+sc()+V());
 C(3,3).click();ok(sc()==='10,20,30,40'&&V()===50,'cell plus '+sc()+V());C(3,3).click();ok(sc()==='10,20,30,0'&&C(3,3).textContent==='','cell empty');
 key('KeyU');key('KeyU');key('KeyU');ok(sc()==='10,20,30,0'&&V()===40,'undo cells '+sc()+V());
 C(1,1).click();ok(sc()==='10,0,30,0'&&V()===40,'taken back '+sc()+V());C(1,1).click();C(1,0).click();C(1,0).click();ok(sc()==='30,-20,30,0'&&V()===40,'fix old '+sc()+V());
 // keyboard in the table: Enter picks the current cell, arrows move, + marks that cell
 key('ArrowDown');ok(document.activeElement===C(3,0),'into the table');key('ArrowDown');key('ArrowLeft');ok(document.activeElement===C(2,1),'arrows');key('Equal');ok(sc()==='30,-20,30,0','second right refused '+sc());key('Minus');ok(sc()==='30,-50,30,0'&&document.activeElement===C(2,1),'key in cell '+sc());C(2,1).click();ok(sc()==='30,-20,30,0','no plus by click when taken');
 key('ArrowUp');key('ArrowUp');key('ArrowDown');key('Escape');ok(!document.activeElement.matches('.c'),'esc');
 document.querySelector('.vals [data-q="4"]').click();ok(V()===50,'header sets value');document.querySelector('.vals [data-q="12"]').click();ok(F().q===12,'header jumps');
 ok([...document.querySelectorAll('.protocol')].length===2&&document.querySelectorAll('.protocol')[1].querySelector('.name').parentNode.querySelector('td.total').textContent==='30','totals');
 // minus first, the game goes on, the discussion ends in favour of the player: one click
 ACTIONS['sim-new']();room.clear();key('KeyS');advance(300);key('Digit1');key('Minus');key('KeyR');key('KeyS');advance(15000);ok(V()===20,'timeout after wrong');key('Digit2');key('Equal');key('KeyR');key('Digit3');
 ok(V()===30&&C(1,2).textContent===''&&C(2,2).textContent==='?','on the floor');C(0,0).click();ok(sc()==='10,20,0,0'&&V()===30&&target().seat===2,'after discussion '+sc()+V());
 // same sign in the journal takes the mark back; finishing does not ask about an unmarked press
 document.querySelector('.journal .set [aria-pressed=true]').click();ok(sc().split(',').filter(x=>x!=='0').length===1,'same sign again '+sc());key('KeyU');
 ok(document.querySelectorAll('.stats tr')[1].children[1].textContent.trim()==='+1'&&document.querySelector('.seat .sc small').textContent==='+10 0','stats shown');ACTIONS.finish();ok(F().status==='done'&&!F().answers.some(isOpen)&&sc()==='10,20,0,0','finish '+sc());ACTIONS.reopen();view='fight';render();
 // the big buttons: arrows choose, Enter confirms, exactly one is visibly chosen
 const big=()=>{const n=['ok','no','reset','maybe','start','stop','next','prev'].find(x=>document.querySelector('.answers .chosen.'+x))||(document.querySelector('.where .chosen')?.dataset.by==='-1'?'prev':document.querySelector('.where .chosen')?'next':'');return ({answer:['ok','no','reset','maybe'],again:['next','reset'],timer:['stop'],idle:['prev','start','next']})[mode()].map(x=>x===n?1:0).join('')};
 F().themes=6;ACTIONS['sim-new']();room.clear();render();ok(big()==='010','START is chosen');key('ArrowRight');ok(big()==='010','nothing to the right of START');
 key('ArrowLeft');ok(big()==='001'&&V()===10,'arrow alone moves nothing');key('ArrowLeft');ok(big()==='001','no question before the first');key('Enter');ok(V()===20&&big()==='010','next question, START again');key('ArrowLeft');key('ArrowLeft');ok(big()==='100','to the previous');key('Enter');ok(V()===10,'back');
 {const g=fight('а','б','в','г');T.fights.push(g);const c=current;current=T.fights.length-1;const v=(i)=>[0,1,2,3].map((k)=>placeText(g,k)).join();setResult(0,0,'ok');ok(v()==='1,2–4,2–4,2–4','shared places '+v());setResult(5,1,'ok');ok(v()==='1–2,1–2,3–4,3–4'&&won(g,0)&&won(g,1)&&!won(g,2)&&places(g).join()==='1.5,1.5,3.5,3.5','two winners '+v());T.fights.pop();current=c;undo=[];render();}
 key('ArrowUp');ok(onQuestion&&big()==='000','up to the question');key('ArrowRight');key('ArrowRight');ok(V()===30&&onQuestion,'changes the question '+V());key('ArrowLeft');key('Enter');ok(!onQuestion&&V()===20&&big()==='010'&&app.base.state==='idle','enter only goes back');key('ArrowUp');key('ArrowLeft');ok(V()===10,'to the first');key('ArrowLeft');ok(V()===10,'not before the first');key('ArrowDown');ok(!onQuestion&&!document.activeElement.matches('.c'),'down to the buttons');key('ArrowDown');ok(document.activeElement.matches('.c'),'down to the table');key('ArrowUp');key('ArrowUp');ok(onQuestion||document.activeElement.matches('.c')===false,'and up again');key('Escape');key('Escape');
 key('ArrowUp');key('ArrowUp');ok(document.activeElement.closest('#fhead')&&!onQuestion,'up to the top row');{const x=document.activeElement;key('ArrowRight');ok(document.activeElement!==x&&document.activeElement.closest('#fhead'),'along the top row');}key('ArrowUp');ok(document.activeElement.dataset.v==='fight','up to the tabs');key('ArrowRight');ok(document.activeElement.dataset.v==='results'&&view==='fight','a tab is chosen, not opened');document.activeElement.click();ok(view==='results'&&document.activeElement.dataset.v==='results','opened, the keyboard stays');key('ArrowLeft');document.activeElement.click();ok(view==='fight','and back');key('ArrowUp');ok(document.activeElement.dataset.v==='fight','nothing above');key('ArrowDown');ok(document.activeElement.closest('#fhead'),'down to the top row');key('ArrowDown');ok(onQuestion&&!document.activeElement.closest('#fhead'),'down to the question');key('ArrowDown');
 {const b=[...document.querySelectorAll('.answers:not(.side) > *')];ok(b.length===5,'five places');key('Digit1',{shiftKey:true});ok(document.querySelector('.answers:not(.side) > *')===b[0],'the button is not replaced');key('KeyR');key('KeyS');key('Digit3',{shiftKey:false});ok(app.base.state==='running','3 is only for a stray press');ok(b[0].dataset.act==='stop'&&b[0].isConnected,'START has become the reset');GUARD_MS=250;targetAt=performance.now();b[0].click();ok(app.base.state==='running','a double click does not stop the timer');GUARD_MS=0;b[0].click();ok(app.base.state==='idle'&&b[0].dataset.act==='start','and a later click does');ok([...document.querySelectorAll('.answers:not(.side) > *')].every((x,i)=>x===b[i]),'the row stays');}
 key('ArrowUp');key('Digit1',{shiftKey:true});ok(!onQuestion&&target(),'a press takes the keyboard back');key('ArrowUp');key('ArrowRight');ok(target().value===20&&onQuestion,'moves the answer '+target().value);key('ArrowLeft');key('ArrowDown');key('KeyR');ok(V()===10&&!target()&&!onQuestion,'clean');
 key('Enter');ok(app.base.state==='running'&&big()==='1','timer');key('Space');ok(app.base.state==='idle'&&V()===10&&big()==='010','timer reset by Space');ok(document.querySelector('.answers .chosen').textContent.includes('Пробел'),'Space label');
 key('Enter');advance(500);app.base.press(0);key('Minus');ok(app.base.state==='answering'&&big()==='010','after a wrong answer');key('Enter');ok(app.base.state==='running','START while the number is still shown');key('KeyR');key('KeyU');ok(target()?.seat===0,'undo mark '+sc());key('KeyR');
 GUARD_MS=250;app.base.press(0);targetAt=-1e9;key('Enter');key('Enter');ok(app.base.state!=='running'&&V()===20,'second Enter does not start the timer');GUARD_MS=0;
 document.querySelectorAll('.protocol .theme button')[2].click();ok(F().q===10,'theme');ACTIONS['sim-new']();room.clear();render();
 key('KeyS');advance(300);key('Digit1');ok(big()==='1000','right first');key('ArrowRight');ok(big()==='0100','to wrong');key('ArrowRight');ok(big()==='0010','to reset');key('ArrowRight');key('ArrowRight');ok(big()==='0001','to minus for now');key('ArrowLeft');key('ArrowLeft');key('Enter');ok(sc()==='-10,0,0,0'&&big()==='010','wrong by Enter '+sc());
 key('KeyR');key('KeyS');advance(300);key('Digit2');ok(big()==='1000','choice starts over');key('Enter');ok(sc()==='-10,10,0,0'&&V()===20,'right by Enter');
 key('KeyR');key('KeyS');advance(300);key('Digit3');key('ArrowRight');key('ArrowRight');key('Enter');ok(!target()&&app.base.state==='idle'&&V()===20&&sc()==='-10,10,0,0','reset by Enter');key('KeyU');ok(target()?.seat===2,'undo reset');key('Escape');ok(!target(),'esc resets');
 key('Digit4');ok(big()==='1000','no timer: an answer like any other');key('Minus');ok(V()===20,'question stays open');key('KeyR');key('Digit4');ok(big()==='01','second answer: reset is chosen');key('Equal');ok(sc()==='-10,10,0,-20'&&big()==='01','refused '+sc());key('ArrowLeft');key('Enter');ok(big()==='1000'&&V()===30&&target().seat===3,'it was the next question already');key('KeyU');ok(big()==='01'&&V()===20,'undo');
 key('ArrowRight',{shiftKey:true});ok(big()==='1000'&&V()===30,'allowed on the next question');key('ArrowLeft',{shiftKey:true});key('Enter');ok(!target()&&sc()==='-10,10,0,-20'&&V()===20,'reset');
 key('ArrowDown');key('KeyS');advance(300);ok(document.activeElement.matches('.c'),'in the table');app.base.press(0);ok(!document.activeElement.matches('.c')&&big()==='1000','a buzz brings the keyboard back');
 advance(4000);app.base.press(1);ok(target().late.length===1&&target().late[0].behind===4000,'no limit of our own');GUARD_MS=1e9;key('Enter');key('KeyR');ok(target()&&sc()==='-10,10,0,-20','guard');GUARD_MS=0;
 document.querySelector('.answers .no').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));ok(sc()==='-30,10,0,-20','mouse '+sc());
 // while they think, somebody else presses: the first one is one click away
 ACTIONS['sim-new']();room.clear();key('KeyS');key('Digit1');advance(5100);key('Digit2');ok(target().seat===1,'latest');document.querySelector('[data-act=pick]').click();ok(target().seat===0,'picked');key('Minus');ok(sc()==='-10,0,0,0'&&target().seat===1,'then the latest '+sc());key('Minus');ok(V()===10,'two wrong');
 key('KeyU');key('KeyU');ok(target().seat===1&&!!document.querySelector('[data-act=pick]'),'chip is back');key('KeyR');ok(target()?.seat===0,'reset returns to the interrupted player');key('Minus');ok(sc()==='-10,0,0,0','marked');key('KeyR');advance(100);key('Digit2');key('Minus');
 key('KeyR');key('Digit3');key('Minus');key('KeyR');key('Digit4');key('Minus');ok(sc()==='-10,-10,-10,-10'&&V()===20,'all wrong: next question');
 key('KeyR');key('Digit1');key('Equal');key('KeyR');key('Digit1');ok(V()===30&&big()==='1000','right: next question');
 // "minus for now"
 const fresh=()=>{F().themes=6;ACTIONS['sim-new']();room.clear();render()},press=(k,m)=>{app.base.reset();key('Digit'+k);if(m)key(m)},decide=(r)=>document.querySelector(`.doubt [data-r=${r}]`).click(),cells=()=>[0,1,2,3].map(i=>C(0,i).textContent).join('|');
 fresh();press(1,'KeyM');ok(sc()==='-10,0,0,0'&&V()===10&&cells()==='−?|||','counts as a minus');press(2,'KeyM');press(3,'Equal');ok(sc()==='-10,-10,10,0'&&V()===20,'others may answer');
 press(4,'Equal');ok(V()===30&&sc()==='-10,-10,10,20','game goes on');
 decide('no');ok(document.querySelector('.doubt').textContent.includes('Малышка Мю')&&sc()==='-10,-10,10,20','wrong: the next one');
 decide('ok');ok(sc()==='-10,10,0,20'&&V()===30&&cells()==='−|+|+|'&&!document.querySelector('.doubt'),'right: later plus does not count '+sc()+cells()+V());ok(C(0,2).classList.contains('moot'),'shown as not counted');
 C(0,2).click();ok(sc()==='-10,10,0,20','not counted stays');key('KeyU');ok(sc()==='-10,-10,10,20'&&doubts(F()).length===1,'undo decision '+sc());key('KeyU');ok(doubts(F()).length===2,'undo wrong');
 decide('ok');ok(sc()==='10,0,0,20'&&V()===30&&!doubts(F()).length,'first right: all others off '+sc());
 fresh();press(1,'KeyM');press(2,'Minus');ok(V()===10,'still open');decide('ok');ok(sc()==='10,0,0,0'&&V()===20,'decided at once: question over '+sc()+V());press(2,'Equal');ok(sc()==='10,20,0,0'&&V()===30,'next is separate '+sc());
 fresh();press(1,'KeyM');app.base.reset();key('KeyS');decide('ok');ok(V()===20&&app.base.state==='idle','timer of a closed question stops');
 fresh();for(const k of [1,2,3])press(k,'KeyM');press(4,'Minus');ok(V()===20&&sc()==='-10,-10,-10,-10','all tried');decide('ok');ok(V()===20&&sc()==='10,0,0,0','all tried, first right '+sc()+V());
 fresh();press(1,'KeyM');app.base.reset();key('KeyS');advance(10100);ok(V()===20,'timeout');decide('ok');ok(V()===20&&sc()==='10,0,0,0','after timeout '+V());
 fresh();press(1,'Minus');press(2,'Equal');C(0,0).click();ok(sc()==='0,10,0,0','plain minus never removes a plus by a click '+sc());key('KeyU');setMark(F(),F().answers[0].id,'ok');ok(sc()==='-10,10,0,0','plain minus: refused');
 press(3,'KeyM');ACTIONS.finish();ok(F().status==='done'&&sc()==='-10,10,-20,0','undecided stays a minus');ACTIONS.reopen();view='fight';render();
 // fights of one, two and three players: the question is over when everybody has tried
 for(const n of [1,2,3]){T.fights[current]={...fight(...F().seats.map((x,i)=>i<n?x||'Снифф':'')),themes:2};room.clear();app.base.reset();undo=[];render();
  for(let i=1;i<=n;i++)press(i,'Minus');ok(V()===20&&size(F())===10,n+' players: all tried');app.base.press(3);ok(!target(),n+' players: empty seat ignored');
  ok(document.querySelectorAll('.protocol')[0].querySelectorAll('.name').length===n,n+' rows');
  seed(n);ACTIONS['sim-new']();room.options={speed:1,strays:'many',marks:'auto'};let k=0;while(!room.finished&&k++<4000)advance(1000);const c=check();ok(room.finished&&!c.rows.length&&F().q===size(F()),n+' players: whole fight')}
 {const keep=T;const last=T.fights.at(-1).status;T.fights.at(-1).status='done';for(const n of [0,1,2]){T.next=[0,1,2,3].map(i=>i<n?T.players[i]:'');ok(renderSetup().includes('Нужен хотя бы один игрок')===(n===0),'lineup of '+n)}T.next=null;T.fights.at(-1).status=last}
 T.fights[current]=fight(SNUFKIN,LITTLE_MY,MOOMIN,SNORKMAIDEN);room.options.marks='wait';
 // digits press the big buttons by place
 fresh();for(const n of [1,2,3,4]){tap(n);ok(V()===10&&app.base.state==='idle'&&!F().answers.length,n+' does nothing between questions');}key('KeyS');for(const n of [1,2,3,4]){tap(n);ok(app.base.state==='running',n+' does nothing while the timer runs');}key('KeyR');ok(app.base.state==='idle','R: reset the timer');
 press(1);tap(1);ok(sc()==='10,0,0,0','1: right');press(2);tap(2,true);ok(sc()==='10,-20,0,0','2: wrong, numpad');press(3);tap(3);ok(!target()&&sc()==='10,-20,0,0','3: reset');press(3);tap(4);ok(sc()==='10,-20,-20,0'&&doubts(F()).length===1,'4: minus for now');
 press(2);ok(mode()==='again','again');tap(3);ok(!target()&&V()===20,'again: 3 resets');press(2);tap(1);tap(2);tap(4);ok(mode()==='again'&&V()===20,'again: no marks');key('Enter',{});ok(!target(),'again: Enter resets');press(2);key('ArrowRight',{shiftKey:true});ok(V()===30&&target()?.seat===1,'again: it was the next question');tap(3);
 key('ArrowDown');press(1);C(2,0).focus();tap(1);ok(sc()==='10,-20,-20,0','digits are off in the table');key('Escape');tap(1);ok(sc()==='40,-20,-20,0','and on again '+sc());
 GUARD_MS=250;targetAt=performance.now();tap(2);ok(app.base.state!=='running','a late second press does nothing');GUARD_MS=0;
 // h j k l are the arrows, in the Russian layout too
 fresh();for(const [H,J,K,L] of ['hjkl','ролд']){const h=()=>key('KeyH',{key:H}),j=()=>key('KeyJ',{key:J}),k=()=>key('KeyK',{key:K}),l=()=>key('KeyL',{key:L}),el=()=>document.activeElement;
  const q=V();k();ok(onQuestion,H+' k: up to the question');l();ok(V()===q+10,H+' l: next question');h();ok(V()===q,H+' h: back');k();ok(el().closest('#fhead'),H+' k: the top row');k();ok(el().dataset.v==='fight',H+' k: the tabs');l();ok(el().dataset.v==='results',H+' l: along the tabs');j();j();j();j();ok(el().matches('.c'),H+' j: down to the table');const c={...el().dataset};l();ok(+el().dataset.q===+c.q+1,H+' l: next cell');j();ok(el().dataset.seat!==c.seat,H+' j: next player');key('Escape');
  key('KeyL',{key:L.toUpperCase(),shiftKey:true});ok(V()===q+10,H+' Shift+l');key('KeyH',{key:H.toUpperCase(),shiftKey:true});ok(V()===q,H+' Shift+h');press(1);l();ok(big()==='0100',H+' l: to wrong');h();ok(big()==='1000',H+' h: to right');key('KeyR');}
 // keyboard layouts: the same keys in English, Russian and Finnish
 for(const [name,S,R,U,plus,minus] of [['en','s','r','u',['Equal','='],['Minus','-']],['ru','ы','к','г',['Equal','='],['Minus','-']],['ru shift','Ы','К','Г',['Equal','+'],['Minus','_']],['fi','s','r','u',['Minus','+'],['Slash','-']],['numpad','s','r','u',['NumpadAdd','+'],['NumpadSubtract','-']]]){
  F().themes=6;ACTIONS['sim-new']();room.clear();render();
  key('KeyS',{key:S});ok(app.base.state==='running',name+' start');key('Digit1',{key:'1'});key(plus[0],{key:plus[1]});ok(sc()==='10,0,0,0',name+' plus '+sc());
  key('KeyR',{key:R});key('Digit2',{key:'2'});key(minus[0],{key:minus[1]});ok(sc()==='10,-20,0,0',name+' minus '+sc());key('KeyU',{key:U});ok(sc()==='10,0,0,0',name+' undo');
  key('ArrowDown');key(minus[0],{key:minus[1]});ok(sc().split(',').some(x=>x[0]==='-'),name+' minus in the table');key('Escape')}
}
 const m=testPart.match(/^auto(\d+)-(\d+)$/),n=testPart.match(/^later(\d+)-(\d+)$/);if(m){
 // full games, marked by the emulation: must match the room exactly
 let st=0,lt=0,to=0;
 for(let g=+m[1];g<=+m[2];g++){seed(g);room.options={speed:1,strays:['none','few','many'][g%3],marks:'auto'};ACTIONS['sim-new']();let k=0;while(!room.finished&&k++<4000)advance(1000);
  ok(room.finished,'finish '+g);const c=check();ok(!c.rows.length&&F().q===size(F()),'game '+g+' rows '+JSON.stringify(c.rows.slice(0,2).map(x=>[x.t,x.mine,x.a.q]))+' q'+F().q);ok(c.score.join()===sc()&&!problem(F()),'score '+g);render();ok([...document.querySelectorAll('.protocol')].at(-1)&&[...[...document.querySelectorAll('.protocol')].at(-1).querySelectorAll('td.total')].map(x=>x.textContent.replace('−','-')).join()===sc(),'sheet total '+g);ok([0,1,2,3].every(i=>{const x=valueStats(F(),i),mk=F().answers.filter(a=>a.seat===i&&['ok','no'].includes(a.result)).length;return x.plus-x.minus===seatStats(F(),i).total&&x.by.reduce((n,y)=>n+y.ok+y.no,0)===mk}),'value stats '+g);
  st+=F().strays.length;lt+=F().answers.reduce((s,a)=>s+a.late.length,0);to+=clock}
 info.push('strays '+st,'late '+lt);}
 if(n){
 // nobody marks live, everything is marked afterwards from the journal
 for(let g=+n[1];g<=+n[2];g++){seed(100+g);room.options={speed:1,strays:'many',marks:'me'};ACTIONS['sim-new']();let k=0;while(!room.finished&&k++<4000)advance(1000);
  for(const {id,result} of room.calls){if(result!=='void')setMark(F(),id,result)}
  const c=check();ok(!c.rows.length,'later '+g+' '+c.rows.length+JSON.stringify(c.rows.slice(0,2).map(x=>[x.t,x.mine,x.a.q])));}
 render();ok(document.body.textContent.includes('Всё отмечено верно'),'report');}
if(testPart.startsWith('wait')){
 // by default the room stands still until each press is dealt with
 let holds=0,decided=0;const w=+testPart.slice(4)||0;for(let g=1+w*10;g<=10+w*10;g++){seed(300+g);room.options={speed:1,strays:g%2?'many':'few',marks:'wait'};ACTIONS['sim-new']();let k=0;
  while(!room.finished&&k++<60000&&holds<5000){if(room.waiting){const t=target(),was=clock,byPress=t&&room.truth.has(t.id);advance(60000);ok(clock===was,'stands still');holds++;if(!byPress){const b=document.querySelector(`.doubt [data-r=${room.truth.get(room.deciding).result}]`);ok(!!b,'doubt buttons');b?.click();decided++;continue}const v=room.truth.get(t.id).result;key(v==='ok'?'Equal':v==='no'?'Minus':v==='maybe'?'KeyM':'KeyR');ok(!room.waiting||target()!==t,'goes on '+JSON.stringify([v,t.again,t.q,target()?.id===t.id]))}else advance(20)}
  ok(room.finished,'finish');const c=check();ok(!c.rows.length&&c.score.join()===sc()&&F().q===size(F()),'wait '+g+JSON.stringify(c.rows.slice(0,2).map(x=>[x.t,x.mine,x.a.q]))+F().q);
  const bad=F().strays.filter(a=>F().started&&!room.truth.has(a.id));info.push(F().answers.length)}
 info.push('holds '+holds,'decided '+decided);}
}catch(e){errs.push(e.stack)}
document.title='RESULT '+testPart+' '+(errs.slice(0,8).join(' ;; ')||'ok')+' | '+info;
