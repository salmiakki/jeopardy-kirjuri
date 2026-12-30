// Finds the themes, the questions and their parts in the text of a pack.
const FIELD=/^\[?(Ответы?|Зач[её]т|Не\s?зач[её]т|Комментари[ийя]+|Источники?|Форма|Авторы?|Примечани[ея]|Ведущему)\s*(?::|\.|(?=\s[А-ЯЁA-Z«[]))/i;
const VALS={tens:/^(10|20|30|40|50)(?:[.:)]\s*|\s*$)/,ones:/^([1-5])0?[.:)]\s*(?!https?:)/};
const norm=s=>s.normalize('NFC').replace(/\u0301/g,'').replace(/[\u200b\ufeff]/g,'').replace(/\u00a0/g,' ').trim();
const key=s=>norm(s).replace(/^тема\s*\d*\s*[:.]?\s*/i,'').replace(/^\d+\s*[.)]\s*/,'').replace(/\s*\([^)]*\)/g,'').replace(/[.\s]+$/,'').toLowerCase();
export function parse(text){ const a=parseAs(text,'tens'),b=parseAs(text,'ones'); const n=x=>x.filter(t=>t.full).length; return n(b)>n(a)?b:a; }
function parseAs(text,kind){ const VAL=VALS[kind],k10=kind==='tens'?1:10;
  const L=text.split(/\r?\n|\f/).map(norm), marks=[];
  L.forEach((s,i)=>{const m=s.match(VAL); if(m) marks.push({i,v:+m[1]*k10});});
  const ans=k=>L.slice(marks[k].i,marks[k+1]?.i??L.length).some(s=>/^Ответы?(?=[\s:.])/i.test(s)||/\sОтвет(ы)?:/.test(s));  // «все ответы этой темы» in a note is not an answer
  if(kind==='ones'||marks.filter((_,k)=>ans(k)).length>marks.length*.6) for(let k=marks.length-1;k>=0;k--) if(!ans(k)) marks.splice(k,1);
  // the chain 10,20,30,40,50; a repeated value is a spare question
  const themes=[]; let cur=null;
  for(const m of marks){
    if(m.v===10&&(!cur?.q.length||cur.q.at(-1).v!==10)){cur={q:[m]};themes.push(cur);}
    else if(cur&&m.v>=cur.q.at(-1).v) cur.q.push(m);
    else if(cur) cur.stray=[...(cur.stray||[]),m];
  }
  const early=new Set(L.slice(0,themes[0]?.q[0].i||0).filter(Boolean).map(key));
  // a typo such as 10, 30, 30: five questions, so number them by order
  for(const t of themes) if(t.q.length===5) t.q.forEach((q,k)=>{ if(q.v!==(k+1)*10){t.typo=true;q.v=(k+1)*10;} });
  themes.forEach((t,n)=>{
    const from=n?themes[n-1].q.at(-1).i+1:0,to=t.q[0].i,c=[];
    for(let i=from;i<to;i++) if(L[i]) c.push({i,s:L[i],gap:!L[i-1]});
    const ok=c.filter(x=>!FIELD.test(x.s)&&!/^\(.*\)$/.test(x.s)&&!/^https?:/.test(x.s)&&x.s.length<120);
    const inToc=ok.findLast(x=>n?early.has(key(x.s)):ok.some(y=>y.i<x.i&&key(y.s)===key(x.s)));
    const lab=ok.findLast(x=>/^тема\b|^тема\s*\d/i.test(x.s))||ok.findLast(x=>/^\d{1,2}\.\s*(?!https?:)\S/.test(x.s)&&!/Википед/.test(x.s));
    const h=inToc||lab||ok.findLast(x=>x.gap)||ok.at(-1);
    t.title=h?.s; t.how=inToc?'toc':h===lab&&lab?'label':h?.gap?'gap':h?'last':'none'; t.at=h?.i??to;
  });
  themes.forEach((t,n)=>{const end=themes[n+1]?.at??L.length;
    t.q.forEach((q,k)=>{const b=L.slice(q.i,t.q[k+1]?.i??end); q.answer=b.some(s=>/^Ответы?(?=[\s:.])/i.test(s)||/\sОтвет:/.test(s)); });
    t.full=[10,20,30,40,50].every(v=>t.q.some(q=>q.v===v)); t.spare=t.q.length-new Set(t.q.map(q=>q.v)).size;});
  return themes;
}
// Stress marks are kept, they are there for the one who reads aloud. One that was typed at a consonant goes to the vowel beside it.
const VOWEL='[аеёиоуыэюяіїєaeiouyαεηιουω]';
const AFTER=new RegExp(`(?<!${VOWEL})\\u0301(${VOWEL})(?!\\u0301)`,'gi'),BEFORE=new RegExp(`(${VOWEL})([^\\s\\u0301]{1,2})(?<!${VOWEL})\\u0301`,'gi'),STRAY=new RegExp(`(?<!${VOWEL})\\u0301`,'gi');
export const N=s=>s.normalize('NFC').replace(AFTER,'$1\u0301').replace(BEFORE,'$1\u0301$2').replace(STRAY,'').normalize('NFC').replace(/[\u200b\ufeff]/g,'').replace(/\u00a0/g,' ').trim();
// The labels as they are met in packs, with their typos and additions such as «Зачёт с вареньем:».
const HOST='(?:(?:Комментарий|Указание|Примечание)\\s+)?ведущему';
const NAMES=`${HOST}|Ответы?|Зач[её]т[еы]?(?:\\s[^:.]{1,40}(?=:))?|Не\\s?зач[её]т|(?:Авто)?Ком[а-яё]{2,6}тари[ий]|Источники?|Истчоники?|Джерел[оа]|Форма|Авторы?|Примечани[ея]`;
const START=new RegExp(`^(${NAMES})(?:\\s*[:.]\\s*|\\s+(?=\\S)|$)`,'i');
const INLINE=new RegExp(`(?<=[.;!?»)\\]]\\s{1,3})(?=(?:${NAMES})\\s*:)`,'gi');
const kind=w=>{w=w.toLowerCase().replace(/ё/g,'е');return /ведущему$/.test(w)?'host':/^не\s?зач/.test(w)?'reject':/^отв/.test(w)?'answer':/^зач/.test(w)?'also':/^(авто)?ком/.test(w)?'comment':/^(ист|дже)/.test(w)?'source':/^фор/.test(w)?'form':/^авт/.test(w)?'author':'note'};
const FS=['question','answer','also','reject','comment','source','form','author','note','host'];
const HEAD=/^(бой|тур|раунд|игра|этап)\s*№?\s*\d+\.?$|^(полу|четверть)?финал\.?$|^(полу)?(открытый|закрытый)\s+раунд\.?$|^запас\S*(\s+тем\S*)?[.:]?$/i;
const BRACKETS=/\s*[[(](?:[^[\]():]{0,20}\s)?ведущему\s*:\s*((?:[^[\]]|\[[^\]]*\])*?)[\])]\.?(?=\s|$)/gi;
// Lines of one text. A word broken at its own hyphen («кое-» + «где») is put together without a space.
export const join=a=>a.reduce((x,y)=>x+(/[а-яёa-z\u0301]-$/i.test(x)&&/^[а-яёa-z]/i.test(y)&&!/^(и|или|да|а)\s/i.test(y)?'':' ')+y);
const push=(r,k,s)=>{if(s)(r[k]??=[]).push(s);};
// The label at the start of a line, or null if the word only looks like one.
function label(s,r,first){
  const m=s.match(START); if(!m) return null;
  const k=kind(m[1]); if(/[:.]\s*$/.test(m[0])) return {k,m};
  const rest=s.slice(m[0].length);  // no colon: «Ответ прячется в чайнике» and «Автор каши хвалит» are the question itself
  if(k==='answer') return !first&&!r.answer&&(!rest||/^[А-ЯЁA-Z«[(\d]/.test(rest))?{k,m}:null;
  if(k==='also') return /^(по|только|точн)/i.test(rest)?{k,m}:null;
  return r.answer&&(k==='comment'||k==='source')&&!first?{k,m}:null;
}
export function split(text){
  const L=text.split(/\r?\n|\f/).map(N),T=parse(text),out=[];
  T.forEach((t,n)=>t.q.forEach((q,k)=>{
    const end=t.q[k+1]?.i??T[n+1]?.at??L.length,r={t:n,v:q.v,from:q.i,to:end,question:[]}; let cur='question';
    r.lines=[];
    for(let j=q.i;j<end;j++){
      const first=j===q.i,s=first?L[j].replace(/^\d+\s*[.:)]?\s*/,''):L[j];
      if(!s) continue;
      if(/^\d{1,3}$/.test(s)&&!first&&!/^Ответы?\s*[:.]?$/i.test(L[j-1])) { r.lines.push(s); continue; }  // the number of a page
      if(!first&&HEAD.test(s)) break;
      r.lines.push(s);
      for(const p of s.split(INLINE)){
        let got=label(p,r,first),b=p;
        // «Зачёт по смыслу. В этом городе…»: read aloud, a part of the question
        if(got&&/also|reject/.test(got.k)&&cur==='question'&&!r.answer) got=null;
        if(got){ cur=got.k; b=p.slice(got.m[0].length); if(cur==='answer'&&r.answer) r.dup=true;
          const more=got.m[1].match(/^Зач[её]т[еы]?\s+(.+)$/i); if(more) b=`${more[1]}: ${b}`; }
        if(got&&cur==='host'&&!r.question.length){ push(r,'host',b.trim()); cur='question'; continue; }  // a note before the question itself
        push(r,cur,b.trim());
      }
    }
    for(const f of FS) if(r[f]) r[f]=r[f].length?join(r[f]).replace(/\s+/g,' ').trim():'';
    for(const f of FS) if(r[f]&&f!=='host') r[f]=r[f].replace(BRACKETS,(_,x)=>{r.host=[r.host,x.trim()].filter(Boolean).join(' ');return ' ';}).replace(/\s+/g,' ').trim();
    out.push(r);
  }));
  answersInList(out); if(out.filter(r=>!r.answer).length>out.length*.6) out.forEach(bare);
  for(const r of out) delete r.lines;
  return {themes:T,questions:out};
}
// All five answers after the last question: «Ответ: 1. … 2. … 5. …»
function answersInList(out){
  for(const last of out){
    if(!last.answer) continue; const five=out.filter(r=>r.t===last.t);
    if(five.length!==5||five.at(-1)!==last||five.slice(0,4).some(r=>r.answer)) continue;
    const m=last.answer.match(/^1[.)]\s*(.+?)\s+2[.)]\s*(.+?)\s+3[.)]\s*(.+?)\s+4[.)]\s*(.+?)\s+5[.)]\s*(.+)$/);
    if(m) five.forEach((r,i)=>{r.answer=m[i+1];});
  }
}
// A pack without the word «Ответ»: the question is one line, the answer is the line before «Комментарий» or «Зачёт», or the last one.
function bare(r){
  if(r.answer||r.lines.length<2) return;
  const blocks=[{k:'comment',a:[]}];
  for(const s of r.lines.slice(1)){ const m=s.match(START),k=m&&/[:.]\s*$/.test(m[0])?kind(m[1]):null; if(k) blocks.push({k,a:[s.slice(m[0].length)],label:true}); else blocks.at(-1).a.push(s); }
  if(!blocks[0].a.length) blocks.shift();
  const from=blocks[0].label?blocks.findLast((b,i)=>b.k==='comment'&&!/also|reject/.test(blocks[i-1]?.k)):blocks[0];
  if(!from||from.label&&from.a.length<2) return;
  const answer=from.a.pop(); for(const f of FS) delete r[f];
  for(const b of blocks) if(b.a.length) r[b.k]=[r[b.k],b.a.join(' ')].filter(Boolean).join(' ');
  r.question=r.lines[0]; r.answer=answer;
}
