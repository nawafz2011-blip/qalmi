function QALAMI(){
var W=window,D=document;
if(W.__qlm){W.__qlm.toggle();return}
function keyOf(){return 'qalami:'+location.host+location.pathname+location.search}
var KEY=keyOf(),dpr=1,NS='http://www.w3.org/2000/svg';
function h(t,c,p){var e=D.createElement(t);if(c)e.className=c;if(p)p.appendChild(e);return e}
function ic(d,p){var s=D.createElementNS(NS,'svg');s.setAttribute('viewBox','0 0 24 24');var q=D.createElementNS(NS,'path');q.setAttribute('d',d);s.appendChild(q);p.appendChild(s);return q}
var host=h('div');
host.style.cssText='all:initial;position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none';
D.documentElement.appendChild(host);
var sh=host.attachShadow({mode:'open'});
var css=':host{all:initial}.cv{position:absolute;left:0;top:0;pointer-events:none;touch-action:none}'+
'.bar{position:absolute;top:50%;left:10px;transform:translateY(-50%);display:flex;flex-direction:column;gap:3px;padding:6px;background:#fff;border-radius:16px;box-shadow:0 6px 24px rgba(0,0,0,.22),0 0 0 1px rgba(0,0,0,.08);pointer-events:auto;max-height:calc(100vh - 20px);overflow-y:auto;touch-action:pan-y;font:14px system-ui,sans-serif;color:#222}'+
'.bar.r{left:auto;right:10px}.bar .grip{height:22px}.bar.h .grip{height:42px;width:22px}.bar.h hr{width:1px;height:auto;margin:6px 2px}.bar.h .quick{flex-direction:row}'+
'button{all:unset;box-sizing:border-box;flex:none;width:44px;height:42px;border-radius:11px;display:grid;place-items:center;cursor:pointer;color:#333;-webkit-tap-highlight-color:transparent}'+
'button:focus-visible{outline:2px solid #1d3fbf}button.on{background:#e3e9ff;color:#1d3fbf}'+
'button.eye{background:#eef1fb;color:#1d3fbf}button.eye.w{background:#1d3fbf;color:#fff}button.danger{background:#e11d48;color:#fff}'+
'svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}'+
'.sw{width:22px;height:22px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.25)}button.sel .sw{box-shadow:0 0 0 2px #fff,0 0 0 4px #1d3fbf}'+
'.dot{background:#333;border-radius:50%}hr{all:unset;display:block;height:1px;background:#e3e6ee;margin:2px 6px}'+
'.toast{position:absolute;top:16px;left:50%;transform:translateX(-50%);background:#14182b;color:#fff;padding:8px 16px;border-radius:999px;font:600 15px system-ui,sans-serif;opacity:0;transition:opacity .2s;pointer-events:none;direction:rtl;white-space:nowrap}.toast.show{opacity:1}';
var K=W.QalamiKit;if(K)css+=K.css;
css+='.quick{display:flex;flex-direction:column;gap:3px}.bubble{all:unset;position:absolute;width:52px;height:52px;border-radius:50%;background:#1d3fbf;color:#fff;display:none;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.3);pointer-events:auto;touch-action:none;cursor:pointer}.bubble.on{display:grid}.bubble svg{width:26px;height:26px}';
try{var ss=new CSSStyleSheet();ss.replaceSync(css);sh.adoptedStyleSheets=[ss]}catch(e){h('style',0,sh).textContent=css}
var base=h('canvas','cv',sh),live=h('canvas','cv',sh),bx=base.getContext('2d'),lx=live.getContext('2d');
var bar=h('div','bar',sh),toast=h('div','toast',sh);
bar.setAttribute('dir','ltr');
var EYE_O='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z',
EYE_C='M3 10c2.5 3.5 5.5 5 9 5s6.5-1.5 9-5M6 13.5l-2 2.5M12 15v3M18 13.5l2 2.5';
var COLORS=['#111111','#1d4ed8','#dc2626','#16a34a','#facc15'],SIZES=[2,4,8];
var prefs=K?K.loadPrefs():{recent:COLORS.slice(0,4),w:{pen:3,hl:18}};
var S={eye:true,tool:'pen',color:prefs.recent[0]||COLORS[0],hlColor:'#facc15',strokes:[],undo:[],redo:[],pen:false,vis:true,cur:null,pid:null,er:null};
function colorOf(){return S.tool==='hl'?S.hlColor:S.color}
function widthOf(){return prefs.w[S.tool==='hl'?'hl':'pen']||3}
function btn(label,d,fn){var b=h('button',0,bar);b.type='button';b.title=label;b.setAttribute('aria-label',label);var p=d?ic(d,b):null;b.addEventListener('click',fn);return{b:b,p:p}}
function sep(){h('hr',0,bar)}
var eyeB=btn('العين: تصفح أو كتابة',EYE_O,function(){setEye(!S.eye,true)});eyeB.b.classList.add('eye');
sep();
var tools={pen:btn('قلم','M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4z',function(){setTool('pen')}),
hl:btn('هايلايتر','M9 14l-4 6h6l1.5-2.5M9 14l3.5 3.5 8.5-8.5-3.5-3.5L9 14z',function(){setTool('hl')}),
eraser:btn('ممحاة','M7 20h13M5.6 15.4l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 19H8.2l-2.6-2.6a1 1 0 0 1 0-1z',function(){setTool('eraser')})};
sep();
var colorB=btn('اللون والسمك',null,function(){if(panel)panel.toggle(bar.classList.contains('r'))}),cdot=h('span','sw',colorB.b);
var quick=h('div','quick',bar);
sep();
btn('تراجع','M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',undo);
btn('إعادة','M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',redo);
var clrT=0,clrB=btn('مسح الكل','M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',function(){
 if(clrT){clearTimeout(clrT);clrT=0;clrB.b.classList.remove('danger');if(S.strokes.length){snap();S.strokes=[];redraw();save()}say('انمسح كل شيء');return}
 clrB.b.classList.add('danger');say('اضغط مرة ثانية عشان تمسح الكل');clrT=setTimeout(function(){clrT=0;clrB.b.classList.remove('danger')},2500)});
var grip=btn('اسحبني لأي مكان','M8 9h.01M12 9h.01M16 9h.01M8 15h.01M12 15h.01M16 15h.01',function(){}).b;
grip.style.cssText='cursor:grab;touch-action:none;color:#8a90a6';grip.classList.add('grip');bar.insertBefore(grip,bar.firstChild);
var dock={side:'left',pos:.5};try{var dk=JSON.parse(localStorage.getItem('qalami:webdock'));if(dk&&dk.side)dock=dk}catch(e){}
function placeBar(){var hz=dock.side==='top'||dock.side==='bottom',st=bar.style;
st.left=st.right=st.top=st.bottom='';st.transform='none';bar.classList.toggle('r',dock.side==='right');bar.classList.toggle('h',hz);
st.flexDirection=hz?'row':'column';st.maxHeight=hz?'none':'calc(100vh - 20px)';st.maxWidth=hz?'calc(100vw - 20px)':'none';
st.overflowX=hz?'auto':'hidden';st.overflowY=hz?'hidden':'auto';st.touchAction=hz?'pan-x':'pan-y';
var r=bar.getBoundingClientRect(),vw=innerWidth,vh=innerHeight;
if(hz){st.left=Math.max(10,Math.min(vw-r.width-10,dock.pos*(vw-r.width)))+'px';if(dock.side==='top')st.top='10px';else{st.top='auto';st.bottom='10px'}}
else{st.top=Math.max(10,Math.min(vh-r.height-10,dock.pos*(vh-r.height)))+'px';if(dock.side==='left')st.left='10px';else{st.left='auto';st.right='10px'}}}
var gd=null;
grip.addEventListener('pointerdown',function(e){e.preventDefault();e.stopPropagation();var r=bar.getBoundingClientRect();gd={dx:e.clientX-r.left,dy:e.clientY-r.top};try{grip.setPointerCapture(e.pointerId)}catch(x){}});
grip.addEventListener('pointermove',function(e){if(!gd)return;var st=bar.style;st.transform='none';st.right=st.bottom='auto';st.left=(e.clientX-gd.dx)+'px';st.top=(e.clientY-gd.dy)+'px'});
grip.addEventListener('pointerup',function(e){if(!gd)return;gd=null;var x=e.clientX,y=e.clientY,vw=innerWidth,vh=innerHeight,d={left:x,right:vw-x,top:y,bottom:vh-y},side='left';
for(var k in d)if(d[k]<d[side])side=k;
dock={side:side,pos:(side==='top'||side==='bottom')?Math.max(0,Math.min(1,(x-100)/Math.max(1,vw-200))):Math.max(0,Math.min(1,(y-100)/Math.max(1,vh-200)))};
try{localStorage.setItem('qalami:webdock',JSON.stringify(dock))}catch(x){}placeBar()});
W.addEventListener('resize',function(){placeBar()});
setTimeout(placeBar,0);
btn('تصغير لدائرة قلم','M5 12h14',function(){collapse(true)});
var bubble=h('button','bubble',sh);bubble.type='button';bubble.setAttribute('aria-label','افتح أدوات قلمي');ic('M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4z',bubble);
bubble.style.left='14px';bubble.style.top='45%';
(function(){var dn=null,moved=false;bubble.addEventListener('pointerdown',function(e){dn=[e.clientX,e.clientY,bubble.offsetLeft,bubble.offsetTop];moved=false;try{bubble.setPointerCapture(e.pointerId)}catch(x){}});
bubble.addEventListener('pointermove',function(e){if(!dn)return;var dx=e.clientX-dn[0],dy=e.clientY-dn[1];if(Math.abs(dx)+Math.abs(dy)>6)moved=true;if(moved){bubble.style.left=Math.max(4,Math.min(W.innerWidth-56,dn[2]+dx))+'px';bubble.style.top=Math.max(4,Math.min(W.innerHeight-56,dn[3]+dy))+'px'}});
bubble.addEventListener('pointerup',function(){if(dn&&!moved)collapse(false);dn=null})})();
function collapse(on){if(panel)panel.close();bar.style.display=on?'none':'';bubble.classList.toggle('on',on);if(on){setEye(true);say('اضغط دائرة القلم عشان ترجع الأدوات')}}
var panel=K?K.panel(sh,{get:function(){return{color:colorOf(),width:widthOf(),tool:S.tool}},
 setColor:function(c){if(S.tool==='hl')S.hlColor=c;else{S.color=c;if(S.tool==='eraser')S.tool='pen'}if(S.eye)setEye(false,true);ui()},
 setWidth:function(w){prefs.w[S.tool==='hl'?'hl':'pen']=w;ui()}}):null;
if(panel)D.addEventListener('pointerdown',function(e){if(panel.isOpen()&&e.composedPath().indexOf(bar)<0&&e.composedPath().indexOf(panel.el)<0){panel.close();e.stopPropagation();e.preventDefault()}},true);
var tt=0;function say(t){toast.textContent=t;toast.classList.add('show');clearTimeout(tt);tt=setTimeout(function(){toast.classList.remove('show')},1300)}
function setEye(open,tell){S.eye=open;live.style.pointerEvents=open?'none':'auto';eyeB.p.setAttribute('d',open?EYE_O:EYE_C);eyeB.b.classList.toggle('w',!open);if(tell)say(open?'وضع التصفح':'وضع الكتابة')}
function setTool(t){S.tool=t;if(S.eye)setEye(false,true);ui()}
function ui(){if(panel)prefs=panel.prefs();for(var k in tools)tools[k].b.classList.toggle('on',S.tool===k);cdot.style.background=colorOf();quick.textContent='';
 prefs.recent.slice(0,4).forEach(function(c){var b=h('button',0,quick);b.type='button';b.setAttribute('aria-label','لون');var d=h('span','sw',b);d.style.background=c;b.classList.toggle('sel',c===colorOf());
  b.addEventListener('click',function(){if(S.tool==='hl')S.hlColor=c;else{S.color=c;if(S.tool==='eraser')S.tool='pen'}if(S.eye)setEye(false,true);ui()})})}
var sc=null;
D.addEventListener('scroll',function(e){var t=e.target;if(t&&t.nodeType===1&&t!==D.body&&t!==D.documentElement&&t.clientHeight>W.innerHeight*0.4)sc=t;req()},true);
function off(){var x=W.scrollX,y=W.scrollY;if(sc&&sc.isConnected){x+=sc.scrollLeft;y+=sc.scrollTop}return[x,y]}
function bb(s){if(!s.b){var p=s.p,a=[1e9,1e9,-1e9,-1e9];for(var i=0;i<p.length;i+=2){if(p[i]<a[0])a[0]=p[i];if(p[i]>a[2])a[2]=p[i];if(p[i+1]<a[1])a[1]=p[i+1];if(p[i+1]>a[3])a[3]=p[i+1]}s.b=a}return s.b}
function draw(c,s,o){var p=s.p;c.save();c.setTransform(dpr,0,0,dpr,-o[0]*dpr,-o[1]*dpr);c.globalAlpha=s.hl?0.38:1;c.strokeStyle=s.c;c.lineWidth=s.w;c.lineCap=s.hl?'butt':'round';c.lineJoin='round';
 if(s.pr&&p.length>4){for(var j=0;j<p.length-2;j+=2){c.lineWidth=s.w*(0.35+1.1*(s.pr[j/2]+s.pr[j/2+1])/2);c.beginPath();c.moveTo(p[j],p[j+1]);c.lineTo(p[j+2],p[j+3]);c.stroke()}c.restore();return}
 c.beginPath();c.moveTo(p[0],p[1]);if(p.length<=4){c.lineTo(p[p.length-2]+0.01,p[p.length-1])}else{for(var i=2;i<p.length-2;i+=2)c.quadraticCurveTo(p[i],p[i+1],(p[i]+p[i+2])/2,(p[i+1]+p[i+3])/2);c.lineTo(p[p.length-2],p[p.length-1])}
 c.stroke();c.restore()}
function redraw(){var o=off(),w=W.innerWidth,hh=W.innerHeight;bx.setTransform(1,0,0,1,0,0);bx.clearRect(0,0,base.width,base.height);
 S.strokes.forEach(function(s){var b=bb(s),m=s.w;if(b[2]+m<o[0]||b[0]-m>o[0]+w||b[3]+m<o[1]||b[1]-m>o[1]+hh)return;draw(bx,s,o)});drawLive()}
function drawLive(){lx.setTransform(1,0,0,1,0,0);lx.clearRect(0,0,live.width,live.height);if(S.cur)draw(lx,S.cur,off())}
var rq=0;function req(){if(!rq)rq=requestAnimationFrame(function(){rq=0;redraw()})}
function resize(){dpr=Math.max(1,W.devicePixelRatio||1);var w=W.innerWidth,hh=W.innerHeight;[base,live].forEach(function(c){c.width=Math.round(w*dpr);c.height=Math.round(hh*dpr);c.style.width=w+'px';c.style.height=hh+'px'});redraw()}
function snap(){S.undo.push(S.strokes.slice());if(S.undo.length>60)S.undo.shift();S.redo=[]}
function undo(){if(!S.undo.length){say('ما فيه شي ترجعه');return}S.redo.push(S.strokes.slice());S.strokes=S.undo.pop();redraw();save()}
function redo(){if(!S.redo.length){say('ما فيه شي تعيده');return}S.undo.push(S.strokes.slice());S.strokes=S.redo.pop();redraw();save()}
function r1(v){return Math.round(v*10)/10}
function segd(px,py,ax,ay,bx2,by){var dx=bx2-ax,dy=by-ay,l=dx*dx+dy*dy,t=l?((px-ax)*dx+(py-ay)*dy)/l:0;t=Math.max(0,Math.min(1,t));var x=ax+t*dx-px,y=ay+t*dy-py;return Math.sqrt(x*x+y*y)}
function hit(s,x,y,r){var b=bb(s),m=r+s.w/2;if(x<b[0]-m||x>b[2]+m||y<b[1]-m||y>b[3]+m)return false;var p=s.p;if(p.length<4)return Math.hypot(p[0]-x,p[1]-y)<m;
 for(var i=0;i<p.length-2;i+=2)if(segd(x,y,p[i],p[i+1],p[i+2],p[i+3])<m)return true;return false}
function eraseAt(x,y){var n=S.strokes.length;S.strokes=S.strokes.filter(function(s){return!hit(s,x,y,12)});if(S.strokes.length!==n){S.er.hit=true;redraw()}}
live.addEventListener('pointerdown',function(e){
 if(e.pointerType==='pen')S.pen=true;
 if((S.pen&&e.pointerType==='touch')||S.pid!==null)return;
 e.preventDefault();try{live.setPointerCapture(e.pointerId)}catch(x){}S.pid=e.pointerId;var o=off(),x=e.clientX+o[0],y=e.clientY+o[1];
 if(S.tool==='eraser'){S.er={before:S.strokes.slice(),hit:false};eraseAt(x,y);return}
 S.cur={c:colorOf(),w:widthOf(),hl:S.tool==='hl',p:[r1(x),r1(y)]};if(!S.cur.hl&&e.pointerType==='pen'&&e.pressure>0)S.cur.pr=[Math.round(e.pressure*100)/100];drawLive()});
live.addEventListener('pointermove',function(e){
 if(e.pointerId!==S.pid)return;e.preventDefault();var o=off(),evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];if(!evs.length)evs=[e];
 evs.forEach(function(v){var x=v.clientX+o[0],y=v.clientY+o[1];if(S.er){eraseAt(x,y);return}var p=S.cur.p,lx2=p[p.length-2],ly=p[p.length-1];if(Math.abs(x-lx2)+Math.abs(y-ly)>0.8){p.push(r1(x),r1(y));if(S.cur.pr)S.cur.pr.push(Math.round((v.pressure||0.5)*100)/100)}});
 if(S.cur)drawLive()});
