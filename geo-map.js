/* Family atlas view — static data; the tile server receives map tile coordinates, never names. */
(()=>{"use strict";
const ix=window.FamilyGeoIndex, normalize=ix.normalize, places=ix.places;
const E=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const si={line:"all",type:"all",q:"",place:null,yard:null,yards:true,street:true,center:null,zoom:null,page:40};
const scope={main:"Основная семья",candidate:"Кандидатные связи",archive:"Архивные семьи"},kinds={family:"Семейное свидетельство",archive:"Архивная запись",historical:"Краеведческий источник",guess:"Версия · не подтверждена"};
const addresses=[
 {id:"lug-7",place:"khom",line:"self",address:"Луговая улица, 7",caption:"Кирилл и родители",lat:52.4677629,lon:104.3533533,osm:1019947837},
 {id:"lug-7-2",place:"khom",address:"Луговая улица, 7/2",caption:"Семейный адрес",lat:52.4694762,lon:104.3536568,osm:69020764,streetOnly:true},
 {id:"rogal-36",place:"khom",address:"Улица Ирины Рогаль, 36",caption:"Семейный адрес",lat:52.4839367,lon:104.4151783,osm:1026357502},
 {id:"lenina-33",place:"kuda",line:"maternal",address:"Улица Ленина, 33",caption:"Бабушка Ирина",lat:52.4495202,lon:104.4003510,osm:1026614266}
];
const addressPrecision=a=>a.streetOnly?"Ориентир на улице · дом не найден":"Здание по адресу";
const visibleAddresses=()=>addresses.filter(a=>
 ["all","main"].includes(si.type)&&
 (si.line==="all"||a.line===si.line)&&
 normalize(si.q).split(" ").every(q=>normalize(places[a.place].name+" "+a.address+" "+a.caption).includes(q))
);
const addressLabel=a=>places[a.place].name+" · "+a.address;
const H=[
 ["karluk","804","Евфимия Иванова Борисова","karluk-borisov-household804-1903"],["karluk","818","Георгий Петров Беляев","karluk-geo-household818-1903"],["karluk","819","Илья Петров Беляев","karluk-belyaev-confession-1903"],["karluk","820","Степан Иванов Беляев","karluk-belyaev-household-820-1903"],
 ["kuda","24","Борис Павлов Парфёнов","kuda-parfenov-boris-pavlov-house24-1903"],["kuda","167–168","Василий Григорьев Парфентьев; Анисия Григорьева Парфёнова","kuda-parfen-parfent-house167-168-1903"],["kuda","173","Иван Михайлов Парфёнов","kuda-parfenov-house173-1903"],["kuda","175","Анна Кириллова Парфёнова","parfenov-anna-kirillova-d175-1903"],["kuda","222","Николай Гавриилов Парфентьев","parfentyev-nikolai-household222-1903"],["kuda","245","Афанасий Симеонов Хлызов","kuda-khlyzov-house245-1903"],
 ["khom","379","Михаил Фёдоров Боянов","boyanov-household-1903-379"],["khom","472","Михаил Павлов Латышев","research-cross-latyshev-mikhail-pavlov-household472-1903"],["khom","486","Иустина Васильева Латышева и сын Иван","khomutovo-latyshev-house486-1903"],["khom","496","Сергей Павлов Латышев","latyshev-household-1903-496"],["khom","497","Иван Александров Латышев и Васса","khomutovo-latyshev-house497-1903"],["khom","498","Николай Павлов Латышев","latyshev-nikolai-household498-1903"],
 ["lush","118","Семья Якова и Степаниды Литвиновых","lushnikovo-original-1867-156","1867"],["lush","132","Семья Акилины Архиповны Литвиновой","lushnikovo-1867-akilina-verified-crop","1867"],["lush","137","Ананий Михайлович и Вера Фёдоровна Литвиновы","lushnikovo-original-1867-159","1867"],["lush","139","Мелентий и Евгения Оксеновы","lushnikovo-original-1867-159","1867"],["lush","140","Елеазар Никифорович Оксенов","lushnikovo-original-1867-159","1867"],["lush","151","Дарья Сергеева Литвинова","lushnikovo-original-1867-161","1867"]
];
let escapeHandler=null,root,model,leaf,tiles,pins,rows=[],selected=new Map(),allYards=new Map(),activeYards=new Map(),allFamilies=new Map(),activeFamilies=new Map(),observer,err=0,ok=0,timeout=0;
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
const allSlots=id=>[...(allYards.get(id)||[]),...(allFamilies.get(id)||[])];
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
 unmount();model=ctx;root=container;
 rows=ix.build(ctx.data,ctx.confirmed,ctx.candidates);allYards=yardGroups(rows,H);allFamilies=familyGroups(rows);
 root.innerHTML='<section class="geo-view" aria-labelledby="geo-title"><header class="geo-head"><div class="geo-kicker"><span></span> Семейный атлас</div><h2 id="geo-title">Карта семьи</h2><p>Выберите место, чтобы увидеть, кто с ним связан и на чём основана запись.</p></header><div class="geo-actions"><button type="button" class="geo-mobile-action" data-geo-filters aria-expanded="false">Фильтры</button><button type="button" class="geo-mobile-action" data-geo-list aria-expanded="false">Список мест</button><button type="button" data-geo-yards title="Схема: расположение дворов и семей условное" aria-pressed="'+si.yards+'">'+(si.yards?"Дворы и семьи":"Населённые пункты")+'</button><button type="button" data-geo-screen aria-pressed="false">На весь экран</button></div>'+
 '<div class="geo-filters"><label class="geo-search"><span>Поиск</span><input id="geo-q" type="search" autocomplete="off" placeholder="Имя, деревня или номер двора" value="'+E(si.q)+'"></label>'+
 '<label><span>Линия родства</span><select id="geo-line">'+options({paternal:"По отцу",maternal:"По матери",unknown:"Линия не установлена",self:"Поколение Кирилла"},si.line,"Все линии")+'</select></label>'+
 '<label><span>Кого показать</span><select id="geo-type">'+options(scope,si.type,"Все записи")+'</select></label><button type="button" class="geo-clear" data-geo-clear>Сбросить</button></div>'+
 '<div class="geo-summary" aria-live="polite"></div><div class="geo-layout"><div class="geo-visual"><div class="geo-mapbox"><div id="geo-canvas" aria-label="Географическая карта семейного архива"></div><button type="button" class="geo-fit" data-geo-fit aria-label="Показать все отфильтрованные места">Все точки</button><div class="geo-yard-warning" hidden role="status">Условные точки вдоль застройки · сторона села и адрес двора не установлены</div></div>'+
 '<div class="geo-map-foot"><span><i class="geo-key"></i> Запись или рассказ</span><span><i class="geo-key guess"></i> Предположение</span><span><i class="geo-address-key"></i> Семейный адрес</span><span class="geo-yard-key" hidden><i></i> Архивный двор (схема)</span><span class="geo-family-key" hidden><i></i> Семейная группа (схема)</span><label><input id="geo-tile" type="checkbox" '+(si.street?'checked':'')+'> Уличная карта</label></div><p class="geo-notice" role="status"></p></div>'+
 '<aside class="geo-side" aria-label="Места и люди"></aside></div><details class="geo-method"><summary>Как читать карту</summary><p>Точка населённого пункта указывает его общий центр. Условные карточки семей распределены вдоль застройки как схема; историческая сторона села для каждого двора и фактический адрес не установлены. Номер двора в росписи обозначает историческое хозяйство: мы не приравниваем его к современному адресу. В режиме «Дворы и семьи» номерные хозяйства и группы людей с установленными семейными связями разделены условно вокруг центра села. Группа без номера двора означает родственные записи в одном населённом пункте, а не совместное проживание. Положение, направление и расстояния между этими точками не установлены; они не обозначают улицы или дома. Семейные адреса показаны отдельными метками. Точка дома взята из OpenStreetMap. Если найдено только название улицы, карта подписывает точку как ориентир.</p><p>Родство и место оцениваются отдельно: документ может точно называть деревню человека, чья связь с семьёй ещё не доказана. Записи без проверенных координат остаются в списке. Имена и запросы обрабатываются на этой странице.</p></details></section>';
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
  const c=$("#geo-canvas");
  if(si.center)leaf.setView(si.center,si.zoom,{animate:false});else leaf.setView([53.4,94.5],4);
  if(si.street)setTiles(true);
  if(window.ResizeObserver){observer=new ResizeObserver(()=>{if(leaf){leaf.invalidateSize({pan:false});drawPins();}});observer.observe(c);}
 }
 $("#geo-line").onchange=e=>{si.line=e.target.value;changed();};$("#geo-type").onchange=e=>{si.type=e.target.value;changed();};
 $("#geo-q").oninput=e=>{si.q=e.target.value;clearTimeout(timeout);timeout=setTimeout(changed,130);};
 $("#geo-tile").onchange=e=>{si.street=e.target.checked;setTiles(si.street);};
 root.querySelector(".geo-view").onclick=e=>{const b=e.target.closest("button");if(!b)return;
  if(b.hasAttribute("data-geo-clear")){Object.assign(si,{line:"all",type:"all",q:"",place:null});$("#geo-q").value="";$("#geo-line").value="all";$("#geo-type").value="all";changed();}
  if(b.hasAttribute("data-geo-filters")){const on=$(".geo-view").classList.toggle("geo-filters-open");b.setAttribute("aria-expanded",String(on));requestAnimationFrame(()=>leaf?.invalidateSize({pan:false}));}
  if(b.hasAttribute("data-geo-list")){const on=$(".geo-view").classList.toggle("geo-panel-open");b.setAttribute("aria-expanded",String(on));}
  if(b.hasAttribute("data-geo-screen")){const on=$(".geo-view").classList.toggle("geo-full");b.setAttribute("aria-pressed",String(on));b.textContent=on?"Выйти из полного экрана":"На весь экран";requestAnimationFrame(()=>leaf?.invalidateSize({pan:false}));}
  if(b.hasAttribute("data-geo-fit"))fit();
  if(b.hasAttribute("data-geo-address")){const address=visibleAddresses().find(a=>a.id===b.dataset.geoAddress);if(address&&leaf){leaf.setView(latLng(address),17,{animate:false});drawPins();addressMarkers.get(address.id)?.openPopup();}}
  if(b.hasAttribute("data-geo-yards")){si.yards=!si.yards;si.yard=null;si.page=40;b.setAttribute("aria-pressed",String(si.yards));b.textContent=si.yards?"Дворы и семьи":"Населённые пункты";const g=places[si.place];if(si.yards&&leaf&&g&&known(g)&&activeSlots(g.id).length)leaf.setView(latLng(g),Math.max(leaf.getZoom(),15),{animate:false});drawPins();panel();}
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
function notice(){if(!root)return;const t=$(".geo-notice");t.textContent=!leaf?"Карта недоступна. Все места, дворы и карточки открываются через список.":si.street&&err&&!ok?"Не удалось загрузить уличную подложку. Точки, схема рек и список работают без неё.":si.street?"Для масштаба используйте + / −, два пальца или колёсико мыши.":"Схема мест без уличных тайлов. Можно включить уличную карту."; }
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
 drawPins();panel();
}
const addressMarkers=new Map();
function fit(){if(!leaf)return;const pts=[...selected.keys()].map(k=>places[k]).filter(known).map(latLng).concat(visibleAddresses().map(latLng));if(!pts.length)return;if(pts.length===1){leaf.setView(pts[0],si.yards?15:11,{animate:false});return;}leaf.fitBounds(pts,{padding:[38,42],maxZoom:12,animate:false});drawPins();}
function drawPins(){
 if(!root)return;const warning=$(".geo-yard-warning"),key=$(".geo-yard-key");warning.hidden=!si.yards;key.hidden=!si.yards;$(".geo-family-key").hidden=!si.yards;
 if(!leaf||!pins)return;pins.clearLayers();addressMarkers.clear();const groups=[];
 for(const a of visibleAddresses()){
  const label=addressLabel(a),marker=L.marker(latLng(a),{icon:L.divIcon({className:"geo-address-root",iconSize:[26,26],iconAnchor:[13,13],html:'<span class="geo-address-pin '+(a.streetOnly?"street-only":"")+'">⌂</span>'}),title:label,alt:label,riseOnHover:true,zIndexOffset:200}).addTo(pins);
  marker.bindTooltip(E(label));
  marker.bindPopup('<strong>'+E(a.caption)+'</strong><p>'+E(label)+'</p><p>'+E(addressPrecision(a))+'</p>'+ext("https://www.openstreetmap.org/way/"+a.osm,"OpenStreetMap"));
  addressMarkers.set(a.id,marker);
 }
 const spread=si.yards&&leaf.getZoom()>=15;
 if(si.yards)warning.textContent=spread?"Условные точки вдоль застройки · сторона села и адрес двора не установлены":"Выберите село, чтобы раскрыть дворы и семейные группы (не адреса)";
 for(const [id,rr] of selected){
  const g=places[id];if(!known(g))continue;if(spread&&activeSlots(id).length){drawYards(id,activeSlots(id));continue;}const xy=leaf.latLngToLayerPoint(latLng(g));let bin=groups.find(b=>Math.hypot(b.x-xy.x,b.y-xy.y)<42);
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
}
// Schematic blocks are stable geographic display positions, NOT inferred home locations.
// Kuda follows the inhabited west/north/south bands visible on the street map, not a radial ring.
// Other settlements use staggered elongated lanes; without a historical parcel plan the exact
// street, side of settlement and historical position of each household remain unknown.
const schematicBands={
 kuda:[[-137,-175],[-48,-175],[43,-150],[-180,-108],[-90,-108],[-4,-90],[-176,-33],[-88,-33],[86,-35],[-177,48],[-87,52],[8,81],[97,128]],
 karluk:[[-135,-108],[-48,-87],[39,-65],[126,-43],[-140,-28],[-50,-7],[39,13],[127,36],[-140,54],[-50,76],[40,96],[128,118]],
 khom:[[-155,-122],[-65,-122],[26,-122],[116,-122],[-155,-54],[-65,-54],[115,-54],[-156,35],[-65,35],[25,81],[116,81],[-65,148],[25,148]]
};
function drawYards(id,houses){const g=places[id],center=L.latLng(...latLng(g)),layout=allSlots(id);
 const grouped=new Set(houses.flatMap(h=>h.records.map(r=>r.person))),unknown=(selected.get(id)||[]).filter(r=>!grouped.has(r.person));
 const baseZoom=15,origin=leaf.project(center,baseZoom),preset=schematicBands[id]||[];
 const slotPoint=slot=>{let d=preset[slot];if(!d){const n=slot-preset.length,col=n%3,row=Math.floor(n/3),x=(col-1)*88+(row%2?34:-12),y=-(Math.floor(Math.max(0,layout.length-preset.length-1)/3)/2)*66+row*66;d=[x,y+(preset.length?200:0)];if(Math.abs(d[0])<40&&Math.abs(d[1])<40)d[1]+=60;}return leaf.unproject(origin.add(L.point(...d)),baseZoom);};
 // Documented historical landmark, independent from family residences. Only used as a village orientation point.
 if(id==="kuda"){
  const temple=L.marker([52.44325,104.40013],{icon:L.divIcon({className:"geo-landmark-root",iconSize:[32,32],iconAnchor:[16,16],html:'<span class="geo-landmark">✛</span>'}),title:"Троицкая церковь · исторический ориентир",alt:"Троицкая церковь · не дом семьи"}).addTo(pins);
  temple.getElement()?.setAttribute("aria-label","Троицкая церковь, исторический ориентир, не дом семьи");temple.bindPopup('<strong>Троицкая церковь</strong><p>Каменная церковь 1815–1834 годов на улице Ленина. Ориентир исторического ядра, а не место жительства конкретной семьи.</p>'+ext('https://sobory.ru/article/?object=20325','История и координаты'));
 }
 if(id==="lush"){
  const temple=L.marker([54.012288,83.509379],{icon:L.divIcon({className:"geo-landmark-root",iconSize:[32,32],iconAnchor:[16,16],html:'<span class="geo-landmark">✛</span>'}),title:"Никольская церковь · исторический ориентир",alt:"Никольская церковь · не дом семьи"}).addTo(pins);
  temple.getElement()?.setAttribute("aria-label","Никольская церковь, исторический ориентир, не дом семьи");temple.bindPopup('<strong>Никольская церковь</strong><p>Исторический ориентир Лушникова (около 1900 года). Это не дом семьи и не доказательство проживания рядом.</p>'+ext('https://sobory.ru/article/?object=65061','Источник местоположения'));
 }
 const centerMark=L.marker(center,{icon:L.divIcon({className:"geo-marker-root",iconSize:[38,38],iconAnchor:[19,19],html:'<span class="geo-marker multi '+(si.place===id&&!si.yard?'active':'')+'">'+(unknown.length||'•')+'</span>'}),title:g.name,alt:g.name+': населённый пункт и записи без номера двора',riseOnHover:true}).addTo(pins);
 centerMark.getElement()?.setAttribute("aria-label",g.name+' · населённый пункт');centerMark.bindTooltip(E(g.name)+" · центр населённого пункта; "+unknown.length+" отдельных записей без номера двора и семейной группы",{direction:"top"});centerMark.on("click",()=>selectPlace(id,false,true));
 for(const h of houses){const slot=Math.max(0,layout.findIndex(a=>a.key===h.key)),at=slotPoint(slot);
  const label=h.family?g.name+" · семейная группа "+h.number+" · условно, район не установлен":g.name+" · двор №"+h.no+" · "+h.year+" · положение условное, не адрес",active=si.place===id&&si.yard===h.key,marker=L.marker(at,{icon:L.divIcon({className:"geo-yard-root",iconSize:[76,48],iconAnchor:[38,24],html:'<span class="geo-yard-marker '+(h.family?'geo-family-marker ':'')+(active?'active':'')+'"><b>'+E(h.family?"Сем. "+h.number:"№ "+h.no)+'</b><small>'+E(h.family?groupPeople(h.records).length+" чел.":h.year)+'</small></span>'}),title:label,alt:label,riseOnHover:true}).addTo(pins);
  marker.getElement()?.setAttribute("aria-label",label);const caption=h.family?familyTitle(h):yardCaption(h);marker.bindTooltip(E(label)+(caption?'<br>'+E(caption):''),{direction:"top",offset:[0,-23],className:"geo-yard-tooltip"});marker.on("click",()=>{si.place=id;selectYard(h.key,true);});
 }
}
function showPanel(focus){if(focus&&window.matchMedia("(max-width:760px)").matches){$(".geo-view").classList.add("geo-panel-open");$("[data-geo-list]").setAttribute("aria-expanded","true");}drawPins();panel();if(focus){const h=$(".geo-side h3");h?.focus({preventScroll:true});if(!$(".geo-full")&&window.matchMedia("(max-width:760px)").matches)h?.scrollIntoView({block:"start"});}}
function selectYard(key,focus){if(!activeSlots(si.place).some(h=>h.key===key))return;si.yard=key;si.page=40;if(!si.yards){si.yards=true;$("[data-geo-yards]").setAttribute("aria-pressed","true");$("[data-geo-yards]").textContent="Дворы и семьи";}const g=places[si.place];if(leaf&&known(g)&&leaf.getZoom()<15)leaf.setView(latLng(g),15,{animate:false});showPanel(focus);}
function selectPlace(id,pan,focus){if(!selected.has(id))return;si.place=id;si.yard=null;si.page=40;const g=places[id];if(pan&&leaf&&known(g)){leaf.setView(latLng(g),Math.max(leaf.getZoom(),si.yards&&activeSlots(id).length?15:11),{animate:false});}showPanel(focus);}
function addressList(place){
 const matches=visibleAddresses().filter(a=>!place||a.place===place);
 return matches.length?'<div class="geo-households"><strong>Семейные адреса</strong>'+matches.map(a=>'<button type="button" class="geo-place" data-geo-address="'+E(a.id)+'"><span><strong>'+E(addressLabel(a))+'</strong><small>'+E(a.caption+" · "+addressPrecision(a))+'</small></span><i aria-hidden="true">›</i></button>').join("")+'</div>':"";
}
function panel(){
 const aside=$(".geo-side"),sort=(a,b)=>a.localeCompare(b,"ru",{numeric:true});
 if(!si.place){const ordered=[...selected.keys()].map(id=>places[id]).sort((a,b)=>sort(a.name,b.name));aside.innerHTML='<div class="geo-aside-head"><small>Указатель</small><h3 tabindex="-1">Места на карте</h3></div><div class="geo-side-scroller">'+addressList()+ (ordered.length?ordered.map(g=>'<button type="button" class="geo-place" data-geo-place="'+g.id+'"><span><strong>'+E(g.name)+'</strong><small>'+E(g.region)+(known(g)?"":" · без координат")+'</small></span><b>'+new Set(selected.get(g.id).map(r=>r.person)).size+'</b><i aria-hidden="true">›</i></button>').join(""):'<p class="geo-empty">Ничего не найдено. Попробуйте другую фамилию или сбросьте фильтры.</p>')+'</div>';return;}
 const g=places[si.place],rr=selected.get(g.id)||[],q=normalize(si.q).split(" ").filter(Boolean),houses=activeYards.get(g.id)||[],families=activeFamilies.get(g.id)||[],yard=activeSlots(g.id).find(h=>h.key===si.yard);
 const records=[...(yard?yard.records:rr)].sort((a,b)=>(parseInt(a.house)||9999)-(parseInt(b.house)||9999)||sort(model.people.get(a.person).name,model.people.get(b.person).name));
 const savedhouses=H.filter(h=>h[0]===g.id&&si.line==="all"&&["all","archive"].includes(si.type)&&matchHead(h,q)&&model.sources.has(h[3]));
 const hRows=savedhouses.map(([,no,name,src,year="1903"])=>'<li><b>№ '+E(no)+'<small>'+E(year)+'</small></b><span>'+E(name)+'<small>'+ref(src)+'</small></span></li>').join("");
 const yardList=houses.map(h=>'<button class="geo-yard-item" type="button" data-geo-yard="'+E(h.key)+'"><b>№ '+E(h.no)+'<small>'+E(h.year)+'</small></b><span>'+E(yardCaption(h)||"Документальное хозяйство")+'<small>'+count(yardPeople(h).length,"человек","человека","человек")+'</small></span><i aria-hidden="true">›</i></button>').join("");
 const familyList=families.map(h=>'<button class="geo-yard-item geo-family-item" type="button" data-geo-yard="'+E(h.key)+'"><b>Сем. '+h.number+'<small>Без № двора</small></b><span>'+E(familyTitle(h))+'<small>'+count(groupPeople(h.records).length,"человек","человека","человек")+'</small></span><i aria-hidden="true">›</i></button>').join("");
 const peopleRows=records.slice(0,si.page).map(r=>{const p=model.people.get(r.person),y=[p.birth,p.death].filter(Boolean).join(" — "),doc=ref(r.source);return '<article class="geo-record"><span class="geo-kind '+r.kind+'">'+E(kinds[r.kind])+'</span>'+ (r.house?'<span class="geo-house-number">Двор № '+E(r.house)+'</span>':"")+'<button type="button" data-person="'+E(p.id)+'">'+E(p.name)+'</button>'+(y?'<small>'+E(y)+'</small>':"")+'<p>'+E(r.note)+'</p><small>'+E(scope[r.section])+(doc?" · "+doc:"")+'</small></article>';}).join("");
 if(yard?.family){aside.innerHTML='<div class="geo-aside-head"><button type="button" data-geo-back-yard>‹ '+E(g.name)+' · все группы</button><h3 tabindex="-1">Семейная группа '+yard.number+'</h3><span>'+E(g.name)+' · '+E(familyTitle(yard))+'</span></div><div class="geo-side-scroller"><div class="geo-site-note geo-family-detail"><strong>Условная группа · не адрес</strong><p>Объединены записи людей с подтверждёнными семейными связями и указанным населённым пунктом. Это не доказательство одного дома, одной улицы или одновременного проживания. Номер двора неизвестен.</p></div>'+peopleRows+(records.length>si.page?'<button type="button" class="geo-more" data-geo-more>Показать ещё '+Math.min(40,records.length-si.page)+'</button>':'')+'</div>';return;}
 if(yard){aside.innerHTML='<div class="geo-aside-head"><button type="button" data-geo-back-yard>‹ '+E(g.name)+' · все дворы</button><h3 tabindex="-1">Двор № '+E(yard.no)+'</h3><span>'+E(g.name)+' · '+E(yard.year)+' год</span></div><div class="geo-side-scroller"><div class="geo-site-note geo-yard-detail"><strong>Условная точка · не фактический адрес</strong><p>Номер хозяйства из росписи; положение на улице и расстояния до других дворов не известны.'+(yard.no.includes("–")?' Диапазон номеров в источнике не разделён на отдельные дворы.':'')+'</p>'+(yard.saved.length?'<p>'+E(yard.saved.join("; "))+'</p>':'')+'<ul>'+[...yard.sources].map(src=>'<li>'+ref(src)+'</li>').join("")+'</ul></div>'+(peopleRows||'<p class="geo-empty">Запись о хозяйстве есть; отдельные карточки жильцов здесь ещё не заведены.</p>')+(records.length>si.page?'<button type="button" class="geo-more" data-geo-more>Показать ещё '+Math.min(40,records.length-si.page)+'</button>':'')+'</div>';return;}
 aside.innerHTML='<div class="geo-aside-head"><button type="button" data-geo-back>‹ Все места</button><h3 tabindex="-1">'+E(g.name)+'</h3><span>'+E(g.region)+'</span></div><div class="geo-side-scroller"><div class="geo-site-note">'+(known(g)?"Примерная точка населённого пункта.":"Координаты не установлены: точка не поставлена.")+" "+ext(g.url,"Географический источник")+(["karluk","kuda","khom","urik"].includes(g.id)?'<small>'+ext("https://etomesto.com/map-irkutsk_2versty-1916/","Историческая карта 1916 года")+' · дороги и заимки, не номера дворов.</small>':"") +(["khogot","shith","khand"].includes(g.id)?'<small>'+ext("https://maps.vlasenko.net/smtm100/n-48-104.jpg","Топографическая карта 1982 года")+' · дороги и контуры застройки, не адреса.</small>':"") + (g.id==="karluk"?'<small>'+ext("https://irkraion.ru/images/2025/6._%D0%98%D1%8E%D0%BD%D1%8C_2025_/%D0%9F%D0%BE%D0%B4%D0%B4%D0%B5%D1%80%D0%B6%D0%BA%D0%B0_%D0%B1%D0%B8%D0%B7%D0%BD%D0%B5%D1%81%D0%B0/%D0%9A%D0%B0%D1%80%D0%BB%D1%83%D0%BA_-_%D0%B4%D0%B5%D1%80%D0%B5%D0%B2%D0%BD%D1%8F_%D1%81_%D0%B1%D0%BE%D0%B3%D0%B0%D1%82%D0%BE%D0%B9_%D0%B8%D1%81%D1%82%D0%BE%D1%80%D0%B8%D0%B5%D0%B9.pdf#page=18","История Карлука, с. 17")+' · первоначальная улица, ныне Чапаева (Нижняя); положение конкретных дворов не установлено.</small>':"")+(g.id==="talm"?'<small>'+ext("https://altarchives.ru/inventory/465228119","Архивный план Тальменки 1930-х")+' · не оцифрован, адреса дворов неизвестны.</small>':"")+(g.id==="khom"?'<small>'+ext("https://xn--80afqy.xn--p1ai/resources/funds/%D0%A4.%20171/%D1%84%D0%BE%D0%BD%D0%B4%20171%20%D0%BE%D0%BF%D0%B8%D1%81%D1%8C%205.pdf","ГАИО 171/5/191: земельное устройство 1903")+' · опись; оригинальные планы пока не читались.</small>':"")+(g.id==="kuda"?'<small>'+ext("https://xn--80afqy.xn--p1ai/resources/funds/%D0%A4.%20172/%D1%84%D0%BE%D0%BD%D0%B4%20172%20%D0%BE%D0%BF%D0%B8%D1%81%D1%8C%201.pdf#page=24","ГАИО 172/1/232: поземельное устройство 1903")+' · опись; оригинальные планы пока не читались.</small>':"")+(["khogot","shith","khand","ung"].includes(g.id)?'<small>'+ext("https://geoportal.rgo.ru/record/9664","Карта Хоготского ведомства, 1914 (РГО)")+' · улусы и земельные участки, не адреса домов.</small>':"")+(g.aliases.length?'<small>Варианты: '+E(g.aliases.join(", "))+'</small>':"")+'</div>'+
 addressList(g.id)+(houses.length?'<details class="geo-households" '+(si.yards?"open":"")+'><summary>Архивные дворы · '+houses.length+'</summary><p>Откройте хозяйство. Номера из документа, условные точки на карте — не адреса.</p>'+yardList+'</details>':"")+(hRows&&!houses.length?'<div class="geo-households"><ul>'+hRows+'</ul></div>':"")+
 (families.length?'<details class="geo-households geo-family-groups" '+(si.yards?"open":"")+'><summary>Семейные группы без номера двора · '+families.length+'</summary><p>Схема по установленному родству, не общие дома и не фактические адреса.</p>'+familyList+'</details>':"")+
 peopleRows+(records.length>si.page?'<button type="button" class="geo-more" data-geo-more>Показать ещё '+Math.min(40,records.length-si.page)+'</button>':"")+'</div>';
}
window.FamilyAtlas={mount,unmount};
})();