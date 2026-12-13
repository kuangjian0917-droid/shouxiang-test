// 手相图像分析:纯前端Canvas,照片不上传。指标可复现:肤色掩膜定掌框->Sobel边缘->分区线条密度。
(function(g){
function analyzePixels(d,w,h){
  var gray=new Float32Array(w*h),mask=new Uint8Array(w*h),i,x,y;
  for(i=0;i<w*h;i++){var r=d[i*4],gg=d[i*4+1],b=d[i*4+2];
    gray[i]=0.299*r+0.587*gg+0.114*b;
    // 肤色启发式(光照容忍):R>G>B且R-B有差;合成图测试用同口径
    mask[i]=(r>60&&r>gg&&gg>=b&&r-b>18)?1:0;}
  var cnt=0,minx=w,miny=h,maxx=0,maxy=0;
  for(y=0;y<h;y++)for(x=0;x<w;x++)if(mask[y*w+x]){cnt++;if(x<minx)minx=x;if(x>maxx)maxx=x;if(y<miny)miny=y;if(y>maxy)maxy=y;}
  var fallback=false;
  if(cnt<w*h*0.05){fallback=true;minx=Math.floor(w*0.15);maxx=Math.floor(w*0.85);miny=Math.floor(h*0.05);maxy=Math.floor(h*0.95);}
  var pw=maxx-minx+1,ph=maxy-miny+1;
  // Sobel边缘强度
  var edge=new Float32Array(w*h);
  for(y=1;y<h-1;y++)for(x=1;x<w-1;x++){var idx=y*w+x;
    var gx=-gray[idx-w-1]-2*gray[idx-1]-gray[idx+w-1]+gray[idx-w+1]+2*gray[idx+1]+gray[idx+w+1];
    var gy=-gray[idx-w-1]-2*gray[idx-w]-gray[idx-w+1]+gray[idx+w-1]+2*gray[idx+w]+gray[idx+w+1];
    edge[idx]=Math.min(255,Math.sqrt(gx*gx+gy*gy)/4);}
  // 分区(相对掌框):感情线/智慧线/生命线/事业线/太阳线/婚姻线/金星丘/木星丘
  var zones={emotion:[0.05,0.30,0.95,0.42],head:[0.05,0.42,0.90,0.56],life:[0.02,0.40,0.38,0.92],
    fate:[0.42,0.38,0.58,0.95],sun:[0.62,0.38,0.78,0.80],marriage:[0.78,0.30,0.98,0.42],
    venus:[0.02,0.55,0.40,0.95],jupiter:[0.02,0.28,0.30,0.45]};
  var dens={};
  for(var k in zones){var z=zones[k],x0=minx+z[0]*pw,x1=minx+z[2]*pw,y0=miny+z[1]*ph,y1=miny+z[3]*ph,s=0,n=0,strong=0;
    for(y=Math.floor(y0);y<y1;y++)for(x=Math.floor(x0);x<x1;x++){var e=edge[y*w+x];s+=e;n++;if(e>60)strong++;}
    dens[k]={mean:+(s/Math.max(1,n)).toFixed(2),strongRatio:+(strong/Math.max(1,n)).toFixed(4)};}
  // 五指长度:掌框横向5带内掩膜最高点到指根线(掌框32%高)的距离/掌高
  var fingers=[];
  for(var f=0;f<5;f++){var fx0=minx+f*pw/5,fx1=minx+(f+1)*pw/5,top=miny+ph*0.32;
    outer:for(y=miny;y<miny+ph*0.4;y++)for(x=Math.floor(fx0);x<fx1;x++)if(mask[y*w+x]){top=y;break outer;}
    fingers.push(+(((miny+ph*0.32)-top)/ph).toFixed(3));}
  return{fallback:fallback,skinRatio:+(cnt/(w*h)).toFixed(4),
    palm:{x:minx,y:miny,w:pw,h:ph,aspect:+(pw/ph).toFixed(3)},zones:dens,fingers:fingers};
}
// 六维评分:分区线条强度(归一)+自选主线形态,确定性公式
function score(m,sel){
  function norm(v){return Math.max(0,Math.min(1,v/28));} // mean边缘强度28≈强
  var z=m.zones;
  var base={love:norm(z.emotion.mean)*0.6+norm(z.marriage.mean)*0.4,
    career:norm(z.fate.mean)*0.65+norm(z.sun.mean)*0.35,
    wealth:norm(z.fate.mean)*0.4+norm(z.venus.mean)*0.3+norm(z.head.mean)*0.3,
    health:norm(z.life.mean)*0.7+norm(z.venus.mean)*0.3,
    wisdom:norm(z.head.mean)*0.7+norm(z.jupiter.mean)*0.3,
    luck:norm(z.sun.mean)*0.5+norm(z.jupiter.mean)*0.5};
  var adj={long:0.12,mid:0,short:-0.08,curved:0.08,straight:0.03,fork:-0.02,clear:0.1,faint:-0.06,broken:-0.1,none:-0.12};
  function a(k){return adj[sel[k]]||0;}
  base.love+=a('emotion');base.health+=a('life');base.wisdom+=a('head');base.career+=a('fate');
  var out={};for(var k in base)out[k]=Math.round(45+Math.max(0,Math.min(1,base[k]))*50);
  return out;
}
g.Shouxiang={analyzePixels:analyzePixels,score:score};
if(typeof module!=='undefined')module.exports=g.Shouxiang;
})(typeof window!=='undefined'?window:globalThis);