function end(e){if(e.pointerId!==S.pid)return;S.pid=null;
 if(S.er){if(S.er.hit){S.undo.push(S.er.before);S.redo=[];save()}S.er=null;return}
 if(S.cur){snap();S.strokes.push(S.cur);draw(bx,S.cur,off());S.cur=null;drawLive();save()}}
live.addEventListener('pointerup',end);live.addEventListener('pointercancel',end);
var st=0;function save(){clearTimeout(st);st=setTimeout(saveNow,400)}
function saveNow(){try{if(S.strokes.length)localStorage.setItem(KEY,JSON.stringify(S.strokes.map(function(s){var o={c:s.c,w:s.w,hl:s.hl,p:s.p};if(s.pr)o.pr=s.pr;return o})));else localStorage.removeItem(KEY)}catch(e){}}
function load(){try{var v=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v.filter(function(s){return s&&s.p&&s.p.length>=2}):[]}catch(e){return[]}}
setInterval(function(){var k=keyOf();if(k!==KEY){clearTimeout(st);saveNow();KEY=k;S.strokes=load();S.undo=[];redraw()}},1000);
W.addEventListener('resize',resize);if(W.visualViewport)W.visualViewport.addEventListener('resize',resize);
W.addEventListener('pagehide',saveNow);
var api={toggle:function(){S.vis=!S.vis;host.style.display=S.vis?'':'none';if(S.vis){setEye(true);resize();say('قلمي جاهز')}else saveNow()}};
W.__qlm=api;
S.strokes=load();setEye(true);ui();resize();say('قلمي جاهز');
}
if(!window.__qlm)QALAMI();
