// 掌纹性格图鉴 · 图像分析(纯前端Canvas,照片不上传)
// 指标可复现:肤色掩膜定掌框 -> Sobel边缘 -> 丘位/线区分区密度 + 指长 + 质量检测。
// 边界:分区密度是"该区域线条多少"的图像指标,不是逐条掌纹的自动识别;细线(婚姻/子女/旅行等)
// 以用户自选形态为主,分区指标为辅。文案为传统文化科普+性格趣味探索。
(function(g){
'use strict';
// 分区定义:相对掌框 [x0,y0,x1,y1],以右手掌心对镜头(拇指在左)为基准;左手自动镜像x。
var MOUNDS={
 jupiter:{name:'木星丘',box:[0.02,0.28,0.28,0.44],note:'食指根下,传统主进取与领导欲'},
 saturn:{name:'土星丘',box:[0.28,0.27,0.48,0.42],note:'中指根下,传统主沉稳与责任感'},
 sunMound:{name:'太阳丘',box:[0.48,0.28,0.68,0.42],note:'无名指根下,传统主表达与审美'},
 mercury:{name:'水星丘',box:[0.68,0.28,0.97,0.44],note:'小指根下,传统主沟通与机变'},
 venus:{name:'金星丘',box:[0.02,0.52,0.36,0.92],note:'拇指根隆起,传统主亲和与精力'},
 moon:{name:'月丘',box:[0.66,0.56,0.97,0.92],note:'掌根外侧,传统主想象与感受力'},
 marsUpper:{name:'上火星丘',box:[0.28,0.42,0.48,0.56],note:'木星丘下,传统主行动与抗压'},
 marsLower:{name:'下火星丘',box:[0.56,0.44,0.82,0.58],note:'水星丘下,传统主坚持与韧性'},
 marsPlain:{name:'火星平原',box:[0.36,0.54,0.68,0.76],note:'掌心中央,传统主协调与包容'}};
var LINES={
 life:{name:'生命线',box:[0.02,0.40,0.38,0.95],note:'绕拇指弧线,传统看精力底盘与生活节奏'},
 head:{name:'智慧线',box:[0.05,0.42,0.92,0.57],note:'掌心中部横线,传统看思维方式'},
 emotion:{name:'感情线',box:[0.05,0.30,0.97,0.43],note:'指根下方横线,传统看表达与亲和方式'},
 fate:{name:'事业线',box:[0.42,0.36,0.58,0.96],note:'掌心竖线(命运线),传统看目标感与专注度'},
 sun:{name:'太阳线',box:[0.60,0.36,0.76,0.82],note:'无名指下竖线(成功线),传统看表达与被看见'},
 marriage:{name:'婚姻线',box:[0.80,0.29,0.98,0.40],note:'小指下短横线,传统看亲密关系态度'},
 health:{name:'健康线',box:[0.52,0.55,0.78,0.95],note:'掌下斜线,传统看作息与自我养护意识'},
 benefactor:{name:'贵人线',box:[0.08,0.48,0.34,0.88],note:'生命线内侧弧线,传统看人缘与互助'},
 children:{name:'子女线',box:[0.80,0.26,0.98,0.34],note:'婚姻线上方细竖线,传统看亲子与传承话题'},
 travel:{name:'旅行线',box:[0.62,0.78,0.97,0.95],note:'掌根外侧斜线,传统看变动与探索欲'},
 intuition:{name:'直觉线',box:[0.55,0.50,0.97,0.92],note:'月丘弧线,传统看感受力与灵感'}};
function mirrorBox(b,hand){return hand==='左手'?[1-b[2],b[1],1-b[0],b[3]]:b;}
function analyzePixels(d,w,h,hand){
 hand=hand||'右手';
 var gray=new Float32Array(w*h),mask=new Uint8Array(w*h),i,x,y;
 var sum=0,sum2=0;
 for(i=0;i<w*h;i++){var r=d[i*4],gg=d[i*4+1],b=d[i*4+2];
  gray[i]=0.299*r+0.587*gg+0.114*b;sum+=gray[i];sum2+=gray[i]*gray[i];
  mask[i]=(r>60&&r>gg&&gg>=b&&r-b>18)?1:0;}
 var mean=sum/(w*h),contrast=Math.sqrt(Math.max(0,sum2/(w*h)-mean*mean));
 var cnt=0,minx=w,miny=h,maxx=0,maxy=0;
 for(y=0;y<h;y++)for(x=0;x<w;x++)if(mask[y*w+x]){cnt++;if(x<minx)minx=x;if(x>maxx)maxx=x;if(y<miny)miny=y;if(y>maxy)maxy=y;}
 var fallback=false;
 if(cnt<w*h*0.05){fallback=true;minx=Math.floor(w*0.15);maxx=Math.floor(w*0.85);miny=Math.floor(h*0.05);maxy=Math.floor(h*0.95);}
 var pw=maxx-minx+1,ph=maxy-miny+1;
 // 指根线:掩膜行宽首次达到掌宽85%的行(掌体起点);分区/掌型以掌体为基准,手指在其上方
 var rootY=miny+Math.floor(ph*0.35);
 for(y=miny;y<maxy;y++){var rowCnt=0;for(x=minx;x<=maxx;x++)if(mask[y*w+x])rowCnt++;
  if(rowCnt>=pw*0.85){rootY=y;break;}}
 if(rootY<=miny+5)rootY=miny+Math.floor(ph*0.35);
 var bodyH=Math.max(10,maxy-rootY+1);
 var edge=new Float32Array(w*h),lapSum=0,lapN=0;
 for(y=1;y<h-1;y++)for(x=1;x<w-1;x++){var idx=y*w+x;
  var gx=-gray[idx-w-1]-2*gray[idx-1]-gray[idx+w-1]+gray[idx-w+1]+2*gray[idx+1]+gray[idx+w+1];
  var gy=-gray[idx-w-1]-2*gray[idx-w]-gray[idx-w+1]+gray[idx+w-1]+2*gray[idx+w]+gray[idx+w+1];
  edge[idx]=Math.min(255,Math.sqrt(gx*gx+gy*gy)/4);
  if(mask[idx]){lapSum+=Math.abs(4*gray[idx]-gray[idx-1]-gray[idx+1]-gray[idx-w]-gray[idx+w]);lapN++;}}
 var sharpness=lapN?lapSum/lapN:0;
 function zoneDensity(box){
  var z=mirrorBox(box,hand);
  var x0=Math.max(0,Math.floor(minx+z[0]*pw)),x1=Math.min(w,Math.ceil(minx+z[2]*pw));
  var y0=Math.max(0,Math.floor(rootY+z[1]*bodyH)),y1=Math.min(h,Math.ceil(rootY+z[3]*bodyH));
  var s=0,n=0,strong=0,skin=0;
  for(y=y0;y<y1;y++)for(x=x0;x<x1;x++){var e=edge[y*w+x];s+=e;n++;if(e>60)strong++;if(mask[y*w+x])skin++;}
  n=Math.max(1,n);
  return{mean:+(s/n).toFixed(2),strongRatio:+(strong/n).toFixed(4),skinRatio:+(skin/n).toFixed(3)};}
 var mounds={},lines={},k;
 for(k in MOUNDS)mounds[k]=Object.assign({name:MOUNDS[k].name,note:MOUNDS[k].note},zoneDensity(MOUNDS[k].box));
 for(k in LINES)lines[k]=Object.assign({name:LINES[k].name,note:LINES[k].note},zoneDensity(LINES[k].box));
 // 五指:掌框横向5带(左手镜像带序,使[0]=拇指侧..[4]=小指侧始终成立)
 var fingers=[],fingerWidth=[];
 for(var f=0;f<5;f++){var band=hand==='左手'?4-f:f;
  var fx0=minx+band*pw/5,fx1=minx+(band+1)*pw/5,top=rootY,wid=0;
  outer:for(y=miny;y<rootY;y++)for(x=Math.floor(fx0);x<fx1;x++)if(mask[y*w+x]){top=y;break outer;}
  fingers.push(+(((rootY-top)/bodyH)).toFixed(3));
  // 指宽:指根线以上中段该带掩膜占比
  var wy=Math.max(miny,Math.floor(rootY-(rootY-miny)*0.4));
  for(x=Math.floor(fx0);x<fx1;x++)if(mask[wy*w+x])wid++;
  fingerWidth.push(+(wid/Math.max(1,fx1-fx0)).toFixed(3));}
 var aspect=+(pw/bodyH).toFixed(3);
 var fingerAvg=+(((fingers[1]+fingers[2]+fingers[3])/3)).toFixed(3);
 // 五行掌型判定:判据透明打分(宽高比/指长/指宽),取最高分
 var elScores={木:0,火:0,土:0,金:0,水:0},reasons=[];
 function add(el,pts,why){elScores[el]+=pts;reasons.push(el+'+'+pts+' '+why);}
 if(aspect>=0.88)add('土',3,'掌体宽高比'+aspect+'≥0.88,掌形宽厚');
 else if(aspect>=0.80)add('金',3,'掌体宽高比'+aspect+'在0.80-0.88,掌形方正');
 else if(aspect>=0.72){add('木',1,'掌体宽高比'+aspect+'在0.72-0.80,掌形适中偏长');add('火',1,'掌形偏长亦合火形');}
 else add('水',2,'掌体宽高比'+aspect+'<0.72,掌形修长柔润');
 if(fingerAvg>=0.42)add('木',3,'中三指均长/掌体高'+fingerAvg+'≥0.42,指长舒展');
 else if(fingerAvg>=0.34)add('火',3,'中三指均长/掌体高'+fingerAvg+'在0.34-0.42,指长明快');
 else if(fingerAvg>=0.26)add('金',2,'中三指均长/掌体高'+fingerAvg+'在0.26-0.34,指直有力');
 else add('土',3,'中三指均长/掌体高'+fingerAvg+'<0.26,指短厚实');
 var widthAvg=(fingerWidth[1]+fingerWidth[2]+fingerWidth[3])/3;
 if(widthAvg>=0.75)add('土',1,'指宽占比'+widthAvg.toFixed(2)+'≥0.75,手指粗壮');
 else if(widthAvg<=0.45&&aspect<0.80)add('水',2,'指宽占比'+widthAvg.toFixed(2)+'≤0.45,手指纤细');
 var element=Object.keys(elScores).sort(function(a,b){return elScores[b]-elScores[a];})[0];
 // 质量检测
 var quality={brightness:+mean.toFixed(1),contrast:+contrast.toFixed(1),sharpness:+sharpness.toFixed(2),
  skinRatio:+(cnt/(w*h)).toFixed(4),issues:[]};
 if(mean<70)quality.issues.push('画面偏暗,建议到光线均匀处重拍');
 if(mean>215)quality.issues.push('画面过曝,避免强光直射掌心');
 if(contrast<25)quality.issues.push('对比度低,换纯色背景衬托手掌');
 if(sharpness<5.5)quality.issues.push('画面偏模糊,拿稳手机、对焦掌心后重拍');
 if(quality.skinRatio<0.18)quality.issues.push('手掌占比偏小,让手掌占满取景框');
 if(quality.skinRatio>0.85)quality.issues.push('手掌太满或背景与肤色接近,换深色纯色背景并稍退远露出五指与掌根');
 quality.ok=quality.issues.length===0;
 return{fallback:fallback,hand:hand,quality:quality,
  palm:{x:minx,y:miny,w:pw,h:ph,rootY:rootY,bodyH:bodyH,aspect:aspect},
  fingers:fingers,fingerWidth:fingerWidth,fingerAvg:fingerAvg,
  element:element,elementScores:elScores,elementReasons:reasons,
  mounds:mounds,lines:lines,
  zones:Object.assign({},lines,mounds)}; // zones兼容旧调用
}
// 年龄刻度(传统刻度法估算,娱乐参考):生命线弧长/事业线分段映射年龄节点
function ageScale(m,sel){
 sel=sel||{};
 var lifeLen={long:88,curved:82,mid:74,short:62,broken:70}[sel.life]||76;
 var fateStart={clear:20,mid:26,broken:30,none:38}[sel.fate]||28;
 var dens=Math.min(1,(m.lines.life.mean||0)/24);
 var nodes=[{age:18,label:'生命线起点·独立意识'},{age:Math.round(lifeLen*0.35),label:'生命线中段·精力分配期'},
   {age:fateStart,label:'事业线起势·专注方向成形'},{age:Math.round(lifeLen*0.62),label:'生命线后段·节奏调整期'},
   {age:Math.round(lifeLen*0.85),label:'掌根段·休整与传承话题'}];
 nodes.sort(function(a,b){return a.age-b.age;});
 return{lifeEndAge:Math.round(lifeLen*(0.9+0.15*dens)),nodes:nodes,
  note:'按传统刻度法粗估,仅作趣味参考,不预测健康与寿命'};}
// 六维评分(合规命名)+构成明细:每维=分区指标(归一,权重)+自选形态修正,确定性可复现
var DIMS={affinity:'亲和',action:'行动',money:'理财观',energy:'精力',mind:'思维',social:'人缘'};
var ADJ={long:0.12,curved:0.08,clear:0.10,straight:0.03,fork:0.02,mid:0,short:-0.08,faint:-0.06,broken:-0.10,none:-0.12,
 many:0.06,one:0.03,deep:0.08,shallow:-0.04};
function scoreDetail(m,sel){
 sel=sel||{};
 function norm(v){return Math.max(0,Math.min(1,(v||0)/28));}
 var L=m.lines,M=m.mounds;
 var spec={
  affinity:[['感情线区',norm(L.emotion.mean),0.45],['金星丘',norm(M.venus.mean),0.30],['婚姻线区',norm(L.marriage.mean),0.25]],
  action:[['事业线区',norm(L.fate.mean),0.45],['上火星丘',norm(M.marsUpper.mean),0.30],['下火星丘',norm(M.marsLower.mean),0.25]],
  money:[['智慧线区',norm(L.head.mean),0.35],['水星丘',norm(M.mercury.mean),0.35],['事业线区',norm(L.fate.mean),0.30]],
  energy:[['生命线区',norm(L.life.mean),0.55],['金星丘',norm(M.venus.mean),0.45]],
  mind:[['智慧线区',norm(L.head.mean),0.55],['木星丘',norm(M.jupiter.mean),0.25],['月丘',norm(M.moon.mean),0.20]],
  social:[['太阳线区',norm(L.sun.mean),0.40],['木星丘',norm(M.jupiter.mean),0.30],['贵人线区',norm(L.benefactor.mean),0.30]]};
 var selMap={affinity:['emotion','marriage'],action:['fate'],money:['head'],energy:['life','health'],
  mind:['head','intuition'],social:['sun','benefactor']};
 var scores={},breakdown={};
 for(var dim in spec){
  var parts=spec[dim].map(function(p){return{label:p[0]+'线条强度',weight:p[2],value:+p[1].toFixed(3),
   contrib:+(p[1]*p[2]*50).toFixed(1)};});
  var base=spec[dim].reduce(function(s,p){return s+p[1]*p[2];},0);
  var adj=0;
  selMap[dim].forEach(function(k){var a=ADJ[sel[k]]||0;adj+=a;
   if(sel[k])parts.push({label:LINES[k].name+'自选形态('+sel[k]+')',weight:null,value:a,contrib:+(a*50).toFixed(1)});});
  var v=Math.max(0,Math.min(1,base+adj));
  scores[dim]=Math.round(45+v*50);
  breakdown[dim]={base:45,parts:parts,total:scores[dim],
   formula:'45 + Σ(分区归一强度×权重 + 自选修正)×50,上限95'};}
 return{scores:scores,breakdown:breakdown,dims:DIMS};}
function score(m,sel){return scoreDetail(m,sel).scores;}
g.Shouxiang={analyzePixels:analyzePixels,score:score,scoreDetail:scoreDetail,ageScale:ageScale,
 MOUNDS:MOUNDS,LINES:LINES,DIMS:DIMS};
if(typeof module!=='undefined')module.exports=g.Shouxiang;
})(typeof window!=='undefined'?window:globalThis);
