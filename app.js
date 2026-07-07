(function(){
  "use strict";
  function L(s){ return '<span dir="ltr" class="ltr">'+s+'</span>'; }

  // ===== sound feedback (Web Audio) =====
  var AudioCtx = window.AudioContext || window.webkitAudioContext;
  var actx = null, soundOn = true;
  function ensureAudio(){
    if(!soundOn) return null;
    if(!actx && AudioCtx){ try{ actx = new AudioCtx(); }catch(e){ actx=null; } }
    if(actx && actx.state==='suspended'){ actx.resume(); }
    return actx;
  }
  function blip(freq,dur,type,vol){
    var a=ensureAudio(); if(!a) return;
    var o=a.createOscillator(), g=a.createGain();
    o.type=type||'sine'; o.frequency.value=freq;
    o.connect(g); g.connect(a.destination);
    var t=a.currentTime, peak=vol||0.4;
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(peak, t+0.012);
    g.gain.setValueAtTime(peak, t+dur*0.55);
    g.gain.exponentialRampToValueAtTime(0.0006, t+dur);
    o.start(t); o.stop(t+dur+0.04);
  }
  function playMove(dir){
    var f={right:560,left:500,up:660,down:440}[dir]||540;
    blip(f,0.13,'triangle',0.34);
  }
  function playBlocked(){ blip(180,0.18,'square',0.34); }
  function playCorrect(){
    if(!ensureAudio()) return;
    [523,659,784].forEach(function(fr,i){ setTimeout(function(){ blip(fr,0.22,'triangle',0.44); }, i*120); });
  }
  function playWrong(){
    if(!ensureAudio()) return;
    blip(415,0.20,'square',0.22);
    setTimeout(function(){ blip(311,0.24,'square',0.22); },150);
  }
  var SIZE=8, CELL=54, PAD=10; // board geometry inside 452 viewBox

  // ---- coordinate helpers (col 1..8, row 1..8 ; row 1 = bottom) ----
  function px(col,row){
    return { x: PAD + (col-1)*CELL, y: PAD + (SIZE-row)*CELL };
  }
  var broken={col:5,row:4};
  var cursor={col:1,row:1};
  var visited={};
  var fixed=false;

  var cellsG=document.getElementById('cells');
  var trailG=document.getElementById('trail');
  var morphG=document.getElementById('morphDots');
  var cursorG=document.getElementById('cursorG');
  var boardSvg=document.getElementById('board');

  // ---- build chess board ----
  function isLight(col,row){ return (col+row)%2===1; } // broken (5,4)=9 -> should be light
  (function buildBoard(){
    for(var row=1;row<=SIZE;row++){
      for(var col=1;col<=SIZE;col++){
        var p=px(col,row);
        var r=document.createElementNS('http://www.w3.org/2000/svg','rect');
        r.setAttribute('x',p.x); r.setAttribute('y',p.y);
        r.setAttribute('width',CELL); r.setAttribute('height',CELL);
        var light=isLight(col,row);
        var isBroken=(col===broken.col&&row===broken.row);
        // broken square should be light but is painted dark
        r.setAttribute('fill', (light && !isBroken) ? 'var(--light)' : 'var(--dark)');
        if(isBroken){ r.setAttribute('id','brokenCell'); }
        cellsG.appendChild(r);
      }
    }
    // subtle dashed mark on the broken square
    var bp=px(broken.col,broken.row);
    var mark=document.createElementNS('http://www.w3.org/2000/svg','rect');
    mark.setAttribute('id','brokenMark');
    mark.setAttribute('x',bp.x+4); mark.setAttribute('y',bp.y+4);
    mark.setAttribute('width',CELL-8); mark.setAttribute('height',CELL-8);
    mark.setAttribute('rx','4');
    mark.setAttribute('fill','none');
    mark.setAttribute('stroke','#c0392b');
    mark.setAttribute('stroke-width','2');
    mark.setAttribute('stroke-dasharray','5 4');
    mark.setAttribute('opacity','0.9');
    cellsG.appendChild(mark);
    placeCursor(false);
  })();

  function placeCursor(animate){
    var p=px(cursor.col,cursor.row);
    if(!animate) cursorG.style.transition='none';
    cursorG.style.transform='translate('+p.x+'px,'+p.y+'px)';
    if(!animate){ void cursorG.getBBox(); cursorG.style.transition='transform .28s ease'; }
  }

  function markVisited(col,row){
    var key=col+','+row;
    if(visited[key]) return;
    visited[key]=true;
    var p=px(col,row);
    var r=document.createElementNS('http://www.w3.org/2000/svg','rect');
    r.setAttribute('x',p.x); r.setAttribute('y',p.y);
    r.setAttribute('width',CELL); r.setAttribute('height',CELL);
    r.setAttribute('fill','#fff2c2'); r.setAttribute('opacity','0.38');
    trailG.appendChild(r);
    var d=document.createElementNS('http://www.w3.org/2000/svg','circle');
    d.setAttribute('cx',p.x+CELL/2); d.setAttribute('cy',p.y+CELL/2);
    d.setAttribute('r','3'); d.setAttribute('fill','#caa64f'); d.setAttribute('opacity','0.7');
    trailG.appendChild(d);
  }

  var moving=false;
  function move(dir){
    if(fixed||moving) return;
    var nc=cursor.col, nr=cursor.row;
    if(dir==='right') nc++;
    else if(dir==='left') nc--;
    else if(dir==='up') nr++;
    else if(dir==='down') nr--;
    if(nc<1||nc>SIZE||nr<1||nr>SIZE){ // out of bounds -> gentle shake
      boardSvg.classList.remove('shake'); void boardSvg.offsetWidth; boardSvg.classList.add('shake');
      playBlocked();
      return;
    }
    markVisited(cursor.col,cursor.row);
    cursor.col=nc; cursor.row=nr;
    moving=true;
    playMove(dir);
    placeCursor(true);
    setTimeout(function(){
      moving=false;
      if(cursor.col===broken.col&&cursor.row===broken.row) fixBroken();
    },290);
  }

  function fixBroken(){
    fixed=true;
    markVisited(cursor.col,cursor.row);
    var cell=document.getElementById('brokenCell');
    var mark=document.getElementById('brokenMark');
    if(mark){ mark.style.transition='opacity .4s ease'; mark.style.opacity='0'; }
    if(cell){
      cell.style.transition='fill .5s ease';
      cell.setAttribute('fill','var(--light)'); // becomes its correct light color
    }
    // disable pad
    Array.prototype.forEach.call(document.querySelectorAll('.dir'),function(b){b.disabled=true;});
    var banner=document.getElementById('bannerA');
    banner.classList.add('show');
    playCorrect();
    setTimeout(function(){ document.getElementById('conceptA').classList.add('show'); },550);
    setTimeout(function(){ revealCard('qmCard'); },1350);
  }

  // pad + keyboard
  document.getElementById('pad').addEventListener('click',function(e){
    var b=e.target.closest('.dir'); if(!b) return; move(b.getAttribute('data-dir'));
  });
  window.addEventListener('keydown',function(e){
    var map={ArrowRight:'right',ArrowLeft:'left',ArrowUp:'up',ArrowDown:'down'};
    if(map[e.key] && !fixed){ e.preventDefault(); move(map[e.key]); }
  });

  // mute toggle
  document.getElementById('muteBtn').addEventListener('click',function(){
    soundOn=!soundOn;
    this.textContent = soundOn ? '🔊' : '🔇';
    this.classList.toggle('off', !soundOn);
    if(soundOn){ ensureAudio(); playMove('up'); }
  });

  // ---- reveal helper ----
  function revealCard(id){
    var el=document.getElementById(id);
    el.classList.add('show');
    setTimeout(function(){ el.scrollIntoView({behavior:'smooth',block:'center'}); },60);
  }

  // ============= QUESTIONS =============
  function shuffle(a){ for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;} return a; }
  var LETTERS=['א','ב','ג','ד'];

  function buildQuestion(opts){
    // opts: {container, options:[{text,correct,fb}], fbEl, onCorrect}
    var data=shuffle(opts.options.slice());
    var solved=false;
    var cont=opts.container; cont.innerHTML='';
    var fbEl=opts.fbEl;
    data.forEach(function(o,i){
      var btn=document.createElement('button');
      btn.className='opt';
      btn.innerHTML='<span class="tag">'+LETTERS[i]+'</span><span>'+o.text+'</span>';
      btn.addEventListener('click',function(){
        if(solved) return;
        if(o.correct){
          solved=true;
          playCorrect();
          btn.classList.remove('wrong'); btn.classList.add('correct');
          Array.prototype.forEach.call(cont.children,function(c){ if(c!==btn){c.classList.add('dim'); c.disabled=true;} });
          btn.disabled=true;
          fbEl.className='fb ok show'; fbEl.innerHTML=o.fb;
          opts.onCorrect();
        }else{
          playWrong();
          btn.classList.add('wrong'); btn.disabled=true;
          fbEl.className='fb no show'; fbEl.innerHTML=o.fb;
        }
      });
      cont.appendChild(btn);
    });
  }

  // שאלה 1 - רב-ברירה מרובת תשובות עם משוב מיידי לכל תשובה (לפי נוסחי הלומדה)
  (function(){
    var options=[
      {text:'הריבוע הכהה נמצא במשבצת החמישית מימין לנקודת ההתחלה, ובשורה הרביעית מלמטה.', correct:true,
       fb:'מצוין! נתתם למחשב "כתובת" מדויקת בעזרת שני מספרים נפרדים - אחד לרוחב ואחד לגובה - וכך הוא יודע בדיוק לאיזו משבצת להגיע.'},
      {text:'מתחילים במשבצת ההתחלה, זזים 4 משבצות ימינה ואחר כך 3 משבצות למעלה.', correct:true,
       fb:'נכון! כשמתחילים במשבצת הראשונה וזזים 4 צעדים ימינה - מגיעים למשבצת החמישית, ועוד 3 צעדים למעלה - לשורה הרביעית. שימו לב: "להיות במקום החמישי" ו"לזוז 4 צעדים מהמקום הראשון" הם בדיוק אותו הדבר!'},
      {text:'מספר אחד מספיק: 9 משבצות ('+L('5+4')+').', correct:false,
       fb:'חיברתם את שני המספרים למספר אחד, אבל הלוח דו-ממדי: צריך מספר אחד לרוחב ומספר נפרד לגובה, אחרת המחשב לא יידע לאן לפנות.'},
      {text:'הריבוע הכהה נמצא במשבצת הרביעית מימין, ובשורה החמישית מלמטה.', correct:false,
       fb:'הפכתם בין הכיוונים. קודם מציינים את המיקום לרוחב (המשבצת החמישית מימין) ואחר כך לגובה (השורה הרביעית מלמטה).'}
    ];
    var data=shuffle(options.slice());
    var cont=document.getElementById('optsM');
    var fbEl=document.getElementById('fbM');
    var found=0, done=false;
    data.forEach(function(o,i){
      var btn=document.createElement('button');
      btn.className='opt';
      btn.innerHTML='<span class="tag">'+LETTERS[i]+'</span><span>'+o.text+'</span>';
      btn.addEventListener('click',function(){
        if(done||btn.disabled) return;
        btn.disabled=true;
        if(o.correct){
          found++;
          playCorrect();
          btn.classList.add('correct');
          if(found===2){
            done=true;
            data.forEach(function(q){ q.el.disabled=true; if(!q.correct) q.el.classList.add('dim'); });
            fbEl.className='fb ok show';
            fbEl.innerHTML=o.fb+'<br><br><strong>מצאתם את שתי הדרכים הנכונות!</strong> שתיהן שקולות, ובשתיהן המחשב מקבל כתובת מדויקת משני מספרים נפרדים.';
            setTimeout(function(){ revealCard('q1card'); },900);
          }else{
            fbEl.className='fb ok show';
            fbEl.innerHTML=o.fb+'<br><br><strong>יפה! נסו למצוא תשובה נכונה נוספת.</strong>';
          }
        }else{
          playWrong();
          btn.classList.add('wrong');
          fbEl.className='fb no show';
          fbEl.innerHTML=o.fb+' נסו שוב.';
        }
      });
      o.el=btn;
      cont.appendChild(btn);
    });
  })();

  // Question 2 (was Question 1)
  buildQuestion({
    container:document.getElementById('opts1'),
    fbEl:document.getElementById('fb1'),
    options:[
      {text:'כיוון אחד', correct:false, fb:'בכיוון אחד הסמן נע רק על קו ישר אחד. האם זה מספיק כדי להגיע לריבוע שנמצא גם הצידה וגם כלפי מעלה? חשבו ונסו שוב.'},
      {text:'שני כיוונים', correct:true,  fb:'בדיוק. הריבוע התקול נמצא גם הצידה וגם כלפי מעלה מהפינה, ולכן צריך שני כיוונים: אופקי ואנכי. שני הכיוונים האלה הם הבסיס לשני המספרים שמתארים מיקום.'},
      {text:'שלושה כיוונים', correct:false, fb:'ייתכן שספרתם גם תיקון או חזרה לאחור באמצע הדרך. חשבו מהו המספר המינימלי של כיוונים שבלעדיהם אי אפשר להגיע לריבוע, ונסו שוב.'},
      {text:'ארבעה כיוונים', correct:false, fb:'אולי ספרתם את כל הלחיצות שביצעתם בפועל, כולל תיקונים. השאלה היא על המינימום ההכרחי. חשבו מהם הכיוונים שבלעדיהם אי אפשר להגיע, ונסו שוב.'}
    ],
    onCorrect:function(){
      document.getElementById('bridge').classList.add('show');
      setTimeout(function(){ document.getElementById('bridge').scrollIntoView({behavior:'smooth',block:'center'}); },120);
    }
  });

  // ============= BRIDGE -> STAGE B =============
  document.getElementById('toStageB').addEventListener('click',function(){
    this.disabled=true;
    // morph: fade cells out, dots in, then crossfade to axes
    buildMorphDots();
    cellsG.style.transition='opacity .55s ease'; cellsG.style.opacity='0.12';
    trailG.style.transition='opacity .55s ease'; trailG.style.opacity='0';
    cursorG.style.transition='opacity .4s ease, transform .28s ease'; cursorG.style.opacity='0';
    morphG.style.transition='opacity .55s ease'; morphG.style.opacity='1';
    document.getElementById('pill-a').classList.remove('on');
    document.getElementById('pill-b').classList.add('on');
    setTimeout(function(){
      buildAxes();
      var stageB=document.getElementById('stageB');
      stageB.classList.add('show');
      // hide board card softly
      document.getElementById('stageA').style.transition='opacity .5s ease';
      document.getElementById('stageA').style.opacity='0.5';
      setTimeout(function(){ revealCard('q2card'); document.getElementById('stageB').scrollIntoView({behavior:'smooth',block:'start'}); },200);
    },620);
  });

  function buildMorphDots(){
    morphG.innerHTML='';
    for(var row=1;row<=SIZE;row++){
      for(var col=1;col<=SIZE;col++){
        var p=px(col,row);
        var c=document.createElementNS('http://www.w3.org/2000/svg','circle');
        c.setAttribute('cx',p.x); c.setAttribute('cy',p.y);
        c.setAttribute('r','3'); c.setAttribute('fill','var(--frame)');
        morphG.appendChild(c);
      }
    }
  }

  // ============= AXES (STAGE B) =============
  function buildAxes(){
    var svg=document.getElementById('axes');
    var W=452, H=452;
    var ox=46, oy=H-46;        // origin in svg coords
    var unit=44;               // px per tick
    var maxN=8;
    function AX(n){ return ox + n*unit; }
    function AY(n){ return oy - n*unit; }
    var ns='http://www.w3.org/2000/svg';
    function el(t,a){ var e=document.createElementNS(ns,t); for(var k in a) e.setAttribute(k,a[k]); return e; }
    svg.innerHTML='';

    // background
    svg.appendChild(el('rect',{x:0,y:0,width:W,height:H,rx:10,fill:'#fffdf7'}));

    // grid lines + intersection dots
    var grid=el('g',{});
    for(var n=0;n<=maxN;n++){
      grid.appendChild(el('line',{x1:AX(n),y1:AY(0),x2:AX(n),y2:AY(maxN),stroke:'#eadfca','stroke-width':1}));
      grid.appendChild(el('line',{x1:AX(0),y1:AY(n),x2:AX(maxN),y2:AY(n),stroke:'#eadfca','stroke-width':1}));
    }
    svg.appendChild(grid);

    var dots=el('g',{opacity:0});
    for(var i=0;i<=maxN;i++){ for(var j=0;j<=maxN;j++){
      dots.appendChild(el('circle',{cx:AX(i),cy:AY(j),r:2.2,fill:'#d8c39c'}));
    }}
    svg.appendChild(dots);

    // axes lines (drawn in)
    var axX=el('line',{x1:AX(0),y1:AY(0),x2:AX(maxN)+14,y2:AY(0),stroke:'var(--frame)','stroke-width':3,'stroke-linecap':'round'});
    var axY=el('line',{x1:AX(0),y1:AY(0),x2:AX(0),y2:AY(maxN)-14,stroke:'var(--frame)','stroke-width':3,'stroke-linecap':'round'});
    [axX,axY].forEach(function(l){
      l.setAttribute('stroke-dasharray',380); l.setAttribute('stroke-dashoffset',380);
      l.style.transition='stroke-dashoffset .7s ease';
    });
    svg.appendChild(axX); svg.appendChild(axY);

    // arrow heads
    svg.appendChild(el('polygon',{points:(AX(maxN)+14)+','+AY(0)+' '+(AX(maxN)+6)+','+(AY(0)-5)+' '+(AX(maxN)+6)+','+(AY(0)+5),fill:'var(--frame)'}));
    svg.appendChild(el('polygon',{points:AX(0)+','+(AY(maxN)-14)+' '+(AX(0)-5)+','+(AY(maxN)-6)+' '+(AX(0)+5)+','+(AY(maxN)-6),fill:'var(--frame)'}));

    // tick numbers
    function txt(x,y,s,anchor,size,weight,fill){
      var t=el('text',{x:x,y:y,'text-anchor':anchor||'middle','font-family':"Assistant, sans-serif",'font-size':size||13,'font-weight':weight||600,fill:fill||'#6b5a47'});
      t.textContent=s; return t;
    }
    for(var k=1;k<=maxN;k++){
      svg.appendChild(el('line',{x1:AX(k),y1:AY(0)-4,x2:AX(k),y2:AY(0)+4,stroke:'var(--frame)','stroke-width':2}));
      svg.appendChild(txt(AX(k),AY(0)+18,String(k)));
      svg.appendChild(el('line',{x1:AX(0)-4,y1:AY(k),x2:AX(0)+4,y2:AY(k),stroke:'var(--frame)','stroke-width':2}));
      svg.appendChild(txt(AX(0)-12,AY(k)+4,String(k),'middle'));
    }
    // origin 0
    svg.appendChild(txt(AX(0)-12,AY(0)+18,'0','middle'));
    // axis labels
    svg.appendChild(txt(AX(maxN)+18,AY(0)+22,'x','start',16,800,'var(--frame)'));
    svg.appendChild(txt(AX(0)-22,AY(maxN)-12,'y','middle',16,800,'var(--frame)'));

    // the fly point (no helper lines - students read the position themselves)
    var fx=3, fy=4;
    var flyG=el('g',{opacity:0});
    flyG.appendChild(el('circle',{cx:AX(fx),cy:AY(fy),r:5.5,fill:'#3a2e22'}));           // the precise point
    flyG.appendChild(el('circle',{cx:AX(fx),cy:AY(fy),r:11,fill:'none',stroke:'#3a2e22','stroke-width':1.5,opacity:0.35}));
    var fly=txt(AX(fx),AY(fy)-12,'🪰','middle',22,400,'#000'); flyG.appendChild(fly);
    svg.appendChild(flyG);

    // animate in
    requestAnimationFrame(function(){
      axX.setAttribute('stroke-dashoffset',0);
      axY.setAttribute('stroke-dashoffset',0);
      dots.style.transition='opacity .6s ease .25s'; dots.style.opacity='1';
      setTimeout(function(){
        flyG.style.transition='opacity .5s ease'; flyG.style.opacity='1';
      },650);
    });
  }

  // Question 2
  buildQuestion({
    container:document.getElementById('opts2'),
    fbEl:document.getElementById('fb2'),
    options:[
      {text:L('(3,4)'), correct:true,  fb:'בדיוק. הזבוב נמצא על השנתה 3 בציר האופקי ועל השנתה 4 בציר האנכי. כותבים תחילה את ערך הציר האופקי ('+L('x')+') ולאחריו את ערך הציר האנכי ('+L('y')+'), ולכן הקואורדינטות של הנקודה הן '+L('(3,4)')+'.'},
      {text:L('(4,3)'), correct:false, fb:'המספר הראשון שכותבים הוא תמיד הערך על הציר האופקי ('+L('x')+'), והמספר השני הוא הערך על הציר האנכי ('+L('y')+'). בדקו לפי זה את הסדר, ונסו שוב.'},
      {text:L('(2,3)'), correct:false, fb:'בדקו מאיזו שנתה התחלתם לספור על כל ציר. מהיכן מתחילה הספירה? ספרו שוב את השנתות ונסו שוב.'},
      {text:L('7'), correct:false, fb:'מספר אחד אומר רק כמה, אבל לא לאיזה כיוון. חשבו כמה ערכים צריך כדי לתאר נקודה אחת במישור, ונסו שוב.'}
    ],
    onCorrect:function(){
      var w=document.getElementById('discWrap'); w.classList.add('show');
      setTimeout(function(){ w.scrollIntoView({behavior:'smooth',block:'center'}); },120);
    }
  });

  // ============= DISCOVERY CARD: download as image =============
  document.getElementById('dlBtn').addEventListener('click',function(){
    drawCardImage();
  });

  function drawCardImage(){
    var dpr=Math.max(2, window.devicePixelRatio||1);
    var W=920, H=640;
    var cv=document.createElement('canvas');
    cv.width=W*dpr; cv.height=H*dpr;
    var ctx=cv.getContext('2d'); ctx.scale(dpr,dpr);
    ctx.direction='rtl'; ctx.textAlign='right';

    // background
    var g=ctx.createLinearGradient(0,0,W,H);
    g.addColorStop(0,'#fffaf0'); g.addColorStop(1,'#fff3df');
    roundRect(ctx,8,8,W-16,H-16,24); ctx.fillStyle=g; ctx.fill();
    ctx.lineWidth=3; ctx.strokeStyle='#e6cfa3'; ctx.stroke();

    var right=W-56;
    // title
    ctx.fillStyle='#3a2e22';
    ctx.font='800 38px Assistant, sans-serif';
    ctx.fillText('🎉  גיליתם:', right, 84);

    var lines=[
      ['זוג המספרים שמתאר מיקום מדויק של נקודה','נקרא הקואורדינטות שלה.'],
      ['המספר הראשון בנקודה הוא תמיד הערך על ציר x,','והמספר השני הוא תמיד הערך על ציר y.','לכן הסדר קובע: (3,4) אינו (4,3).'],
      ['שימו לב: בשונה מלוח המשבצות בשחמט, שבו כל','משבצת היא תא שתופס שטח, במערכת צירים','הסימון (x,y) מתאר נקודה מדויקת אחת','על מפגש השנתות.']
    ];
    var y=150;
    ctx.font='600 24px Assistant, sans-serif';
    lines.forEach(function(block,idx){
      // number bullet
      var by=y-6;
      ctx.beginPath(); ctx.fillStyle='#2f6f4f';
      ctx.arc(right-6, by-8, 18, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle='#fff'; ctx.font='800 20px Assistant, sans-serif';
      ctx.textAlign='center';
      ctx.fillText(String(idx+1), right-6, by-1);
      ctx.textAlign='right';
      ctx.fillStyle='#3f3324'; ctx.font='600 24px Assistant, sans-serif';
      var lineRight=right-42;
      block.forEach(function(ln){
        ln = ln.replace('(3,4)','⁦(3,4)⁩').replace('(4,3)','⁦(4,3)⁩')
               .replace('(x,y)','⁦(x,y)⁩')
               .replace('ציר x','ציר ⁦x⁩').replace('ציר y','ציר ⁦y⁩');
        ctx.fillText(ln, lineRight, y);
        y+=34;
      });
      y+=18;
    });

    // footer
    ctx.fillStyle='#8a7657'; ctx.font='600 17px Assistant, sans-serif';
    ctx.fillText('לומדת דקארט · מהריבוע התקול אל מערכת הצירים', right, H-58);
    ctx.font='600 15px Assistant, sans-serif';
    ctx.fillText('פותחה על ידי נופר גרגרוד עבור תוכנית ישראל ריאלית · יולי 2026', right, H-32);

    var url=cv.toDataURL('image/png');
    var a=document.createElement('a');
    a.href=url; a.download='כרטיס_גילוי_דקארט.png';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }
  
  function roundRect(ctx,x,y,w,h,r){
    ctx.beginPath();
    ctx.moveTo(x+r,y);
    ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r);
    ctx.arcTo(x,y,x+w,y,r);
    ctx.closePath();
  }

})();
