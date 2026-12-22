(function(){
'use strict';
var CFG=window.IP_CONFIG||{};
var APP=document.getElementById('app');
var MR=document.getElementById('modal-root');
var sb=null;try{sb=window.supabase.createClient(CFG.url,CFG.key)}catch(e){}
var U=null;
var S={weeks:[],cache:{}};
var EX=null,FRESH_START=false;
var BR=[[39,9],[37,8.5],[35,8],[33,7.5],[30,7],[27,6.5],[23,6],[19,5.5],[15,5],[13,4.5],[10,4],[8,3.5],[6,3],[4,2.5],[0,0]];
var BL=[[39,9],[37,8.5],[35,8],[32,7.5],[30,7],[26,6.5],[23,6],[18,5.5],[16,5],[13,4.5],[10,4],[8,3.5],[6,3],[4,2.5],[0,0]];
var KINDS={reading:{t:'Reading',c:'t-r',m:'60 dk · 40 soru'},listening:{t:'Listening',c:'t-l',m:'40 dk · 40 soru'},writing:{t:'Writing',c:'t-w',m:'Task 1 + Task 2'},speaking:{t:'Speaking',c:'t-s',m:'Part 1, 2, 3'}};

/* ---------- helpers ---------- */
function $(s,r){return (r||document).querySelector(s)}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function pad(n){return n<10?'0'+n:''+n}
function band(tab,s){for(var i=0;i<tab.length;i++)if(s>=tab[i][0])return tab[i][1];return 0}
function gk(a,v){var x=nz(a),y=nz(String(v).replace(/(\d),(\d)/g,'$1.$2'));if(x===y)return true;if(/\d/.test(x)){var c=function(t){return t.replace(/[\s\-]/g,'')};return c(x)===c(y)}return false}
function nz(s){return String(s).toLowerCase().replace(/[^a-z0-9£.\- ]/g,'').replace(/\s+/g,' ').trim()}
function jget(u){return fetch(u,{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error(u);return r.json()})}
function uid(){return U?U.id:'guest'}
function lsGet(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function lsDel(k){try{localStorage.removeItem(k)}catch(e){}}

/* ---------- storage: local first, Supabase when signed in ---------- */
function dKey(k){return 'ip:'+uid()+':d:'+k}
function migrateGuest(){
  if(!(U&&sb))return Promise.resolve();
  var pre='ip:guest:d:',keys=[];
  try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf(pre)===0)keys.push(k.slice(pre.length))}}catch(e){}
  var gl=lsGet('ip:guest:attempts',[]);
  if(!keys.length&&!gl.length)return Promise.resolve();
  var jobs=keys.map(function(k){
    var gv=lsGet(pre+k,null);if(!gv)return Promise.resolve();
    return loadDraft(k).then(function(cur){
      if(!cur||(gv.ts||0)>(cur.ts||0)){saveDraft(k,gv)}
    });
  });
  gl.forEach(function(a){jobs.push(sb.from('attempts').insert({kind:a.kind,week:a.week,score:a.score,total:a.total,band:a.band,data:a.data||{}}).then(function(){},function(){}))});
  return Promise.all(jobs).then(function(){keys.forEach(function(k){lsDel(pre+k)});lsDel('ip:guest:attempts')},function(){});
}
function saveDraft(k,v){
  v.ts=Date.now();lsSet(dKey(k),v);
  if(U&&sb)sb.from('drafts').upsert({user_id:U.id,key:k,value:v,updated_at:new Date().toISOString()}).then(function(){},function(){});
}
function peekDraft(k){return lsGet(dKey(k),null)}
function loadDraft(k){
  var local=peekDraft(k);
  if(!(U&&sb))return Promise.resolve(local);
  return sb.from('drafts').select('value').eq('key',k).maybeSingle().then(function(r){
    var rv=r&&r.data?r.data.value:null;
    if(rv&&(!local||(rv.ts||0)>(local.ts||0))){lsSet(dKey(k),rv);return rv}
    return local;
  },function(){return local});
}
function delDraft(k){
  lsDel(dKey(k));
  if(U&&sb)sb.from('drafts').delete().eq('key',k).then(function(){},function(){});
}
function saveAttempt(a){
  a.created_at=new Date().toISOString();
  if(U&&sb){
    return sb.from('attempts').insert({kind:a.kind,week:a.week,score:a.score,total:a.total,band:a.band,data:a.data||{}}).then(function(r){if(r.error)throw r.error},function(){});
  }
  var l=lsGet('ip:guest:attempts',[]);a.id='g'+Date.now();l.unshift(a);lsSet('ip:guest:attempts',l);
  return Promise.resolve();
}
function listAttempts(){
  if(U&&sb)return sb.from('attempts').select('*').order('created_at',{ascending:false}).limit(200).then(function(r){return r.data||[]},function(){return []});
  return Promise.resolve(lsGet('ip:guest:attempts',[]));
}
function delAttempt(id){
  if(U&&sb)return sb.from('attempts').delete().eq('id',id).then(function(){});
  var l=lsGet('ip:guest:attempts',[]).filter(function(x){return x.id!==id});lsSet('ip:guest:attempts',l);
  return Promise.resolve();
}

/* ---------- modal ---------- */
function modal(html,wire){
  MR.innerHTML='<div class="overlay"><div class="modal">'+html+'</div></div>';
  var o=$('.overlay',MR);o.addEventListener('mousedown',function(e){if(e.target===o)closeModal()});
  if(wire)wire($('.modal',MR));
}
function closeModal(){MR.innerHTML=''}
function confirmBox(title,text,okLabel,cb){
  modal('<h3>'+esc(title)+'</h3><p class="mut">'+esc(text)+'</p><div class="row"><button class="pill sm" data-x="n">Vazgeç</button><button class="pill sm p" data-x="y">'+esc(okLabel)+'</button></div>',function(m){
    m.addEventListener('click',function(e){var x=e.target.getAttribute&&e.target.getAttribute('data-x');if(x==='n')closeModal();if(x==='y'){closeModal();cb()}});
  });
}

