/* Site Switch Engine v1.0.0 candidate.
 * Auth, routes, cover UI and refresh belong to the host adapter. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SiteSwitchEngine=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function create(options){
    var track=options.track, sites=options.sites.slice(), doc=track.ownerDocument;
    if(sites.length<3||new Set(sites).size!==sites.length)throw Error('SiteSwitchEngine requires at least three unique sites');
    var frames=new Array(sites.length),slots=sites.map(function(key){
      var s=doc.createElement('div');s.className='slot';s.dataset.site=key;track.appendChild(s);return s;
    });
    function valid(i){return Number.isInteger(i)&&i>=0&&i<sites.length;}
    function frame(i){return valid(i)?frames[i]||null:null;}
    function ensure(i){
      if(!valid(i))return null;if(frames[i])return frames[i];
      var f=options.makeFrame(i,slots[i]);if(!f)return null;
      frames[i]=f;slots[i].appendChild(f);return f;
    }
    function adjacent(i,offset){return(i+offset+sites.length)%sites.length;}
    function missingNeighbors(i){return Array.from({length:sites.length-1},function(_,n){return adjacent(i,n+1);}).filter(function(n){return !frame(n);});}
    function layout(i,visible){
      if(!valid(i))return false;
      slots.forEach(function(s,n){
        var pos=(n-i+sites.length)%sites.length;
        s.style.order=pos===0?1:pos===sites.length-1?0:pos+1;
        if(visible)visible(n,n===i);
      });
      track.scrollLeft=track.clientWidth;return true;
    }
    return{slots:slots,frame:frame,ensure:ensure,adjacent:adjacent,missingNeighbors:missingNeighbors,layout:layout};
  }
  // Both pointer and native touch scroll settle through one authorized selector.
  function navigation(options){
    var track=options.track,win=track.ownerDocument.defaultView,life=options.lifecycle,lastWidth=track.clientWidth,timer=null;
    function settled(){
      if(!options.canNavigate()||!track.clientWidth)return false;
      var index=Math.round(track.scrollLeft/track.clientWidth);
      if(index!==0&&index!==2)return false;
      return options.select(life.adjacent(options.current(),index===2?1:-1),false);
    }
    if('onscrollend' in win)track.addEventListener('scrollend',settled);
    else track.addEventListener('scroll',function(){clearTimeout(timer);timer=setTimeout(settled,150);},{passive:true});
    win.addEventListener('resize',function(){
      var width=track.clientWidth;if(width&&width!==lastWidth){lastWidth=width;track.scrollLeft=width;}
    });
    function request(offset){
      if(!options.canNavigate()||(offset!==-1&&offset!==1))return false;
      var target=life.adjacent(options.current(),offset);
      if(win.matchMedia('(prefers-reduced-motion: reduce)').matches||!track.scrollTo)return options.select(target,false);
      track.scrollTo({left:track.clientWidth*(offset<0?0:2),behavior:'smooth'});return true;
    }
    return{settled:settled,request:request};
  }
  // The desktop input adapter lives in the retained shell, not its child frames.
  function desktop(options){
    var doc=options.document,win=doc.defaultView,query=win.matchMedia('(hover: hover) and (pointer: fine)');
    var left,right,watched=new WeakSet();
    function allowed(){return query.matches&&options.canSelect();}
    function show(b,on){
      if(!b)return;b.style.opacity=on?'.75':'0';b.style.pointerEvents=on?'auto':'none';
      b.style.transform='translate('+(on?'0':b.dataset.side==='left'?'-100%':'100%')+',-50%)';b.tabIndex=on?0:-1;
    }
    function hide(){show(left,false);show(right,false);}
    function act(offset){if(!allowed())return false;hide();return options.request(offset);}
    function make(side,offset){
      var b=doc.createElement('button');b.type='button';b.dataset.side=side;b.className='site-switch-edge clc-edge-arrow';b.textContent=side==='left'?'‹':'›';
      b.style.cssText='position:fixed;top:50%;'+side+':0;z-index:2147482000;width:40px;height:72px;border:0;padding:0;'+
        'border-radius:'+(side==='left'?'0 14px 14px 0':'14px 0 0 14px')+';background:rgba(15,23,42,.35);color:#fff;font:400 34px/1 Arial,sans-serif;cursor:pointer;transition:opacity .2s,transform .2s ease-out;background .15s;';
      b.addEventListener('mouseenter',function(){b.style.background='rgba(15,23,42,.6)';});
      b.addEventListener('mouseleave',function(){b.style.background='rgba(15,23,42,.35)';});
      b.addEventListener('click',function(){act(offset);});doc.body.appendChild(b);show(b,false);return b;
    }
    left=make('left',-1);right=make('right',1);
    function refresh(){if(!allowed())hide();}
    function label(){[-1,1].forEach(function(offset){var b=offset<0?left:right,name=options.label(offset);b.title=name;b.setAttribute('aria-label','切換到 '+name);});}
    function watch(d,active){
      if(!d||watched.has(d))return;watched.add(d);
      d.addEventListener('mousemove',function(e){
        if(!active())return;if(!allowed())return hide();
        label();show(left,e.clientX<=72);show(right,e.clientX>=win.innerWidth-72);
      },{passive:true});
      d.addEventListener('keydown',function(e){
        if(!active()||!allowed()||!['ArrowLeft','ArrowRight'].includes(e.key)||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.isComposing)return;
        var t=e.target;if(t&&t.closest&&t.closest('input,textarea,select,[contenteditable],[role="slider"],[role="tablist"],[role="listbox"],[role="menu"]'))return;
        e.preventDefault();act(e.key==='ArrowLeft'?-1:1);
      });
    }
    watch(doc,function(){return true;});doc.documentElement.addEventListener('mouseleave',hide);win.addEventListener('blur',hide);
    if(query.addEventListener)query.addEventListener('change',refresh);
    return{watch:watch,hide:hide,refresh:refresh};
  }
  return{version:'1.0.0-candidate',create:create,navigation:navigation,desktop:desktop};
});
