// Игра «Виселица». Слова и источники — в words.js
{
const $=i=>document.getElementById(i),$$=s=>[...document.querySelectorAll(s)];
const ABCS={ru:'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',en:'ABCDEFGHIJKLMNOPQRSTUVWXYZ'};
const S=SOURCES,DATA=WORDS;
const C=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`;
const IC={
 game:'M5 21V3h11v3M3 21h7M5 8l5-5'+C(16,8.5,2.5)+'M16 11v5M16 16l-2.5 4M16 16l2.5 4M13 13.5l3-1 3 1',
 themes:'M4 19.5V5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0 0 3h14v-3M9 7.5h7M9 11.5h5',
 duo:C(9,7.5,3.5)+'M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.4c2.3.8 3.5 2.7 3.5 5.6',
 stats:'M7 4h10v5a5 5 0 0 1-10 0zM7 5H3.5c0 3 1 4.8 3.8 5M17 5h3.5c0 3-1 4.8-3.8 5M12 14v4M8 20.5h8M9.5 18h5',
 more:'M4 7h9M19 7h1M4 17h1M11 17h9'+C(16,7,3)+C(8,17,3),
 hint:'M9 18h6M10 21h4M9 15c-2-1.4-3-3.2-3-5.4a6 6 0 0 1 12 0c0 2.2-1 4-3 5.4z',
 skip:'M5 5l9 7-9 7zM18.5 5v14',eye:'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z'+C(12,12,3),
 all:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
 people:C(12,7.5,4)+'M4.5 21c0-4.5 3.2-7 7.5-7s7.5 2.5 7.5 7',
 places:'M12 21c5-5.4 7-8.6 7-11.5a7 7 0 0 0-14 0C5 12.4 7 15.6 12 21z'+C(12,9.5,2.5),
 things:'M9 3h6M10 3v3c-3 1.4-5 4-5 7.4 0 3.3 2.6 6 4 7.6h6c1.400-1.600 4-4.300 4-7.600 0-3.400-2-6-5-7.400V3M5.500 11h13',
 nature:'M5 19C4 9 10 4 20 4c0 10-5 16-15 15zM5 19c3-5 6-8 10-10',
 finds:C(10.5,10.5,6.5)+'M15.500 15.500L21 21M8 10.500h5M10.500 8v5',
 globe:C(12,12,9)+'M3 12h18M12 3c3.500 4 3.500 14 0 18M12 3c-3.500 4-3.500 14 0 18',
 sound:'M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',
 vibro:'M8 3h8v18H8zM4 8v8M20 8v8',moon:'M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z',
 ends:'M3 8h5v8H3zM16 8h5v8h-5zM10.500 16h3',trash:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
 install:'M12 3v12M7 10l5 5 5-5M4 20h16',ok:'M5 13l5 5L20 7',no:'M6 6l12 12M18 6L6 18',
 flame:'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2.500-6.500 1.500.8 2.500 2 2.500 3.500 1.500-2 1.500-5 1-8z',
 star:'M12 3l2.700 5.800 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z'};
const icon=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
const forms=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>1&&n%10<5&&(n%100<10||n%100>20)?b:c;
const T={
ru:{h1:'Виселица',tabs:{game:'Игра',themes:'Темы',duo:'Вдвоём',stats:'Успехи',more:'Ещё'},
 cats:{all:'Все слова',people:'Люди',places:'Места',things:'Предметы и понятия',nature:'Животные и растения',finds:'Находки 2025–2026'},
 themes:'Темы',themesP:'Выберите, какие слова загадывать.',opened:(a,b)=>`Открыто ${a} из ${b}`,
 duo:'Вдвоём',duoP:'Загадайте слово, пока друг не смотрит, и передайте ему телефон. Слово может быть русским или английским.',lword:'Слово, 3–16 букв',lclue:'Туманное объяснение',go:'Начать игру',show:'Показать слово',
 err:'Нужно одно слово из 3–16 букв, только русских или только английских, без пробелов.',noclue:'Догадайся сам',
 ph:'Знаю слово целиком',say:'Назвать',next:'Следующее слово',hint:'Открыть букву за одну палочку',skip:'Другое слово',lang:'Switch to English',
 q:s=>`«${s}»`,empty:'пусто',draw:'Рисунок виселицы',
 left:(len,n,bad)=>`${len} ${forms(len,'буква','буквы','букв')}. `+(n===1?'Осталась последняя палочка!':`До проигрыша ${n} ${forms(n,'палочка','палочки','палочек')}.`)+(bad.length?` Не подошло: ${bad.join(', ')}.`:''),
 won:m=>`Угадано за ${m} ${forms(m,'ход','хода','ходов')}!`,lost:'Человечек дорисован, вы проиграли',was:w=>`Загаданное слово: ${w}.`,src:'Источник: ',
 statsT:'Успехи',nums:['Угадано','Проиграно','Подряд сейчас','Рекорд подряд'],awards:'Награды',recent:'Последние слова',none:'Здесь появятся сыгранные слова.',
 aw:[['Первое слово','Угадать одно слово'],['Без единой палочки','Угадать слово без ошибок'],['Пять подряд','Угадать пять слов подряд'],['Двадцать подряд','Угадать двадцать слов подряд'],['Сотня','Угадать сто слов'],['Вся тема','Открыть все слова одной темы']],
 rules:'Правила',rl:['Прочитайте туманное объяснение и посчитайте клетки: одна клетка — одна буква.','Называйте буквы по одной. Верная буква встаёт во все свои клетки.','За каждую ошибку рисуется одна палочка.','Догадались — назовите слово целиком. Неверное слово тоже стоит палочку.','Человечек дорисован — вы проиграли.'],
 st:['Столб','Перекладина','Верёвка','Голова','Туловище','Нога','Нога','Рука','Рука'],
 settings:'Настройки',set:{lang:'Язык',theme:'Оформление',sound:'Звуки',vibro:'Вибрация',ends:'Открывать первую и последнюю букву',install:'Установить игру',reset:'Сбросить успехи и историю'},th:{auto:'Авто',light:'Светлое',dark:'Тёмное'},
 resetQ:'Сбросить всё?',resetP:'Счёт, награды и история слов на обоих языках исчезнут. Вернуть их нельзя.',yes:'Сбросить',no:'Отмена',
 iosh:'Как установить',iosl:['Нажмите «Поделиться»: квадрат со стрелкой вверх.','Выберите «На экран “Домой”».','Нажмите «Добавить».'],got:'Понятно'},
en:{h1:'Hangman',tabs:{game:'Game',themes:'Themes',duo:'Two',stats:'Scores',more:'More'},
 cats:{all:'All words',people:'People',places:'Places',things:'Things and ideas',nature:'Animals and plants',finds:'Finds of 2025–2026'},
 themes:'Themes',themesP:'Choose which words to play.',opened:(a,b)=>`${a} of ${b} opened`,
 duo:'Two players',duoP:'Set a word while your friend looks away, then hand over the phone. It can be English or Russian.',lword:'Word, 3–16 letters',lclue:'A foggy clue',go:'Start the game',show:'Show the word',
 err:'Use one word of 3–16 letters, all English or all Russian, with no spaces.',noclue:'Work it out yourself',
 ph:'I know the whole word',say:'Guess',next:'Next word',hint:'Open a letter for one stroke',skip:'Another word',lang:'Переключить на русский',
 q:s=>`“${s}”`,empty:'blank',draw:'Hangman drawing',
 left:(len,n,bad)=>`${len} letters. `+(n===1?'One last stroke left!':`${n} strokes until you lose.`)+(bad.length?` Not it: ${bad.join(', ')}.`:''),
 won:m=>`Solved in ${m} ${m===1?'move':'moves'}!`,lost:'The man is drawn, you lose',was:w=>`The word was ${w}.`,src:'Source: ',
 statsT:'Scores',nums:['Solved','Lost','In a row now','Best in a row'],awards:'Awards',recent:'Recent words',none:'Words you play will appear here.',
 aw:[['First word','Solve one word'],['Not a single stroke','Solve a word with no mistakes'],['Five in a row','Solve five words in a row'],['Twenty in a row','Solve twenty words in a row'],['One hundred','Solve a hundred words'],['Whole theme','Open every word in one theme']],
 rules:'Rules',rl:['Read the foggy clue and count the squares: one square is one letter.','Call letters one at a time. A right letter fills all its squares.','Every mistake adds one stroke to the drawing.','When you know it, say the whole word. A wrong word costs a stroke too.','Once the man is finished, you lose.'],
 st:['Post','Beam','Rope','Head','Body','Leg','Leg','Arm','Arm'],
 settings:'Settings',set:{lang:'Language',theme:'Appearance',sound:'Sounds',vibro:'Vibration',ends:'Open the first and last letters',install:'Install the game',reset:'Reset scores and history'},th:{auto:'Auto',light:'Light',dark:'Dark'},
 resetQ:'Reset everything?',resetP:'Scores, awards and word history in both languages will be gone. This cannot be undone.',yes:'Reset',no:'Cancel',
 iosh:'How to install',iosl:['Tap Share: the square with an arrow pointing up.','Choose “Add to Home Screen”.','Tap Add.'],got:'Got it'}};
const ALL={};for(const k in DATA)ALL[k]=Object.entries(DATA[k]).flatMap(([c,t])=>t.split('\n').map(l=>{const [w,q,f,r]=l.split('|');return {w,q,f,r,c}}));
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const norm=s=>s.trim().toUpperCase().replace(/Ё/g,'Е'),langOf=w=>/[А-Я]/.test(w)?'ru':'en',other=l=>l==='ru'?'en':'ru';
const SK={ru:'haman-stats',en:'haman-stats-en'},VIEWS=Object.keys(T.ru.tabs),hash=()=>location.hash.slice(1);
const pref=load('haman-pref',{}),opt={sound:true,vibro:true,ends:false,theme:'auto',...load('haman-set',{})};
let cat=DATA.ru[pref.cat]?pref.cat:'',lang=T[hash()]?hash():T[pref.lang]?pref.lang:/^(ru|uk|be|kk)/i.test(navigator.language)?'ru':'en',t=T[lang],st,g,view='game',offer;
// Анализатор слов. Каждое показанное слово вычёркивается вместе со своим переводом.
// 1) Пока в теме есть новые слова, выпадают только они, в случайном порядке.
// 2) Когда новых нет, выбор идёт из трети самых давних, поэтому слово отдыхает минимум две трети темы.
// 3) Слова из той же главы Библии или того же источника не идут подряд (окно в NEAR слов).
const NEAR=6,TWIN={};
for(const c in DATA.ru){const [a,b]=['ru','en'].map(l=>ALL[l].filter(x=>x.c===c));if(a.length===b.length)a.forEach((x,i)=>{TWIN[x.w]=b[i].w;TWIN[b[i].w]=x.w})}
const story=x=>x.r.split(':')[0];
let hist;
function mark(w){hist.at[w]=++hist.n;if(TWIN[w])hist.at[TWIN[w]]=hist.n}
function readHist(){
 const s=load('haman-history',null);
 if(s?.at){hist=s;hist.near??=[]}
 else if(!hist){hist={n:0,at:{},near:[]};for(const w of load('haman-seen',[]))mark(w)}}
const inCat=(l,c)=>c?ALL[l].filter(x=>x.c===c):ALL[l];
function pick(pool){
 readHist();
 let c=pool.filter(x=>!hist.at[x.w]);
 if(!c.length)c=[...pool].sort((a,b)=>hist.at[a.w]-hist.at[b.w]).slice(0,Math.ceil(pool.length/3));
 for(let k=NEAR;k>=0;k--){const last=k?hist.near.slice(-k):[],ok=c.filter(x=>!last.includes(story(x)));if(ok.length){c=ok;break}}
 const x=c[Math.random()*c.length|0];
 mark(x.w);hist.near=[...hist.near,story(x)].slice(-NEAR);save('haman-history',hist);return x}

/* Звук и вибрация */
let ac;
function tone(f,at,len,type='triangle',vol=.12){const o=ac.createOscillator(),v=ac.createGain(),s=ac.currentTime+at;o.type=type;o.frequency.value=f;v.gain.setValueAtTime(vol,s);v.gain.exponentialRampToValueAtTime(.001,s+len);o.connect(v).connect(ac.destination);o.start(s);o.stop(s+len)}
function scratch(){const n=ac.sampleRate*.22|0,b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n)*.25;const s=ac.createBufferSource(),f=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=2600;s.buffer=b;s.connect(f).connect(ac.destination);s.start()}
function play(k){
 if(opt.vibro&&k!=='hit')try{navigator.vibrate?.(k==='miss'?30:k==='won'?[40,60,40]:200)}catch{}
 if(!opt.sound)return;
 try{ac??=new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume();
  if(k==='hit')tone(660,0,.15);else if(k==='miss')scratch();else if(k==='won')[523,659,784,1047].forEach((f,i)=>tone(f,i*.1,.3));else [330,262,196].forEach((f,i)=>tone(f,i*.18,.4))}catch{}}

/* Вкладки */
function show(v){view=v;for(const n of VIEWS)$('v-'+n).hidden=n!==v;
 for(const b of $('tabs').children)b.dataset.v===v?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');
 document.querySelector('main').scrollTop=0;({themes:drawThemes,stats:drawStats,more:drawMore})[v]?.()}
const go=v=>{if(v===view)return;location.hash=v;show(v)};
addEventListener('hashchange',()=>{const h=hash();if(T[h])setLang(h);else show(VIEWS.includes(h)?h:'game')});
$('tabs').onclick=e=>{const b=e.target.closest('button');if(b)go(b.dataset.v)};

function ui(){
 t=T[lang];st={won:0,lost:0,run:0,best:0,clean:0,...load(SK[lang],{})};document.documentElement.lang=lang;document.title=t.h1;
 for(const e of $$('[data-t]'))e.textContent=t[e.dataset.t];
 $('tabs').setAttribute('aria-label',t.h1);
 $('tabs').innerHTML=VIEWS.map(v=>`<button data-v="${v}"${v===view?' aria-current="page"':''}><span>${icon(v)}</span>${t.tabs[v]}</button>`).join('');
 $('guess').placeholder=t.ph;$('guess').setAttribute('aria-label',t.ph);document.querySelector('#draw svg').setAttribute('aria-label',t.draw);
 for(const [i,h] of [['lang',lang==='ru'?'EN':'RU'],['hint',icon('hint')],['skip',icon('skip')]]){$(i).innerHTML=h;$(i).title=t[i];$(i).setAttribute('aria-label',t[i])}
 $('eye').innerHTML=icon('eye');$('eye').setAttribute('aria-label',t.show);$('eye').title=t.show}
const savePref=()=>save('haman-pref',{cat,lang});
// Своё слово остаётся на экране, слово из набора меняется вместе с языком
function setLang(l){if(l===lang)return;lang=l;ui();savePref();if(g.item.c)start();else draw();show(view)}
function look(){if(opt.theme==='auto')document.documentElement.removeAttribute('data-theme');else document.documentElement.dataset.theme=opt.theme}

/* Игра */
const parts=$$('#draw .part'),MAX=parts.length;
function start(item){
 item??=pick(inCat(lang,cat));
 const W=item.w,free=opt.ends?[...new Set([W[0],W[W.length-1]])]:[];
 g={v:2,item,tried:free.length<new Set(W).size?free:[],words:[],bad:0,over:''};g.free=g.tried.length;$('guess').value='';draw()}
function draw(last){
 const {item,tried,words,bad,over}=g,W=[...item.w],n=MAX-bad,abc=langOf(item.w);
 $('v-game').className='view '+over;
 parts.forEach((p,i)=>{p.classList.toggle('on',i<bad);p.classList.toggle('new',i===bad-1&&!over)});
 $('clue').textContent=t.q(item.q);
 if($('keys').dataset.abc!==abc){$('keys').dataset.abc=abc;$('keys').style.setProperty('--cols',abc==='ru'?8:7);$('keys').innerHTML=[...ABCS[abc]].map(l=>`<button data-l="${l}">${l}</button>`).join('')}
 $('word').style.setProperty('--n',W.length);$('word').style.gridTemplateColumns=`repeat(${W.length},minmax(0,54px))`;
 $('word').replaceChildren(...W.map(l=>{const s=document.createElement('span'),o=tried.includes(l);s.textContent=o||over?l:'';s.className=!o&&over==='lost'?'missed':l===last?'pop':'';return s}));
 $('word').setAttribute('aria-label',W.map(l=>tried.includes(l)||over?l:t.empty).join(' '));
 $('left').textContent=t.left(W.length,n,words);
 for(const b of $('keys').children){const l=b.dataset.l,o=tried.includes(l);b.disabled=o;b.className=o?(W.includes(l)?'hit':'miss'):''}
 $('keys').hidden=$('left').hidden=$('say').hidden=!!over;$('hint').disabled=!!over||n<2;$('end').hidden=!over;
 if(over){
  $('endh').textContent=over==='won'?t.won(tried.length-(g.free||0)+words.length+(g.whole?1:0)):t.lost;
  $('fact').textContent=item.f||t.was(item.w);
  const s=S[item.r];$('src').textContent=s?t.src:item.r||'';$('src').hidden=!item.r;
  if(s){const a=document.createElement('a');a.href=s[1];a.textContent=s[0][lang];a.target='_blank';a.rel='noopener';$('src').append(a)}}}
function check(k,last){
 if(g.bad>=MAX)g.over='lost';else if(g.whole||[...g.item.w].every(l=>g.tried.includes(l)))g.over='won';
 if(g.over&&g.item.c){const won=g.over==='won';
  if(won){st.won++;st.best=Math.max(st.best,++st.run);if(!g.bad)st.clean++}else{st.lost++;st.run=0}save(SK[lang],st);
  save('haman-log',[{w:g.item.w,won},...load('haman-log',[])].slice(0,30))}
 play(g.over||k);draw(last);if(g.over)$('endh').focus({preventScroll:true})}
function guess(l){if(g.over||g.tried.includes(l))return;g.tried.push(l);const hit=g.item.w.includes(l);if(!hit)g.bad++;check(hit?'hit':'miss',l)}
$('keys').onclick=e=>{const l=e.target.dataset.l;if(l)guess(l)};
$('say').onsubmit=e=>{e.preventDefault();const w=norm($('guess').value);if(!w||g.over)return;
 $('guess').value='';if(w.length===1){if(ABCS[langOf(g.item.w)].includes(w))guess(w);return}
 if(g.words.includes(w))return;
 if(w===g.item.w)g.whole=true;else{g.words.push(w);g.bad++}check('miss')};
$('hint').onclick=()=>{if(g.over||g.bad>=MAX-1)return;const c=[...new Set(g.item.w)].filter(l=>!g.tried.includes(l)),l=c[Math.random()*c.length|0];g.bad++;g.tried.push(l);check('miss',l)};
$('next').onclick=$('skip').onclick=()=>start();
$('lang').onclick=()=>setLang(other(lang));

/* Темы */
function drawThemes(){readHist();$('cats').innerHTML=Object.entries(t.cats).map(([k,n])=>{const p=inCat(lang,k==='all'?'':k),d=p.filter(x=>hist.at[x.w]).length;
 return `<button data-c="${k}" aria-pressed="${(cat||'all')===k}">${icon(k)}<span>${n}</span><small>${t.opened(d,p.length)}</small><i><b style="width:${100*d/p.length}%"></b></i></button>`}).join('')}
$('cats').onclick=e=>{const b=e.target.closest('button');if(!b)return;cat=b.dataset.c==='all'?'':b.dataset.c;savePref();start();go('game')};

/* Вдвоём */
$('eye').onclick=()=>{$('ownword').type=$('ownword').type==='password'?'text':'password'};
$('form').onsubmit=e=>{e.preventDefault();const w=norm($('ownword').value);
 if(!/^([А-Я]{3,16}|[A-Z]{3,16})$/.test(w)){$('err').textContent=t.err;return}
 const q=$('ownclue').value.trim()||t.noclue;$('form').reset();$('err').textContent='';$('ownword').type='password';start({w,q});go('game')};

/* Успехи */
function drawStats(){readHist();
 $('nums').innerHTML=[[st.won,'ok'],[st.lost,'no'],[st.run,'flame'],[st.best,'stats']].map(([n,i],k)=>`<div><b>${n}</b>${icon(i)}<span>${t.nums[k]}</span></div>`).join('');
 const whole=Object.keys(DATA[lang]).some(c=>inCat(lang,c).every(x=>hist.at[x.w]));
 const got=[st.won>0,st.clean>0,st.best>=5,st.best>=20,st.won>=100,whole];
 $('awards').innerHTML=t.aw.map(([n,p],k)=>`<div class="${got[k]?'got':''}">${icon(['ok','star','flame','flame','stats','themes'][k])}<b>${n}</b><small>${p}</small></div>`).join('');
 const log=load('haman-log',[]).slice(0,12);
 $('log').innerHTML=log.length?log.map(x=>`<li class="${x.won?'good':'bad'}">${icon(x.won?'ok':'no')}<b></b></li>`).join(''):`<li>${t.none}</li>`;
 log.forEach((x,i)=>$('log').children[i].querySelector('b').textContent=x.w)}

/* Правила и настройки */
const site=window.top===window&&window.isSecureContext&&/^http/.test(location.protocol)&&!window.claude;
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
function drawMore(){
 $('rules').innerHTML=t.rl.map(x=>`<li>${x}</li>`).join('');
 $('steps').innerHTML=t.st.map((n,k)=>`<figure class="step"><svg viewBox="28 14 232 316" aria-hidden="true">${parts.slice(0,k+1).map((p,i)=>`<g class="part on${i===k?' last':''}">${p.innerHTML}</g>`).join('')}</svg>${n}</figure>`).join('');
 const sw=(k)=>`<button role="switch" aria-checked="${opt[k]}" data-s="${k}">${icon(k)}<span class="g">${t.set[k]}</span><span class="sw"></span></button>`;
 const sel=(id,ic,label,o,v)=>`<label for="${id}">${icon(ic)}<span class="g">${label}</span><select id="${id}">${Object.entries(o).map(([k,n])=>`<option value="${k}"${k===v?' selected':''}>${n}</option>`).join('')}</select></label>`;
 $('sets').innerHTML=sel('slang','globe',t.set.lang,{ru:'Русский',en:'English'},lang)+sel('stheme','moon',t.set.theme,t.th,opt.theme)+sw('sound')+(navigator.vibrate?sw('vibro'):'')+sw('ends')
  +(offer||site&&ios&&!standalone?`<button data-s="install" id="install">${icon('install')}<span class="g">${t.set.install}</span></button>`:'')+`<button data-s="reset">${icon('trash')}<span class="g">${t.set.reset}</span></button>`}
$('sets').onchange=e=>{if(e.target.id==='slang')setLang(e.target.value);if(e.target.id==='stheme'){opt.theme=e.target.value;save('haman-set',opt);look()}};
$('sets').onclick=async e=>{const k=e.target.closest('button')?.dataset.s;if(!k)return;
 if(k==='install'){if(offer){offer.prompt();await offer.userChoice;offer=null;drawMore()}else ask(t.iosh,`<ol>${t.iosl.map(x=>`<li>${x}</li>`).join('')}</ol>`,t.got)}
 else if(k==='reset')ask(t.resetQ,t.resetP,t.yes,t.no,()=>{for(const x of[SK.ru,SK.en,'haman-log','haman-seen','haman-history'])try{localStorage.removeItem(x)}catch{}hist={n:0,at:{},near:[]};save('haman-history',hist);ui();start();drawMore()});
 else{opt[k]=!opt[k];save('haman-set',opt);e.target.closest('button').setAttribute('aria-checked',opt[k]);if(k==='sound'||k==='vibro')play(k==='sound'?'hit':'miss')}};
function ask(h,b,yes,no,fn){$('dlgh').textContent=h;$('dlgb').innerHTML=b;$('yes').textContent=yes;$('no').textContent=no||'';$('no').hidden=!no;$('yes').onclick=()=>{$('dlg').close();fn?.()};$('dlg').showModal()}
$('no').onclick=()=>$('dlg').close();
if(site&&'serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
addEventListener('beforeinstallprompt',e=>{e.preventDefault();offer=e;if(view==='more')drawMore()});
addEventListener('appinstalled',()=>{offer=null;if(view==='more')drawMore()});

/* Клавиатура. Раскладка не важна: если символ не из алфавита слова, берём положение клавиши */
const POS={KeyQ:'Й',KeyW:'Ц',KeyE:'У',KeyR:'К',KeyT:'Е',KeyY:'Н',KeyU:'Г',KeyI:'Ш',KeyO:'Щ',KeyP:'З',BracketLeft:'Х',BracketRight:'Ъ',KeyA:'Ф',KeyS:'Ы',KeyD:'В',KeyF:'А',KeyG:'П',KeyH:'Р',KeyJ:'О',KeyK:'Л',KeyL:'Д',Semicolon:'Ж',Quote:'Э',KeyZ:'Я',KeyX:'Ч',KeyC:'С',KeyV:'М',KeyB:'И',KeyN:'Т',KeyM:'Ь',Comma:'Б',Period:'Ю'};
addEventListener('keydown',e=>{if(view!=='game'||e.ctrlKey||e.metaKey||e.altKey||e.repeat||$('dlg').open||/SELECT|INPUT/.test(e.target.tagName))return;
 const k=norm(e.key),a=langOf(g.item.w),l=k.length===1&&ABCS[a].includes(k)?k:a==='ru'?POS[e.code]:/^Key/.test(e.code)?e.code[3]:'';
 if(l)guess(l);else if(e.key==='Enter'&&g.over&&!/BUTTON|^A$/.test(e.target.tagName)){e.preventDefault();start()}});

const hot=window.claude?.hot,boot=d=>{look();ui();readHist();if(d?.g?.v===2){g=d.g;draw()}else start();show(VIEWS.includes(hash())?hash():'game')};
hot?.snapshot?.(()=>({g}));
hot?.ready?hot.ready(boot):boot(hot?.data);
}