/* ---------- routing ---------- */
function renderBrand(){
  var sw=[['Gezegen mavisi','#1F4FD8','Ana renk. Logo, düğme, bağlantı.','#fff'],['Yörünge turuncusu','#FF7A1A','Vurgu rengi. Tek bir önemli öğe için.','#fff'],['Gece lacivert','#14213D','Metin ve koyu zemin.','#fff'],['Bulut','#E8EEFC','Açık mavi zemin, seçili durum.','#14213D'],['Şafak','#FFF1E5','Açık turuncu zemin, uyarı etiketi.','#14213D'],['Sis','#E6E9F2','Çizgi ve ayırıcı.','#14213D']];
  APP.innerHTML='<h2>Kurumsal kimlik</h2><p class="mut" style="margin-top:-6px;max-width:680px">IELTS Planet\'in logosu, renkleri ve yazı tipi. Bu kurallar sitenin her yerinde aynıdır. Sınav ekranları ise resmi IELTS bilgisayar arayüzüne göre ayrı tutulur ve bu kurallara bağlı değildir.</p>'+
  '<h3 class="bh">Logo</h3><div class="bgrid"><div class="bcard"><div class="bpv" style="background:#fff">'+mkSvg('#1F4FD8',110)+'</div><b>İşaret</b><small>Yörüngeli gezegen ve yıldız. Tek renk, mavi.</small></div><div class="bcard"><div class="bpv" style="background:#fff"><span class="brand" style="pointer-events:none">'+mkSvg('#1F4FD8',64)+'<span class="bw" style="font-size:44px"><b>ielts</b><i>planet</i></span></span></div><b>Yatay logo</b><small>İşaret solda, yazı sağda. Ana kullanım.</small></div><div class="bcard"><div class="bpv" style="background:#1F4FD8">'+mkSvg('#fff',110)+'</div><b>Ters (beyaz)</b><small>Mavi ve koyu zeminde. Uygulama simgesi bu.</small></div><div class="bcard"><div class="bpv" style="background:#FFF1E5">'+mkSvg('#14213D',110)+'</div><b>Tek renk (lacivert)</b><small>Baskı ve tek renkli kullanım.</small></div></div>'+
  '<h3 class="bh">Kullanım kuralları</h3><div class="bgrid"><div class="bcard"><div class="bpv bclear">'+mkSvg('#1F4FD8',90)+'</div><b>Koruma alanı</b><small>Logonun etrafında işaretin yarı genişliği kadar boşluk bırak.</small></div><div class="bcard"><div class="bpv">'+mkSvg('#1F4FD8',24)+' '+mkSvg('#1F4FD8',16)+'</div><b>En küçük boyut</b><small>İşaret ekranda en az 16 piksel, yatay logo en az 96 piksel geniş olsun.</small></div><div class="bcard"><div class="bpv" style="gap:14px"><span class="no">'+mkSvg('#FF7A1A',50)+'</span><span class="no" style="transform:rotate(25deg)">'+mkSvg('#1F4FD8',50)+'</span></div><b>Yapma</b><small>Rengini değiştirme, döndürme, esnetme, gölge veya çerçeve ekleme.</small></div></div>'+
  '<h3 class="bh">Renkler</h3><div class="bsw">'+sw.map(function(c){return '<div class="bsc" style="background:'+c[1]+';color:'+c[3]+'"><b>'+c[0]+'</b><span>'+c[1]+'</span><small>'+c[2]+'</small></div>'}).join('')+'</div><p class="mut" style="font-size:14px">Oran: yaklaşık yüzde 70 beyaz ve açık zemin, yüzde 20 mavi, yüzde 10 turuncu. Turuncu yalnızca dikkat çekilecek tek öğede kullanılır.</p>'+
  '<h3 class="bh">Yazı tipi</h3><div class="card"><p style="font-size:44px;font-weight:900;letter-spacing:-.04em;margin:0;line-height:1.05">Outfit Black <span style="color:var(--or)">900</span></p><p style="font-size:26px;font-weight:700;margin:8px 0 0">Başlık: Outfit Bold, sıkı harf aralığı</p><p style="font-size:17px;margin:8px 0 0;max-width:620px">Metin: Outfit Regular ve Medium. Türkçe karakterlerin tümü desteklenir: ç ğ ı ö ş ü. Satır aralığı 1,5, en küçük metin boyutu 14 piksel.</p><p class="mut" style="font-size:14px;margin:12px 0 0">Logo yazısı: Outfit ExtraBold 800, harf aralığı eksi 4 yüzde, "ielts" mavi, "planet" turuncu.</p></div>'+
  '<h3 class="bh">Arayüz örnekleri</h3><div class="card"><div class="row"><a class="pill p" href="#/brand">Birincil düğme</a><a class="pill" href="#/brand">İkincil düğme</a><a class="pill o" href="#/brand">Vurgu düğmesi</a><span class="badge">Etiket</span></div><p class="mut" style="font-size:14px;margin:12px 0 0">Köşeler tam yuvarlak (pill) ya da 22 piksel yarıçaplı kartlar. Kalın 2 piksellik çerçeveler.</p></div>'+
  '<h3 class="bh">Sınav ekranları</h3><p class="mut" style="max-width:680px">Reading, Listening, Writing ve Speaking sınav ekranları resmi IELTS bilgisayar arayüzünü birebir izler. Bu ekranlarda marka renkleri ve yazı tipi kullanılmaz.</p>';
}
var routes={home:renderHome,practice:renderPractice,history:renderHistory,auth:renderAuth,plan:renderPlan,account:renderAccount,words:renderWords,rules:renderRules,tips:renderTips,guide:renderGuide,brand:renderBrand,feedback:renderFeedback,mini:renderMini,train:renderTrain,today:renderToday};
function go(h){location.hash=h}
window.IP_ROUTE=function(){route()};
function route(){
  stopAll();
  var h=location.hash.replace(/^#\/?/,'')||'';
  var p=h.split('/');var r=p[0]||'home';
  if(r==='home'&&U){r='today';p=['today']}

  document.body.classList.remove('inexam');
  closeModal();$$('.hlbar,.xdlg').forEach(function(n){n.remove()});
  EX=null;
  var hr=(r==='history')?'plan':(r==='mini'?'train':r);$$('#nav a,#tabbar a').forEach(function(a){a.classList.toggle('on',a.getAttribute('data-r')===hr)});
  window.scrollTo(0,0);
  if(r==='test'&&p.length>=3){startExam(p[1],p[2]);return}
  (routes[r]||renderHome)(p);
  renderAcct();
}
function renderAcct(){
  var a=$('#acct');
  if(U){var pr=prof();a.innerHTML='<a class="acc" href="#/account" aria-label="Hesabım" title="Hesabım">'+avSVG(pr.avatar,38,dispName()[0],pr.cfg)+'<span class="un">'+esc(dispName())+'</span></a>'}
  else a.innerHTML='<a class="pill sm" href="#/auth">Giriş yap</a><a class="pill sm p" href="#/auth/signup">Kayıt ol</a>';
}
function loadWeeks(){
  if(S.weeks.length)return Promise.resolve(S.weeks);
  return jget('data/weeks.json').then(function(w){S.weeks=w;return w});
}
function loadKind(week,kind){
  var k=week+'/'+kind;if(S.cache[k])return Promise.resolve(S.cache[k]);
  if(week.indexOf('~')>0){
    var bw=week.split('~')[0],pn=parseInt(week.split('~')[1],10)-1;
    return loadKind(bw,kind).then(function(d){
      var c={};for(var q in d)c[q]=d[q];
      if(kind==='reading'){c.passages=[d.passages[pn]];c.minutes=20}else{c.sections=[d.sections[pn]];c.minutes=10}
      c.title=(d.title||'')+' · Part '+(pn+1);S.cache[k]=c;return c});
  }
  return jget('data/'+week+'/'+kind+'.json').then(function(d){S.cache[k]=d;return d});
}

/* ---------- home ---------- */
var MK_T='translate(-13.93 -6.79) scale(0.04464)',MK_D='M2519.0 444.0C2513.2 436.3 2507.2 429.7 2500.0 423.0C2492.8 416.3 2484.7 409.8 2476.0 404.0C2467.3 398.2 2459.3 393.3 2448.0 388.0C2436.7 382.7 2426.8 377.3 2408.0 372.0C2389.2 366.7 2362.7 359.3 2335.0 356.0C2307.3 352.7 2272.8 351.3 2242.0 352.0C2211.2 352.7 2182.0 355.3 2150.0 360.0C2118.0 364.7 2087.8 370.0 2050.0 380.0C2012.2 390.0 1960.0 406.5 1923.0 420.0C1886.0 433.5 1844.0 453.3 1828.0 461.0C1812.0 468.7 1826.5 464.7 1827.0 466.0C1827.5 467.3 1823.2 469.7 1831.0 469.0C1838.8 468.3 1860.8 463.5 1874.0 462.0C1887.2 460.5 1891.5 459.3 1910.0 460.0C1928.5 460.7 1961.3 461.5 1985.0 466.0C2008.7 470.5 2033.0 478.8 2052.0 487.0C2071.0 495.2 2084.5 503.8 2099.0 515.0C2113.5 526.2 2129.3 543.0 2139.0 554.0C2148.7 565.0 2151.7 571.5 2157.0 581.0C2162.3 590.5 2167.2 600.7 2171.0 611.0C2174.8 621.3 2177.8 632.8 2180.0 643.0C2182.2 653.2 2183.8 657.3 2184.0 672.0C2184.2 686.7 2184.0 712.0 2181.0 731.0C2178.0 750.0 2174.0 765.8 2166.0 786.0C2158.0 806.2 2146.0 831.2 2133.0 852.0C2120.0 872.8 2105.3 891.8 2088.0 911.0C2070.7 930.2 2052.8 947.8 2029.0 967.0C2005.2 986.2 1971.8 1009.3 1945.0 1026.0C1918.2 1042.7 1893.5 1055.0 1868.0 1067.0C1842.5 1079.0 1818.8 1088.7 1792.0 1098.0C1765.2 1107.3 1738.3 1116.2 1707.0 1123.0C1675.7 1129.8 1637.0 1136.3 1604.0 1139.0C1571.0 1141.7 1530.8 1139.7 1509.0 1139.0C1487.2 1138.3 1488.8 1137.7 1473.0 1135.0C1457.2 1132.3 1437.3 1129.8 1414.0 1123.0C1390.7 1116.2 1359.3 1106.2 1333.0 1094.0C1306.7 1081.8 1278.8 1065.3 1256.0 1050.0C1233.2 1034.7 1212.0 1016.0 1196.0 1002.0C1180.0 988.0 1172.0 979.2 1160.0 966.0C1148.0 952.8 1135.8 938.5 1124.0 923.0C1112.2 907.5 1100.8 891.8 1089.0 873.0C1077.2 854.2 1059.7 821.0 1053.0 810.0C1046.3 799.0 1050.7 807.3 1049.0 807.0C1047.3 806.7 1044.7 806.7 1043.0 808.0C1041.3 809.3 1036.7 805.2 1039.0 815.0C1041.3 824.8 1051.3 846.5 1057.0 867.0C1062.7 887.5 1069.2 915.3 1073.0 938.0C1076.8 960.7 1078.8 981.7 1080.0 1003.0C1081.2 1024.3 1082.0 1040.3 1080.0 1066.0C1078.0 1091.7 1074.5 1126.8 1068.0 1157.0C1061.5 1187.2 1049.7 1222.8 1041.0 1247.0C1032.3 1271.2 1024.2 1285.8 1016.0 1302.0C1007.8 1318.2 1005.0 1325.2 992.0 1344.0C979.0 1362.8 953.2 1397.0 938.0 1415.0C922.8 1433.0 915.2 1439.5 901.0 1452.0C886.8 1464.5 868.0 1479.3 853.0 1490.0C838.0 1500.7 824.7 1508.5 811.0 1516.0C797.3 1523.5 779.5 1531.5 771.0 1535.0C762.5 1538.5 763.2 1539.2 760.0 1537.0C756.8 1534.8 756.7 1537.5 752.0 1522.0C747.3 1506.5 737.5 1474.3 732.0 1444.0C726.5 1413.7 721.2 1369.5 719.0 1340.0C716.8 1310.5 718.3 1286.8 719.0 1267.0C719.7 1247.2 720.8 1237.8 723.0 1221.0C725.2 1204.2 728.5 1183.3 732.0 1166.0C735.5 1148.7 736.0 1141.3 744.0 1117.0C752.0 1092.7 769.5 1044.8 780.0 1020.0C790.5 995.2 797.5 984.5 807.0 968.0C816.5 951.5 822.0 941.0 837.0 921.0C852.0 901.0 880.3 866.5 897.0 848.0C913.7 829.5 922.7 822.3 937.0 810.0C951.3 797.7 963.0 787.3 983.0 774.0C1003.0 760.7 1035.3 741.3 1057.0 730.0C1078.7 718.7 1097.3 712.0 1113.0 706.0C1128.7 700.0 1135.8 698.0 1151.0 694.0C1166.2 690.0 1184.2 685.2 1204.0 682.0C1223.8 678.8 1244.2 675.5 1270.0 675.0C1295.8 674.5 1329.2 675.0 1359.0 679.0C1388.8 683.0 1422.5 691.2 1449.0 699.0C1475.5 706.8 1499.8 718.0 1518.0 726.0C1536.2 734.0 1544.3 739.0 1558.0 747.0C1571.7 755.0 1585.7 763.8 1600.0 774.0C1614.3 784.2 1630.3 796.5 1644.0 808.0C1657.7 819.5 1672.0 834.7 1682.0 843.0C1692.0 851.3 1693.5 852.8 1704.0 858.0C1714.5 863.2 1731.0 870.8 1745.0 874.0C1759.0 877.2 1773.5 878.3 1788.0 877.0C1802.5 875.7 1821.7 869.3 1832.0 866.0C1842.3 862.7 1842.5 861.8 1850.0 857.0C1857.5 852.2 1869.2 844.0 1877.0 837.0C1884.8 830.0 1891.5 822.0 1897.0 815.0C1902.5 808.0 1905.8 802.7 1910.0 795.0C1914.2 787.3 1918.5 779.0 1922.0 769.0C1925.5 759.0 1929.3 749.5 1931.0 735.0C1932.7 720.5 1933.3 697.5 1932.0 682.0C1930.7 666.5 1928.3 656.2 1923.0 642.0C1917.7 627.8 1909.7 610.7 1900.0 597.0C1890.3 583.3 1881.5 573.3 1865.0 560.0C1848.5 546.7 1826.3 531.7 1801.0 517.0C1775.7 502.3 1742.7 484.8 1713.0 472.0C1683.3 459.2 1649.8 448.0 1623.0 440.0C1596.2 432.0 1574.2 428.0 1552.0 424.0C1529.8 420.0 1516.7 417.5 1490.0 416.0C1463.3 414.5 1421.7 413.7 1392.0 415.0C1362.3 416.3 1335.2 420.3 1312.0 424.0C1288.8 427.7 1275.3 430.8 1253.0 437.0C1230.7 443.2 1199.0 453.3 1178.0 461.0C1157.0 468.7 1147.5 472.8 1127.0 483.0C1106.5 493.2 1078.8 507.3 1055.0 522.0C1031.2 536.7 1004.8 555.2 984.0 571.0C963.2 586.8 946.2 602.2 930.0 617.0C913.8 631.8 901.8 643.8 887.0 660.0C872.2 676.2 855.7 695.2 841.0 714.0C826.3 732.8 811.0 754.8 799.0 773.0C787.0 791.2 779.8 803.0 769.0 823.0C758.2 843.0 744.0 871.0 734.0 893.0C724.0 915.0 716.5 934.2 709.0 955.0C701.5 975.8 695.0 996.3 689.0 1018.0C683.0 1039.7 677.7 1061.5 673.0 1085.0C668.3 1108.5 663.8 1136.5 661.0 1159.0C658.2 1181.5 657.0 1197.2 656.0 1220.0C655.0 1242.8 654.8 1275.8 655.0 1296.0C655.2 1316.2 655.2 1320.8 657.0 1341.0C658.8 1361.2 662.0 1391.8 666.0 1417.0C670.0 1442.2 675.2 1467.3 681.0 1492.0C686.8 1516.7 698.3 1552.0 701.0 1565.0C703.7 1578.0 713.8 1560.0 697.0 1570.0C680.2 1580.0 633.3 1603.2 600.0 1625.0C566.7 1646.8 526.5 1676.5 497.0 1701.0C467.5 1725.5 444.3 1748.7 423.0 1772.0C401.7 1795.3 382.3 1822.0 369.0 1841.0C355.7 1860.0 349.5 1873.5 343.0 1886.0C336.5 1898.5 334.2 1904.3 330.0 1916.0C325.8 1927.7 321.0 1943.7 318.0 1956.0C315.0 1968.3 312.8 1979.2 312.0 1990.0C311.2 2000.8 311.7 2011.2 313.0 2021.0C314.3 2030.8 316.5 2038.8 320.0 2049.0C323.5 2059.2 329.5 2073.3 334.0 2082.0C338.5 2090.7 341.2 2094.0 347.0 2101.0C352.8 2108.0 361.0 2117.0 369.0 2124.0C377.0 2131.0 384.8 2136.8 395.0 2143.0C405.2 2149.2 418.0 2155.8 430.0 2161.0C442.0 2166.2 446.0 2169.0 467.0 2174.0C488.0 2179.0 524.5 2188.2 556.0 2191.0C587.5 2193.8 623.3 2193.3 656.0 2191.0C688.7 2188.7 719.3 2183.3 752.0 2177.0C784.7 2170.7 819.5 2162.3 852.0 2153.0C884.5 2143.7 916.3 2132.8 947.0 2121.0C977.7 2109.2 1021.3 2089.7 1036.0 2082.0C1050.7 2074.3 1046.3 2074.8 1035.0 2075.0C1023.7 2075.2 985.2 2081.7 968.0 2083.0C950.8 2084.3 947.3 2084.2 932.0 2083.0C916.7 2081.8 895.8 2080.5 876.0 2076.0C856.2 2071.5 831.3 2064.0 813.0 2056.0C794.7 2048.0 777.3 2035.7 766.0 2028.0C754.7 2020.3 752.2 2017.2 745.0 2010.0C737.8 2002.8 729.8 1994.2 723.0 1985.0C716.2 1975.8 708.8 1963.8 704.0 1955.0C699.2 1946.2 697.3 1941.7 694.0 1932.0C690.7 1922.3 686.3 1912.2 684.0 1897.0C681.7 1881.8 680.0 1856.2 680.0 1841.0C680.0 1825.8 680.7 1821.2 684.0 1806.0C687.3 1790.8 692.3 1769.2 700.0 1750.0C707.7 1730.8 716.7 1711.7 730.0 1691.0C743.3 1670.3 762.0 1645.8 780.0 1626.0C798.0 1606.2 815.3 1590.2 838.0 1572.0C860.7 1553.8 889.0 1533.7 916.0 1517.0C943.0 1500.3 973.7 1484.5 1000.0 1472.0C1026.3 1459.5 1047.7 1451.0 1074.0 1442.0C1100.3 1433.0 1127.7 1424.5 1158.0 1418.0C1188.3 1411.5 1222.2 1405.5 1256.0 1403.0C1289.8 1400.5 1328.0 1400.3 1361.0 1403.0C1394.0 1405.7 1431.2 1414.0 1454.0 1419.0C1476.8 1424.0 1482.8 1427.3 1498.0 1433.0C1513.2 1438.7 1529.2 1445.2 1545.0 1453.0C1560.8 1460.8 1579.0 1471.3 1593.0 1480.0C1607.0 1488.7 1617.0 1495.8 1629.0 1505.0C1641.0 1514.2 1652.8 1523.8 1665.0 1535.0C1677.2 1546.2 1686.5 1554.2 1702.0 1572.0C1717.5 1589.8 1739.7 1615.3 1758.0 1642.0C1776.3 1668.7 1801.2 1716.8 1812.0 1732.0C1822.8 1747.2 1820.8 1733.8 1823.0 1733.0C1825.2 1732.2 1827.5 1736.3 1825.0 1727.0C1822.5 1717.7 1813.0 1694.3 1808.0 1677.0C1803.0 1659.7 1799.0 1647.3 1795.0 1623.0C1791.0 1598.7 1785.7 1556.5 1784.0 1531.0C1782.3 1505.5 1783.7 1490.5 1785.0 1470.0C1786.3 1449.5 1788.8 1427.5 1792.0 1408.0C1795.2 1388.5 1798.8 1371.8 1804.0 1353.0C1809.2 1334.2 1815.2 1314.8 1823.0 1295.0C1830.8 1275.2 1842.7 1250.5 1851.0 1234.0C1859.3 1217.5 1859.8 1214.7 1873.0 1196.0C1886.2 1177.3 1913.8 1140.8 1930.0 1122.0C1946.2 1103.2 1957.7 1094.0 1970.0 1083.0C1982.3 1072.0 1991.0 1065.2 2004.0 1056.0C2017.0 1046.8 2032.8 1036.3 2048.0 1028.0C2063.2 1019.7 2085.5 1009.8 2095.0 1006.0C2104.5 1002.2 2100.8 998.5 2105.0 1005.0C2109.2 1011.5 2115.3 1029.2 2120.0 1045.0C2124.7 1060.8 2129.5 1082.8 2133.0 1100.0C2136.5 1117.2 2138.8 1128.8 2141.0 1148.0C2143.2 1167.2 2145.3 1192.5 2146.0 1215.0C2146.7 1237.5 2145.8 1264.8 2145.0 1283.0C2144.2 1301.2 2143.7 1306.2 2141.0 1324.0C2138.3 1341.8 2133.0 1371.5 2129.0 1390.0C2125.0 1408.5 2125.5 1411.0 2117.0 1435.0C2108.5 1459.0 2087.7 1511.5 2078.0 1534.0C2068.3 1556.5 2068.2 1554.7 2059.0 1570.0C2049.8 1585.3 2035.7 1608.3 2023.0 1626.0C2010.3 1643.7 1996.2 1661.0 1983.0 1676.0C1969.8 1691.0 1961.8 1700.2 1944.0 1716.0C1926.2 1731.8 1894.5 1757.3 1876.0 1771.0C1857.5 1784.7 1847.3 1789.8 1833.0 1798.0C1818.7 1806.2 1811.7 1811.2 1790.0 1820.0C1768.3 1828.8 1727.5 1843.8 1703.0 1851.0C1678.5 1858.2 1659.7 1860.3 1643.0 1863.0C1626.3 1865.7 1619.2 1866.3 1603.0 1867.0C1586.8 1867.7 1562.5 1867.7 1546.0 1867.0C1529.5 1866.3 1523.0 1866.2 1504.0 1863.0C1485.0 1859.8 1457.2 1855.3 1432.0 1848.0C1406.8 1840.7 1379.8 1831.7 1353.0 1819.0C1326.2 1806.3 1302.8 1794.5 1271.0 1772.0C1239.2 1749.5 1186.2 1701.2 1162.0 1684.0C1137.8 1666.8 1138.8 1672.3 1126.0 1669.0C1113.2 1665.7 1096.7 1664.2 1085.0 1664.0C1073.3 1663.8 1065.0 1666.0 1056.0 1668.0C1047.0 1670.0 1042.0 1670.3 1031.0 1676.0C1020.0 1681.7 1000.7 1693.5 990.0 1702.0C979.3 1710.5 973.2 1719.2 967.0 1727.0C960.8 1734.8 957.2 1741.2 953.0 1749.0C948.8 1756.8 945.2 1764.8 942.0 1774.0C938.8 1783.2 935.7 1790.7 934.0 1804.0C932.3 1817.3 930.5 1837.3 932.0 1854.0C933.5 1870.7 937.5 1888.7 943.0 1904.0C948.5 1919.3 956.8 1934.0 965.0 1946.0C973.2 1958.0 977.3 1963.8 992.0 1976.0C1006.7 1988.2 1028.2 2004.0 1053.0 2019.0C1077.8 2034.0 1112.7 2053.0 1141.0 2066.0C1169.3 2079.0 1194.8 2088.3 1223.0 2097.0C1251.2 2105.7 1285.8 2113.2 1310.0 2118.0C1334.2 2122.8 1341.8 2124.3 1368.0 2126.0C1394.2 2127.7 1438.8 2128.8 1467.0 2128.0C1495.2 2127.2 1512.5 2124.8 1537.0 2121.0C1561.5 2117.2 1590.2 2111.2 1614.0 2105.0C1637.8 2098.8 1659.8 2091.3 1680.0 2084.0C1700.2 2076.7 1713.0 2071.8 1735.0 2061.0C1757.0 2050.2 1788.3 2033.5 1812.0 2019.0C1835.7 2004.5 1858.0 1988.3 1877.0 1974.0C1896.0 1959.7 1910.8 1946.7 1926.0 1933.0C1941.2 1919.3 1953.7 1907.2 1968.0 1892.0C1982.3 1876.8 1998.2 1859.0 2012.0 1842.0C2025.8 1825.0 2038.7 1807.8 2051.0 1790.0C2063.3 1772.2 2074.7 1754.5 2086.0 1735.0C2097.3 1715.5 2108.8 1694.0 2119.0 1673.0C2129.2 1652.0 2138.3 1631.3 2147.0 1609.0C2155.7 1586.7 2164.3 1560.7 2171.0 1539.0C2177.7 1517.3 2181.7 1504.2 2187.0 1479.0C2192.3 1453.8 2199.5 1412.5 2203.0 1388.0C2206.5 1363.5 2206.8 1354.5 2208.0 1332.0C2209.2 1309.5 2210.2 1276.5 2210.0 1253.0C2209.8 1229.5 2208.8 1212.0 2207.0 1191.0C2205.2 1170.0 2202.3 1148.2 2199.0 1127.0C2195.7 1105.8 2192.8 1089.2 2187.0 1064.0C2181.2 1038.8 2166.8 991.7 2164.0 976.0C2161.2 960.3 2152.7 980.3 2170.0 970.0C2187.3 959.7 2236.5 934.5 2268.0 914.0C2299.5 893.5 2331.0 870.2 2359.0 847.0C2387.0 823.8 2414.0 798.3 2436.0 775.0C2458.0 751.7 2477.8 724.8 2491.0 707.0C2504.2 689.2 2507.7 681.7 2515.0 668.0C2522.3 654.3 2530.3 636.2 2535.0 625.0C2539.7 613.8 2540.5 611.2 2543.0 601.0C2545.5 590.8 2548.7 575.7 2550.0 564.0C2551.3 552.3 2551.5 541.3 2551.0 531.0C2550.5 520.7 2549.7 512.3 2547.0 502.0C2544.3 491.7 2539.7 478.7 2535.0 469.0C2530.3 459.3 2524.8 451.7 2519.0 444.0Z';
function mkSvg(fill,sz,extra){return '<svg viewBox="0 0 100 100" width="'+sz+'" height="'+sz+'" role="img" aria-label="IELTS Planet işareti"'+(extra||'')+'><path fill-rule="evenodd" fill="'+fill+'" transform="'+MK_T+'" d="'+MK_D+'"/></svg>'}
function planetArt(){
  return '<div class="heroart"><i class="hd1"></i><i class="hd2"></i>'+mkSvg('#1F4FD8','100%')+'</div>';
}
function fcard(href,t,d,ic){return '<a class="fcd" href="'+href+'"><span class="fic">'+ic+'</span><span><b>'+t+'</b><small>'+d+'</small></span></a>'}
var IC={plan:'<svg viewBox="0 0 24 24"><path d="M5 4h14a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm2 5h10M7 13h10M7 17h6"/></svg>',word:'<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4zm4 4h8M8 12h5"/></svg>',quiz:'<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-2.5 6.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .8-1 1.7M12 17v.5"/></svg>',read:'<svg viewBox="0 0 24 24"><path d="M4 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zm16 0h-7M20 5v13h-7"/></svg>',list:'<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',score:'<svg viewBox="0 0 24 24"><path d="M4 20V10m6 10V4m6 16v-7m4 7H2"/></svg>',err:'<svg viewBox="0 0 24 24"><path d="M12 3l10 18H2zM12 10v5M12 18v.01"/></svg>',rule:'<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zm-3 9l2 2 4-4"/></svg>',det:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>'};
function renderHome(){
  APP.innerHTML='<div id="xp"></div><div id="td"></div><div id="ed"></div><section class="hero"><div><h1>IELTS’e<br>ücretsiz<br>hazırlan.</h1><p>Bilgisayarda yapılan sınav ekranına benzeyen arayüzde Reading, Listening, Writing ve Speaking pratiği. Haftalık planın, kelime çalışman ve sınav kuralları da burada. Hesabını aç, hangi cihazdan girersen gir kaldığın yerden devam et.</p><div class="cta"><a class="pill p lg" href="#/today">Bugünkü antrenman</a>'+(U?'<a class="pill lg" href="#/plan">Haftalık planım</a>':'<a class="pill lg" href="#/auth/signup">Hesap oluştur</a>')+'</div></div><div class="art">'+planetArt()+'</div></section>'+
  '<h2 class="hh">Alıştırma: konu konu öğren</h2><div class="fg">'+fcard('#/train','Soru tipi alıştırmaları','Kısa ders, anında geri bildirim, yanlışları tekrar',IC.quiz)+fcard('#/train/mix','Karışık tekrar','Çözdüğün konulardan 8 soru',IC.quiz)+fcard('#/guide','IELTS rehberi','Görsel anlatımlı kurallar ve stratejiler',IC.read)+fcard('#/tips','IELTS taktikleri','Soru tipine göre kısa ipuçları',IC.rule)+'</div>'+
  '<h2 class="hh">Deneme: gerçek sınav ekranı</h2><div class="tiles"><a class="tile t-r" href="#/practice">Reading<small>60 dk · 40 soru</small></a><a class="tile t-l" href="#/practice">Listening<small>40 dk · 40 soru</small></a><a class="tile t-w" href="#/practice">Writing<small>Task 1 + Task 2</small></a><a class="tile t-s" href="#/practice">Speaking<small>kayıt al, dinle</small></a></div>'+
  '<h2 class="hh">Kelime ve hızlı pratik</h2><div class="fg">'+fcard('#/words/cards/core','Flashcard','Kartı çevir, kelimeyi öğren',IC.word)+fcard('#/words/quiz/core','Hızlı kelime quizi','10 soru, anında doğru/yanlış',IC.quiz)+fcard('#/mini','Mini okuma soruları','4–6 soruluk kısa setler',IC.read)+fcard('#/words/list','Oxford 5000 listesi','B2 ve C1, 2012 kelime',IC.list)+'</div>'+
  (U?'<h2 class="hh">Plan ve takip</h2><div class="fg">'+fcard('#/plan','Haftalık görevler','Günlük plan ve ilerleme',IC.plan)+fcard('#/plan/scores','Puan takibi','Band gidişini izle',IC.score)+fcard('#/plan/errors','Hata defteri','Yanlışlarını not et',IC.err)+fcard('#/history','Geçmiş denemeler','Skorlar ve bandlar',IC.score)+fcard('#/feedback','Claude’dan geri bildirim','Writing ve Speaking için band tahmini',IC.quiz)+'</div>':'<div class="card" style="margin-top:26px"><b>Kişisel planın hesabınla gelir</b><p class="mut" style="margin:6px 0 12px">Hesap açınca haftalık görevlerin, puan takibin ve hata defterin burada görünür.</p><a class="pill p" href="#/auth/signup">Hesap oluştur</a></div>')+
  '<h2 class="hh">Sınav bilgisi</h2><div class="fg">'+fcard('#/guide','IELTS rehberi','Listening, Reading, Speaking, Writing kuralları ve stratejiler',IC.read)+fcard('#/tips','IELTS taktikleri','Soru tipine göre kısa ipuçları',IC.rule)+fcard('#/rules','IELTS sınav kuralları','Format, yasaklar, kontrol listesi',IC.rule)+fcard('#/rules/det','Duolingo English Test','Kurallar ve gereksinimler',IC.det)+'</div>'+
  '<div id="hs"></div>'+installCard();
  homeXp();if(U){homeToday();homeErr()}var ib=$('#instb');if(ib)ib.onclick=function(){if(DEFER){DEFER.prompt();DEFER=null;ib.style.display='none'}};
  listAttempts().then(function(l){
    if(!l.length)return;
    var best={};l.forEach(function(a){if(a.band!=null&&(best[a.kind]==null||a.band>best[a.kind]))best[a.kind]=a.band});
    var h='<h2 style="margin-top:30px">En iyi bandların</h2><div class="grid3">';
    ['reading','listening','writing'].forEach(function(k){h+='<div class="card stat"><span class="mut">'+KINDS[k].t+'</span><b>'+(best[k]!=null?Number(best[k]).toFixed(1):'–')+'</b></div>'});
    $('#hs').innerHTML=h+'</div>';
  });
}

/* ---------- auth ---------- */
var UDOM='ieltsplanet.app';
function isUname(e){return !!e&&e.slice(-UDOM.length-1)==='@'+UDOM}
function showEmail(){return U&&U.email&&!isUname(U.email)?U.email:'Kullanıcı adıyla giriş (e-posta yok)'}
function toLoginEmail(v){v=String(v||'').trim();if(v.indexOf('@')>=0)return {email:v,uname:null};var u=v.toLowerCase();return {email:u+'@'+UDOM,uname:u}}
function renderAuth(p){
  if(p[1]==='forgot')return renderForgot();
  var mode=p[1]==='signup'?'signup':'login';
  APP.innerHTML='<div class="authbox"><div class="tabs"><button data-m="login" class="'+(mode==='login'?'on':'')+'">Giriş</button><button data-m="signup" class="'+(mode==='signup'?'on':'')+'">Kayıt ol</button></div><div id="am"></div>'+
  '<form id="af"><div class="field"><label for="em">'+(mode==='signup'?'Kullanıcı adı veya e-posta':'Kullanıcı adı veya e-posta')+'</label><input id="em" type="text" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username" required></div>'+(mode==='signup'?'<p class="mut" style="font-size:13px;margin:-4px 0 12px">E-posta yazmak zorunda değilsin. Kullanıcı adı 3-24 karakter, harf, rakam, nokta, tire veya alt çizgi olabilir. E-posta olmadan açılan hesapta şifreni unutursan yenileyemezsin, o yüzden şifreni not et.</p>':'')+'<div class="field"><label for="pw">Şifre</label><input id="pw" type="password" autocomplete="'+(mode==='signup'?'new-password':'current-password')+'" minlength="6" required></div><button class="pill p" style="width:100%" id="sb" type="submit">'+(mode==='signup'?'Hesap oluştur':'Giriş yap')+'</button></form>'+(mode==='login'?'<p style="margin:12px 0 0;font-size:14px"><a href="#/auth/forgot" style="color:var(--blue);font-weight:700">Şifremi veya e-postamı unuttum</a></p>':'')+
  '<p class="mut" style="font-size:13px;margin:16px 0 0">Hesap açmadan da deneyebilirsin. O zaman ilerlemen yalnızca bu tarayıcıda kalır.</p><a class="pill sm" style="margin-top:10px" href="#/train">Misafir olarak devam et</a></div>';
  $$('.tabs button').forEach(function(b){b.onclick=function(){go('#/auth'+(b.getAttribute('data-m')==='signup'?'/signup':''))}});
  $('#af').onsubmit=function(e){
    e.preventDefault();
    if(!sb){$('#am').innerHTML='<div class="msg err">Hesap servisine bağlanılamadı.</div>';return}
    var le=toLoginEmail($('#em').value),em=le.email,pw=$('#pw').value,btn=$('#sb');
    if(le.uname&&!/^[a-z0-9._-]{3,24}$/.test(le.uname)){$('#am').innerHTML='<div class="msg err">Kullanıcı adı 3-24 karakter olmalı. Harf, rakam, nokta, tire veya alt çizgi kullanabilirsin (boşluk ve Türkçe karakter olmaz).</div>';return}
    btn.disabled=true;
    var pr=mode==='signup'?sb.auth.signUp({email:em,password:pw,options:{data:le.uname?{username:le.uname}:{}}}):sb.auth.signInWithPassword({email:em,password:pw});
    pr.then(function(r){
      btn.disabled=false;
      if(r.error){$('#am').innerHTML='<div class="msg err">'+esc(trErr(r.error.message))+'</div>';return}
      if(mode==='signup'&&!r.data.session){$('#am').innerHTML='<div class="msg ok">Kayıt alındı. E-postana gelen doğrulama bağlantısına tıkla, sonra giriş yap.</div>';return}
      U=r.data.user||(r.data.session&&r.data.session.user);migrateGuest().then(function(){go('#/train')});
    },function(){btn.disabled=false;$('#am').innerHTML='<div class="msg err">Bağlantı hatası. Tekrar dene.</div>'});
  };
}
function renderForgot(){
  APP.innerHTML='<div class="authbox"><h2>Şifremi unuttum</h2><p class="mut">Kayıt olurken kullandığın e-postayı yaz. Şifreni yenilemen için sana bir bağlantı gönderilir.</p><form id="ff"><div class="field"><label for="fe">E-posta</label><input id="fe" type="email" autocomplete="email" required></div><div id="fm"></div><button class="pill p" id="fb" type="submit">Bağlantı gönder</button></form><p class="mut" style="font-size:13px;margin-top:16px">E-postanı da mı hatırlamıyorsun? Kayıt olurken kullandığın adreslere (okul, iş, kişisel) bak. Gelen kutusunda “IELTS Planet” veya Supabase adıyla bir doğrulama e-postası arayabilirsin.</p><a class="pill sm" style="margin-top:10px" href="#/auth">← Girişe dön</a></div>';
  $('#ff').onsubmit=function(e){
    e.preventDefault();
    if(!sb){$('#fm').innerHTML='<div class="msg err">Hesap servisine bağlanılamadı.</div>';return}
    var b=$('#fb');b.disabled=true;
    sb.auth.resetPasswordForEmail($('#fe').value.trim(),{redirectTo:location.origin+location.pathname}).then(function(r){
      b.disabled=false;
      if(r.error){$('#fm').innerHTML='<div class="msg err">'+esc(trErr(r.error.message))+'</div>';return}
      $('#fm').innerHTML='<div class="msg ok">Bu e-posta ile bir hesap varsa, şifre yenileme bağlantısı gönderildi. Gelen kutunu ve istenmeyen klasörünü kontrol et.</div>';
    },function(){b.disabled=false;$('#fm').innerHTML='<div class="msg err">Bağlantı hatası. Tekrar dene.</div>'});
  };
}
function recoveryModal(){
  modal('<h3>Yeni şifre belirle</h3><form id="rpf"><div class="field"><label for="rp">Yeni şifre</label><input id="rp" type="password" minlength="6" autocomplete="new-password" required></div><div id="rpm"></div><div class="row"><button class="pill sm p" type="submit">Kaydet</button></div></form>',function(m){
    $('#rpf',m).onsubmit=function(ev){ev.preventDefault();sb.auth.updateUser({password:$('#rp',m).value}).then(function(r){if(r.error){$('#rpm',m).innerHTML='<div class="msg err">'+esc(trErr(r.error.message))+'</div>';return}closeModal();go('#/account')},function(){$('#rpm',m).innerHTML='<div class="msg err">Bağlantı hatası.</div>'})};
  });
}
function trErr(m){
  m=String(m||'');
  if(/Invalid login/i.test(m))return 'Kullanıcı adı/e-posta veya şifre hatalı.';
  if(/invalid.*email|email.*invalid|validate/i.test(m))return 'Bu kullanıcı adı veya e-posta kabul edilmedi. Başka bir kullanıcı adı dene.';
  if(/already registered/i.test(m))return 'Bu kullanıcı adı veya e-posta kullanılıyor. Giriş yapmayı dene ya da başka ad seç.';
  if(/Password should/i.test(m))return 'Şifre en az 6 karakter olmalı.';
  if(/rate limit/i.test(m))return 'Çok fazla deneme yapıldı. Biraz sonra tekrar dene.';
  if(/Email not confirmed/i.test(m))return 'E-postanı doğrulaman gerekiyor. Gelen kutunu kontrol et.';
  return m;
}

/* ---------- practice ---------- */
function renderPractice(){
  APP.innerHTML='<h2>Deneme</h2><p class="mut" style="margin-top:-6px">Burası gerçek IELTS bilgisayar sınavı ekranıdır. Süre, kurallar ve ekran sınavdaki gibidir. Öğrenmek ve konuları çalışmak için <a href="#/train" style="color:var(--blue);font-weight:700">Alıştırma</a> bölümünü kullan.</p><div class="row"><span class="mut">Set:</span><select class="sel" id="wk"></select>'+(U?'':'<span class="badge">Misafir: ilerleme bu tarayıcıda kalır</span>')+'</div><div class="kinds" id="ks"></div>';
  loadWeeks().then(function(ws){
    ws=ws.filter(function(w){return !w.planOnly});
    var cur=sessionStorage.getItem('ip:wk');if(!cur){var nd=ws.filter(function(w){return ['reading','listening','writing'].some(function(k){var d=peekDraft('exam:'+k+':'+w.id);return !(d&&d.done)})})[0];cur=(nd||ws[ws.length-1]).id}
    $('#wk').innerHTML=ws.map(function(w){return '<option value="'+w.id+'"'+(w.id===cur?' selected':'')+'>'+esc(w.title)+' · '+esc(w.dates)+'</option>'}).join('');
    $('#wk').onchange=function(){sessionStorage.setItem('ip:wk',this.value);drawKinds()};
    drawKinds();
  });
  function drawKinds(){
    var wk=$('#wk').value,h='';
    ['reading','listening','writing','speaking'].forEach(function(k){
      var d=k==='speaking'?null:peekDraft('exam:'+k+':'+wk);
      h+='<div class="kind"><h3>'+KINDS[k].t+(d&&!d.done?' <span class="badge">Devam ediyor</span>':'')+'</h3><div class="meta">'+KINDS[k].m+'</div><div class="row">'+
      '<a class="pill p" href="#/test/'+k+'/'+wk+'">'+(d&&!d.done?'Devam et':'Başla')+'</a>'+(k==='writing'||k==='speaking'?'<a class="pill" href="#/feedback">Geri bildirim al</a>':'')+(d&&!d.done?'<button class="pill" data-rs="'+k+'">Baştan başla</button>':'')+'</div></div>';
    });
    $('#ks').innerHTML=h;
    ['reading','listening'].forEach(function(k){loadKind(wk,k).then(function(d){
      var n=(k==='reading'?d.passages:d.sections).length;if(n<2||$('#wk').value!==wk)return;
      var b=$$('.kind',$('#ks'))[k==='reading'?0:1];if(!b)return;
      var m=document.createElement('div');m.style.cssText='margin-top:10px;padding-top:10px;border-top:1px solid #e5e7eb';
      m.innerHTML='<div class="meta" style="margin-bottom:6px"><b>Hızlı parça</b> · '+(k==='reading'?'Tek pasaj, gerçek sınav ekranı, süre 20 dk':'Tek bölüm, kayıt bir kez çalar (yaklaşık 4–5 dk)')+'</div><div class="row">'+Array.apply(null,Array(n)).map(function(_,i){var dd=peekDraft('exam:'+k+':'+wk+'~'+(i+1));return '<a class="pill'+(dd&&!dd.done?' p':'')+'" href="#/test/'+k+'/'+wk+'~'+(i+1)+'">Part '+(i+1)+(dd&&!dd.done?' · devam':'')+'</a>'}).join('')+'</div>';
      b.appendChild(m)},function(){})});
    $$('[data-rs]',$('#ks')).forEach(function(b){b.onclick=function(){var k=b.getAttribute('data-rs');confirmBox('Baştan başlansın mı?','Kayıtlı cevapların silinecek.','Baştan başla',function(){delDraft('exam:'+k+':'+wk);go('#/test/'+k+'/'+wk)})}});
  }
}

/* ---------- history ---------- */
function renderHistory(){
  APP.innerHTML='<h2>Geçmişim</h2><div id="hl" class="mut">Yükleniyor…</div>';
  listAttempts().then(function(l){
    if(!l.length){$('#hl').innerHTML='Henüz kayıt yok. <a href="#/train" style="color:var(--blue);font-weight:700">Bir alıştırma yap</a>.';return}
    var h='<table class="t"><tr><th>Tarih</th><th>Bölüm</th><th>Set</th><th>Skor</th><th>Band</th><th></th></tr>';
    l.forEach(function(a){var d=new Date(a.created_at);h+='<tr><td>'+d.toLocaleDateString('tr-TR')+' '+pad(d.getHours())+':'+pad(d.getMinutes())+'</td><td>'+esc(KINDS[a.kind]?KINDS[a.kind].t:({quiz:'Kelime quizi',cards:'Flashcard',mini:'Mini okuma',drill:'Alıştırma'}[a.kind]||a.kind))+'</td><td>'+esc(a.week)+'</td><td>'+(a.score!=null?a.score+'/'+a.total:'–')+'</td><td><b>'+(a.band!=null?Number(a.band).toFixed(1):'–')+'</b></td><td><button class="pill sm" data-d="'+esc(a.id)+'">Sil</button></td></tr>'});
    $('#hl').className='';$('#hl').innerHTML='<div style="overflow-x:auto">'+h+'</table></div>';
    $$('[data-d]',$('#hl')).forEach(function(b){b.onclick=function(){var id=b.getAttribute('data-d');confirmBox('Deneme silinsin mi?','Bu işlem geri alınamaz.','Sil',function(){delAttempt(id).then(renderHistory)})}});
  });
}

/* ---------- listening audio (real recordings) ---------- */
var SP={on:false,id:0},LA={a:null,t:null},LS_TOK=0;
function stopAudio(){
  try{if(window.speechSynthesis)speechSynthesis.cancel()}catch(e){}
  LS_TOK++;
  if(LA.t){clearTimeout(LA.t);LA.t=null}
  if(LA.a){try{LA.a.pause()}catch(e){}LA.a.ontimeupdate=null;LA.a.onended=null;LA.a=null}
  var b=document.getElementById('lsb');if(b)b.remove();
}
function stopAll(){stopAudio();if(EX&&EX.clock){clearInterval(EX.clock);EX.clock=null}if(EX&&EX.tick){clearInterval(EX.tick);EX.tick=null}}
function stopSpeech(){stopAudio()}
function lsBanner(t){
  var b=document.getElementById('lsb');
  if(!b){b=document.createElement('div');b.id='lsb';b.className='lsb';var xr=$('#xr');if(xr)xr.appendChild(b);else return}
  b.textContent=t;
}
function lsPrompt(pi){
  if(!EX||EX.kind!=='listening'||EX.done)return;
  var p=EX.parts[pi];if(!p||EX.played[pi])return;
  var first=!Object.keys(EX.played).length;
  xdlg('<h4>'+esc(p.title)+'</h4><p>'+(first?'Put on your headphones and set a comfortable volume. ':'')+'You will hear the recording once only. It starts as soon as you press Start, and it cannot be paused.</p><p style="font-size:13px;color:#555">'+esc(p.section.context||'')+'</p>','<button data-a="exit">Exit</button><button class="dk" data-a="go">Start</button>',function(a){if(a==='exit'){persist();go('#/practice')}else lsPlay(pi)});
}
function lsPlay(pi){
  var sec=EX.parts[pi].section;EX.played[pi]=true;
  stopAudio();
  if(sec.script&&!sec.audio)return lsSpeak(pi,sec);
  var a=new Audio();a.preload='auto';LA.a=a;
  var started=false,endT=sec.end;
  function begin(){
    if(started)return;started=true;
    try{a.currentTime=sec.start||0}catch(e){}
    var pr=a.play();if(pr&&pr.catch)pr.catch(function(){lsBanner('Audio could not start. Check your connection and sound, then reload this part.');EX.played[pi]=false});
  }
  a.addEventListener('loadedmetadata',begin);
  a.addEventListener('canplay',begin);
  a.ontimeupdate=function(){
    if(a.currentTime>=endT-0.2)lsDone(pi);
  };
  a.onended=function(){lsDone(pi)};
  a.onerror=function(){lsBanner('The recording could not be loaded. Check your internet connection.');EX.played[pi]=false};
  a.src=sec.audio;a.load();
}
function lsSpeak(pi,sec){
  var tok=LS_TOK,lines=[],sp=sec.speakers||['A'];
  sec.script.forEach(function(l){String(l.t).split(/(?<=[.!?])\s+/).forEach(function(x){if(x.trim())lines.push({s:l.s,t:x.trim()})})});
  LA.a={pause:function(){try{speechSynthesis.cancel()}catch(e){}},ontimeupdate:null,onended:null};
  if(!(window.speechSynthesis&&window.SpeechSynthesisUtterance)){lsBanner('This browser has no speech. Open the page in Chrome, Edge or Safari.');EX.played[pi]=false;return}
  var vs=speechSynthesis.getVoices().filter(function(v){return /^en[-_]/i.test(v.lang)}),i=0;
  if(!vs.length)lsBanner('No English voice was found on this device. The recording may be silent. Use Chrome, Edge or Safari with an English voice installed.');
  function vFor(s){var k=Math.max(0,sp.indexOf(s));return vs.length?vs[k%vs.length]:null}
  function next(){
    if(tok!==LS_TOK)return;
    if(i>=lines.length){lsDone(pi);return}
    var l=lines[i++],u=new SpeechSynthesisUtterance(l.t),k=Math.max(0,sp.indexOf(l.s));
    u.lang='en-GB';u.rate=0.92;u.pitch=sp.length>1?(k%2?0.8:1.15):1;var v=vFor(l.s);if(v){u.voice=v;u.lang=v.lang}
    var gone=false;function adv(d){if(gone)return;gone=true;clearTimeout(wd);setTimeout(next,d)}
    var wd=setTimeout(function(){adv(0)},Math.max(4000,l.t.length*160));
    u.onend=function(){adv(l.t.length>60?250:150)};u.onerror=function(){adv(50)};
    speechSynthesis.speak(u);
  }
  speechSynthesis.cancel();setTimeout(next,200);
}
function lsDone(pi){
  if(!LA.a)return;
  LA.a.ontimeupdate=null;LA.a.onended=null;try{LA.a.pause()}catch(e){}
  var last=pi>=EX.parts.length-1;
  lsBanner('That is the end of the recording. You now have 30 seconds to check your answers.');
  if(LA.t)clearTimeout(LA.t);
  LA.t=setTimeout(function(){
    LA.t=null;var b=document.getElementById('lsb');if(b)b.remove();
    if(!EX||EX.done)return;
    if(last){confirmSubmit();return}
    if(EX.part!==pi)return;
    goPart(pi+1);
  },30000);
}

/* ---------- exam: build structure ---------- */
function ico(n){
  var m={wifi:'<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r=".8"/>',bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',edit:'<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',vol:'<path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',bat:'<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2M6 10v4M10 10v4"/>',bm:'<path d="M6 3h12v18l-6-4-6 4z"/>',left:'<path d="M19 12H5M12 5l-7 7 7 7"/>',right:'<path d="M5 12h14M12 5l7 7-7 7"/>',kb:'<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'};
  return '<svg viewBox="0 0 24 24">'+(m[n]||'')+'</svg>';
}
function buildParts(kind,data,draft){
  var parts=[],n=0;
  if(kind==='reading'){
    data.passages.forEach(function(p,i){
      var g=p.groups,a=g[0].from,b=g[g.length-1].to;
      parts.push({title:'Part '+(i+1),instr:'Read the text and answer questions '+a+'–'+b+'.',passage:p,groups:g,from:a,to:b});
    });
  }else if(kind==='listening'){
    data.sections.forEach(function(s,i){
      var g=s.groups,a=g[0].from,b=g[g.length-1].to;
      parts.push({title:'Part '+(i+1),instr:'Listen and answer questions '+a+'–'+b+'.',section:s,groups:g,from:a,to:b});
    });
  }else if(kind==='writing'){
    var t2=data.task2[(draft&&draft.t2!=null)?draft.t2:0];
    parts.push({title:'Part 1',instr:'You should spend about '+data.task1.minutes+' minutes on this task. Write at least '+data.task1.minWords+' words.',w:data.task1,wid:'t1',chart:data.task1.chart});
    parts.push({title:'Part 2',instr:'You should spend about '+t2.minutes+' minutes on this task. Write at least '+t2.minWords+' words.',w:t2,wid:'t2'});
  }
  return parts;
}
function startExam(kind,week){
  if(kind==='speaking'){return startSpeaking(week)}
  document.body.classList.add('inexam');
  APP.innerHTML='<div style="display:grid;place-items:center;height:100vh;font-family:Arial">Yükleniyor…</div>';
  Promise.all([loadKind(week,kind),loadDraft('exam:'+kind+':'+week)]).then(function(r){
    var data=r[0],draft=r[1];
    if(draft&&draft.done)draft=null;
    if(FRESH_START){draft=null;FRESH_START=false}
    if(draft&&draft.ans&&(Object.keys(draft.ans).length||draft.rem!=null)&&(draft.fresh!==true)){
      // resume silently (answers and remaining time kept)
    }
    var t2=draft&&draft.t2!=null?draft.t2:Math.floor(Math.random()*(data.task2?data.task2.length:1));
    var parts=buildParts(kind,data,{t2:t2});
    var all=[];
    if(kind==='writing'){parts.forEach(function(p){all.push(p.wid)})}
    else parts.forEach(function(p,pi){p.groups.forEach(function(g){g.items.forEach(function(it){all.push(it.n)})});});
    var mins=kind==='writing'?60:parseInt(data.minutes,10)||60;
    EX={kind:kind,week:week,data:data,parts:parts,all:all,t2:t2,ans:draft&&draft.ans||{},flags:draft&&draft.flags||{},notes:draft&&draft.notes||[],
        cur:draft&&draft.cur!=null?draft.cur:all[0],part:0,rem:draft&&draft.rem!=null?draft.rem:mins*60,total:mins*60,theme:(draft&&draft.theme)||'',ts:(draft&&draft.ts2)||0,done:false,panel:null,played:{}};
    EX.part=partOf(EX.cur);
    EX.endAt=Date.now()+EX.rem*1000;
    drawExam();lsPrompt(EX.part);
    EX.tick=setInterval(timerTick,1000);
    EX.clock=setInterval(function(){var c=$('#xclk');if(c){var d=new Date();c.textContent=pad(d.getHours())+':'+pad(d.getMinutes())}},15000);
  },function(){APP.innerHTML='<div style="padding:40px;font-family:Arial">Set yüklenemedi. <a href="#/practice">Geri dön</a></div>'});
}
function partOf(n){
  for(var i=0;i<EX.parts.length;i++){
    var p=EX.parts[i];
    if(EX.kind==='writing'){if(p.wid===n)return i}
    else if(n>=p.from&&n<=p.to)return i;
  }
  return 0;
}
function persist(){
  if(!EX||EX.done)return;
  EX.rem=Math.max(0,Math.round((EX.endAt-Date.now())/1000));
  saveDraft('exam:'+EX.kind+':'+EX.week,{ans:EX.ans,flags:EX.flags,notes:EX.notes,cur:EX.cur,rem:EX.rem,theme:EX.theme,t2:EX.t2,done:false});
}
var pT=null;
function persistSoon(){clearTimeout(pT);pT=setTimeout(persist,1200)}

/* ---------- exam: time ---------- */
function remText(s){
  if(s<=0)return '0 seconds remaining';
  var m=Math.floor(s/60),sec=s%60;
  if(s>=180)return Math.ceil(s/60)+' minutes remaining';
  var out=[];
  if(m)out.push(m+(m===1?' minute':' minutes'));
  if(sec)out.push(sec+(sec===1?' second':' seconds'));
  return out.join(', ')+' remaining';
}
function timerTick(){
  if(!EX||EX.done)return;
  var s=Math.max(0,Math.round((EX.endAt-Date.now())/1000));
  var e=$('#xrem');if(e)e.textContent=remText(s);
  var h=$('.xh');if(h)h.classList.toggle('warn',s<=300);
  if(s%15===0)persist();
  if(s<=0){timeUp()}
}
function timeUp(){
  if(!EX||EX.done)return;
  clearInterval(EX.tick);EX.tick=null;
  xdlg('<h4>Time is up</h4><p>Your answers have been submitted.</p>','<button class="dk" data-a="ok">OK</button>',function(){finish()});
}

/* ---------- exam: draw ---------- */
function who(){return U?dispName().slice(0,14):'guest'}
function drawExam(){
  var p=EX.parts[EX.part];
  var h='<div class="xroot '+EX.theme+'" id="xr">';
  h+='<header class="xh"><div class="id"><span class="xl"><img src="img/mark.svg" alt=""><b>ielts</b><i>planet</i></span><div class="who"><b>'+esc(who())+'</b><span id="xrem">'+remText(Math.max(0,Math.round((EX.endAt-Date.now())/1000)))+'</span></div></div><div class="ico"><button aria-label="Wi-Fi">'+ico('wifi')+'</button><button aria-label="Notifications">'+ico('bell')+'</button><button id="b-opt" aria-label="Options">'+ico('menu')+'</button>'+(EX.kind==='writing'?'':'<button id="b-nt" aria-label="Notes">'+ico('edit')+'</button>')+'</div></header>';
  h+='<div class="xbody"><div class="xcol" id="xcol">'+partHTML(p)+'</div><div id="xpanel"></div></div>';
  h+='<div class="xnav"><div class="xarr"><button id="b-prev" aria-label="Previous">'+ico('left')+'</button><button id="b-next" aria-label="Next">'+ico('right')+'</button></div><div class="seg" id="xseg"></div><div class="pn" id="xpn"></div></div>';
  var d=new Date();
  h+='<footer class="xf"><div class="xb"><img src="img/mark.svg" alt="">practice platform</div><div class="rt"><span class="clk" id="xclk">'+pad(d.getHours())+':'+pad(d.getMinutes())+'</span>'+ico('bat')+ico('wifi')+'<button id="b-vol" aria-label="Volume">'+ico('vol')+'</button><button id="b-reset" aria-label="Restart test" title="Restart test">&#8634; Restart</button><button id="b-exit">Exit</button></div></footer></div>';
  APP.innerHTML=h;
  wireExam();refreshNav();
  var q=currentInput();if(q&&document.activeElement===document.body){/* no autofocus to keep flow natural */}
}
function xdlg(body,btns,cb){
  var d=document.createElement('div');d.className='xdlg';d.innerHTML='<div class="bx">'+body+'<div class="bt">'+btns+'</div></div>';
  document.body.appendChild(d);
  d.addEventListener('click',function(e){var a=e.target.getAttribute&&e.target.getAttribute('data-a');if(a){d.remove();if(cb)cb(a)}});
}
function partHTML(p){
  var h='<div class="pb"><b>'+esc(p.title)+'</b>'+esc(p.instr)+'</div>';
  if(EX.kind==='reading'){
    h+='<div class="xmain" id="xmain"><div class="pane l" id="pl"><h4>'+esc(p.passage.title)+'</h4>'+p.passage.paras.map(function(a){return '<p class="pa">'+(a.l?'<span class="pl">'+esc(a.l)+'</span>':'')+esc(a.t)+'</p>'}).join('')+'</div><div class="gut" id="gut"><i>&harr;</i></div><div class="pane r" id="pr">'+groupsHTML(p)+'</div></div>';
  }else if(EX.kind==='listening'){
    h+='<div class="solo" id="pr"><div style="font-size:13px;color:#555;margin:0 0 8px">'+esc(p.section.context||'')+'</div>'+groupsHTML(p)+'</div>';
  }else{
    var w=p.w,tx=(EX.ans[p.wid]||'');
    h+='<div class="xmain" id="xmain"><div class="pane l" id="pl"><p style="font-weight:700">'+esc(w.prompt)+'</p>'+(p.wid==='t1'?chartSVG(p.chart):(w.hint?'<p style="color:#555;font-size:14px">'+esc(w.hint)+'</p>':''))+'</div><div class="gut" id="gut"><i>&harr;</i></div><div class="pane r" id="pr"><div class="xq cur" data-n="'+p.wid+'" style="padding-right:30px"><textarea class="wrbox" id="wt" spellcheck="false" aria-label="Your answer">'+esc(tx)+'</textarea><div class="wc" id="wc">Words: '+wordCount(tx)+'</div><button class="bm" data-bm="'+p.wid+'" aria-label="Flag">'+ico('bm')+'</button></div></div></div>';
  }
  return h;
}
function wordCount(t){var m=String(t||'').trim().match(/\S+/g);return m?m.length:0}
function chartSVG(c){
  if(!c)return '';
  var W=560,H=300,L=52,B=70,T=48,R=14,pw=W-L-R,ph=H-T-B;
  var max=0;c.series.forEach(function(s){s.values.forEach(function(v){if(v>max)max=v})});
  var step=max>400?100:max>200?50:max>100?20:max>40?10:max>20?5:2;var top=Math.ceil(max/step)*step;
  var cols=['#2b2b2b','#8a8a8a','#cfcfcf'];
  var s='<svg class="chart" viewBox="0 0 '+W+' '+H+'" width="100%" role="img" aria-label="'+esc(c.title)+'" font-family="Arial" font-size="11"><text x="'+W/2+'" y="16" text-anchor="middle" font-weight="700" font-size="13">'+esc(c.title.length>70?c.title.slice(0,70)+'…':c.title)+'</text>';
  for(var v=0;v<=top;v+=step){var y=T+ph-ph*v/top;s+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" stroke="#999" stroke-width=".7"/><text x="'+(L-6)+'" y="'+(y+4)+'" text-anchor="end">'+v+'</text>'}
  s+='<text transform="translate(12 '+(T+ph/2)+') rotate(-90)" text-anchor="middle">'+esc(c.unit||'')+'</text>';
  var gw=pw/c.categories.length,bw=Math.min(24,(gw-14)/c.series.length);
  c.categories.forEach(function(cat,i){
    var x0=L+gw*i+(gw-bw*c.series.length)/2;
    c.series.forEach(function(se,j){var hh=ph*se.values[j<se.values.length?i:0]/top;s+='<rect x="'+(x0+bw*j)+'" y="'+(T+ph-hh)+'" width="'+bw+'" height="'+hh+'" fill="'+cols[j%3]+'"/>'});
    s+='<text x="'+(L+gw*i+gw/2)+'" y="'+(T+ph+16)+'" text-anchor="middle">'+esc(cat)+'</text>';
  });
  var lx=L;c.series.forEach(function(se,j){s+='<rect x="'+lx+'" y="'+(H-24)+'" width="10" height="10" fill="'+cols[j%3]+'"/><text x="'+(lx+14)+'" y="'+(H-15)+'">'+esc(se.name)+'</text>';lx+=24+se.name.length*6.2});
  return s+'</svg>';
}
function boldInstr(t){return esc(t).replace(/(ONE WORD AND\/OR A NUMBER|ONE WORD ONLY|NO MORE THAN [A-Z]+ WORDS?( AND\/OR A NUMBER)?|ONE WORD|TWO WORDS|THREE WORDS|FIVE|ONE|TWO|THREE)/g,'<b>$1</b>')}
function bmBtn(n){return '<button class="bm" data-bm="'+n+'" aria-label="Flag question '+n+'">'+ico('bm')+'</button>'}
function qcls(n){return 'xq'+(EX.cur===n?' cur':'')+(EX.flags[n]?' fl':'')}
function groupsHTML(p){
  var h='';
  p.groups.forEach(function(g){
    h+='<div class="grp" data-g="'+g.from+'"><div class="gi">Questions '+g.from+(g.to!==g.from?'–'+g.to:'')+'</div><div class="gt">'+boldInstr(g.instr)+'</div>';
    if(g.type==='gap'){
      if(g.pre){
        var t=esc(g.pre).replace(/\((\d+)\)\s*_{3,}/g,function(m,n){return '<input class="gap" data-n="'+n+'" placeholder="'+n+'" value="'+esc(EX.ans[n]||'')+'" autocomplete="off" spellcheck="false">'});
        h+='<div class="pre">'+t+'</div>';
      }else{
        g.items.forEach(function(it){
          var q=esc(it.q).replace(/_{3,}/,'<input class="gap" data-n="'+it.n+'" placeholder="'+it.n+'" value="'+esc(EX.ans[it.n]||'')+'" autocomplete="off" spellcheck="false">');
          h+='<div class="'+qcls(it.n)+'" data-n="'+it.n+'"><div>'+q+'</div>'+bmBtn(it.n)+'</div>';
        });
      }
    }else if(g.type==='tfng'||g.type==='ynng'){
      var opts=g.type==='tfng'?['TRUE','FALSE','NOT GIVEN']:['YES','NO','NOT GIVEN'];
      g.items.forEach(function(it){
        h+='<div class="'+qcls(it.n)+'" data-n="'+it.n+'"><div><span class="qn box">'+it.n+'</span>'+esc(it.q)+'</div>'+opts.map(function(o){return '<label class="opt"><input type="radio" name="q'+it.n+'" data-n="'+it.n+'" value="'+o+'"'+(EX.ans[it.n]===o?' checked':'')+'>'+o+'</label>'}).join('')+bmBtn(it.n)+'</div>';
      });
    }else if(g.type==='mcq'){
      g.items.forEach(function(it){
        h+='<div class="'+qcls(it.n)+'" data-n="'+it.n+'"><div><span class="qn box">'+it.n+'</span>'+esc(it.q)+'</div>'+it.o.map(function(o,i){var L='ABCDEFGHIJKL'[i];return '<label class="opt"><input type="radio" name="q'+it.n+'" data-n="'+it.n+'" value="'+L+'"'+(EX.ans[it.n]===L?' checked':'')+'>'+esc(o)+'</label>'}).join('')+bmBtn(it.n)+'</div>';
      });
    }else if(g.type==='match'||g.type==='headings'){
      var chips=g.type==='headings'?g.headings.map(function(x){return {v:x.id,t:x.id+'  '+x.t}}):(g.legend?g.legend.map(function(x,i){return {v:g.options[i],t:x}}):g.options.map(function(o){return {v:o,t:o}}));
      h+='<div class="hlp">'+ico('kb')+'Help</div><div class="dd"><div class="col">';
      g.items.forEach(function(it){
        var lab=g.type==='headings'?'Paragraph '+it.p:esc(it.q);
        h+='<div class="'+qcls(it.n)+' dr" data-n="'+it.n+'" style="padding:4px 40px 4px 0"><span>'+lab+'</span><span class="drop" data-n="'+it.n+'">'+dropText(g,chips,it.n)+'</span>'+bmBtn(it.n)+'</div>';
      });
      h+='</div><div class="col" data-chips="'+g.from+'">'+chips.map(function(c){return '<span class="dch" draggable="true" data-v="'+esc(c.v)+'">'+esc(c.t)+'</span>'}).join('')+'</div></div>';
      g._chips=chips;
    }
    h+='</div>';
  });
  return h;
}
function dropText(g,chips,n){
  var v=EX.ans[n];if(!v)return n;
  var c=(chips||g._chips||[]).filter(function(x){return x.v===v})[0];
  return esc(c?c.t:v);
}
function chipsFor(g){
  if(g.type==='headings')return g.headings.map(function(x){return {v:x.id,t:x.id+'  '+x.t}});
  return g.legend?g.legend.map(function(x,i){return {v:g.options[i],t:x}}):g.options.map(function(o){return {v:o,t:o}});
}

/* ---------- exam: wiring ---------- */
function setAns(n,v){
  if(v===''||v==null)delete EX.ans[n];else EX.ans[n]=v;
  EX.cur=n;refreshNav();persistSoon();
}
function isFlagged(n){return !!EX.flags[n]}
function toggleFlag(n){
  if(EX.flags[n])delete EX.flags[n];else EX.flags[n]=true;
  var q=$('.xq[data-n="'+n+'"]');if(q)q.classList.toggle('fl',!!EX.flags[n]);
  refreshNav();persistSoon();
}
function setCur(n,noscroll){
  EX.cur=n;
  $$('.xq').forEach(function(e){e.classList.toggle('cur',e.getAttribute('data-n')==String(n))});
  refreshNav();
}
function currentInput(){
  var q=$('.xq[data-n="'+EX.cur+'"] input.gap, input.gap[data-n="'+EX.cur+'"], .wrbox');
  return q;
}
function wireExam(){
  var xr=$('#xr');
  xr.addEventListener('input',function(e){
    var t=e.target;
    if(t.classList.contains('gap')){setAns(parseInt(t.getAttribute('data-n'),10),t.value.trim()===''?'':t.value);setCur(parseInt(t.getAttribute('data-n'),10))}
    else if(t.id==='wt'){var wid=EX.parts[EX.part].wid;EX.ans[wid]=t.value;$('#wc').textContent='Words: '+wordCount(t.value);refreshNav();persistSoon()}
  });
  xr.addEventListener('change',function(e){var t=e.target;if(t.type==='radio'){var n=parseInt(t.getAttribute('data-n'),10);setAns(n,t.value);setCur(n)}});
  xr.addEventListener('focusin',function(e){var t=e.target;if(t.classList&&t.classList.contains('gap'))setCur(parseInt(t.getAttribute('data-n'),10))});
  xr.addEventListener('click',onClick);
  wireDnD();wireGutter();wireHighlight();
  var bo=$('#b-opt');if(bo)bo.onclick=function(){togglePanel('opt')};
  var bn=$('#b-nt');if(bn)bn.onclick=function(){togglePanel('notes')};
  $('#b-reset').onclick=function(){
    xdlg('<h4>Restart this test?</h4><p>All your answers and the remaining time will be deleted. The test will start again from the beginning.</p>','<button data-a="no">Cancel</button><button class="dk" data-a="yes">Restart</button>',function(a){
      if(a!=='yes')return;
      var k=EX.kind,w=EX.week;stopAll();delDraft('exam:'+k+':'+w);EX.done=true;EX=null;FRESH_START=true;startExam(k,w);
    });
  };
  $('#b-exit').onclick=function(){
    xdlg('<h4>Exit practice?</h4><p>Your answers and remaining time are saved. You can continue later from any computer.</p>','<button data-a="no">Cancel</button><button class="dk" data-a="yes">Exit</button>',function(a){if(a==='yes'){persist();go('#/practice')}});
  };
  $('#b-vol').onclick=function(){xdlg('<h4>Volume</h4><p>Use your device volume controls to change the volume.</p>','<button class="dk" data-a="ok">OK</button>')};
  $('#b-prev').onclick=function(){stepQ(-1)};
  $('#b-next').onclick=function(){stepQ(1)};
}
function onClick(e){
  var t=e.target;
  var bm=t.closest&&t.closest('[data-bm]');
  if(bm){toggleFlag(bm.getAttribute('data-bm')==='t1'||bm.getAttribute('data-bm')==='t2'?bm.getAttribute('data-bm'):parseInt(bm.getAttribute('data-bm'),10));return}
  var pt=t.closest&&t.closest('[data-part]');
  if(pt){goPart(parseInt(pt.getAttribute('data-part'),10));return}
  var nb=t.closest&&t.closest('[data-q]');
  if(nb){var v=nb.getAttribute('data-q');goQ(EX.kind==='writing'?v:parseInt(v,10));return}
  var q=t.closest&&t.closest('.xq');
  if(q&&!(t.closest('[data-bm]'))){var n=q.getAttribute('data-n');setCur(EX.kind==='writing'?n:parseInt(n,10))}
  var dc=t.closest&&t.closest('.dch');
  if(dc){$$('.dch.sel').forEach(function(x){x.classList.remove('sel')});dc.classList.add('sel');return}
  var dp=t.closest&&t.closest('.drop');
  if(dp){
    var n2=parseInt(dp.getAttribute('data-n'),10),sel=$('.dch.sel');
    if(sel){placeChip(n2,sel.getAttribute('data-v'),dp);sel.classList.remove('sel')}
    else if(EX.ans[n2]){setAns(n2,'');dp.classList.remove('f');dp.textContent=n2}
    setCur(n2);return;
  }
}
function placeChip(n,v,dropEl){
  var gEl=dropEl.closest('.grp');var gf=parseInt(gEl.getAttribute('data-g'),10);
  var g=EX.parts[EX.part].groups.filter(function(x){return x.from===gf})[0];
  var chips=chipsFor(g);var c=chips.filter(function(x){return x.v===v})[0];
  setAns(n,v);dropEl.classList.add('f');dropEl.textContent=c?c.t:v;
}
function wireDnD(){
  var xr=$('#xr');
  xr.addEventListener('dragstart',function(e){var c=e.target.closest&&e.target.closest('.dch');if(c){e.dataTransfer.setData('text/plain',c.getAttribute('data-v'));e.dataTransfer.effectAllowed='copy'}});
  xr.addEventListener('dragover',function(e){var d=e.target.closest&&e.target.closest('.drop');if(d){e.preventDefault();d.classList.add('over')}});
  xr.addEventListener('dragleave',function(e){var d=e.target.closest&&e.target.closest('.drop');if(d)d.classList.remove('over')});
  xr.addEventListener('drop',function(e){var d=e.target.closest&&e.target.closest('.drop');if(!d)return;e.preventDefault();d.classList.remove('over');var v=e.dataTransfer.getData('text/plain');if(v){var n=parseInt(d.getAttribute('data-n'),10);placeChip(n,v,d);setCur(n)}});
}
function wireGutter(){
  var gut=$('#gut'),pl=$('#pl');if(!gut||!pl)return;
  var drag=false;
  gut.addEventListener('mousedown',function(e){drag=true;e.preventDefault()});
  document.addEventListener('mousemove',function(e){if(!drag)return;var m=$('#xmain');if(!m)return;var r=m.getBoundingClientRect();var pct=Math.max(25,Math.min(75,(e.clientX-r.left)/r.width*100));pl.style.flex='0 0 '+pct+'%'});
  document.addEventListener('mouseup',function(){drag=false});
}

/* ---------- exam: navigation ---------- */
function allNums(){return EX.all}
function stepQ(d){
  var a=allNums(),i=a.indexOf(EX.cur);
  var j=i+d;
  if(j<0)return;
  if(j>=a.length){confirmSubmit();return}
  goQ(a[j]);
}
function goPart(i){
  if(i===EX.part)return;
  stopSpeech();
  var p=EX.parts[i];EX.part=i;EX.cur=EX.kind==='writing'?p.wid:p.from;
  $('#xcol').innerHTML=partHTML(p);
  wireAfterPart();refreshNav();persist();
}
function wireAfterPart(){wireGutter();wireHighlight();lsPrompt(EX.part)}
function goQ(n){
  var pi=partOf(n);
  if(pi!==EX.part){goPart(pi)}
  EX.cur=n;
  setCur(n);
  var q=$('.xq[data-n="'+n+'"]')||$('input.gap[data-n="'+n+'"]');
  if(q){var sc=q.closest('.pane.r,.solo');if(q.scrollIntoView)q.scrollIntoView({block:'center'});var inp=q.matches&&q.matches('input')?q:q.querySelector('input.gap,textarea');if(inp)inp.focus({preventScroll:true})}
  var w=$('#wt');if(w&&EX.kind==='writing')w.focus();
}
function answered(n){var v=EX.ans[n];return v!=null&&String(v).trim()!==''}
function refreshNav(){
  if(!EX)return;
  var seg=$('#xseg'),pn=$('#xpn');if(!seg||!pn)return;
  var sh='',ph='';
  EX.parts.forEach(function(p,pi){
    var nums=EX.kind==='writing'?[p.wid]:range(p.from,p.to);
    var done=nums.filter(answered).length;
    nums.forEach(function(n){sh+='<i class="'+(answered(n)?'a ':'')+(EX.flags[n]?'fl':'')+'"></i>'});
    if(pi===EX.part){
      ph+='<div class="p cur"><button class="pt" data-part="'+pi+'">'+esc(p.title)+'</button>'+(EX.kind==='writing'?'':nums.map(function(n){return '<button class="nb'+(n===EX.cur?' cur':'')+(answered(n)?' ans':'')+(EX.flags[n]?' fl':'')+'" data-q="'+n+'">'+n+'</button>'}).join(''))+(EX.kind==='writing'?'<span class="cnt">'+done+' of 1</span>':'')+'</div>';
    }else ph+='<div class="p"><button class="pt" data-part="'+pi+'">'+esc(p.title)+'</button><span class="cnt">'+done+' of '+nums.length+'</span></div>';
  });
  seg.innerHTML=sh;pn.innerHTML=ph;
  var a=allNums(),i=a.indexOf(EX.cur);
  var pv=$('#b-prev');if(pv)pv.disabled=i<=0;
}
function range(a,b){var r=[];for(var i=a;i<=b;i++)r.push(i);return r}
function confirmSubmit(){
  var tot=EX.all.length,an=EX.all.filter(answered).length,fl=Object.keys(EX.flags).length;
  var unans=tot-an;
  xdlg('<h4>Submit your answers?</h4><p>You have answered '+an+' of '+tot+' '+(EX.kind==='writing'?'tasks':'questions')+'.'+(unans?' '+unans+' unanswered.':'')+(fl?' '+fl+' flagged.':'')+'</p>','<button data-a="no">Review</button><button class="dk" data-a="yes">Submit</button>',function(a){if(a==='yes')finish()});
}

/* ---------- exam: panels (options, notes) ---------- */
function togglePanel(name){
  var pnl=$('#xpanel');
  if(EX.panel===name){EX.panel=null;pnl.innerHTML='';return}
  EX.panel=name;renderPanel();
}
function renderPanel(){
  var pnl=$('#xpanel');
  if(EX.panel==='notes'){
    var h='<div class="panel"><div class="ph">Notes<button data-pc="1" aria-label="Close">&times;</button></div><div class="pc">';
    if(!EX.notes.length)h+='<p style="font-size:13px;color:#444">Select text and choose Note.</p>';
    EX.notes.forEach(function(n,i){h+='<div class="nt"><em>'+esc(n.q)+'</em><textarea data-ni="'+i+'" placeholder="note">'+esc(n.t||'')+'</textarea><a data-nd="'+i+'">Delete</a></div>'});
    pnl.innerHTML=h+'</div></div>';
  }else if(EX.panel==='opt'){
    pnl.innerHTML='<div class="panel"><div class="ph">Options<button data-pc="1" aria-label="Close">&times;</button></div><ul class="opl"><li><button data-op="contrast">Contrast<span>&rsaquo;</span></button></li><li><button data-op="size">Text size<span>&rsaquo;</span></button></li><li><button data-op="help">Test Instructions<span>&rsaquo;</span></button></li></ul></div>';
  }else if(EX.panel==='contrast'||EX.panel==='size'){
    var opts=EX.panel==='contrast'?[['','Black on white'],['cw','White on black'],['cy','Yellow on black']]:[['','Standard'],['ts2','Large'],['ts3','Extra large']];
    var cur=EX.panel==='contrast'?(EX.theme.match(/c[wy]/)||[''])[0]:(EX.theme.match(/ts\d/)||[''])[0];
    pnl.innerHTML='<div class="panel"><div class="ph"><button data-op="back" style="font-size:14px">&lsaquo; Options</button>'+(EX.panel==='contrast'?'Contrast':'Text size')+'<button data-pc="1" aria-label="Close">&times;</button></div><ul class="opl">'+opts.map(function(o){return '<li><button data-set="'+o[0]+'" class="'+(o[0]===cur?'on':'')+'">'+o[1]+'</button></li>'}).join('')+'</ul></div>';
  }else if(EX.panel==='help'){
    pnl.innerHTML='<div class="panel"><div class="ph"><button data-op="back" style="font-size:14px">&lsaquo; Options</button>Test Instructions<button data-pc="1" aria-label="Close">&times;</button></div><div class="pc" style="font-size:13px;line-height:1.6"><p><b>Flag</b> a question with the bookmark icon. Flagged questions show a red mark in the navigation.</p><p><b>Highlight</b> or <b>Notes</b>: select text and choose Note or Highlight from the small popup. To remove a highlight, select it again and choose Clear, or right-click it.</p><p>Drag the divider to resize the two sides. Use the arrows to move between questions.</p></div></div>';
  }else pnl.innerHTML='';
  var p=$('.panel',pnl);if(!p)return;
  p.addEventListener('click',function(e){
    var t=e.target;
    if(t.getAttribute('data-pc')){EX.panel=null;pnl.innerHTML='';return}
    var op=t.closest('[data-op]');if(op){var v=op.getAttribute('data-op');EX.panel=v==='back'?'opt':v;renderPanel();return}
    var st=t.closest('[data-set]');if(st){
      var val=st.getAttribute('data-set');
      var t0=EX.theme.split(' ').filter(Boolean);
      if(EX.panel==='contrast')t0=t0.filter(function(x){return !/^c[wy]$/.test(x)});else t0=t0.filter(function(x){return !/^ts\d$/.test(x)});
      if(val)t0.push(val);EX.theme=t0.join(' ');$('#xr').className='xroot '+EX.theme;persist();renderPanel();return;
    }
    var nd=t.getAttribute('data-nd');if(nd!=null){EX.notes.splice(parseInt(nd,10),1);persist();renderPanel()}
  });
  p.addEventListener('input',function(e){var ni=e.target.getAttribute('data-ni');if(ni!=null){EX.notes[parseInt(ni,10)].t=e.target.value;persistSoon()}});
}

/* ---------- exam: highlight and notes ---------- */
var HL=null;
function wireHighlight(){
  ['pl','pr'].forEach(function(id){
    var el=$('#'+id);if(!el)return;
    // touch / pen: small bar after selecting (no right click on phones)
    el.addEventListener('pointerup',function(e){setTimeout(function(){showHL(el)},e.pointerType==='mouse'?10:250)});
    // mouse: right-click menu, as in the real test (Highlight, Notes, Clear all)
    el.addEventListener('contextmenu',function(e){
      if(e.target.closest&&e.target.closest('textarea,input'))return;
      var sel=window.getSelection(),has=sel&&!sel.isCollapsed&&sel.rangeCount&&el.contains(sel.getRangeAt(0).commonAncestorContainer);
      var onHl=!!(e.target.closest&&e.target.closest('mark.hl'));
      if(!has&&!onHl)return;
      e.preventDefault();showHL(el,e.clientX,e.clientY,has,onHl,e.target.closest('mark.hl'));
    });
  });
}
function hideHL(){$$('.hlbar').forEach(function(b){b.remove()})}
document.addEventListener('mousedown',function(e){if(!e.target.closest||!e.target.closest('.hlbar'))hideHL()});
function showHL(el,x,y,has,onHl,mkEl){
  hideHL();
  var sel=window.getSelection(),r=null,rect=null;
  if(x==null){
    if(!sel||sel.isCollapsed||!sel.rangeCount)return;
    r=sel.getRangeAt(0).cloneRange();if(!el.contains(r.commonAncestorContainer))return;
    if(r.commonAncestorContainer.nodeName==='TEXTAREA')return;
    rect=r.getBoundingClientRect();has=true;onHl=!!el.querySelector('mark.hl');
  }else if(has){r=sel.getRangeAt(0).cloneRange()}
  var bar=document.createElement('div');bar.className='hlbar'+(x!=null?' ctx':'');
  var left=x!=null?x:Math.max(8,Math.min(window.innerWidth-260,rect.left)),top=x!=null?y:Math.max(8,rect.top-44);
  bar.style.left=Math.max(4,Math.min(window.innerWidth-170,left))+'px';bar.style.top=Math.max(4,Math.min(window.innerHeight-150,top))+'px';
  if(x==null){var anyHl=false;$$('mark.hl',el).forEach(function(m){if(r.intersectsNode(m))anyHl=true});
    bar.innerHTML='<button data-h="nt"><i>&#9998;</i>Note</button><button data-h="hl"><i>&#9646;</i>Highlight</button>'+(anyHl?'<button data-h="cl"><i>&times;</i>Clear</button>':'');}
  else bar.innerHTML=(has&&!onHl?'<button data-h="hl">Highlight</button>':'')+(has?'<button data-h="nt">Notes</button>':'')+(onHl&&x!=null?'<button data-h="c1">Clear</button>':'')+(onHl||x==null?'<button data-h="cl">Clear all</button>':'');
  document.body.appendChild(bar);
  bar.addEventListener('mousedown',function(e){e.preventDefault()});
  bar.addEventListener('click',function(e){
    var bt=e.target.closest('[data-h]');var a=bt&&bt.getAttribute('data-h');if(!a)return;
    var q=r?r.toString().trim():'';
    if(a==='hl'&&r)wrapRange(r);
    else if(a==='c1'){var mk=mkEl;if(mk&&mk.parentNode){var pp=mk.parentNode;while(mk.firstChild)pp.insertBefore(mk.firstChild,mk);pp.removeChild(mk);pp.normalize()}}
    else if(a==='cl'){$$('mark.hl',el).forEach(function(m){var p=m.parentNode;while(m.firstChild)p.insertBefore(m.firstChild,m);p.removeChild(m);p.normalize()})}
    else if(a==='nt'&&r){wrapRange(r);EX.notes.push({q:q.slice(0,120),t:''});persist();EX.panel='notes';renderPanel()}
    sel.removeAllRanges();hideHL();
  });
}
function wrapRange(r){
  var root=r.commonAncestorContainer;if(root.nodeType===3)root=root.parentNode;
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null),nodes=[],n;
  while((n=w.nextNode())){if(r.intersectsNode(n)&&n.nodeValue.trim()!==''&&!(n.parentNode.closest&&n.parentNode.closest('textarea,input,.dch,button')))nodes.push(n)}
  nodes.forEach(function(t){
    var s=t===r.startContainer?r.startOffset:0,e=t===r.endContainer?r.endOffset:t.nodeValue.length;
    if(e<=s)return;
    var mid=t.splitText(s);if(e-s<mid.nodeValue.length)mid.splitText(e-s);
    if(mid.parentNode.nodeName==='MARK')return;
    var m=document.createElement('mark');m.className='hl';mid.parentNode.insertBefore(m,mid);m.appendChild(mid);
  });
}
function unwrapIn(r){
  var root=r.commonAncestorContainer;if(root.nodeType===3)root=root.parentNode;
  var scope=root.closest?root.closest('.pane,.solo')||root:root;
  $$('mark.hl',scope).forEach(function(m){if(r.intersectsNode(m)){var p=m.parentNode;while(m.firstChild)p.insertBefore(m.firstChild,m);p.removeChild(m);p.normalize()}});
}

/* ---------- exam: finish and results ---------- */
function isRight(g,it,v){
  if(v==null||v==='')return false;
  if(g.type==='gap')return it.a.some(function(x){return nz(x)===nz(v)});
  return String(v).toUpperCase()===String(it.a).toUpperCase();
}
function showAns(g,it){return g.type==='gap'?it.a[0]:it.a}

var REASONS=['Kaçırdım','Yazım','Sayı / tarih','Eş anlamlı','Bilmiyordum'];
var TLAB={gap:'Boşluk doldurma',mcq:'Çoktan seçmeli',tfng:'True / False / Not Given',ynng:'Yes / No / Not Given',match:'Eşleştirme',headings:'Başlık eşleştirme'};
var ERRP=Promise.resolve();
function isoDay(d){d=d||new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function addAutoErrors(kind,week,wr){
  ERRP=loadDraft('errors').then(function(v){
    v=v||{list:[]};if(!v.list)v.list=[];
    wr.forEach(function(w){
      var it=w.it,id='a:'+kind+':'+week+':'+it.n,ex=null;
      v.list.forEach(function(e){if(e.id===id)ex=e});
      var e=ex||{id:id,auto:true,reason:''};
      e.date=new Date().toLocaleDateString('tr-TR');e.sec=KINDS[kind]?KINDS[kind].t:kind;e.kind=kind;e.week=week;e.n=it.n;
      e.type=TLAB[w.g.type]||w.g.type;e.gtype=w.g.type;
      e.qtext=it.q||(it.p?'Paragraf '+it.p+' için doğru başlığı seç':'Soru '+it.n);
      e.opts=it.o||null;e.ans=it.a;e.right=showAns(w.g,it);e.mine=w.v?String(w.v):'(boş)';
      e.reps=0;e.due=isoDay();
      if(!ex)v.list.unshift(e);
    });
    saveDraft('errors',v);return v;
  });
}
function finish(){
  if(!EX||EX.done)return;
  EX.done=true;stopAll();
  var key='exam:'+EX.kind+':'+EX.week;
  if(EX.kind==='writing'){resultsWriting();return}
  var rows=[],score=0,tot=0,WR=[];
  EX.parts.forEach(function(p){p.groups.forEach(function(g){g.items.forEach(function(it){
    tot++;var v=EX.ans[it.n],ok=isRight(g,it,v);if(ok)score++;
    rows.push({n:it.n,v:v,a:showAns(g,it),ok:ok});
    if(!ok)WR.push({it:it,g:g,v:v});
  })})});
  addAutoErrors(EX.kind,EX.week,WR);
  var b=band(EX.kind==='reading'?BR:BL,score);
  saveDraft(key,{ans:EX.ans,flags:EX.flags,notes:EX.notes,done:true,rem:0});
  award(50,'exam');
  saveAttempt({kind:EX.kind,week:EX.week,score:score,total:tot,band:b,data:{ans:EX.ans}});
  document.body.classList.remove('inexam');
  var h='<h2>'+KINDS[EX.kind].t+' · '+esc(S.weeks.length?(S.weeks.filter(function(w){return w.id===EX.week})[0]||{title:EX.week}).title:EX.week)+'</h2><div class="score"><div><div class="big">'+b.toFixed(1)+'</div><span class="mut">Tahmini band</span></div><div><div class="big" style="color:var(--or)">'+score+'/'+tot+'</div><span class="mut">Doğru cevap</span></div></div>';
  h+='<div class="row" style="margin-bottom:18px"><a class="pill p" href="#/practice">Deneme listesi</a><a class="pill" href="#/history">Geçmişim</a></div>';
  h+='<table class="t"><tr><th>#</th><th>Senin cevabın</th><th>Doğru cevap</th><th></th><th>Neden?</th></tr>'+rows.map(function(r){return '<tr><td>'+r.n+'</td><td>'+(r.v?esc(r.v):'<span class="mut">boş</span>')+'</td><td>'+esc(r.a)+'</td><td class="'+(r.ok?'ok':'bad')+'">'+(r.ok?'✓':'✗')+'</td><td>'+(r.ok?'':'<select class="sel rsn" data-rn="'+r.n+'"><option value="">Seç</option>'+REASONS.map(function(x){return '<option>'+x+'</option>'}).join('')+'</select>')+'</td></tr>'}).join('')+'</table>'+(WR.length?'<div class="card" style="margin-top:12px"><b>'+WR.length+' yanlışın Hata defterine eklendi.</b><p class="mut" style="margin:4px 0 8px;font-size:14px">Her yanlış için nedenini seçersen hangi tür hatayı sık yaptığını görürüz. Sana belirli aralıklarla bu soruları tekrar soracağım.</p><a class="pill p" href="#/plan/errors">Hata defterini aç</a></div>':'');
  if(EX.kind==='listening'){
    h+='<h2 style="margin-top:28px">Transkriptler</h2><p class="mut">Cevaplarını transkriptte kontrol et: yanlış yaptığın her soru için cevabın geçtiği cümleyi bul ve neden kaçırdığını not et (eş anlamlı mı, sayı mı, yazım mı).</p>';
    var seen={};EX.parts.forEach(function(p){var sc=p.section;if(sc.script){h+='<div class="card" style="margin:8px 0"><b>'+esc(p.title)+': '+esc(sc.title)+'</b><details style="margin-top:6px"><summary class="mut">Kayıt metnini göster (Yanlışlarını burada kanıtla)</summary>'+sc.script.map(function(l){return '<p style="margin:6px 0">'+(sc.speakers&&sc.speakers.length>1?'<b>'+esc(l.s)+':</b> ':'')+esc(l.t)+'</p>'}).join('')+'</details></div>';return}
      h+='<div class="card" style="margin:8px 0"><b>'+esc(p.title)+': '+esc(sc.title)+'</b><br><span class="mut">Kayıt dakikası: '+Math.floor(sc.start/60)+':'+pad(sc.start%60)+' – '+Math.floor(sc.end/60)+':'+pad(Math.round(sc.end%60))+'</span><br><a href="'+esc(sc.transcript)+'" target="_blank" rel="noopener">NASA transkript sayfası</a><br><span class="mut" style="font-size:12px">'+esc(sc.source)+'</span></div>'});
  }
  APP.innerHTML=h;window.scrollTo(0,0);
  $$('.rsn').forEach(function(sel){sel.onchange=function(){var n=sel.getAttribute('data-rn'),val=sel.value,id='a:'+EX.kind+':'+EX.week+':'+n;ERRP.then(function(){return loadDraft('errors')}).then(function(v){v=v||{list:[]};v.list.forEach(function(e){if(e.id===id)e.reason=val});saveDraft('errors',v)})}});
}
function resultsWriting(){
  var key='exam:writing:'+EX.week;
  var t1=EX.ans.t1||'',t2=EX.ans.t2||'';
  saveDraft(key,{ans:EX.ans,flags:EX.flags,done:true,rem:0,t2:EX.t2});
  award(60,'writing');
  saveAttempt({kind:'writing',week:EX.week,score:null,total:null,band:null,data:{t1:t1,t2:t2,wc1:wordCount(t1),wc2:wordCount(t2)}});
  document.body.classList.remove('inexam');
  var w1=wordCount(t1),w2=wordCount(t2);
  var crit=['Soruyu tam yanıtladım: Task 1’de ana özellikleri seçip karşılaştırdım, Task 2’de görüşümü açıkça belirttim.','Paragraflar mantıklı sırada ve bağlaçlarla bağlı.','Çeşitli ve yerinde kelimeler kullandım, tekrarları azalttım.','Karmaşık cümleler kurdum ve dil bilgisi hatalarını kontrol ettim.'];
  var h='<h2>Writing tamamlandı</h2><div class="score"><div><div class="big">'+w1+'</div><span class="mut">Task 1 kelime (en az '+EX.data.task1.minWords+')</span></div><div><div class="big" style="color:var(--or)">'+w2+'</div><span class="mut">Task 2 kelime (en az '+EX.parts[1].w.minWords+')</span></div></div>';
  h+='<p class="mut">Writing bu sitede otomatik puanlanmaz. Metnini aşağıdaki dört ölçüte göre kendin kontrol et ve metnini bir öğretmene ya da arkadaşına gösterip geri bildirim al.</p><div class="card crit">'+crit.map(function(c,i){return '<label><input type="checkbox"> '+esc(c)+'</label>'}).join('')+'</div>';
  h+='<h3 style="margin-top:22px">Task 1</h3><div class="script" style="white-space:pre-wrap">'+esc(t1||'(boş)')+'</div><h3 style="margin-top:16px">Task 2</h3><div class="script" style="white-space:pre-wrap">'+esc(t2||'(boş)')+'</div>';
  h+='<div class="row" style="margin-top:20px"><a class="pill p" href="#/practice">Deneme listesi</a><a class="pill" href="#/history">Geçmişim</a></div>';
  APP.innerHTML=h;window.scrollTo(0,0);
}

/* ---------- speaking ---------- */
function startSpeaking(week){
  document.body.classList.remove('inexam');
  APP.innerHTML='<p class="mut">Yükleniyor…</p>';
  loadKind(week,'speaking').then(function(d){
    var h='<h2>Speaking</h2><p class="mut">Her soru için kaydet, dur ve kendi sesini dinle. Kayıtlar cihazından çıkmaz ve saklanmaz.</p>';
    h+='<h3 style="margin-top:20px">Part 1</h3><div class="spk">';
    d.part1.forEach(function(t){h+='<div class="card" style="margin:10px 0"><b>'+esc(t.topic)+'</b>'+t.qs.map(function(q,i){return qRow(q,'p1-'+t.topic+i)}).join('')+'</div>'});
    var c=d.part2[Math.floor(Math.random()*d.part2.length)];
    h+='</div><h3 style="margin-top:22px">Part 2</h3><div class="card"><b>'+esc(c.cue)+'</b><ul>'+c.say.map(function(s){return '<li>'+esc(s)+'</li>'}).join('')+'</ul><div class="row"><button class="pill sm" id="prep">1 dk hazırlık başlat</button><span class="timer" id="tm">01:00</span></div><div class="spk">'+qRow('Cevabın (1–2 dk konuş)','p2')+'</div></div>';
    h+='<h3 style="margin-top:22px">Part 3</h3><div class="spk">'+c.part3.map(function(q,i){return qRow(q,'p3-'+i)}).join('')+'</div>';
    h+='<div class="row" style="margin-top:24px"><button class="pill p" id="sd">Bitir ve kaydet</button></div>';
    APP.innerHTML=h;wireSpeaking(week);
  });
}
function qRow(q,id){return '<div class="q" data-id="'+esc(id)+'"><span>'+esc(q)+'</span><span class="row"><button class="pill sm" data-rec="1">● Kaydet</button><span data-au></span></span></div>'}
var MREC=null;
function wireSpeaking(week){
  var tmr=null;
  $('#prep').onclick=function(){
    clearInterval(tmr);var s=60;$('#tm').textContent='01:00';
    tmr=setInterval(function(){s--;$('#tm').textContent=pad(Math.floor(s/60))+':'+pad(s%60);if(s<=0){clearInterval(tmr);$('#tm').textContent='Konuş!'}},1000);
  };
  APP.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-rec]');if(!b)return;
    var holder=b.parentNode.querySelector('[data-au]');
    if(MREC&&MREC.state==='recording'){MREC.stop();return}
    if(!navigator.mediaDevices||!window.MediaRecorder){holder.textContent='Bu tarayıcı kayıt desteklemiyor.';return}
    navigator.mediaDevices.getUserMedia({audio:true}).then(function(st){
      var chunks=[];MREC=new MediaRecorder(st);
      MREC.ondataavailable=function(ev){chunks.push(ev.data)};
      MREC.onstop=function(){st.getTracks().forEach(function(t){t.stop()});b.textContent='● Yeniden kaydet';b.classList.remove('o');var url=URL.createObjectURL(new Blob(chunks,{type:MREC.mimeType||'audio/webm'}));holder.innerHTML='<audio controls src="'+url+'" style="height:34px"></audio>';MREC=null};
      MREC.start();b.textContent='■ Durdur';b.classList.add('o');
    },function(){holder.textContent='Mikrofon izni gerekli.'});
  });
  $('#sd').onclick=function(){
    var n=$$('audio').length;
    award(60,'speaking');
    saveAttempt({kind:'speaking',week:week,score:null,total:null,band:null,data:{recorded:n}}).then(function(){go('#/history')});
  };
}

/* ---------- plan, vocabulary, scores, error log ---------- */
function loadWk(wk,f){if(wk.indexOf('auto-')===0)return f==='plan'?loadDraft('ap:'+wk).then(function(){return null}):Promise.resolve(null);var k=wk+'/'+f;if(S.cache[k])return Promise.resolve(S.cache[k]);return jget('data/'+wk+'/'+f+'.json').then(function(d){S.cache[k]=d;return d},function(){return null})}
function diffDays(iso){var a=new Date(iso+'T00:00:00'),n=new Date();n.setHours(0,0,0,0);return Math.round((n-a)/864e5)}
function fmtDate(iso){return new Date(iso+'T00:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'short'})}
function curWeek(ws){for(var i=0;i<ws.length;i++){if(ws[i].start){var d=diffDays(ws[i].start);if(d>=0&&d<=6)return ws[i]}}var wsd=ws.filter(function(x){return x.start});return wsd[wsd.length-1]||ws[ws.length-1]}

function withAuto(ws){
  var L=ws.filter(function(x){return x.start}),out=ws.slice();if(!L.length)return out;
  var last=L[L.length-1],n=L.length,st=new Date(last.start+'T00:00:00');
  while(diffDays(isoDay(new Date(st.getTime()+7*864e5)))>=0){
    st=new Date(st.getTime()+7*864e5);n++;
    var a=new Date(st.getTime()+6*864e5),mo=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
    out.push({id:'auto-'+isoDay(st),title:'Hafta '+n,dates:(st.getMonth()===a.getMonth()?st.getDate()+'-'+a.getDate()+' '+mo[a.getMonth()]+' '+a.getFullYear():st.getDate()+' '+mo[st.getMonth()]+(st.getFullYear()!==a.getFullYear()?' '+st.getFullYear():'')+' - '+a.getDate()+' '+mo[a.getMonth()]+' '+a.getFullYear()),start:isoDay(st),planOnly:true,auto:true});
  }
  return out;
}
var DRN={'r-tfng':'True/False/Not Given','r-gap':'Boşluk doldurma','r-head':'Başlık eşleştirme','r-para':'Eş anlamlıyı yakala','l-fix':'Düzeltme tuzakları','l-num':'Sayılar ve harfler','w-type':'Essay türünü tanı','w-para':'Paraphrase','w-t1':'Task 1 overview','w-err':'Dilbilgisi hataları','s-p1':'Part 1 cevap uzatma','s-p2':'Part 2 yapısı'};
var DSK={reading:['r-tfng','r-gap','r-head','r-para'],listening:['l-fix','l-num'],writing:['w-type','w-para','w-t1','w-err'],speaking:['s-p1','s-p2']};
function skillNeeds(){
  var base={reading:5.5,listening:5.5,writing:4.75,speaking:5.25},sc=(peekDraft('scores')||{}).rows||[],last={};
  sc.forEach(function(r){['l','r','w','s'].forEach(function(f){var n=parseFloat(r[f]);if(!isNaN(n)&&n>0)last[{l:'listening',r:'reading',w:'writing',s:'speaking'}[f]]=n})});
  var pr=trProg(),out={};
  Object.keys(DSK).forEach(function(k){
    var b=last[k]!=null?last[k]:base[k],gap=Math.max(0,6.5-b);
    var ds=DSK[k].map(function(id){return {id:id,bp:pr[id]?trBp(pr[id]):null}});
    var pl=ds.filter(function(d){return d.bp!=null}),acc=pl.length?pl.reduce(function(a,d){return a+d.bp},0)/pl.length:0.5;
    ds.sort(function(a,b){return (a.bp==null?0.3:a.bp)-(b.bp==null?0.3:b.bp)});
    out[k]={need:Math.max(0.1,gap*2+(1-acc))+(k==='writing'||k==='speaking'?0.05:0),band:b,weak:ds.slice(0,2)};
  });
  return out;
}
function autoPlan(w){
  var sv=peekDraft('ap:'+w.id);if(sv&&sv.days)return sv;
  var N=skillNeeds(),ks=Object.keys(N),slots={},tot=0;ks.forEach(function(k){tot+=N[k].need});
  var left=6,rem=[];ks.forEach(function(k){var x=N[k].need/tot*6,f=Math.floor(x);slots[k]=f;left-=f;rem.push([x-f,k])});
  rem.sort(function(a,b){return b[0]-a[0]});for(var i=0;left>0;i++,left--)slots[rem[i%4][1]]++;
  ks.forEach(function(k){if(!slots[k]){var m=ks.slice().sort(function(a,b){return slots[b]-slots[a]})[0];slots[m]--;slots[k]=1}});
  var seq=[],last='';
  while(seq.length<6){var c=ks.filter(function(k){return slots[k]>0&&k!==last}).sort(function(a,b){return slots[b]-slots[a]||N[b].need-N[a].need})[0]||ks.filter(function(k){return slots[k]>0})[0];seq.push(c);slots[c]--;last=c}
  var TX={
   writing:function(d){return 'Önce bugünkü antrenmanı yap. Bir Task 1 ya da Task 2 yaz (Task 1: 20 dakika, giriş, overview, 2 detay paragrafı. Task 2: 40 dakika, net görüş, iki gövde paragraf, kısa sonuç). Yazdıktan sonra 5 dakika yazım ve sayı kontrolü yap, sonra Claude sohbetine yapıştırıp band tahmini ve düzeltme iste.'},
   speaking:function(d){return 'Önce bugünkü antrenmanı yap. Part 2 için 1 dakika hazırlan, 2 dakika konuş ve kaydet. Kaydı Claude sohbetine yükle, transkript ve dilbilgisi geri bildirimi al. Dikkat: didn\'t sonrası yalın fiil, edat seçimi, a/the.'},
   reading:function(d){return 'Önce bugünkü antrenmanı yap. Alıştırmadan sonra Hata defterini aç ve her yanlışın nedenini bir cümleyle yaz. Sonra Deneme bölümünden bir Reading parçası çöz ve süre tut (20 dakika).'},
   listening:function(d){return 'Önce bugünkü antrenmanı yap. Sonra Deneme bölümünden bir Listening bölümünü kulaklıkla çöz. Düzeltme tuzaklarında son söyleneni yaz. Puanını not et.'}
  };
  var TL={writing:'Writing',speaking:'Speaking',reading:'Reading',listening:'Listening'};
  var DD={writing:'#/practice',speaking:'#/feedback',reading:'#/practice',listening:'#/practice'};
  var st=new Date(w.start+'T00:00:00'),days=[];
  seq.forEach(function(k,i){
    var n=N[k],ws=n.weak.map(function(d){return DRN[d.id]+(d.bp!=null?' (%'+Math.round(d.bp*100)+')':' (denenmedi)')}).join(', ');
    var act=n.weak.map(function(d){return {t:DRN[d.id],u:'#/train/'+d.id}});
    act.push({t:'Bugünkü antrenman',u:'#/today'});act.push({t:(k==='speaking'||k==='writing')?'Geri bildirim al':'Deneme',u:(k==='speaking'||k==='writing')?'#/feedback':DD[k]});if(k==='reading')act.push({t:'Hata defteri',u:'#/plan/errors'});act.push({t:'Kelime turu',u:'#/words/learn'});
    days.push({id:'d'+(i+1),n:i+1,date:isoDay(new Date(st.getTime()+i*864e5)),focus:TL[k]+' çalışması',dur:k==='writing'?'~75 dk':'~60 dk',task:TX[k]()+' Önce şu alıştırmalara bak: '+ws+'. Günlük hedef: Kelime öğrenme bölümünde en az 2 tur.',links:[],act:act});
  });
  days.push({id:'d7',n:7,date:isoDay(new Date(st.getTime()+6*864e5)),focus:'Haftalık kontrol',dur:'~90 dk',task:'Önce bugünkü antrenmanı yap. Sonra Deneme bölümünden henüz çözmediğin bir set seç, Listening ve Reading\'i çöz ve bandlarını Puan Takibi\'ne yaz. Bir Task 1 yaz ve Claude sohbetine yapıştır. Pazartesi plan, bu sonuçlara göre yeniden kurulur.',links:[],act:[{t:'Deneme',u:'#/practice'},{t:'Puan Takibi',u:'#/plan/scores'},{t:'Bugünkü antrenman',u:'#/today'},{t:'Kelime turu',u:'#/words/learn'}]});
  var res={title:w.title,days:days};saveDraft('ap:'+w.id,res);return res;
}
function loadSt(wk){return loadDraft('plan:'+wk).then(function(v){v=v||{};['done','notes','vm','vn'].forEach(function(k){if(!v[k])v[k]={}});return v})}
function saveSt(wk,st){saveDraft('plan:'+wk,st)}
function later(fn,ms){var t=null;return function(){var a=arguments;clearTimeout(t);t=setTimeout(function(){fn.apply(null,a)},ms||600)}}
function speakWord(w){try{var u=new SpeechSynthesisUtterance(w);u.lang='en-US';u.rate=.9;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}}

function renderPlan(p){
  var sub=p[1]||'week';
  if(!U){APP.innerHTML='<h2>Planım</h2><div class="card"><b>Plan hesap açanlara özel</b><p class="mut" style="margin:6px 0 12px">Haftalık görevlerin, puan takibin ve hata defterin hesabına bağlı tutulur. Hesabını aç, her cihazdan kaldığın yerden devam et.</p><a class="pill p" href="#/auth/signup">Hesap oluştur</a> <a class="pill" href="#/auth">Giriş yap</a></div>';return}
  var tabs=[['week','Görevler'],['vocab','Kelimeler'],['scores','Puanlar'],['errors','Hata defteri'],['next','Sonraki'],['history','Geçmiş']];
  APP.innerHTML='<h2>Planım</h2><div class="ptabs">'+tabs.map(function(t){return '<a href="'+(t[0]==='history'?'#/history':'#/plan'+(t[0]==='week'?'':'/'+t[0]))+'" class="'+(t[0]===sub?'on':'')+'">'+t[1]+'</a>'}).join('')+'</div><div id="pb" class="mut">Yükleniyor…</div>';
  if(sub==='scores')return drawScores();
  if(sub==='errors')return drawErrors();
  if(sub==='next')return drawNext();
  loadWeeks().then(function(ws){
    ws=withAuto(ws).filter(function(x){return x.start});
    var id=sessionStorage.getItem('ip:pwk');
    var w=ws.filter(function(x){return x.id===id})[0]||curWeek(ws);
    var sel='<div class="row" style="margin-bottom:14px"><span class="mut">Hafta:</span><select class="sel" id="pwk">'+ws.map(function(x){return '<option value="'+x.id+'"'+(x.id===w.id?' selected':'')+'>'+esc(x.title)+' · '+esc(x.dates)+'</option>'}).join('')+'</select>'+(U?'':'<span class="badge">Misafir: ilerleme bu tarayıcıda kalır</span>')+'</div>';
    Promise.all([loadWk(w.id,'plan'),loadWk(w.id,'vocab'),loadSt(w.id),listAttempts()]).then(function(r){
      var pl=r[0]||(w.auto?autoPlan(w):null);
      if(sub==='vocab')drawVocab(w,r[1],r[2],sel);else drawWeek(w,pl,r[1],r[2],r[3],sel,true);
    });
  });
}
function wireSel(){var s=$('#pwk');if(s)s.onchange=function(){sessionStorage.setItem('ip:pwk',this.value);route()}}

function drawWeek(w,plan,vocab,st,att,sel,first){
  var pb=$('#pb');pb.className='';
  if(!plan){pb.innerHTML=sel+'<div class="card">Bu haftanın planı henüz eklenmedi. Yeni hafta her Pazartesi eklenir.</div>';wireSel();return}
  var sol={};att.forEach(function(a){if(a.week!==w.id)return;var s=sol[a.kind]||(sol[a.kind]={n:0,b:null});s.n++;if(a.band!=null&&(s.b==null||a.band>s.b))s.b=a.band});
  var wordsDay={};att.forEach(function(a){if(a.kind!=='words')return;var dd=a.created_at?isoDay(new Date(a.created_at)):(/^g\d+$/.test(a.id||'')?isoDay(new Date(+a.id.slice(1))):null);if(dd)wordsDay[dd]=(wordsDay[dd]||0)+1});
  var autoNew=false;
  function actDone(a,d){
    if(a.k&&sol[a.k])return true;
    var m=/^#\/train\/([\w-]+)/.exec(a.u||'');if(m)return trDone(m[1]);
    if(a.u==='#/words/learn')return (wordsDay[d.date]||0)>=2;
    return null;
  }
  var done=plan.days.filter(function(d){return st.done[d.id]}).length,tot=plan.days.length;
  var h=sel+'<div class="pbar"><i style="width:'+Math.round(done/tot*100)+'%"></i></div><p class="mut" style="margin:6px 0 16px"><b>'+done+'/'+tot+'</b> görev tamamlandı</p>';
  var vd=vocab&&vocab.days.filter(function(x){return diffDays(x.date)===0})[0];
  if(vd){var m=0,n=0;vd.w.forEach(function(x,i){if(st.vm[vd.n+'-'+i])m++;if(st.vn[vd.n+'-'+i])n++});
    h+='<a class="pcard vstrip" href="#/plan/vocab"><span class="dn">Bugünün kelimeleri</span><b>'+vd.w.map(function(x){return esc(x[0])}).join(' · ')+'</b><span class="mut">Sabah '+m+'/'+vd.w.length+' · Gece '+n+'/'+vd.w.length+'</span></a>'}
  plan.days.forEach(function(d){
    var df=diffDays(d.date),isT=df===0,late=df>0&&!st.done[d.id];

    h+='<div class="pcard'+(isT?' today':'')+(late?' late':'')+(st.done[d.id]?' done':'')+'" id="'+d.id+'"><div class="ph"><span class="dn">'+d.n+'. Gün</span><span class="mut">'+esc(fmtDate(d.date))+'</span>'+(isT?'<span class="badge">Bugün</span>':'')+(late?'<span class="badge late">Gecikti</span>':'')+'<span class="dur">'+esc(d.dur)+'</span></div><h3>'+esc(d.focus)+'</h3><p>'+esc(d.task)+'</p><div class="row acts">';
    d.act.forEach(function(a){var s=a.k&&sol[a.k],ad=df>=0?actDone(a,d):null;h+='<a class="pill p sm'+(ad?' okd':'')+'" href="'+esc(a.u)+'">'+(ad?'✓ ':'')+esc(a.t)+'</a>'+(s?'<span class="badge okb">Çözüldü'+(s.b!=null?' · band '+Number(s.b).toFixed(1):'')+'</span>':'')});
    d.links.forEach(function(l){h+='<a class="pill sm" target="_blank" rel="noopener" href="'+esc(l[1])+'">'+esc(l[0])+' ↗</a>'});
    h+='</div><div class="pf"><label class="chk"><input type="checkbox" data-done="'+d.id+'"'+(st.done[d.id]?' checked':'')+'><span>Yaptım</span></label><textarea class="note" data-note="'+d.id+'" rows="2" placeholder="Sonuç / not (örn. Listening 31/40)">'+esc(st.notes[d.id]||'')+'</textarea></div></div>';
  });
  pb.innerHTML=h;wireSel();
  var sv=later(function(){saveSt(w.id,st)});
  $$('[data-done]',pb).forEach(function(c){c.onchange=function(){if(c.checked)award(10,'plan','p:'+w.id+':'+c.getAttribute('data-done'));st.done[c.getAttribute('data-done')]=c.checked;if(!c.checked)(st.auto=st.auto||{})[c.getAttribute('data-done')]=0;saveSt(w.id,st);var y=window.scrollY;drawWeek(w,plan,vocab,st,att,sel,false);window.scrollTo(0,y)}});
  $$('[data-note]',pb).forEach(function(t){t.oninput=function(){st.notes[t.getAttribute('data-note')]=t.value;sv()}});
  if(first){var td=$('.pcard.today',pb);if(td)td.scrollIntoView({block:'start'})}
}

function drawVocab(w,vocab,st,sel){
  var pb=$('#pb');pb.className='';
  if(!vocab){pb.innerHTML=sel+'<div class="card">Bu hafta için ayrı liste yok. Oxford 5000’in tamamını <a href="#/words/learn" style="color:var(--blue);font-weight:700">Kelime öğrenme</a> bölümünden çalışabilirsin.</div>';wireSel();return}
  var h=sel+'<div class="row" style="margin-bottom:12px"><label class="chk"><input type="checkbox" id="hid"'+(st.hide?' checked':'')+'><span>Türkçeyi gizle (dokununca açılır)</span></label></div><div id="vl" class="'+(st.hide?'hidetr':'')+'">';
  vocab.days.forEach(function(d){
    var isT=diffDays(d.date)===0;
    h+='<section class="vday'+(isT?' today':'')+'"><h3>'+d.n+'. Gün · '+esc(fmtDate(d.date))+' <span class="badge">'+esc(d.topic)+'</span>'+(isT?' <span class="badge">Bugün</span>':'')+'</h3>';
    d.w.forEach(function(x,i){
      var k=d.n+'-'+i;
      h+='<div class="wr"><div class="wm"><b>'+esc(x[0])+'</b> <em>'+esc(x[1])+'</em><button class="spkb" data-say="'+esc(x[0])+'" aria-label="Sesli oku">🔊</button></div><div class="wt">'+esc(x[2])+'</div><div class="we">'+esc(x[3])+'</div><div class="wc"><label class="chk sm"><input type="checkbox" data-vm="'+k+'"'+(st.vm[k]?' checked':'')+'><span>Sabah</span></label><label class="chk sm"><input type="checkbox" data-vn="'+k+'"'+(st.vn[k]?' checked':'')+'><span>Gece</span></label></div></div>';
    });
    h+='</section>';
  });
  pb.innerHTML=h+'</div>';wireSel();
  $('#hid').onchange=function(){st.hide=this.checked;saveSt(w.id,st);$('#vl').classList.toggle('hidetr',st.hide)};
  $$('[data-vm]',pb).forEach(function(c){c.onchange=function(){st.vm[c.getAttribute('data-vm')]=c.checked;saveSt(w.id,st)}});
  $$('[data-vn]',pb).forEach(function(c){c.onchange=function(){st.vn[c.getAttribute('data-vn')]=c.checked;saveSt(w.id,st)}});
  $$('[data-say]',pb).forEach(function(b){b.onclick=function(e){e.preventDefault();speakWord(b.getAttribute('data-say'))}});
  $$('.wt',pb).forEach(function(t){t.onclick=function(){t.classList.toggle('show')}});
  var td=$('.vday.today',pb);if(td)td.scrollIntoView({block:'start'});
}

function genelBand(r){var a=[r.l,r.r,r.w,r.s].map(function(x){return parseFloat(x)}).filter(function(x){return !isNaN(x)});return a.length===4?Math.round(a.reduce(function(x,y){return x+y},0)/4*2)/2:null}
function drawScores(){
  var pb=$('#pb');
  loadDraft('scores').then(function(v){
    v=v||{rows:[]};if(!v.rows||!v.rows.length)v.rows=[{id:'r0',date:'2026-12-20',name:'1. Tam Deneme (Başlangıç)'}];
    var sv=later(function(){saveDraft('scores',v)});
    function draw(){
      pb.className='';
      var h='<p class="mut" style="margin-top:0">Her denemenin bölüm bandlarını yaz. Genel band dört bölümün ortalamasından otomatik hesaplanır.</p><div class="tw"><table class="t sc"><tr><th>Tarih</th><th>Deneme</th><th>L</th><th>R</th><th>W</th><th>S</th><th>Genel</th><th></th></tr>';
      v.rows.forEach(function(r){
        var g=genelBand(r);
        h+='<tr data-id="'+r.id+'"><td data-l="Tarih"><input type="date" data-f="date" value="'+esc(r.date||'')+'"></td><td data-l="Deneme"><input type="text" data-f="name" value="'+esc(r.name||'')+'" placeholder="Deneme adı"></td>'+['l','r','w','s'].map(function(f){return '<td data-l="'+f.toUpperCase()+'"><input class="bn" type="number" inputmode="decimal" min="0" max="9" step="0.5" data-f="'+f+'" value="'+esc(r[f]==null?'':r[f])+'"></td>'}).join('')+'<td class="gb" data-l="Genel"><b>'+(g==null?'–':g.toFixed(1))+'</b></td><td><button class="pill sm" data-del="'+r.id+'" aria-label="Satırı sil">×</button></td></tr>';
      });
      h+='</table></div><div class="row" style="margin-top:14px"><button class="pill p sm" id="ar">Satır ekle</button><button class="pill sm" id="fa">Listening ve Reading bandlarımı uygulamadan al</button></div>';
      var pts=v.rows.map(function(r){return genelBand(r)}).filter(function(x){return x!=null});
      if(pts.length>=2){var W=300,H=70,mn=Math.min.apply(null,pts)-.5,mx=Math.max.apply(null,pts)+.5;var d=pts.map(function(y,i){return (i?'L':'M')+(10+i*(W-20)/(pts.length-1)).toFixed(1)+' '+(H-8-(y-mn)/(mx-mn)*(H-16)).toFixed(1)}).join(' ');h+='<div class="card" style="margin-top:16px"><b>Genel band gidişi</b><svg viewBox="0 0 '+W+' '+H+'" width="100%" style="max-width:420px"><path d="'+d+'" fill="none" stroke="#1F4FD8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>'}
      pb.innerHTML=h;
      $$('tr[data-id]',pb).forEach(function(tr){
        var row=v.rows.filter(function(x){return x.id===tr.getAttribute('data-id')})[0];
        $$('input',tr).forEach(function(inp){inp.oninput=function(){row[inp.getAttribute('data-f')]=inp.value;var g=genelBand(row);$('.gb b',tr).textContent=g==null?'–':g.toFixed(1);sv()};inp.onchange=function(){draw()}});
      });
      $$('[data-del]',pb).forEach(function(b){b.onclick=function(){var id=b.getAttribute('data-del');v.rows=v.rows.filter(function(x){return x.id!==id});saveDraft('scores',v);draw()}});
      $('#ar').onclick=function(){v.rows.push({id:'r'+Date.now(),date:isoDay(),name:''});saveDraft('scores',v);draw()};
      $('#fa').onclick=function(){
        listAttempts().then(function(l){
          var b={};l.forEach(function(a){if(a.band!=null&&(a.kind==='listening'||a.kind==='reading')&&(b[a.kind]==null||a.band>b[a.kind]))b[a.kind]=a.band});
          if(b.listening==null&&b.reading==null){modal('<h3>Henüz sonuç yok</h3><p class="mut">Önce Deneme bölümünde bir Listening veya Reading seti bitir.</p><div class="row"><button class="pill sm p" data-x="n">Tamam</button></div>',function(m){m.addEventListener('click',function(e){if(e.target.getAttribute&&e.target.getAttribute('data-x'))closeModal()})});return}
          var r=v.rows[v.rows.length-1];if(!r){r={id:'r'+Date.now(),date:isoDay(),name:''};v.rows.push(r)}
          if(b.listening!=null)r.l=b.listening;if(b.reading!=null)r.r=b.reading;saveDraft('scores',v);draw();
        });
      };
    }
    draw();
  });
}

var INTV=[1,3,7,14];
function errDue(v){var t=isoDay();return (v.list||[]).filter(function(e){return e.auto&&(e.reps||0)<INTV.length&&(e.due||t)<=t})}
function homeErr(){
  loadDraft('errors').then(function(v){
    if(!v)return;var n=errDue(v).length,el=$('#ed');
    if(!n||!el)return;
    el.innerHTML='<div class="card" style="border:2px solid var(--or);margin:14px 0"><div class="row" style="justify-content:space-between;align-items:center"><span><b>'+n+' hata tekrar bekliyor</b><br><span class="mut" style="font-size:14px">Yanlış yaptığın soruları birkaç dakikada yeniden dene.</span></span><a class="pill p" href="#/plan/errors">Tekrar et</a></div></div>';
  });
}
function errSummary(v){
  var a=(v.list||[]).filter(function(e){return e.auto});if(!a.length)return '';
  var ct={},cr={};
  a.forEach(function(e){ct[e.type]=(ct[e.type]||0)+1;if(e.reason)cr[e.reason]=(cr[e.reason]||0)+1});
  function top(o){return Object.keys(o).sort(function(x,y){return o[y]-o[x]}).slice(0,3).map(function(k){return esc(k)+' ('+o[k]+')'}).join(', ')}
  var mastered=a.filter(function(e){return (e.reps||0)>=INTV.length}).length;
  return '<div class="card" style="margin-bottom:14px"><b>Hata özeti</b><p style="margin:6px 0 0">En çok hata yaptığın soru tipleri: '+top(ct)+'.'+(Object.keys(cr).length?'<br>En sık nedenler: '+top(cr)+'.':'<br><span class="mut">Yanlışlarının nedenini seçersen burada en sık nedenleri göstereceğim.</span>')+'<br><span class="mut">'+mastered+' / '+a.length+' hatayı kalıcı olarak düzelttin.</span></p></div>';
}
function errReview(v,pb,back){
  var q=errDue(v).slice(0,10);
  if(!q.length){pb.innerHTML='<div class="card"><b>Bugünlük tekrar edilecek hata yok.</b><p class="mut">Yeni sınavlardaki yanlışların buraya otomatik düşer.</p><button class="pill" id="erb">Geri dön</button></div>';$('#erb').onclick=back;return}
  var i=0,okN=0;
  function one(){
    if(i>=q.length){pb.innerHTML='<div class="card"><h3>Tekrar bitti</h3><p>'+q.length+' sorudan '+okN+' tanesini doğru hatırladın. Doğru bildiklerin 1, 3, 7 ve 14 gün sonra yeniden sorulacak. Bilemediklerin yarın tekrar gelecek.</p><button class="pill p" id="erb">Hata defterine dön</button></div>';$('#erb').onclick=back;return}
    var e=q[i];
    var h='<div class="mut" style="margin-bottom:8px">'+(i+1)+' / '+q.length+' · '+esc(e.sec)+' · '+esc(e.type)+'</div><div class="card">'+(e.pass?'<details class="mpass" open><summary>Metin</summary><p>'+esc(e.pass)+'</p></details>':'')+'<p style="font-size:17px;margin-top:0"><b>'+esc(e.qtext||'')+'</b></p>';
    if(e.opts){h+=e.opts.map(function(o,k){var L='ABCDEFGHIJKL'.charAt(k);return '<label style="display:block;margin:6px 0"><input type="radio" name="er" value="'+L+'"> '+L+'. '+esc(o)+'</label>'}).join('')}
    else if(e.gtype==='tfng')h+=['TRUE','FALSE','NOT GIVEN'].map(function(o){return '<label style="display:block;margin:6px 0"><input type="radio" name="er" value="'+o+'"> '+o+'</label>'}).join('');
    else if(e.gtype==='ynng')h+=['YES','NO','NOT GIVEN'].map(function(o){return '<label style="display:block;margin:6px 0"><input type="radio" name="er" value="'+o+'"> '+o+'</label>'}).join('');
    else h+='<input id="erv" type="text" class="inp" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Cevabın" style="width:100%;max-width:360px">';
    h+='<p class="mut" style="font-size:13px;margin:10px 0 0">Daha önce yazdığın: '+esc(e.mine||'')+(e.reason?' · neden: '+esc(e.reason):'')+'</p>';
    h+='<div class="row" style="margin-top:12px"><button class="pill p" id="erc">Kontrol et</button><button class="pill" id="erq">Bırak</button></div><div id="err"></div></div>';
    pb.innerHTML=h;
    $('#erq').onclick=back;
    $('#erc').onclick=function(){
      var val;var r=pb.querySelector('input[name=er]:checked');
      val=r?r.value:($('#erv')?$('#erv').value.trim():'');
      if(!val){$('#err').innerHTML='<p class="mut">Önce bir cevap seç ya da yaz.</p>';return}
      var ok=Array.isArray(e.ans)?e.ans.some(function(x){return nz(x)===nz(val)}):String(val).toUpperCase()===String(e.ans).toUpperCase();
      if(ok){okN++;e.reps=(e.reps||0)+1;var d=new Date();d.setDate(d.getDate()+INTV[Math.min(e.reps-1,INTV.length-1)]);e.due=isoDay(d)}
      else{e.reps=0;var d2=new Date();d2.setDate(d2.getDate()+1);e.due=isoDay(d2)}
      saveDraft('errors',v);
      $('#err').innerHTML='<p class="'+(ok?'ok':'bad')+'" style="font-weight:700">'+(ok?'Doğru':'Yanlış')+'</p><p>Doğrusu: <b>'+esc(e.right)+'</b></p><button class="pill p" id="ern">'+(i+1<q.length?'Sonraki':'Bitir')+'</button>';
      $('#erc').disabled=true;
      $('#ern').onclick=function(){i++;one()};
    };
  }
  one();
}
function drawErrors(){
  var pb=$('#pb');
  loadDraft('errors').then(function(v){
    v=v||{list:[]};if(!v.list)v.list=[];
    function draw(){
      pb.className='';
      var nd=errDue(v).length;
      var h=errSummary(v)+'<div class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><span><b>'+(nd?nd+' soru tekrar bekliyor':'Bugünlük tekrar yok')+'</b><br><span class="mut" style="font-size:14px">Sınavlardaki yanlışların buraya kendiliğinden eklenir. Doğru bilince daha geç, yanlış bilince ertesi gün yeniden sorulur.</span></span>'+(nd?'<button class="pill p" id="ervb">Tekrar et ('+nd+')</button>':'')+'</div></div><p class="mut" style="margin-top:0">Kendin de hata ekleyebilirsin.</p><form id="ef" class="card efrm"><div class="field"><label for="es">Bölüm</label><select class="sel" id="es"><option>Listening</option><option>Reading</option><option>Writing</option><option>Speaking</option></select></div><div class="field"><label for="et">Soru tipi / konu</label><input id="et" type="text" placeholder="örn. True/False/Not Given" required></div><div class="field"><label for="em2">Hatam</label><input id="em2" type="text" placeholder="Ne yaptım?"></div><div class="field"><label for="er">Doğrusu ve nedeni</label><input id="er" type="text" placeholder="Doğrusu neydi, neden?"></div><button class="pill p" type="submit">Deftere ekle</button></form><div id="el">';
      if(!v.list.length)h+='<p class="mut">Henüz kayıt yok.</p>';
      v.list.forEach(function(e){h+='<div class="card eit"><div class="row" style="justify-content:space-between"><span><span class="badge">'+esc(e.sec)+'</span> <b>'+esc(e.type)+'</b></span><span class="mut" style="font-size:13px">'+esc(e.date)+'</span></div>'+(e.qtext?'<p>'+esc(e.qtext)+'</p>':'')+(e.reason?'<p><span class="mut">Neden:</span> '+esc(e.reason)+'</p>':'')+(e.auto?'<p class="mut" style="font-size:13px">'+((e.reps||0)>=INTV.length?'Kalıcı olarak öğrendin':'Sonraki tekrar: '+esc(e.due||''))+'</p>':'')+(e.mine?'<p><span class="mut">Hatam:</span> '+esc(e.mine)+'</p>':'')+(e.right?'<p><span class="mut">Doğrusu:</span> '+esc(e.right)+'</p>':'')+'<button class="pill sm" data-del="'+e.id+'">Sil</button></div>'});
      pb.innerHTML=h+'</div>';
      var vb=$('#ervb');if(vb)vb.onclick=function(){errReview(v,pb,draw)};
      $('#ef').onsubmit=function(ev){ev.preventDefault();v.list.unshift({id:'e'+Date.now(),date:new Date().toLocaleDateString('tr-TR'),sec:$('#es').value,type:$('#et').value.trim(),mine:$('#em2').value.trim(),right:$('#er').value.trim()});saveDraft('errors',v);draw()};
      $$('[data-del]',pb).forEach(function(b){b.onclick=function(){var id=b.getAttribute('data-del');v.list=v.list.filter(function(x){return x.id!==id});saveDraft('errors',v);draw()}});
    }
    draw();
  });
}

function homeToday(){
  loadWeeks().then(function(ws){
    ws=withAuto(ws);var w=curWeek(ws);if(!w||!w.start)return;
    return Promise.all([loadWk(w.id,'plan'),loadSt(w.id)]).then(function(r){
      var plan=r[0]||(w.auto?autoPlan(w):null),st=r[1];if(!plan)return;
      var el=$('#td');if(!el)return;
      var due=plan.days.filter(function(x){return diffDays(x.date)>=0});
      var pend=due.filter(function(x){return !st.done[x.id]});
      var total=plan.days.length,doneN=plan.days.filter(function(x){return st.done[x.id]}).length;
      if(!due.length){return}
      if(!pend.length){
        var nx=plan.days.filter(function(x){return !st.done[x.id]})[0];
        el.innerHTML='<div class="pcard today"><div class="ph"><span class="dn">Bugünün görevi</span></div><h3>Bugüne kadarki görevlerin tamam</h3><p>'+(nx?'Sıradaki: '+nx.n+'. gün · '+esc(nx.focus)+'. İstersen şimdiden başlayabilirsin.':'Bu haftanın tüm görevlerini bitirdin. Planım sayfasında sonraki haftanın önerisine bak.')+'</p><div class="row"><a class="pill sm" href="#/plan">Planı aç</a></div><p class="mut" style="margin:8px 0 0">'+doneN+'/'+total+' görev bitti</p></div>';
        return;
      }
      var late=pend.filter(function(x){return diffDays(x.date)>0}).length;
      var rows=pend.map(function(x){
        var a=x.act[0],old=diffDays(x.date)>0;
        return '<div class="trow"><label class="trc"><input type="checkbox" data-td="'+esc(x.id)+'" aria-label="'+x.n+'. gün görevini bitirdim"><span><b>'+x.n+'. gün · '+esc(x.focus)+'</b>'+(old?' <em class="lt">geride kaldı</em>':'')+'<small>'+esc(x.task.length>130?x.task.slice(0,127)+'…':x.task)+'</small></span></label><span class="dur">'+esc(x.dur)+'</span>'+(a?'<a class="pill p sm" href="'+esc(a.u)+'">'+esc(a.t)+'</a>':'')+'</div>'}).join('');
      el.innerHTML='<div class="pcard today"><div class="ph"><span class="dn">'+(pend.length>1?'Bugünün görevleri · '+pend.length+' gün':'Bugünün görevi')+'</span>'+(late?'<span class="dur">'+late+' gün birikmiş</span>':'')+'</div>'+rows+'<div class="row" style="margin-top:6px"><a class="pill sm" href="#/plan">Planı aç</a><span class="mut">'+doneN+'/'+total+' görev bitti</span></div></div>';
      $$('input[data-td]',el).forEach(function(c){c.onchange=function(){st.done[c.getAttribute('data-td')]=c.checked;saveSt(w.id,st);homeToday()}});
    });
  });
}
var DEFER=null;
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();DEFER=e;var b=$('#instb');if(b)b.style.display=''});
function installCard(){
  var standalone=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone;
  if(standalone)return '';
  return '<div class="card" style="margin-top:24px"><h3>Telefonuna uygulama gibi kur</h3><p class="mut" style="margin:0 0 8px">Mağazadan indirmen gerekmez. iPhone: Safari’de Paylaş düğmesi, sonra “Ana Ekrana Ekle”. Android: Chrome menüsünden “Uygulamayı yükle”. Aynı hesapla her yerden devam edersin.</p><button class="pill p sm" id="instb" style="display:'+(DEFER?'':'none')+'">Uygulamayı yükle</button></div>';
}

/* ---------- account: avatars, profile, options ---------- */
var AVS=[
 {bg:'#bfe0ff',skin:'#f6c9a0',hair:'#3b2a20',st:'short',shirt:'#1F4FD8'},
 {bg:'#ffd9b8',skin:'#e0a77d',hair:'#1b1b1b',st:'long',shirt:'#14213d'},
 {bg:'#cfd9ff',skin:'#8d5a3b',hair:'#111',st:'curly',shirt:'#FF7A1A'},
 {bg:'#ffe9a8',skin:'#f6c9a0',hair:'#c0561b',st:'bun',shirt:'#1F4FD8'},
 {bg:'#d7f3e3',skin:'#c68a5c',hair:'#2a1b12',st:'cap',cap:'#1F4FD8',shirt:'#14213d'},
 {bg:'#fde0ec',skin:'#f1c19b',hair:'#6b3fa0',st:'bob',shirt:'#FF7A1A'},
 {bg:'#e8eefc',st:'planet'},
 {bg:'#FF7A1A',st:'astro'},
 {bg:'#ffe0d1',skin:'#e0a77d',hair:'#1b1b1b',st:'spiky',shirt:'#1F4FD8'},
 {bg:'#d7e6ff',skin:'#f6c9a0',hair:'#8a5a2b',st:'buzz',shirt:'#14213d',glasses:1},
 {bg:'#e6f7d9',skin:'#8d5a3b',hair:'#111',st:'afro',shirt:'#FF7A1A'},
 {bg:'#f3e4ff',skin:'#f1c19b',hair:'#2a1b12',st:'ponytail',shirt:'#14213d'},
 {bg:'#fff1c2',skin:'#c68a5c',hair:'#1b1b1b',st:'short',shirt:'#1F4FD8',beard:1},
 {bg:'#cfeee9',skin:'#f6c9a0',hair:'#c0561b',st:'curly',shirt:'#14213d',glasses:1},
 {bg:'#ffd6d6',skin:'#e0a77d',hair:'#3b2a20',st:'beanie',cap:'#FF7A1A',shirt:'#1F4FD8'},
 {bg:'#dfe7f5',skin:'#8d5a3b',hair:'#111',st:'bob',shirt:'#FF7A1A',glasses:1},
 {bg:'#fde9c8',skin:'#f6c9a0',hair:'#6b3fa0',st:'long',shirt:'#14213d'},
 {bg:'#d9f0ff',skin:'#c68a5c',hair:'#2a1b12',st:'cap',cap:'#FF7A1A',shirt:'#14213d',beard:1},
 {bg:'#1F4FD8',st:'rocket'},
 {bg:'#14213d',st:'moon'}
];
var AVC={bg:['#bfe0ff','#ffd9b8','#cfd9ff','#ffe9a8','#d7f3e3','#fde0ec','#f3e4ff','#ffd6d6','#e6f7d9','#dfe7f5','#FF7A1A','#1F4FD8','#14213d','#0f766e'],shirt:['#1F4FD8','#FF7A1A','#14213d','#0f766e','#b91c1c','#7c3aed','#facc15','#e5e7eb'],hair:['#111111','#3b2a20','#8a5a2b','#c0561b','#e0b25a','#6b3fa0','#1F4FD8','#b91c1c']};
var avN=0;
function avSVG(i,sz,letter,cfg){
  var id='avc'+(avN++),a=AVS[i],g='';
  if(a&&cfg){a=Object.assign({},a);['bg','shirt','hair'].forEach(function(k){if(cfg[k]&&(k==='bg'||a[k]))a[k]=cfg[k]})}
  if(!a){return '<svg viewBox="0 0 100 100" width="'+sz+'" height="'+sz+'" class="avs" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#FF7A1A"/><text x="50" y="66" text-anchor="middle" font-size="46" font-weight="800" fill="#fff" font-family="Outfit,Arial,sans-serif">'+esc((letter||'?').toUpperCase())+'</text></svg>'}
  if(a.st==='planet'){
    g='<g transform="rotate(-20 50 52)"><ellipse cx="50" cy="52" rx="40" ry="11" fill="none" stroke="#FF7A1A" stroke-width="7"/></g><circle cx="50" cy="50" r="27" fill="#1F4FD8"/><g transform="rotate(-20 50 52)"><path d="M10 52 A40 11 0 0 0 90 52" fill="none" stroke="#FF7A1A" stroke-width="7" stroke-linecap="round"/></g><circle cx="42" cy="46" r="3" fill="#fff"/><circle cx="58" cy="46" r="3" fill="#fff"/><path d="M43 55 Q50 61 57 55" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>';
  }else if(a.st==='rocket'){
    g='<g transform="rotate(35 50 52)"><path d="M50 16 C64 28 66 50 62 68 L38 68 C34 50 36 28 50 16Z" fill="#fff"/><circle cx="50" cy="42" r="7" fill="#FF7A1A"/><path d="M38 58 L26 76 L40 70Z M62 58 L74 76 L60 70Z" fill="#FF7A1A"/><path d="M44 70 L50 88 L56 70Z" fill="#facc15"/></g>';
  }else if(a.st==='moon'){
    g='<circle cx="50" cy="50" r="26" fill="#fff3c4"/><circle cx="60" cy="42" r="22" fill="'+a.bg+'"/><circle cx="76" cy="24" r="2.5" fill="#fff"/><circle cx="24" cy="30" r="2" fill="#fff"/><circle cx="80" cy="72" r="2" fill="#fff"/>';
  }else if(a.st==='astro'){
    g='<circle cx="50" cy="52" r="30" fill="#fff" stroke="#14213d" stroke-width="3"/><ellipse cx="50" cy="52" rx="21" ry="17" fill="#1F4FD8"/><ellipse cx="43" cy="46" rx="6" ry="3.5" fill="#fff" opacity=".55"/><rect x="40" y="84" width="20" height="10" rx="4" fill="#14213d"/>';
  }else{
    g='<path d="M12 100 C14 78 32 70 50 70 C68 70 86 78 88 100Z" fill="'+a.shirt+'"/><rect x="44" y="58" width="12" height="16" fill="'+a.skin+'"/>';
    var H={
      short:'<path d="M31 46 C29 26 40 19 50 19 C60 19 71 26 69 46 C64 37 58 34 50 34 C42 34 36 37 31 46Z" fill="'+a.hair+'"/>',
      long:'<path d="M30 50 C28 24 40 18 50 18 C62 18 72 24 70 50 L70 72 L62 72 L62 44 C58 36 42 36 38 44 L38 72 L30 72Z" fill="'+a.hair+'"/>',
      curly:'<g fill="'+a.hair+'"><circle cx="36" cy="34" r="11"/><circle cx="50" cy="27" r="13"/><circle cx="64" cy="34" r="11"/><circle cx="30" cy="47" r="7"/><circle cx="70" cy="47" r="7"/></g>',
      bun:'<circle cx="50" cy="14" r="8" fill="'+a.hair+'"/><path d="M31 46 C29 26 40 19 50 19 C60 19 71 26 69 46 C64 37 58 34 50 34 C42 34 36 37 31 46Z" fill="'+a.hair+'"/>',
      cap:'<path d="M31 46 C29 26 40 19 50 19 C60 19 71 26 69 46 C64 37 58 34 50 34 C42 34 36 37 31 46Z" fill="'+a.hair+'"/><path d="M30 38 C30 21 40 15 50 15 C60 15 70 21 70 38Z" fill="'+a.cap+'"/><path d="M62 36 L86 39 L62 43Z" fill="'+a.cap+'"/>',
      spiky:'<path d="M31 46 L28 26 L38 32 L42 16 L50 28 L58 16 L62 32 L72 26 L69 46 C64 37 58 34 50 34 C42 34 36 37 31 46Z" fill="'+a.hair+'"/>',
      buzz:'<path d="M32 42 C32 28 41 24 50 24 C59 24 68 28 68 42 C62 36 58 35 50 35 C42 35 38 36 32 42Z" fill="'+a.hair+'"/>',
      afro:'<circle cx="50" cy="32" r="24" fill="'+a.hair+'"/>',
      ponytail:'<path d="M31 46 C29 26 40 19 50 19 C60 19 71 26 69 46 C64 37 58 34 50 34 C42 34 36 37 31 46Z" fill="'+a.hair+'"/><path d="M68 30 C82 30 84 52 76 66 C76 50 72 42 66 38Z" fill="'+a.hair+'"/>',
      beanie:'<path d="M30 40 C30 20 40 14 50 14 C60 14 70 20 70 40Z" fill="'+a.cap+'"/><rect x="29" y="36" width="42" height="7" rx="3" fill="'+a.hair+'"/>',
      bob:'<path d="M29 58 C26 24 40 18 50 18 C60 18 74 24 71 58 L64 58 L64 42 C58 34 42 34 36 42 L36 58Z" fill="'+a.hair+'"/>'
    };
    g+='<ellipse cx="50" cy="47" rx="19" ry="21" fill="'+a.skin+'"/>'+(a.beard?'<path d="M32 52 C32 70 68 70 68 52 C64 60 36 60 32 52Z" fill="'+a.hair+'"/>':'')+H[a.st]+(a.glasses?'<g fill="none" stroke="#14213d" stroke-width="2"><circle cx="42" cy="48" r="6"/><circle cx="58" cy="48" r="6"/><path d="M48 48 L52 48"/></g>':'')+'<circle cx="42" cy="48" r="2.4" fill="#14213d"/><circle cx="58" cy="48" r="2.4" fill="#14213d"/><path d="M43 56 Q50 62 57 56" fill="none" stroke="#14213d" stroke-width="2.4" stroke-linecap="round"/>';
  }
  return '<svg viewBox="0 0 100 100" width="'+sz+'" height="'+sz+'" class="avs" aria-hidden="true"><defs><clipPath id="'+id+'"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#'+id+')"><rect width="100" height="100" fill="'+a.bg+'"/>'+g+'</g></svg>';
}
function prof(){var m=(U&&U.user_metadata)||{};return {name:m.username||'',avatar:(m.avatar!=null&&AVS[m.avatar])?m.avatar:null,full:m.full_name||'',target:m.target_band||'',exam:m.exam_date||'',cfg:m.avatar_cfg||{}}}
function dispName(){var p=prof();return p.name||(U&&U.email?U.email.split('@')[0]:'')}

function renderAccount(){
  if(!U){
    APP.innerHTML='<div class="authbox" style="text-align:center"><h2>Hesabım</h2><p class="mut">Profilini görmek için giriş yap. Hesap açmadan da pratik yapabilirsin; o zaman ilerlemen yalnızca bu tarayıcıda kalır.</p><div class="row" style="justify-content:center"><a class="pill p" href="#/auth">Giriş yap</a><a class="pill" href="#/auth/signup">Kayıt ol</a></div></div>';
    return;
  }
  var pr=prof(),sel=pr.avatar;
  var h='<h2>Hesabım</h2><div class="acgrid"><section class="card"><div class="aphead"><div id="apv">'+avSVG(sel,84,dispName()[0],pr.cfg)+'</div><div><b id="apn" style="font-size:22px">'+esc(dispName())+'</b><div class="mut" style="font-size:14px;word-break:break-all">'+esc(showEmail())+'</div></div></div>'+
  '<h3 style="margin-top:20px">Avatar seç</h3><div id="avx"></div>'+
  '<form id="pf" style="margin-top:18px"><div class="field"><label for="un">Kullanıcı adı</label><input id="un" type="text" maxlength="24" value="'+esc(pr.name)+'" placeholder="örn. tarik" autocomplete="nickname"></div><div class="field"><label for="fn">Ad soyad</label><input id="fn" type="text" maxlength="60" value="'+esc(pr.full)+'" autocomplete="name"></div><div class="row2"><div class="field"><label for="tb">Hedef band</label><select class="sel" id="tb"><option value="">Seçilmedi</option>'+['5.5','6','6.5','7','7.5','8','8.5','9'].map(function(b){return '<option'+(pr.target===b?' selected':'')+'>'+b+'</option>'}).join('')+'</select></div><div class="field"><label for="xd">Sınav tarihi</label><input id="xd" type="date" value="'+esc(pr.exam)+'"></div></div><div id="pm"></div><button class="pill p" type="submit" id="ps">Kaydet</button></form></section>'+
  '<section class="card"><h3>Seçenekler</h3><div class="opts"><button class="pill" id="o-em" type="button">E-postayı değiştir</button><button class="pill" id="o-pw" type="button">Şifreyi değiştir</button><button class="pill" id="o-lc" type="button">Bu cihazdaki kayıtlı verileri temizle</button><button class="pill" id="o-ga" type="button">Tüm cihazlardan çıkış yap</button><button class="pill o" id="o-lo" type="button">Çıkış yap</button></div><div id="om"></div><p class="mut" style="font-size:13px;margin:14px 0 0">“Bu cihazdaki kayıtlı verileri temizle” yalnızca bu tarayıcıdaki yerel kopyayı siler. Hesabına kayıtlı ilerlemen durur ve tekrar giriş yapınca geri gelir.</p></section></div>';
  APP.innerHTML=h;
  var cfg=Object.assign({},pr.cfg);
  function sw(k,lab){return '<div class="swr"><span>'+lab+'</span>'+AVC[k].map(function(c){return '<button type="button" class="sw'+(cfg[k]===c?' on':'')+'" data-k="'+k+'" data-c="'+c+'" style="background:'+c+'" aria-label="'+lab+' '+c+'"></button>'}).join('')+'</div>'}
  function drawAv(){
    var ltr=(($('#un').value||dispName())[0]||'?');
    $('#avx').innerHTML='<div class="avgrid" id="avg"><button type="button" class="avb'+(sel==null?' on':'')+'" data-av="" aria-label="Harf avatarı">'+avSVG(null,64,ltr)+'</button>'+AVS.map(function(a,i){return '<button type="button" class="avb'+(sel===i?' on':'')+'" data-av="'+i+'" aria-label="Avatar '+(i+1)+'">'+avSVG(i,64,'',cfg)+'</button>'}).join('')+'</div>'+(sel!=null?'<div class="swb">'+sw('bg','Arka plan')+(AVS[sel].shirt?sw('shirt','Kıyafet'):'')+(AVS[sel].hair&&AVS[sel].st!=='beanie'?sw('hair','Saç'):'')+'<button type="button" class="pill sm" id="avr">Renkleri sıfırla</button></div>':'');
    $('#apv').innerHTML=avSVG(sel,84,ltr,cfg);
    $$('.avb',$('#avg')).forEach(function(b){b.onclick=function(){var v=b.getAttribute('data-av');sel=v===''?null:parseInt(v,10);drawAv()}});
    $$('.sw',$('#avx')).forEach(function(b){b.onclick=function(){cfg[b.getAttribute('data-k')]=b.getAttribute('data-c');drawAv()}});
    var r=$('#avr');if(r)r.onclick=function(){cfg={};drawAv()};
  }
  drawAv();
  $('#pf').onsubmit=function(e){
    e.preventDefault();var btn=$('#ps');btn.disabled=true;
    var data={username:$('#un').value.trim(),full_name:$('#fn').value.trim(),avatar:sel,avatar_cfg:cfg,target_band:$('#tb').value,exam_date:$('#xd').value};
    sb.auth.updateUser({data:data}).then(function(r){
      btn.disabled=false;
      if(r.error){$('#pm').innerHTML='<div class="msg err">'+esc(trErr(r.error.message))+'</div>';return}
      U=r.data.user||U;renderAcct();$('#apn').textContent=dispName();$('#pm').innerHTML='<div class="msg ok">Kaydedildi.</div>';
    },function(){btn.disabled=false;$('#pm').innerHTML='<div class="msg err">Bağlantı hatası. Tekrar dene.</div>'});
  };
  $('#o-lo').onclick=function(){sb.auth.signOut().then(function(){U=null;go('#/');route()})};
  $('#o-ga').onclick=function(){confirmBox('Her yerden çıkış yapılsın mı?','Bu hesap telefon dahil tüm cihazlarda kapatılır. Tekrar giriş yapman gerekir.','Çıkış yap',function(){sb.auth.signOut({scope:'global'}).then(function(){U=null;go('#/');route()})})};
  $('#o-lc').onclick=function(){confirmBox('Yerel veriler temizlensin mi?','Bu tarayıcıdaki kayıtlı kopyalar silinir. Hesabındaki kayıtlar durur.','Temizle',function(){
    try{Object.keys(localStorage).filter(function(k){return k.indexOf('ip:'+uid()+':')===0}).forEach(function(k){localStorage.removeItem(k)})}catch(e){}
    $('#om').innerHTML='<div class="msg ok" style="margin-top:12px">Temizlendi.</div>';
  })};
  var oem=$('#o-em');if(oem)oem.onclick=function(){
    modal('<h3>E-postayı değiştir</h3><p class="mut" style="font-size:14px">Şu an: '+esc(showEmail())+'. Yeni adrese bir onay bağlantısı gönderilir.</p><form id="emf"><div class="field"><label for="ne">Yeni e-posta</label><input id="ne" type="email" autocomplete="email" required></div><div id="emm"></div><div class="row"><button type="button" class="pill sm" data-x="n">Vazgeç</button><button class="pill sm p" type="submit">Değiştir</button></div></form>',function(m){
      m.addEventListener('click',function(e){if(e.target.getAttribute&&e.target.getAttribute('data-x')==='n')closeModal()});
      $('#emf',m).onsubmit=function(ev){ev.preventDefault();sb.auth.updateUser({email:$('#ne',m).value.trim()},{emailRedirectTo:location.origin+location.pathname}).then(function(r){if(r.error){$('#emm',m).innerHTML='<div class="msg err">'+esc(trErr(r.error.message))+'</div>';return}closeModal();$('#om').innerHTML='<div class="msg ok" style="margin-top:12px">Onay bağlantısı yeni e-postana gönderildi. Bağlantıya tıklayınca adres değişir.</div>'},function(){$('#emm',m).innerHTML='<div class="msg err">Bağlantı hatası.</div>'})};
    });
  };
  $('#o-pw').onclick=function(){
    modal('<h3>Şifreyi değiştir</h3><form id="pwf"><div class="field"><label for="np">Yeni şifre</label><input id="np" type="password" minlength="6" autocomplete="new-password" required></div><div id="pwm"></div><div class="row"><button type="button" class="pill sm" data-x="n">Vazgeç</button><button class="pill sm p" type="submit">Değiştir</button></div></form>',function(m){
      m.addEventListener('click',function(e){if(e.target.getAttribute&&e.target.getAttribute('data-x')==='n')closeModal()});
      $('#pwf',m).onsubmit=function(ev){ev.preventDefault();sb.auth.updateUser({password:$('#np',m).value}).then(function(r){if(r.error){$('#pwm',m).innerHTML='<div class="msg err">'+esc(trErr(r.error.message))+'</div>';return}closeModal();$('#om').innerHTML='<div class="msg ok" style="margin-top:12px">Şifren değiştirildi.</div>'},function(){$('#pwm',m).innerHTML='<div class="msg err">Bağlantı hatası.</div>'})};
    });
  };
}

/* ---------- word workshop: flashcards, quizzes, Oxford list; mini reading quizzes ---------- */
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t}return a}
function posKey(p){return String(p||'').split(/[ ,\/.]+/)[0]}
function hiEx(ex){return esc(String(ex||'').replace(/\[|\]/g,'')).replace(new RegExp('('+esc(((String(ex||'').match(/\[([^\]]+)\]/)||[])[1])||'§§').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')'),'<b>$1</b>')}
function blankEx(ex){return esc(String(ex||'').replace(/\[[^\]]+\]/,'_____'))}
function loadCore(){if(S.cache['core'])return Promise.resolve(S.cache['core']);return jget('data/words/core.json').then(function(d){S.cache['core']=d;return d})}
function loadOxTr(){if(S.cache['oxtr'])return Promise.resolve(S.cache['oxtr']);return jget('data/words/ox_tr.json').then(function(d){S.cache['oxtr']=d;return d})}
function loadOx(){if(S.cache['ox'])return Promise.resolve(S.cache['ox']);return jget('data/words/oxford5000.json').then(function(d){S.cache['ox']=d;return d})}
function loadW1(){
  if(S.cache['w1'])return Promise.resolve(S.cache['w1']);
  return loadWk('week-01','vocab').then(function(v){
    var out=[];if(v)v.days.forEach(function(d){d.w.forEach(function(x){
      var re=new RegExp('\\b('+x[0].replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\w*)','i');
      out.push({w:x[0],pos:x[1]+'.',tr:x[2],ex:x[3].replace(re,'[$1]'),t:d.topic,l:'Hafta 1'});
    })});
    S.cache['w1']=out;return out;
  });
}
function loadWS(){return loadDraft('wk').then(function(v){v=v||{};['known','hard','ok'].forEach(function(k){if(!v[k])v[k]={}});return v})}
function saveWS(st){saveDraft('wk',st)}
function getDeck(id){
  return Promise.all([loadCore(),loadW1()]).then(function(r){
    var core=r[0],w1=r[1];
    if(id==='w1')return w1;
    if(id==='core')return core;
    if(id.indexOf('t:')===0){var t=decodeURIComponent(id.slice(2));return core.filter(function(c){return c.t===t})}
    if(id==='review')return loadWS().then(function(st){return core.concat(w1).filter(function(c){return st.hard[c.w]})});
    return core;
  });
}
function deckTitle(id){if(id==='w1')return 'Hafta 1 kelimeleri';if(id==='core')return 'IELTS öncelikli kelimeler';if(id==='review')return 'Tekrar listem';if(id.indexOf('t:')===0)return decodeURIComponent(id.slice(2));return 'Kelimeler'}

