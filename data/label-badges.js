// Find groups of solid badges with reversed digits above a printed caption.
// Keep their coordinates separate from ruled tables and neighbouring package text.
(function () {
  'use strict';
  function canvas(w,h) {
    var c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(w)); c.height=Math.max(1,Math.round(h)); return c;
  }
  function locate(image) {
    var scale=Math.min(1,1280/Math.max(image.width,image.height));
    var cv=canvas(image.width*scale,image.height*scale), w=cv.width, h=cv.height;
    var ctx=cv.getContext('2d',{willReadFrequently:true}); ctx.drawImage(image,0,0,w,h);
    var d=ctx.getImageData(0,0,w,h).data, pixels=w*h;
    var mask=new Uint8Array(pixels), queue=new Uint32Array(pixels), boxes=[];
    for (var i=0;i<pixels;i++) mask[i]=Math.min(d[4*i],d[4*i+1],d[4*i+2])<132?1:0;
    for (var start=0;start<pixels;start++) {
      if(!mask[start]) continue;
      var l=w,r=0,t=h,b=0,tail=1;
      queue[0]=start; mask[start]=0;
      for(var a=0;a<tail;a++) {
        var p=queue[a], x=p%w, y=(p/w)|0;
        if(x<l) l=x; if(x>r) r=x; if(y<t) t=y; if(y>b) b=y;
        if(x && mask[p-1]) {queue[tail++]=p-1;mask[p-1]=0;}
        if(x<w-1 && mask[p+1]) {queue[tail++]=p+1;mask[p+1]=0;}
        if(y && mask[p-w]) {queue[tail++]=p-w;mask[p-w]=0;}
        if(y<h-1 && mask[p+w]) {queue[tail++]=p+w;mask[p+w]=0;}
      }
      var bw=r-l+1,bh=b-t+1,fill=tail/(bw*bh);
      if(bw<22 || bh<26 || bw>bh*1.6 || bw<bh*.54 || fill<.39 || fill>.87) continue;
      boxes.push({x:(l+bw/2)/scale,y:(t+bh/2)/scale,w:bw/scale,h:bh/scale,fill:fill});
    }
    function near(u,v) {
      return Math.abs(u.w-v.w)<u.w*.22 && Math.abs(u.h-v.h)<u.h*.2 && Math.abs(u.fill-v.fill)<.21;
    }
    var best=null;
    if(boxes.length>160) return null;
    boxes.forEach(function (u) {
      var matches=boxes.filter(function(v){return near(u,v);});
      function next(cell,down) {
        return matches.find(function(v) {
          var dx=(v.x-cell.x)/u.w,dy=(v.y-cell.y)/u.h;
          return down ? dy>.83 && dy<1.53 && Math.abs(dx)<.3 : dx>.84 && dx<1.55 && Math.abs(dy)<.24;
        });
      }
      var v=next(u,false), a=next(u,true), b=a && next(a,false);
      if(!v || !b || b!==next(v,true)) return;
      var cells=[u,v,a,b];
      var size=cells.reduce(function(s,c){return s+c.w*c.h;},0);
      if(!best || size>best.size) best={cells:cells,size:size,slope:(v.y-u.y+b.y-a.y)/(v.x-u.x+b.x-a.x)};
    });
    return best;
  }
  function cut(image,x,y,w,h,angle,sx,sy,threshold,invert) {
    var c=canvas(w*sx,h*sy), ctx=c.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
    ctx.scale(sx,sy);ctx.translate(w/2,h/2);ctx.rotate(-angle);ctx.drawImage(image,-x,-y);
    if(threshold){
      var data=ctx.getImageData(0,0,c.width,c.height),p=data.data;
      for(var i=0;i<p.length;i+=4) {
        var ink=Math.min(p[i],p[i+1],p[i+2]);
        p[i]=p[i+1]=p[i+2]=128+4*(invert?-1:1)*(ink-threshold);
      }
      ctx.putImageData(data,0,0);
    }
    return c;
  }
  function tiles(image,g,labels,level,straight) {
    var parts=g.cells.map(function(c) {
      var dx=labels ? .71 : .90, dy=labels ? .19 : .415, y=labels ? .196 : -.166;
      var scale=180/c.w;
      return cut(image,c.x,c.y+c.h*y,c.w*dx,c.h*dy,straight?0:g.slope,scale,labels?scale*1.48:scale,level,!labels);
    });
    var gap=32, pitch=gap+Math.max.apply(null,parts.map(function(c){return c.height;}));
    var cv=canvas(2*gap+Math.max.apply(null,parts.map(function(c){return c.width;})),gap+parts.length*pitch);
    var ctx=cv.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);
    parts.forEach(function(c,i){ctx.drawImage(c,Math.round((cv.width-c.width)/2),gap+i*pitch);});
    cv.pitch=pitch;return cv;
  }
  function padded(cv) {
    var out=canvas(cv.width+48,cv.height+48),ctx=out.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(cv,24,24);return out;
  }
  function heading(img,g,level) {
    var a=g.cells[0], b=g.cells[1],s=215/a.h;
    return padded(cut(img,(a.x+b.x)/2-a.h*.05,(a.y+b.y)/2-a.h*.795,2.2*a.w,a.h*.56,g.slope,s,s,level,false));
  }
  function footer(img,g) {
    var a=g.cells[2],b=g.cells[3],w=(a.w+b.w)/2,h=(a.h+b.h)/2;
    var x=(a.x+b.x)/2,y=(a.y+b.y)/2,step=80/h;
    var area=cut(img,x,y+h*2.7,w*4,h*4,g.slope,step,step,119,false);
    var d=area.getContext('2d').getImageData(0,0,area.width,area.height).data;
    var runs=[],start=-1,last=-1,score=0;
    for(var j=0;j<=area.height;j++) {
      var sum=0;
      for(var i=0;i<area.width;i++) if(d[(j*area.width+i)*4]<125) sum++;
      if(sum>area.width*.108) { if(start<0) start=j; last=j;score+=sum; }
      if(start>=0 && (j-last>3 || j===area.height)) {
        if(last-start>=15 && last-start<59) runs.push({y:(last+start)/2, height:last-start,score:score});
        start=-1;score=0;
      }
    }
    return runs.sort(function(a,b){return b.score-a.score;}).slice(0,3).map(function(r) {
      var offset=(r.y-area.height/2)/step;
      return {x:x-offset*g.slope+w*.24,y:y+h*2.7+offset+h*.09,w:w*3.66,h:Math.min(h*.60,(r.height+10)/step)};
    });
  }
  function net(img,r,level,angle) {
    var s=630/r.w;
    return padded(cut(img,r.x,r.y,r.w,r.h,angle,s,s,level,false));
  }


  var letters='АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ. ';
  function caption(s) {
    var word=s.toUpperCase().replace(/[\s.]/g,'');
    if (/^(К?КАЛ|KCAL)$/.test(word)) return 'k';
    if (/^([БВ]ЕЛКИ?|БЕЛОК|PROTEIN)$/.test(word)) return 'p';
    if (/^(ЖИРЫ?|FAT)$/.test(word)) return 'f';
    if (/^(УГЛЕВ(?:ОДЫ)?|CARBS?)$/.test(word)) return 'c';
    return '';
  }
  function weight(text) {
    var m=text.toLowerCase().match(/(?:нетто|net(?:\s+wt)?)[\s:.;-]*(\d{1,4}(?:[.,]\d+)?)\s*(мл|ml|г|g)(?![a-zа-я0-9])/);
    if(!m) return null;
    var n=Number(m[1].replace(',','.'));
    return n>0 && n<=5000 ? {amount:n,ml:/мл|ml/.test(m[2])} : null;
  }
  function readTiles(data,pitch,label) {
    // Match by position even if OCR skips a row. Never shift a missing value to a neighbour.
    var rows=['','','',''];
    data.words.slice().sort(function(a,b){return a.bbox.x0-b.bbox.x0;}).forEach(function(word){
      var rect=word.bbox, index=Math.floor(((rect.y0+rect.y1)/2-32)/pitch);
      if(index<0 || index>3) return;
      rows[index]+=(rows[index] && !label?' ':'')+word.text.trim();
    });
    return rows.map(function(s){
      if(label) return caption(s);
      return /^(?:0|[1-9]\d{0,3})(?:[.,]\d{1,3})?$/.test(s)?Number(s.replace(',','.')):null;
    });
  }
  function resolve(labels,values,netWeight) {
    var fields={}, ambiguous={};
    for(var i=0;i<4;i++) {
      var keys=labels.map(function(row){return row[i];}).filter(Boolean);
      var key=keys[0];
      if(!key || keys.some(function(k){return k!==key;})) continue;
      if(fields[key]) ambiguous[key]=true;
      var nums=values.map(function(row){return row[i];}).filter(function(n){return n!==null;});
      var n=nums[0];
      if(!nums.length || nums.some(function(v){return v!==n;})) continue;
      fields[key]={v:n,conf:nums.length>1 && keys.length>1 ? .9 : .65};
    }
    Object.keys(ambiguous).forEach(function(k){delete fields[k];});
    if(Object.keys(fields).length<3) return null;
    var mass=netWeight?netWeight.amount:0;
    var grams=['p','f','c'].reduce(function(n,k){return n+(fields[k]?fields[k].v:0);},0);
    if(mass && (grams>mass*1.03 || (fields.k && fields.k.v>mass*9))) mass=0;
    if(fields.k) {
      // Even if a label is unreadable, a lost decimal may already exceed the
      // printed energy. Test only that bound until all fields are present.
      var implied=4*grams+5*(fields.f?fields.f.v:0), tolerance=Math.max(10,fields.k.v*.22);
      if(implied-fields.k.v>tolerance) return null;
      if(fields.p && fields.f && fields.c && fields.k.v-implied>tolerance) return null;
    }
    return {f:fields,pack:true,basis:'serv',columnBasis:'serv',basisKnown:true,
      ml:!!(netWeight && netWeight.ml),servG:mass,notes:[]};
  }
  async function scan(image,grid,worker,active) {
    var source=image, layout=grid;
    // A tilted bounding box includes extra margins around the digits.
    // Re-detect on a level patch before segmenting small individual glyphs.
    if(Math.abs(grid.slope)>.085) {
      var u=grid.cells[0],v=grid.cells[3];
      var shrink=Math.min(1,1400/(u.h*10));
      var patch=cut(image,(u.x+v.x)/2,(u.y+v.y)/2,u.w*6,u.h*10,grid.slope,shrink,shrink);
      var flat=locate(patch);
      if(flat && Math.abs(flat.slope)<.06) { image=patch; grid=flat; }
    }
    var header,labels=[],values=[],size=null;
    async function read(cv,mode,list) {
      if(!active()) throw new Error('cancelled');
      await worker.setParameters({tessedit_pageseg_mode:mode,tessedit_char_whitelist:list||'',user_defined_dpi:'300'});
      if(!active()) throw new Error('cancelled');
      return (await worker.recognize(cv)).data;
    }
    for(var level of [128,99]) {
      header=(await read(heading(image,grid,level),'6')).text.toUpperCase();
      if(/(?:НА|HA|НA|HА)\s*(?:1\s*)?(?:УПАКОВКУ|БУТЫЛКУ)|PER\s+(?:BOTTLE|PACK)/.test(header)) break;
      header='';
    }
    if(!header) return null;
    for(var straight of [false,true]) {
      var tile=tiles(image,grid,true,108,straight);
      labels.push(readTiles(await read(tile,'6',letters),tile.pitch,true));
      tile=tiles(image,grid,false,straight?122:134,straight);
      values.push(readTiles(await read(tile,'6','0123456789.,'),tile.pitch,false));
    }
    // Faint print can disappear when one colour channel is clipped.
    for(var threshold of [86,95]) {
      if(labels[0].every(function(_,i){return labels.some(function(row){return row[i];});})) break;
      tile=tiles(image,grid,true,threshold,false);
      labels.push(readTiles(await read(tile,'6',letters),tile.pitch,true));
    }
    if(!resolve(labels,values,null)) return null;
    var candidates=footer(source,layout), evidence=null;
    for(var rect of candidates) {
      var angle=layout.slope-.043;
      var text=(await read(net(source,rect,110,angle),'7')).text;
      size=weight(text);
      if(!size && /етто|net|\d{2}/i.test(text)) {
        // The beginning of the line may be clipped as the bottle curves away.
        var wide={x:rect.x-.08*rect.w,y:rect.y,w:rect.w*1.16,h:rect.h*1.08};
        size=weight((await read(net(source,wide,115,angle),'7')).text);
      }
      if(size) {
        var zoom=500/rect.w;
        evidence=cut(source,rect.x,rect.y,rect.w*1.14,rect.h*1.3,angle,zoom,zoom);
        break;
      }
    }
    var result=resolve(labels,values,size), a=grid.cells[0], b=grid.cells[3];
    var left=Math.max(0,a.x-a.w*.78),right=Math.min(image.width,b.x+b.w*.76);
    var top=Math.max(0,a.y-a.h*1.2),bottom=Math.min(image.height,b.y+b.h*.7);
    var ratio=Math.min(2,900/(bottom-top));
    var preview=cut(image,(left+right)/2,(top+bottom)/2,right-left,bottom-top,0,ratio,ratio);
    return {result:result,preview:preview,weight:result.servG?evidence:null};
  }
  window.TappLabelBadges={locate:locate,scan:scan};
})();
