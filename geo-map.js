/* Family atlas view — static data; the tile server receives map tile coordinates, never names. */
(()=>{"use strict";
const ix=window.FamilyGeoIndex, normalize=ix.normalize, places=ix.places;
const E=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const si={line:"all",type:"all",q:"",place:null,yard:null,yards:true,street:true,center:null,zoom:null,page:40};
const scope={main:"Основная семья",candidate:"Кандидатные связи",archive:"Архивные семьи"},kinds={family:"Семейное свидетельство",archive:"Архивная запись",historical:"Краеведческий источник",guess:"Версия · не подтверждена"};
const H=[
 ["karluk","804","Евфимия Иванова Борисова","karluk-borisov-household804-1903"],["karluk","818","Георгий Петров Беляев","karluk-geo-household818-1903"],["karluk","819","Илья Петров Беляев","karluk-belyaev-confession-1903"],["karluk","820","Степан Иванов Беляев","karluk-belyaev-household-820-1903"],
 ["kuda","24","Борис Павлов Парфёнов","kuda-parfenov-boris-pavlov-house24-1903"],["kuda","167–168","Василий Григорьев Парфентьев; Анисия Григорьева Парфёнова","kuda-parfen-parfent-house167-168-1903"],["kuda","173","Иван Михайлов Парфёнов","kuda-parfenov-house173-1903"],["kuda","175","Анна Кириллова Парфёнова","parfenov-anna-kirillova-d175-1903"],["kuda","222","Николай Гавриилов Парфентьев","parfentyev-nikolai-household222-1903"],["kuda","245","Афанасий Симеонов Хлызов","kuda-khlyzov-house245-1903"],
 ["khom","379","Михаил Фёдоров Боянов","boyanov-household-1903-379"],["khom","472","Михаил Павлов Латышев","research-cross-latyshev-mikhail-pavlov-household472-1903"],["khom","486","Иустина Васильева Латышева и сын Иван","khomutovo-latyshev-house486-1903"],["khom","496","Сергей Павлов Латышев","latyshev-household-1903-496"],["khom","497","Иван Александров Латышев и Васса","khomutovo-latyshev-house497-1903"],["khom","498","Николай Павлов Латышев","latyshev-nikolai-household498-1903"],
 ["lush","118","Семья Якова и Степаниды Литвиновых","lushnikovo-original-1867-156","1867"],["lush","130","Иван Харламов Литвинов","lushnikovo-original-1867-158","1867"],["lush","131","Павел Григорьев Литвинов","lushnikovo-original-1867-158","1867"],["lush","132","Семья Акилины Архиповны Литвиновой","lushnikovo-1867-akilina-verified-crop","1867"],["lush","137","Ананий Михайлович и Вера Фёдоровна Литвиновы","lushnikovo-original-1867-159","1867"],["lush","139","Мелентий и Евгения Оксеновы","lushnikovo-original-1867-159","1867"],["lush","140","Елеазар Никифорович Оксенов","lushnikovo-original-1867-159","1867"],["lush","151","Дарья Сергеева Литвинова","lushnikovo-original-1867-161","1867"]
];
let escapeHandler=null,root,model,leaf,tiles,pins,rows=[],selected=new Map(),activeYards=new Map(),allFamilies=new Map(),activeFamilies=new Map(),observer,err=0,ok=0,timeout=0;
// Private layer is deliberately independent of the public atlas and never serialized into URLs or family-data.
const PRIVATE_KEY="family-atlas-private-v1",PRIVATE_MAX=300;
let privateRows=[],privateVisible=false,privateOpen=false,privateMessage="",privateConfirm=false,privatePicking=null;
const privText=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const privNumber=v=>typeof v==="number"?v:typeof v==="string"&&v.trim()?Number(v):NaN;
function parsePrivate(raw){
 let a=Array.isArray(raw)?raw:raw?.type==="FeatureCollection"?raw.features:raw?.addresses;
 if(!Array.isArray(a)||!a.length||a.length>PRIVATE_MAX)throw new Error("Файл должен содержать от 1 до 300 точек.");
 return a.map((v,i)=>{const feature=v?.type==="Feature",f=feature?v.properties||{}:v;
   if(!f||typeof f!=="object"||(feature&&v.geometry!=null&&v.geometry.type!=="Point"))throw new Error("Запись "+(i+1)+": нужна точка.");
   const latRaw=feature?v.geometry?.coordinates?.[1]:f.lat??f.latitude,lonRaw=feature?v.geometry?.coordinates?.[0]:f.lon??f.lng??f.longitude,unlocated=latRaw==null&&lonRaw==null,lat=unlocated?null:privNumber(latRaw),lon=unlocated?null:privNumber(lonRaw);
   const label=privText(f.label??f.name,180),address=privText(f.address,300),source=privText(f.source,300);
   if((!unlocated&&(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85||Math.abs(lon)>180))||(!label&&!address))throw new Error("Запись "+(i+1)+": укажите допустимые координаты и название или адрес.");
   const accuracy=unlocated?"unlocated":["exact","точно","точный"].includes(String(f.accuracy||"").toLowerCase())?"exact":"approximate";
   const line=["maternal","paternal","self","unknown"].includes(f.line??f.branch)?f.line??f.branch:"unknown";
   const section=["main","candidate","archive"].includes(f.section??f.type)?f.section??f.type:"main";
   return {lat,lon,label:label||address,address,source,accuracy,line,section};
 });
}
function loadPrivate(){try{const v=localStorage.getItem(PRIVATE_KEY);privateRows=v?parsePrivate(JSON.parse(v)):[];}catch{privateRows=[];privateMessage="Личные адреса не удалось прочитать в этом браузере.";}privateConfirm=false;}
function savePrivate(a){try{if(a.length)localStorage.setItem(PRIVATE_KEY,JSON.stringify(a));else localStorage.removeItem(PRIVATE_KEY);privateRows=a;return true;}catch{privateMessage="Хранилище браузера недоступно: изменения не сохранены.";return false;}}
function visiblePrivate(){if(!privateVisible)return [];const tokens=normalize(si.q).split(" ").filter(Boolean);return privateRows.map((r,i)=>({r,i})).filter(({r})=>(si.line==="all"||r.line===si.line)&&(si.type==="all"||r.section===si.type)&&tokens.every(t=>normalize([r.label,r.address,r.source].join(" ")).includes(t)));}
const locatedPrivate=()=>visiblePrivate().filter(({r})=>Number.isFinite(r.lat)&&Number.isFinite(r.lon));
const privatePopup=r=>'<div class="geo-private-popup"><small>ЛИЧНАЯ ТОЧКА · '+(r.accuracy==="exact"?"точные координаты":"приблизительные координаты")+'</small><strong>'+E(r.label)+'</strong>'+(r.address?'<p>'+E(r.address)+'</p>':"")+(r.source?'<p><b>Основание:</b> '+E(r.source)+'</p>':"")+'<small>Только на этом устройстве · не часть публичного дерева</small></div>';
function privatePanel(){if(!root)return;const box=$(".geo-private-panel");box.hidden=!privateOpen;$("[data-geo-private]").setAttribute("aria-expanded",String(privateOpen));$(".geo-private-count").textContent=privateRows.length+" сохранено · "+locatedPrivate().length+" показано · "+privateRows.filter(r=>r.lat==null).length+" без координат";$("#geo-private-visible").checked=privateVisible;$(".geo-private-message").textContent=privateMessage;
 const list=$(".geo-private-list");list.innerHTML=privateRows.length?privateRows.map((r,i)=>'<button type="button" data-geo-private-point="'+i+'"><span><strong>'+E(r.label)+'</strong><small>'+E(r.address||"Адрес не указан")+'</small></span><i class="'+(r.accuracy==="exact"?"exact":"approximate")+'">'+(r.accuracy==="exact"?"Точно":r.lat==null?"Указать точку":"Примерно")+'</i></button>').join(""):'<p>Пока нет личных адресов. Импортируйте файл JSON или GeoJSON.</p>';
 $("[data-geo-private-delete]").disabled=!privateRows.length;$(".geo-private-confirm").hidden=!privateConfirm;const pick=$(".geo-private-pick");pick.hidden=privatePicking==null;$(".geo-private-pick-label").textContent=privatePicking==null?"":"Нажмите на карту, чтобы приблизительно указать: "+(privateRows[privatePicking]?.label||"адрес");
}
async function importPrivate(file){if(!file)return;try{if(file.size>1024*1024)throw new Error("Файл больше 1 МБ.");const a=parsePrivate(JSON.parse(await file.text()));if(!root)return;if(savePrivate(a)){privateVisible=true;privateConfirm=false;privatePicking=null;privateMessage="Импортировано "+a.length+" точек. Файл не отправлялся в сеть.";privateOpen=true;filter();fitPrivate();}}catch(e){privateMessage="Не удалось импортировать. "+(e instanceof SyntaxError?"Некорректный JSON.":e.message);}if(root)privatePanel();}
function fitPrivate(){const a=locatedPrivate().map(({r})=>[r.lat,r.lon]);if(!leaf||!a.length){privateMessage="Нет привязанных личных точек. Выберите адрес в списке, чтобы указать его на карте.";privatePanel();return;}if(a.length===1){leaf.setView(a[0],17,{animate:false});return;}leaf.fitBounds(a,{padding:[40,45],maxZoom:17,animate:false});}
function showPrivate(i){const r=privateRows[i];if(!r)return;if(r.lat==null){if(!leaf){privateMessage="Карта недоступна, адрес останется в списке.";privatePanel();return;}privatePicking=i;privateOpen=false;privateVisible=true;privatePanel();requestAnimationFrame(()=>leaf?.invalidateSize({pan:false}));return;}privatePicking=null;privateVisible=true;if(!visiblePrivate().some(x=>x.i===i)){Object.assign(si,{q:"",line:"all",type:"all",place:null,yard:null});$("#geo-q").value="";$("#geo-line").value="all";$("#geo-type").value="all";}filter();if(leaf){leaf.setView([r.lat,r.lon],17,{animate:false});L.popup({autoPan:false}).setLatLng([r.lat,r.lon]).setContent(privatePopup(r)).openOn(leaf);}if(window.matchMedia("(max-width:760px)").matches){privateOpen=false;privatePanel();requestAnimationFrame(()=>leaf?.invalidateSize({pan:false}));}}
function drawPrivate(){if(!leaf||!pins)return;for(const {r} of locatedPrivate()){const label=r.label+" · личная точка";const marker=L.marker([r.lat,r.lon],{zIndexOffset:1000,icon:L.divIcon({className:"geo-private-pin-root",iconSize:[32,40],iconAnchor:[16,37],html:'<span class="geo-private-pin '+r.accuracy+'"><i></i></span>'}),title:label,alt:label,riseOnHover:true}).addTo(pins);marker.getElement()?.setAttribute("aria-label",label);marker.bindPopup(privatePopup(r),{autoPan:false});}}
const $=q=>root.querySelector(q), plural=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?b:c;
const count=(n,a,b,c)=>n+" "+plural(n,a,b,c);
const latLng=g=>[g.lat,g.lon], known=g=>Number.isFinite(g.lat)&&Number.isFinite(g.lon);
const ext=(u,label)=>{try{return /^https?:$/.test(new URL(u).protocol)?'<a href="'+E(u)+'" target="_blank" rel="noopener noreferrer">'+E(label)+'</a>':""}catch{return "";}};
function ref(id){const e=model.sources.get(id);if(!e)return "";return ext(e.url,e.title)||E(e.title);}
const yardNo=n=>String(n||"").replace(/\s/g,"").replace(/[-−]/g,"–");
const yardKey=(year,no)=>year+"|"+yardNo(no);
const yearOf=r=>String(r.note||"").match(/\b(?:17|18|19)\d{2}\b/)?.[0]||"";
const yardSort=(a,b)=>a.year.localeCompare(b.year)||a.no.localeCompare(b.no,"ru",{numeric:true});
const hasYard=r=>Boolean(r.house&&yearOf(r)&&r.source&&r.kind==="archive");
const familyTitle=h=>h.caption||"Семейная группа";
const activeSlots=id=>[...(activeYards.get(id)||[]),...(activeFamilies.get(id)||[])];
const groupPeople=rr=>[...new Set(rr.map(r=>r.person))];
function familyGroups(list){
 const placesRows=new Map(),rels=model.data.relationships.filter(r=>r.status==="confirmed"&&["parent","spouse","sibling"].includes(r.type));
 for(const r of list){if(hasYard(r))continue;if(!placesRows.has(r.place))placesRows.set(r.place,[]);placesRows.get(r.place).push(r);}
 const out=new Map();
 for(const [id,rr] of placesRows){
  const indexed=new Map(rr.map(r=>[r.person,r])),parents=new Map(),candidates=new Map(),used=new Set(),localRels=[];
  const offer=members=>{const ids=[...new Set(members)].sort();if(ids.length>1)candidates.set(ids.join("|"),ids);};
  for(const e of rels){if(indexed.has(e.from)&&indexed.has(e.to))localRels.push(e);
    if(e.type==="parent"&&indexed.has(e.from)){if(!parents.has(e.to))parents.set(e.to,[]);parents.get(e.to).push(e.from);}
    else if((e.type==="spouse"||e.type==="sibling")&&indexed.has(e.from)&&indexed.has(e.to))offer([e.from,e.to]);
  }
  // Co-parents of a common confirmed child form a kinship group, not proof of marriage or residence.
  for(const ps of parents.values()){const unique=[...new Set(ps)];for(let i=0;i<unique.length;i++)for(let j=i+1;j<unique.length;j++)localRels.push({from:unique[i],to:unique[j]});}
  const byParents=new Map();for(const [child,ps] of parents){const key=[...new Set(ps)].sort().join("|");if(!byParents.has(key))byParents.set(key,{parents:[...new Set(ps)],children:[]});if(indexed.has(child))byParents.get(key).children.push(child);}
  for(const f of byParents.values())offer([...f.parents,...f.children]);
  const groups=[];
  for(const ids of [...candidates.values()].sort((a,b)=>b.length-a.length||a.join("|").localeCompare(b.join("|")))){
   const members=ids.filter(k=>!used.has(k));if(members.length<2)continue;
   // The remainder must still have a direct documented relationship. No surname- or
   // location-only join is allowed, and a group is NOT a shared historical address.
   const connected=new Set([members[0]]);let changed=true;
   while(changed){changed=false;for(const e of localRels)if(members.includes(e.from)&&members.includes(e.to)&&connected.has(e.from)!==connected.has(e.to)){connected.add(e.from);connected.add(e.to);changed=true;}}
   if(connected.size<2)continue;const final=[...connected].sort();final.forEach(k=>used.add(k));
   const records=final.map(k=>indexed.get(k)),anchor=final.find(k=>records.some(r=>parents.get(r.person)?.includes(k)))||final[0];
   groups.push({id,key:"family|"+final.join("|"),family:true,records,sources:new Set(records.map(r=>r.source).filter(Boolean)),caption:model.people.get(anchor)?.name||"Семейная группа",saved:[]});
  }
  groups.sort((a,b)=>a.caption.localeCompare(b.caption,"ru")||a.key.localeCompare(b.key));groups.forEach((g,i)=>g.number=i+1);
  if(groups.length)out.set(id,groups);
 }
 return out;
}
function filterFamilies(list){const allowed=new Set(list.map(r=>r.person+"|"+r.place));return new Map([...allFamilies].map(([id,gs])=>[id,gs.map(g=>({...g,records:g.records.filter(r=>allowed.has(r.person+"|"+r.place))})).filter(g=>g.records.length)]).filter(([,gs])=>gs.length));}

function yardGroups(list,saved){const groups=new Map(),get=(id,no,year)=>{no=yardNo(no);const key=yardKey(year,no);if(!groups.has(id))groups.set(id,new Map());const group=groups.get(id);if(!group.has(key))group.set(key,{id,key,no,year,records:[],saved:[],sources:new Set()});return group.get(key);};
 for(const row of list){const year=yearOf(row);if(!hasYard(row))continue;const h=get(row.place,row.house,year);h.records.push(row);h.sources.add(row.source);}
 for(const [id,no,name,source,year="1903"] of saved){if(!model.sources.has(source))continue;const h=get(id,no,year);h.saved.push(name);h.sources.add(source);}
 return new Map([...groups].map(([id,gs])=>[id,[...gs.values()].sort(yardSort)]));}
const yardPeople=h=>[...new Set(h.records.map(r=>model.people.get(r.person)?.name).filter(Boolean))];
const yardCaption=h=>h.saved.join("; ")||yardPeople(h).slice(0,3).join(", ");
const matchHead=(h,tokens)=>{const [id,no,name,,year="1903"]=h,g=places[id];return tokens.every(t=>normalize([g.name,g.region,...g.aliases,name,"двор",no,year].join(" ")).includes(t));};
function options(set,initial,any){return Object.entries({all:any,...set}).map(([v,n])=>'<option value="'+v+'"'+(v===initial?' selected':'')+'>'+E(n)+'</option>').join("");}
function unmount(){if(escapeHandler){document.removeEventListener("keydown",escapeHandler);escapeHandler=null;}
 if(leaf){si.center=leaf.getCenter();si.zoom=leaf.getZoom();leaf.remove();leaf=null;tiles=null;pins=null;}
 observer?.disconnect();observer=null;clearTimeout(timeout);root=null;
}
function mount(container,ctx){
 unmount();model=ctx;root=container;loadPrivate();privateVisible=false;privateOpen=false;privatePicking=null;
 rows=ix.build(ctx.data,ctx.confirmed,ctx.candidates);allFamilies=familyGroups(rows);
 root.innerHTML='<section class="geo-view" aria-labelledby="geo-title"><header class="geo-head"><div class="geo-kicker"><span></span> Семейный атлас</div><h2 id="geo-title">Карта семьи</h2><p>Выберите место, чтобы увидеть, кто с ним связан и на чём основана запись.</p></header><div class="geo-actions"><button type="button" class="geo-mobile-action" data-geo-filters aria-expanded="false">Фильтры</button><button type="button" class="geo-mobile-action" data-geo-list aria-expanded="false">Список мест</button><button type="button" data-geo-yards title="Архивные дворы и семьи" aria-pressed="'+si.yards+'">'+(si.yards?"Дворы и семьи":"Населённые пункты")+'</button><button type="button" data-geo-private aria-expanded="false">Личные адреса <small>(только у вас)</small></button><button type="button" data-geo-screen aria-pressed="false">На весь экран</button></div>'+
 '<section class="geo-private-panel" hidden aria-label="Личные адреса"><div class="geo-private-title"><strong>Личные адреса</strong><small class="geo-private-count"></small></div><p>Хранятся в этом браузере и не входят в опубликованное дерево. Файл и его данные на сервер не отправляются. Уличная подложка может запрашивать тайлы видимого района.</p><div class="geo-private-controls"><label class="geo-private-upload">Импорт JSON / GeoJSON<input id="geo-private-file" type="file" accept=".json,.geojson,application/json,application/geo+json"></label><label><input id="geo-private-visible" type="checkbox"> Показывать на карте</label><button type="button" data-geo-private-fit>Показать личные точки</button><button type="button" data-geo-private-delete disabled>Удалить сохранённые</button></div><p>Импорт заменяет предыдущий набор адресов на этом устройстве.</p><div class="geo-private-confirm" hidden>Удалить все сохранённые личные адреса с этого устройства? <button type="button" data-geo-private-confirm>Удалить</button> <button type="button" data-geo-private-cancel>Отмена</button></div><p class="geo-private-message" role="status"></p><div class="geo-private-list"></div></section>'+
 '<div class="geo-filters"><label class="geo-search"><span>Поиск</span><input id="geo-q" type="search" autocomplete="off" placeholder="Имя, деревня, двор или личный адрес" value="'+E(si.q)+'"></label>'+
 '<label><span>Линия родства</span><select id="geo-line">'+options({paternal:"По отцу",maternal:"По матери",unknown:"Линия не установлена",self:"Поколение Кирилла"},si.line,"Все линии")+'</select></label>'+
 '<label><span>Кого показать</span><select id="geo-type">'+options(scope,si.type,"Все записи")+'</select></label><button type="button" class="geo-clear" data-geo-clear>Сбросить</button></div>'+
 '<div class="geo-summary" aria-live="polite"></div><div class="geo-layout"><div class="geo-visual"><div class="geo-mapbox"><div id="geo-canvas" aria-label="Географическая карта семейного архива"></div><button type="button" class="geo-fit" data-geo-fit aria-label="Показать все отфильтрованные места">Все точки</button><div class="geo-private-pick" hidden role="status"><span class="geo-private-pick-label"></span><button type="button" data-geo-private-pick-cancel>Отмена</button></div></div>'+
 '<div class="geo-map-foot"><span><i class="geo-key"></i> Запись или рассказ</span><span><i class="geo-key guess"></i> Предположение</span><span class="geo-private-key" hidden><i></i> Личный адрес</span><label><input id="geo-tile" type="checkbox" '+(si.street?'checked':'')+'> Уличная карта</label></div><p class="geo-notice" role="status"></p></div>'+
 '<aside class="geo-side" aria-label="Места и люди"></aside></div><details class="geo-method"><summary>Как читать карту</summary><p>Точка населённого пункта указывает его общий центр. Нумерованные дворы и семейные группы открываются в списке поселения. Для архивных дворов пока известны номера из росписей и населённые пункты. Положение отдельных участков не установлено.</p><p>Родство и место оцениваются отдельно: документ может точно называть деревню человека, чья связь с семьёй ещё не доказана. Записи без проверенных координат остаются в списке. Имена и запросы обрабатываются на этой странице. Точные адреса ныне живущих не публикуются: при необходимости загрузите их в личный слой этого браузера.</p></details></section>';
 if(window.L){
  leaf=L.map($("#geo-canvas"),{minZoom:3,maxZoom:18,zoomControl:true,scrollWheelZoom:true,attributionControl:true,preferCanvas:true});
  leaf.attributionControl.setPrefix(false);leaf.zoomControl.zoomInButton?.setAttribute("aria-label","Приблизить");
  const zin=$("#geo-canvas .leaflet-control-zoom-in"),zout=$("#geo-canvas .leaflet-control-zoom-out");if(zin){zin.title="Приблизить";zin.setAttribute("aria-label",zin.title);}if(zout){zout.title="Отдалить";zout.setAttribute("aria-label",zout.title);}
  leaf.createPane("geoland");leaf.getPane("geoland").style.zIndex="190";
  if(window.FamilyGeoLand?.length){const renderer=L.canvas({pane:"geoland",padding:.4});
   for(const [kind,pts] of window.FamilyGeoLand){const shape=kind==="lake"?L.polygon:L.polyline;shape(pts,{renderer,interactive:false,stroke:true,color:kind==="border"?"#a58a69":"#8bb6bb",weight:kind==="border"?1:1.55,dashArray:kind==="border"?"4 3":null,opacity:.85,fill:kind==="lake",fillOpacity:.42,smoothFactor:1.4}).addTo(leaf);}
   leaf.attributionControl.addAttribution('<a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth</a>');}
  pins=L.layerGroup().addTo(leaf);
  L.control.scale({position:"bottomleft",metric:true,imperial:false}).addTo(leaf);
  leaf.on("zoomend moveend",drawPins);
  const c=$("#geo-canvas");leaf.on("click",e=>{if(privatePicking==null)return;if(leaf.getZoom()<13){$(".geo-private-pick-label").textContent="Сначала приблизьте карту до населённого пункта, затем нажмите нужное место.";return;}const i=privatePicking,r=privateRows[i];privatePicking=null;if(!r){privatePanel();return;}const a=privateRows.slice();a[i]={...r,lat:e.latlng.lat,lon:e.latlng.lng,accuracy:"approximate"};if(savePrivate(a)){privateMessage="Точка добавлена вручную как приблизительная.";filter();showPrivate(i);}else privatePanel();});
  if(si.center)leaf.setView(si.center,si.zoom,{animate:false});else leaf.setView([53.4,94.5],4);
  if(si.street)setTiles(true);
  if(window.ResizeObserver){observer=new ResizeObserver(()=>{if(leaf){leaf.invalidateSize({pan:false});drawPins();}});observer.observe(c);}
 }
 $("#geo-line").onchange=e=>{si.line=e.target.value;changed();};$("#geo-type").onchange=e=>{si.type=e.target.value;changed();};
 $("#geo-q").oninput=e=>{si.q=e.target.value;clearTimeout(timeout);timeout=setTimeout(changed,130);};
 $("#geo-tile").onchange=e=>{si.street=e.target.checked;setTiles(si.street);};
 $("#geo-private-file").onchange=e=>{const f=e.target.files?.[0];e.target.value="";importPrivate(f);};
 $("#geo-private-visible").onchange=e=>{privateVisible=e.target.checked;if(!privateVisible)leaf?.closePopup();filter();};
 root.querySelector(".geo-view").onclick=e=>{const b=e.target.closest("button");if(!b)return;
  if(b.hasAttribute("data-geo-clear")){Object.assign(si,{line:"all",type:"all",q:"",place:null});$("#geo-q").value="";$("#geo-line").value="all";$("#geo-type").value="all";changed();}
  if(b.hasAttribute("data-geo-filters")){const on=$(".geo-view").classList.toggle("geo-filters-open");b.setAttribute("aria-expanded",String(on));requestAnimationFrame(()=>leaf?.invalidateSize({pan:false}));}
  if(b.hasAttribute("data-geo-list")){const on=$(".geo-view").classList.toggle("geo-panel-open");b.setAttribute("aria-expanded",String(on));}
  if(b.hasAttribute("data-geo-screen")){const on=$(".geo-view").classList.toggle("geo-full");b.setAttribute("aria-pressed",String(on));b.textContent=on?"Выйти из полного экрана":"На весь экран";requestAnimationFrame(()=>leaf?.invalidateSize({pan:false}));}
  if(b.hasAttribute("data-geo-fit"))fit();
  if(b.hasAttribute("data-geo-private-pick-cancel")){privatePicking=null;privatePanel();}
  if(b.hasAttribute("data-geo-private")){privateOpen=!privateOpen;privateConfirm=false;privatePanel();requestAnimationFrame(()=>leaf?.invalidateSize({pan:false}));}
  if(b.hasAttribute("data-geo-private-fit")){privateVisible=true;filter();fitPrivate();}
  if(b.hasAttribute("data-geo-private-point"))showPrivate(Number(b.dataset.geoPrivatePoint));
  if(b.hasAttribute("data-geo-private-delete")){privateConfirm=true;privatePanel();}
  if(b.hasAttribute("data-geo-private-cancel")){privateConfirm=false;privatePanel();}
  if(b.hasAttribute("data-geo-private-confirm")){privateConfirm=false;privatePicking=null;if(savePrivate([])){privateVisible=false;leaf?.closePopup();privateMessage="Личные адреса удалены с этого устройства.";filter();}privatePanel();}

  if(b.hasAttribute("data-geo-yards")){si.yards=!si.yards;si.yard=null;si.page=40;b.setAttribute("aria-pressed",String(si.yards));b.textContent=si.yards?"Дворы и семьи":"Населённые пункты";drawPins();panel();}
  if(b.hasAttribute("data-geo-yard"))selectYard(b.dataset.geoYard,true);
  if(b.hasAttribute("data-geo-back-yard")){si.yard=null;si.page=40;drawPins();panel();$(".geo-side h3")?.focus({preventScroll:true});}
  if(b.hasAttribute("data-geo-place"))selectPlace(b.dataset.geoPlace,true,true);
  if(b.hasAttribute("data-geo-back")){si.place=null;si.yard=null;drawPins();panel();$(".geo-side h3")?.focus({preventScroll:true});}
  if(b.hasAttribute("data-geo-more")){si.page+=40;const c=$(".geo-side-scroller"),y=c?.scrollTop||0;panel();const d=$(".geo-side-scroller");if(d)d.scrollTop=y;}
 };
 escapeHandler=e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")&&$(".geo-full"))$("[data-geo-screen]")?.click();};document.addEventListener("keydown",escapeHandler);
 filter();if(!si.center)fit();notice();
}
function changed(){if(!root)return;si.place=null;si.yard=null;si.page=40;filter();fit();}
function setTiles(want){if(!leaf)return;if(tiles){leaf.removeLayer(tiles);tiles=null;}ok=0;err=0;
 if(want){tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,referrerPolicy:"strict-origin-when-cross-origin",attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'});
  tiles.on("tileerror",()=>{err++;notice();});tiles.on("tileload",()=>{ok++;if(ok===1)notice();});tiles.addTo(leaf);
 }notice();
}
function notice(){if(!root)return;const t=$(".geo-notice");t.textContent=!leaf?"Карта недоступна. Все места, дворы и карточки открываются через список.":si.street&&err&&!ok?"Не удалось загрузить уличную подложку. Точки, схема рек и список работают без неё.":si.street?"Для масштаба используйте колесо мыши над картой, + / − или два пальца.":"Схема мест без уличных тайлов. Можно включить уличную карту."; }
function filter(){
 selected=new Map();const q=normalize(si.q),tokens=q.split(" ").filter(Boolean);
 for(const r of rows){
  if(si.line!=="all"&&r.line!==si.line||si.type!=="all"&&r.section!==si.type)continue;
  const g=places[r.place],p=model.people.get(r.person);if(!p)continue;
  const search=normalize([g.name,g.region,...g.aliases,p.name,...(Array.isArray(p.aliases)?p.aliases:[]),r.house?"двор "+r.house+" "+yearOf(r):"",p.birth,p.death,r.street||""].join(" "));
  if(!tokens.every(s=>search.includes(s)))continue;
  if(!selected.has(g.id))selected.set(g.id,[]);selected.get(g.id).push(r);
 }
 // Also allow finding documented household heads without making invented person cards.
 const heads=["all","archive"].includes(si.type)&&si.line==="all"?H.filter(h=>model.sources.has(h[3])&&matchHead(h,tokens)):[];
 for(const [id] of heads)if(!selected.has(id))selected.set(id,[]);
 activeYards=yardGroups([...selected.values()].flat(),heads);activeFamilies=filterFamilies([...selected.values()].flat());
 if(si.place&&!selected.has(si.place)){si.place=null;si.yard=null;}
 if(si.yard&&!activeSlots(si.place).some(h=>h.key===si.yard))si.yard=null;
 const flat=[...selected.values()].flat(),unique=new Set(flat.map(r=>r.person)),unplaced=[...selected.keys()].filter(k=>!known(places[k])).length;
 $(".geo-summary").textContent=count(selected.size,"место","места","мест")+" · "+count(unique.size,"человек","человека","человек")+" · "+[...activeYards.values()].reduce((n,g)=>n+g.length,0)+" дворов · "+[...activeFamilies.values()].reduce((n,g)=>n+g.length,0)+" семейных групп"+(unplaced?" · без координат: "+unplaced:"");
 drawPins();panel();privatePanel();
}
function fit(){if(!leaf)return;const pts=[...selected.keys()].map(k=>places[k]).filter(known).map(latLng).concat(locatedPrivate().map(({r})=>[r.lat,r.lon]));if(!pts.length)return;if(pts.length===1){leaf.setView(pts[0],locatedPrivate().length?17:si.yards?15:11,{animate:false});return;}leaf.fitBounds(pts,{padding:[38,42],maxZoom:12,animate:false});drawPins();}
function drawPins(){
 if(!root)return;$(".geo-private-key").hidden=!locatedPrivate().length;
 if(!leaf||!pins)return;pins.clearLayers();const groups=[];
 for(const [id,rr] of selected){
  const g=places[id];if(!known(g))continue;const xy=leaf.latLngToLayerPoint(latLng(g));let bin=groups.find(b=>Math.hypot(b.x-xy.x,b.y-xy.y)<42);
  if(!bin){bin={x:xy.x,y:xy.y,ids:[]};groups.push(bin);}bin.ids.push(id);
 }
 for(const group of groups){
  const many=group.ids.length>1,ids=group.ids,gs=ids.map(id=>places[id]),data=ids.flatMap(id=>selected.get(id)),peopleN=new Set(data.map(r=>r.person)).size;
  const ll=many?L.latLngBounds(gs.map(latLng)).getCenter():latLng(gs[0]),name=gs.map(g=>g.name).join(", ");
  const guessOnly=data.length&&data.every(r=>r.kind==="guess"),marker=L.marker(ll,{icon:L.divIcon({className:"geo-marker-root",iconSize:[34,34],iconAnchor:[17,17],html:'<span class="geo-marker '+(many?"multi ":"")+(guessOnly?"guess ":"")+(si.place&&ids.includes(si.place)?"active":"")+'">'+(many?ids.length:'<i></i>')+'</span>'}),title:name,alt:many?"Приблизить: "+name:"Открыть место: "+name,riseOnHover:true}).addTo(pins);
  marker.getElement()?.setAttribute("aria-label",many?"Приблизить: "+name:"Открыть место: "+name);
  marker.bindTooltip(E(name)+(many?" · "+count(ids.length,"место","места","мест"):" · "+peopleN),{direction:"top",offset:[0,-12]});
  marker.on("click",()=>{if(many){leaf.fitBounds(gs.map(latLng),{padding:[50,50],maxZoom:15,animate:false});}else selectPlace(ids[0],si.yards,false);});
 }
 drawPrivate();
}
function showPanel(focus){if(focus&&window.matchMedia("(max-width:760px)").matches){$(".geo-view").classList.add("geo-panel-open");$("[data-geo-list]").setAttribute("aria-expanded","true");}drawPins();panel();if(focus){const h=$(".geo-side h3");h?.focus({preventScroll:true});if(!$(".geo-full")&&window.matchMedia("(max-width:760px)").matches)h?.scrollIntoView({block:"start"});}}
function selectYard(key,focus){if(!activeSlots(si.place).some(h=>h.key===key))return;si.yard=key;si.page=40;if(!si.yards){si.yards=true;$("[data-geo-yards]").setAttribute("aria-pressed","true");$("[data-geo-yards]").textContent="Дворы и семьи";}showPanel(focus);}
function selectPlace(id,pan,focus){if(!selected.has(id))return;si.place=id;si.yard=null;si.page=40;const g=places[id];if(pan&&leaf&&known(g)){leaf.setView(latLng(g),Math.max(leaf.getZoom(),11),{animate:false});}showPanel(focus);}
function panel(){
 const aside=$(".geo-side"),sort=(a,b)=>a.localeCompare(b,"ru",{numeric:true});
 if(!si.place){const ordered=[...selected.keys()].map(id=>places[id]).sort((a,b)=>sort(a.name,b.name));aside.innerHTML='<div class="geo-aside-head"><small>Указатель</small><h3 tabindex="-1">Места на карте</h3></div><div class="geo-side-scroller">'+(ordered.length?ordered.map(g=>'<button type="button" class="geo-place" data-geo-place="'+g.id+'"><span><strong>'+E(g.name)+'</strong><small>'+E(g.region)+(known(g)?"":" · без координат")+'</small></span><b>'+new Set(selected.get(g.id).map(r=>r.person)).size+'</b><i aria-hidden="true">›</i></button>').join(""):'<p class="geo-empty">Ничего не найдено. Попробуйте другую фамилию или сбросьте фильтры.</p>')+'</div>';return;}
 const g=places[si.place],rr=selected.get(g.id)||[],q=normalize(si.q).split(" ").filter(Boolean),houses=activeYards.get(g.id)||[],families=activeFamilies.get(g.id)||[],yard=activeSlots(g.id).find(h=>h.key===si.yard);
 const records=[...(yard?yard.records:rr)].sort((a,b)=>(parseInt(a.house)||9999)-(parseInt(b.house)||9999)||sort(model.people.get(a.person).name,model.people.get(b.person).name));
 const savedhouses=H.filter(h=>h[0]===g.id&&si.line==="all"&&["all","archive"].includes(si.type)&&matchHead(h,q)&&model.sources.has(h[3]));
 const hRows=savedhouses.map(([,no,name,src,year="1903"])=>'<li><b>№ '+E(no)+'<small>'+E(year)+'</small></b><span>'+E(name)+'<small>'+ref(src)+'</small></span></li>').join("");
 const yardList=houses.map(h=>'<button class="geo-yard-item" type="button" data-geo-yard="'+E(h.key)+'"><b>№ '+E(h.no)+'<small>'+E(h.year)+'</small></b><span>'+E(yardCaption(h)||"Документальное хозяйство")+'<small>'+count(yardPeople(h).length,"человек","человека","человек")+'</small></span><i aria-hidden="true">›</i></button>').join("");
 const familyList=families.map(h=>'<button class="geo-yard-item geo-family-item" type="button" data-geo-yard="'+E(h.key)+'"><b>Сем. '+h.number+'<small>Без № двора</small></b><span>'+E(familyTitle(h))+'<small>'+count(groupPeople(h.records).length,"человек","человека","человек")+'</small></span><i aria-hidden="true">›</i></button>').join("");
 const peopleRows=records.slice(0,si.page).map(r=>{const p=model.people.get(r.person),y=[p.birth,p.death].filter(Boolean).join(" — "),doc=ref(r.source);return '<article class="geo-record"><span class="geo-kind '+r.kind+'">'+E(kinds[r.kind])+'</span>'+ (r.house?'<span class="geo-house-number">Двор № '+E(r.house)+'</span>':"")+'<button type="button" data-person="'+E(p.id)+'">'+E(p.name)+'</button>'+(y?'<small>'+E(y)+'</small>':"")+'<p>'+E(r.note)+'</p><small>'+E(scope[r.section])+(doc?" · "+doc:"")+'</small></article>';}).join("");
 if(yard?.family){aside.innerHTML='<div class="geo-aside-head"><button type="button" data-geo-back-yard>‹ '+E(g.name)+' · все группы</button><h3 tabindex="-1">Семейная группа '+yard.number+'</h3><span>'+E(g.name)+' · '+E(familyTitle(yard))+'</span></div><div class="geo-side-scroller"><div class="geo-site-note geo-family-detail"><strong>Условная группа · не адрес</strong><p>Объединены записи людей с подтверждёнными семейными связями и указанным населённым пунктом. Это не доказательство одного дома, одной улицы или одновременного проживания. Номер двора неизвестен.</p></div>'+peopleRows+(records.length>si.page?'<button type="button" class="geo-more" data-geo-more>Показать ещё '+Math.min(40,records.length-si.page)+'</button>':'')+'</div>';return;}
 if(yard){aside.innerHTML='<div class="geo-aside-head"><button type="button" data-geo-back-yard>‹ '+E(g.name)+' · все дворы</button><h3 tabindex="-1">Двор № '+E(yard.no)+'</h3><span>'+E(g.name)+' · '+E(yard.year)+' год</span></div><div class="geo-side-scroller"><div class="geo-site-note geo-yard-detail"><strong>Участок не установлен</strong><p>Номер хозяйства известен по росписи. Положение дома внутри села не установлено.'+(yard.no.includes("–")?' Диапазон номеров в источнике не разделён на отдельные дворы.':'')+'</p>'+(yard.saved.length?'<p>'+E(yard.saved.join("; "))+'</p>':'')+'<ul>'+[...yard.sources].map(src=>'<li>'+ref(src)+'</li>').join("")+'</ul></div>'+(peopleRows||'<p class="geo-empty">Запись о хозяйстве есть; отдельные карточки жильцов здесь ещё не заведены.</p>')+(records.length>si.page?'<button type="button" class="geo-more" data-geo-more>Показать ещё '+Math.min(40,records.length-si.page)+'</button>':'')+'</div>';return;}
 aside.innerHTML='<div class="geo-aside-head"><button type="button" data-geo-back>‹ Все места</button><h3 tabindex="-1">'+E(g.name)+'</h3><span>'+E(g.region)+'</span></div><div class="geo-side-scroller"><div class="geo-site-note">'+(known(g)?"Примерная точка населённого пункта.":"Координаты не установлены: точка не поставлена.")+" "+ext(g.url,"Географический источник")+(["karluk","kuda","khom","urik"].includes(g.id)?'<small>'+ext("https://etomesto.com/map-irkutsk_2versty-1916/","Историческая карта 1916 года")+' · дороги и заимки, не номера дворов.</small>':"") +(["khogot","shith","khand"].includes(g.id)?'<small>'+ext("https://maps.vlasenko.net/smtm100/n-48-104.jpg","Топографическая карта 1982 года")+' · дороги и контуры застройки, не адреса.</small>':"") + (g.id==="karluk"?'<small>'+ext("https://irkraion.ru/images/2025/6._%D0%98%D1%8E%D0%BD%D1%8C_2025_/%D0%9F%D0%BE%D0%B4%D0%B4%D0%B5%D1%80%D0%B6%D0%BA%D0%B0_%D0%B1%D0%B8%D0%B7%D0%BD%D0%B5%D1%81%D0%B0/%D0%9A%D0%B0%D1%80%D0%BB%D1%83%D0%BA_-_%D0%B4%D0%B5%D1%80%D0%B5%D0%B2%D0%BD%D1%8F_%D1%81_%D0%B1%D0%BE%D0%B3%D0%B0%D1%82%D0%BE%D0%B9_%D0%B8%D1%81%D1%82%D0%BE%D1%80%D0%B8%D0%B5%D0%B9.pdf#page=18","История Карлука, с. 17")+' · первоначальная улица, ныне Чапаева (Нижняя); положение конкретных дворов не установлено.</small>':"")+(g.id==="talm"?'<small>'+ext("https://altarchives.ru/inventory/465228119","Архивный план Тальменки 1930-х")+' · не оцифрован, адреса дворов неизвестны.</small>':"")+(g.id==="khom"?'<small>'+ext("https://xn--80afqy.xn--p1ai/resources/funds/%D0%A4.%20171/%D1%84%D0%BE%D0%BD%D0%B4%20171%20%D0%BE%D0%BF%D0%B8%D1%81%D1%8C%205.pdf","ГАИО 171/5/191: земельное устройство 1903")+' · опись; оригинальные планы пока не читались.</small>':"")+(g.id==="kuda"?'<small>'+ext("https://xn--80afqy.xn--p1ai/resources/funds/%D0%A4.%20172/%D1%84%D0%BE%D0%BD%D0%B4%20172%20%D0%BE%D0%BF%D0%B8%D1%81%D1%8C%201.pdf#page=24","ГАИО 172/1/232: поземельное устройство 1903")+' · опись; оригинальные планы пока не читались.</small>':"")+(["khogot","shith","khand","ung"].includes(g.id)?'<small>'+ext("https://geoportal.rgo.ru/record/9664","Карта Хоготского ведомства, 1914 (РГО)")+' · улусы и земельные участки, не адреса домов.</small>':"")+(g.aliases.length?'<small>Варианты: '+E(g.aliases.join(", "))+'</small>':"")+'</div>'+
 (houses.length?'<details class="geo-households" '+(si.yards?"open":"")+'><summary>Архивные дворы · '+houses.length+'</summary><p>Откройте двор, чтобы увидеть жильцов и архивную ссылку. Точки домов пока не установлены.</p>'+yardList+'</details>':"")+(hRows&&!houses.length?'<div class="geo-households"><ul>'+hRows+'</ul></div>':"")+
 (families.length?'<details class="geo-households geo-family-groups" '+(si.yards?"open":"")+'><summary>Семейные группы без номера двора · '+families.length+'</summary><p>Семьи сгруппированы по населённому пункту. Номера дворов неизвестны.</p>'+familyList+'</details>':"")+
 peopleRows+(records.length>si.page?'<button type="button" class="geo-more" data-geo-more>Показать ещё '+Math.min(40,records.length-si.page)+'</button>':"")+'</div>';
}
window.FamilyAtlas={mount,unmount};
})();