function renderWords(p){
  var sub=p[1]||'hub';
  if(sub==='cards')return wCards(p[2]||'core');
  if(sub==='quiz')return wQuiz(p[2]||'core');
  if(sub==='list')return wList();
  if(sub==='learn')return wLearn(p[2]||'','ox');
  if(sub==='syn')return wLearn(p[2]||'','syn');
  WLD={k:'wl',base:'#/words/learn',days:21,title:'Kelime öğrenme'};
  Promise.all([wlAll(),wlLoad(),wsAll(),loadDraft('syn')]).then(function(r){
    var all=r[0],v=r[1],sy=r[2],sv=r[3]||{m:{}};
    var ls=wlStats(all,v),sl=0,sdue=0;sy.forEach(function(c){var m=(sv.m||{})[c.id];if(m&&m.s>=3)sl++});
    var h='<h2>Kelime</h2><p class="mut" style="margin-top:-6px">İki şey var: Oxford 5000’i öğren, yazıda puan kazandıran eş anlamlıları öğren. İkisi de kısa turlarla, aralıklı tekrarla çalışır.</p>'+
    '<div class="kinds"><div class="kind"><h3>Oxford 5000 kelime öğrenme</h3><div class="meta">'+ls.learned+' / '+ls.total+' kelime öğrenildi. Üç kez, farklı zamanlarda doğru bilince öğrenilmiş sayılır.</div><div class="row"><a class="pill p" href="#/words/learn/go">Tura başla</a><a class="pill" href="#/words/learn">Ayrıntı</a></div></div>'+
    '<div class="kind"><h3>Eş anlamlılar</h3><div class="meta">'+sl+' / '+sy.length+' öğrenildi. “important” yerine “crucial” gibi, yazıda kullanabileceğin güçlü kelimeler.</div><div class="row"><a class="pill p" href="#/words/syn/go">Tura başla</a><a class="pill" href="#/words/syn">Ayrıntı</a></div></div></div>'+
    '<div class="card" style="margin-top:16px"><b>Eş anlamlıları nasıl kullanmalı?</b><ul style="margin:8px 0 0 18px;padding:0"><li>Önce 5 kelime seç, cümle içinde rahat kullanana kadar çalış. Sonra 5 kelime daha ekle.</li><li>Anlamından emin olmadığın kelimeyi yazıda kullanma.</li><li>Bir yazıda en fazla 5 ila 10 güçlü kelime yeter. Doğal ve açık yazmak, süslü yazmaktan iyidir.</li><li>Kelimenin cümleye uyup uymadığına bak. Örnek: “children” yerine “minors” her yerde olmaz.</li></ul></div>'+
    '<p class="mut" style="margin-top:14px;font-size:14px"><a href="#/words/list" style="color:var(--blue);font-weight:700">Oxford 5000 listesini aç</a></p>';
    APP.innerHTML=h;
  });
}

