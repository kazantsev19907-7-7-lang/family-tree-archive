/* Family atlas view — static data; the tile server receives map tile coordinates, never names. */
(()=>{"use strict";
const ix=window.FamilyGeoIndex, normalize=ix.normalize, places=ix.places;
const E=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const si={line:"all",type:"all",q:"",place:null,street:true,center:null,zoom:null,page:40};
const scope={main:"Основная семья",candidate:"Кандидатные связи",archive:"Архивные семьи"},kinds={family:"Семейное свидетельство",archive:"Архивная запись",guess:"Версия · не подтверждена"};
const H=[
 ["karluk","804","Евфимия Иванова Борисова","karluk-borisov-household804-1903"],["karluk","818","Георгий Петров Беляев","karluk-geo-household818-1903"],["karluk","819","Илья Петров Беляев","karluk-belyaev-confession-1903"],["karluk","820","Степан Иванов Беляев","karluk-belyaev-household-820-1903"],
 ["kuda","24","Борис Павлов Парфёнов","kuda-parfenov-boris-pavlov-house24-1903"],["kuda","167–168","Василий Григорьев Парфентьев; Анисия Григорьева Парфёнова","kuda-parfen-parfent-house167-168-1903"],["kuda","173","Иван Михайлов Парфёнов","kuda-parfenov-house173-1903"],["kuda","175","Анна Кириллова Парфёнова","parfenov-anna-kirillova-d175-1903"],["kuda","222","Николай Гавриилов Парфентьев","parfentyev-nikolai-household222-1903"],["kuda","245","Афанасий Симеонов Хлызов","kuda-khlyzov-house245-1903"],
 ["khom","379","Михаил Фёдоров Боянов","boyanov-household-1903-379"],["khom","472","Михаил Павлов Латышев","research-cross-latyshev-mikhail-pavlov-household472-1903"],["khom","486","Иустина Васильева Латышева и сын Иван","khomutovo-latyshev-house486-1903"],["khom","496","Сергей Павлов Латышев","latyshev-household-1903-496"],["khom","497","Иван Александров Латышев и Васса","khomutovo-latyshev-house497-1903"],["khom","498","Николай Павлов Латышев","latyshev-nikolai-household498-1903"]
];
let escapeHandler=null,root,model,leaf,tiles,pins,rows=[],selected=new Map(),observer,err=0,ok=0,timeout=0;
const $=q=>root.querySelector(q), plural=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?b:c;
const count=(n,a,b,c)=>n+" "+plural(n,a,b,c);
const latLng=g=>[g.lat,g.lon], known=g=>Number.isFinite(g.lat)&&Number.isFinite(g.lon);
const ext=(u,label)=>{try{return /^https?:$/.test(new URL(u).protocol)?'<a href="'+E(u)+'" target="_blank" rel="noopener noreferrer">'+E(label)+'</a>':""}catch{return "";}};
function ref(id){const e=model.sources.get(id);if(!e)return "";return ext(e.url,e.title)||E(e.title);}
function options(set,initial,any){return Object.entries({all:any,...set}).map(([v,n])=>'<option value="'+v+'"'+(v===initial?' selected':'')+'>'+E(n)+'</option>').join("");}
function unmount(){if(escapeHandler){document.removeEventListener("keydown",escapeHandler);escapeHandler=null;}
 if(leaf){si.center=leaf.getCenter();si.zoom=leaf.getZoom();leaf.remove();leaf=null;tiles=null;pins=null;}
 observer?.disconnect();observer=null;clearTimeout(timeout);root=null;
}
function mount(container,ctx){
 unmount();model=ctx;root=container;
 rows=ix.build(ctx.data,ctx.confirmed,ctx.candidates);
 root.innerHTML='<section class="geo-view" aria-labelledby="geo-title"><header class="geo-head"><div class="geo-kicker"><span></span> Семейный атлас</div><h2 id="geo-title">Карта семьи</h2><p>Выберите место, чтобы увидеть, кто с ним связан и на чём основана запись.</p></header><div class="geo-actions"><button type="button" class="geo-mobile-action" data-geo-filters aria-expanded="false">Фильтры</button><button type="button" class="geo-mobile-action" data-geo-list aria-expanded="false">Список мест</button><button type="button" data-geo-screen aria-pressed="false">На весь экран</button></div>'+
 '<div class="geo-filters"><label class="geo-search"><span>Поиск</span><input id="geo-q" type="search" autocomplete="off" placeholder="Имя, деревня или номер двора" value="'+E(si.q)+'"></label>'+
 '<label><span>Линия родства</span><select id="geo-line">'+options({paternal:"По отцу",maternal:"По матери",unknown:"Линия не установлена",self:"Поколение Кирилла"},si.line,"Все линии")+'</select></label>'+
 '<label><span>Кого показать</span><select id="geo-type">'+options(scope,si.type,"Все записи")+'</select></label><button type="button" class="geo-clear" data-geo-clear>Сбросить</button></div>'+
 '<div class="geo-summary" aria-live="polite"></div><div class="geo-layout"><div class="geo-visual"><div class="geo-mapbox"><div id="geo-canvas" aria-label="Географическая карта семейного архива"></div><button type="button" class="geo-fit" data-geo-fit aria-label="Показать все отфильтрованные места">Все точки</button></div>'+
 '<div class="geo-map-foot"><span><i class="geo-key"></i> Запись или рассказ</span><span><i class="geo-key guess"></i> Предположение</span><label><input id="geo-tile" type="checkbox" '+(si.street?'checked':'')+'> Уличная карта</label></div><p class="geo-notice" role="status"></p></div>'+
 '<aside class="geo-side" aria-label="Места и люди"></aside></div><details class="geo-method"><summary>Как читать карту</summary><p>Точка указывает центр населённого пункта, а не место дома. Номер двора в росписи обозначает историческое хозяйство: мы не приравниваем его к современному адресу. Улицы и дома без подтверждённых координат не отмечены; точные адреса ныне живущих не показываются.</p><p>Родство и место оцениваются отдельно: документ может точно называть деревню человека, чья связь с семьёй ещё не доказана. Записи без проверенных координат остаются в списке. Имена и запросы обрабатываются на этой странице.</p></details></section>';
 if(window.L){
  leaf=L.map($("#geo-canvas"),{minZoom:3,maxZoom:18,zoomControl:true,scrollWheelZoom:false,attributionControl:true,preferCanvas:true});
  leaf.attributionControl.setPrefix(false);leaf.zoomControl.zoomInButton?.setAttribute("aria-label","Приблизить");
  const zin=$("#geo-canvas .leaflet-control-zoom-in"),zout=$("#geo-canvas .leaflet-control-zoom-out");if(zin){zin.title="Приблизить";zin.setAttribute("aria-label",zin.title);}if(zout){zout.title="Отдалить";zout.setAttribute("aria-label",zout.title);}
  leaf.createPane("geoland");leaf.getPane("geoland").style.zIndex="190";
  if(window.FamilyGeoLand?.length){const renderer=L.canvas({pane:"geoland",padding:.4});
   for(const [kind,pts] of window.FamilyGeoLand){const shape=kind==="lake"?L.polygon:L.polyline;shape(pts,{renderer,interactive:false,stroke:true,color:kind==="border"?"#a58a69":"#8bb6bb",weight:kind==="border"?1:1.55,dashArray:kind==="border"?"4 3":null,opacity:.85,fill:kind==="lake",fillOpacity:.42,smoothFactor:1.4}).addTo(leaf);}
   leaf.attributionControl.addAttribution('<a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth</a>');}
  pins=L.layerGroup().addTo(leaf);
  L.control.scale({position:"bottomleft",metric:true,imperial:false}).addTo(leaf); 
  leaf.on("zoomend moveend",drawPins);
  const c=$("#geo-canvas");c.addEventListener("wheel",e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();if(e.deltaY)leaf?.setZoomAround(leaf.mouseEventToContainerPoint(e),leaf.getZoom()+(e.deltaY<0?1:-1));}},{passive:false});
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
  if(b.hasAttribute("data-geo-place"))selectPlace(b.dataset.geoPlace,true,true);
  if(b.hasAttribute("data-geo-back")){si.place=null;panel();$(".geo-side h3")?.focus({preventScroll:true});}
  if(b.hasAttribute("data-geo-more")){si.page+=40;const c=$(".geo-side-scroller"),y=c?.scrollTop||0;panel();const d=$(".geo-side-scroller");if(d)d.scrollTop=y;}
 };
 escapeHandler=e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")&&$(".geo-full"))$("[data-geo-screen]")?.click();};document.addEventListener("keydown",escapeHandler);
 filter();if(!si.center)fit();notice();
}
function changed(){if(!root)return;si.place=null;si.page=40;filter();fit();}
function setTiles(want){if(!leaf)return;if(tiles){leaf.removeLayer(tiles);tiles=null;}ok=0;err=0;
 if(want){tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,referrerPolicy:"strict-origin-when-cross-origin",attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'});
  tiles.on("tileerror",()=>{err++;notice();});tiles.on("tileload",()=>{ok++;if(ok===1)notice();});tiles.addTo(leaf);
 }notice();
}
function notice(){if(!root)return;const t=$(".geo-notice");t.textContent=!leaf?"Карта недоступна. Все места, дворы и карточки открываются через список.":si.street&&err&&!ok?"Не удалось загрузить уличную подложку. Точки, схема рек и список работают без неё.":si.street?"Для масштаба используйте + / −, два пальца или Ctrl + прокрутку.":"Схема мест без уличных тайлов. Можно включить уличную карту."; }
function filter(){
 selected=new Map();const q=normalize(si.q),tokens=q.split(" ").filter(Boolean);
 for(const r of rows){
  if(si.line!=="all"&&r.line!==si.line||si.type!=="all"&&r.section!==si.type)continue;
  const g=places[r.place],p=model.people.get(r.person);if(!p)continue;
  const search=normalize([g.name,g.region,...g.aliases,p.name,...(Array.isArray(p.aliases)?p.aliases:[]),r.house?"двор "+r.house:"",p.birth,p.death].join(" "));
  if(!tokens.every(s=>search.includes(s)))continue;
  if(!selected.has(g.id))selected.set(g.id,[]);selected.get(g.id).push(r);
 }
 // Also allow finding documented household heads without making invented person cards.
 if(["all","archive"].includes(si.type)&&si.line==="all")for(const [id,no,head] of H){
  const g=places[id];if(tokens.every(s=>normalize([g.name,g.region,head,"двор",no,...g.aliases].join(" ")).includes(s))&&!selected.has(id))selected.set(id,[]);
 }
 if(si.place&&!selected.has(si.place))si.place=null;
 const flat=[...selected.values()].flat(),unique=new Set(flat.map(r=>r.person)),unplaced=[...selected.keys()].filter(k=>!known(places[k])).length;
 $(".geo-summary").textContent=count(selected.size,"место","места","мест")+" · "+count(unique.size,"человек","человека","человек")+(unplaced?" · без координат: "+unplaced:"");
 drawPins();panel();
}
function fit(){if(!leaf)return;const pts=[...selected.keys()].map(k=>places[k]).filter(known).map(latLng);if(!pts.length)return;if(pts.length===1){leaf.setView(pts[0],11,{animate:false});return;}leaf.fitBounds(pts,{padding:[38,42],maxZoom:12,animate:false});drawPins();}
function drawPins(){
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
  marker.on("click",()=>{if(many){leaf.fitBounds(gs.map(latLng),{padding:[50,50],maxZoom:15,animate:false});}else selectPlace(ids[0],false,true);});
 }
}
function selectPlace(id,pan,focus){if(!selected.has(id))return;si.place=id;si.page=40;const g=places[id];if(pan&&leaf&&known(g)){leaf.setView(latLng(g),Math.max(leaf.getZoom(),11),{animate:false});}if(window.matchMedia("(max-width:760px)").matches){$(".geo-view").classList.add("geo-panel-open");$("[data-geo-list]").setAttribute("aria-expanded","true");}drawPins();panel();if(focus){const h=$(".geo-side h3");h?.focus({preventScroll:true});if(!$(".geo-full")&&window.matchMedia("(max-width:760px)").matches)h?.scrollIntoView({block:"start"});}}
function panel(){
 const aside=$(".geo-side"),sort=(a,b)=>a.localeCompare(b,"ru",{numeric:true});
 if(!si.place){const ordered=[...selected.keys()].map(id=>places[id]).sort((a,b)=>sort(a.name,b.name));aside.innerHTML='<div class="geo-aside-head"><small>Указатель</small><h3 tabindex="-1">Места на карте</h3></div><div class="geo-side-scroller">'+(ordered.length?ordered.map(g=>'<button type="button" class="geo-place" data-geo-place="'+g.id+'"><span><strong>'+E(g.name)+'</strong><small>'+E(g.region)+(known(g)?"":" · без координат")+'</small></span><b>'+new Set(selected.get(g.id).map(r=>r.person)).size+'</b><i aria-hidden="true">›</i></button>').join(""):'<p class="geo-empty">Ничего не найдено. Попробуйте другую фамилию или сбросьте фильтры.</p>')+'</div>';return;}
 const g=places[si.place],rr=selected.get(g.id)||[],q=normalize(si.q).split(" ").filter(Boolean);
 const records=[...rr].sort((a,b)=>(parseInt(a.house)||9999)-(parseInt(b.house)||9999)||sort(model.people.get(a.person).name,model.people.get(b.person).name));
 const savedhouses=H.filter(([id,num,name])=>id===g.id&&si.line==="all"&&["all","archive"].includes(si.type)&&q.every(t=>normalize([g.name,g.region,...g.aliases,name,"двор",num].join(" ")).includes(t)));
 const hRows=savedhouses.map(([,no,name,src])=>'<li><b>№ '+E(no)+'</b><span>'+E(name)+'<small>'+ref(src)+'</small></span></li>').join("");
 const peopleRows=records.slice(0,si.page).map(r=>{const p=model.people.get(r.person),y=[p.birth,p.death].filter(Boolean).join(" — "),doc=ref(r.source);return '<article class="geo-record"><span class="geo-kind '+r.kind+'">'+E(kinds[r.kind])+'</span>'+ (r.house?'<span class="geo-house-number">Двор № '+E(r.house)+'</span>':"")+'<button type="button" data-person="'+E(p.id)+'">'+E(p.name)+'</button>'+(y?'<small>'+E(y)+'</small>':"")+'<p>'+E(r.note)+'</p><small>'+E(scope[r.section])+(doc?" · "+doc:"")+'</small></article>';}).join("");
 aside.innerHTML='<div class="geo-aside-head"><button type="button" data-geo-back>‹ Все места</button><h3 tabindex="-1">'+E(g.name)+'</h3><span>'+E(g.region)+'</span></div><div class="geo-side-scroller"><div class="geo-site-note">'+(known(g)?"Примерная точка населённого пункта.":"Координаты не установлены: точка не поставлена.")+" "+ext(g.url,"Географический источник")+(g.aliases.length?'<small>Варианты: '+E(g.aliases.join(", "))+'</small>':"")+'</div>'+
 (hRows?'<details class="geo-households"><summary>Дворы по росписи 1903 года · '+savedhouses.length+'</summary><p>Номера хозяйств, не современные адреса.</p><ul>'+hRows+'</ul></details>':"")+
 peopleRows+(records.length>si.page?'<button type="button" class="geo-more" data-geo-more>Показать ещё '+Math.min(40,records.length-si.page)+'</button>':"")+'</div>';
}
window.FamilyAtlas={mount,unmount};
})();