/* kelime öğrenme turu: Oxford 5000'in tamamı, 3 hafta hedefi */
var WL_N=8,WL_Q=12;
function wlAddDays(n){var d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return isoDay(d)}
var WLD={k:'wl',base:'#/words/learn',days:21,title:'Kelime öğrenme'};
function wsAll(){if(S.cache['synall'])return Promise.resolve(S.cache['synall']);return jget('data/syn.json').then(function(d){S.cache['synall']=d;return d})}
function wlLoad(){return loadDraft(WLD.k).then(function(v){v=v||{};if(!v.m)v.m={};if(!v.start)v.start=isoDay();if(!v.td||v.td.d!==isoDay())v.td={d:isoDay(),n:0};return v})}
function wlAll(){
  if(S.cache['wlall'])return Promise.resolve(S.cache['wlall']);
  return Promise.all([loadOx(),loadCore(),loadOxTr()]).then(function(r){
    var cm={};r[1].forEach(function(c){var k=c.w.toLowerCase();(cm[k]=cm[k]||[]).push(c)});
    var out=[];r[0].forEach(function(x){
      var k=x[0].toLowerCase(),c=(cm[k]||[]).filter(function(y){return posKey(y.pos)===posKey(x[1])})[0],o=r[2][k+'|'+x[1]];
      var tr=c?c.tr:(o?o[0]:''),ex=c?c.ex:(o?o[1]:'');
      if(tr)out.push({id:x[0]+'|'+x[1],w:x[0],pos:x[1],l:x[2],tr:tr,ex:ex});
    });
    S.cache['wlall']=out;return out;
  });
}
function wlStats(all,v){
  var seen=0,learned=0,solid=0,hard=0,due=0,today=isoDay();
  all.forEach(function(c){var m=v.m[c.id];if(!m)return;seen++;if(m.s>=3){learned++;if(m.rv>=3)solid++;else if(m.d&&m.d<=today)due++}else{if(m.x>0)hard++;if(wlReady(m))due++}});
  return {seen:seen,learned:learned,solid:solid,hard:hard,due:due,total:all.length,unseen:all.length-seen};
}
function wlPlan(all,v){
  var s=wlStats(all,v),dayN=diffDays(v.start)+1,left=Math.max(1,WLD.days-dayN+1);
  var quota=Math.ceil((s.unseen+v.td.n)/left);
  return {s:s,dayN:dayN,left:left,quota:quota,todayNew:v.td.n};
}
var WL_GAP=[10*60e3,2*3600e3,8*3600e3];
function wlReady(m){return Date.now()-(m.t||0)>=WL_GAP[Math.min(m.s,2)]}
function wlBuild(all,v,mode){
  var today=isoDay(),pl=wlPlan(all,v),learning=[],rech=[],fresh=[];
  all.forEach(function(c){var m=v.m[c.id];
    if(!m)fresh.push(c);
    else if(m.s<3){if(wlReady(m))learning.push(c)}
    else if(m.rv<3&&m.d&&m.d<=today)rech.push(c);
  });
  function ov(c){var m=v.m[c.id];return (m.t||0)+WL_GAP[Math.min(m.s,2)]}
  learning.sort(function(a,b){return ov(a)-ov(b)});
  rech.sort(function(a,b){return String(v.m[a.id].d).localeCompare(String(v.m[b.id].d))});
  if(mode==='hard'){return {q:learning.filter(function(c){return v.m[c.id].x>0}).concat(rech).slice(0,WL_Q),fresh:[]}}
  var q=rech.slice(0,3).concat(learning).slice(0,WL_Q);
  var allowed=Math.max(0,pl.quota-pl.todayNew);
  if(q.length<4&&pl.todayNew<24)allowed=Math.max(allowed,6);else if(q.length<4)allowed=0;
  fresh=shuffle(fresh.slice(0,400)).slice(0,Math.min(6,allowed));
  return {q:q,fresh:fresh};
}
function wlClean(w){return String(w).replace(/\s*\(.*?\)/g,'').trim()}
function wlNorm(w){return wlClean(w).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[-\s'’]/g,'')}
var WLUSED={};
function wlOpts(all,c,key,n){
  var pk=posKey(c.pos),stem=c.w.toLowerCase().slice(0,4),L=(c[key]||'').length,seen={};seen[c[key]]=1;
  var base=all.filter(function(x){return x.id!==c.id&&(c.g===undefined||(x.g!==c.g&&x.cl!==c.cl))&&(c.g===undefined||!/\ba \{\}/.test(c.bs||'')||/^[aeiou]/i.test(x.w)===/^[aeiou]/i.test(c.w))&&posKey(x.pos)===pk&&x.w.toLowerCase().slice(0,4)!==stem&&x.tr.split(/[,;]/)[0]!==c.tr.split(/[,;]/)[0]});
  if(base.length<12)base=all.filter(function(x){return x.id!==c.id&&(c.g===undefined||x.g!==c.g)&&x.w.toLowerCase().slice(0,4)!==stem&&x.tr.split(/[,;]/)[0]!==c.tr.split(/[,;]/)[0]});
  var fresh=base.filter(function(x){return !WLUSED[x.id]});
  if(fresh.length<60){WLUSED={};fresh=base}
  var cand=shuffle(fresh).slice(0,150);
  cand.sort(function(a,b){return Math.abs((a[key]||'').length-L)-Math.abs((b[key]||'').length-L)});
  var top=shuffle(cand.slice(0,50)),out=[];
  for(var i=0;i<top.length&&out.length<n;i++){var v=top[i][key];if(!seen[v]){seen[v]=1;out.push(top[i]);WLUSED[top[i].id]=1}}
  return out;
}
function wLearn(sub,deck){
  if(deck==='syn')WLD={k:'syn',base:'#/words/syn',days:7,title:'Eş anlamlılar'};else if(deck==='ox')WLD={k:'wl',base:'#/words/learn',days:21,title:'Kelime öğrenme'};
  Promise.all([WLD.k==='syn'?wsAll():wlAll(),wlLoad()]).then(function(r){
    var all=r[0],v=r[1];
    if(sub==='go'||sub==='hard'||sub==='fast')return wlSession(all,v,sub);
    var pl=wlPlan(all,v),s=pl.s,pct=Math.round(s.learned/s.total*100);
    var todayLeft=Math.max(0,pl.quota-pl.todayNew);
    var behind=pl.dayN>WLD.days;
    var h='<div class="row" style="justify-content:space-between"><h2 style="margin:0">'+WLD.title+'</h2><a class="pill sm" href="#/words">← Kelime</a></div>'+
    '<p class="mut">'+(WLD.k==='syn'?'Yazıda “people, important, good” gibi basit kelimelerin yerine kullanabileceğin '+s.total+' güçlü eş anlamlı. Her sorusunda basit kelimenin yerine ne geleceğini seçersin. ':'Oxford 5000 listesindeki '+s.total+' kelimenin hepsi burada. ')+'Bir kelime, farklı zamanlarda üç kez doğru bilince “öğrenildi” sayılır: aynı kelime ilk doğrudan 2 saat, ikinci doğrudan 8 saat sonra yeniden sorulur. Yanlış bildiğin kelime başa döner. Öğrenilen kelime 2 ve 5 gün sonra bir kez daha sorulur.</p>'+
    '<div class="card"><div class="row" style="justify-content:space-between"><b>'+s.learned+' / '+s.total+' kelime öğrenildi</b><span class="mut">%'+pct+'</span></div><div class="pbar" style="margin:10px 0"><i style="width:'+pct+'%"></i></div>'+
    '<div class="grid3"><div class="stat"><span class="mut">Öğreniliyor</span><b>'+(s.seen-s.learned)+'</b></div><div class="stat"><span class="mut">Zorlananlar</span><b>'+s.hard+'</b></div><div class="stat"><span class="mut">Henüz görmediğin</span><b>'+s.unseen+'</b></div></div><p class="mut" style="margin:10px 0 0;font-size:14px">Şu an sorulabilecek kelime: <b>'+wlBuild(all,v,'go').q.length+'</b> · Tekrarı gelen: <b>'+s.due+'</b></p></div>'+
    '<div class="card" style="margin-top:12px"><h3 style="margin-top:0">Bugünkü hedef · '+(behind?(WLD.days+' gün doldu'):pl.dayN+'. gün / '+WLD.days)+'</h3><p style="margin:0 0 8px">'+(behind?'Günde <b>'+Math.min(pl.quota,60)+'</b> yeni kelime ile devam et.':'Bugün <b>'+pl.quota+'</b> yeni kelime öğrenirsen '+(WLD.days===7?'1 haftada':'3 haftada')+' listeyi bitirirsin.')+' Bugüne kadar <b>'+pl.todayNew+'</b> yeni kelime gördün'+(todayLeft?', <b>'+todayLeft+'</b> kaldı.':'. Bugünkü hedef tamam.')+'</p><p class="mut" style="margin:0 0 12px;font-size:14px">Bir tur kısadır. Yeni kelimeler önce gösterilir, sorular ise daha sonraki turlarda gelir. Aynı kelime bir turda yalnızca bir kez sorulur, seriye sayılan doğrular farklı zamanlarda toplanır. Boş vakitlerinde istediğin kadar tur çöz.</p>'+
    '<div class="row"><a class="pill p lg" href="'+WLD.base+'/go">Tura başla</a>'+(s.hard?'<a class="pill" href="'+WLD.base+'/hard">Zorlandıklarım ('+s.hard+')</a>':'')+'</div></div>'+
    '<p class="mut" style="margin-top:12px;font-size:13px">İlerlemen hesabına kaydolur, telefonda ve bilgisayarda aynıdır.</p>';
    APP.innerHTML=h;
  });
}
function wlSession(all,v,mode){
  var bd=wlBuild(all,v,mode),fresh=bd.fresh,q=shuffle(bd.q).map(function(c){return {c:c}}),Z0=q.length;
  if(!q.length&&!fresh.length){APP.innerHTML='<h2>Kelime öğrenme</h2><div class="card">Şu an sorulacak kelime yok. Bir süre sonra (10 dakika ile 8 saat arası) ya da yarın tekrar bakmak için gel.</div><p><a class="pill" href="'+WLD.base+'">Geri dön</a></p>';return}
  WLUSED={};var Z={ok:0,bad:0,newL:0,miss:{},ans:false,done:0},cur=null;
  function intro(){
    if(!fresh.length){run();return}
    APP.innerHTML='<div class="row" style="justify-content:space-between"><a class="pill sm" href="'+WLD.base+'">← Çık</a><span class="mut">Yeni kelimeler · '+fresh.length+'</span></div><h2 style="margin-top:8px">Önce şu kelimelere bak</h2><p class="mut" style="margin-top:-6px">Anlamı ve örnek cümleyi oku, sesi dinle. Bu kelimeler birazdan değil, daha sonraki turlarda sorulacak. Bilmediğin soruda tahmin etme, “Bilmiyorum” de.</p>'+
    fresh.map(function(c,i){return '<div class="card" style="margin-bottom:8px"><div class="row" style="justify-content:space-between"><span><b style="font-size:20px">'+esc(c.w)+'</b> <span class="mut">'+esc(c.pos)+' · '+esc(c.l)+'</span></span><button class="pill sm" data-say="'+i+'" type="button" aria-label="Dinle">🔊</button></div><div style="margin:4px 0"><b>'+esc(c.tr)+'</b></div><div class="mut fex">'+hiEx(c.ex)+'</div></div>'}).join('')+
    '<div class="row" style="margin:12px 0"><button class="pill p lg" id="go" type="button">Tamam, devam</button></div>';
    $$('[data-say]').forEach(function(b){b.onclick=function(){speakWord(fresh[+b.getAttribute('data-say')].w)}});
    $('#go').onclick=function(){
      fresh.forEach(function(c){v.m[c.id]={s:0,x:0,c:0,rv:0,d:null,f:isoDay(),t:Date.now()};v.td.n++});
      wlSave(v);fresh=[];Z.newSeen=true;run();
    };
    window.scrollTo(0,0);
  }
  function gapIns(c,gap){var at=Math.min(q.length,gap);q.splice(at,0,c)}
  function mk(c,retry){
    var m=v.m[c.id],s=m.s,typed=false,t;
    if(WLD.k==='syn'){
      var bsent=esc(c.bs).replace('{}','<b class="hl">'+esc(c.bw)+'</b>');
      if(s>=1&&!retry){var o2={c:c,t:'typed'};o2.p='<span class="qx">'+bsent+'</span><div class="mut qs">Kalın ifadenin yerine geçebilecek eş anlamlıyı yaz. Harf sayısı: '+wlClean(c.w).replace(/[-\s]/g,'').length+(s===1?', ilk harf: '+wlClean(c.w).charAt(0):'')+'</div>';return o2}
      var o3={c:c,t:'sub'};o3.p='<span class="qx">'+bsent+'</span><div class="mut qs">Kalın ifadenin yerine hangisi gelebilir? (aynı anlam)</div>';
      o3.opts=shuffle([c].concat(wlOpts(all,c,'w',4))).map(function(x){return {t:x.w,ok:x.id===c.id}});return o3;
    }
    if(s>=1&&!retry)typed=true;
    var bm=(c.ex||'').match(/\[([^\]]+)\]/),hasEx=!!bm&&bm[1].toLowerCase()===wlClean(c.w).toLowerCase()&&!/\b(a|an)\s+\[/i.test(c.ex);
    if(typed)t='typed';else if(!retry&&hasEx)t='cloze';else t='en2tr';
    var o={c:c,t:t};
    if(t==='en2tr'){o.p='<span class="qw">'+esc(c.w)+'</span> <span class="mut">'+esc(c.pos)+'</span><div class="mut qs">Türkçe anlamı hangisi?</div>';o.opts=shuffle([c].concat(wlOpts(all,c,'tr',4))).map(function(x){return {t:x.tr,ok:x.id===c.id}})}
    else if(t==='tr2en'){o.p='<span class="qw">'+esc(c.tr)+'</span> <span class="mut">'+esc(c.pos)+'</span><div class="mut qs">Hangi İngilizce kelime?</div>';o.opts=shuffle([c].concat(wlOpts(all,c,'w',4))).map(function(x){return {t:x.w,ok:x.id===c.id}})}
    else if(t==='cloze'){o.p='<span class="qx">'+blankEx(c.ex)+'</span><div class="mut qs">Boşluğa hangisi uyar?</div>';o.opts=shuffle([c].concat(wlOpts(all,c,'w',4))).map(function(x){return {t:x.w,ok:x.id===c.id}})}
    else{o.p='<span class="qw">'+esc(c.tr)+'</span> <span class="mut">'+esc(c.pos)+'</span>'+(hasEx?'<div class="qx" style="margin-top:6px">'+blankEx(c.ex)+'</div>':'')+'<div class="mut qs">İngilizcesini yaz. Harf sayısı: '+wlClean(c.w).replace(/[-\s]/g,'').length+(s===1?', ilk harf: '+wlClean(c.w).charAt(0):'')+'</div>'}
    return o;
  }
  function grade(c,right,retry){
    var m=v.m[c.id];m.t=Date.now();
    if(right&&retry){Z.ok++;wlSave(v);return}
    if(right){
      m.c++;
      if(m.s>=3){ // sağlamlaştırma sorusu
        m.rv=(m.rv||0)+1;m.d=m.rv===1?wlAddDays(5):m.rv>=2?null:wlAddDays(2);if(m.rv>=2){m.rv=3;m.d=null}
      }else{
        m.s++;
        if(m.s>=3){Z.newL++;m.rv=0;m.d=wlAddDays(2)}
      }
      Z.ok++;
    }else{
      if(retry){wlSave(v);return}
      m.x++;Z.bad++;Z.miss[c.id]=c;
      if(m.s>=3){m.s=1;m.rv=0;m.d=null}else m.s=0;
    }
    wlSave(v);
  }
  function run(){
    if(!q.length){fin();return}
    var it=q.shift(),c=it.c,m=v.m[c.id],retry=!!it.retry;cur=mk(c,retry);Z.ans=false;
    var total=Z0+Z.bad;
    APP.innerHTML='<div class="row" style="justify-content:space-between"><a class="pill sm" href="'+WLD.base+'">← Çık</a><span class="mut">Kalan '+(q.length+1)+' · Doğru '+Z.ok+'</span></div><div class="pbar" style="margin:12px 0"><i style="width:'+Math.round(Z.done/Math.max(1,total)*100)+'%"></i></div>'+
    '<div class="card qcard"><div class="mut" style="font-size:13px;margin-bottom:6px">'+(retry?'Tekrar dene (seriye sayılmaz)':m.s>=3?'Tekrar':'Seri: '+m.s+' / 3')+'</div><div class="qp">'+cur.p+'</div>'+
    (cur.t==='typed'?'<div class="row" style="margin-top:12px"><input id="ty" class="srch" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Cevabın" placeholder="Cevabını yaz"><button class="pill p" id="ck" type="button">Kontrol et</button></div>':
    '<div class="qopts" id="qo">'+cur.opts.map(function(o,j){return '<button type="button" class="qo" data-j="'+j+'"><span class="qn">'+(j+1)+'</span><span>'+esc(o.t)+'</span></button>'}).join('')+'<button type="button" class="qo" id="dk" data-j="-1"><span class="qn">0</span><span>Bilmiyorum</span></button></div>')+'<div id="fb"></div></div>';
    function after(right){
      Z.ans=true;grade(c,right,retry);Z.done++;
      var m2=v.m[c.id];
      if(!right&&!retry)gapIns({c:c,retry:true},3);
      var msg=right?(m2.s>=3&&m2.rv===0?'Öğrendin! Bu kelime 2 gün sonra bir kez daha sorulacak.':(retry?'Güzel. Seriye bir sonraki turda devam edeceğiz.':m2.s<3?'Seri '+m2.s+' / 3. Bir sonraki doğrun daha sonraki bir turda gelecek.':(m2.rv>=3?'Kalıcı oldu':'İyi, bir tekrar daha gelecek'))):'Yanlış. Bu kelime birazdan tekrar gelecek.';
      $('#fb').innerHTML='<div class="fbk '+(right?'g':'b')+'"><b>'+(right?'✓ Doğru':'✗ Yanlış')+'</b> · '+esc(msg)+'<div class="fex"><b>'+esc(c.w)+'</b> '+esc(c.pos)+' = '+esc(c.tr)+'</div><div class="fex">'+hiEx(c.ex)+'</div></div><div class="row" style="margin-top:12px"><button class="pill" id="sp" type="button">🔊 Dinle</button><button class="pill p" id="nx" type="button">'+(q.length?'Sonraki →':'Sonucu gör')+'</button></div>';
      $('#sp').onclick=function(){speakWord(c.w)};$('#nx').onclick=run;setTimeout(function(){var n=$('#nx');if(n)n.focus()},350);var fbe=$('#fb');if(fbe&&fbe.scrollIntoView)fbe.scrollIntoView({block:'nearest',behavior:'smooth'});var tin=$('#ty');if(tin){tin.style.borderColor=right?'#1a9b57':'#d93b2b';tin.style.background=right?'#e9f8f0':'#fdeceb'}
    }
    if(cur.t==='typed'){
      var ty=$('#ty');ty.focus();
      var chk=function(){if(Z.ans)return;var val=wlNorm(ty.value);if(!val)return;ty.disabled=true;$('#ck').disabled=true;var t1=c.tr.split(/[,;]/)[0],ok=val===wlNorm(c.w)||(WLD.k==='syn'&&all.some(function(x){return (x.g===c.g||(x.cl===c.cl&&x.cl!==9&&x.pos===c.pos))&&wlNorm(x.w)===val}))||all.some(function(x){return x.id!==c.id&&posKey(x.pos)===posKey(c.pos)&&x.tr.split(/[,;]/)[0]===t1&&wlNorm(x.w)===val});after(ok)};
      $('#ck').onclick=chk;ty.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();e.stopPropagation();chk()}};
      WKEY=function(e){if(Z.ans&&(e.key==='Enter'||e.key==='ArrowRight')){e.preventDefault();var nx=$('#nx');if(nx)nx.click()}};
    }else{
      var choose=function(j){if(Z.ans)return;$$('.qo',$('#qo')).forEach(function(b,k){b.disabled=true;if(k<cur.opts.length&&cur.opts[k].ok)b.classList.add('good');else if(k===j)b.classList.add('bad')});after(j>=0&&!!cur.opts[j].ok)};
      $$('.qo',$('#qo')).forEach(function(b){b.onclick=function(){choose(+b.getAttribute('data-j'))}});
      WKEY=function(e){var n=parseInt(e.key,10);if(!Z.ans&&e.key==='0')choose(-1);else if(!Z.ans&&n>=1&&n<=cur.opts.length)choose(n-1);else if(Z.ans&&(e.key==='Enter'||e.key==='ArrowRight')){e.preventDefault();var nx=$('#nx');if(nx)nx.click()}};
    }
  }
  function fin(){
    WKEY=null;if(Z.ok+Z.bad>0)saveAttempt({kind:'words',week:'Kelime öğrenme',score:Z.ok,total:Z.ok+Z.bad,band:null,data:{learned:Z.newL}});
    var pl=wlPlan(all,v),ms=Object.keys(Z.miss).map(function(k){return Z.miss[k]});
    
    if(!Z.ok&&!Z.bad){APP.innerHTML='<h2>Yeni kelimeleri gördün</h2><div class="card"><p style="margin:0">Bu kelimeler ilk doğru turuna hazır olunca sorulacak. Yaklaşık 10 dakika sonra yeni bir tur başlat. Aralarda başka işlerini yap.</p></div><div class="row" style="margin-top:12px"><a class="pill" href="'+WLD.base+'">Özet</a></div>';window.scrollTo(0,0);return}
    APP.innerHTML='<h2>Tur bitti</h2><div class="card"><div class="grid3"><div class="stat"><span class="mut">Doğru</span><b>'+Z.ok+'</b></div><div class="stat"><span class="mut">Yanlış</span><b>'+Z.bad+'</b></div><div class="stat"><span class="mut">Yeni öğrenilen</span><b>'+Z.newL+'</b></div></div>'+
    '<p style="margin:12px 0 0"><b>'+pl.s.learned+' / '+pl.s.total+'</b> kelime öğrenildi. Bugün '+pl.todayNew+' yeni kelime gördün, hedef '+pl.quota+'.</p></div>'+
    (ms.length?'<h3>Takıldığın kelimeler</h3>'+ms.map(function(c){return '<div class="miss"><b>'+esc(c.w)+'</b> <span class="mut">'+esc(c.pos)+'</span> · '+esc(c.tr)+'<div class="fex">'+hiEx(c.ex)+'</div></div>'}).join('')+'<p class="mut" style="font-size:13px">Bu kelimeler seri 0\'dan başlar ve bir sonraki turda önce karşına çıkar.</p>':'<p class="ok">Hepsi doğru!</p>')+
    '<div class="row" style="margin-top:12px"><a class="pill p" href="'+WLD.base+'/go" id="again">Bir tur daha</a><a class="pill" href="'+WLD.base+'">Özet</a></div>';
    $('#again').onclick=function(e){e.preventDefault();wLearn('go')};
    window.scrollTo(0,0);
  }
  intro();
}
function wlSave(v){saveDraft(WLD.k,v)}

/* flashcards */
function wCards(deckId){
  Promise.all([getDeck(deckId),loadWS()]).then(function(r){
    var deck=r[0],st=r[1];
    if(!deck.length){APP.innerHTML='<h2>'+esc(deckTitle(deckId))+'</h2><div class="card">Bu listede henüz kelime yok.'+(deckId==='review'?' Quizde yanlış yaptığın veya “Tekrar” dediğin kelimeler burada toplanır.':'')+'</div><p><a class="pill" href="#/words">Geri dön</a></p>';return}
    var order=shuffle(deck.filter(function(c){return !st.known[c.w]}));
    if(order.length<12)order=order.concat(shuffle(deck.filter(function(c){return st.known[c.w]})));
    order=order.slice(0,15);
    var C={i:0,flip:false,seen:0,hard:[],ok:0};
    function draw(){
      if(C.i>=order.length){
        saveAttempt({kind:'cards',week:deckTitle(deckId),score:C.ok,total:order.length,band:null,data:{hard:C.hard}});
        APP.innerHTML='<h2>Tamamlandı</h2><div class="card"><p style="font-size:20px;margin:0 0 8px"><b>'+C.ok+'</b> kelimeyi biliyorum dedin, <b>'+C.hard.length+'</b> kelime tekrar listene girdi.</p>'+(C.hard.length?'<p class="mut">Tekrar edecekler: '+C.hard.map(function(w){return '<b>'+esc(w)+'</b>'}).join(', ')+'</p>':'')+'<div class="row"><a class="pill p" href="#/words/quiz/'+deckId+'">Quizle dene</a><a class="pill" href="#/words/cards/'+deckId+'" id="again">Yeni kartlar</a><a class="pill" href="#/words">Kelime atölyesi</a></div></div>';
        $('#again').onclick=function(e){e.preventDefault();wCards(deckId)};
        return;
      }
      var c=order[C.i];
      APP.innerHTML='<div class="row" style="justify-content:space-between"><a class="pill sm" href="#/words">← Geri</a><span class="mut">'+esc(deckTitle(deckId))+' · '+(C.i+1)+'/'+order.length+'</span></div><div class="pbar" style="margin:12px 0"><i style="width:'+Math.round(C.i/order.length*100)+'%"></i></div>'+
      '<div class="fc'+(C.flip?' flip':'')+'" id="fc" tabindex="0" role="button" aria-label="Kartı çevir"><div class="fci"><div class="fcf"><span class="badge">'+esc(c.l||'')+' · '+esc(c.t||'')+'</span><div class="fw">'+esc(c.w)+'</div><div class="mut">'+esc(c.pos||'')+'</div><button type="button" class="spkb big" id="fs" aria-label="Sesli oku">🔊</button><div class="mut" style="margin-top:14px;font-size:14px">Anlamı görmek için dokun</div></div><div class="fcb"><div class="fw sm">'+esc(c.tr)+'</div><p class="fex">'+hiEx(c.ex)+'</p></div></div></div>'+
      '<div class="row fcbtn"><button class="pill" id="b-h">↺ Tekrar</button><button class="pill p" id="b-k">✓ Biliyorum</button></div><p class="mut" style="text-align:center;font-size:13px">Klavye: Boşluk çevirir, ← tekrar, → biliyorum</p>';
      var fc=$('#fc');
      function flip(){C.flip=!C.flip;fc.classList.toggle('flip',C.flip)}
      fc.onclick=function(e){if(e.target.id==='fs')return;flip()};
      $('#fs').onclick=function(e){e.stopPropagation();speakWord(c.w)};
      function mark(k){
        if(k){st.known[c.w]=1;delete st.hard[c.w];st.ok[c.w]=2;C.ok++}else{st.hard[c.w]=1;delete st.known[c.w];st.ok[c.w]=0;C.hard.push(c.w)}
        saveWS(st);C.i++;C.flip=false;draw();
      }
      $('#b-k').onclick=function(){mark(true)};$('#b-h').onclick=function(){mark(false)};
      WKEY=function(e){if(e.key===' '||e.key==='Enter'){e.preventDefault();flip()}else if(e.key==='ArrowRight')mark(true);else if(e.key==='ArrowLeft')mark(false)};
    }
    draw();
  });
}
var WKEY=null;
document.addEventListener('keydown',function(e){if(WKEY&&!/INPUT|TEXTAREA|SELECT/.test((e.target||{}).tagName||''))WKEY(e)});

/* quiz */
function wQuiz(deckId){
  Promise.all([getDeck(deckId),loadCore(),loadWS()]).then(function(r){
    var deck=r[0],pool=r[1].concat(S.cache['w1']||[]),st=r[2];
    if(deck.length<4){APP.innerHTML='<h2>'+esc(deckTitle(deckId))+'</h2><div class="card">Quiz için listede en az 4 kelime olmalı.</div><p><a class="pill" href="#/words">Geri dön</a></p>';return}
    var pick=deck.map(function(c){return {c:c,k:(st.known[c.w]?1:0)+Math.random()}}).sort(function(a,b){return a.k-b.k}).slice(0,10).map(function(x){return x.c});
    pick=shuffle(pick);
    var types=shuffle(['en2tr','cloze','tr2en','tf','cloze','en2tr','tr2en','cloze','tf','en2tr']);
    function distr(c,n,key){
      var pk=posKey(c.pos);var seen={};seen[c[key]]=1;var out=[];
      var cand=shuffle(pool.filter(function(x){return x.w!==c.w}));
      cand.sort(function(a,b){return (posKey(b.pos)===pk?1:0)-(posKey(a.pos)===pk?1:0)});
      var same=cand.filter(function(x){return posKey(x.pos)===pk});var rest=cand.filter(function(x){return posKey(x.pos)!==pk});
      same=shuffle(same);cand=same.concat(shuffle(rest));
      for(var i=0;i<cand.length&&out.length<n;i++){var v=cand[i][key];if(!seen[v]){seen[v]=1;out.push(cand[i])}}
      return out;
    }
    var Q=pick.map(function(c,i){
      var t=types[i];if(t==='cloze'&&!/\[[^\]]+\]/.test(c.ex))t='en2tr';
      var q={c:c,t:t};
      if(t==='en2tr'){q.prompt='<span class="qw">'+esc(c.w)+'</span> <span class="mut">'+esc(c.pos||'')+'</span><div class="mut qs">Türkçe anlamı hangisi?</div>';q.opts=shuffle([c].concat(distr(c,3,'tr'))).map(function(x){return {t:x.tr,ok:x.w===c.w}})}
      else if(t==='tr2en'){q.prompt='<span class="qw">'+esc(c.tr)+'</span><div class="mut qs">Hangi İngilizce kelime?</div>';q.opts=shuffle([c].concat(distr(c,3,'w'))).map(function(x){return {t:x.w,ok:x.w===c.w}})}
      else if(t==='cloze'){q.prompt='<span class="qx">'+blankEx(c.ex)+'</span><div class="mut qs">Boşluğa hangisi uyar?</div>';q.opts=shuffle([c].concat(distr(c,3,'w'))).map(function(x){return {t:x.w,ok:x.w===c.w}})}
      else{var truth=Math.random()<.5;var o=truth?c:distr(c,1,'tr')[0];q.prompt='<span class="qw">'+esc(c.w)+'</span> = <span class="qw">'+esc(o.tr)+'</span><div class="mut qs">Bu eşleşme doğru mu?</div>';q.opts=[{t:'Doğru',ok:truth},{t:'Yanlış',ok:!truth}]}
      return q;
    });
    var Z={i:0,score:0,miss:[],ans:false};
    function draw(){
      if(Z.i>=Q.length){
        var pct=Math.round(Z.score/Q.length*100);
        award(Z.score*3+5,'quiz');saveAttempt({kind:'quiz',week:deckTitle(deckId),score:Z.score,total:Q.length,band:null,data:{}});APP.innerHTML='<h2>Quiz bitti</h2><div class="card"><div class="stat"><span class="mut">Skorun</span><b>'+Z.score+' / '+Q.length+'</b></div><p class="mut">'+(pct>=80?'Çok iyi, bu kelimeler oturmuş.':pct>=50?'İyi gidiyorsun. Yanlışlara bir kez daha bak.':'Sorun değil. Önce flashcard ile gör, sonra tekrar dene.')+'</p>'+
        (Z.miss.length?'<h3>Yanlışların</h3>'+Z.miss.map(function(c){return '<div class="miss"><b>'+esc(c.w)+'</b> <span class="mut">'+esc(c.pos||'')+'</span> · '+esc(c.tr)+'<div class="fex">'+hiEx(c.ex)+'</div></div>'}).join('')+'<p class="mut" style="font-size:13px">Bu kelimeler “Tekrar listem”e eklendi.</p>':'<p class="ok">Hepsi doğru!</p>')+
        '<div class="row"><a class="pill p" href="#/words/quiz/'+deckId+'" id="again">Yeni quiz</a><a class="pill" href="#/words/cards/'+deckId+'">Flashcard</a><a class="pill" href="#/words">Kelime atölyesi</a></div></div>';
        $('#again').onclick=function(e){e.preventDefault();wQuiz(deckId)};WKEY=null;return;
      }
      var q=Q[Z.i];Z.ans=false;
      APP.innerHTML='<div class="row" style="justify-content:space-between"><a class="pill sm" href="#/words">← Geri</a><span class="mut">'+esc(deckTitle(deckId))+' · Soru '+(Z.i+1)+'/'+Q.length+' · Doğru: '+Z.score+'</span></div><div class="pbar" style="margin:12px 0"><i style="width:'+Math.round(Z.i/Q.length*100)+'%"></i></div>'+
      '<div class="card qcard"><div class="qp">'+q.prompt+'</div><div class="qopts" id="qo">'+q.opts.map(function(o,j){return '<button type="button" class="qo" data-j="'+j+'"><span class="qn">'+(j+1)+'</span><span>'+esc(o.t)+'</span></button>'}).join('')+'</div><div id="fb"></div></div>';
      function choose(j){
        if(Z.ans)return;Z.ans=true;
        var o=q.opts[j],right=!!o.ok;
        $$('.qo',$('#qo')).forEach(function(b,k){b.disabled=true;if(q.opts[k].ok)b.classList.add('good');else if(k===j)b.classList.add('bad')});
        if(right){Z.score++;st.ok[q.c.w]=(st.ok[q.c.w]||0)+1;if(st.ok[q.c.w]>=2){st.known[q.c.w]=1;delete st.hard[q.c.w]}}
        else{Z.miss.push(q.c);st.hard[q.c.w]=1;delete st.known[q.c.w];st.ok[q.c.w]=0}
        saveWS(st);
        var ans=q.t==='tf'?(q.opts[0].ok?'Doğru':'Yanlış'):q.opts.filter(function(x){return x.ok})[0].t;
        $('#fb').innerHTML='<div class="fbk '+(right?'g':'b')+'"><b>'+(right?'✓ Doğru':'✗ Yanlış')+'</b>'+(right?'':' · Doğrusu: <b>'+esc(ans)+'</b>')+'<div class="fex"><b>'+esc(q.c.w)+'</b> = '+esc(q.c.tr)+'</div><div class="fex">'+hiEx(q.c.ex)+'</div></div><div class="row" style="margin-top:12px"><button class="pill p" id="nx">'+(Z.i+1>=Q.length?'Sonucu gör':'Sonraki →')+'</button></div>';
        $('#nx').onclick=function(){Z.i++;draw()};$('#nx').focus();
      }
      $$('.qo',$('#qo')).forEach(function(b){b.onclick=function(){choose(parseInt(b.getAttribute('data-j'),10))}});
      WKEY=function(e){var n=parseInt(e.key,10);if(!Z.ans&&n>=1&&n<=q.opts.length)choose(n-1);else if(Z.ans&&(e.key==='Enter'||e.key==='ArrowRight')){e.preventDefault();var nx=$('#nx');if(nx)nx.click()}};
    }
    draw();
  });
}

/* Oxford 5000 list */
function wList(){
  Promise.all([loadOx(),loadCore(),loadOxTr()]).then(function(r){
    var ox=r[0],core=r[1],otr=r[2];var map={};core.forEach(function(c){map[c.w.toLowerCase()]=c});
    var tb0=parseFloat(getTarget()),F={q:'',l:(!isNaN(tb0)&&tb0<=6)?'B2':(!isNaN(tb0)&&tb0>=7.5)?'C1':'all',c:false,n:150};
    APP.innerHTML='<div class="row" style="justify-content:space-between"><h2 style="margin:0">Oxford 5000 · B2 ve C1</h2><a class="pill sm" href="#/words">← Geri</a></div><p class="mut">Listede '+ox.length+' kelime var. Hepsinin Türkçe anlamı ve örnek cümlesi var; ★ işaretliler IELTS öncelikli seçkidir.</p><div class="row" style="margin-bottom:12px"><input id="q" class="srch" type="search" placeholder="Kelime ara…" autocomplete="off"><select class="sel" id="lv"><option value="all"'+(F.l==="all"?" selected":"")+'>B2 + C1</option><option'+(F.l==="B2"?" selected":"")+'>B2</option><option'+(F.l==="C1"?" selected":"")+'>C1</option></select><label class="chk sm"><input type="checkbox" id="co"><span>Yalnız ★</span></label></div><div id="ls"></div><div class="row" style="margin-top:12px"><button class="pill" id="more" style="display:none">Daha fazla göster</button></div>';
    function draw(){
      var q=F.q.toLowerCase();
      function info(x){var c=map[x[0].toLowerCase()];if(c)return {tr:c.tr,ex:c.ex,st:1};var o=otr[x[0].toLowerCase()+'|'+x[1]];return o?{tr:o[0],ex:o[1]}:{tr:'',ex:''}}
      var rows=ox.filter(function(x){if(!((F.l==='all'||x[2]===F.l)&&(!F.c||x[3])))return false;if(!q)return true;return x[0].toLowerCase().indexOf(q)>=0||info(x).tr.toLowerCase().indexOf(q)>=0});
      var shown=rows.slice(0,F.n);
      $('#ls').innerHTML='<p class="mut" style="margin:0 0 8px">'+rows.length+' kelime · bir kelimeye tıkla, örnek cümle altında açılsın</p><div class="wl">'+shown.map(function(x,ix){var f=info(x);return '<div class="wli'+(x[3]?' st':'')+'" data-i="'+ix+'" tabindex="0" role="button" aria-expanded="false"><span><b>'+esc(x[0])+'</b> <em>'+esc(x[1])+'</em></span><span class="lv">'+esc(x[2])+'</span>'+(f.tr?'<span class="tr">'+(f.st?'★ ':'')+esc(f.tr)+'</span>':'')+'<div class="wex" hidden>'+(f.ex?'<span>'+hiEx(f.ex)+'</span><button class="spkb" data-say="'+esc(x[0])+'" aria-label="Sesli oku">🔊</button>':'')+'</div></div>'}).join('')+'</div>';
      $$('#ls .wli').forEach(function(d){var tg=function(e){if(e.target.closest&&e.target.closest('.spkb'))return;var w=d.querySelector('.wex');w.hidden=!w.hidden;d.classList.toggle('open',!w.hidden);d.setAttribute('aria-expanded',String(!w.hidden))};d.onclick=tg;d.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();tg(e)}}});
      $$('#ls [data-say]').forEach(function(b){b.onclick=function(e){e.stopPropagation();speakWord(b.getAttribute('data-say'))}});
      $('#more').style.display=rows.length>F.n?'':'none';
    }
    $('#q').oninput=function(){F.q=this.value.trim();F.n=150;draw()};
    $('#lv').onchange=function(){F.l=this.value;F.n=150;draw()};
    $('#co').onchange=function(){F.c=this.checked;F.n=150;draw()};
    $('#more').onclick=function(){F.n+=300;draw()};
    draw();
  });
}

/* mini reading quizzes with instant feedback */
function miniSets(r){
  var out=[];r.passages.forEach(function(p,pi){p.groups.forEach(function(g,gi){
    if(g.type==='tfng'||g.type==='ynng'||g.type==='mcq'||(g.type==='gap'&&!g.pre))out.push({pi:pi,gi:gi,p:p,g:g});
  })});return out;
}
var MTYPE={tfng:'True / False / Not Given',ynng:'Yes / No / Not Given',mcq:'Çoktan seçmeli',gap:'Boşluk doldurma'};
function renderMini(p){
  loadWeeks().then(function(ws){
    var wk=p[1]||sessionStorage.getItem('ip:wk')||ws[ws.length-1].id;
    return loadKind(wk,'reading').then(function(r){
      var sets=miniSets(r);
      if(p[2]!=null&&p[3]!=null){
        var s=sets.filter(function(x){return String(x.pi)===p[2]&&String(x.gi)===p[3]})[0];
        if(s)return miniRun(wk,s);
      }
      APP.innerHTML='<h2>Mini okuma soruları</h2><p class="mut" style="margin-top:-6px">Bir bölümün kısa bir kısmını çöz. Her cevaptan sonra doğru mu yanlış mı hemen görürsün, doğru cevabı öğrenirsin.</p><div class="kinds">'+sets.map(function(s){return '<div class="kind"><h3>'+esc(MTYPE[s.g.type])+'</h3><div class="meta">'+esc(s.p.title)+' · '+s.g.items.length+' soru · ~'+Math.max(3,Math.round(s.g.items.length*.9))+' dk</div><div class="row"><a class="pill p" href="#/mini/'+wk+'/'+s.pi+'/'+s.gi+'">Başla</a></div></div>'}).join('')+'</div>';
    });
  });
}
function miniRun(wk,s){
  var g=s.g,items=g.items,Z={i:0,score:0,miss:[],ans:false};
  var opts=g.type==='tfng'?['TRUE','FALSE','NOT GIVEN']:g.type==='ynng'?['YES','NO','NOT GIVEN']:null;
  var pass='<details class="mpass" open><summary>'+esc(s.p.title)+' · metni göster/gizle</summary>'+s.p.paras.map(function(x){return '<p>'+(x.l?'<b class="pl">'+esc(x.l)+'</b> ':'')+esc(x.t)+'</p>'}).join('')+'</details>';
  function draw(){
    if(Z.i>=items.length){
      award(Z.score*4+5,'mini');saveAttempt({kind:'mini',week:s.p.title,score:Z.score,total:items.length,band:null,data:{wk:wk}});APP.innerHTML='<h2>Bitti</h2><div class="card"><div class="stat"><span class="mut">Skorun</span><b>'+Z.score+' / '+items.length+'</b></div>'+(Z.miss.length?'<h3>Yanlışların</h3>'+Z.miss.map(function(m){return '<div class="miss"><div>'+esc(m.q)+'</div><div class="fex">Doğrusu: <b>'+esc(m.a)+'</b></div></div>'}).join(''):'<p class="ok">Hepsi doğru!</p>')+'<div class="row"><a class="pill p" href="#/mini/'+wk+'/'+s.pi+'/'+s.gi+'" id="again">Tekrar çöz</a><a class="pill" href="#/mini">Diğer setler</a></div></div>';
      $('#again').onclick=function(e){e.preventDefault();miniRun(wk,s)};WKEY=null;return;
    }
    var it=items[Z.i];Z.ans=false;
    var qtext=g.type==='gap'?esc(it.q).replace(/_{2,}/,'<span class="blank">_____</span>'):esc(it.q);
    var body;
    if(g.type==='gap')body='<div class="row"><input class="srch" id="gi" type="text" autocomplete="off" placeholder="Cevabın" style="flex:1"><button class="pill p" id="gc">Kontrol et</button></div>';
    else if(g.type==='mcq')body='<div class="qopts" id="qo">'+it.o.map(function(o,j){return '<button type="button" class="qo" data-v="'+'ABCDEFGHIJKL'[j]+'"><span class="qn">'+'ABCDEFGHIJKL'[j]+'</span><span>'+esc(o)+'</span></button>'}).join('')+'</div>';
    else body='<div class="qopts tri" id="qo">'+opts.map(function(o){return '<button type="button" class="qo" data-v="'+o+'"><span>'+o+'</span></button>'}).join('')+'</div>';
    APP.innerHTML='<div class="row" style="justify-content:space-between"><a class="pill sm" href="#/mini">← Geri</a><span class="mut">Soru '+(Z.i+1)+'/'+items.length+' · Doğru: '+Z.score+'</span></div><div class="pbar" style="margin:12px 0"><i style="width:'+Math.round(Z.i/items.length*100)+'%"></i></div>'+tipBox(g.type,Z.i===0)+pass+'<div class="card qcard"><p class="mut" style="margin:0 0 8px;font-size:14px">'+esc(g.instr||'')+'</p><div class="qp"><span class="qx">'+qtext+'</span></div>'+body+'<div id="fb"></div></div>';
    function done(right,shownAns){
      Z.ans=true;if(right)Z.score++;else Z.miss.push({q:it.q,a:shownAns});
      $('#fb').innerHTML='<div class="fbk '+(right?'g':'b')+'"><b>'+(right?'✓ Doğru':'✗ Yanlış')+'</b>'+(right?'':' · Doğrusu: <b>'+esc(shownAns)+'</b>')+'</div>'+(right||!TIPS[g.type]?'':'<p class="mut" style="font-size:14px;margin:8px 0 0">'+esc(TIPS[g.type].w)+'</p>')+'<div class="row" style="margin-top:12px"><button class="pill p" id="nx">'+(Z.i+1>=items.length?'Sonucu gör':'Sonraki →')+'</button></div>';
      $('#nx').onclick=function(){Z.i++;draw()};$('#nx').focus();
    }
    if(g.type==='gap'){
      var inp=$('#gi');
      function chk(){if(Z.ans)return;var v=inp.value.trim();if(!v)return;var right=it.a.some(function(x){return gk(x,v)});inp.disabled=true;$('#gc').disabled=true;done(right,it.a[0])}
      $('#gc').onclick=chk;inp.onkeydown=function(e){if(e.key==='Enter')chk()};inp.focus();WKEY=null;
    }else{
      function pickv(v,b){
        if(Z.ans)return;var right=String(v).toUpperCase()===String(it.a).toUpperCase();
        $$('.qo',$('#qo')).forEach(function(x){x.disabled=true;var xv=x.getAttribute('data-v');if(String(xv).toUpperCase()===String(it.a).toUpperCase())x.classList.add('good');else if(x===b)x.classList.add('bad')});
        var shown=g.type==='mcq'?it.a+'. '+it.o['ABCDEFGHIJKL'.indexOf(String(it.a).toUpperCase())]:it.a;
        done(right,shown);
      }
      $$('.qo',$('#qo')).forEach(function(b){b.onclick=function(){pickv(b.getAttribute('data-v'),b)}});
      WKEY=function(e){if(Z.ans&&(e.key==='Enter'||e.key==='ArrowRight')){e.preventDefault();var nx=$('#nx');if(nx)nx.click()}};
    }
  }
  draw();
}



/* ---------- train (öğretici alıştırmalar) ---------- */
var TR={list:null};
var SK=[['reading','Reading','r'],['listening','Listening','l'],['writing','Writing','w'],['speaking','Speaking','s']];
function trLoad(){
  if(TR.list)return Promise.resolve(TR.list);
  return Promise.all(['data/train.json','data/train-b1.json','data/train-b2.json'].map(function(f,i){return jget(f).then(function(d){return d||[]},function(){return []})})).then(function(r){TR.list=r[0].concat(r[1],r[2]);return TR.list});
}
var TRB='#/train';
function trProg(){return peekDraft('train')||{}}
function trSave(id,sc,tot){
  var p=trProg(),o=p[id]||{n:0,best:0};var pv=o.bp!=null?o.bp:(o.tot?o.best/o.tot:0);o.n++;o.last=sc;o.tot=tot;o.bp=Math.max(pv,sc/tot);o.best=sc;o.at=Date.now();p[id]=o;saveDraft('train',p);
}
function trBp(o){return o&&o.tot?(o.bp!=null?o.bp:o.best/o.tot):0}
function trDone(id){return trBp(trProg()[id])>=0.8}
function renderTrain(p){
  TRB='#/train';
  trLoad().then(function(D){
    if(p[1]==='mix')return trMix(D);
    var d=p[1]&&D.filter(function(x){return x.id===p[1]})[0];
    if(d)return trRun(D,d);
    trHub(D);
  },function(){APP.innerHTML='<h2>Alıştırma</h2><div class="msg err">Alıştırmalar yüklenemedi. Bağlantını kontrol edip yenile.</div>'});
}

function sameDay(ts){return !!ts&&new Date(ts).toDateString()===new Date().toDateString()}
function renderToday(p){
  trLoad().then(function(D){
    if(p[1]==='mix'){TRB='#/today';return trMix(D)}
    var dd=p[1]&&D.filter(function(x){return x.id===p[1]})[0];
    if(dd){TRB='#/today';return trLesson(D,dd)}
    TRB='#/train';
    var day=isoDay(),key='ip:'+uid()+':today:'+day,pl=lsGet(key,null),pr=trProg();
    var base=D.filter(function(d){return !/-b$/.test(d.id)});
    var PROD=['w-write','s-say'];
    function ok(id){return base.some(function(x){return x.id===id})}
    if(pl&&(!pl.r||!ok(pl.reading)||!ok(pl.listening)||!ok(pl.writing)||!ok(pl.speaking)||!ok(pl.prod)))pl=null;
    if(!pl){
      var dt=new Date(),n=Math.floor(Date.UTC(dt.getFullYear(),dt.getMonth(),dt.getDate())/864e5);pl={};
      SK.forEach(function(s,k){
        var L=base.filter(function(d){return d.skill===s[0]&&PROD.indexOf(d.id)<0});if(!L.length)return;
        var sc=L.map(function(d,i){var o=pr[d.id];var v=(o&&o.tot?trBp(o):-1)+((i+n+k)%L.length)*0.01;if(o&&o.at&&isoDay(new Date(o.at))===isoDay(new Date(Date.now()-864e5)))v+=0.15;return {d:d,v:v}});
        sc.sort(function(a,b){return a.v-b.v});pl[s[0]]=sc[0].d.id;
      });
      pl.prod=PROD[n%2];pl.r=1;lsSet(key,pl);
      for(var i=localStorage.length-1;i>=0;i--){var kk=localStorage.key(i);if(kk&&/:today:\d{4}-\d\d-\d\d$/.test(kk)&&kk!==key&&kk.slice(-10)<isoDay(new Date(Date.now()-7*864e5)))localStorage.removeItem(kk)}
    }
    var order=[['reading',null],['listening',null],['writing',null],['speaking',null],['prod',1]];
    var steps=order.map(function(o){
      var id=pl[o[0]],d=base.filter(function(x){return x.id===id})[0];if(!d)return null;
      var ob=pr[d.id],dn=sameDay((ob||{}).at)&&ob.tot&&ob.last/ob.tot>=0.5;
      return {s:o[1]?['prod',d.skill==='writing'?'Yazma çalışması':'Konuşma çalışması']:SK.filter(function(z){return z[0]===o[0]})[0],d:d,done:dn,prod:!!o[1]};
    }).filter(Boolean);
    var mixDone=lsGet('ip:'+uid()+':mixday','')===day;
    var doneN=steps.filter(function(x){return x.done}).length+(mixDone?1:0),tot=steps.length+1;
    var nextIdx=-1;steps.some(function(x,i){if(!x.done){nextIdx=i;return true}});
    var h='<div id="td"></div><h2>Bugünkü antrenman</h2><p class="mut" style="margin-top:-6px">Sırayla yap: Reading, Listening, Writing, Speaking, yazma ya da konuşma çalışması, sonra karışık tekrar. Soruların sırası ve seçenekler her seferinde değişir, istediğin adımı tekrar çözebilirsin. Her gün toplam 40 ila 60 dakika yeter. Haftada bir de <a href="#/practice" style="color:var(--blue);font-weight:700">Deneme</a> bölümünden bir tam bölüm çöz.</p>'+
    '<div class="card" style="margin:14px 0"><div class="row" style="justify-content:space-between;align-items:center"><b>'+doneN+' / '+tot+' adım tamam</b><span class="mut" style="font-size:14px">Bir adım, alıştırmayı en az %50 doğruyla bitirince tamamlanır.</span></div><div class="pbar" style="margin-top:12px"><i style="width:'+Math.round(doneN/tot*100)+'%"></i></div></div>';
    h+='<div class="kinds">'+steps.map(function(x,i){
      var o=pr[x.d.id];
      return '<div class="kind"><h3>'+(i+1)+'. '+esc(x.s[1])+' · '+esc(x.d.t)+(x.done?' <span class="badge" style="background:#dcfce7;color:#166534">Bugün tamam</span>':'')+'</h3><div class="meta">'+esc(x.d.d)+'</div><div class="row"><a class="pill '+(i===nextIdx?'p':'')+'" href="#/today/'+x.d.id+'">'+(x.done?'Tekrar çöz':'Başla')+'</a>'+(o?'<span class="mut" style="font-size:13px">en iyi %'+Math.round(trBp(o)*100)+'</span>':'')+'</div></div>';
    }).join('')+'<div class="kind"><h3>'+tot+'. Karışık tekrar'+(mixDone?' <span class="badge" style="background:#dcfce7;color:#166534">Bugün tamam</span>':'')+'</h3><div class="meta">Çözdüğün konulardan, en çok yanlış yaptıklarından ağırlıklı 8 soru.</div><div class="row"><a class="pill '+(nextIdx<0&&!mixDone?'p':'')+'" href="#/today/mix">'+(mixDone?'Yeni karışık set':'Başla')+'</a></div></div></div>';
    if(doneN>=tot)h+='<div class="card" style="margin:16px 0;border-left:4px solid var(--blue)"><b>Bugünkü liste tamam.</b><p class="mut" style="margin:6px 0 0">Daha çok çalışmak istersen aşağıdan devam et. Bir adımı tekrar çözmek de işe yarar, çünkü sorular yeniden karışır.</p></div>';
    h+='<h2 class="hh">Kelime</h2><div class="fg">'+fcard('#/words/learn','Oxford 5000 kelime turu','Kısa turlarla, aralıklı tekrarla öğren',IC.word)+fcard('#/words/syn','Eş anlamlılar','Yazıda basit kelimelerin yerine güçlü kelimeler',IC.word)+'</div><p class="mut" style="margin-top:16px;font-size:14px">Daha fazlası için: <a href="#/train" style="color:var(--blue);font-weight:700">Alıştırma</a> · <a href="#/practice" style="color:var(--blue);font-weight:700">Deneme</a> · <a href="#/plan" style="color:var(--blue);font-weight:700">Plan ve geçmiş</a></p>';
    APP.innerHTML=h;if(U)homeToday();
  },function(){APP.innerHTML='<h2>Bugünkü antrenman</h2><div class="msg err">Alıştırmalar yüklenemedi. Bağlantını kontrol edip yenile.</div>'});
}
function trHub(D){
  var pr=trProg(),doneN=D.filter(function(d){return trDone(d.id)}).length,tried=D.filter(function(d){return pr[d.id]}).length;
  var next=D.filter(function(d){return !trDone(d.id)})[0];
  var h='<h2>Alıştırma</h2><p class="mut" style="margin-top:-6px">Burada sınav gibi çözmezsin, öğrenirsin. Önce kısa bir ders, sonra anında geri bildirimli sorular. Yanlışlarını tekrar edersin. Gerçek sınav ekranı için <a href="#/practice" style="color:var(--blue);font-weight:700">Deneme</a> bölümüne git.</p>'+
  '<div class="guide">'+GD.flow([['1. Öğren','Kısa ders'],['2. Dene','Sorular'],['3. Anla','Neden yanlış?'],['4. Tekrarla','Yanlışları yeniden çöz']])+'</div>'+
  '<div class="card" style="margin:14px 0"><div class="row" style="justify-content:space-between;align-items:center"><span><b>'+doneN+' / '+D.length+' alıştırma tamam</b><br><span class="mut" style="font-size:14px">%80 ve üstü alınca alıştırma tamamlanmış sayılır.</span></span>'+
  (next?'<a class="pill p" href="#/train/'+next.id+'">'+(tried?'Sıradaki: ':'Başla: ')+esc(next.t)+'</a>':'<a class="pill p" href="#/practice">Denemeye geç</a>')+'</div><div class="pbar" style="margin-top:12px"><i style="width:'+Math.round(doneN/D.length*100)+'%"></i></div></div>';
  SK.forEach(function(s){
    var L=D.filter(function(d){return d.skill===s[0]});
    h+='<h2 class="hh">'+s[1]+'</h2><div class="kinds">'+L.map(function(d){
      var o=pr[d.id];
      return '<div class="kind"><h3>'+esc(d.t)+(trDone(d.id)?' <span class="badge" style="background:#dcfce7;color:#166534">Tamam</span>':'')+'</h3><div class="meta">'+esc(d.d)+'</div><div class="row"><a class="pill p" href="#/train/'+d.id+'">'+(o?'Tekrar çöz':'Başla')+'</a><span class="mut" style="font-size:13px">rastgele sorular'+(o?' · en iyi %'+Math.round(trBp(o)*100):'')+'</span></div></div>';
    }).join('')+'</div>';
  });
  h+='<h2 class="hh">Gerçek sorularla pekiştir</h2><p class="mut" style="margin-top:-6px">Alıştırmalar özgün çalışma sorularıdır. Gerçek IELTS soruları için resmî ücretsiz örnekleri çöz.</p><div class="row" style="gap:8px;flex-wrap:wrap"><a class="pill" target="_blank" rel="noopener" href="https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test">IELTS.org örnek sorular ↗</a><a class="pill" target="_blank" rel="noopener" href="https://takeielts.britishcouncil.org/take-ielts/prepare/free-ielts-practice-tests">British Council ücretsiz testler ↗</a></div>'+
  '<h2 class="hh">Tekrar</h2><div class="fg">'+fcard('#/train/mix','Karışık tekrar','Çözdüğün konulardan 8 karışık soru',IC.quiz)+(U?fcard('#/plan/errors','Hata defteri','Yanlışlarını aralıklı tekrar et',IC.err):'')+'</div>';
  if(!U)h+='<p class="mut" style="font-size:13px;margin-top:16px">Hesap açarsan yanlışların Hata defterine düşer ve 1, 3, 7, 14 gün sonra sana yeniden sorulur.</p>';
  APP.innerHTML=h;
}
function trOff(skill){
  var T={reading:'Reading',listening:'Listening',writing:'Writing',speaking:'Speaking'}[skill]||'';
  return '<div class="card" style="margin:16px 0;border-left:4px solid var(--blue)"><b>Gerçek IELTS sorularıyla pekiştir</b><p class="mut" style="margin:6px 0 10px;font-size:14px">Bu alıştırmadaki sorular, soru tipini öğrenmek için yazılmış özgün çalışma sorularıdır. '+T+' için resmî ücretsiz örnek görevler aşağıda (Reading ve Listening bölümlerinde cevap anahtarı da var):</p><div class="row" style="gap:8px;flex-wrap:wrap"><a class="pill sm" target="_blank" rel="noopener" href="https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test">IELTS.org örnek sorular ↗</a><a class="pill sm" target="_blank" rel="noopener" href="https://takeielts.britishcouncil.org/take-ielts/prepare/free-ielts-practice-tests">British Council ücretsiz testler ↗</a></div></div>';
}
function trBuild(D,d){
  var base=d.id.replace(/-b$/,''),G=D.filter(function(x){return x.id.replace(/-b$/,'')===base});if(!G.length)G=[d];
  function sh(a){a=a.slice();for(var k=a.length-1;k>0;k--){var j=Math.floor(Math.random()*(k+1)),t=a[k];a[k]=a[j];a[j]=t}return a}
  function wrap(x,L){return L.map(function(it,i){return {d:x,it:it,i:i}})}
  if(d.pass)return sh(wrap(d,d.items));
  var all=[];G.forEach(function(x){wrap(x,x.items).forEach(function(q){all.push(q)})});
  if(d.fix){
    var sig=function(it){return JSON.stringify(it.o.slice().sort())};
    if(all.every(function(q){return sig(q.it)===sig(all[0].it)})){
      var L0=all[0].it.o,perm=sh(L0.map(function(_,k){return k})),opts=perm.map(function(k){return L0[k]});
      return sh(all).slice(0,Math.max(6,d.items.length)).map(function(q){var ct=q.it.o['ABCDEFGHIJKL'.indexOf(q.it.a)],cp={};for(var k in q.it)cp[k]=q.it[k];cp.o=opts;cp.a='ABCDEFGHIJKL'.charAt(opts.indexOf(ct));return {d:q.d,i:q.i,it:cp}});
    }
    var dis=[];G.forEach(function(x){var cs=x.items.map(function(it){return it.o['ABCDEFGHIJKL'.indexOf(it.a)]});x.items[0].o.forEach(function(h){if(cs.indexOf(h)<0)dis.push(h)})});
    var pk=sh(all).slice(0,5),heads=pk.map(function(q){return q.it.o['ABCDEFGHIJKL'.indexOf(q.it.a)]});
    sh(dis).slice(0,1).forEach(function(h){heads.push(h)});heads=sh(heads);
    return pk.map(function(q,n){var ct=q.it.o['ABCDEFGHIJKL'.indexOf(q.it.a)],cp={};for(var k in q.it)cp[k]=q.it[k];cp.o=heads;cp.a='ABCDEFGHIJKL'.charAt(heads.indexOf(ct));cp.q=cp.q.replace(/^Paragraph \d+:/,'Paragraph '+(n+1)+':');return {d:q.d,i:q.i,it:cp}});
  }
  return sh(all).slice(0,Math.max(6,d.items.length));
}
function trLesson(D,d){
  var l=d.lesson;
  APP.innerHTML='<div class="row" style="justify-content:space-between"><a class="pill sm" href="'+TRB+'">← '+(TRB==='#/today'?'Bugünkü liste':'Alıştırmalar')+'</a><span class="mut">'+esc(KINDS[d.skill].t)+'</span></div><div class="guide" style="margin-top:12px">'+GD.hero(d.t,d.d,SK.filter(function(s){return s[0]===d.skill})[0][2])+GD.sec(1,l.h)+GD.cards(l.pts)+(l.trap?GD.tip(l.trap):'')+'</div>'+trOff(d.skill)+
  '<label class="mut" style="display:flex;gap:8px;align-items:center;margin-top:14px;font-size:14px"><input type="checkbox" id="tmr"'+(lsGet('ip:trtimer','')?' checked':'')+'> Süre sayacı (isteğe bağlı, her soru için kaç saniye sürdüğünü gösterir)</label>'+
  '<div class="row" style="margin-top:18px"><button class="pill p lg" id="go">Soruları çöz</button></div>';
  $('#go').onclick=function(){lsSet('ip:trtimer',$('#tmr').checked?'1':'');trQuiz(D,trBuild(D,d),{d:d,title:d.t,back:TRB})};
}
function trRun(D,d){trLesson(D,d)}
function trMix(D){
  var pr=trProg(),pool=D.filter(function(d){return pr[d.id]});if(!pool.length)pool=D;
  function mk(L){var a=[];L.forEach(function(d){var o=pr[d.id],acc=1;if(o&&o.tot){acc=trBp(o);var rc=o.mxr!=null?o.mxr:o.last/o.tot;acc=(acc+rc)/2}else acc=0.5;var w=(1+(1-Math.min(1,acc))*3)/d.items.length;d.items.forEach(function(it,i){a.push({d:d,it:it,i:i,w:w})})});return a}
  var all=mk(pool),pick=[];
  function draw(){var tw=all.reduce(function(a,x){return a+x.w},0),r=Math.random()*tw,k=0;for(;k<all.length-1;k++){r-=all[k].w;if(r<=0)break}pick.push(all.splice(k,1)[0])}
  while(pick.length<8&&all.length)draw();
  if(pick.length<8){all=mk(D.filter(function(d){return pool.indexOf(d)<0}));while(pick.length<8&&all.length)draw()}
  var fxd={};pick=pick.filter(function(q){if(!q.d.fix)return true;fxd[q.d.id]=q.d;return false});Object.keys(fxd).forEach(function(k){var bq=trBuild(D,fxd[k]).slice(0,2);bq.forEach(function(q){pick.push(q)})});
  pick=pick.sort(function(){return Math.random()-.5}).slice(0,8);
  trQuiz(D,pick,{d:null,title:'Karışık tekrar',back:TRB});
}
function trSay(txt){
  try{var u=new SpeechSynthesisUtterance(txt);u.lang='en-GB';u.rate=0.9;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}
}
function trQuiz(D,Q,cfg){
  Q=Q.map(function(x){
    if(x.it.t!=='mcq'||x.d.fix)return x;
    var idx=x.it.o.map(function(_,k){return k}),c=idx.length;
    for(var k=c-1;k>0;k--){var j=Math.floor(Math.random()*(k+1)),t=idx[k];idx[k]=idx[j];idx[j]=t}
    var oi='ABCDEFGHIJKL'.indexOf(x.it.a),na='ABCDEFGHIJKL'.charAt(idx.indexOf(oi));
    var cp={};for(var q in x.it)cp[q]=x.it[q];cp.o=idx.map(function(k){return x.it.o[k]});cp.a=na;
    return {d:x.d,i:x.i,it:cp};
  });
  var Z={i:0,score:0,miss:[],ans:false,round:1};
  var tts=!!(window.speechSynthesis&&window.SpeechSynthesisUtterance);
  var first=Q.length;
  function draw(){
    if(Z.i>=Q.length)return fin();
    var x=Q[Z.i],it=x.it,d=x.d;Z.ans=false;
    var body,pass='';
    if(d.pass)pass='<details class="mpass" open><summary>'+esc(d.pass.title)+' · metni göster/gizle</summary>'+d.pass.paras.map(function(t){return '<p>'+esc(t)+'</p>'}).join('')+'</details>';
    if(it.t==='write')body='<textarea class="srch" id="wt" rows="5" style="width:100%" placeholder="Buraya yaz…"></textarea><div class="row" style="justify-content:space-between;margin-top:8px"><span class="mut" id="wc" style="font-size:13px">0 kelime</span><span><button class="pill sm" id="sk" type="button">Atla</button> <button class="pill p" id="wk" type="button">Kontrol et</button></span></div>';
    else if(it.t==='gap')body='<div class="row"><input class="srch" id="gi" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Cevabın" style="flex:1"><button class="pill p" id="gc">Kontrol et</button></div>';
    else if(it.t==='tfng')body='<div class="qopts tri" id="qo">'+['TRUE','FALSE','NOT GIVEN'].map(function(o){return '<button type="button" class="qo" data-v="'+o+'"><span>'+o+'</span></button>'}).join('')+'</div>';
    else body='<div class="qopts" id="qo">'+it.o.map(function(o,j){return '<button type="button" class="qo" data-v="'+'ABCDEFGHIJKL'[j]+'"><span class="qn">'+'ABCDEFGHIJKL'[j]+'</span><span>'+esc(o)+'</span></button>'}).join('')+'</div>';
    var cf=false?'<div class="row" id="cf" style="margin:0 0 8px;gap:8px;align-items:center"><span class="mut" style="font-size:13px">Ne kadar eminsin? (isteğe bağlı)</span><button type="button" class="pill sm" data-c="sure">Eminim</button><button type="button" class="pill sm" data-c="unsure">Emin değilim</button></div>':'';
    Z.t0=Date.now();Z.conf='';
    var au=it.say?'<div class="row" style="margin:0 0 10px">'+(tts?'<button class="pill p" id="pl" type="button">▶ Dinle</button><span class="mut" style="font-size:13px">İstediğin kadar dinleyebilirsin. Gerçek sınavda kayıt bir kez çalar.</span><button class="pill sm" id="sh" type="button">Metni göster</button>':'<span class="mut">Bu tarayıcıda ses yok. Metin aşağıda.</span>')+'</div>'+(tts?'<p class="mut" id="tx" style="display:none">'+esc(it.say)+'</p>':'<p class="mut" id="tx">'+esc(it.say)+'</p>'):'';
    APP.innerHTML='<div class="row" style="justify-content:space-between"><a class="pill sm" href="'+cfg.back+'">← Çık</a><span class="mut">'+(Z.round>1?'Yanlışları tekrar · ':'')+'Soru '+(Z.i+1)+'/'+Q.length+'</span></div><div class="pbar" style="margin:12px 0"><i style="width:'+Math.round(Z.i/Q.length*100)+'%"></i></div>'+(cfg.d?'':'<p class="mut" style="margin:0 0 6px;font-size:13px">'+esc(d.t)+'</p>')+pass+'<div class="card qcard">'+au+'<div class="qp"><span class="qx">'+esc(it.q)+'</span></div>'+cf+body+'<div id="fb"></div></div>';
    $$('#cf button').forEach(function(b){b.onclick=function(){Z.conf=b.getAttribute('data-c');$$('#cf button').forEach(function(y){y.classList.toggle('p',y===b)})}});
    if(it.say&&tts){$('#pl').onclick=function(){trSay(it.say)};$('#sh').onclick=function(){$('#tx').style.display='block';this.style.display='none'};setTimeout(function(){trSay(it.say)},250)}
    function done(right,shown){
      Z.ans=true;if(right){if(Z.round===1)Z.score++}else{if(Z.round===1){Z.miss.push(x);if(Z.conf==='sure'){x.sw=1;Z.sw=(Z.sw||0)+1}}}
      var secs=Math.round((Date.now()-Z.t0)/1000),tm=lsGet('ip:trtimer','')?' <span class="mut" style="font-size:13px">· '+secs+' sn</span>':'',cn=(!right&&Z.conf==='sure')?'<p class="mut" style="margin:8px 0 0;font-size:14px">Emin olup yanlış yaptın. Asıl tuzak bu: bu konuyu dersten bir daha oku.</p>':(!right&&Z.conf==='unsure'?'<p class="mut" style="margin:8px 0 0;font-size:14px">Emin olmaman normal. Dersi bir daha oku, sonra yeniden dene.</p>':(right&&Z.conf==='unsure'?'<p class="mut" style="margin:8px 0 0;font-size:14px">Emin değildin ama doğru bildin. Nedenini kendine açıkla, kalıcılaşır.</p>':''));$$('#cf button').forEach(function(y){y.disabled=true});
      var tx=it.say&&tts?'<p class="mut" style="margin:8px 0 0;font-size:14px">Metin: “'+esc(it.say)+'”</p>':'';
      $('#fb').innerHTML='<div class="fbk '+(right?'g':'b')+'"><b>'+(right?'✓ Doğru':'✗ Yanlış')+'</b>'+(right?'':' · Doğrusu: <b>'+esc(shown)+'</b>')+tm+'</div><p style="margin:10px 0 0;font-size:15px">'+esc(it.w)+'</p>'+cn+tx+'<div class="row" style="margin-top:12px"><button class="pill p" id="nx">'+(Z.i+1>=Q.length?'Bitir':'Sonraki →')+'</button></div>';
      $('#nx').onclick=function(){Z.i++;draw()};$('#nx').focus();
    }
    if(it.t==='write'){
      var ta=$('#wt'),wn=function(){return (ta.value.trim().match(/\S+/g)||[]).length};
      var mn=(it.auto.filter(function(c){return c.min})[0]||{}).min||0,seen=false;
      ta.oninput=function(){$('#wc').textContent=wn()+(mn?' / '+mn:'')+' kelime'};$('#wc').textContent='0'+(mn?' / '+mn:'')+' kelime';ta.focus();WKEY=null;
      $('#sk').onclick=function(){if(Z.round===1&&!seen)Z.miss.push(x);Z.i++;draw()};
      $('#wk').onclick=function(){
        var v=ta.value,n=wn();if(n<3){$('#fb').innerHTML='<p class="mut">Önce kendi cevabını yaz. Bilmiyorsan Atla\'ya bas.</p>';return}
        ta.disabled=true;$('#wk').disabled=true;$('#sk').disabled=true;
        var ws=(v.toLowerCase().match(/[a-zçğıöşü']+/g)||[]),uq={};ws.forEach(function(w){uq[w]=1});
        var STOP=/^(the|a|an|is|are|was|to|and|i|it|of|in|that|because|my|this|for|on|with|have|be|but|so|can|should|would|they|people|we|you|not|as)$/;
        var stn=ws.filter(function(w){return STOP.test(w)}).length,tr=(v.match(/[çğıöşüÇĞİÖŞÜ]/g)||[]).length;
        var imp=[{l:'İngilizce ve kendi cümlelerinle yazdın',p:stn>=3&&tr<=n*0.1&&Object.keys(uq).length>=ws.length*0.5&&n<=150}];
        var rs2=[],rows=it.auto.map(function(c){var p=c.min?n>=c.min:c.not?v.toLowerCase().replace(/\s+/g,' ').indexOf(c.not.toLowerCase())<0:new RegExp(c.re,'i').test(v);rs2.push(p);return '<li class="'+(p?'ok':(c.re?'mut':'bad'))+'">'+(p?'✓ ':(c.re?'? ':'✗ '))+esc(c.l)+(!p&&c.re?' · bulamadım, kendin kontrol et':'')+'</li>'}).join('')+imp.map(function(c){return '<li class="'+(c.p?'ok':'bad')+'">'+(c.p?'✓ ':'✗ ')+esc(c.l)+'</li>'}).join('');
        var right=imp[0].p&&it.auto.every(function(c,ix){return c.re?true:rs2[ix]});
        if(Z.round===1&&!seen){if(right)Z.score++;else Z.miss.push(x)}
        seen=true;
        $('#fb').innerHTML='<div class="fbk '+(right?'g':'b')+'"><b>'+(right?'✓ Ölçütleri karşıladın':'Bazı ölçütler eksik')+'</b></div><ul style="list-style:none;padding:0;margin:10px 0">'+rows+'</ul><div class="row"><button class="pill" id="rw" type="button">Cevabı düzelt</button></div><p style="margin:8px 0 4px"><b>Örnek cevap</b></p><div class="gtip" style="margin:0">'+esc(it.model)+'</div><p class="mut" style="font-size:14px;margin:8px 0">'+esc(it.w)+'</p><p style="margin:8px 0 4px"><b>Kendini kontrol et</b></p>'+it.self.map(function(t){return '<label style="display:block;margin:4px 0"><input type="checkbox"> '+esc(t)+'</label>'}).join('')+'<div class="row" style="margin-top:12px"><button class="pill p" id="nx">'+(Z.i+1>=Q.length?'Bitir':'Sonraki →')+'</button></div>';
        $('#rw').onclick=function(){ta.disabled=false;$('#wk').disabled=false;$('#sk').disabled=false;$('#fb').innerHTML='';ta.focus()};
        $('#nx').onclick=function(){Z.i++;draw()};
      };
    }else if(it.t==='gap'){
      var inp=$('#gi');
      function nn(x){return nz(String(x).replace(/-/g,' ')).replace(/[.\s]+$/,'').replace(/^£\s*/,'').replace(/\s+/g,' ')}
      function chk(){if(Z.ans)return;var v=inp.value.trim();if(!v)return;inp.disabled=true;$('#gc').disabled=true;done(it.a.some(function(a){return nn(a)===nn(v)}),it.a[0])}
      $('#gc').onclick=chk;inp.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();chk()}};inp.focus();WKEY=null;
    }else{
      $$('.qo',$('#qo')).forEach(function(b){b.onclick=function(){
        if(Z.ans)return;var v=b.getAttribute('data-v'),right=v===it.a;
        $$('.qo',$('#qo')).forEach(function(y){y.disabled=true;var yv=y.getAttribute('data-v');if(yv===it.a)y.classList.add('good');else if(y===b)y.classList.add('bad')});
        done(right,it.t==='mcq'?it.a+'. '+it.o['ABCDEFGHIJKL'.indexOf(it.a)]:it.a);
      }});
      WKEY=function(e){if(Z.ans&&(e.key==='Enter'||e.key==='ArrowRight')){e.preventDefault();var nx=$('#nx');if(nx)nx.click();return}
        if(!Z.ans&&it.t==='mcq'){var k=e.key.toUpperCase(),ix='ABCDEFGHIJKL'.indexOf(k);if(ix<0&&/^[1-7]$/.test(e.key))ix=+e.key-1;var bs=$$('.qo',$('#qo'));if(ix>=0&&ix<bs.length)bs[ix].click()}};
    }
  }
  function fin(){
    if(Z.round===1&&!Z.saved){
      Z.saved=true;
      if(cfg.d)trSave(cfg.d.id,Z.score,first);else{var pg=trProg(),ag={};Q.forEach(function(x){var a=ag[x.d.id]||(ag[x.d.id]={n:0,m:0});a.n++});Z.miss.forEach(function(x){ag[x.d.id].m++});Object.keys(ag).forEach(function(k){var o=pg[k];if(!o||!o.tot)return;o.mxr=1-ag[k].m/ag[k].n});saveDraft('train',pg)}
      if(!cfg.d)lsSet('ip:'+uid()+':mixday',isoDay());
      saveAttempt({kind:'drill',week:cfg.title,score:Z.score,total:first,band:null,data:{}});
      if(U&&Z.miss.length)trErrors(Z.miss);
    }
    if(Z.miss.length&&Z.round===1){
      APP.innerHTML='<h2>'+esc(cfg.title)+'</h2><div class="card"><div class="stat"><span class="mut">Skorun</span><b>'+Z.score+' / '+first+'</b></div><p>'+Z.miss.length+' soruyu yanlış yaptın.'+(Z.sw?' Bunların '+Z.sw+' tanesinde emindin, onlar en çok dikkat isteyen tuzaklar.':'')+' Şimdi bunları yeniden dene. Hatayı hemen düzeltmek, öğrenmenin en güçlü adımıdır.</p><div class="row"><button class="pill p" id="rt">Yanlışları tekrar dene ('+Z.miss.length+')</button><a class="pill" href="'+cfg.back+'">Şimdilik bitir</a></div></div>';
      $('#rt').onclick=function(){Q=Z.miss.slice();Z.miss=[];Z.i=0;Z.round=2;draw()};
      return;
    }
    var pct=Math.round(Z.score/first*100);
    var msg=(Z.round>1?'Yanlışlarını ikinci turda düzelttin. ':'')+(pct>=80?'Çok iyi. Bu konuyu oturttun.':pct>=50?'Fena değil. Dersi bir daha oku ve tekrar çöz.':'Bu konu sana yeni geliyor. Dersi oku, sonra yeniden dene.');
    var nx=null;if(cfg.d){var ci=D.indexOf(cfg.d),ord=D.slice(ci+1).concat(D.slice(0,ci));nx=ord.filter(function(y){return !trDone(y.id)})[0]||null}
    APP.innerHTML='<h2>'+esc(cfg.title)+'</h2><div class="card"><div class="stat"><span class="mut">İlk turdaki skorun</span><b>'+Z.score+' / '+first+'</b></div><p>'+msg+(U?'':' Hesap açarsan yanlışların Hata defterinde saklanır.')+'</p><div class="row">'+(TRB==='#/today'?'<a class="pill p" href="#/today">Bugünkü listeye dön</a>':'')+(cfg.d?'<a class="pill" href="#/'+(TRB==='#/today'?'today':'train')+'/'+cfg.d.id+'" id="again">Baştan çöz</a>':'<a class="pill" id="again" href="#/'+(TRB==='#/today'?'today':'train')+'/mix">Yeni karışık set</a>')+(nx&&TRB!=='#/today'?'<a class="pill p" href="#/train/'+nx.id+'">Sıradaki: '+esc(nx.t)+'</a>':'')+(TRB==='#/today'?'':'<a class="pill" href="#/train">Alıştırma listesi</a>')+'</div></div>';
    var ag=$('#again');if(ag)ag.onclick=function(e){e.preventDefault();route()};
    WKEY=null;
  }
  draw();
}
function trErrors(miss){
  loadDraft('errors').then(function(v){
    v=v||{list:[]};if(!v.list)v.list=[];
    miss.filter(function(x){return x.it.t!=='write'}).forEach(function(x){
      var it=x.it,d=x.d,id='d:'+d.id+':'+x.i,ex=null;
      v.list.forEach(function(e){if(e.id===id)ex=e});
      var e=ex||{id:id,auto:true,reason:''};
      e.date=new Date().toLocaleDateString('tr-TR');e.sec='Alıştırma · '+KINDS[d.skill].t;e.kind='drill';e.week=d.id;e.n=x.i+1;
      e.type=d.t;e.gtype=it.t;e.qtext=it.q+(it.say?' (Metin: '+it.say+')':'');e.opts=it.o||null;e.ans=it.a;
      e.right=(it.t==='mcq'?it.a+'. '+it.o['ABCDEFGHIJKL'.indexOf(it.a)]:Array.isArray(it.a)?it.a[0]:it.a)+' — '+it.w;
      e.mine='(yanlış cevap)';if(x.sw&&!e.reason)e.reason='Emin olup yanlış yaptım';e.pass=d.pass?d.pass.paras.join(' '):null;e.reps=0;e.due=isoDay();
      if(!ex)v.list.unshift(e);
    });
    saveDraft('errors',v);
  });
}

/* ---------- next week suggestion ---------- */
function nextMonday(){var d=new Date();d.setHours(0,0,0,0);var add=(8-d.getDay())%7;if(add===0)add=7;d.setDate(d.getDate()+add);return d}
/* ---------- XP / streak ---------- */
var XPN=[0,100,250,500,900,1400,2100,3000,4200,6000];
function xpGet(){var x=peekDraft('xp')||{};if(!x.days)x.days={};if(!x.ids)x.ids={};if(!x.total)x.total=0;return x}
var XP_ON=false;
function award(n,tag,uniq){
  if(!XP_ON)return;
  try{
    var x=xpGet();if(uniq){if(x.ids[uniq])return;x.ids[uniq]=1}
    n=Math.max(0,Math.round(n));if(!n)return;
    var d=iso(new Date());x.total+=n;x.days[d]=(x.days[d]||0)+n;
    var ks=Object.keys(x.days).sort();if(ks.length>120)ks.slice(0,ks.length-120).forEach(function(k){delete x.days[k]});
    saveDraft('xp',x);toast('+'+n+' XP');
  }catch(e){}
}
function toast(t){var e=document.createElement('div');e.className='xpt';e.textContent=t;document.body.appendChild(e);setTimeout(function(){e.classList.add('out')},1400);setTimeout(function(){e.remove()},1900)}
function xpStats(x){
  var lv=0;for(var i=0;i<XPN.length;i++)if(x.total>=XPN[i])lv=i;
  var nxt=XPN[lv+1],base=XPN[lv];
  var st=0,d=new Date(),k=iso(d);if(!x.days[k])d.setDate(d.getDate()-1);
  while(x.days[iso(d)]>0){st++;d.setDate(d.getDate()-1)}
  var best=0,run=0,prev=null;Object.keys(x.days).sort().forEach(function(k2){var dt=new Date(k2+'T00:00:00');if(prev&&Math.round((dt-prev)/864e5)===1)run++;else run=1;if(x.days[k2]>0&&run>best)best=run;prev=dt});
  return {lv:lv+1,nxt:nxt,base:base,streak:st,best:Math.max(best,st),today:x.days[iso(new Date())]||0};
}
var DAILY=30;
function xpCard(){
  var x=xpGet(),t=xpStats(x),wk='',d=new Date();var dow=(d.getDay()+6)%7;
  var mon=new Date(d);mon.setDate(d.getDate()-dow);
  var dn=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
  for(var i=0;i<7;i++){var dd=new Date(mon);dd.setDate(mon.getDate()+i);var on=(x.days[iso(dd)]||0)>=1;wk+='<span class="xd'+(on?' on':'')+(i===dow?' now':'')+'"><i>'+(on?'✓':'')+'</i>'+dn[i]+'</span>'}
  var pct=Math.min(100,Math.round(t.today/DAILY*100)),lp=t.nxt?Math.min(100,Math.round((x.total-t.base)/(t.nxt-t.base)*100)):100;
  return '<div class="card xpc"><div class="xps"><div><b class="xb">🔥 '+t.streak+'</b><span class="mut">gün seri</span></div><div><b class="xb">'+x.total+'</b><span class="mut">XP</span></div><div><b class="xb">Sv. '+t.lv+'</b><span class="mut">'+(t.nxt?(t.nxt-x.total)+' XP sonra '+(t.lv+1):'en üst seviye')+'</span></div></div><div class="xbar" title="Seviye ilerlemesi"><i style="width:'+lp+'%"></i></div><p class="mut" style="margin:10px 0 6px">Bugünkü hedef: <b>'+Math.min(t.today,DAILY)+' / '+DAILY+' XP</b>'+(t.today>=DAILY?' · tamam, seri korundu':' · seri için en az 1 görev yap')+'</p><div class="xbar d"><i style="width:'+pct+'%"></i></div><div class="xweek">'+wk+'</div><p class="mut" style="margin:10px 0 0;font-size:13px">Kazanma: tam deneme +50 (Writing ve Speaking +60), mini alıştırma ve kelime quizi doğru başına +3 ve +4, plan görevi +10. En uzun serin: '+t.best+' gün.</p></div>';
}
function homeXp(){var el=$('#xp');if(!el||!XP_ON)return;el.innerHTML=xpCard();loadDraft('xp').then(function(r){if(r&&$('#xp'))$('#xp').innerHTML=xpCard()})}
function iso(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
/* ---------- target band ---------- */
function getTarget(){var t=prof().target||lsGet('ip:target','');return t?String(t):''}
function setTarget(v){lsSet('ip:target',v);if(U&&sb){var m=Object.assign({},U.user_metadata||{},{target_band:v});sb.auth.updateUser({data:m}).then(function(r){if(r&&r.data&&r.data.user)U=r.data.user},function(){})}}
function tInfo(t){
  var b=parseFloat(t);if(isNaN(b))return null;
  if(b<=6)return {f:0.8,lv:'B2 kelimeleri',vn:'Önce Oxford listesindeki B2 kelimelerine ve ★ işaretlilere odaklan.',ls:'Hedefin 6 ve altı: önce doğru okumak, süreyi yönetmek ve kolay soruları kaçırmamak yeter. Zor sorulara takılma, atla ve sonra dön.',wr:'Writing: Task 2 için net bir giriş, iki gövde paragrafı ve kısa sonuç yeterli. Dil bilgisi hatalarını azalt.'}
  if(b<=7)return {f:1,lv:'B2 ve C1 kelimeleri',vn:'B2 kelimelerini sağlamlaştır, haftada yeni C1 kelimeleri de ekle.',ls:'Hedefin 6.5 ile 7: Reading ve Listening\'de 40 sorunun yaklaşık 30 ila 32\'sini doğru yapman gerekir. True/False/Not Given ve eşleştirme sorularını iyi çalış.',wr:'Writing: görüşünü her paragrafta açık yaz, örnek ver, çeşitli cümle yapıları kullan.'}
  return {f:1.3,lv:'C1 kelimeleri',vn:'C1 ve ★ kelimelere ağırlık ver, kelimeleri cümle içinde kullan.',ls:'Hedefin 7.5 ve üstü: Reading ve Listening\'de çok az yanlış yapabilirsin. Dikkat hatalarını (yazım, çoğul, sözcük sayısı sınırı) hata defterinde ayrıca takip et.',wr:'Writing ve Speaking: geniş kelime dağarcığı, doğal bağlaçlar, tutarlı ve derin fikirler gerekir. Her yazıyı süre tutarak yaz ve geri bildirim al.'}
}
function targetCard(last){
  var t=getTarget(),ti=tInfo(t);
  var opts=['','5.5','6','6.5','7','7.5','8','8.5','9'].map(function(o){return '<option value="'+o+'"'+(o===t?' selected':'')+'>'+(o||'Seç')+'</option>'}).join('');
  var avg=null;if(last){var a=['l','r','w','s'].map(function(f){return parseFloat(last[f])}).filter(function(x){return !isNaN(x)});if(a.length)avg=Math.round(a.reduce(function(x,y){return x+y},0)/a.length*2)/2}
  var body=ti?('<p style="margin:8px 0 0">'+(avg!=null?'Son ortalaman <b>'+avg+'</b>, hedefin <b>'+t+'</b>'+(parseFloat(t)>avg?' (aradaki fark '+(Math.round((parseFloat(t)-avg)*2)/2)+' band).':' (hedefe ulaşmışsın, şimdi tutarlılığı koru).'):'Hedefin <b>'+t+'</b>. Puan girdiğinde aradaki farkı burada göstereceğim.')+'</p><p class="mut" style="margin:6px 0 0">'+esc(ti.ls)+'</p><p class="mut" style="margin:6px 0 0">'+esc(ti.vn)+'</p><p class="mut" style="margin:6px 0 0">'+esc(ti.wr)+'</p><p class="mut" style="margin:6px 0 0;font-size:13px">Not: Soru setlerinin zorluğu sabit. Hedefine göre değişen şey haftalık çalışma süresi, kelime seviyesi ve odak önerileridir.</p>'):'<p class="mut" style="margin:8px 0 0">Hedef bandını seçersen öneriler ona göre ayarlanır.</p>';
  return '<div class="card" id="tcard"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">Hedef bandın</h3><select class="sel" id="tsel" aria-label="Hedef band">'+opts+'</select></div>'+body+'</div>';
}
function drawNext(){
  var pb=$('#pb');
  Promise.all([loadDraft('scores'),loadDraft('errors'),loadDraft('nextplan'),loadWeeks()]).then(function(r){
    var sc=(r[0]&&r[0].rows)||[],er=(r[1]&&r[1].list)||[],saved=r[2]||{done:{}},ws=r[3];
    if(!saved.done)saved.done={};
    var names={listening:'Listening',reading:'Reading',writing:'Writing',speaking:'Speaking'};
    var key={listening:'l',reading:'r',writing:'w',speaking:'s'};
    var last=null;sc.forEach(function(x){if(['l','r','w','s'].some(function(f){return !isNaN(parseFloat(x[f]))}))last=x});
    var cnt={};Object.keys(names).forEach(function(k){cnt[k]=er.filter(function(e){return e.sec===names[k]}).length});
    var score={};Object.keys(names).forEach(function(k){var b=last?parseFloat(last[key[k]]):NaN;
      var base=isNaN(b)?5.5:b;score[k]=base-0.1*cnt[k]});
    var weak=Object.keys(names).sort(function(a,b){return score[a]-score[b]});
    var wk=ws[ws.length-1].id,mon=nextMonday();
    function T(k){return k==='reading'?{t:'Reading seti',u:'#/test/reading/'+wk}:k==='listening'?{t:'Listening seti',u:'#/test/listening/'+wk}:k==='writing'?{t:'Writing Task 2',u:'#/test/writing/'+wk}:{t:'Speaking seti',u:'#/test/speaking/'+wk}}
    var w1=weak[0],w2=weak[1],w3=weak[2];
    var ti0=tInfo(getTarget()),fac=ti0?ti0.f:1;
    var days=[
      {f:'Hata defteri ve '+names[w1],d:'~45 dk',a:[['Hata defterini aç, son haftanın hatalarını yeniden yaz','#/plan/errors'],[T(w1).t+' çöz ve süreyi tut',T(w1).u],['Taktikleri oku','#/tips']]},
      {f:names[w2],d:'~50 dk',a:[[T(w2).t,T(w2).u],['Mini alıştırma (taktikli)','#/mini']]},
      {f:'Kelime günü',d:'~30 dk',a:[['Flashcard: zor kartlar','#/words/cards/review'],['Kelime quizi','#/words/quiz/review'],['Oxford listesinden 10 yeni kelime ('+(ti0?ti0.lv:'B2 ve C1')+')','#/words/list']]},
      {f:names[w1]+' (ikinci tur)',d:'~50 dk',a:[[T(w1).t+' yeni deneme',T(w1).u],['Yanlışlarını hata defterine yaz','#/plan/errors']]},
      {f:names[w3]+(w3==='writing'||w3==='speaking'?' ve geri bildirim':''),d:'~55 dk',a:[[T(w3).t,T(w3).u],['Claude\'dan geri bildirim al','#/feedback']]},
      {f:'Deneme günü',d:'~2 saat',a:[['Reading seti','#/test/reading/'+wk],['Listening seti','#/test/listening/'+wk],['Puanlarını yaz','#/plan/scores']]},
      {f:'Değerlendirme ve dinlenme',d:'~20 dk',a:[['Bu haftanın puanlarını ve hatalarını gözden geçir','#/plan/scores'],['Sonraki hafta önerisini yenile','#/plan/next']]}
    ];
    days.forEach(function(d){var m=/~(\d+) (dk|saat)/.exec(d.d);if(m&&m[2]==='dk'&&fac!==1)d.d='~'+(Math.round(parseInt(m[1],10)*fac/5)*5)+' dk'});
    pb.className='';
    var h=targetCard(last)+'<div class="card" style="margin-top:12px"><h3 style="margin-top:0">Sonraki hafta ('+mon.toLocaleDateString('tr-TR',{day:'numeric',month:'long'})+' Pazartesi başlar)</h3><p class="mut" style="margin:0">'+(last?'Son puan satırındaki bandlara ve hata defterindeki yanlışlara göre sıralandı. En çok çalışılacak alanlar: <b>'+names[w1]+'</b> ve <b>'+names[w2]+'</b>.':'Henüz puan girmediğin için önerilen genel sıra kullanıldı: '+names[w1]+' önde. Puan ve hata ekledikçe öneri değişir.')+'</p><p class="mut" style="font-size:13px;margin:8px 0 0">Bu plan, uygulamadaki mevcut soru setlerini kullanır. Yeni haftalık sorular eklenince setler yenilenir.</p></div>';
    days.forEach(function(d,i){var dt=new Date(mon);dt.setDate(mon.getDate()+i);var id='n'+iso(mon)+'-'+i;
      h+='<div class="card" style="margin-top:12px"><label class="row" style="gap:10px;align-items:center"><input type="checkbox" data-id="'+id+'"'+(saved.done[id]?' checked':'')+'><b>'+(i+1)+'. gün · '+dt.toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long'})+'</b><span class="badge">'+d.d+'</span></label><p style="margin:6px 0">'+esc(d.f)+'</p><div class="row" style="flex-wrap:wrap;gap:8px">'+d.a.map(function(a){return '<a class="pill sm" href="'+a[1]+'">'+esc(a[0])+'</a>'}).join('')+'</div></div>'});
    pb.innerHTML=h;
    var ts=$('#tsel',pb);if(ts)ts.onchange=function(){setTarget(ts.value);drawNext()};
    $$('input[data-id]',pb).forEach(function(c){c.onchange=function(){if(c.checked)award(10,'plan','n:'+c.getAttribute('data-id'));saved.done[c.getAttribute('data-id')]=c.checked;saveDraft('nextplan',saved)}});
  });
}

/* ---------- tactics ---------- */
var TIPS={
tfng:{t:'True / False / Not Given',l:['İfadedeki anahtar sözcükleri işaretle: fiiller, sıfatlar, zarflar, sayılar, "her zaman / bazen / çoğu" gibi oran sözcükleri.','Cevaplar çoğunlukla metinde soru sırasıyla geçer. Her sorunun yerini bulup oradan devam et.','Önce TRUE mu FALSE mu diye bak. İkisine de karar veremezsen son seçenek olarak NOT GIVEN de.','Ara yol yok: ifade ya metinle aynı, ya metne ters, ya da metinde hiç yok. "Biraz doğru" diye bir cevap yoktur.','Kendi genel bilgini değil, yalnızca metindeki bilgiyi kullan.'],w:'İpucu: İfadenin TAMAMINI destekleyen ya da çürüten bir cümle bulamadıysan NOT GIVEN düşün. Bulduysan sayı, artış/azalış ve "her zaman / bazen" gibi sözcüklerde zıtlık var mı kontrol et.'},
mcq:{t:'Çoktan seçmeli',l:['Seçeneklere bakmadan önce soruyu oku, cevabın metinde nerede olduğunu bul.','Yanlış seçenekler metindeki kelimeleri aynen kullanıp anlamı değiştirebilir. Kelime eşleşmesine değil anlama bak.','Kesin yanlış olanları ele, kalanlar arasında metne dön.'],w:'İpucu: Seçenekteki kelimeler metinde aynen geçse bile anlam metne ters olabilir. Metindeki cümleyle seçeneği anlam olarak karşılaştır.'},
gap:{t:'Boşluk doldurma',l:['Talimattaki kelime sınırına bak. ONE WORD yazıyorsa iki kelime yazmak yanlış sayılır.','Kelimeyi metinden doğru yazımıyla al. Yazım hatası puan getirmez.','Boşluğun öncesine ve sonrasına bak: dilbilgisi olarak ne gerekiyor (isim, fiil, sayı)?','Cevap çoğunlukla aynı kelime değil, eş anlamlı ifadelerle sorulur. Anlam eşleştir.'],w:'İpucu: Kelime sınırını ve yazımı tekrar kontrol et. Boşluğa dilbilgisi olarak uyup uymadığına da bak.'},
lskills:{t:'Listening: soru tipleri ve ince beceriler',l:['Tahmin en çok sınanan beceridir. Dinleme başlamadan önceki 30 saniyede boşluğun türünü tahmin et: isim, sayı, tarih, fiil, sıfat. Hangi bilgiyi duyacağını bilirsen sadece ona odaklanırsın.','Form ve not tamamlama (çoğu Part 1): Konuşmacı bir bilgiyi söyleyip sonra düzeltir. İlk duyduğunu hemen yazma, düzeltme gelebilir.','Tablo tamamlama: Başlıkları oku, hücrelerdeki bilgiden kelime türünü tahmin et. Cevaplar sırayla gelir. Bazen iki cevap tek cümlede geçer, bu yüzden bir sonrakini beklemeden dinlemeye devam et.','Cümle ve özet tamamlama: Cümleleri önceden oku, boşluğa ne gireceğini tahmin et. Özet, kayıttaki bilginin başka kelimelerle yazılmış halidir. Cevabı duyduğun hâliyle yaz, dilbilgisi cümleye uymalı.','Çoktan seçmeli: Seçeneklerin çoğu kayıtta geçer, ilk duyduğunu işaretleme. Soruda ve seçeneklerde anlamı ayıran anahtar kelimeleri işaretle. “But”, “however” gibi kelimeler önceki ifadenin değiştiğini gösterir. Cevap bazen kelime değil harf olabilir, aktarırken dikkat et.','Eşleştirme: Liste kayıttaki sırayla gelir. Önce eşleşeceğini düşündüklerini tahmin et, duydukça elenenleri çıkar.','Harita ve plan: En çok Part 2’de çıkar. Konuşmacının nereden başladığını, solunda ve sağında ne olduğunu düşün. “Opposite, adjoining, just past, enter via, runs alongside” gibi yön kelimelerini bil. Konuşmacı “önce kütüphane buradaydı ama taşıdık” gibi düzeltmeler yapabilir.','Kısa cevap: Kelime sınırına bak, soruları önceden oku ve cevap türünü tahmin et. Cevabı duyduğun biçimde yaz.','Kelime sınırı: “No more than two words” bir ya da iki kelime demektir. “One word and/or a number” bir kelime, bir sayı ya da bir kelime ve bir sayıdır. Sınırı aşarsan cevap yanlış sayılır.','Eş anlamlı ve başka sözcüklerle anlatım: Formda “arrival date” yazar, kayıtta “the day you arrive” duyarsın. Soruda gördüğün kelimeyi değil, anlamını bekle. Kısa bir video izleyip her cümleyi başka nasıl söyleyebileceğini düşünerek çalış.','Sayılar: 13/30, 14/40, 15/50, 16/60, 17/70, 18/80, 19/90 çiftlerini farklı aksanlarda dinleyerek ayırt etmeyi çalış. Sınav bunları sever.','Harfler: İsimler ve alışılmadık kelimeler harf harf okunur. Sesi benzeyen harfleri grupla: B, D, E, T, G, P, C birbirine karışır.','Adres, tarih, posta kodu: Adres genelde ev numarası, sokak ve şehir sırasıyla gelir. Posta kodundaki hem harfleri hem sayıları yaz (örneğin M1 4JH). Gün ve ay adlarını doğru yaz ve büyük harfle başlat (Wednesday, February). “Fortnight” iki hafta, “weekend” cumartesi ve pazar demektir.','Bağlantılı konuşma: Gerçek konuşmada kelimeler birbirine yapışır. “Micro-listening” yap: anlamadığın cümleyi durdur, her kelimeyi duyana kadar tekrar çal. Kısa kayıtla başla, uzat. Podcast bunun için çok uygundur.','Yön bildiren ifadeler: Konuşmacı “first of all, secondly, finally” gibi ifadelerle nerede olduğunu söyler. Bir ders dinlerken bunları bulup durdur ve sonraki bölümde ne geleceğini tahmin et. Böylece dikkatini cevap olan yerlere ayırırsın.','Kelime hazinesi: Listening ve Reading biraz da kelime sınavıdır. Gerçek İngilizce kaynak oku ve dinle, yeni kelimeleri kaydet, düzenli tekrar et.','Cevap kâğıdı: Dilbilgisi ve yazım hatası cevabı yanlış yapar. Boş bırakma, bilmiyorsan tahmin et. Bilgisayarlı sınavda Listening sonunda aktarma süresi 10 dakika değil, yaklaşık 2 dakika kontrol süresidir.','Konuşmacıyı iyi tanı: Sınavın zorluğu artar. Part 1 sosyal konuşma, Part 2 tek konuşmacı, Part 3 akademik konuşma, Part 4 ders.']},
lstudy:{t:'Listening nasıl çalışılır',l:['Part 3 ve 4 sınavın zor kısmıdır. Çalışma zamanının yaklaşık beşte dördünü bu iki parta, kalanını Part 1 ve 2’ye ayır.','Part 1 (telefon, form): Bu yapay bir dinleme durumudur. Resmî Cambridge denemeleriyle sayıları, telefon numaralarını, adresleri ve harf harf okunan isimleri yakalamayı alışkanlık yap.','Part 2 (tek konuşmacı): Konuşmacıya soru soramazsın ve tekrar etmez. Sevdiğin konularda tek kişinin konuştuğu podcast ve YouTube kanalları dinle.','Part 3 (birden çok kişi): Sesleri ayırt etmeyi, lafın kesilmesini ve fikir değiştirmeyi takip etmeyi öğren. Üç dört kişinin akademik konuştuğu tartışma podcastleri iyi bir alıştırmadır.','Part 4 (ders): Konuşmacı geçişleri “firstly, however, in conclusion” gibi kelimelerle işaretler. TED konuşmalarını dinlerken konuşmanın yapısını ve bu bağlaçları takip et.','Dayanıklılık: Sınav 30 dakika kesintisiz odak ister. İlk hafta 5 dakika, sonra 10, 15, 20 ve beşinci hafta 30 dakika odaklı dinle. Zamanlayıcı kullan, telefona bakma.','İlk duyuşta cevapla: Podcast veya videoyu hemen geri sarma. Bir kez dinle, soruları cevapla, sonra kontrol et. İlk başta rahatsız eder, ama sınavda tek duyuş olduğu için bu alışkanlık gerekir.','Gerçek hızda dinle: Sınav sesi yavaş ve net olur. Hazırlığı doğal hızda, kesişen ve hızlı konuşmalı içerikle zorlaştırırsan sınav kolay gelir. Altyazısız film ve radyo tartışmaları işe yarar.','Kulaklık: Bilgisayarlı sınavda kulaklık verilir. Evde de kulaklıkla çalış, gürültüsüz bir yerde.','Soru tipi stratejileri: Çoktan seçmeli tahmin ve eleme ister. Harita sorusu yön ve mekan takibi ister. Özet tamamlama not alma becerisi ister. Her tip için ayrı yöntem çalış.','Zayıf yönünü bul: Hata defterindeki soru tipleri ve nedenler hangi alana ağırlık vereceğini gösterir.']},
listening:{t:'Listening',l:['Ses başlamadan önce soruları hızlı ama dikkatli oku. Konuyu ve ana fikirlerin sırasını görürsün, olası cevabı tahmin edersin.','Cevap çoğu zaman sorudaki kelimenin eş anlamlısı veya başka bir ifadesiyle verilir.','İlk duyduğun cevapta durma. Konuşmacı kendini düzeltebilir (distractor).','Kayıt yalnızca bir kez çalar. Kaçırdığın soruda takılma, sonrakine geç.','Her bölümün sonunda yaklaşık 30 saniye kontrol süresi var. Yazımı ve doğru soruya yazdığını kontrol et.','Yazım puana sayılır, büyük harf sayılmaz. Yanlış cevap puan düşürmez, tüm soruları cevapla.','Kelime sınırına uy. Tire ile yazılan kelime ve yazıyla yazılan sayı tek sayılır.']},
writing:{t:'Writing',l:['Task 1 için en az 150, Task 2 için en az 250 kelime yaz. Task 2 Task 1\'den daha çok puan taşır, süreni buna göre böl.','Yazmaya başlamadan 3-5 dakika plan yap. Soruda sorulan her kısma cevap ver.','Net paragraflar kur: giriş, her biri tek fikir taşıyan gelişme paragrafları, kısa sonuç.','Her fikri bir örnekle destekle. Ezber kalıp yerine, bildiğin kelimeleri doğru kullan.','Son 3 dakikada yazım, çoğul-tekil ve noktalama hatalarını tara.'],n:'Writing ve Speaking taktikleri genel çalışma önerileridir, resmî sayfalardan tek tek doğrulamadım.'},
speaking:{t:'Speaking',l:['Cevabını "Evet / Hayır" ile bitirme. Sebep ve kısa bir örnek ekle.','Part 2\'de hazırlık dakikasında 4-5 anahtar kelime yaz, cümle değil. Süre dolana kadar konuş.','Ezberlenmiş cevap yerine doğal konuş. Takılırsan "Let me think..." gibi kısa bir geçiş kullanıp devam et.','Anlamadığın soruyu tekrar etmesini istemek sorun değildir.','Part 3\'te fikrini söyle, nedenini açıkla, karşıt bir görüşü de kısaca an.'],n:'Writing ve Speaking taktikleri genel çalışma önerileridir, resmî sayfalardan tek tek doğrulamadım.'}
};
TIPS.ynng=TIPS.tfng;
var GD={
stat:function(a){return '<div class="gstats">'+a.map(function(x){return '<div><b>'+esc(x[0])+'</b><span>'+esc(x[1])+'</span></div>'}).join('')+'</div>'},
hero:function(t,s,c){return '<div class="ghero g-'+c+'"><h3>'+esc(t)+'</h3><p>'+esc(s)+'</p></div>'},
sec:function(n,t,sub){return '<div class="gsec"><span class="gn">'+n+'</span><div><h3>'+esc(t)+'</h3>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div></div>'},
flow:function(a){return '<div class="gflow">'+a.map(function(x,i){return (i?'<i class="ga">→</i>':'')+'<div class="gpill c'+(i%4)+'"><b>'+esc(x[0])+'</b>'+(x[1]?'<small>'+esc(x[1])+'</small>':'')+'</div>'}).join('')+'</div>'},
steps:function(a){return '<ol class="gsteps">'+a.map(function(x,i){return '<li><span>'+(i+1)+'</span><div><b>'+esc(x[0])+'</b>'+(x[1]?'<p>'+esc(x[1])+'</p>':'')+'</div></li>'}).join('')+'</ol>'},
cards:function(a,c){return '<div class="gcards">'+a.map(function(x){return '<div class="gcard"><h4>'+esc(x[0])+'</h4><p>'+esc(x[1])+'</p>'+(x[2]?'<div class="gwarn"><b>Dikkat</b> '+esc(x[2])+'</div>':'')+'</div>'}).join('')+'</div>'},
dd:function(g,b,gt,bt){return '<div class="gdd"><div class="gok"><h4>'+esc(gt||'Yap')+'</h4><ul>'+g.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></div><div class="gno"><h4>'+esc(bt||'Yapma')+'</h4><ul>'+b.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></div></div>'},
tip:function(t){return '<div class="gtip">'+esc(t)+'</div>'},
bars:function(a){return '<div class="gbars">'+a.map(function(x){return '<div class="gbar"><span>'+esc(x[0])+'</span><div><i style="width:'+x[1]+'%"></i></div><em>'+esc(x[2])+'</em></div>'}).join('')+'</div>'},
blocks:function(a){var cl=['t','p','g','c'];return '<div class="gblk">'+a.map(function(x,i){return '<div class="gb b-'+cl[x[0]]+'"><div class="gbl">'+esc(x[1])+'</div><div class="gbr">'+x[2].map(function(r){return '<span class="'+(r[1]?'q'+r[1]:'')+'">'+esc(r[0])+'</span>'}).join('')+'</div></div>'}).join('')+'</div>'}
};
var GUIDE={
genel:{t:'Genel bakış',h:function(){return GD.hero('Çok değil, doğru çalış','Yüksek puan, saatlerce çözmekten değil, her yanlışı anlayıp düzeltmekten gelir.','b')+
GD.sec(1,'Dört temel fikir')+GD.cards([['Soru tipine göre strateji','Her soru tipinin kendi yöntemi var. Hepsine aynı şekilde yaklaşmak puan kaybettirir.'],['Düzeltmeden çözme','Yanlışı incelemeden bol bol çözmek kötü alışkanlığı pekiştirir.'],['Zaman sorunu beceri sorunudur','Doğru okuma ve dinleme becerisi gelince hız kendiliğinden gelir.'],['Sınav koşulunda çalış','Pratik sınavdan daha zor olursa sınav günü rahat geçer.']])+
GD.sec(2,'En sık yapılan 5 hata')+GD.dd(['Her gün kısa ama düzenli çalış','Resmî kaynaklarla çöz: IELTS.org, British Council, IDP, Cambridge','Listening kaydını bir kez dinle','Sınav gibi çöz: not, internet, mola yok','Her hatayı kaydet ve nedenini bul'],['Haftada bir uzun maraton yapıp bırakmak','Kaynağı belirsiz YouTube “testleri” ile çalışmak','Kaydı defalarca dinleyip “anladım” sanmak','Telefon ve sözlükle deneme çözmek','Yanlışlara bir daha bakmamak'])+
GD.sec(3,'Her hatayı bu 5 soruyla incele')+GD.steps([['Yazım hatası mı?','Yanlış yazdığın kelimelerin listesini tut.'],['Kelime mi bilmiyordum?','Eş anlamlıları ve paraphrase’i kaçırdın mı?'],['Talimatı mı yanlış okudum?','Kelime sınırı, tekil/çoğul, soru tipi.'],['Dikkatim mi dağıldı?','Hangi bölümde veya dakikada düşüyor?'],['Tekrar eden bir desen var mı?','Deseni bulunca hedefli çalış.']])+
GD.tip('İpucu: Bu sitedeki Hata defteri, yanlışlarını otomatik toplar ve belirli aralıklarla tekrar sorar.')}},
listening:{t:'Listening',h:function(){return GD.hero('Listening','Her kayıt yalnızca bir kez çalar. Bu yüzden önce tahmin et, sonra dinle.','l')+
GD.stat([['30 dk','dinleme'],['4','bölüm'],['40','soru'],['1 kez','çalınır']])+
GD.sec(1,'4 bölüm, giderek zorlaşır')+GD.bars([['Bölüm 1',35,'İki kişi, günlük konuşma. Form doldurma.'],['Bölüm 2',55,'Tek konuşmacı, günlük konu. Tur, bilgilendirme.'],['Bölüm 3',75,'İki ya da daha fazla kişi, eğitim ortamı.'],['Bölüm 4',100,'Akademik ders. Yüksek band burada ayrışır.']])+
GD.tip('Strateji: Bölüm 1, 2 ve 3’te tam puana odaklan. Bölüm 4’te takılırsan bir sonraki soruya geç.')+
GD.sec(2,'Aktif dinleme: 3 adım')+GD.flow([['Tahmin et','Kelime türü, eş anlamlı'],['Dinle ve yaz','Anahtar kelimeyi yakala'],['Kontrol et','Yazım ve dilbilgisi']])+
GD.dd(['TED konuşmasında not al','Podcast dinlerken kendine soru sor','Yazarak ve amaçla dinle'],['Dizi veya arka plan müziği ile “pasif” dinlemek','Kaydı durdurup geri sarmak','Duyduğun ilk cevabı hemen yazmak'])+
GD.sec(3,'Soru tipine göre strateji')+GD.cards([['Çoktan seçmeli','Seçenekleri ayıran anahtar kelimeleri işaretle. Birkaç seçenek kayıtta geçer.','“But, however” sonrası bilgi değişebilir.'],['Form / not tamamlama','Boşluğun türünü tahmin et: sayı, isim, tarih.','Konuşmacı bilgiyi sonradan düzeltebilir.'],['Harita / plan','Yön ifadelerini ve başlangıç noktasını bil.','Ayrıntıları hızlı not al.'],['Cümle tamamlama','Cümleyi önceden oku, kelime türünü tahmin et.','Dilbilgisine uymayan cevap yanlıştır.'],['Tablo tamamlama','Başlıklara bak, cevaplar sırayla gelir.',''],['Eşleştirme','Önce tahmin et, duydukça seçenekleri ele.','']])+
GD.sec(4,'Sık gelen tuzaklar')+'<div class="gnums">'+[['13','30'],['14','40'],['15','50'],['16','60'],['17','70'],['18','80'],['19','90']].map(function(x){return '<div><b>'+x[0]+'</b><i>≠</i><b>'+x[1]+'</b></div>'}).join('')+'</div>'+
GD.cards([['Harfler','B, D, E, T, G, P, C birbirine benzer. İsimler harf harf okunur.'],['Adres ve posta kodu','Numara, sokak, şehir. Kodda harf ve rakamı birlikte yaz.'],['Tarih','Gün ve ay adlarını büyük harfle yaz. Fortnight = iki hafta.'],['Kelime sınırı','“No more than two words” bir ya da iki kelime demektir.']])+
GD.sec(5,'Gerçek pratik')+GD.steps([['Kaydı bir kez dinle','Geri sarma yok.'],['30 dakikayı kesintisiz çöz','Not, internet ve mola olmadan.'],['Doğal hızda konuşmalarla çalış',''],['Anlamadığın cümleyi mikro dinle','Durdur, tekrar çal, kelime kelime çöz.']])}},
reading:{t:'Reading',h:function(){return GD.hero('Reading','Cevabı bulmak yetmez. Cevabı veren beceri dikkatli okumadır.','r')+
GD.stat([['60 dk','toplam'],['3','metin'],['40','soru']])+
GD.sec(1,'Üç okuma becerisi, doğru sırayla')+GD.flow([['Skimming','Genel fikri al'],['Scanning','Cevabın yerini bul'],['Close reading','Cevabı oku ve karar ver']])+
GD.tip('Çoğu öğrenci yalnız ilk ikisini çalışır. Cevabı veren üçüncüsüdür.')+
GD.sec(2,'Becerinin piramidi')+'<div class="gpyr"><div style="--w:34%" class="p5">İpuçları</div><div style="--w:52%" class="p4">Strateji</div><div style="--w:70%" class="p3">Beceriler</div><div style="--w:86%" class="p2">Kelime bilgisi</div><div style="--w:100%" class="p1">Zihniyet</div></div><p class="gcap">Alttan başla. İpuçları en tepede, çatıdan ev yapmaya benzer.</p>'+
GD.sec(3,'Bilmediğin kelime')+GD.flow([['Gerekli mi?','Değilse atla'],['Bağlama bak','Tahmin et'],['Türünü bul','İsim, fiil, sıfat'],['Devam et','Zaman kaybetme']])+
GD.sec(4,'True / False / Not Given')+'<div class="gtfn"><div class="t"><b>TRUE</b><p>Metin ifadeyi doğrular.</p></div><div class="f"><b>FALSE</b><p>Metin ifadeyle çelişir.</p></div><div class="n"><b>NOT GIVEN</b><p>Bilgi metinde yok.</p></div></div>'+
GD.dd(['some, all, mainly, always gibi niteleyicilere bak','Cümlenin tüm anlamını karşılaştır','Bulamazsan Not Given deyip geç'],['Dış bilgini kullanma','“Zor buldum” diye Not Given deme','Yes/No/Not Given’da olguyla yazarın görüşünü karıştırma'])+
GD.sec(5,'Matching Headings: 6 adım')+GD.steps([['Başlıkları görmeden paragrafı oku',''],['Her paragrafa 1-2 kelimelik kendi başlığını yaz',''],['Gerçek başlıkları oku, anahtar kelimelerin altını çiz',''],['Açık olanları eşleştir','Genelde %60-70’i böyle gelir.'],['Kalanlar için 2-3 olasılık yaz',''],['Paragrafa dön, kanıtla karar ver','Başlıklar paragraftan fazladır.']])+
GD.sec(6,'Soru tipine göre')+GD.cards([['Kısa cevap','Kelime sınırına uy. Cevaplar metindeki sırayla gelir.',''],['Çoktan seçmeli','Önce soruları oku, anahtar kelimeleri işaretle, yanlışları ele.','Boş bırakma.'],['Özet tamamlama','Boşluğun kelime türünü tahmin et.','Listeden seçiyorsan olmayanları ele.'],['Cümle sonu eşleştirme','Cümle başlarını oku, sonunu tahmin et.',''],['Tablo / diyagram','Kelimeyi metindeki gibi aynen yaz.','Sayı ve tireli kelime bir kelimedir.'],['İsim eşleştirme','Metinde isimleri işaretle, tek geçenle başla.','İsim kısalmış olabilir.'],['Bilgi - paragraf eşleştirme','Genelde en sona bırak. Sayı, yer, isim ara.','Yüzdeler eş anlamlıyla gelir: “üçte bir”.']])+
GD.tip('Cevap kâğıdını bölüm bölüm doldur. Boş bırakma, yanlış cevaba ceza yok.')}},
speaking:{t:'Speaking',h:function(){return GD.hero('Speaking','Doğal ol, kusursuz olma. Akıcılık doğruluktan önce gelir.','s')+
GD.stat([['11-14 dk','toplam'],['3','bölüm'],['4','eşit kriter']])+
GD.sec(1,'3 bölüm, 3 ayrı strateji')+'<div class="gparts"><div class="pa"><span>Part 1</span><b>4-5 dk</b><p>Kısa ve doğal cevap. 2-3 cümle.</p></div><div class="pb"><span>Part 2</span><b>1 dk hazırlık + 2 dk konuşma</b><p>Konuyu hikâye ve örnekle anlat. Her maddeyi cevaplamak şart değil.</p></div><div class="pc"><span>Part 3</span><b>4-5 dk</b><p>Soyut sorular.</p></div></div>'+
GD.flow([['Doğrudan cevap',''],['Açıklama',''],['Örnek','']])+'<p class="gcap">Part 3’te her cevapta bu üç adım.</p>'+
GD.sec(2,'Puan 4 eşit parçadan oluşur')+'<div class="gcrit"><div><b>25%</b>Akıcılık ve tutarlılık</div><div><b>25%</b>Kelime</div><div><b>25%</b>Dilbilgisi</div><div><b>25%</b>Telaffuz</div></div>'+
GD.sec(3,'5 ilke')+GD.steps([['Her bölüme ayrı strateji',''],['Doğal ol, ezber yapma','Examiner ezber cevabı fark eder.'],['Akıcılık önce','Küçük hatayı geç, bağlaçlarla konuşmaya devam et.'],['Kelimeyi bağlamda öğren','Telaffuzu ve eşleşmeleri (collocation) birlikte öğren. Yalnız emin olduğun kelimeyi kullan.'],['Dışarıdan geri bildirim al','Aynı hatayı fark etmeden tekrarlıyor olabilirsin.']])+
GD.dd(['Okuyarak ve dinleyerek kelime öğren','Soruyu cevapla','Takılırsan kısa bir geçişle devam et'],['Her cümleye deyim sıkıştırma','Gündelik konuşmada aşırı süslü kelime (magnificent) kullanma','Aynı dilbilgisi hatasını sürdürme'])+
GD.tip('Band 6.5’tan 7’ye geçmek çoğu zaman 3-4 sürekli hatayı düzeltmekle olur.')}},
writing:{t:'Writing Task 2',h:function(){return GD.hero('Writing Task 2','Task 2, Writing puanının üçte ikisidir. Önce plan, sonra yaz.','w')+
'<div class="gweight"><div style="width:66.6%">Task 2 · 2/3</div><div style="width:33.4%">Task 1</div></div>'+
GD.sec(1,'3 sık sorun')+GD.cards([['Soruyu yanlış anlamak','Soru tipini belirle, anahtar kısımların altını çiz, yaklaşımını seç.'],['Düzensiz yapı','Giriş, iki gelişme paragrafı, sonuç. Karmaşık kalıp arama.'],['Zayıf paragraf','Her paragrafı pasta gibi katmanla.']])+
GD.sec(2,'Doğum günü pastası: bir paragraf nasıl kurulur')+'<div class="gcake"><div class="k3"><b>Süs: Örnek</b><span>Kim, nerede, ne oldu? Somut ol.</span></div><div class="k2"><b>Krema: Açıklama</b><span>Neden önemli? Soruyla bağı ne? 2-3 cümle.</span></div><div class="k1"><b>Pasta: Ana fikir</b><span>Konu cümlesi. Paragrafın tek fikri.</span></div></div>'+
GD.dd(['Bir paragrafta bir fikri derin işle','Örneği açıklamayla bağla'],['Hızlı atlayıp açıklamayı unutma','Bir paragrafa 3-4 fikir sıkıştırma','Alakasız örnek verme'])+
GD.sec(3,'9 adımlı sistem')+GD.steps([['Soruyu dikkatle oku',''],['Soru tipini belirle','Görüş, tartışma, problem-çözüm, avantaj-dezavantaj, iki soru.'],['Tam iki ana fikir planla',''],['Soruyu kendi kelimelerinle yaz','Paraphrase.'],['Cevabını bir ya da iki net cümleyle söyle',''],['1. paragraf: konu cümlesi',''],['Açıkla: 2-3 cümle','Neden önemli, nasıl bağlanıyor, sonucu ne?'],['Somut örnek ver','2. paragrafta 6-8’i tekrarla.'],['Sonuç: iki kısa cümle','Yeni bilgi ekleme, girişi kelimesi kelimesine kopyalama.']])+
GD.tip('5 dakikalık plan, dağınık yazmaya giden 15 dakikayı kurtarır. Şablonlar için “Essay şablonları” sekmesine geç.')}},
esse:{t:'Essay şablonları',h:function(){
function ess(title,prompt,rows){return '<div class="gess"><h4>'+esc(title)+'</h4>'+(prompt?'<p class="gq">'+esc(prompt)+'</p>':'')+GD.blocks(rows)+'</div>'}
return GD.hero('Essay şablonları','Soru tipine göre iskelet. Fikirleri ve cümleleri sen üret, yapı seni toparlasın.','w')+
GD.sec(1,'Tüm essayler için akış')+GD.flow([['Planla','İki fikir + yapı'],['Giriş','Paraphrase'],['2 gelişme','Konu, açıklama, örnek'],['Sonuç','Girişe bakarak'],['Kontrol','Kelime, dilbilgisi']])+
GD.sec(2,'5 essay türü')+
ess('Avantaj ve dezavantaj','Soru: Dünyanın her yerinden ithal gıda satın alınabiliyor. Avantajları ve dezavantajları nelerdir?',[[0,'Giriş',[['Soruyu paraphrase et'],['2 avantajı kısaca say',1],['2 dezavantajı kısaca say',2]]],[1,'Gelişim 1',[['Avantaj 1 + açıklama',1],['Avantaj 2 + açıklama + örnek',1]]],[2,'Gelişim 2',[['Dezavantaj 1 + açıklama',2],['Dezavantaj 2 + açıklama + örnek',2]]],[3,'Sonuç',[['In conclusion, + 2 avantaj ve 2 dezavantajı özetle']]]])+
ess('İki görüşü tartış','Soru: Bazıları emeklilikte bireylerin kendine bakması gerektiğini, bazıları devletin destek olması gerektiğini düşünüyor. İki görüşü tartış ve kendi görüşünü yaz.',[[0,'Giriş',[['Soruyu paraphrase et'],['1. görüşü kısaca özetle',1],['2. görüşü kısaca özetle',2],['Kendi görüşünü söyle']]],[1,'Gelişim 1',[['1. görüşün konu cümlesi',1],['Açıklama + örnek'],['Katılıp katılmadığını söyle']]],[2,'Gelişim 2',[['2. görüşün konu cümlesi',2],['Açıklama + örnek'],['Katılıp katılmadığını söyle']]],[3,'Sonuç',[['In conclusion, although… ile 1. görüş + senin değerlendirmen'],['2. görüşe neden katıldığın']]]])+
ess('İki parçalı soru','Soru: Bazı ülkelerde çocuk sahibi olmamayı seçenler artıyor. Bu neden oluyor? Olumlu mu, olumsuz mu bir gelişme?',[[0,'Giriş',[['Soruyu paraphrase et'],['1. soruyu doğrudan cevapla',1],['2. soruyu doğrudan cevapla',2]]],[1,'Gelişim 1',[['1. sorunun konu cümlesi',1],['Açıkla, daha fazla açıkla'],['Örnek']]],[2,'Gelişim 2',[['2. sorunun konu cümlesi',2],['Açıkla, daha fazla açıkla'],['Örnek']]],[3,'Sonuç',[['In conclusion, + iki cevabı özetle']]]])+
ess('Görüş essayi','',[[0,'Giriş',[['Soruyu paraphrase et'],['Net görüşünü yaz'],['Ana fikir 1',1],['Ana fikir 2',2]]],[1,'Gelişim 1',[['Konu cümlesi',1],['Açıklama + ek açıklama'],['Örnek']]],[2,'Gelişim 2',[['Konu cümlesi',2],['Açıklama + ek açıklama'],['Örnek']]],[3,'Sonuç',[['Görüşünü yinele'],['Ana fikir 1 ve 2’yi özetle']]]])+
ess('Problem ve çözüm','Soru: İnsanlar giderek daha çok internetten alışveriş yapıyor. Sorunlar ve olası çözümler nelerdir?',[[0,'Giriş',[['Soruyu paraphrase et'],['2 problemi kısaca say',1],['2 çözümü kısaca say',2]]],[1,'Gelişim 1',[['Problem 1 + açıklama',1],['Problem 2 + açıklama + örnek',1]]],[2,'Gelişim 2',[['Çözüm 1 + açıklama',2],['Çözüm 2 + açıklama + örnek',2]]],[3,'Sonuç',[['In conclusion, + 2 problem ve 2 çözümü özetle']]]])+
GD.sec(3,'Bitirince kontrol listesi')+'<div class="gchk"><div><h4>Planlama</h4><ul><li>Soruyu anladım ve kendi sözlerimle yazdım</li><li>2 fikir buldum</li><li>Açıklama ve örnek düşündüm</li><li>Yapıyı olduğu gibi kullandım</li></ul></div><div><h4>Yazma</h4><ul><li>Girişte fikirler net</li><li>Konu cümleleri girişle uyumlu</li><li>Her fikri açıkladım</li><li>Her paragrafta örnek var</li><li>Sonuç girişle uyumlu</li></ul></div><div><h4>Kontrol</h4><ul><li>Dilbilgisini taradım</li><li>Tekrar eden kelimeleri çeşitlendirdim</li><li>Basit kelimeleri güçlendirdim</li><li>Yazım ve anlam hatalarına baktım</li></ul></div></div>'}},
kelime:{t:'Kelime planı',h:function(){return GD.hero('Kelime planı','Liste ezberleme. Gerçek İngilizce oku ve dinle, kaydet, tekrar et.','v')+
GD.sec(1,'3 adım')+GD.flow([['1 · Oku ve dinle','Sevdiğin konuda'],['2 · Kaydet','Defter ya da uygulama'],['3 · Tekrar et','Düzenli aralıklarla']])+
GD.cards([['Oku','Günde 10-15 dakika. Bilmediğin kelimeye altını çiz, anlamını tahmin et, sonra kontrol et. BBC, Guardian, TED, YouTube, podcast ve ücretsiz e-kitaplar yeterli.'],['Dinle','Futbol, moda, bilim: ne seviyorsan onu dinle. Yürürken, spor yaparken, yolda.'],['Kaydet','Kelimeyle birlikte kelime eşleşmesi, eş/zıt anlam, telaffuz ve örnek cümle yaz.']])+
GD.sec(2,'Bir kelime kartı nasıl olmalı')+'<div class="gword"><b>mitigate</b><span>hafifletmek</span><ul><li>Eşleşme: mitigate the risk</li><li>Eş anlam: reduce, ease</li><li>Örnek: Trees can mitigate heat in cities.</li><li>Telaffuz: /ˈmɪtɪɡeɪt/</li></ul></div>'+
GD.sec(3,'Tekrar takvimi')+'<div class="gtl"><div><b>Gün 0</b><span>Öğren</span></div><div><b>1 hafta</b><span>Tekrar</span></div><div><b>2 hafta</b><span>Tekrar</span></div><div><b>1 ay</b><span>Tekrar</span></div></div><p class="gcap">Her gün 5-10 dakika, sınava kadar bırakma. Yeni kelimeleri Speaking ve Writing cevaplarında kullan.</p>'+
GD.tip('Bu sitedeki Kelime atölyesi ve Hata defteri bu işi senin için düzenler.')}}
};
var GORDER=['genel','listening','reading','speaking','writing','esse','kelime'];
function renderGuide(p){
  var k=GUIDE[p[1]]?p[1]:'genel',G=GUIDE[k];
  var h='<div class="guide"><h2>IELTS rehberi</h2><div class="ptabs">'+GORDER.map(function(x){return '<a href="#/guide/'+x+'" class="'+(x===k?'on':'')+'">'+GUIDE[x].t+'</a>'}).join('')+'</div>'+G.h();
  var i=GORDER.indexOf(k),nx=GORDER[i+1];
  h+='<div class="row" style="margin-top:22px"><a class="pill" href="#/tips">Taktikler</a>'+(nx?'<a class="pill p" href="#/guide/'+nx+'">Sonraki: '+GUIDE[nx].t+'</a>':'<a class="pill p" href="#/practice">Alıştırmaya geç</a>')+'</div><p class="mut" style="font-size:12px;margin-top:18px">Kaynak: IELTS Advantage, The Complete IELTS Preparation Guide. Bu sayfadaki anlatım ve örnekler kendi cümlelerimizle hazırlandı.</p></div>';
  APP.innerHTML=h;
  var on=$('.guide .ptabs a.on');if(on&&on.scrollIntoView)try{on.scrollIntoView({inline:'center',block:'nearest'});window.scrollTo(0,0)}catch(e){}
}
function tipBox(k,open){var t=TIPS[k];if(!t)return '';return '<details class="tipbox"'+(open?' open':'')+'><summary>Taktik · '+esc(t.t)+'</summary><ul>'+t.l.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>'+(t.n?'<p class="mut" style="font-size:12px;margin:6px 0 0">'+esc(t.n)+'</p>':'')+'</details>'}
function renderTips(){
  var order=['tfng','mcq','gap','listening','lstudy','lskills','writing','speaking'];
  APP.innerHTML='<h2>IELTS taktikleri</h2><p class="mut">Soru tipine göre kısa taktikler. Reading ve Listening taktikleri British Council ve IDP IELTS kaynaklarından derlendi. “Listening nasıl çalışılır” bölümü IELTS Advantage’ın Listening videosundaki yöntemlerden kendi cümlelerimle özetlendi. Mini alıştırmalarda da ilgili taktik görünür.</p>'+order.map(function(k){return tipBox(k,k==='tfng')}).join('')+'<div class="row" style="margin-top:14px"><a class="pill p" href="#/mini">Mini alıştırmaya geç</a><a class="pill" href="#/practice">Tam deneme</a></div>';
  var RS=[['IELTS Liz','https://ieltsliz.com','Ücretsiz dersler, soru tipi taktikleri, örnek cevaplar, Speaking konu listeleri. Her hafta bir Writing Task 2 türünü buradan oku, sonra kendi metnini yaz.'],['Engnovate','https://engnovate.com','Ücretsiz katmanda binlerce alıştırma ve her beceri için ayda 2 anlık değerlendirme var. Sınırsız geri bildirim ücretlidir. Writing ve Speaking cevabını burada denetletebilirsin.'],['Writing9','https://writing9.com','Writing metnine dört ölçüte göre band puanı ve geri bildirim verir. Ücretsiz deneme var, sınırsız kullanım ücretli. Bu puanı kesin sayma, öğretmen yorumuyla birlikte değerlendir.'],['British Council ücretsiz bilgisayarlı deneme','https://takeielts.britishcouncil.org/take-ielts/prepare/computer-delivered-ielts/familiarisation-test','Listening ve Reading sonucunu ücretsiz e-postayla verir. Haftada bir tam deneme için kullan.'],['JumpIntoIELTS (arkadaşının önerisi)','','Bu siteyi henüz açıp incelemedim. Sen ilk denemeni yapınca yorumunu yaz, ona göre haftalık plana eklerim.']];
  APP.innerHTML+='<h2 style="margin-top:34px">Birlikte kullanabileceğin siteler</h2><p class="mut">IELTS çalışanların en sık önerdiği yöntem: önce zayıf yönünü bulmak, deneme sınavlarını süreli çözmek ve her yanlışı kayda geçirmek. Aşağıdaki siteler bunu tamamlar. Soruları ve içerikleri o sitelerin kendisinde kalır, burada yalnızca yöntem ve bağlantı var.</p>'+RS.map(function(r){return '<div class="card" style="margin:8px 0"><b>'+esc(r[0])+'</b><p class="mut" style="margin:4px 0">'+esc(r[2])+'</p>'+(r[1]?'<a class="pill sm" target="_blank" rel="noopener" href="'+esc(r[1])+'">Siteyi aç</a>':'')+'</div>'}).join('');
}

/* ---------- exam rules ---------- */
var RULES={
ielts:{t:'IELTS (bilgisayarla)',sub:'Test merkezinde bilgisayarda yapılan IELTS Academic',src:[['British Council: IELTS on computer','https://takeielts.britishcouncil.org/what-is-ielts/how-it-works/test-modes/ielts-on-computer'],['IDP: sınav günü ne getirilir','https://ielts.idp.com/about/test-day/what-to-bring'],['IDP Türkiye: IELTS on computer','https://ielts.idp.com/turkey/about/ielts-on-computer'],['Cambridge English: sınav formatı','https://www.cambridgeenglish.org/exams-and-tests/ielts/test-format/']],
sec:[
['Sınav yapısı',['Listening, Reading ve Writing bölümleri test merkezinde bilgisayarda ve aynı gün, aralarda mola olmadan yapılır.','Speaking bir sınav görevlisiyle yüz yüze veya video görüşmesiyle olur. Başka bir günde olabilir (British Council: diğer bölümlerden 7 gün önce veya sonra).','Toplam süre yaklaşık 2 saat 45 dakikadır: Listening 30 dk, Reading 60 dk, Writing 60 dk, Speaking 11–14 dk.','Bilgisayarda Listening bölümünde cevaplar doğrudan ekrana girildiği için kâğıttaki ek 10 dakika yoktur. IDP’ye göre bölüm 30–34 dk sürer ve sonunda 2 dk kontrol süresi verilir.','Listening ve Reading’de 40’ar soru vardır. Writing’de 2 görev, Speaking’de 3 bölüm vardır.']],
['Puanlama ve sonuç',['Her bölüm 1–9 band ölçeğinde, tam veya yarım band olarak verilir. Genel band dört bölümün ortalamasıdır. Geçme veya kalma yoktur.','Bilgisayarda sonuçlar genelde 1–5 gün içinde, çoğunlukla 2 gün içinde, online hesabında görünür.','Bilgisayarlı sınavda, istersen yalnızca bir bölümü yeniden alabilirsin (tek beceri tekrarı).','Sonuç belgesi genelde 2 yıl geçerlidir. Kurumların kendi şartlarını mutlaka kontrol et.']],
['Sınava ne götürülür',['Kayıt olurken kullandığın pasaport veya kimliğin aynısı. Fotokopi kabul edilmez. Speaking için de aynı kimlik gerekir.','Bilgisayarlı sınavda kâğıt ve kalem merkez tarafından verilir. Kendi kalemini getirmene gerek yoktur.','Su: bazı merkezler etiketi çıkarılmış, şeffaf şişede suya izin verir. Merkezine sor.','Kimlik dışında değerli eşya getirme.']],
['Yasaklar ve sınav odası kuralları',['Elektronik cihaz sınav odasına alınamaz. Telefon getirebilirsin ama kapalı olmalı ve görevlinin gösterdiği alanda eşyalarınla bırakılmalıdır.','British Council’e göre kişisel kol saati ve kalem/kırtasiye de sınav odasına alınmaz.','Su dışında yiyecek ve içecek genelde yasaktır.','Çocuklar ve yakınlar sınav binasına giremez. Seni bekleyen biri varsa dışarıda beklemesi gerekir.','Ekranda yazı boyutu, renk ve ses ayarı yapabilir, sorular arasında ileri geri gidebilirsin.']],
['Kurallara uymak',['Başkasının cevaplarına bakmak, konuşmak veya not almak kural ihlalidir ve sonucun iptaline yol açabilir.','Görevlilerin yönlendirmesine uy. Bir sorun olursa elini kaldırıp görevliyi çağır.']]
],
chk:['Kayıtta kullandığım pasaport/kimliği hazırladım','Sınav saatini ve adresini tekrar kontrol ettim','Merkezin “sınav günü” e-postasını okudum','Telefonumu kapatıp bırakmaya hazırım','Önceki gün erkenden yattım, sınav sabahı bir şeyler yedim','Kulaklıkla Listening alıştırması yaptım','Klavyeyle 250 kelimelik Writing’i süre tutarak yazdım']},
det:{t:'Duolingo English Test',sub:'Evden, kameralı gözetimle yapılan online sınav',src:[['Duolingo English Test (resmi site)','https://englishtest.duolingo.com/'],['DET resmi yardım merkezi: kurallar ve gereksinimler','https://testcenter.zendesk.com/hc'],['DET blog: en sık ihlal edilen kurallar','https://blog.englishtest.duolingo.com/the-5-most-broken-rules-on-the-duolingo-english-test-and-how-to-avoid-breaking-them']],
sec:[
['Genel',['Online ve evden yapılır, istediğin zaman girilebilir. Resmi site sonuçların yaklaşık 2 günde geldiğini belirtir.','IELTS’in aksine gözetim yapay zekâ ve gözetmenlerle kamera üzerinden yapılır. Sorun görülürse 48 saat içinde bilgilendirilirsin.','Bu bölüm IELTS hazırlığın için değil, alternatif sınav olarak bilgi amaçlıdır. Hedef üniversiten DET kabul ediyor mu önce kontrol et.']],
['Gereken ekipman',['Geçerli, devlet tarafından verilmiş fotoğraflı kimlik (genelde pasaport). Kimlikteki isim hesabınla uyuşmalı.','Ön kamerası, mikrofonu ve hoparlörü olan bilgisayar.','Oda ve kulak doğrulaması için ikinci kamera olarak çalışan akıllı telefon.','Kesintisiz, kararlı internet. Resmi sistem kontrolünü sınavdan en az 48 saat önce yap.','Sınav uygulamasının güncel sürümü.']],
['Oda ve ortam',['Kapısı kapalı, sessiz, özel bir oda. Başka biri odaya girmemeli veya kamerada görünmemeli.','Masan temiz olmalı: not, kitap, telefon ve ikinci ekran olmamalı.']],
['Sınav sırasında yasaklar',['Kulaklık veya kulak içi kulaklık yasak. Kulakların görünür ve açık olmalı.','Tam ekranda kal. Başka pencere veya programa geçmek ya da tam ekrandan çıkmak sınavın iptaline yol açabilir.','Kamera ve mikrofon baştan sona açık kalmalı.','Başkasıyla konuşmak, başkasından yardım almak, yapay zekâ araçları kullanmak ve dışarıdan metin kopyalamak yasaktır.','Speaking bölümünde ekrandan başını veya bakışını uzun süre çevirme.']]
],
chk:['Resmi sistem kontrolünü yaptım','Telefonum şarjlı ve ikinci kamera için hazır','Kimliğim güncel ve isim hesabımla aynı','Odam sessiz, masam boş','Kulaklık takmadım, saçım kulaklarımı kapatmıyor']}
};
function renderRules(p){
  var k=p[1]==='det'?'det':'ielts',R=RULES[k];
  loadDraft('rules').then(function(st){
    st=st||{};if(!st.c)st.c={};
    var h='<h2>Sınav kuralları</h2><div class="ptabs"><a href="#/rules" class="'+(k==='ielts'?'on':'')+'">IELTS</a><a href="#/rules/det" class="'+(k==='det'?'on':'')+'">Duolingo English Test</a></div><p class="mut">'+esc(R.sub)+'. Kurallar merkeze ve ülkeye göre değişebilir, sınav günü senin merkezinin e-postası geçerlidir.</p>';
    R.sec.forEach(function(s){h+='<section class="card" style="margin-bottom:12px"><h3>'+esc(s[0])+'</h3><ul class="rl">'+s[1].map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></section>'});
    h+='<section class="card" style="margin-bottom:12px"><h3>Sınav öncesi kontrol listesi</h3>'+R.chk.map(function(x,i){var id=k+i;return '<label class="chk"><input type="checkbox" data-c="'+id+'"'+(st.c[id]?' checked':'')+'><span>'+esc(x)+'</span></label>'}).join('')+'</section>';
    h+='<section class="card"><h3>Kaynaklar</h3><p class="mut" style="font-size:14px;margin-top:0">Bilgiler aşağıdaki resmi ve kurumsal sayfalardan derlendi. Güncel hâli için bunlara bak.</p><ul class="rl">'+R.src.map(function(x){return '<li><a href="'+x[1]+'" target="_blank" rel="noopener" style="color:var(--blue);font-weight:700">'+esc(x[0])+'</a></li>'}).join('')+'</ul></section>';
    APP.innerHTML=h;
    $$('[data-c]').forEach(function(c){c.onchange=function(){st.c[c.getAttribute('data-c')]=c.checked?1:0;saveDraft('rules',st)}});
  });
}

/* ---------- feedback prompt builder ---------- */
var FB={
 t1:{n:'Writing Task 1 (grafik betimleme)',min:150,crit:'Task Achievement, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy'},
 t2:{n:'Writing Task 2 (essay)',min:250,crit:'Task Response, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy'},
 sp:{n:'Speaking (yazıya dökülmüş cevap)',min:0,crit:'Fluency and Coherence, Lexical Resource, Grammatical Range and Accuracy (telaffuz yazıdan değerlendirilemez)'}
};
function fbPrompt(k,task,ans){
  var f=FB[k],wc=(ans.trim().match(/\S+/g)||[]).length;
  var h='Sen deneyimli bir IELTS Academic sınav görevlisisin. Aşağıdaki '+f.n+' cevabımı resmi IELTS ölçütlerine göre değerlendir ('+f.crit+'). Türkçe yaz, örnek cümleleri İngilizce bırak.\n\n';
  h+='SORU:\n'+(task||'(soru metni girilmedi)')+'\n\nCEVABIM ('+wc+' kelime'+(f.min&&wc<f.min?', alt sınır '+f.min+' kelimenin altında':'')+'):\n'+ans.trim()+'\n\n';
  h+='İSTEDİKLERİM:\n1) Her ölçüt için 1 cümlelik gerekçeyle band tahmini ve genel band tahmini (gerçek sınav puanı olmadığını belirt).\n2) En önemli 5 hatam: hatalı cümleyi, düzeltilmişini ve kısa nedenini ver.\n3) Bir sonraki denemede dikkat edeceğim 3 somut madde.\n4) Daha yüksek band için bir paragrafımı yeniden yaz.\n5) En sonda, hata defterime kopyalayabileceğim şu biçimde 3 satır ver: HATA: <hatam> | DOĞRUSU: <düzeltme>\n';
  return h;
}
function renderFeedback(){
  var st={k:'t2'};
  APP.innerHTML='<h2>Claude’dan geri bildirim</h2><p class="mut" style="margin-top:-6px">Yazdığın Writing metnini veya Speaking cevabını yaz, hazır istemi kopyala ve Claude’a yapıştır. Claude IELTS ölçütlerine göre band tahmini, düzeltmeler ve bir sonraki adımlar verir. Bu puanlar tahmindir, resmi sınav sonucu değildir.</p>'+
  '<div class="card" style="margin-bottom:14px"><div class="field"><label for="fk">Ne için geri bildirim istiyorsun?</label><select class="sel" id="fk"><option value="t2">Writing Task 2 (essay)</option><option value="t1">Writing Task 1 (grafik)</option><option value="sp">Speaking (yazıya döktüğüm cevap)</option></select></div>'+
  '<div class="row" style="margin-bottom:10px"><button class="pill sm" id="fl" type="button">Son Writing denememi getir</button><span class="mut" id="fm" style="font-size:13px"></span></div>'+
  '<div class="field"><label for="ft">Soru</label><textarea class="srch" id="ft" rows="3" style="width:100%" placeholder="Sorunun metni"></textarea></div>'+
  '<div class="field"><label for="fa">Cevabın</label><textarea class="srch" id="fa" rows="10" style="width:100%" placeholder="Yazdığın metni buraya yapıştır. Speaking için telefonun sesle yazma özelliğiyle yazıya dökebilirsin."></textarea><div class="mut" id="fw" style="font-size:13px;margin-top:4px">0 kelime</div></div>'+
  '<div class="row"><button class="pill p" id="fc2" type="button">İstemi kopyala</button><a class="pill" id="fo" href="https://claude.ai/new" target="_blank" rel="noopener">Claude’da aç</a></div><div id="fmsg" style="margin-top:10px"></div></div>'+
  '<section class="card"><h3>Geri bildirimden hata defterine</h3><p class="mut" style="margin-top:0;font-size:14px">Claude’un verdiği “HATA | DOĞRUSU” satırlarını buraya yapıştır. Hata defterine eklenir, hafta sonunda tekrar edersin.</p><textarea class="srch" id="fe" rows="4" style="width:100%" placeholder="HATA: I am agree | DOĞRUSU: I agree"></textarea><div class="row" style="margin-top:10px"><button class="pill p sm" id="fx" type="button">Hata defterine ekle</button><a class="pill sm" href="#/plan/errors">Hata defterini aç</a></div><div id="fem" style="margin-top:8px"></div></section>';
  function build(){return fbPrompt($('#fk').value,$('#ft').value,$('#fa').value)}
  function upd(){var n=($('#fa').value.trim().match(/\S+/g)||[]).length;$('#fw').textContent=n+' kelime';var p=build(),q='https://claude.ai/new?q='+encodeURIComponent(p);$('#fo').setAttribute('href',q.length<7000?q:'https://claude.ai/new')}
  $('#fa').oninput=upd;$('#ft').oninput=upd;$('#fk').onchange=upd;
  $('#fl').onclick=function(){
    var k=$('#fk').value;if(k==='sp'){$('#fm').textContent='Bu seçenek yalnızca Writing içindir.';return}
    loadWeeks().then(function(ws){var wk=sessionStorage.getItem('ip:wk')||ws[ws.length-1].id;
      return Promise.all([loadKind(wk,'writing'),loadDraft('exam:writing:'+wk)]).then(function(r){
        var d=r[0],dr=r[1],txt='',task='';
        if(k==='t1'){task=d.task1.prompt+' (grafik: '+d.task1.chart.title+')';txt=dr&&dr.ans&&dr.ans.t1||''}
        else{var id=dr&&dr.t2,t=d.task2.filter(function(x){return x.id===id})[0]||d.task2[0];task=t.prompt;txt=dr&&dr.ans&&dr.ans.t2||''}
        if(!txt){$('#fm').textContent='Bu görev için kayıtlı bir metin bulunamadı.';return}
        $('#ft').value=task;$('#fa').value=txt;$('#fm').textContent='Getirildi.';upd();
      });
    });
  };
  $('#fc2').onclick=function(){
    if(!$('#fa').value.trim()){$('#fmsg').innerHTML='<div class="msg err">Önce cevabını yaz veya yapıştır.</div>';return}
    var p=build();
    function ok(){$('#fmsg').innerHTML='<div class="msg ok">Kopyalandı. Claude’da yeni bir sohbete yapıştır.</div>'}
    function fail(){var ta=$('#fmsg');ta.innerHTML='<div class="msg err">Otomatik kopyalanamadı. Aşağıdaki metni elle kopyala.</div><textarea class="srch" rows="8" style="width:100%;margin-top:8px" readonly>'+esc(p)+'</textarea>'}
    try{navigator.clipboard.writeText(p).then(ok,fail)}catch(e){fail()}
  };
  $('#fx').onclick=function(){
    var lines=$('#fe').value.split(/\n+/).map(function(l){return l.trim()}).filter(function(l){return /HATA\s*:/i.test(l)});
    if(!lines.length){$('#fem').innerHTML='<div class="msg err">“HATA: … | DOĞRUSU: …” biçiminde satır bulunamadı.</div>';return}
    var sec=$('#fk').value==='sp'?'Speaking':'Writing';
    loadDraft('errors').then(function(v){
      v=v||{list:[]};if(!v.list)v.list=[];
      lines.forEach(function(l){var m=l.match(/HATA\s*:\s*(.*?)\s*\|\s*DOĞRUSU\s*:\s*(.*)$/i);var mine=m?m[1]:l.replace(/^HATA\s*:\s*/i,''),right=m?m[2]:'';v.list.unshift({id:'e'+Date.now()+Math.random().toString(36).slice(2,5),date:new Date().toLocaleDateString('tr-TR'),sec:sec,type:'Claude geri bildirimi',mine:mine,right:right})});
      saveDraft('errors',v);$('#fe').value='';$('#fem').innerHTML='<div class="msg ok">'+lines.length+' madde hata defterine eklendi.</div>';
    });
  };
  upd();
}

/* ---------- boot ---------- */
window.addEventListener('hashchange',route);
window.addEventListener('beforeunload',function(){if(EX&&!EX.done)persist()});
document.addEventListener('visibilitychange',function(){if(document.hidden&&EX&&!EX.done)persist()});
function boot(){
  try{if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(function(){})}catch(e){}
  if(!sb){route();return}
  sb.auth.getSession().then(function(r){U=r.data&&r.data.session?r.data.session.user:null;route()},function(){route()});
  sb.auth.onAuthStateChange(function(ev,s){if(ev==='PASSWORD_RECOVERY')setTimeout(recoveryModal,50);var nu=s?s.user:null;if((nu&&nu.id)!==(U&&U.id)){U=nu;renderAcct()}});
}
boot();
})();
