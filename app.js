(()=>{

  "use strict";
  const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>Array.from(root.querySelectorAll(s));
  const app=$("#app"),dlg=$("#person-dialog"),dbody=$("#dialog-content");
  const esc=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const norm=v=>String(v||"").toLocaleLowerCase("ru").replace(/ё/g,"е").replace(/[^\p{L}\d]+/gu," ").trim();
  const collator=new Intl.Collator("ru",{sensitivity:"base",numeric:true});
  const list=x=>Array.isArray(x)?x:[], urlOK=s=>{try{const u=new URL(s);return (u.protocol==="https:"||u.protocol==="http:")?u.href:"";}catch{return "";}};
  const plural=(n,one,two,many)=>n%10===1&&n%100!==11?one:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?two:many;
  const nameCount=n=>`${n} ${plural(n,"человек","человека","человек")}`, recordCount=n=>`${n} ${plural(n,"запись","записи","записей")}`;
  const SRC={family:"Семейное свидетельство",tree:"Семейное древо",archive:"Архивная запись",research:"Справочный материал"};
  const BRANCH={self:"Поколение Кирилла",paternal:"По отцу",maternal:"По матери",unknown:"Линия не установлена"};
  const catNames={all:"Все",confirmed:"Ближайшая семья",hypothesis:"Другие ветви",unlinked:"Отдельные записи"};
  const kindNames={all:"Все",family:"Семейные сведения",tree:"Семейные древа",archive:"Архивные записи",research:"Справочные материалы"};
  const icons={search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.3"/><path d="m15.1 15.1 4.7 4.7"/></svg>',list:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h4"/></svg>',branch:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="17" r="2"/><circle cx="17" cy="6" r="2"/><circle cx="18" cy="16" r="2"/><path d="M8 17c7 0 2-10 7-11m-3 7c1 3 2 3 4 3"/></svg>',close:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16"/></svg>'};
  let D, people=new Map(), sources=new Map(), rels=[], confirmed=new Set(), candidates=new Set(), currentGraph, chartObserver,lastTrigger=null,modalPerson=null,canGoBack=false;
  const state={view:"tree",treeLine:"all",showHyp:true,mapScale:"auto",mapMode:"main",branchFocus:"all",focusId:null,pathFocus:null,miniCollapsed:null,mobileList:false,peopleLine:"all",cat:"all",q:"",source:null,kind:"all",page:1};
  const simpleName=p=>String(p?.name||"").replace(/\s*\([^)]*\)/g,"").trim()||p?.name||"Без имени";
  // Only an interior token can be a patronymic; surnames such as Шарафанович must remain intact.
  const patronymicToken=v=>/(?:ич|овна|евна|ична|инична|вна)[?.,]*$/iu.test(v);
  const patronymicParts=p=>simpleName(p).split(/\s+/).slice(1,-1).filter(patronymicToken);
  const shortName=p=>{const parts=simpleName(p).split(/\s+/);if(parts.length<3)return parts.join(" ");return [parts[0],...parts.slice(1,-1).filter(v=>!patronymicToken(v)),parts.at(-1)].join(" ");};
  // Detect name collisions across common historical spellings and surname aliases, not just the visible surname.
  const givenSpellings={стефан:"степан",иоанн:"иван",агрипина:"агриппина",елисавета:"елизавета",наталия:"наталья"};
  const givenKey=v=>norm(v).split(" ").map(w=>givenSpellings[w]||w).join(" ");
  const surnameKey=v=>norm(v).replace(/^баянов(а)?$/u,"боянов$1");
  const isArchiveCandidate=p=>Boolean(p?.archiveCandidateGroup);
  const archiveCandidateLocation=p=>({karluk_belyaev:"Карлук",kuda_latyshev:"Куда"}[p?.archiveCandidateGroup]||"");
  const surnameLike=v=>/^[а-яё-]+(?:ов[а]?|ев[а]?|ин[а]?|ын[а]?|ск(?:ий|ая)|цк(?:ий|ая)|енко|ян|ук|ых|их|ич|ова|ева)$/iu.test(v);
  function nameVariants(p){if(!namesMemo.has(p))namesMemo.set(p,computeNameVariants(p));return namesMemo.get(p);}
  function computeNameVariants(p){
    const names=shortName(p).split(/\s+/),base=names.join(" ");if(names.length<2)return [{key:givenKey(base),surname:"",alias:false}];
    const first=names.slice(0,-1).join(" "),surname=names.at(-1),firstKey=givenKey(first),make=(s,alias)=>({key:firstKey+" "+surnameKey(s),surname:s,alias});
    const variants=[make(surname,false)];
    for(const alias of aliasList(p)){
      const a=shortName({name:alias}).split(/\s+/),otherSurname=a.at(-1);
      if(otherSurname&&surnameLike(otherSurname)&&(a.length===1||givenKey(a.slice(0,-1).join(" "))===firstKey))variants.push(make(otherSurname,true));
    }
    return variants.filter((v,i,a)=>a.findIndex(x=>x.key===v.key)===i);
  }
  let nameIndexSource=null,nameIndex=new Map();
  function ensureNameIndex(){
    if(nameIndexSource===D)return;
    nameIndexSource=D;nameIndex=new Map();for(const person of D?.persons||[]){for(const {key} of nameVariants(person)){if(!nameIndex.has(key))nameIndex.set(key,new Set());nameIndex.get(key).add(person.id);}}
  }
  function ambiguousName(p){ensureNameIndex();return nameVariants(p).some(v=>(nameIndex.get(v.key)?.size||0)>1);}
  function cardOrdinal(p){
    if(!ambiguousName(p))return "";
    const explicit=String(p?.name||"").match(/\((старший|младший|старшая|младшая)\)/iu)||String(p?.role||"").match(/^(старший|младший|старшая|младшая)(?:\s|$)/iu);
    if(explicit)return explicit[1].toLocaleLowerCase("ru");
    // These phrases describe the person in the archived family itself, rather than deriving age order from unrelated namesakes.
    const documented=String(p?.bio||"").match(/(?:^|[\s,])(старший|младший|старшая|младшая) из двух (?:сыновей|дочерей)/iu);
    return documented?documented[1].toLocaleLowerCase("ru"):"";
  }
  // A repeated name in two expressly numbered twin entries is not a single candidate identity.
  function twinRecordLabel(p){
    const twin=String(p?.name||"").match(/\(близнец\s+(\d+)\)/iu);if(!twin)return "";
    const fact=list(p.facts).find(f=>/близнец/iu.test(String(f?.label||""))),row=String(fact?.value||"").match(/строка\s*№\s*(\d+)/iu);
    return `Близнец ${twin[1]}${row?` · №${row[1]}`:""}`;
  }
  const routeDisplayName=p=>{const twin=twinRecordLabel(p);if(twin)return `${simpleName(p)} (${twin})`;const ordinal=cardOrdinal(p);return ambiguousName(p)?simpleName(p)+(ordinal?" ("+ordinal+")":""):shortName(p);};
  function cardPatronymic(p){
    if(!ambiguousName(p))return "";
    const patronymic=patronymicParts(p).join(" "),ordinal=cardOrdinal(p);
    const variants=nameVariants(p),alias=variants.find(v=>v.alias&&(nameIndex.get(v.key)?.size||0)>1)?.surname;
    const variant=!patronymic&&!ordinal&&!alias&&/^historical_/i.test(String(p.researchGroup||""))?list(p.aliases).find(a=>typeof a==="string"&&/^\p{L}+\s*\(\?\)$/u.test(a)):null;
    const archiveHint=isArchiveCandidate(p)&&p.displayAsMainFamily!==true?(alias?"":patronymic||ordinal?"архив":"Архивная запись"):variant?variant.replace(/\(\?\)/u," (?)")+" · архив":!patronymic&&!ordinal&&!alias&&/^historical_/i.test(String(p.researchGroup||""))?"Архивная запись":"";
    return [patronymic,ordinal,alias,archiveHint].filter(Boolean).join(" · ");
  }
  const aliasList=p=>Array.from(new Set([...list(p.aliases).filter(a=>typeof a==="string"),...Array.from(String(p.name||"").matchAll(/\(([^)]+)\)/g),m=>m[1])])).filter(Boolean);
  const missingDate=p=>Boolean(p?.death&&(p.id==="pavel-kazantsev"||/без\s+вести|пропал[а]?\s+без/i.test(String(p.death))));
  function dateValue(value){return value===null||value===undefined?"":String(value).trim();}
  // The only recorded year must never silently look like a birth year.
  function dates(p){const birth=dateValue(p?.birth),death=dateValue(p?.death);if(!birth&&!death)return "";
    if(missingDate(p)){const label=death.replace(/^.*?без\s+вести[,\s:—–-]*/i,"");return [birth,label?"проп. без вести "+label:"проп. без вести"].filter(Boolean).join(" · ");}
    if(birth&&death)return birth+" – "+death;
    if(death)return "† "+death.replace(/^†\s*|^ум(?:ер(?:ла)?|\.)\s*/i,"");
    return "р. "+birth.replace(/^род(?:ился|илась|\.)\s*|^р\.\s*/i,"");
  }
  function mapDates(p){
    const full=dates(p);if(missingDate(p)&&full.length>27)return full.replace("проп. без вести", "без вести");if(!cardOrdinal(p)||!p.death||missingDate(p))return full;
    const end=dateValue(p.death).match(/(?:1[4-9]|20)\d{2}/)?.[0];return end?[dateValue(p.birth),"† "+end].filter(Boolean).join(" · "):full;
  }
  const sorted=(a,b)=>{const sa=simpleName(a).split(/\s+/).at(-1)||"",sb=simpleName(b).split(/\s+/).at(-1)||"";return collator.compare(sa,sb)||collator.compare(simpleName(a),simpleName(b))||collator.compare(a.id,b.id);};
  const confKey=x=>["high","medium","low"].includes(x?.confidence)?x.confidence:"low";
  const confClass=x=>"conf-"+confKey(x);
  const dotted=r=>r?.status==="hypothesis"&&r?.visualDash!==false&&r?.confidence==="low";

  const badge=p=>{const docs=personDocuments(p),photo=docs.some(isPersonPhoto),archive=docs.some(d=>!isPhotoDocument(d))||p.status==="documented";return (archive?'<span class="badge documented">Архивные материалы</span>':"")+(photo?'<span class="badge photograph">Фотография</span>':"");};
  const srcIDs=p=>[...new Set([...list(p.evidence),...list(p.facts).flatMap(f=>list(f.evidence))])].filter(id=>sources.has(id));
  const searchText=p=>{const t=norm([p.name,...aliasList(p),p.birth,p.death,p.role].filter(Boolean).join(" ")),variants=[...t.matchAll(/(?:^| )б([ао])янов(а)?(?= |$)/gu)].map(m=>"б"+(m[1]==="а"?"о":"а")+"янов"+(m[2]||""));return [t,...variants].join(" ");};
  const personButton=(p,inner,cl="")=>`<button class="${cl}" type="button" data-person="${esc(p.id)}">${inner}</button>`;
  const pcat=(p,c)=>c==="all"||(c==="confirmed"?confirmed.has(p.id):c==="hypothesis"?candidates.has(p.id):!confirmed.has(p.id)&&!candidates.has(p.id));
  const header=(title,intro,count="")=>`<div class="section-head"><div><h2>${esc(title)}</h2><p>${esc(intro)}</p></div>${count?`<span class="small-count">${esc(count)}</span>`:""}</div>`;
  const diagramRels=()=>rels.filter(r=>["parent","sibling","step_parent","family_link","possible_identity"].includes(r.type));


  // Trees are immutable for this data load. Cache computed indexes, never edit evidence or links.
  const graphMemo=new Map(), eligibility=new Map(), aliasMemo=new WeakMap(), compactMemo=new WeakMap(), layoutMemo=new WeakMap(), mergedMemo=new WeakMap(), geomBounds=new WeakMap(), focusMemo=new WeakMap(), namesMemo=new WeakMap();
  let detachedMemo=null, projectedRelationships=null;
  function eligibleIndex(hyp,identity,archiveSplit=false){const key=Number(hyp)+":"+Number(identity)+":"+Number(archiveSplit);if(eligibility.has(key))return eligibility.get(key);
    const edges=rels.filter(r=>(!archiveSplit||r.displayInArchive!==true)&&(r.type!=="possible_identity"||(identity&&hyp))&&(r.status==="confirmed"||(hyp&&r.status==="hypothesis"))),adj=new Map();
    for(const r of edges)for(const id of [r.from,r.to]){if(!adj.has(id))adj.set(id,[]);adj.get(id).push(r);}
    const index={edges,adj};eligibility.set(key,index);return index;
  }
  // All relation records participate in the displayed graph; the main and archive components remain separate.
  function graph({line="all",hyp=false,start=D.rootId,allowed=null,identity=true,archiveSplit=false}={}){
    const key=JSON.stringify([line,hyp,start,identity,archiveSplit]);if(!allowed&&graphMemo.has(key))return graphMemo.get(key);
    const connected=new Map(),{edges:eligible,adj}=eligibleIndex(hyp,identity,archiveSplit);
    if(!people.has(start))return {nodes:[],edges:[],depth:new Map(),start};
    const queue=[start];connected.set(start,0);
    for(let i=0;i<queue.length;i++){const id=queue[i],level=connected.get(id);
      for(const r of adj.get(id)||[]){
        const other=r.from===id?r.to:r.from,p=people.get(other);if(!p||(allowed&&!allowed.has(other)))continue;
        if(line!=="all"&&p.id!==D.rootId&&p.branch&&p.branch!=="unknown"&&p.branch!==line)continue;
        if(connected.has(other))continue;
        const diff=["parent","step_parent"].includes(r.type)?(r.to===id?1:-1):0;
        connected.set(other,level+diff);queue.push(other);
      }
    }
    // A couple can raise children in two generations (e.g. mother and granddaughter).
    // Keep biological generations, and put separate adoptive families above their oldest-generation adopted child.
    const adoptionParents=new Map();
    for(const r of eligible){if(!["family_adoption","family_step_parent"].includes(r.origin)||r.type!=="step_parent"||!connected.has(r.from)||!connected.has(r.to))continue;
      if(!adoptionParents.has(r.from))adoptionParents.set(r.from,[]);adoptionParents.get(r.from).push(r.to);}
    for(const [id,children] of adoptionParents){if(id===start||children.length<2)continue;
      const target=1+Math.max(...children.map(c=>connected.get(c))),delta=target-connected.get(id);if(delta<=0)continue;
      // Shift the separate adoptive family component together, preserving its biological
      // generations too (parents and siblings of an adoptive parent). Never shift a component
      // already attached by another kind of relationship to the root or to these same children.
      const component=new Set([id]),pend=[id];for(let i=0;i<pend.length;i++)for(const r of adj.get(pend[i])||[]){if(['family_adoption','family_step_parent','family_care'].includes(r.origin))continue;const other=r.from===pend[i]?r.to:r.from;if(!connected.has(other)||component.has(other))continue;component.add(other);pend.push(other);}
      if(component.has(start)||children.some(c=>component.has(c)))continue;
      for(const member of component)connected.set(member,connected.get(member)+delta);
    }
    // A cross-marriage can close an otherwise independent adoptive component. Reconcile
    // sibling cohorts after the component shifts, only where co-adopters share their children.
    for(const [id,children] of adoptionParents){if(id===start||children.length<2)continue;
      const target=1+Math.max(...children.map(c=>connected.get(c))),oldRank=connected.get(id);
      if(target<=oldRank||![...adoptionParents].some(([other,kids])=>other!==id&&connected.get(other)>=target&&children.every(c=>kids.includes(c))))continue;
      const cohort=new Set([id]),pending=[id];
      for(let i=0;i<pending.length;i++)for(const r of adj.get(pending[i])||[]){if(r.type!=="sibling")continue;const other=r.from===pending[i]?r.to:r.from;if(connected.get(other)!==oldRank||cohort.has(other)||other===start)continue;cohort.add(other);pending.push(other);}
      if([...cohort].some(member=>(adj.get(member)||[]).some(r=>{const other=r.from===member?r.to:r.from;if(cohort.has(other)||!connected.has(other))return false;if(r.type==="parent")return connected.get(other)!==target+(r.from===member?-1:1);if(r.type==="spouse")return connected.get(other)!==target;return false;})))continue;
      for(const member of cohort)connected.set(member,target);
    }
    // Resolve generation constraints when a new cross-marriage ties the adoptive
    // and biological households together. Only raise the local relationship component;
    // abort on the root, adopted children, or a contradictory cycle.
    for(const [id,children] of adoptionParents){
      if(id===start||children.length<2)continue;
      const target=1+Math.max(...children.map(c=>connected.get(c)));if(target<=connected.get(id))continue;
      const helpers=[...adoptionParents].filter(([other,kids])=>other!==id&&children.some(c=>kids.includes(c))).map(([other])=>other);if(!helpers.length)continue;
      const wish=new Map(),pending=[];
      const raise=(member,rank)=>{if(connected.has(member)&&rank>(wish.get(member)??connected.get(member))){wish.set(member,rank);pending.push(member);}};
      for(const member of [id,...helpers])raise(member,target);
      let valid=true;
      for(let i=0;i<pending.length&&valid;i++){
        const member=pending[i],rank=wish.get(member);if(member===start||children.includes(member)||pending.length>connected.size*2){valid=false;break;}
        for(const r of adj.get(member)||[]){const other=r.from===member?r.to:r.from;if(!connected.has(other)||!["parent","spouse","sibling"].includes(r.type))continue;
          const expected=rank+(r.type==="parent"?(r.from===member?-1:1):0),current=wish.get(other)??connected.get(other);
          if(current<expected)raise(other,expected);
        }
      }
      if(valid)for(const [member,rank] of wish)connected.set(member,rank);
    }
    const result={nodes:queue.map(id=>people.get(id)),edges:eligible.filter(r=>connected.has(r.from)&&connected.has(r.to)),depth:connected,start};if(!allowed)graphMemo.set(key,result);return result;
  }
  function identityAliasMap(edges=rels,workingOnly=false){
    let mem=aliasMemo.get(edges);if(!mem){mem=new Map();aliasMemo.set(edges,mem);}if(mem.has(workingOnly))return mem.get(workingOnly);
    const directions=edges.filter(r=>r.type==="possible_identity"&&r.status==="hypothesis"&&(!workingOnly||r.workingIdentity===true)),possible=new Map(),origins=new Set(directions.map(r=>r.from));
    for(const r of directions){if(!possible.has(r.to))possible.set(r.to,new Set());possible.get(r.to).add(r.from);}
    const aliases=new Map();for(const [id,owners] of possible){if(owners.size!==1||origins.has(id))continue;const owner=[...owners][0];if(people.has(id)&&people.has(owner)&&isArchiveCandidate(people.get(id))&&!isArchiveCandidate(people.get(owner)))aliases.set(id,owner);}
    mem.set(workingOnly,aliases);return aliases;
  }
  function workingMapId(id){return identityAliasMap(rels,true).get(id)||id;}
  function workingRelations(){return projectedRelationships||(projectedRelationships=compactGraph({nodes:D.persons,edges:rels,depth:new Map()},true).edges);}
  function workingRecord(p){return rels.find(r=>r.type==="possible_identity"&&r.workingIdentity===true&&r.from===p.id);}
  function workingProfile(p){const r=workingRecord(p),a=r&&people.get(r.to);if(!a)return p;return {...p,role:`${p.role} (основная версия)`,birth:a.birth||p.birth,death:p.death||a.death,dateNote:`Архивная дата рождения: ${a.birth||"не установлена"}; семейная версия: ${p.birth||"не установлена"}${p.death?`; смерть ${p.death} по семейным сведениям`:""}. Тождество — основная версия по 52 дворам ИР1903, не прямое доказательство брака или родительства Евдокии.`,bio:p.bio+" Архивная основа: "+a.bio,aliases:[...new Set([...list(p.aliases),...list(a.aliases)])],evidence:[...new Set([...srcIDs(p),...srcIDs(a),...list(r.evidence)])],facts:[...list(p.facts),{label:"Архивная основа",value:a.bio,evidence:srcIDs(a)},...list(a.facts).map(f=>({...f,label:"Архив: "+f.label}))],documents:[...personDocuments(p),...personDocuments(a)].filter((d,i,all)=>all.findIndex(q=>(q.src||q.sourceUrl||q.url)===(d.src||d.sourceUrl||d.url))===i)};}
  function compactGraph(g,workingOnly=false){let m=compactMemo.get(g);if(!m){m=new Map();compactMemo.set(g,m);}if(!m.has(workingOnly))m.set(workingOnly,computeCompact(g,workingOnly));return m.get(workingOnly);}
  function computeCompact(g,workingOnly=false){
    const aliases=identityAliasMap(g.edges,workingOnly);if(!aliases.size)return g;
    const workingAliases=identityAliasMap(g.edges,true);
    const recordsById=new Map(),edgesByKey=new Map(),nodes=g.nodes.filter(p=>!aliases.has(p.id)),depth=new Map(nodes.map(p=>[p.id,g.depth.get(p.id)]));
    for(const [id,owner] of aliases){if(!recordsById.has(owner))recordsById.set(owner,[]);recordsById.get(owner).push(id);}
    for(const r of g.edges){
      if(r.type==="possible_identity"&&aliases.get(r.to)===r.from)continue;
      const from=aliases.get(r.from)||r.from,to=aliases.get(r.to)||r.to;if(from===to)continue;
      const projected=from!==r.from||to!==r.to,workingProjection=projected&&[r.from,r.to].every(id=>!aliases.has(id)||workingAliases.has(id)),e=projected?(workingProjection?{...r,from,to,workingIdentityProjection:true,originalFrom:r.from,originalTo:r.to}:{...r,from,to,status:"hypothesis",confidence:"low",visualDash:true,projectedIdentity:true,originalFrom:r.from,originalTo:r.to}):r;
      const endpoints=["spouse","sibling","possible_identity"].includes(e.type)?[from,to].sort():[from,to],key=[...endpoints,e.type].join("|");
      const previous=edgesByKey.get(key);if(!previous||(previous.projectedIdentity&&!projected))edgesByKey.set(key,e);
    }
    return {...g,nodes,depth,edges:[...edgesByKey.values()],projection:{aliases,recordsById}};
  }
  const relName=(r,id)=>r.type==="possible_identity"?"Возможное тождество записей":r.origin==="family_step_parent"?(r.to===id?"Мачеха":"Падчерица"):["adoption_record","family_adoption"].includes(r.origin)?(r.to===id?"Приёмный родитель":"Приёмный ребёнок"):r.origin==="family_care"?(r.to===id?"Воспитывали":"Воспитанник"):r.origin==="family_partner"?"Партнёры (брак не зарегистрирован)":r.type==="spouse"?"Брак":r.type==="step_parent"?"Линия Казанцевых (не кровная)":r.type==="sibling"?"Брат или сестра":r.type==="family_link"?"Семейная связь":r.type==="parent"?(r.to===id?"Родитель":"Ребёнок"):"Связь";
  const genName=d=>d===0?"Поколение Кирилла":d===1?"Поколение родителей":d===2?"Поколение дедушек и бабушек":d===3?"Поколение прадедов":d>3?`${d} ${plural(d,"поколение","поколения","поколений")} до Кирилла`:d===-1?"Младшее поколение":`Потомки · ${Math.abs(d)} поколений`;
  const branchOrder=p=>(p.id===D.rootId?-2:p.branch==="paternal"?0:p.branch==="maternal"?1:p.branch==="self"?2:3);
  const order=(a,b)=>branchOrder(a)-branchOrder(b)||Number(!confirmed.has(a.id))-Number(!confirmed.has(b.id))||sorted(a,b);
  const question=r=>r?.status==="hypothesis"&&(r.confidence==="low"||r.visualDash===true||["step_parent","family_link","possible_identity"].includes(r.type)||["patronymic","same_patronymic"].includes(r.origin));
  // User-selected family connections can be drawn solid while keeping research status and sources in profiles.
  const diagramQuestion=r=>question(r)&&(r.displayUncertainty!==false||r.projectedIdentity===true);
  function cardBits(p,hyp=false){const role=p.id===D.rootId?"Ты":p.role||((p.branch&&p.branch!=="unknown")?BRANCH[p.branch]:"");return `${role?`<span class="card-role">${esc(role)}</span>`:""}<strong class="card-name">${esc(routeDisplayName(p))}</strong>${dates(p)?`<span class="card-date">${esc(dates(p))}</span>`:""}`;}
  function cardClass(p,hyp=false){return `${p.branch||"unknown"} ${p.id===D.rootId?"root":""}`;}
  function disconnectedGraphs(){
    if(detachedMemo)return detachedMemo;const connected=new Set(graph({hyp:true,archiveSplit:true}).nodes.map(p=>p.id)),rest=new Set(D.persons.filter(p=>!connected.has(p.id)).map(p=>p.id)),groups=[];
    for(const seed of [...rest].map(id=>people.get(id)).sort(order)){if(!rest.has(seed.id))continue;const sub=graph({start:seed.id,allowed:rest,hyp:true,archiveSplit:true});sub.nodes.forEach(p=>rest.delete(p.id));groups.push(sub);}
    return (detachedMemo=groups);
  }
  function adoptionSourceName(r){
    const ev=list(r.evidence).map(id=>sources.get(id)).filter(Boolean),family=ev.some(e=>e.kind==="family"),archive=ev.some(e=>e.kind==="archive");
    if(family&&archive)return "по семейным и архивным сведениям";
    if(family)return "по семейным сведениям";
    if(archive)return ev.some(e=>e.kind==="archive"&&/исповедн/i.test(e.title||""))?"по исповедной росписи":"по архивной записи";
    return "по имеющимся сведениям";
  }
  const edgeOrigin=r=>r.origin==="old_tree"?"по старому дереву":r.origin==="patronymic"?"по отчеству":r.origin==="same_patronymic"?"одно отчество":r.origin==="historical_study"?"по исторической росписи":r.origin==="archive_record"?"по архивной записи":r.origin==="archive_candidate"?"архивная версия":["adoption_record","family_adoption","family_step_parent","family_care"].includes(r.origin)?adoptionSourceName(r):"";
  const treeToneNames={all:"Все",paternal:"По отцу",maternal:"По матери",self:"Старковы"};
  const branchTones={paternal:"Линия отца",maternal:"Линия матери",self:"Семья Старковых",unknown:"Другие"};
  const coreIDs=new Set(["kirill","kristina","viktor","svetlana","sergey-uncle","sergey-children","vgd-23","vgd-24"]);
  // Permanent, generously spaced ancestry lanes, ordered from the paternal sidelines to the maternal and affinal ones.
  function familyLanes(g,detached){
    const lanes=new Map();
    if(detached){g.nodes.forEach(p=>lanes.set(p.id,0));return lanes;}
    const anchors=[["galina",0,"paternal"],["vladimir-kazantsev",1,"paternal"],["aleksandr-udartsev",2,"paternal"],["anatoliy",4,"maternal"],["irina",5,"maternal"],["vgd-26",6,"self"],["vgd-27",7,"self"]];
    const adj=new Map(g.nodes.map(p=>[p.id,[]]));for(const e of g.edges){adj.get(e.from)?.push(e.to);adj.get(e.to)?.push(e.from);}
    const queue=[],part=new Map(),fixed=new Set(anchors.map(a=>a[0]));
    for(const [id,n,branch] of anchors)if(g.depth.has(id)){part.set(id,n);queue.push({id,n,branch});}
    for(let i=0;i<queue.length;i++){const {id,n,branch}=queue[i];for(const other of adj.get(id)||[]){const p=people.get(other);if(!p||p.branch!==branch||coreIDs.has(other)||fixed.has(other)||part.has(other))continue;part.set(other,n);queue.push({id:other,n,branch});}}
    for(const p of g.nodes)lanes.set(p.id,coreIDs.has(p.id)?3:part.get(p.id)??(p.branch==="paternal"?1:p.branch==="maternal"?5:p.branch==="self"?6:3));
    // Place connected unknown/archive components beside the one established visual lane they touch.
    // This is a layout-only decision: branch and relationship status remain unchanged.
    const unknown=new Set(g.nodes.filter(p=>p.branch==="unknown"&&!coreIDs.has(p.id)).map(p=>p.id)),seenUnknown=new Set();
    for(const start of unknown){if(seenUnknown.has(start))continue;const component=[start],neighborLanes=new Set();seenUnknown.add(start);
      for(let i=0;i<component.length;i++)for(const other of adj.get(component[i])||[]){
        if(unknown.has(other)){if(!seenUnknown.has(other)){seenUnknown.add(other);component.push(other);}continue;}
        const n=lanes.get(other);if(Number.isInteger(n)&&n!==3)neighborLanes.add(n);
      }
      // Ambiguous or unanchored components belong outside the core, not inside another pedigree.
      const lane=neighborLanes.size===1?[...neighborLanes][0]:8;
      component.forEach(id=>lanes.set(id,lane));
    }
    return lanes;
  }
  const branchToneByLane={0:"paternal-gm",1:"paternal-gf",2:"paternal-bio",4:"maternal-gf",5:"maternal-gm"};
  const toneOf=(p,detached=false,lanes=null)=>detached?"history":coreIDs.has(p.id)?"core":p.branch==="unknown"?"unknown":branchToneByLane[lanes?.get(p.id)]||(p.branch==="paternal"?"paternal":p.branch==="maternal"?"maternal":p.branch==="self"?"self":"unknown");

  // Parent lines entering the neutral central generation keep the ancestor’s lineage tone. Other relationship types keep their own styles.
  const edgeTone=(e,a,b,historic,lanes)=>{const from=toneOf(a,historic,lanes),to=toneOf(b,historic,lanes);if(historic||from===to)return from;if(e.type==="parent"&&!e.projectedIdentity&&["paternal","maternal"].includes(a.branch)&&a.branch===b.branch&&from!=="core")return from;return "core";};
  // Layering comes from the actual relationship graph. Each multi-parent household gets one connector bus.
  // Stable ancestry lanes never swap sides between generations; spouses/co-parents remain adjacent.
  function pedigreeLayout(g,detached=false){let cache=layoutMemo.get(g);if(!cache){cache=new Map();layoutMemo.set(g,cache);}if(!cache.has(detached))cache.set(detached,computeLayout(g,detached));return cache.get(detached);}
  function computeLayout(g,detached=false){
    const nw=218,nh=94,cardGap=38,unitGap=54,clusterGap=100,laneGap=150,pad=166,leftLabel=0;
    const levels=[...new Set(g.depth.values())].sort((a,b)=>b-a),rowIndex=new Map(levels.map((v,i)=>[v,i])),rows=levels.map(l=>g.nodes.filter(p=>g.depth.get(p.id)===l));
    const lanes=familyLanes(g,detached),byID=new Map(g.nodes.map(p=>[p.id,p])),neigh=new Map(g.nodes.map(p=>[p.id,[]])),same=[],vertical=[];
    const avg=a=>a.reduce((n,x)=>n+x,0)/Math.max(1,a.length);
    const shownRelations=new Set(mapVisibleEdges(g.edges));
    for(const [i,e] of g.edges.entries()){const a=rowIndex.get(g.depth.get(e.from)),b=rowIndex.get(g.depth.get(e.to)),rec={...e,i,a,b,suppressed:!shownRelations.has(e)};if(a===b)same.push(rec);else{vertical.push(rec);neigh.get(e.from)?.push(e.to);neigh.get(e.to)?.push(e.from);}}
    const buses=[],otherVertical=[];
    for(let ri=0;ri<levels.length-1;ri++){
      const byChild=new Map();
      for(const e of vertical.filter(e=>e.a===ri&&e.b===ri+1&&["parent","step_parent"].includes(e.type))){
        const key=e.type+"|"+e.to;if(!byChild.has(key))byChild.set(key,{type:e.type,child:e.to,edges:[]});byChild.get(key).edges.push(e);
      }
      const merged=new Map();
      for(const c of byChild.values()){
        const parents=[...new Set(c.edges.map(e=>e.from))].sort(),key=c.type+"|"+parents.join("|");
        if(!merged.has(key))merged.set(key,{row:ri,type:c.type,parents,children:[],edges:[]});
        const bus=merged.get(key);bus.children.push(c.child);bus.edges.push(...c.edges);
      }
      for(const bus of merged.values()){bus.id=buses.length;buses.push(bus);}
    }
    const routed=new Set(buses.flatMap(b=>b.edges.map(e=>e.i)));vertical.filter(e=>!routed.has(e.i)).forEach(e=>otherVertical.push(e));

    function makeUnion(ids){const m=new Map(ids.map(id=>[id,id]));const find=id=>{let q=id;while(m.get(q)!==q)q=m.get(q);return q;};const join=(a,b)=>{if(!m.has(a)||!m.has(b))return;const x=find(a),y=find(b);if(x!==y)m.set(y,x);};return {find,join};}
    // Couples are compact units, sibling households are soft groups of those units.
    const allUnits=[],allClusters=[],unitByID=new Map();
    for(let ri=0;ri<rows.length;ri++){
      const ps=rows[ri],ids=ps.map(p=>p.id),u=makeUnion(ids);
      for(const e of same.filter(e=>e.a===ri&&e.type==="spouse"))u.join(e.from,e.to);
      for(const b of buses.filter(b=>b.row===ri&&(b.type==="parent"||b.type==="step_parent"&&b.edges.every(e=>e.status==="confirmed"&&e.origin==="family_adoption"))))for(let k=1;k<b.parents.length;k++)u.join(b.parents[0],b.parents[k]);
      // Two people who jointly adopted a child stay adjacent even when that
      // child is more than one generation below them.
      const adoptionCohort=new Map();for(const e of vertical.filter(e=>e.a===ri&&e.b>ri&&e.type==="step_parent"&&e.origin==="family_adoption"&&e.status==="confirmed")){if(!adoptionCohort.has(e.to))adoptionCohort.set(e.to,[]);adoptionCohort.get(e.to).push(e.from);}for(const parents of adoptionCohort.values())for(let j=1;j<parents.length;j++)u.join(parents[0],parents[j]);
      const comps=new Map();for(const id of ids){const k=u.find(id);if(!comps.has(k))comps.set(k,[]);comps.get(k).push(id);}
      const units=[...comps.values()].map(ids=>{ids.sort((a,b)=>lanes.get(a)-lanes.get(b)||Number(a!==D.rootId)-Number(b!==D.rootId)||order(byID.get(a),byID.get(b)));const lane=detached?0:ids.some(id=>coreIDs.has(id))?3:Math.round(avg(ids.map(id=>lanes.get(id)))),unit={id:allUnits.length,ids,lane,row:ri};allUnits.push(unit);ids.forEach(id=>unitByID.set(id,unit));return unit;});
      const ug=makeUnion(units.map(u=>u.id));
      for(const b of buses.filter(b=>b.row===ri-1&&b.type==="parent")){
        const children=[...new Set(b.children.map(id=>unitByID.get(id)))];for(let j=1;j<children.length;j++)if(children[j-1].lane===children[j].lane)ug.join(children[j-1].id,children[j].id);
      }
      // Documented adoption by the same recorded parents is part of their household layout.
      // The adopted child is kept near that household, but takes its own non-blood connector.
      for(const adoption of buses.filter(b=>b.row===ri-1&&b.type==="step_parent"&&b.edges.every(e=>e.status==="confirmed"&&e.origin==="adoption_record"))){
        const signature=adoption.parents.join("|"),related=buses.filter(b=>b.row===ri-1&&b.type==="parent"&&b.parents.join("|")===signature);
        for(const family of related){const members=[...new Set([...family.children,...adoption.children].map(id=>unitByID.get(id)))];for(let j=1;j<members.length;j++)if(members[0].lane===members[j].lane)ug.join(members[0].id,members[j].id);}
      }
      for(const e of same.filter(e=>e.a===ri&&e.type==="sibling")){const a=unitByID.get(e.from),b=unitByID.get(e.to);if(a&&b&&a.lane===b.lane)ug.join(a.id,b.id);}
      const comps2=new Map();for(const unit of units){const id=ug.find(unit.id);if(!comps2.has(id))comps2.set(id,[]);comps2.get(id).push(unit);}
      for(const us of comps2.values())allClusters.push({id:allClusters.length,units:us,lane:us[0].lane,row:ri});
    }
    const unitWidth=u=>u.ids.length*nw+Math.max(0,u.ids.length-1)*cardGap;
    const clusterWidth=c=>c.units.reduce((n,u)=>n+unitWidth(u),0)+Math.max(0,c.units.length-1)*unitGap;
    const groupWidth=cs=>cs.reduce((n,c)=>n+clusterWidth(c),0)+Math.max(0,cs.length-1)*clusterGap;
    const laneKeys=[...new Set(allClusters.map(c=>c.lane))].sort((a,b)=>a-b);
    const buckets=rows.map((_,ri)=>new Map(laneKeys.map(l=>[l,allClusters.filter(c=>c.row===ri&&c.lane===l)])));
    const bounds=new Map();let total=pad;
    for(const lane of laneKeys){
      const size=Math.max(320,...buckets.map(b=>groupWidth(b.get(lane))))+110;
      bounds.set(lane,{lo:total,hi:total+size});total+=size+laneGap;
    }
    let ww=total-laneGap+pad;const span=ww-pad*2,pos=new Map(),idsOf=c=>c.units.flatMap(u=>u.ids);
    function eachBucket(fn){for(let ri=0;ri<buckets.length;ri++)for(const lane of laneKeys)fn(buckets[ri].get(lane),ri,lane);}
    function assignCluster(c,left){let x=left;for(const u of c.units){for(const id of u.ids){pos.set(id,x+nw/2);x+=nw+cardGap;}x+=unitGap-cardGap;}}
    function rankRows(){eachBucket((cs,ri,lane)=>{const b=bounds.get(lane);let x=(b.lo+b.hi-groupWidth(cs))/2;for(const c of cs){assignCluster(c,x);x+=clusterWidth(c)+clusterGap;}});}
    // The true crossing metric treats a parent pair and their shared children as one bus, not competing diagonal lines.
    const costRows=Array.from({length:Math.max(0,rows.length-1)},(_,i)=>buses.filter(b=>b.row===i));
    function cost(){
      let total=0;
      for(let ri=0;ri<rows.length-1;ri++){
        const bs=costRows[ri].map(b=>({b,x:avg(b.parents.map(id=>pos.get(id))),kids:b.children.map(id=>({id,x:pos.get(id)}))}));
        for(let i=0;i<bs.length;i++){const a=bs[i];for(let j=i+1;j<bs.length;j++){const b=bs[j];if(a.b.parents.some(p=>b.b.parents.includes(p)))continue;for(const c of a.kids)for(const d of b.kids)if(c.id!==d.id&&(a.x-b.x)*(c.x-d.x)<0)total+=1;}}
        for(const a of bs){let childMean=avg(a.kids.map(c=>c.x));total+=Math.abs(a.x-childMean)/span*.35;for(const k of a.kids)total+=Math.abs(a.x-k.x)/span*.06;}
      }
      // Two records being compared should remain close, but never form a spouse/co-parent unit.
      for(const e of same){const d=Math.abs(pos.get(e.from)-pos.get(e.to));total+=d/span*(e.type==="possible_identity"?400:e.type==="spouse"?1.5:.4);}
      // Couple order should agree with the order of the ancestors on the adjacent row.
      for(const u of allUnits){for(let j=0;j<u.ids.length;j++)for(let k=j+1;k<u.ids.length;k++){const a=u.ids[j],b=u.ids[k],pa=neigh.get(a).filter(x=>rowIndex.get(g.depth.get(x))<u.row).map(x=>pos.get(x)),pb=neigh.get(b).filter(x=>rowIndex.get(g.depth.get(x))<u.row).map(x=>pos.get(x));if(pa.length&&pb.length&&avg(pa)>avg(pb))total+=.35;}}
      for(const e of otherVertical)total+=Math.abs(pos.get(e.from)-pos.get(e.to))/span*.06;
      return total;
    }
    function key(ids,ri,dir){const near=ids.flatMap(id=>neigh.get(id).filter(other=>dir*(rowIndex.get(g.depth.get(other))-ri)>0)).map(id=>pos.get(id));const old=avg(ids.map(id=>pos.get(id)));return near.length?.87*avg(near)+.13*old:old;}
    function bary(ri,dir){for(const lane of laneKeys){const cs=buckets[ri].get(lane);for(const c of cs){for(const u of c.units)if(u.ids.length>1)u.ids.sort((a,b)=>key([a],ri,dir)-key([b],ri,dir)||lanes.get(a)-lanes.get(b)||order(byID.get(a),byID.get(b)));c.units.sort((a,b)=>key(a.ids,ri,dir)-key(b.ids,ri,dir)||a.id-b.id);}cs.sort((a,b)=>key(idsOf(a),ri,dir)-key(idsOf(b),ri,dir)||a.id-b.id);}rankRows();}
    function snap(){return {units:allUnits.map(u=>u.ids.slice()),clusters:allClusters.map(c=>c.units.slice()),buckets:buckets.map(b=>new Map([...b].map(([l,c])=>[l,c.slice()])))};}
    function restore(s){allUnits.forEach((u,i)=>u.ids=s.units[i].slice());allClusters.forEach((c,i)=>c.units=s.clusters[i].slice());buckets.forEach((b,i)=>laneKeys.forEach(l=>b.set(l,s.buckets[i].get(l).slice())));rankRows();}
    rankRows();let best=snap(),bestCost=cost();
    function save(){const c=cost();if(c<bestCost-1e-8){best=snap();bestCost=c;}}
    // Multi-directional sweeps make spouses' ancestors stay on their corresponding side.
    for(let i=0;i<14;i++){for(let ri=1;ri<rows.length;ri++)bary(ri,-1);save();for(let ri=rows.length-2;ri>=0;ri--)bary(ri,1);save();}
    restore(best);
    let swapCost=cost();function trySwap(a,i,j){[a[i],a[j]]=[a[j],a[i]];rankRows();const next=cost();if(next>swapCost-.00001){[a[i],a[j]]=[a[j],a[i]];rankRows();return false;}swapCost=next;return true;}
    for(let pass=0;pass<6;pass++){let changed=false;eachBucket(cs=>{for(let i=0;i<cs.length-1;i++)changed=trySwap(cs,i,i+1)||changed;for(const c of cs){for(let i=0;i<c.units.length-1;i++)changed=trySwap(c.units,i,i+1)||changed;for(const u of c.units)for(let i=0;i<u.ids.length-1;i++)changed=trySwap(u.ids,i,i+1)||changed;}});if(!changed)break;}
    // Keep the paternal uncle and his child on the paternal side beside the core couple.
    // This is a fixed visual ordering constraint, not a change to any family relationship.
    function placeBefore(first,second){
      const a=unitByID.get(first),b=unitByID.get(second);if(!a||!b||a.row!==b.row||a.lane!==b.lane)return;
      const cs=buckets[a.row].get(a.lane),ca=cs.find(c=>c.units.includes(a)),cb=cs.find(c=>c.units.includes(b));if(!ca||!cb)return;
      const putBefore=(list,x,y)=>{if(x===y)return;const from=list.indexOf(x);if(from<0)return;list.splice(from,1);list.splice(list.indexOf(y),0,x);};
      if(ca!==cb)putBefore(cs,ca,cb);else if(a!==b)putBefore(ca.units,a,b);else putBefore(a.ids,first,second);
    }
    placeBefore("sergey-uncle","viktor");placeBefore("sergey-children","kirill");
    // Put an archive comparison beside the recorded person, not in the middle of other lines.
    // Reorder only a distinct unknown cluster, without uniting it with the core household.
    const comparedRows=new Set();
    if(!detached)for(const e of same.filter(e=>e.type==="possible_identity")){
      const u1=unitByID.get(e.from),u2=unitByID.get(e.to);if(!u1||!u2||u1.lane!==u2.lane)continue;
      const cs=buckets[u1.row].get(u1.lane),c1=cs.find(q=>q.units.includes(u1)),c2=cs.find(q=>q.units.includes(u2));if(!c1||!c2||c1===c2)continue;
      const pure=c=>idsOf(c).every(id=>byID.get(id).branch==="unknown");
      if(pure(c1)===pure(c2))continue;const c=pure(c1)?c1:c2,d=c===c1?c2:c1,anchor=c===c1?e.to:e.from;
      {
        const anchorX=pos.get(anchor),xs=idsOf(d).map(id=>pos.get(id)),onLeft=anchorX-Math.min(...xs)<=Math.max(...xs)-anchorX;
        cs.splice(cs.indexOf(c),1);cs.splice(cs.indexOf(d)+(onLeft?0:1),0,c);rankRows();comparedRows.add(u1.row);
      }
    }
    rankRows();if(comparedRows.size)for(let ri=Math.min(...comparedRows)+1;ri<rows.length;ri++)bary(ri,-1);
    bestCost=cost();const base=new Map(pos);
    // Keep family zones stable in x while moving complete clusters toward their actual ancestors/descendants.
    function align(ri){for(const lane of laneKeys){const cs=buckets[ri].get(lane);if(!cs.length)continue;const b=bounds.get(lane),pools=[];let offset=0;
      const items=cs.map((c,i)=>{const left=pos.get(idsOf(c)[0])-nw/2,neighbors=idsOf(c).flatMap(id=>neigh.get(id).map(other=>pos.get(other)-(pos.get(id)-left))),origin=base.get(idsOf(c)[0])-nw/2,desired=neighbors.length?.8*avg(neighbors)+.2*origin:origin,w=clusterWidth(c),item={start:i,end:i,w:idsOf(c).length,val:desired-offset,offset};offset+=w+clusterGap;return item;});
      for(const item of items){pools.push({...item});while(pools.length>=2&&pools.at(-2).val>pools.at(-1).val){const a=pools.pop(),z=pools.pop();pools.push({start:z.start,end:a.end,w:a.w+z.w,val:(a.val*a.w+z.val*z.w)/(a.w+z.w)});}}
      const lo=b.lo,hi=b.hi-groupWidth(cs);for(const pool of pools){const v=Math.min(hi,Math.max(lo,pool.val));for(let i=pool.start;i<=pool.end;i++)assignCluster(cs[i],v+items[i].offset);}
    }}
    for(let n=0;n<12;n++){for(let ri=0;ri<rows.length;ri++)align(ri);for(let ri=rows.length-1;ri>=0;ri--)align(ri);}
    // Keep the 1919 archive wife to the right of the core couple; do not move their child.
    // Swap only the two display slots after alignment, leaving all relationships untouched.
    const wife="belyaeva-fekla-petr-wife-1919",wifeUnit=unitByID.get(wife);
    if(wifeUnit){
      const anchor=wifeUnit.ids.includes("vgd-60")?"vgd-60":wifeUnit.ids.includes("karluk-petr-stepanovich-1885")?"karluk-petr-stepanovich-1885":null;
      if(anchor&&pos.get(wife)<pos.get(anchor)){
        const x=pos.get(wife);pos.set(wife,pos.get(anchor));pos.set(anchor,x);
        const i=wifeUnit.ids.indexOf(wife),j=wifeUnit.ids.indexOf(anchor);[wifeUnit.ids[i],wifeUnit.ids[j]]=[wifeUnit.ids[j],wifeUnit.ids[i]];
      }
    }
    // Keep an adoptive couple at the edge of the documented sibling cohort. Otherwise the
    // biological parent bus spans over the unrelated partner, suggesting that partner is also
    // the parents' child. The whole pair still stays adjacent and the data remain untouched.
    for(const cluster of allClusters){if(cluster.units.length<2)continue;
      const units=new Set(cluster.units),candidates=[];
      for(const bus of buses.filter(b=>b.row===cluster.row-1&&b.type==="parent")){
        const members=new Set(bus.children.filter(id=>units.has(unitByID.get(id))));if(members.size<2)continue;
        for(const u of cluster.units){if(u.ids.length!==2)continue;const blood=u.ids.filter(id=>members.has(id));if(blood.length!==1)continue;
          if(!buses.some(b=>b.row===cluster.row&&b.type==="step_parent"&&u.ids.every(id=>b.parents.includes(id))&&b.edges.every(e=>e.origin==="family_adoption"&&e.status==="confirmed")))continue;
          candidates.push({unit:u,child:blood[0],partner:u.ids.find(id=>id!==blood[0])});}
      }
      if(candidates.length!==1)continue;const {unit,child,partner}=candidates[0],ids=idsOf(cluster),left=Math.min(...ids.map(id=>pos.get(id)))-nw/2,center=left+clusterWidth(cluster)/2;
      const otherChildren=[...new Set(g.edges.filter(e=>unit.ids.includes(e.from)&&["family_adoption","family_step_parent","family_care"].includes(e.origin)).map(e=>e.to))];
      const right=avg(otherChildren.map(id=>pos.get(id)))>=center;cluster.units=cluster.units.filter(u=>u!==unit);if(right){cluster.units.push(unit);unit.ids=[child,partner];}else{cluster.units.unshift(unit);unit.ids=[partner,child];}assignCluster(cluster,left);
    }
    // A chain of adoptive and biological co-parent pairs linked by a cross-marriage
    // must use adjacent slots. This avoids drawing spouses across unrelated people.
    for(const unit of allUnits){if(unit.ids.length<3||unit.ids.length>8)continue;
      const ids=new Set(unit.ids),adj=new Map(unit.ids.map(id=>[id,new Set()])),link=(a,b)=>{if(a!==b&&ids.has(a)&&ids.has(b)){adj.get(a).add(b);adj.get(b).add(a);}};
      const local=buses.filter(b=>b.row===unit.row&&b.parents.length===2&&b.parents.every(id=>ids.has(id)));
      const adop=new Map();for(const e of vertical.filter(e=>e.a===unit.row&&e.b>unit.row&&e.type==="step_parent"&&e.origin==="family_adoption"&&e.status==="confirmed"&&ids.has(e.from))){if(!adop.has(e.to))adop.set(e.to,[]);adop.get(e.to).push(e.from);}
      const pairs=[...adop.values()].filter(p=>p.length===2);if(!pairs.length||!local.some(b=>b.type==="parent"))continue;
      pairs.forEach(p=>link(...p));
      for(const e of same.filter(e=>e.a===unit.row&&e.type==="spouse"))link(e.from,e.to);
      for(const b of local)link(...b.parents);
      if([...adj.values()].some(s=>s.size>2)||[...adj.values()].filter(s=>s.size===1).length!==2)continue;
      let id=[...adj].find(([id,s])=>s.size===1)[0],chain=[];
      while(id&&!chain.includes(id)){chain.push(id);id=[...adj.get(id)].find(other=>!chain.includes(other));}
      if(chain.length!==unit.ids.length)continue;
      const slots=unit.ids.map(id=>pos.get(id)).sort((a,b)=>a-b),movement=xs=>xs.reduce((n,id,i)=>n+Math.abs(pos.get(id)-slots[i]),0);
      if(movement([...chain].reverse())<movement(chain))chain.reverse();
      unit.ids=chain;chain.forEach((id,i)=>pos.set(id,slots[i]));
    }
    // Pack the real silhouettes of adjacent family branches, not their single widest row.
    // Leave two card-widths in matching generations, automatically expanding with new records.
    if(!detached){
      const extents=new Map(laneKeys.map(l=>[l,rows.map((_,ri)=>{const ids=buckets[ri].get(l).flatMap(idsOf);return ids.length?{lo:Math.min(...ids.map(id=>pos.get(id)))-nw/2,hi:Math.max(...ids.map(id=>pos.get(id)))+nw/2}:null;})]));
      const shift=new Map(),gap=2*nw,byLane=l=>extents.get(l).filter(Boolean);
      for(const [i,l] of laneKeys.entries()){
        const cur=extents.get(l),min=Math.min(...byLane(l).map(x=>x.lo));
        let offset=pad-min;
        for(const prev of laneKeys.slice(0,i)){
          const before=extents.get(prev),d=shift.get(prev);
          for(let ri=0;ri<rows.length;ri++)if(cur[ri]&&before[ri])offset=Math.max(offset,before[ri].hi+d+gap-cur[ri].lo);
        }
        // Never allow whole-lane order to invert, even where their populated rows differ.
        if(i){const prev=laneKeys[i-1];offset=Math.max(offset,Math.min(...byLane(prev).map(x=>x.lo))+shift.get(prev)+gap-min);}
        shift.set(l,offset);
      }
      for(const c of allClusters){const dx=shift.get(c.lane);for(const id of idsOf(c))pos.set(id,pos.get(id)+dx);}
      for(const l of laneKeys){const d=shift.get(l),rs=byLane(l);bounds.set(l,{lo:Math.min(...rs.map(r=>r.lo))+d,hi:Math.max(...rs.map(r=>r.hi))+d});}
      ww=Math.max(...pos.values())+nw/2+pad;
    }
    // Keep these paternal collateral families below their recorded parents, not beside the root.
    // Move only isolated units into free space: other cards, links and lineage tones remain unchanged.
    const locallyPlaced=new Set();
    if(!detached){
      const moveBelow=(id,x)=>{const u=unitByID.get(id);if(!u||u.ids.length!==1||!Number.isFinite(x))return false;const row=rows[u.row],free=row.every(p=>p.id===id||Math.abs(pos.get(p.id)-x)>=nw+cardGap-0.01);if(!free)return false;pos.set(id,x);locallyPlaced.add(id);return true;};
      const father=pos.get("viktor"),mother=pos.get("svetlana");
      const moveHousehold=(id,target)=>{
        const u=unitByID.get(id);if(!u||!Number.isFinite(target))return;
        const c=buckets[u.row].get(u.lane).find(c=>c.units.includes(u));
        // Move only an entire isolated co-parent household and preserve two card widths
        // of clear space from neighboring family groups on the same row.
        if(!c||c.units.length!==1)return;const ids=new Set(u.ids),old=avg(u.ids.map(x=>pos.get(x))),dx=target-old,others=rows[u.row].filter(p=>!ids.has(p.id));
        const offsets=u.ids.map(x=>pos.get(x)-old),gap=3*nw,side=id==="anatoliy"?1:-1,near=side===1?mother:father;
        const fits=t=>offsets.every(o=>side*(t+o-near)>=nw/2&&others.every(p=>Math.abs(t+o-pos.get(p.id))>=gap-.01));
        // A fixed target may be occupied by an unrelated collateral. Choose the closest
        // free whole-household slot on the correct side, keeping the existing separation.
        const choices=[target,...offsets.flatMap(o=>others.flatMap(p=>[pos.get(p.id)-gap-o,pos.get(p.id)+gap-o]))];
        const chosen=choices.filter(t=>fits(t)).sort((a,b)=>Math.abs(a-target)-Math.abs(b-target))[0];
        if(Number.isFinite(chosen))for(const x of u.ids){pos.set(x,pos.get(x)+chosen-old);locallyPlaced.add(x);}
      };
      if(Number.isFinite(father)&&Number.isFinite(mother)){
        moveHousehold("galina",father-660);moveHousehold("anatoliy",mother+660);
        const moveCoreCluster=(id,target)=>{
          const u=unitByID.get(id),c=u&&buckets[u.row].get(u.lane).find(c=>c.units.includes(u));
          if(!c||!Number.isFinite(target))return false;
          const ids=idsOf(c),members=new Set(ids),dx=target-pos.get(id),others=rows[u.row].filter(p=>!members.has(p.id));
          if(!ids.every(x=>others.every(p=>Math.abs(pos.get(x)+dx-pos.get(p.id))>=3*nw)))return false;
          for(const x of ids){pos.set(x,pos.get(x)+dx);locallyPlaced.add(x);}return true;
        };
        // Shift the root's sibling household as a whole; keep the children of that
        // household aligned with their own parents rather than expanding its backdrop.
        if(moveCoreCluster(D.rootId,(father+mother)/2)){
          const kids=["vgd-23","vgd-24"],pair=["kristina","vgd-25"];
          if(kids.every(id=>Number.isFinite(pos.get(id)))&&pair.every(id=>Number.isFinite(pos.get(id))))
            moveCoreCluster(kids[0],avg(pair.map(id=>pos.get(id)))+(pos.get(kids[0])-avg(kids.map(id=>pos.get(id)))));
        }else moveBelow(D.rootId,(father+mother)/2);
      }
      const alex=pos.get("aleksandr-udartsev"),vlad=pos.get("vladimir-kazantsev"),gal=pos.get("galina");
      if(Number.isFinite(alex))moveBelow("maxim-udartsev-family",alex);
      if(Number.isFinite(vlad)||Number.isFinite(gal)){
        const x=Number.isFinite(vlad)?vlad:gal;
        if(moveBelow("sergey-uncle",x))moveBelow("sergey-children",x);
      }
    }
    const ordered=rows.map((_,ri)=>laneKeys.flatMap(l=>buckets[ri].get(l).flatMap(idsOf)).sort((a,b)=>pos.get(a)-pos.get(b)));

    // Keep household placement unchanged, but never let a possible identity projection
    // share any drawn segment with an ordinary relationship. Each visual class gets its
    // own route, parent/child ports and crossing gaps. This is purely a drawing choice.
    const drawingBuses=[];
    for(const household of buses){
      const byStyle=new Map();
      for(const edge of household.edges){const key=edge.projectedIdentity?"projected":"ordinary";if(!byStyle.has(key))byStyle.set(key,[]);byStyle.get(key).push(edge);}
      for(const edges of byStyle.values())drawingBuses.push({...household,id:drawingBuses.length,parents:[...new Set(edges.map(e=>e.from))].sort(),children:[...new Set(edges.map(e=>e.to))],edges});
    }

    // Each distinct family route gets its own port on a person card, even when the person
    // has children in several families. Shared paths are allowed ONLY within one actual bus.
    const topRefs=new Map(),bottomRefs=new Map(),portByKey=new Map();
    const cx=id=>Math.round(pos.get(id)-nw/2)+nw/2;
    const addRef=(table,id,key,aim)=>{if(!table.has(id))table.set(id,[]);if(!table.get(id).some(r=>r.key===key))table.get(id).push({key,aim});};
    for(const b of drawingBuses){const key="b"+b.id,childMean=avg(b.children.map(cx)),parentMean=avg(b.parents.map(cx));for(const p of b.parents)addRef(bottomRefs,p,key,childMean);for(const c of b.children)addRef(topRefs,c,key,parentMean);}
    for(let ri=0;ri<ordered.length;ri++){const ind=new Map(ordered[ri].map((id,i)=>[id,i]));for(const e of same.filter(e=>e.a===ri&&!e.suppressed)){
      if(Math.abs(ind.get(e.from)-ind.get(e.to))===1&&["spouse","sibling"].includes(e.type)){e.direct=true;continue;}
      const key="s"+e.i;addRef(topRefs,e.from,key,cx(e.to));addRef(topRefs,e.to,key,cx(e.from));
    }}
    // Multi-generation upbringing/adoption uses a local connector for each child and type.
    // Same pair can raise mother and granddaughter; the shared connector does not imply blood kinship.
    const localFamilies=new Map(),localEdgeKeys=new Map();
    for(const e of otherVertical){
      if(e.suppressed||e.a>=e.b||e.b-e.a<2||e.status!=="confirmed"||!["family_adoption","family_step_parent","family_care"].includes(e.origin))continue;
      const k=e.origin+"|"+e.to+"|"+e.a+"|"+e.b;if(!localFamilies.has(k))localFamilies.set(k,{key:"local"+e.i,edges:[],a:e.a,b:e.b,child:e.to});const family=localFamilies.get(k);family.edges.push(e);localEdgeKeys.set(e.i,family.key);
    }
    for(const f of localFamilies.values()){f.parents=[...new Set(f.edges.map(e=>e.from))];for(const id of f.parents)addRef(bottomRefs,id,f.key,cx(f.child));addRef(topRefs,f.child,f.key,avg(f.parents.map(cx)));}
    for(const e of otherVertical){if(e.suppressed||localEdgeKeys.has(e.i))continue;const upper=e.a<e.b?e.from:e.to,lower=upper===e.from?e.to:e.from,key="v"+e.i;addRef(bottomRefs,upper,key,cx(lower));addRef(topRefs,lower,key,cx(upper));}
    for(const [side,table] of [["t",topRefs],["b",bottomRefs]])for(const [id,refs] of table){
      refs.sort((a,b)=>a.aim-b.aim||a.key.localeCompare(b.key));const spacing=refs.length>1?Math.min(48,(nw-44)/(refs.length-1)):0;
      refs.forEach((r,i)=>portByKey.set(side+"|"+id+"|"+r.key,Math.round(cx(id)+(i-(refs.length-1)/2)*spacing)));
    }
    const port=(side,id,key)=>portByKey.get(side+"|"+id+"|"+key)??cx(id);

    // Independent buses have distinct trunk columns and separate parent-junction tracks.
    const joinTracks=[],gapTracks=levels.slice(0,-1).map((_,ri)=>{
      const bs=drawingBuses.filter(b=>b.row===ri),ports=[];
      for(const b of bs){const key="b"+b.id;b.parentXs=b.parents.map(id=>port("b",id,key));b.childXs=b.children.map(id=>port("t",id,key));for(const x of [...b.parentXs,...b.childXs])ports.push({x,b});}
      const columns=[],join=[];
      for(const b of bs){
        const aim=Math.round(avg(b.parentXs)),available=x=>ports.every(p=>p.b===b||Math.abs(p.x-x)>=10)&&columns.every(p=>Math.abs(p-x)>=12);
        let x=aim;
        for(let k=1;!available(x)&&k<=160;k++){const shift=Math.ceil(k/2)*12;x=aim+(k%2?shift:-shift);}
        b.cx=x;columns.push(x);b.lo=Math.min(x,...b.childXs);b.hi=Math.max(x,...b.childXs);
        const jlo=Math.min(x,...b.parentXs),jhi=Math.max(x,...b.parentXs);
        let j=join.findIndex(t=>t.every(q=>jhi+20<q.lo||jlo-20>q.hi));if(j<0)j=join.length;
        b.joinTrack=j;if(!join[j])join[j]=[];join[j].push({lo:jlo,hi:jhi,b});
      }
      joinTracks[ri]=join.length;
      const contains=(a,x)=>x>a.lo+3&&x<a.hi-3,pre=new Map(bs.map(b=>[b.id,new Map()]));
      for(const a of bs)for(const b of bs)if(a!==b){let v=0;if(contains(b,a.cx))v+=2;for(const x of b.childXs)if(contains(a,x))v+=1;if(v)pre.get(b.id).set(a.id,(pre.get(b.id).get(a.id)||0)+v);}
      const orderedBy=(cmp)=>{const todo=bs.slice(),out=[];while(todo.length){todo.sort((a,b)=>{const needs=x=>todo.reduce((n,t)=>n+(pre.get(x.id).get(t.id)||0),0),gain=x=>todo.reduce((n,t)=>n+(pre.get(t.id).get(x.id)||0),0);return cmp(a,b,needs,gain);});out.push(todo.shift());}return out;};
      const routeTracks=(order)=>{const tracks=[],assigned=new Map();for(const b of order){let track=0;for(const a of order){if(a===b)break;if((pre.get(b.id).get(a.id)||0)>0)track=Math.max(track,assigned.get(a.id)+1);}while(tracks[track]?.some(t=>!(b.hi+24<t.lo||b.lo-24>t.hi)))track++;assigned.set(b.id,track);if(!tracks[track])tracks[track]=[];tracks[track].push(b);}return {tracks,assigned};};
      // Count geometric intersections between actual independent family buses, including
      // the parent joining strokes. Select a deterministic channel order, not a new relation.
      const objective=plan=>{let count=0;const segments=new Map();for(const b of bs){const py=34+b.joinTrack*21,ty=58+join.length*21+plan.assigned.get(b.id)*32,ss=[];const add=(h,f,a,z)=>{if(a!==z)ss.push([h,f,Math.min(a,z),Math.max(a,z)]);};for(const x of b.parentXs){add(false,x,0,py);add(true,py,x,b.cx);}add(false,b.cx,py,ty);for(const x of b.childXs){add(true,ty,b.cx,x);add(false,x,ty,100000);}segments.set(b.id,ss);}
        for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){const hit=new Set();for(const a of segments.get(bs[i].id))for(const b of segments.get(bs[j].id)){if(a[0]===b[0]){if(a[1]===b[1]&&Math.min(a[3],b[3])-Math.max(a[2],b[2])>1)hit.add("overlap"+a[1]);continue;}const h=a[0]?a:b,v=a[0]?b:a;if(v[1]>=h[2]&&v[1]<=h[3]&&h[1]>=v[2]&&h[1]<=v[3])hit.add(v[1]+","+h[1]);}count+=hit.size;}
        return count*1000+plan.tracks.length;};
      const orders=[
        orderedBy((a,b,n,g)=>n(a)-n(b)||g(b)-g(a)||a.cx-b.cx),
        orderedBy((a,b,n,g)=>n(a)-n(b)||g(b)-g(a)||b.cx-a.cx),
        orderedBy((a,b,n,g)=>(n(a)-g(a))-(n(b)-g(b))||a.cx-b.cx),
        orderedBy((a,b,n,g)=>g(b)-g(a)||n(a)-n(b)||a.cx-b.cx)];
      let order=orders[0],best=routeTracks(order),score=objective(best);
      for(const proposal of orders.slice(1)){const p=routeTracks(proposal),s=objective(p);if(s<score){order=proposal;best=p;score=s;}}
      // Adjacent swaps are bounded and accepted only when the exact crossing objective improves.
      for(let pass=0;pass<2&&order.length<80;pass++){let changed=false;for(let i=0;i+1<order.length;i++){const proposal=order.slice();[proposal[i],proposal[i+1]]=[proposal[i+1],proposal[i]];const p=routeTracks(proposal),s=objective(p);if(s<score){order=proposal;best=p;score=s;changed=true;}}if(!changed)break;}
      for(const b of bs)b.track=best.assigned.get(b.id);
      return best.tracks.length;
    });
    const rowLanes=ordered.map((ids,ri)=>{
      const rs=same.filter(e=>e.a===ri&&!e.direct&&!e.suppressed),tracks=[];
      for(const e of rs){const key="s"+e.i,a=port("t",e.from,key),b=port("t",e.to,key),lo=Math.min(a,b),hi=Math.max(a,b);let t=tracks.findIndex(ts=>ts.every(x=>hi+18<x.lo||lo-18>x.hi));if(t<0)t=tracks.length;e.track=t;if(!tracks[t])tracks[t]=[];tracks[t].push({lo,hi,e});}
      return tracks.length;
    });
    let y=32;const rowY=[],rowTop=[],rowEnd=[];
    for(let i=0;i<levels.length;i++){rowTop[i]=y;rowY[i]=y+(rowLanes[i]?42+rowLanes[i]*28:24);rowEnd[i]=rowY[i]+nh;y=rowEnd[i]+(i<levels.length-1?Math.max(116,72+joinTracks[i]*21+gapTracks[i]*32):90);}
    const height=y,coords=new Map();ordered.forEach((ids,ri)=>ids.forEach(id=>coords.set(id,{x:Math.round(pos.get(id)-nw/2),y:rowY[ri],level:levels[ri],row:ri,w:nw,h:nh})));
    const edgeList=[];
    // All relation records retain their own paths; a genuinely shared family bus is intentional.
    for(const b of drawingBuses){const y1=rowEnd[b.row],y2=rowY[b.row+1],mid=b.cx,ty=y1+58+joinTracks[b.row]*21+(b.track||0)*32,py=y1+34+(b.joinTrack||0)*21,childMarked=new Set(),key="b"+b.id;
      for(const e of b.edges){const ax=port("b",e.from,key),bx=port("t",e.to,key),isQ=diagramQuestion(e),showQuestion=isQ&&!childMarked.has(e.to);if(showQuestion)childMarked.add(e.to);
        const d=`M${ax} ${y1} V${py} H${mid} V${ty} H${bx} V${y2}`;
        const qx=bx,qy=y2-(b.type==="step_parent"?32:18);
        edgeList.push({...e,d,qx,qy,busId:b.id,routeId:key,showQuestion});
      }
    }
    for(const e of same){if(e.suppressed){edgeList.push({...e,d:"",routeId:"suppressed"+e.i});continue;}const a=coords.get(e.from),b=coords.get(e.to),key="s"+e.i,ax=port("t",e.from,key),bx=port("t",e.to,key),l=a.x<=b.x?a:b,r=l===a?b:a;let d,qx,qy;if(e.direct){qx=(l.x+nw+r.x)/2;qy=l.y+nh/2;d=`M${l.x+nw} ${qy} H${r.x}`;}else{const ty=rowY[e.a]-24-e.track*28;d=`M${ax} ${a.y} V${ty} H${bx} V${b.y}`;qx=(ax+bx)/2;qy=ty;}edgeList.push({...e,d,qx,qy,routeId:key});}
    // The local corridor bypasses intermediate cards, not the whole pedigree. Keep distinct
    // routes for a confirmed adoptive relationship and for upbringing without legal adoption.
    const usedLocal=[],localGroups=[...localFamilies.values()].sort((a,b)=>a.a-b.a||a.b-b.b||cx(a.child)-cx(b.child));
    for(const [i,f] of localGroups.entries()){
      const parents=f.parents.map(id=>coords.get(id)),child=coords.get(f.child),x2=port("t",f.child,f.key),xs=f.parents.map(id=>port("b",id,f.key)),y1=parents[0].y+nh,y2=child.y,aim=avg([...xs,x2]);
      const blockers=[...coords.values()].filter(c=>c.row>f.a&&c.row<f.b),households=allClusters.filter(c=>c.row>f.a&&c.row<f.b).map(c=>{const xs=idsOf(c).map(id=>coords.get(id).x);return {x:Math.min(...xs)-17,w:Math.max(...xs)+nw-Math.min(...xs)+34};});
      // Prefer a free corridor BETWEEN households, not a narrow gap inside a sibling/couple group.
      // If the local lane is dense, fall back to a safe gap between individual cards.
      const choose=obstacles=>{const safe=x=>x>14&&x<ww-14&&obstacles.every(c=>x<c.x-11||x>c.x+c.w+11)&&usedLocal.every(u=>u.b<=f.a||u.a>=f.b||Math.abs(x-u.x)>14);return [Math.round(aim),...obstacles.flatMap(c=>[c.x-16,c.x+c.w+16]),...usedLocal.flatMap(u=>[u.x-21,u.x+21])].filter(safe).sort((a,b)=>Math.abs(a-aim)-Math.abs(b-aim))[0];};
      const side=choose(households)??choose(blockers)??ww-45-i*14;usedLocal.push({a:f.a,b:f.b,x:side});
      const top=y1+16+(i%3)*12,bottom=y2-18-(i%3)*12;
      for(const e of f.edges){const x1=port("b",e.from,f.key);edgeList.push({...e,d:`M${x1} ${y1}V${top}H${side}V${bottom}H${x2}V${y2}`,qx:side,qy:(y1+y2)/2,routeId:f.key});}
    }
    for(const [i,e] of otherVertical.entries()){
      if(e.suppressed){edgeList.push({...e,d:"",routeId:"suppressed"+e.i});continue;}if(localEdgeKeys.has(e.i))continue;
      const a=coords.get(e.from),b=coords.get(e.to),u=a.row<b.row?a:b,l=u===a?b:a,upper=u===a?e.from:e.to,lower=u===a?e.to:e.from,key="v"+e.i,x1=port("b",upper,key),x2=port("t",lower,key),y1=u.y+nh,y2=l.y;
      const blockers=[...coords.values()].filter(c=>c.row>u.row&&c.row<l.row),aim=(x1+x2)/2,oldSide=ww-45-i*14;
      const safe=x=>x>14&&x<ww-14&&blockers.every(c=>x<c.x-16||x>c.x+c.w+16)&&usedLocal.every(q=>q.b<=u.row||q.a>=l.row||Math.abs(x-q.x)>14);
      const sides=[oldSide,Math.round(aim),x1,x2,...blockers.flatMap(c=>[c.x-18,c.x+c.w+18])].filter(safe).sort((a,b)=>Math.abs(a-aim)-Math.abs(b-aim)).slice(0,20);
      if(!sides.includes(oldSide)&&safe(oldSide))sides.push(oldSide);
      const existing=edgeList.flatMap(segmentsOf),route=(x,t,z)=>({d:`M${x1} ${y1}V${t}H${x}V${z}H${x2}V${y2}`,qx:x,qy:(t+z)/2});
      const score=r=>{let distance=0,overlap=0;const hit=new Set();for(const a of segmentsOf({...e,...r})){distance+=a.hi-a.lo;for(const b of existing){if(a.horizontal===b.horizontal){if(a.fixed===b.fixed&&Math.min(a.hi,b.hi)-Math.max(a.lo,b.lo)>1)overlap+=1;continue;}const h=a.horizontal?a:b,v=a.horizontal?b:a;if(v.fixed>=h.lo&&v.fixed<=h.hi&&h.fixed>=v.lo&&h.fixed<=v.hi)hit.add(b.e.routeId+"|"+v.fixed+"|"+h.fixed);}}return overlap*100000+hit.size*1000+distance/10000;};
      let choice=route(oldSide,y1+17,y2-19),best=score(choice);
      for(const side of sides)for(const dt of [17,29,41])for(const dz of [19,31,43]){if(y1+dt>=y2-dz)continue;const r=route(side,y1+dt,y2-dz),s=score(r);if(s<best){choice=r;best=s;}}
      usedLocal.push({a:u.row,b:l.row,x:choice.qx});edgeList.push({...e,...choice,routeId:key});
    }

    // At every independent crossing (including a T-shaped contact), insert a short break in the
    // less certain line. The foreground line is uninterrupted, so no false junction is implied.
    // Cuts apply to the entire route, including all copies of its shared bus.
    function segmentsOf(e){let x=0,y=0,segments=[];for(const m of e.d.matchAll(/([MHV])\s*(-?\d+(?:\.\d+)?)(?:\s+(-?\d+(?:\.\d+)?))?/g)){let xx=x,yy=y;if(m[1]==="M"){x=Number(m[2]);y=Number(m[3]);continue;}if(m[1]==="H")xx=Number(m[2]);else yy=Number(m[2]);if(x!==xx||y!==yy){const horizontal=y===yy,fixed=horizontal?y:x,from=horizontal?x:y,to=horizontal?xx:yy;segments.push({x,y,xx,yy,e,horizontal,fixed,from,to,lo:Math.min(from,to),hi:Math.max(from,to)});}x=xx;y=yy;}return segments;}
    const allSegments=edgeList.flatMap(segmentsOf),unique=new Map();
    for(const a of allSegments){const key=[a.e.routeId,a.horizontal,a.fixed,a.lo,a.hi].join("|");if(!unique.has(key))unique.set(key,a);}
    const segs=[...unique.values()],cuts=new Map(),crossings=new Set(),overlaps=[];
    const keyOf=a=>[a.e.routeId,a.horizontal,a.fixed].join("|"),priority=e=>e.projectedIdentity?-2:e.type==="possible_identity"?-1:e.type==="family_link"?0:e.type==="sibling"?1:e.type==="step_parent"?2:e.type==="spouse"?4:3;
    const addCut=(a,point,radius=11)=>{const k=keyOf(a);if(!cuts.has(k))cuts.set(k,[]);cuts.get(k).push([point-radius,point+radius]);};
    for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){
      const a=segs[i],b=segs[j];if(a.e.routeId===b.e.routeId)continue;
      if(a.horizontal===b.horizontal){if(a.fixed===b.fixed){const lo=Math.max(a.lo,b.lo),hi=Math.min(a.hi,b.hi);if(hi-lo>1)overlaps.push([a,b,lo,hi]);}continue;}
      const h=a.horizontal?a:b,v=a.horizontal?b:a,x=v.fixed,y=h.fixed;
      if(x<h.lo||x>h.hi||y<v.lo||y>v.hi)continue;
      const hp=x>h.lo+12&&x<h.hi-12,vp=y>v.lo+12&&y<v.hi-12;
      const key=[h.e.routeId,v.e.routeId,x,y].join("|");if(crossings.has(key))continue;crossings.add(key);
      // Prefer a gap on a doubtful relation; otherwise use the line crossing the stem.
      const weak=priority(h.e)<priority(v.e)?h:priority(v.e)<priority(h.e)?v:h;
      const selected=weak===h?(hp?h:vp?v:h):(vp?v:hp?h:v);
      addCut(selected,selected.horizontal?x:y,11);
      // If the collision is at a bend on both routes, break both pieces of the weaker bend.
      if(!hp&&!vp){const point=selected.horizontal?{x,y}:{x,y},r=selected.e.routeId;for(const s of segs)if(s.e.routeId===r&&(s.horizontal?s.fixed===point.y&&point.x>=s.lo&&point.x<=s.hi:s.fixed===point.x&&point.y>=s.lo&&point.y<=s.hi))addCut(s,s.horizontal?x:y,11);}
    }
    // A rare exact overlap is never rendered as a single deceptive line. Its own route is
    // shifted during the port/channel allocation; keep any exceptional remainder separated.
    for(const [a,b,lo,hi] of overlaps){const weak=priority(a.e)<=priority(b.e)?a:b;addCut(weak,(lo+hi)/2,(hi-lo)/2+9);}
    const mergedCuts=new Map();
    for(const [key,ranges] of cuts){ranges.sort((a,b)=>a[0]-b[0]);const merged=[];for(const [lo,hi] of ranges){if(merged.length&&lo<=merged.at(-1)[1]+2)merged.at(-1)[1]=Math.max(hi,merged.at(-1)[1]);else merged.push([lo,hi]);}mergedCuts.set(key,merged);}
    function replayWithCuts(e){let d="",lastX=null,lastY=null;
      for(const a of segmentsOf(e)){
        const ranges=(mergedCuts.get(keyOf(a))||[]).filter(r=>r[1]>=a.lo&&r[0]<=a.hi),pieces=[];let at=a.lo;
        for(const [lo,hi] of ranges){const x=Math.max(a.lo,lo),y=Math.min(a.hi,hi);if(x>at)pieces.push([at,x]);at=Math.max(at,y);}
        if(at<a.hi)pieces.push([at,a.hi]);if(a.from>a.to)pieces.reverse().forEach(p=>p.reverse());
        for(const [from,to] of pieces){const fx=a.horizontal?from:a.fixed,fy=a.horizontal?a.fixed:from,tx=a.horizontal?to:a.fixed,ty=a.horizontal?a.fixed:to;
          if(lastX!==fx||lastY!==fy)d+=`M${fx} ${fy}`;d+=a.horizontal?` H${tx}`:` V${ty}`;lastX=tx;lastY=ty;
        }
      }
      if(d)e.d=d;
    }
    if(cuts.size)for(const e of edgeList)replayWithCuts(e);
    // Keep question marks away from the little crossing gaps.
    for(const e of edgeList.filter(diagramQuestion)){const h=mergedCuts.get([e.routeId,true,e.qy].join("|"))||[];if(h.some(r=>e.qx>=r[0]-8&&e.qx<=r[1]+8))e.qx+=26;}
    edgeList.sort((a,b)=>a.i-b.i);
    const laneRows=laneKeys.map(l=>[l,rows.map((_,ri)=>{const ids=buckets[ri].get(l).flatMap(idsOf).filter(id=>!locallyPlaced.has(id));if(!ids.length)return null;return {row:ri,lo:Math.min(...ids.map(id=>coords.get(id).x)),hi:Math.max(...ids.map(id=>coords.get(id).x+nw)),y:rowY[ri]};}).filter(Boolean)]);
    const householdGroups=allClusters.filter(c=>idsOf(c).length>1).map(c=>{const ids=idsOf(c),first=coords.get(ids[0]),last=coords.get(ids.at(-1)),tones=ids.map(id=>toneOf(people.get(id),detached,lanes)),tone=tones.every(t=>t===tones[0])?tones[0]:"core";return {x:first.x-17,y:first.y-14,w:last.x+nw-first.x+34,h:nh+28,title:"Семейная группа",tone,level:levels[c.row]};});
    const busCrossings=(()=>{let n=0;for(const a of drawingBuses)for(const b of drawingBuses)if(a.id<b.id&&a.row===b.row&&!a.parents.some(p=>b.parents.includes(p))){for(const c of a.children)for(const d of b.children)if(c!==d&&(a.cx-b.cx)*(pos.get(c)-pos.get(d))<0)n++;}return n;})();
    return {ww,height,coords,edges:edgeList,levels,rowY,rowTop,rowEnd,ordered,nw,nh,leftLabel,detached,householdGroups,cost:bestCost,busCrossings,buses:drawingBuses,lanes:[...bounds],laneRows,branchLanes:lanes,crossingGaps:crossings.size,overlapFallbacks:overlaps.length};
  }
  // A sibling relation remains in the family record. When a shared biological parent is
  // already connected to both cards, the parent bus expresses that kinship without a
  // misleading horizontal line resembling marriage. A step-parent alone does not qualify.
  function mapVisibleEdges(edges){
    const parents=new Map();for(const e of edges)if(e.type==="parent"&&!e.projectedIdentity){if(!parents.has(e.to))parents.set(e.to,new Set());parents.get(e.to).add(e.from);}
    return edges.filter(e=>e.type!=="sibling"||![...(parents.get(e.from)||[])].some(id=>parents.get(e.to)?.has(id)));
  }
  const relationKey=e=>[e.from,e.to,e.type].join("|");
  function familyRouteTo(id){
    if(!people.has(id)||!D?.rootId)return null;
    const adjacency=new Map(D.persons.map(p=>[p.id,[]]));
    for(const e of mapVisibleEdges(rels.filter(r=>r.type!=="possible_identity"))){adjacency.get(e.from)?.push({id:e.to,e});adjacency.get(e.to)?.push({id:e.from,e});}
    const dist=new Map([[D.rootId,0]]),prev=new Map(),queue=[D.rootId],done=new Set();
    const weight=e=>1+(e.type==="family_link"?4:e.type==="step_parent"?2:e.type==="spouse"?1.5:0)+(question(e)?2:0)+(e.status==="hypothesis"?.25:0);
    while(queue.length){queue.sort((a,b)=>(dist.get(a)||0)-(dist.get(b)||0));const u=queue.shift();if(done.has(u))continue;done.add(u);if(u===id)break;
      for(const {id:v,e} of adjacency.get(u)||[]){const d=dist.get(u)+weight(e);if(d<(dist.get(v)??Infinity)){dist.set(v,d);prev.set(v,{u,e});queue.push(v);}}
    }
    if(!dist.has(id))return null;
    const ids=[id],edges=[];let x=id;while(x!==D.rootId){const step=prev.get(x);if(!step)return null;edges.unshift(step.e);x=step.u;ids.unshift(x);}
    // A chain of biological parent links can still cross between unrelated co-parents.
    // Ascending again after descending to a child does not establish a common ancestor.
    let descended=false,crossedParents=false;
    for(let i=0;i<edges.length;i++){
      const e=edges[i];if(e.type!=="parent")continue;
      if(e.from===ids[i]&&e.to===ids[i+1])descended=true;
      else if(descended&&e.to===ids[i]&&e.from===ids[i+1])crossedParents=true;
    }
    return {ids,edges,target:id,uncertain:edges.some(question),mixed:crossedParents||edges.some(e=>["spouse","step_parent","family_link"].includes(e.type))};
  }
  // Highlight exactly the supplied direct family links, without inferring any new kinship.
  function nearFamilyFocus(id){
    if(!people.has(id))return null;
    const source=workingMapId(id)===id?workingRelations():rels;
    const edges=source.filter(e=>["parent","step_parent","spouse"].includes(e.type)&&(e.from===id||e.to===id));
    if(!edges.length)return null;
    const ids=[...new Set([id,...edges.map(e=>e.from===id?e.to:e.from)])];
    const parentCount=new Set(edges.filter(e=>e.type!=="spouse"&&e.to===id).map(e=>e.from)).size,
      spouseCount=new Set(edges.filter(e=>e.type==="spouse").map(e=>e.from===id?e.to:e.from)).size,
      childCount=new Set(edges.filter(e=>e.type!=="spouse"&&e.from===id).map(e=>e.to)).size;
    return {kind:"family",ids,edges,target:id,parentCount,spouseCount,childCount,uncertain:edges.some(e=>e.status==="hypothesis"||e.workingIdentityProjection),mixed:edges.some(e=>e.type==="step_parent")};
  }
  // Compare evidence from two separate records; this never creates a relationship or joins graphs.
  let comparisonData=null,comparisonMain=[];
  function mainComparisonPeople(){
    if(comparisonData!==D){comparisonData=D;comparisonMain=graph({hyp:true,identity:false}).nodes.slice().sort(sorted);}
    return comparisonMain;
  }
  const comparisonSurname=v=>surnameKey(v).replace(/(ов|ев|ин|ын)а$/u,"$1").replace(/ская$/u,"ский").replace(/цкая$/u,"цкий");
  function comparisonRows(p,q=""){
    const variants=nameVariants(p),keys=new Set(variants.map(v=>v.key)),surnames=new Set(variants.map(v=>comparisonSurname(v.surname)).filter(Boolean)),tokens=norm(q).split(/\s+/).filter(Boolean);
    const rows=[[],[],[]];
    for(const person of mainComparisonPeople()){
      const n=nameVariants(person),haystack=searchText(person)+" "+n.map(v=>v.key).join(" ");if(!tokens.every(t=>haystack.includes(t)))continue;
      const tier=n.some(v=>keys.has(v.key))?0:n.some(v=>surnames.has(comparisonSurname(v.surname)))?1:2;
      rows[tier].push(person);
    }
    rows[0].sort((a,b)=>Number(norm(simpleName(b))===norm(simpleName(p)))-Number(norm(simpleName(a))===norm(simpleName(p)))||sorted(a,b));
    return rows;
  }
  function comparisonOptions(p,q=""){
    const rows=comparisonRows(p,q),labels=["Совпадение имени и фамилии","Та же фамилия","Другие записи основного древа"];
    return '<option value="">Выберите запись</option>'+rows.map((r,i)=>r.length?`<optgroup label="${labels[i]}">${r.map(a=>`<option value="${esc(a.id)}">${esc(a.name+(dates(a)?" · "+dates(a):""))}</option>`).join("")}</optgroup>`:"").join("")+(rows.every(r=>!r.length)?'<option disabled>Нет записей по запросу</option>':"");
  }
  function compareList(title,items,limit=3){
    if(!items.length)return `<section class="compare-list"><h5>${esc(title)}</h5><p class="compare-empty">Нет сведений</p></section>`;
    return `<section class="compare-list"><h5>${esc(title)} <span>${items.length}</span></h5><ul>${items.slice(0,limit).map(a=>`<li>${a}</li>`).join("")}</ul>${items.length>limit?`<details class="compare-more"><summary>Ещё ${items.length-limit}</summary><ul>${items.slice(limit).map(a=>`<li>${a}</li>`).join("")}</ul></details>`:""}</section>`;
  }
  function comparisonCard(p,archive){
    const rlist=nearFamilyFocus(p.id)?.edges||[],records=[...new Set([...srcIDs(p),...rlist.flatMap(r=>list(r.evidence))])].map(id=>sources.get(id)).filter(Boolean),docs=personDocuments(p);
    const compareFamily=rlist.map(r=>{const relative=people.get(r.from===p.id?r.to:r.from);return relative?personButton(relative,`<small>${esc(relName(r,p.id))}${r.status==="hypothesis"?' · <b class="compare-question">гипотеза</b>':""}</small><strong>${esc(routeDisplayName(relative))}</strong>`,"compare-relative"):"";}).filter(Boolean);
    const compareSources=records.map(e=>{const url=urlOK(e.url);return url?`<a class="source-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a>`:`<span>${esc(e.title)}</span>`;});
    const compareDocs=docs.map(d=>{const src=docLocalPath(d.src),url=urlOK(d.sourceUrl||d.url),title=d.title||(isPhotoDocument(d)?"Фотография":"Документ");return src?`<button type="button" class="compare-document" data-doc-src="${esc(src)}" data-doc-title="${esc(title)}"${isPhotoDocument(d)?' data-doc-kind="photo"':""}>${icons.list}<span>${esc(title)}</span></button>`:url?`<a class="source-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>`:"";}).filter(Boolean);
    const place=archive&&isArchiveCandidate(p)?archivePlaceTitle(p.archiveCandidateGroup):archive&&isHistorical(p)?archivePlaceTitle(archivePlace({nodes:[p]})):"";
    return `<article class="compare-column ${archive?"compare-archive":"compare-main"}"><span class="compare-side">${archive?"Архивная запись":"Основное древо"}</span><h4>${personButton(p,esc(p.name),"compare-person")}</h4>${place?`<p class="compare-place">${esc(place)}</p>`:""}<p class="compare-years">${esc(dates(p)||"Даты пока не установлены")}</p>${compareList("Ближайшая семья",compareFamily,4)}${compareList("Источники записи и связей",compareSources,3)}${compareDocs.length?compareList("Документы",compareDocs,2):""}</article>`;
  }
  function comparisonPanel(p){
    if(mainComparisonPeople().some(a=>a.id===p.id))return "";
    const similar=comparisonRows(p)[0].length;
    return `<details class="profile-compare" data-compare-archive="${esc(p.id)}"><summary><span>Сопоставить с основным древом</span>${similar?`<small>${similar} ${plural(similar,"совпадение имени","совпадения имени","совпадений имени")}</small>`:""}</summary><p class="compare-note">Сравните имена, даты, родственников и источники. Совпадение имени само по себе не доказывает родство; записи остаются отдельными.</p><div class="compare-fields"><label>Найти запись<input type="search" data-compare-filter placeholder="Имя, фамилия или год" autocomplete="off" /></label><label>Запись основного древа<select data-compare-picker>${comparisonOptions(p)}</select></label></div><div class="compare-result" data-compare-result role="region" aria-label="Сопоставление записей"><p class="compare-empty">Выберите человека из основного древа, чтобы сравнить сведения рядом.</p></div></details>`;
  }
  function renderComparison(panel,baseId){
    const archive=people.get(panel?.dataset.compareArchive),base=people.get(baseId),out=$("[data-compare-result]",panel);if(!archive||!out)return;
    if(!base||!mainComparisonPeople().some(p=>p.id===base.id)){out.innerHTML='<p class="compare-empty">Выберите человека из основного древа, чтобы сравнить сведения рядом.</p>';return;}
    out.innerHTML=`<div class="compare-grid">${comparisonCard(archive,true)}${comparisonCard(base,false)}</div><p class="compare-footnote">Только сопоставление имеющихся сведений. Новая связь в древе не создаётся.</p>`;
  }
  function filterComparison(input){
    const panel=input.closest("[data-compare-archive]"),p=people.get(panel?.dataset.compareArchive),picker=panel&&$("[data-compare-picker]",panel);if(!p||!picker)return;
    const old=picker.value,rows=comparisonRows(p,input.value);picker.innerHTML=comparisonOptions(p,input.value);picker.value=rows.some(r=>r.some(a=>a.id===old))?old:"";renderComparison(panel,picker.value);
  }
  function routePanel(p){
    if(p.id===D.rootId)return "";
    const route=familyRouteTo(p.id);
    if(!route)return `<p class="profile-unlinked">Связь с Кириллом пока не установлена. ${isArchiveCandidate(p)?"На общем холсте эта архивная запись показана для сопоставления; родство не доказано.":"Эта запись хранится самостоятельно."}</p>`;
    const list=route.ids.map((id,i)=>{const a=people.get(id),r=route.edges[i-1];return `<li>${r?`<span class="route-kind">${esc(relName(r,route.ids[i-1]))}${question(r)?" · ?":""}</span>`:""}${personButton(a,esc(routeDisplayName(a)),"route-person")}</li>`;}).join("");
    return `<details class="profile-route"><summary><span>Путь к Кириллу</span><small>${route.edges.length} ${plural(route.edges.length,"переход","перехода","переходов")}${route.uncertain?" · есть гипотезы":""}</small></summary><ol class="route-list">${list}</ol><p>${route.mixed?"Путь по семейным связям: может проходить через брак, приёмную семью или другого родителя общего ребёнка. Сам по себе не доказывает кровное родство.":"Путь по имеющимся родственным связям."} ${route.uncertain?"Знак ? означает неподтверждённый переход.":""}</p><button class="profile-route-button" type="button" data-path-person="${esc(p.id)}">Выделить этот путь на древе</button></details>`;
  }
  const markerSVG=(e,i)=>diagramQuestion(e)&&e.showQuestion!==false?`<g class="ped-question" data-question="${i}" data-map-part="${e.history?"archive":"main"}" data-from="${esc(e.from)}" data-to="${esc(e.to)}" data-relation-type="${esc(e.type)}" transform="translate(${e.qx} ${e.qy})"><circle r="8.5"/><text y="3.5" text-anchor="middle">?</text><title>${esc(relName(e,e.to))} — требует проверки</title></g>`:"";
  function mapCard(p,c,detached,projection,branchLanes){const versions=projection?.recordsById.get(p.id)||[],recordCount=versions.length+1,working=versions.some(id=>workingMapId(id)===p.id),recordLabel=working?"Основная версия":versions.length?`${recordCount} ${plural(recordCount,"запись","записи","записей")} · ?`:"",twin=twinRecordLabel(p),role=p.id===D.rootId?"Ты":twin||p.role||"",archive=isArchiveCandidate(p)&&p.displayAsMainFamily!==true,displayRole=p.displayAsMainFamily===true?role.replace(/\s*·\s*архивная\s+(?:семья|запись)/iu,"").replace(/^архивный кандидат к /iu,"Кандидат к "):role,title=archive?(archiveCandidateLocation(p)?"Архив · "+archiveCandidateLocation(p):"Архивная запись"):displayRole.length>30?"":displayRole,tone=toneOf(p,detached,branchLanes),patronymic=recordLabel||twin||cardPatronymic(p),date=working?`${String(workingProfile(p).birth||"").startsWith("ок.")?"ок. ":""}${String(workingProfile(p).birth||"").match(/(?:1[4-9]|20)\d{2}/)?.[0]||"?"}${p.death?" – "+p.death+"?":""}`:mapDates(p),ordinal=cardOrdinal(p),name=(recordLabel||twin?simpleName(p):shortName(p)).replace(/, незаконнорождённый внук$/iu," · внебрачный внук"),nameSize=name.length>34?"ped-name-long":name.length>26?"ped-name-compact":"";
    // Duplicate short names receive a dedicated patronymic line rather than clipping into the role.
    const bits=`${!patronymic&&title?`<span class="ped-card-role">${esc(title)}</span>`:""}<strong class="ped-card-name">${esc(name).replaceAll("/","/<wbr>")}</strong>${patronymic?`<span class="ped-card-patronymic${patronymic.length>20?" ped-id-long":""}" title="${esc(patronymic)}">${esc(patronymic)}</span>`:""}${date?`<span class="ped-card-date" title="${esc(dates(p))}">${esc(date)}</span>`:""}${personDocuments(p).length?`<span class="ped-doc-mark" aria-label="Есть документы или фотографии">${icons.list}</span>`:""}`;
    return `<button type="button" class="map-card ped-card tone-${tone} ${working?"ped-working-identity":""} ${p.id===D.rootId?"ped-root":""} ${patronymic?"ped-disambiguated":""} ${archive?"ped-archive-candidate":""} ${recordLabel&&!working?"ped-projected-representative":""} ${nameSize}" data-node="${esc(p.id)}" data-map-part="${detached?"archive":"main"}" data-person="${esc(p.id)}" style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px" aria-label="${esc((twin?simpleName(p):p.name)+(recordLabel?", "+recordLabel+(working?", по 52 дворам ИР1903, не прямой акт":", возможное тождество не установлено"):"")+(ordinal&&!norm(p.name).includes(ordinal)?", "+ordinal:"")+(role?", "+role:"")+(dates(p)?", "+dates(p):""))}" title="${esc((twin?simpleName(p):p.name)+(recordLabel?" · "+recordLabel+(working?" · по 52 дворам ИР1903":" · архивная версия не подтверждена"):"")+(ordinal&&!norm(p.name).includes(ordinal)?" · "+ordinal:"")+(role?" · "+role:""))}">${bits}</button>`;
  }
  const layoutCache=new Map(),viewCache=new WeakMap();
  const isHistorical=p=>/^historical_/i.test(String(p?.researchGroup||""));
  function archivePlace(g){
    const keys=[...new Set(g.nodes.filter(isHistorical).map(p=>String(p.researchGroup).replace(/^historical_/i,"").replace(/_candidates$/i,"")))];
    if(keys.length===1)return keys[0];
    if(keys.includes("lushnikovo")&&g.nodes.some(p=>p.researchGroup==="historical_lushnikovo"))return "lushnikovo";
    return keys.length?"multi_"+keys.sort().join("_"):"other";
  }
  const V202_ARCHIVE_TITLES={kopylovo_avraam_family:"Копыловское · семья Авраамия",kopylov_prokopiy_1915:"Копыловы · семья Прокопия, 1915",kopylovo_grigory_1900_record:"Копыловское · Григорий, отдельная запись 1900",kopylovo_afanasiy_1901_record:"Копыловское · Афанасий, отдельная запись 1901",talmen_r677_анисимовский:"Анисимовский сельсовет · ГААК Р-677",talmen_r677_загайновский:"Загайновский сельсовет · ГААК Р-677",talmen_r677_казанцевский:"Казанцевский сельсовет · ГААК Р-677","talmen_r677_ново-троицкий":"Ново-Троицкий сельсовет · ГААК Р-677",talmen_r677_тальменский_район:"Тальменский район · ГААК Р-677",kalman_1917:"Калманское · перепись 1917",okulovo_1917:"Окуловское · перепись 1917",barnaul_udartsov_1849:"Барнаул · Ударцовы, 1849"};
  function archivePlaceTitle(key){
    if(key==="lushnikovo")return "Лушниково";
    if(Object.hasOwn(V202_ARCHIVE_TITLES,key))return V202_ARCHIVE_TITLES[key];
    if(key==="karluk_belyaev")return "Карлук · Беляевы (архивные семьи)";
    if(key==="kuda_latyshev")return "Куда · Латышевы (архивные семьи)";
    if(key==="bezbozhnoe")return "Безбожная (Новотроицкое) · Ударцевы";
    const dranish=key.match(/^dranishnikovo(?:_(\d{4}))?$/i);if(dranish)return "Дранишникова · "+(dranish[1]||"XIX век");
    if(key.startsWith("multi_"))return "Архивная семья · несколько мест";
    return "Исторические семьи · "+key.replaceAll("_"," ").replace(/^./,s=>s.toUpperCase());
  }
  const groupArchives=gs=>{const out=new Map();for(const g of gs){const key=archivePlace(g);if(!out.has(key))out.set(key,[]);out.get(key).push(g);}return out;};
  const archivePlaceOrder=(a,b)=>collator.compare(archivePlaceTitle(a),archivePlaceTitle(b))||collator.compare(a,b);
  // A research transition is only the existing Lushnikovo-to-Litvinov visual annotation.
  // Other villages have their own bounded territories and no visual or genealogical connection.
  function joinedLayout(main,history,candidates=[]){let match=mergedMemo.get(main);if(match&&match.history===history&&match.candidates.length===candidates.length&&match.candidates.every((g,i)=>g===candidates[i]))return match.value;const value=computeJoined(main,history,candidates);mergedMemo.set(main,{history,candidates,value});return value;}
  function computeJoined(main,history,candidates=[]){
    const base=pedigreeLayout(main,false),hist=history?.nodes?.length?pedigreeLayout(history,true):null;
    if(!hist&&!candidates.length)return {...base,sections:[{L:base,x:0,y:0,history:false,kind:"main"}],historicalIds:new Set(),villageRegions:[],candidateRegions:[]};
    const grouped=groupArchives(candidates),sections=[],candidateRegions=[],villageRegions=[];
    const anchor=base.coords.get("semyon-litvinov")||base.coords.get("prokopiy-litvinov");
    const family=anchor&&base.householdGroups.find(g=>g.x<=anchor.x&&g.x+g.w>=anchor.x+anchor.w&&g.y<=anchor.y&&g.y+g.h>=anchor.y+anchor.h);
    function columns(gs){
      const cs=gs.map(g=>({g,L:pedigreeLayout(g,true)})),cols=Array.from({length:Math.min(3,Math.max(1,Math.ceil(cs.length/3)))},()=>({items:[],height:0,width:0}));
      for(const c of cs){const col=cols.slice().sort((a,b)=>a.height-b.height)[0];col.items.push(c);col.height+=c.L.height+190;col.width=Math.max(col.width,c.L.ww);}
      return {cols,width:cs.length?cols.reduce((n,col)=>n+col.width,0)+Math.max(0,cols.length-1)*180:0};
    }
    function placeColumns(plan,key,x0,y0){
      const placed=[];let xx=x0;
      for(const col of plan.cols){let cy=y0;for(const c of col.items){
        const x=xx+(col.width-c.L.ww)/2,oldest=c.g.nodes.filter(p=>c.L.coords.get(p.id)?.row===0).sort(sorted)[0],name=oldest?routeDisplayName(oldest):"";
        sections.push({L:c.L,x,y:cy,history:true,kind:"candidate",place:key});
        const r={x:x-22,y:cy-72,w:c.L.ww+44,h:c.L.height+100,name,nodeId:oldest?.id,count:c.g.nodes.length,place:key,placeTitle:archivePlaceTitle(key)};
        candidateRegions.push(r);placed.push(r);cy+=c.L.height+190;
      }xx+=col.width+180;}
      return placed;
    }
    const boundsOf=(rs,pad=30)=>{const x=Math.min(...rs.map(r=>r.x))-pad,y=Math.min(...rs.map(r=>r.y))-pad,right=Math.max(...rs.map(r=>r.x+r.w))+pad,bottom=Math.max(...rs.map(r=>r.y+r.h))+pad;return {x,y,w:right-x,h:bottom-y};};
    let cursor=70, archiveY=65, columnRight=cursor;
    // Group independent archive villages into vertical shelves, rather than a single
    // enormous horizontal strip. The Lushnikovo research bridge remains beside the main tree.
    const maxArchiveColumnHeight=Math.max(4800,Math.min(8500,hist?.height||6200));
    for(const [key,gs] of [...grouped].filter(([key])=>key!=="lushnikovo").sort((a,b)=>archivePlaceOrder(a[0],b[0]))){
      const plan=columns(gs),estimatedHeight=Math.max(...plan.cols.map(c=>c.height),0)+112;
      if(archiveY>65&&archiveY+estimatedHeight>maxArchiveColumnHeight){cursor=columnRight+220;archiveY=65;columnRight=cursor;}
      const placed=placeColumns(plan,key,cursor+56,archiveY+180);
      if(!placed.length)continue;
      const b=boundsOf(placed,34);b.y=archiveY;b.h=Math.max(...placed.map(r=>r.y+r.h))+40-b.y;
      villageRegions.push({...b,key,title:archivePlaceTitle(key),count:gs.reduce((n,g)=>n+g.nodes.length,0),families:gs.length,outline:true});
      columnRight=Math.max(columnRight,b.x+b.w);archiveY=b.y+b.h+145;
    }
    cursor=columnRight+230;
    const histY=126,alignRow=hist?Math.max(0,hist.rowY.length-2):0;
    const lushPlan=columns(grouped.get("lushnikovo")||[]),lushPlaced=placeColumns(lushPlan,"lushnikovo",cursor,hist?histY+(hist.rowY[Math.max(0,alignRow-2)]||0)-40:245);
    let histRegion=null,bridge=null,litRegion=null,mainX,mainY;
    if(hist){
      const histX=cursor+(lushPlan.width?lushPlan.width+190:0);
      histRegion={x:histX-30,y:histY-88,w:hist.ww+60,h:hist.height+126};
      mainX=histRegion.x+histRegion.w+245;
      const targetAbsY=histY+hist.rowY[alignRow]+hist.nh/2;
      const targetLocalY=family?family.y+family.h/2:anchor?anchor.y+anchor.h/2:base.rowY[0];
      mainY=Math.max(60,targetAbsY-targetLocalY);
      const litRow=base.laneRows?.find(([n])=>n===0)?.[1]?.find(r=>r.row===anchor?.row),litLeft=mainX+(litRow?.lo||130)-32;
      const bridgeY=mainY+targetLocalY,histRight=histRegion.x+histRegion.w,bridgeCenter=(litLeft+histRight)/2;
      bridge={d:`M${histRight} ${bridgeY} H${litLeft}`,labelX:bridgeCenter,labelY:bridgeY-107,targetX:litLeft,targetY:bridgeY,markX:bridgeCenter,markY:bridgeY};
      // The adaptive branches may shift across generations; a full-height lane rectangle would enclose unrelated people.
      sections.push({L:hist,x:histX,y:histY,history:true,kind:"historical",place:"lushnikovo"});
    }else{
      mainX=cursor+(lushPlan.width?lushPlan.width+245:0);mainY=60;
    }
    const lushRegions=[...lushPlaced,...(histRegion?[histRegion]:[])];
    if(lushRegions.length){const b=boundsOf(lushRegions,24);villageRegions.push({...b,key:"lushnikovo",title:"Лушниково",count:(history?.nodes.length||0)+(grouped.get("lushnikovo")||[]).reduce((n,g)=>n+g.nodes.length,0),families:(grouped.get("lushnikovo")||[]).length+(hist?1:0),outline:false});}
    sections.push({L:base,x:mainX,y:mainY,history:false,kind:"main"});
    const coords=new Map(),edges=[],householdGroups=[];
    for(const sec of sections){
      for(const [id,c] of sec.L.coords)coords.set(id,{...c,x:c.x+sec.x,y:c.y+sec.y});
      for(const e of sec.L.edges)edges.push({...e,dx:sec.x,dy:sec.y,qx:e.qx+sec.x,qy:e.qy+sec.y,history:sec.history});
      for(const g of sec.L.householdGroups)householdGroups.push({...g,x:g.x+sec.x,y:g.y+sec.y,part:sec.history?"archive":"main"});
    }
    const allRegions=[histRegion,...candidateRegions,...villageRegions].filter(Boolean);
    const maxRight=Math.max(mainX+base.ww,...allRegions.map(r=>r.x+r.w)),maxBottom=Math.max(mainY+base.height,...allRegions.map(r=>r.y+r.h));
    return {...base,ww:maxRight+80,height:maxBottom+80,coords,edges,householdGroups,sections,historicalIds:new Set([...(history?.nodes||[]),...candidates.flatMap(c=>c.nodes)].map(p=>p.id)),histRegion,candidateRegions,villageRegions,litRegion,bridge};
  }
  function labelsForLayout(L,detached=false,dx=0,dy=0){
    const knownYears=L.ordered.map(ids=>ids.flatMap(id=>[...String(people.get(id)?.birth||"").matchAll(/(?:^|[^\d])((?:1[4-9]|20)\d{2})(?!\d)/g)].map(m=>Number(m[1]))).sort((a,b)=>a-b));
    const yearRange=(i)=>{const ys=knownYears[i];if(ys.length)return {text:ys[0]===ys.at(-1)?`≈ ${ys[0]}`:`≈ ${ys[0]}–${ys.at(-1)}`,inferred:false};const near=knownYears.map((years,j)=>({years,j})).filter(q=>q.years.length).sort((a,b)=>Math.abs(a.j-i)-Math.abs(b.j-i))[0];if(!near)return {text:"Даты неизвестны",inferred:true};const shift=(i-near.j)*28,from=Math.round((near.years[0]+shift-10)/10)*10,to=Math.round((near.years.at(-1)+shift+10)/10)*10;return {text:`≈ ${from}–${to}`,inferred:true};};
    return L.levels.map((d,i)=>{const first=L.coords.get(L.ordered[i][0]),years=yearRange(i);return `<span class="ped-row-label" data-map-part="${detached?"archive":"main"}" style="left:${dx+Math.max(12,first.x-140)}px;top:${dy+L.rowY[i]+5}px;width:120px"><strong>${esc(detached?`Поколение ${i+1}`:genName(d))}</strong><small class="ped-year-range" title="${years.inferred?"Ориентир от соседних поколений, не точная дата":"Диапазон известных годов рождения"}">${esc(years.text)}</small>${years.inferred?'<small class="ped-year-note">ориентир</small>':''}</span>`;}).join("");
  }
  const MAP_MODES={main:"Основное древо",archive:"Архивные семьи",all:"Все записи"};
  function modePartVisible(part,mode=state.mapMode){return mode==="all"||part===mode;}
  function mapPersonPart(L,id){return L.historicalIds?.has(id)?"archive":"main";}
  function modeBounds(L,mode=state.mapMode){let m=geomBounds.get(L);if(!m){m=new Map();geomBounds.set(L,m);}if(!m.has(mode))m.set(mode,computeBounds(L,mode));return m.get(mode);}
  function computeBounds(L,mode){
    const full={x:0,y:0,w:L.ww,h:L.height};if(mode==="all"||!L.sections)return full;
    if(mode==="main"){const s=L.sections.find(q=>q.kind==="main"||!q.history);return s?{x:s.x,y:s.y,w:s.L.ww,h:s.L.height}:full;}
    const rs=[L.histRegion,...(L.candidateRegions||[]),...(L.villageRegions||[])].filter(Boolean);if(!rs.length)return full;
    const x=Math.min(...rs.map(r=>r.x))-28,y=Math.min(...rs.map(r=>r.y))-28,right=Math.max(...rs.map(r=>r.x+r.w))+28,bottom=Math.max(...rs.map(r=>r.y+r.h))+28;
    return {x,y,w:right-x,h:bottom-y};
  }
  function modeCounts(L,mode=state.mapMode){
    const ids=[...L.coords.keys()].filter(id=>modePartVisible(mapPersonPart(L,id),mode)),set=new Set(ids);
    return {cards:ids.length,relationships:L.edges.filter(e=>set.has(e.from)&&set.has(e.to)).length,visibleRelationships:(L.visibleEdges||mapVisibleEdges(L.edges)).filter(e=>set.has(e.from)&&set.has(e.to)).length,archiveFamilies:L.sections?.filter(s=>s.history).length||0};
  }
  function applyModeVisibility(outer,L,includeDetached=true){
    if(!outer||!L)return;
    const mode=state.mapMode;outer.dataset.mapMode=mode;
    // Visibility is inherited from the canvas mode in CSS, not written to every card and edge.
    $$("button[data-map-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mapMode===mode)));
    const desc=$("#ped-mode-expl"),stats=$(".ped-stats"),count=modeCounts(L,mode),archive=modeCounts(L,"archive"),n=archive.archiveFamilies;
    if(stats)stats.innerHTML=mode==="archive"?`<strong>${count.cards} ${plural(count.cards,"карточка","карточки","карточек")}</strong><span>·</span><strong>${n} ${plural(n,"семья и роспись","семьи и росписи","семей и росписей")}</strong>`:mode==="all"?`<strong>${D.persons.length-identityAliasMap(rels,true).size} ${plural(D.persons.length-identityAliasMap(rels,true).size,"карточка","карточки","карточек")} · ${recordCount(D.persons.length)}</strong><span>·</span><strong>${rels.length} связей</strong>`:`<strong>${count.cards} ${plural(count.cards,"карточка","карточки","карточек")}</strong>${L.projection?`<span>· +${L.projection.aliases.size} ${plural(L.projection.aliases.size,"архивная версия","архивные версии","архивных версий")}</span>`:""}<span>·</span><strong>${count.relationships} ${L.projection?"линий":"связей"}</strong><span>·</span><span>${L.levels.length} поколений</span>`;
    if(desc)desc.textContent=mode==="archive"?`${archive.cards} карточек в ${n} самостоятельных семьях и росписях. Связь с Кириллом пока не установлена.`:mode==="all"?"Основное древо, самостоятельные архивные семьи и отдельные записи. Пётр и Наталия показаны по одной карточке: основная версия по ИР1903."+(L.bridge?" Пунктир к Лушниково не доказывает родство.":""):(rels.some(r=>r.type==="possible_identity")?"Компактный вид: «2 записи · ?» означает две отдельные записи. Бирюзовый пунктир — возможная связь, не доказанное родство. Прочие сопоставления раздельны в «Все записи». Пётр и Наталия: основная версия по ИР1903.":"Связанное с Кириллом древо, включая гипотезы ?. Отдельные архивные семьи скрыты.");
    const fit=$('[data-zoom="fit"]');if(fit)fit.textContent=mode==="archive"?"Весь архив":"Всё дерево";
    $$("[data-all-mode]").forEach(n=>n.hidden=mode!=="all");if(includeDetached){const section=$(".detached-section");if(section)section.hidden=mode!=="all";}
  }
  function changeMapMode(mode,camera=true,reset=true){
    if(!Object.hasOwn(MAP_MODES,mode))return;
    if(reset){state.pathFocus=null;state.branchFocus="all";}
    const rebuild=(state.mapMode==="main")!==(mode==="main")&&identityAliasMap().size>0;
    state.mapMode=mode;
    if(rebuild&&state.view==="tree"){
      const expanded=$(".pedigree-surface")?.classList.contains("ped-expanded");if(camera)state.mapScale=mode==="main"?"auto":"fit";
      treeView({centerRoot:camera});if(expanded){$(".pedigree-surface")?.classList.add("ped-expanded");const button=$("[data-expand-map]");button?.setAttribute("aria-pressed","true");button?.setAttribute("aria-label","Свернуть древо");const label=$(".ped-expand-label",button);if(label)label.textContent="Выйти";setMapScale($("#desktop-chart"),state.mapScale);}
      if(camera&&mode==="main")centerMapPerson(D.rootId,true);return;
    }
    const outer=$("#desktop-chart"),L=layoutCache.get("desktop-chart");if(!outer||!L)return;
    applyModeVisibility(outer,L,true);
    if(camera){state.mapScale=mode==="main"?"auto":"fit";setMapScale(outer,state.mapScale);if(mode==="main")centerMapPerson(D.rootId,true);}
    if(mode==="all")for(const [key] of layoutCache){if(key==="desktop-chart")continue;const canvas=document.getElementById(key);if(canvas&&canvas.clientWidth)setMapScale(canvas,"fit");}
    buildMiniMap(L,outer);applyBranchFocus(false);
  }
  function ensureMapPersonMode(id){
    id=workingMapId(id);
    if(identityAliasMap().has(id)&&state.mapMode!=="all")changeMapMode("all",false,false);
    const L=layoutCache.get("desktop-chart");if(!L?.coords.has(id)){if(state.mapMode!=="all")changeMapMode("all",false,false);return false;}
    const part=mapPersonPart(L,id);if(!modePartVisible(part))changeMapMode(part,false,false);return !!layoutCache.get("desktop-chart")?.coords.has(id);
  }

  // Semantic family titles: fixed screen-size overview, local labels at normal scale.
  const familyLabelMeta=new WeakMap(),familyLabelPaint=new WeakMap();
  const familyLanesMeta=[["Литвиновы · Бутаревы","Лушниково · Безменово"],["Казанцевы · Беляевы","Карлук"],["Ударцевы","Тальменка · со слов семьи"],["Казанцевы · Парфёновы","Куда"],["Парфёновы · Латышевы","Куда · Хомутово"],["Мартышенко · Копыловы · Зуевы","Хогот · Манзурка"],["Старковы","Место не установлено"],["Шарафановичи","Место не установлено"],["Архивные связи без определённой ветви","Место см. в карточках"]];
  function familySurname(id){const p=people.get(id);if(!p)return "";const name=shortName(p).replace(/[?,.]+$/u,"").trim(),words=name.split(/\s+/),last=words.at(-1)||"";if(words.length<2||/^дочь\b|неизвест/i.test(name)||patronymicToken(last)&&words.length===2&&!/(?:анович|енович|евич)$/iu.test(last)||!surnameLike(last))return "";if(/(?:енко|ых|их|ян|ук|ич)$/iu.test(last))return last;if(/(?:ова|ева|ина|ына)$/iu.test(last))return last.slice(0,-1)+"ы";if(/(?:ов|ев|ин|ын)$/iu.test(last))return last+"ы";if(/(?:ский|цкий|ская|цкая)$/iu.test(last))return last.slice(0,-2)+"ие";return last;}
  function familyNames(ids,limit=3){const counts=new Map();for(const id of ids){const n=familySurname(id);if(n)counts.set(n,(counts.get(n)||0)+1);}const v=[...counts].sort((a,b)=>b[1]-a[1]||collator.compare(a[0],b[0])).map(x=>x[0]);return v.slice(0,limit).join(" · ")||(ids.length===1?simpleName(people.get(ids[0])):"Семейная группа");}
  function familyPlaceLabel(key){if(Object.hasOwn(V202_ARCHIVE_TITLES,key))return V202_ARCHIVE_TITLES[key];const aliases={family_photo_unresolved:"Семейные фотографии · родство уточняется","anisimovo_voronkin_1919_andrei-grigoryevich":"Анисимово · 1919","anisimovo_voronkin_1919_ivan-evgenievich":"Анисимово · 1919","anisimovo_voronkin_1919_tikhon-ivanovich":"Анисимово · 1919","bayanday_monchik_archive":"Васильевский участок · Мончик","bayanday_parfemenko_archive":"Васильевский участок","bayanday_pavlyuchenko_archive":"Толстовский · Пономарёвский участки","bayanday_semen_parfemenko_archive":"Васильевский · Шаманский участки","bezbozhnoe_matvei_irina_1855":"Безбожная · 1855","bezbozhnoe_stefan_irina_1862_1867":"Безбожная · 1862–1867","bezmenovo":"Безменово","buranovo":"Бураново","dranishnikovo_bezbozhnaya_pershin_udartseva_1908":"Дранишникова · Безбожная","karluk_adrian_belyaev":"Карлук","karluk_derevin_agafiya":"Карлук","kopylov_khogot_mikhail_archive":"Хогот","kopylov_kopylovo-aleksey_archive":"Копыловская деревня","kopylov_kuret_mikhail_archive":"Куретская деревня","kuda_khlyzov_semen_mariya_family":"Куда · 1850–1857","kuda_parfentyev_house223_archive":"Куда · двор 223","litvinovsky_nikonov_denis_archive":"Литвиновский участок","lushnikovo_litvinov_sevastian_1924":"Лушниково · 1924","lylovskaya_kazakov_arkhip_daria":"Лыловская слобода","manzura_zuev_kirilov_1883_1884":"Манзурка · 1883–1884","manzura_zuev_konstantin_family":"Манзурка · Константин","manzura_zuev_sofron_family":"Манзурка · Софрон","urik_ovechkin_adrian_ivanov_family":"Урик","urik_shutkin_innokenty_mariamna":"Урик",bayanday_iustiniya_kochenkov_archive:"Баяндай",dranishnikovo_udartsev_kuznetsova_1908:"Дранишниково",koshelevo:"Кошелево",manzurka:"Манзурка",lushnikovo:"Лушниково",kuda_latyshev:"Куда",karluk_belyaev:"Карлук",bezbozhnoe:"Безбожная (Новотроицкое)",other:"Место не установлено",место_уточняется:"Место не установлено",Каменевское_Ударцевы:"Каменевское","Романово_Ново-Пяткова":"Романово · Ново-Пяткова"};if(aliases[key])return aliases[key];if(/^dranishnikovo(?:_\d+)?$/i.test(key||""))return "Дранишниково";if(!key||key.startsWith("multi_"))return "Несколько мест · см. карточки";return key.replaceAll("_"," ").replace(/^./u,v=>v.toUpperCase());}
  function bFor(L,ids){const a=ids.map(id=>L.coords.get(id)).filter(Boolean);if(!a.length)return null;const x=Math.min(...a.map(c=>c.x)),y=Math.min(...a.map(c=>c.y));return{x,y,w:Math.max(...a.map(c=>c.x+c.w))-x,h:Math.max(...a.map(c=>c.y+c.h))-y};}
  function familyLabelGroups(L){if(familyLabelMeta.has(L))return familyLabelMeta.get(L);const all=[...L.coords.keys()],groups=[],make=(id,ids,name,place,part,tone,rank,rect)=>{const b=rect||bFor(L,ids);return b&&{id,ids,name:name||familyNames(ids),place,part,tone,rank,b};};for(const sec of L.sections||[]){const ids=[...sec.L.coords.keys()];if(sec.kind==='main'){const lanes=new Map();for(const id of ids){const n=sec.L.branchLanes.get(id)??3;if(!lanes.has(n))lanes.set(n,[]);lanes.get(n).push(id);}for(const [n,list] of lanes){const meta=familyLanesMeta[n]||[familyNames(list),"Место не установлено"],g=make("lane:"+n,list,meta[0],meta[1],"main",(n===8?"unknown":branchToneByLane[n]||"core"),100);if(g)groups.push(g);}}else if(sec.kind==='historical'){const g=make("history",ids,familyNames(ids),"Лушниково · историческая роспись","archive","history",90);if(g)groups.push(g);}else{const g=make("candidate:"+ids[0],ids,familyNames(ids),familyPlaceLabel(sec.place),"archive","history",40);if(g)groups.push({...g,placeKey:sec.place});}}if(!L.sections){const g=make("detached",all,familyNames(all),"Место см. в карточках","archive","history",60);if(g)groups.push(g);}const villages=[];for(const r of L.villageRegions||[]){const members=groups.filter(g=>g.placeKey===r.key);if(!members.length)continue;const ids=members.flatMap(g=>g.ids),g=make("village:"+r.key,ids,familyNames(ids),familyPlaceLabel(r.key),"archive","history",70,{x:r.x,y:r.y,w:r.w,h:r.h});if(g)villages.push({...g,count:members.length});}const meta={groups,villages};familyLabelMeta.set(L,meta);return meta;}
  function familyNamesForRegion(L,r){return familyNames([...L.coords.keys()].filter(id=>{const c=L.coords.get(id);return c.x>=r.x&&c.x<r.x+r.w&&c.y>=r.y&&c.y<r.y+r.h}));}
  function familyTitle(name,place){return `<strong>${esc(name)}</strong><small>${esc(place)}</small>`;}
  function scheduleFamilyLabels(outer,L){const layer=$('.ped-overview-labels',outer);if(layer)layer.style.visibility='hidden';if(familyLabelPaint.has(outer))return;familyLabelPaint.set(outer,requestAnimationFrame(()=>{familyLabelPaint.delete(outer);if(outer.isConnected)drawFamilyLabels(outer,L);}));}
  function jumpFamilyLabel(outer,b,grouped){const w=outer.clientWidth,h=outer.clientHeight,fit=Math.min(.96,(w-54)/Math.max(1,b.w),(h-70)/Math.max(1,b.h)),s=grouped?Math.max(.10,Math.min(.48,fit)):Math.max(.56,fit);if(outer.id==='desktop-chart'){state.mapScale=s;state.pathFocus=null;state.branchFocus='all';applyBranchFocus(false);}renderCanvas(outer,s,w/2-(b.x+b.w/2)*s,h/2-(b.y+b.h/2)*s);}
  // At overview scale place quiet text directly above its own group only.
  function drawFamilyLabels(outer,L){
    const v=canvasView(outer);if(!v)return;const use=v.s<.50;outer.classList.toggle('semantic-overview',use);
    let layer=$('.ped-overview-labels',outer);if(!use){if(layer)layer.hidden=true;return;}
    if(!layer){layer=document.createElement('div');layer.className='ped-overview-labels';layer.setAttribute('aria-label','Названия семей и населённых пунктов');outer.append(layer);}layer.hidden=false;
    const mode=outer.id==='desktop-chart'?state.mapMode:'all',labels=[],obstacles=[],or=layer.getBoundingClientRect(),w=or.width,h=or.height;
    if(!w||!h){layer.replaceChildren();return;}
    const relative=r=>({x:r.left-or.left,y:r.top-or.top,w:r.width,h:r.height});
    const onScreen=r=>r.w>0&&r.h>0&&r.x+r.w>=0&&r.x<=w&&r.y+r.h>=0&&r.y<=h;
    for(const el of [$('#ped-minimap'),$('.ped-map-help')]){if(!el||!el.getClientRects().length||outer.id!=='desktop-chart')continue;const r=relative(el.getBoundingClientRect());if(onScreen(r))obstacles.push(r);}
    // CSS zoom rounds cards to real device pixels. Use their rendered boxes rather than theoretical layout coordinates.
    const cards=[...outer.querySelectorAll('.ped-card')].filter(el=>modePartVisible(el.dataset.mapPart,mode)).map(el=>relative(el.getBoundingClientRect())).filter(onScreen);
    const intersects=(a,b,gap)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
    const select=[...outer.querySelectorAll('.ped-lane-caption,.ped-candidate-title,.ped-history-title,.ped-village-title')].filter(el=>modePartVisible(el.dataset.mapPart,mode)).map(el=>{
      const r=relative(el.getBoundingClientRect()),name=el.querySelector('strong')?.textContent||'',place=el.querySelector('small')?.textContent||'',tone=[...el.classList].find(c=>c.startsWith('tone-'))?.slice(5)||'history',rank=el.classList.contains('ped-lane-caption')?100:el.classList.contains('ped-history-title')?90:el.classList.contains('ped-village-title')?60:40;return {name,place:place==='Место не установлено'||place==='Отдельные архивные семьи'?'':place,tone,rank,x:r.x,y:r.y};}).filter(g=>g.name&&g.x>=0&&g.x<=w&&g.y>=0&&g.y<=h).sort((a,b)=>b.rank-a.rank||a.y-b.y||a.x-b.x);
    // Measure the actual CSS text at its natural width. Hidden candidates are measured in one pass so reservations use real font metrics.
    layer.style.visibility='hidden';
    layer.innerHTML=select.map(g=>`<div class="ped-overview-label tone-${g.tone}" title="${esc(g.name+(g.place?' — '+g.place:''))}"><strong>${esc(g.name)}</strong>${g.place?`<small>${esc(g.place)}</small>`:''}</div>`).join('');
    const nodes=[...layer.children],sizes=nodes.map(el=>{const r=el.getBoundingClientRect();return {w:Math.ceil(r.width),h:Math.ceil(r.height)};});
    const margin=6,labelGap=6;
    for(let i=0;i<select.length;i++){
      const g=select[i],el=nodes[i],size=sizes[i],tw=size.w,th=size.h;
      if(tw>w-2*margin){el.remove();continue;}
      // Keep the text above its own anchor; shift only enough to stay inside the viewport edge.
      const clampLeft=at=>Math.round(Math.max(margin,Math.min(w-tw-margin,at))),left=clampLeft(g.x),top=Math.floor(g.y-th-4),rows=g.rank>=90?6:g.rank>=60?4:1;let chosen=null;
      // A slight sideways adjustment is preferable to a distant extra row. Lower-rank labels stay at their own anchor.
      const offsets=g.rank>=90?[0,-12,12,-24,24,-36,36]:[0];
      for(let row=0;row<rows&&!chosen;row++)for(const dx of offsets){const r={x:clampLeft(left+dx),y:top-row*(th+labelGap),w:tw,h:th};if(r.y>=margin&&r.y+r.h<=h-margin&&!labels.some(o=>intersects(r,o,labelGap))&&!obstacles.some(o=>intersects(r,o,4))&&!cards.some(o=>intersects(r,o,2))){chosen=r;break;}}
      if(!chosen){el.remove();continue;}
      labels.push(chosen);el.style.left=`${chosen.x}px`;el.style.top=`${chosen.y}px`;
    }
    layer.style.visibility='';
  }

  function drawDesktop(g,outer=$("#desktop-chart"),detached=false,history=null,candidates=[]){
    if(!outer||!g.nodes.length)return;
    const L=detached?pedigreeLayout(g,true):joinedLayout(g,history,candidates);L.projection=g.projection||null;L.visibleEdges=mapVisibleEdges(L.edges);layoutCache.set(outer.id,L);
    const rowLabels=detached?labelsForLayout(L,true):L.sections.map(sec=>labelsForLayout(sec.L,sec.history,sec.x,sec.y)).join("");
    const bands=L.householdGroups.map(group=>`<rect class="ped-household tone-${group.tone}" data-map-part="${group.part||(detached?"archive":"main")}" x="${group.x}" y="${group.y}" width="${group.w}" height="${group.h}" rx="15"/>`).join("");
    const region=(L.villageRegions||[]).filter(r=>r.outline).map(r=>`<rect class="ped-village-zone" data-map-part="archive" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="28"/>`).join("")+(L.histRegion?`<rect class="ped-history-zone" data-map-part="archive" x="${L.histRegion.x}" y="${L.histRegion.y}" width="${L.histRegion.w}" height="${L.histRegion.h}" rx="28"/>`:"")+(L.litRegion?`<rect class="ped-litvinov-zone" data-map-part="main" x="${L.litRegion.x}" y="${L.litRegion.y}" width="${L.litRegion.w}" height="${L.litRegion.h}" rx="28"/>`:"")+(L.candidateRegions||[]).map(r=>`<rect class="ped-candidate-zone" data-map-part="archive" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="24"/>`).join("");
    const heading=(L.villageRegions||[]).filter(r=>r.outline).map(r=>`<div class="ped-village-title" data-map-part="archive" style="left:${r.x+36}px;top:${r.y+21}px"><strong>${esc(familyNamesForRegion(L,r))}</strong><small>${esc(familyPlaceLabel(r.key))}</small></div>`).join("")+(L.histRegion?`<div class="ped-history-title" data-map-part="archive" style="left:${L.histRegion.x+32}px;top:${L.histRegion.y+16}px"><strong>${esc(familyNamesForRegion(L,L.histRegion))}</strong><small>Лушниково · самостоятельная роспись</small></div>`:"")+(L.litRegion?`<div class="ped-lane-title" data-map-part="main" style="left:${L.litRegion.x+36}px;top:${L.litRegion.y+12}px">Линия Литвиновых и Бутаревых</div>`:"")+(L.candidateRegions||[]).map(r=>`<div class="ped-candidate-title" data-map-part="archive" style="left:${r.x+24}px;top:${r.y+17}px"><strong>${esc(familyNamesForRegion(L,r))}</strong><small>${esc(familyPlaceLabel(r.place))}</small></div>`).join("");
    const laneNames=["Литвиновы · Бутаревы","Казанцевы · Беляевы","Ударцевы","Ближайшая семья","Парфеновы","Копыловы · Мартышенко","Старковы","Шарафановичи"];
    const mainSection=L.sections?.find(q=>q.kind==="main"||!q.history);
    const laneHeadings=!detached&&mainSection?(mainSection.L.laneRows||[]).map(([n,rs])=>{const r=rs[0];return r?`<span class="ped-lane-caption tone-${(n===8?"unknown":branchToneByLane[n]||"core")}" data-map-part="main" style="left:${mainSection.x+r.lo}px;top:${mainSection.y+r.y-51}px;max-width:${Math.max(218,Math.min(460,r.hi-r.lo))}px;">${familyTitle(familyLanesMeta[n]?.[0]||laneNames[n]||"Семейная ветвь",familyLanesMeta[n]?.[1]||"Место не установлено")}</span>`:"";}).join(""):"";
    const bridge=L.bridge?`<g class="ped-bridge" data-map-part="all" aria-label="Предполагаемая связь · промежуточные поколения не найдены"><path d="${L.bridge.d}"/><circle class="ped-bridge-end" cx="${L.bridge.targetX}" cy="${L.bridge.targetY}" r="6"/><g transform="translate(${L.bridge.markX} ${L.bridge.markY})"><circle r="20"/><text text-anchor="middle" y="7">?</text></g></g>`:"";
    const bridgeNote=L.bridge?`<div class="ped-bridge-note" data-map-part="all" style="left:${L.bridge.labelX}px;top:${L.bridge.labelY}px"><strong>Предполагаемая связь</strong><span>Промежуточные поколения не найдены</span><small>Переход между ветвями, не родительство</small></div>`:"";
    const paths=L.visibleEdges.map((e,i)=>{const a=people.get(e.from),b=people.get(e.to),historic=detached||e.history,tone=edgeTone(e,a,b,historic,L.branchLanes);return `<path data-edge="${i}" data-map-part="${e.history?"archive":"main"}" data-from="${esc(e.from)}" data-to="${esc(e.to)}" data-relation-type="${esc(e.type)}" class="ped-edge tone-${tone} type-${esc(e.type)} ${e.origin==="family_care"?"family-care-edge":""} ${diagramQuestion(e)?"uncertain":""} ${e.projectedIdentity?"projected-identity-edge":""}" transform="translate(${e.dx||0} ${e.dy||0})" d="${e.d}"><title>${esc((e.workingIdentityProjection?"Связь архивной основы · тождество — основная версия · ":e.projectedIdentity?"Возможная связь через сопоставление записей · ":"")+relName(e,e.to)+(edgeOrigin(e)?" · "+edgeOrigin(e):""))}</title></path>`;}).join("");
    const cards=[...g.nodes,...(history?.nodes||[]),...candidates.flatMap(c=>c.nodes)].sort((a,b)=>L.coords.get(a.id).y-L.coords.get(b.id).y||L.coords.get(a.id).x-L.coords.get(b.id).x).map(p=>mapCard(p,L.coords.get(p.id),detached||L.historicalIds?.has(p.id),L.projection,L.branchLanes)).join("");
    outer.innerHTML=`<div class="map-stage"><div class="map-inner ped-inner" style="width:${L.ww}px;height:${L.height}px">${rowLabels}${heading}${laneHeadings}<svg class="map-lines" width="${L.ww}" height="${L.height}" viewBox="0 0 ${L.ww} ${L.height}" aria-hidden="true">${region}${bands}${bridge}${paths}${L.visibleEdges.map(markerSVG).join("")}</svg>${bridgeNote}${cards}</div></div>`;
    focusMemo.delete(outer);outer.dataset.fullWidth=String(L.ww);outer.dataset.fullHeight=String(L.height);viewCache.delete(outer);
    if(!detached)applyModeVisibility(outer,L,false);
    setMapScale(outer,detached?"fit":state.mapScale);if(!detached){buildMiniMap(L,outer);applyBranchFocus(false);}
  }
  function detachedView(groups=disconnectedGraphs()){ if(!groups.length)return "";
    return `<section class="detached-section" aria-label="Отдельные записи"><div class="section-head"><div><h2>Отдельные записи</h2><p>Люди, для которых пока не установлена связь с семейным древом.</p></div></div>${groups.map((g,i)=>{const historic=g.nodes.some(p=>p.researchGroup==="historical_lushnikovo"),otherKarluk=g.nodes.some(p=>p.researchGroup==="karluk_other_family"),sedovoKoplov=g.nodes.some(p=>p.researchGroup==="koplov_sedovo_candidates"),title=sedovoKoplov?"Седовское · архивная семья Копыловых":otherKarluk?"Карлук · отдельная семья Казанцевых":historic?"Роспись Лушникова · XVII–XX века":g.nodes.length>1?"Отдельная семейная ветвь":"Отдельная запись";return `<article class="detached-group"><header><div><h3>${esc(familyNames(g.nodes.map(p=>p.id)))}</h3><small class="detached-family-place">${esc(sedovoKoplov?"Седовское":otherKarluk?"Карлук":historic?"Лушниково":g.nodes.map(archiveCandidateLocation).find(Boolean)||"Место не установлено")}</small><span>${g.nodes.length} карточек · ${g.edges.length} ${plural(g.edges.length,"связь","связи","связей")}</span></div>${g.nodes.length>1?`<div class="detached-controls"><button type="button" class="quiet-button" data-archive-zoom="out" data-chart="detached-chart-${i}" aria-label="Уменьшить масштаб исторического древа">−</button><button type="button" class="quiet-button" data-archive-zoom="fit" data-chart="detached-chart-${i}">Вписать</button><button type="button" class="quiet-button" data-archive-zoom="in" data-chart="detached-chart-${i}" aria-label="Увеличить масштаб исторического древа">+</button></div>`:""}</header>${sedovoKoplov?'<p class="historical-note">Возможная семья учителя Александра Осиповича; родство с Валентином не установлено.</p>':otherKarluk?'<p class="historical-note">Связь с основной ветвью не установлена.</p>':historic?'<p class="historical-note">Историческая роспись из того же села. Промежуточные поколения до Кирилла пока не установлены.</p>':""}${g.nodes.length>1?`<div class="ped-path-state detached-focus-bar" data-focus-canvas="detached-chart-${i}" hidden aria-live="polite"><div class="path-status-text"></div><div class="path-status-controls"><button type="button" data-center-focus hidden>К человеку</button><button type="button" data-fit-path>Вся семья</button><button type="button" data-clear-path>Снять выделение</button></div></div><div class="detached-chart tree-ground" id="detached-chart-${i}" tabindex="0" aria-label="Отдельная историческая схема"></div>`:`<div class="loose-grid">${personButton(g.nodes[0],cardBits(g.nodes[0]),"loose-person")}</div>`}</article>`;}).join("")}</section>`;
  }
  function mapJumpOptions(g,hist,candidates){
    const groups=[
      ["Ближайшая семья",[[D.rootId,"Кирилл"],["viktor","Родители"],["kristina","Кристина и её семья"]]],
      ["Отцовская линия",[["galina","Литвиновы и Бутаревы"],["semyon-litvinov","Семья Семёна Литвинова"],["aleksandr-udartsev","Ударцевы"],["vladimir-kazantsev","Линия Казанцевых (некровная)"],["pavel-kazantsev","Казанцевы · Карлук"],["vgd-59","Беляевы · Карлук"]]],
      ["Материнская линия",[["anatoliy","Парфеновы"],["irina","Копыловы и Никоновы"],["konstantin-martyshenko","Мартышенко"]]],
      ["Семья Старковых",[["vgd-26","Старковы"],["vgd-27","Шарафановичи"]]]
    ];
    const places=groupArchives(candidates);if(hist&&!places.has("lushnikovo"))places.set("lushnikovo",[]);
    for(const [key,gs] of [...places].sort((a,b)=>Number(b[0]==="lushnikovo")-Number(a[0]==="lushnikovo")||archivePlaceOrder(a[0],b[0]))){
      const h=[["@village:"+key,archivePlaceTitle(key)+" · обзор всех семей"]];
      if(hist&&key==="lushnikovo")h.push(["@history","Лушниково · историческая роспись"]);
      for(const g of gs){const oldest=g.nodes.filter(p=>g.depth.get(p.id)===Math.max(...g.depth.values())).sort(sorted)[0]||g.nodes[0];if(oldest)h.push(["@candidate:"+oldest.id,routeDisplayName(oldest)+" · "+g.nodes.length+" карт."]);}
      groups.push([archivePlaceTitle(key)+" · архив",h]);
    }
    const available=new Set(currentGraph.nodes.map(p=>p.id));
    const gen=[...new Set(g.depth.values())].sort((a,b)=>b-a).map(d=>{const ys=g.nodes.filter(p=>g.depth.get(p.id)===d).flatMap(p=>[...String(p.birth||"").matchAll(/(?:^|[^\d])((?:1[4-9]|20)\d{2})(?!\d)/g)].map(m=>Number(m[1]))).sort((a,b)=>a-b);return ["@gen:"+d,genName(d)+(ys.length?" · "+(ys[0]===ys.at(-1)?ys[0]:ys[0]+"–"+ys.at(-1)):"")];});
    groups.push(["Поколения",gen]);
    return groups.map(([title,items])=>{const choices=items.filter(([id])=>id.startsWith("@")||available.has(id));return choices.length?`<optgroup label="${esc(title)}">${choices.map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join("")}</optgroup>`:"";}).join("");
  }
  function jumpToLandmark(id){
    let outer=$("#desktop-chart"),L=layoutCache.get("desktop-chart");if(!id||!outer||!L)return;
    state.pathFocus=null;state.branchFocus="all";applyBranchFocus(false);
    if(id==="@history"){if(state.mapMode==="main")changeMapMode("archive",false,false);outer=$("#desktop-chart");L=layoutCache.get("desktop-chart");const r=L.histRegion;if(r){state.branchFocus="history";applyBranchFocus(false);const z=Math.max(.004,Math.min(.86,(outer.clientWidth-36)/r.w,(outer.clientHeight-36)/r.h));state.mapScale=z;renderCanvas(outer,z,outer.clientWidth/2-(r.x+r.w/2)*z,outer.clientHeight/2-(r.y+r.h/2)*z);}return;}
    if(id.startsWith("@village:")){if(state.mapMode==="main")changeMapMode("archive",false,false);outer=$("#desktop-chart");L=layoutCache.get("desktop-chart");const r=L.villageRegions?.find(q=>q.key===id.slice(9));if(r){state.branchFocus="history";applyBranchFocus(false);const z=Math.max(.004,Math.min(.86,(outer.clientWidth-36)/r.w,(outer.clientHeight-36)/r.h));state.mapScale=z;renderCanvas(outer,z,outer.clientWidth/2-(r.x+r.w/2)*z,outer.clientHeight/2-(r.y+r.h/2)*z);}return;}
    if(id.startsWith("@candidate:")){if(state.mapMode==="main")changeMapMode("archive",false,false);outer=$("#desktop-chart");L=layoutCache.get("desktop-chart");const r=L.candidateRegions?.find(q=>q.nodeId===id.slice(11));if(r){state.branchFocus="history";applyBranchFocus(false);const z=Math.max(.004,Math.min(.86,(outer.clientWidth-36)/r.w,(outer.clientHeight-36)/r.h));state.mapScale=z;renderCanvas(outer,z,outer.clientWidth/2-(r.x+r.w/2)*z,outer.clientHeight/2-(r.y+r.h/2)*z);}return;}
    if(id.startsWith("@gen:")){if(state.mapMode==="archive")changeMapMode("main",false,false);outer=$("#desktop-chart");L=layoutCache.get("desktop-chart");const level=Number(id.slice(5)),main=L.sections?.find(sec=>sec.kind==="main"||!sec.history),v=canvasView(outer),x=v?(v.w/2-v.x)/v.s:0;const matches=[...main?.L.coords.entries()||[]].filter(([,c])=>c.level===level).sort((a,b)=>Math.abs(a[1].x+main.x-x)-Math.abs(b[1].x+main.x-x));id=matches[0]?.[0];}
    if(!id||!ensureMapPersonMode(id))return;outer=$("#desktop-chart");L=layoutCache.get("desktop-chart");
    if(Number(outer.dataset.scale)<.6){state.mapScale=.86;setMapScale(outer,.86);}
    centerMapPerson(id,true);
  }
  function focusCanvasFor(id){
    if(!id)return null;
    for(const [key,L] of layoutCache){if(L.coords.has(id)){const outer=document.getElementById(key);if(outer)return outer;}}
    return null;
  }
  function updatePathBanner(){
    const route=state.pathFocus,active=focusCanvasFor(route?.target);
    for(const el of [$("#ped-path-state"),...$$("[data-focus-canvas]")].filter(Boolean)){
      const canvasId=el.dataset.focusCanvas||"desktop-chart",show=!!route&&active?.id===canvasId;el.hidden=!show;
      if(!show)continue;
      const p=people.get(route.target),near=route.kind==="family";
      const title=near?`Ближайшая семья: ${routeDisplayName(p)}`:`Путь: Кирилл · ${routeDisplayName(p)}`;
      const counts=near?[route.parentCount?`${route.parentCount} ${plural(route.parentCount,"родитель","родителя","родителей")}`:"",route.spouseCount?`${route.spouseCount} ${plural(route.spouseCount,"супруг(а)","супруга","супругов")}`:"",route.childCount?`${route.childCount} ${plural(route.childCount,"ребёнок","ребёнка","детей")}`:""].filter(Boolean).join(" · "):`${route.edges.length} ${plural(route.edges.length,"переход","перехода","переходов")}`;
      $(".path-status-text",el).innerHTML=`<strong>${esc(title)}</strong><span>${esc(counts)}${route.uncertain?" · есть неподтверждённые связи":""}${route.mixed?" · не только кровная линия":""}</span>`;
      const center=$("[data-center-focus]",el);if(center)center.hidden=!near;
      const fit=$("[data-fit-path]",el);if(fit)fit.textContent=near?"Вся семья":"Весь путь";
      const clear=$("[data-clear-path]",el);if(clear)clear.textContent="Снять выделение";
    }
  }
  function fitFamilyPath(){
    const route=state.pathFocus,outer=focusCanvasFor(route?.target),L=layoutCache.get(outer?.id);if(!route||!outer||!L)return;
    const cs=route.ids.map(id=>L.coords.get(id)).filter(Boolean);if(!cs.length)return;
    const px=route.kind==="family"?64:125,py=route.kind==="family"?52:100;
    const x0=Math.min(...cs.map(c=>c.x))-px,x1=Math.max(...cs.map(c=>c.x+c.w))+px,y0=Math.min(...cs.map(c=>c.y))-py,y1=Math.max(...cs.map(c=>c.y+c.h))+py;
    const s=Math.max(.004,Math.min(.95,(outer.clientWidth-34)/(x1-x0),(outer.clientHeight-34)/(y1-y0)));if(outer.id==="desktop-chart")state.mapScale=s;renderCanvas(outer,s,outer.clientWidth/2-(x0+x1)/2*s,outer.clientHeight/2-(y0+y1)/2*s);
  }
  function centerFamilyTarget(){
    const id=state.pathFocus?.target,outer=focusCanvasFor(id);if(!outer)return;
    const scale=outer.clientWidth<600?.86:.95;if(outer.id==="desktop-chart")state.mapScale=scale;
    setMapScale(outer,scale);centerCanvasPerson(outer,id,false);
  }
  function clearFamilyFocus(){state.pathFocus=null;state.branchFocus="all";applyBranchFocus(false);}
  function showNearFamily(id){
    id=workingMapId(id);
    const selection=nearFamilyFocus(id);if(!selection)return;
    const alreadyTree=state.view==="tree"&&layoutCache.has("desktop-chart")&&$("#desktop-chart");
    state.pathFocus=selection;state.branchFocus="all";hidePerson();canGoBack=false;history.replaceState(null,"","#tree");if(!alreadyTree)go("tree");
    requestAnimationFrame(()=>{
      if(selection.ids.some(a=>identityAliasMap().has(a))&&state.mapMode!=="all")changeMapMode("all",false,false);
      ensureMapPersonMode(id);const outer=focusCanvasFor(id);if(!outer)return;
      if(outer.id!=="desktop-chart"){if(state.mapMode!=="all")changeMapMode("all",false,false);const surf=$(".pedigree-surface");if(surf?.classList.contains("ped-expanded"))$("[data-expand-map]")?.click();}
      state.focusId=id;applyBranchFocus(false);fitFamilyPath();
      if(outer.id!=="desktop-chart")outer.scrollIntoView({block:"center",behavior:"instant"});
      const selected=$$(".ped-card",outer).find(n=>n.dataset.node===id);selected?.focus({preventScroll:true});
    });
  }
  function treeView({centerRoot=true}={}){
    chartObserver?.disconnect();chartObserver=null;layoutCache.clear();
    const full=graph({hyp:true,archiveSplit:true}),g=compactGraph(full,state.mapMode!=="main"),allGroups=disconnectedGraphs(),hist=allGroups.find(h=>h.nodes.some(p=>p.researchGroup==="historical_lushnikovo")),candidates=allGroups.filter(h=>h!==hist&&h.nodes.some(isHistorical)),groups=allGroups.filter(h=>h!==hist&&!candidates.includes(h));currentGraph={...g,nodes:[...g.nodes,...(hist?.nodes||[]),...candidates.flatMap(c=>c.nodes)],edges:[...g.edges,...(hist?.edges||[]),...candidates.flatMap(c=>c.edges)]};const levels=new Set(g.depth.values()).size;
    const options=D.persons.slice().sort(sorted).map(p=>`<option value="${esc(p.name)}" data-id="${esc(p.id)}"></option>`).join("");
    app.innerHTML=header("Родословное древо","Откройте любую карточку, чтобы узнать историю человека, его родственные связи и документы.")+
      `<section class="tree-surface pedigree-surface" aria-label="Интерактивная схема семьи"><div class="ped-modebar"><div class="ped-mode-switch" role="group" aria-label="Какие семьи показывать">${Object.entries(MAP_MODES).map(([v,label])=>`<button type="button" data-map-mode="${v}" aria-pressed="${state.mapMode===v}">${esc(label)}</button>`).join("")}</div><p id="ped-mode-expl" class="ped-mode-expl" aria-live="polite"></p></div><div class="ped-top"><div class="ped-stats"><strong>${currentGraph.nodes.length} ${plural(currentGraph.nodes.length,"карточка","карточки","карточек")}</strong><span>·</span><strong>${currentGraph.edges.length} связей</strong><span>·</span><span>${levels} поколений${hist?" + история":""}</span></div><div class="segmented ped-branches" role="group" aria-label="Подсветить ветвь">${Object.entries(hist||candidates.length?{...treeToneNames,history:"Архивы"}:treeToneNames).map(([v,t])=>`<button type="button" data-branch-focus="${v}" aria-pressed="${state.branchFocus===v}">${esc(t)}</button>`).join("")}</div></div><div class="ped-toolbar"><div class="ped-find"><label class="sr" for="map-find">Найти человека на древе</label><input id="map-find" list="map-names" placeholder="Имя или фамилия" autocomplete="off"><datalist id="map-names">${options}</datalist><button type="button" data-map-search aria-label="Найти на схеме">${icons.search}</button><div id="map-search-results" class="map-search-results" hidden aria-live="polite"></div></div><label class="ped-jump"><span class="sr">Перейти к ветви или поколению</span><select id="ped-jump"><option value="">К ветви / поколению</option>${mapJumpOptions(g,hist,candidates)}</select></label><div class="zoom-tools" role="group" aria-label="Масштаб и вид"><button type="button" class="quiet-button ped-mobile-options" data-tree-tools aria-expanded="false">Поиск и ветки</button><button type="button" data-zoom="out" class="zoom-button" aria-label="Уменьшить масштаб">−</button><button type="button" data-zoom="reset" class="zoom-button zoom-value" aria-label="Вернуть исходный масштаб">100%</button><button type="button" data-zoom="in" class="zoom-button" aria-label="Увеличить масштаб">+</button><button type="button" data-zoom="fit" class="quiet-button fit-button">Всё дерево</button><button type="button" class="quiet-button root-button" data-center-root>Ко мне</button><button type="button" class="quiet-button expand-button" data-expand-map aria-label="Развернуть древо" aria-pressed="false"><span class="ped-expand-label">На весь экран</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg></button></div></div><div id="ped-path-state" class="ped-path-state" hidden aria-live="polite"><div class="path-status-text"></div><div class="path-status-controls"><button type="button" data-center-focus hidden>К человеку</button><button type="button" data-fit-path>Весь путь</button><button type="button" data-clear-path>Снять выделение</button></div></div><div class="ped-viewport"><div class="desktop-chart" id="desktop-chart" tabindex="0" aria-label="Свободный холст. Перетаскивайте мышью или пальцем, увеличивайте колесом или щипком. Стрелки перемещают холст."></div><div class="ped-minimap" id="ped-minimap" aria-label="Обзор всего древа"><div class="mini-heading"><span>Обзор древа</span><button type="button" data-minimap aria-label="Свернуть обзор">−</button></div><div class="mini-content"></div></div><span class="ped-map-help">Удерживайте и перемещайте · колесо — масштаб</span></div><div class="ped-footer"><div class="ped-legend" aria-label="Обозначения"><span><i class="legend-line"></i>Семейная связь</span><span class="ped-lineage-legend" aria-label="Цвета семейных ветвей"><i class="legend-paternal-gf"></i>Дед по отцу</span><span class="ped-lineage-legend"><i class="legend-paternal-gm"></i>Бабушка по отцу</span><span class="ped-lineage-legend"><i class="legend-maternal-gf"></i>Дед по матери</span><span class="ped-lineage-legend"><i class="legend-maternal-gm"></i>Бабушка по матери</span><span class="ped-lineage-legend"><i class="legend-paternal-bio"></i>Ударцевы · отдельная линия</span><span><i class="legend-question">?</i>Требует проверки</span><span><i class="legend-marriage"></i>Брак</span><span><i class="legend-step"></i>Некровная линия</span>${rels.some(r=>r.origin==="family_care")?'<span><i class="legend-care"></i>Воспитание (не удочерение)</span>':""}<span><i class="legend-research"></i>Гипотеза</span>${rels.some(r=>r.type==="possible_identity")?'<span><i class="legend-identity"></i>Сопоставление · не доказанное родство</span>':""}${hist?'<span data-all-mode><i class="legend-bridge"></i>Неустановленный переход</span>':""}</div><p>Связи братьев и сестёр с общими родителями показаны через родителей. Основания связей указаны в карточках.${hist?'<span data-all-mode> Пунктир к Лушниково не доказывает родство.</span>':""}</p></div></section>${detachedView(groups)}`;
    drawDesktop(g,$("#desktop-chart"),false,hist,candidates);permitPan($("#desktop-chart"));
    groups.forEach((sg,i)=>{const el=$(`#detached-chart-${i}`);if(el){drawDesktop(sg,el,true);permitPan(el);}});
    applyModeVisibility($("#desktop-chart"),layoutCache.get("desktop-chart"),true);applyBranchFocus(false);
    // A rebuild for an explicit search/family focus must not queue a later jump to Kirill.
    if(centerRoot&&state.mapScale==="auto"&&state.mapMode!=="archive"){
      const outer=$("#desktop-chart"),initialView=canvasView(outer);
      requestAnimationFrame(()=>{if(outer===$("#desktop-chart")&&canvasView(outer)===initialView)centerMapPerson(D.rootId,false);});
    }
    if("ResizeObserver" in window){chartObserver=new ResizeObserver(()=>{const el=$("#desktop-chart"),v=canvasView(el);if(!el||!v||dlg.open)return;if(v.w!==el.clientWidth||v.h!==el.clientHeight){setMapScale(el,v.mode==="fit"?"fit":v.s);}});chartObserver.observe($("#desktop-chart"));}
  }
  function canvasView(outer){return viewCache.get(outer);}
  function renderCanvas(outer,s,x,y,mode="manual"){
    const L=layoutCache.get(outer?.id);if(!L)return;
    const inner=$(".map-inner",outer);if(!inner)return;
    const w=outer.clientWidth,h=outer.clientHeight,B=modeBounds(L,outer.id==="desktop-chart"?state.mapMode:"all");
    s=Math.max(.004,Math.min(2.4,s));
    // Allow ample free space around the tree, but never let it disappear completely.
    x=Math.max(70-(B.x+B.w)*s,Math.min(w-70-B.x*s,x));y=Math.max(70-(B.y+B.h)*s,Math.min(h-70-B.y*s,y));
    viewCache.set(outer,{s,x,y,w,h,mode});outer.dataset.scale=String(s);outer.dataset.panX=String(x);outer.dataset.panY=String(y);
    // CSS zoom lays out real text and SVG at the current device-pixel scale rather than scaling a massive cached texture.
    if(window.CSS?.supports?.("zoom","1")){
      inner.style.zoom=String(s);inner.style.left=`${x/s}px`;inner.style.top=`${y/s}px`;inner.style.transform="none";
    }else{inner.style.zoom="";inner.style.left="0px";inner.style.top="0px";inner.style.transform=`translate(${x}px,${y}px) scale(${s})`;}
    outer.classList.toggle("map-fit",mode==="fit");
    scheduleFamilyLabels(outer,L);
    if(outer.id==="desktop-chart"){
      const valueButton=$(".zoom-value");if(valueButton)valueButton.textContent=`${Math.round(s*100)}%`;
      const zOut=$('[data-zoom="out"]'),zIn=$('[data-zoom="in"]');if(zOut)zOut.disabled=s<=.005;if(zIn)zIn.disabled=s>=2.39;
      const help=$(".ped-map-help");if(help)help.textContent=mode==="fit"?"Всё дерево · увеличьте колесом или двумя пальцами":"Удерживайте и перемещайте · колесо — масштаб";
      updateMiniMap(outer);
    }
  }
  function setMapScale(outer,value,point=null){
    const L=layoutCache.get(outer?.id);if(!L)return;const w=outer.clientWidth,h=outer.clientHeight,old=canvasView(outer);
    const B=modeBounds(L,outer.id==="desktop-chart"?state.mapMode:"all"),fit=Math.min(.99,(w-32)/B.w,(h-32)/B.h);
    let s=value==="fit"?fit:value==="auto"?(w<600?.86:.9):Number(value);
    if(!Number.isFinite(s))s=1;s=Math.max(.004,Math.min(2.4,s));
    let x,y;
    if(value==="fit"||!old){x=(w-B.w*s)/2-B.x*s;y=(h-B.h*s)/2-B.y*s;}
    else{
      const px=point?.x??w/2,py=point?.y??h/2,ox=point?.x??old.w/2,oy=point?.y??old.h/2;
      x=px-(ox-old.x)/old.s*s;y=py-(oy-old.y)/old.s*s;
    }
    renderCanvas(outer,s,x,y,value==="fit"?"fit":value==="auto"?"auto":"manual");
  }
  function centerCanvasPerson(outer,id,highlight=true){
    const L=layoutCache.get(outer?.id),c=L?.coords.get(id),view=canvasView(outer);if(!outer||!c||!view)return false;
    const {s}=view;renderCanvas(outer,s,outer.clientWidth/2-(c.x+c.w/2)*s,outer.clientHeight/2-(c.y+c.h/2)*s,view.mode==="fit"?"manual":view.mode);
    if(highlight){$$(".ped-card.focused",outer).forEach(n=>n.classList.remove("focused"));const card=$$(".ped-card",outer).find(n=>n.dataset.node===id);card?.classList.add("focused");card?.focus({preventScroll:true});}
    return true;
  }
  function centerMapPerson(id,highlight=true){id=workingMapId(id);
    const outer=$("#desktop-chart");if(centerCanvasPerson(outer,id,highlight)){state.focusId=id;return true;}return false;
  }
  function applyBranchFocus(shouldCenter=true){
    const outer=$("#desktop-chart");if(!outer)return;const tone=state.branchFocus||"all",L=layoutCache.get(outer.id),g=currentGraph;
    const route=state.pathFocus,ids=new Set(route?.ids||[]),keys=new Set(route?.edges.map(relationKey)||[]);
    const match=id=>{const p=people.get(id);return tone==="all"||(tone==="history"?isHistorical(p):p?.branch===tone)||id===D.rootId;};
    for(const [canvasId,layout] of layoutCache){
      const canvas=document.getElementById(canvasId);if(!canvas)continue;
      const active=!!route&&layout.coords.has(route.target),mapMain=canvasId==="desktop-chart";
      const token=(active?route.target:"")+"|"+tone,previous=focusMemo.get(canvas);if(token===previous||(!previous&&token==="|all")){focusMemo.set(canvas,token);continue;}focusMemo.set(canvas,token);
      $$("[data-node]",canvas).forEach(el=>{const on=active?ids.has(el.dataset.node):!mapMain||match(el.dataset.node);el.classList.toggle("ped-dim",!on);el.classList.toggle("ped-path-node",active&&on);el.classList.toggle("ped-focus-target",active&&el.dataset.node===route.target);if(active)el.classList.remove("focused");});
      $$("[data-edge],[data-question]",canvas).forEach(el=>{const key=[el.dataset.from,el.dataset.to,el.dataset.relationType].join("|"),on=active?keys.has(key):!mapMain||match(el.dataset.from)||match(el.dataset.to);el.classList.toggle("ped-dim",!on);el.classList.toggle("ped-path-edge",active&&on);});
    }
    $$("[data-branch-focus]").forEach(b=>b.setAttribute("aria-pressed",String(!route&&b.dataset.branchFocus===tone)));
    updatePathBanner();if(route)return;
    if(shouldCenter&&tone==="history"&&L?.sections?.some(sec=>sec.history)){const r=modeBounds(L,"archive"),z=Math.max(.004,Math.min(.86,(outer.clientWidth-36)/r.w,(outer.clientHeight-36)/r.h));state.mapScale=z;renderCanvas(outer,z,outer.clientWidth/2-(r.x+r.w/2)*z,outer.clientHeight/2-(r.y+r.h*.5)*z);return;}if(shouldCenter&&tone!=="all"&&L&&g){let pick=tone==="paternal"?"viktor":tone==="maternal"?"svetlana":tone==="self"?"vgd-25":D.rootId;if(!L.coords.has(pick))pick=g.nodes.find(p=>p.branch===tone)?.id;if(pick){if(Number(outer.dataset.scale)<.6){state.mapScale=.86;setMapScale(outer,.86);}centerMapPerson(pick,false);}}
  }
  function closeMapResults(){const r=$("#map-search-results");if(r){r.hidden=true;r.innerHTML="";}}
  function focusDetachedPerson(id){
    if(state.mapMode!=="all")changeMapMode("all",false,false);
    for(const [key,L] of layoutCache){if(key==="desktop-chart"||!L.coords.has(id))continue;const canvas=document.getElementById(key);if(!canvas)continue;canvas.scrollIntoView({block:"center",behavior:"instant"});setMapScale(canvas,.85);centerCanvasPerson(canvas,id,true);return true;}
    const card=$$(".detached-section [data-person]").find(n=>n.dataset.person===id);if(card){card.scrollIntoView({block:"center",behavior:"instant"});card.focus({preventScroll:true});return true;}return false;
  }
  function selectMapResult(p){
    if(p)p=people.get(workingMapId(p.id))||p;
    const inp=$("#map-find");if(!p||!inp)return;inp.setCustomValidity("");inp.value=p.name;closeMapResults();state.pathFocus=null;state.branchFocus="all";applyBranchFocus(false);if(!ensureMapPersonMode(p.id)){const surf=$(".pedigree-surface");if(surf?.classList.contains("ped-expanded"))$("[data-expand-map]")?.click();requestAnimationFrame(()=>focusDetachedPerson(p.id));return;}const outer=$("#desktop-chart"),activeInput=$("#map-find");if(activeInput)activeInput.value=p.name;if(Number(outer.dataset.scale)<.6){state.mapScale=.9;setMapScale(outer,.9);}centerMapPerson(p.id,true);
  }
  function searchMap(){
    const inp=$("#map-find"),q=norm(inp?.value);if(!q){closeMapResults();return;}const candidates=D.persons||[];
    const hits=[...new Map(candidates.filter(p=>q.split(/\s+/).every(t=>searchText(p).includes(t))).map(p=>[workingMapId(p.id),people.get(workingMapId(p.id))||p])).values()].sort((a,b)=>Number(norm(b.name)===q)-Number(norm(a.name)===q)||Number(!confirmed.has(a.id))-Number(!confirmed.has(b.id))||sorted(a,b));
    if(!hits.length){closeMapResults();inp.setCustomValidity("Не найдено. Проверьте фамилию или откройте картотеку.");inp.reportValidity();return;}
    if(hits.length===1){selectMapResult(hits[0]);return;}
    const r=$("#map-search-results");if(!r){selectMapResult(hits[0]);return;}
    inp.setCustomValidity("");r.hidden=false;r.innerHTML=`<div class="map-results-title">Найдено ${recordCount(hits.length)} · выберите человека</div>${hits.slice(0,9).map(p=>`<button type="button" class="map-result" data-map-result="${esc(p.id)}"><strong>${esc(p.name)}</strong><small>${esc([dates(p),p.role||BRANCH[p.branch]].filter(Boolean).join(" · ")||"Годы не установлены")}</small></button>`).join("")}${hits.length>9?'<div class="map-results-note">Уточните имя, отчество или год рождения.</div>':''}`;
  }
  function buildMiniMap(L,outer){
    const container=$("#ped-minimap .mini-content");if(!container)return;
    const mm=$("#ped-minimap"),toggle=$("[data-minimap]",mm);if(state.miniCollapsed===null)state.miniCollapsed=outer.clientWidth<600;mm.classList.toggle("mini-collapsed",state.miniCollapsed);if(toggle){toggle.textContent=state.miniCollapsed?"+":"−";toggle.setAttribute("aria-label",state.miniCollapsed?"Развернуть обзор":"Свернуть обзор");}
    if(state.miniCollapsed){container.replaceChildren();scheduleFamilyLabels(outer,L);return;}
    const B=modeBounds(L,state.mapMode),cards=[...L.coords.entries()].filter(([id])=>modePartVisible(mapPersonPart(L,id))).map(([id,c])=>`<rect class="mini-node tone-${toneOf(people.get(id),L.historicalIds?.has(id),L.branchLanes)}" x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="5"/>`).join("");
    const lines=(L.visibleEdges||mapVisibleEdges(L.edges)).filter(e=>modePartVisible(e.history?"archive":"main")).map(e=>`<path class="mini-edge${e.type==="possible_identity"?" mini-identity":""}" transform="translate(${e.dx||0} ${e.dy||0})" d="${e.d}"/>`).join("")+(L.bridge&&state.mapMode==="all"?`<path class="mini-bridge" d="${L.bridge.d}"/>`:"");
    container.innerHTML=`<svg id="mini-svg" viewBox="${B.x} ${B.y} ${B.w} ${B.h}" width="176" height="${Math.max(56,Math.min(118,176*B.h/B.w))}" role="img" aria-label="Карта текущего вида">${lines}${cards}<rect id="mini-view" x="${B.x}" y="${B.y}" width="1" height="1" rx="8"/></svg>`;
    const mini=$("#mini-svg"),mclick=e=>{const r=mini.getBoundingClientRect(),ar=B.w/B.h,boxW=Math.min(r.width,r.height*ar),boxH=boxW/ar,offX=(r.width-boxW)/2,offY=(r.height-boxH)/2,s=Number(outer.dataset.scale)||1;const x=B.x+Math.max(0,Math.min(B.w,(e.clientX-r.left-offX)/boxW*B.w));const y=B.y+Math.max(0,Math.min(B.h,(e.clientY-r.top-offY)/boxH*B.h));renderCanvas(outer,s,outer.clientWidth/2-x*s,outer.clientHeight/2-y*s);};
    mini.addEventListener("pointerdown",mclick);updateMiniMap(outer);scheduleFamilyLabels(outer,L);
  }
  function updateMiniMap(outer){
    if(!outer||outer.id!=="desktop-chart")return;const r=$("#mini-view"),L=layoutCache.get(outer.id),v=canvasView(outer);if(!r||!L||!v)return;
    const B=modeBounds(L,state.mapMode),x=Math.max(B.x,-v.x/v.s),y=Math.max(B.y,-v.y/v.s),right=Math.min(B.x+B.w,(v.w-v.x)/v.s),bottom=Math.min(B.y+B.h,(v.h-v.y)/v.s);
    r.setAttribute("x",String(Math.min(B.x+B.w,x)));r.setAttribute("y",String(Math.min(B.y+B.h,y)));r.setAttribute("width",String(Math.max(0,right-x)));r.setAttribute("height",String(Math.max(0,bottom-y)));
  }
  function changeZoom(cmd,outer=$("#desktop-chart"),point=null){
    if(!outer)return;const v=canvasView(outer);if(!v)return;
    if(cmd==="fit"&&state.pathFocus&&(outer.id==="desktop-chart"||focusCanvasFor(state.pathFocus.target)===outer))clearFamilyFocus();
    const value=cmd==="fit"?"fit":cmd==="reset"?"auto":Math.max(.004,Math.min(2.4,v.s*(cmd==="in"?1.2:1/1.2)));if(outer.id==="desktop-chart")state.mapScale=value;
    setMapScale(outer,value,point);
    if(cmd==="reset"&&outer.id==="desktop-chart"){const id=state.focusId||D.rootId,L=layoutCache.get("desktop-chart");if(modePartVisible(mapPersonPart(L,id))&&L.coords.has(id))centerMapPerson(id,false);else setMapScale(outer,"fit");}
  }
  function permitPan(el){
    if(!el)return;const pointers=new Map();let start=null,pinch=null,moved=false,blockClick=false,paint=0,pending=null;
    const flush=()=>{paint=0;if(!pending||!el.isConnected)return;const [s,x,y]=pending;pending=null;renderCanvas(el,s,x,y);};
    const schedule=(s,x,y)=>{pending=[s,x,y];if(!paint)paint=requestAnimationFrame(flush);};
    const flushNow=()=>{if(paint){cancelAnimationFrame(paint);flush();}};
    const local=e=>{const r=el.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
    function dragStart(){flushNow();const v=canvasView(el),ps=[...pointers.values()];if(!v||!ps.length)return; if(ps.length>=2){const [a,b]=ps,mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};pinch={d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),s:v.s,wx:(mid.x-v.x)/v.s,wy:(mid.y-v.y)/v.s};start=null;moved=true;el.classList.add("panning");}else{const a=ps[0];start={x:a.x,y:a.y,tx:v.x,ty:v.y,s:v.s};pinch=null;}}
    el.addEventListener("pointerdown",e=>{
      if(e.button!==0&&e.pointerType!=="touch")return;
      if(!pointers.size){moved=false;blockClick=false;}
      if(e.pointerType!=="touch"&&e.target.closest("button"))return;
      pointers.set(e.pointerId,local(e));if(e.pointerType!=="touch"||!e.target.closest("button"))el.setPointerCapture(e.pointerId);dragStart();
    });
    el.addEventListener("pointermove",e=>{
      if(!pointers.has(e.pointerId))return;const a=local(e);pointers.set(e.pointerId,a);
      if(pinch&&pointers.size>=2){const [a,b]=[...pointers.values()],mx=(a.x+b.x)/2,my=(a.y+b.y)/2,s=Math.max(.004,Math.min(2.4,pinch.s*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d));schedule(s,mx-pinch.wx*s,my-pinch.wy*s);if(el.id==="desktop-chart")state.mapScale=s;return;}
      if(!start)return;if(!moved&&Math.hypot(a.x-start.x,a.y-start.y)<5)return;
      moved=true;el.classList.add("panning");if(e.cancelable)e.preventDefault();
      schedule(start.s,start.tx+a.x-start.x,start.ty+a.y-start.y);if(el.id==="desktop-chart")state.mapScale=start.s;
    });
    function end(e){if(!pointers.has(e.pointerId))return;flushNow();pointers.delete(e.pointerId);if(moved)blockClick=true;if(pointers.size){dragStart();return;}start=null;pinch=null;el.classList.remove("panning");}
    for(const evt of ["pointerup","pointercancel","lostpointercapture"])el.addEventListener(evt,end);
    el.addEventListener("click",e=>{if(blockClick){blockClick=false;e.preventDefault();e.stopImmediatePropagation();}},true);
    el.addEventListener("wheel",e=>{const v=pending?{s:pending[0],x:pending[1],y:pending[2]}:canvasView(el);if(!v)return;e.preventDefault();const p=local(e),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1),s=Math.max(.004,Math.min(2.4,v.s*Math.exp(-delta*.0018)));schedule(s,p.x-(p.x-v.x)*s/v.s,p.y-(p.y-v.y)*s/v.s);if(el.id==="desktop-chart")state.mapScale=s;},{passive:false});
    el.addEventListener("keydown",e=>{if(e.target!==el)return;const v=canvasView(el);if(!v)return;const delta={ArrowLeft:[80,0],ArrowRight:[-80,0],ArrowUp:[0,80],ArrowDown:[0,-80]}[e.key];if(delta){e.preventDefault();renderCanvas(el,v.s,v.x+delta[0],v.y+delta[1]);}else if(e.key==="+"||e.key==="="||e.key==="-"){e.preventDefault();changeZoom(e.key==="-"?"out":"in",el);}});
  }


 function peopleView(){
    const total=D.persons.length;
    app.innerHTML=header("Именная картотека","Все люди и архивные записи.",recordCount(total))+
      `<div class="chipbar" role="group" aria-label="Статус родства">${Object.entries(catNames).map(([v,k])=>`<button type="button" data-cat="${v}" aria-pressed="${v===state.cat}">${k} <span aria-hidden="true">·</span> ${D.persons.filter(p=>pcat(p,v)).length}</button>`).join("")}</div><section class="catalog-box" aria-label="Поиск и список людей"><div class="list-filters"><label class="field flex" for="people-q">Поиск по имени, фамилии или году<span class="input-wrap">${icons.search}<input type="search" id="people-q" maxlength="160" placeholder="Например, Парфенова" autocomplete="off" value="${esc(state.q)}"></span></label><label class="field" for="people-line">Линия родства<select id="people-line">${[["all","Любая линия"],...Object.entries(BRANCH)].map(([key,title])=>`<option value="${key}" ${state.peopleLine===key?"selected":""}>${esc(title)}</option>`).join("")}</select></label></div><div id="catalog-results"></div></section>`;
    updateRows();
 }
 function updateRows(){
   const out=$("#catalog-results");if(!out)return;
   const tokens=norm(state.q).split(/\s+/).filter(Boolean);
   const filtered=D.persons.filter(p=>pcat(p,state.cat)&&(state.peopleLine==="all"||(p.branch||"unknown")===state.peopleLine)&&(!state.source||srcIDs(p).includes(state.source))&&tokens.every(t=>searchText(p).includes(t))).sort(sorted);
   const max=state.page*28,rows=filtered.slice(0,max),reset=Boolean(state.q||state.source||state.peopleLine!=="all"||state.cat!=="all");
   let content=`<div class="catalog-caption"><span role="status" aria-live="polite">Найдено: ${recordCount(filtered.length)}${state.source?` · Источник: ${esc(sources.get(state.source)?.title||"")}`:""}</span>${reset?'<button class="text-button" type="button" data-reset>Сбросить</button>':""}</div>`;
   let letter="";
   for(const p of rows){const sn=simpleName(p).split(/\s+/).at(-1)||"",initial=sn[0]?.toLocaleUpperCase("ru")||"·";if(initial!==letter){content+=`<div class="row-group-title" aria-hidden="true">${esc(initial)}</div>`;letter=initial;}
     let aliases=aliasList(p).join(", ");
     content+=personButton(p,`<span><span class="row-name">${esc(simpleName(p))}</span>${aliases?`<span class="row-alias">${esc(aliases)}</span>`:""}</span><span class="row-dates">${esc(dates(p)||"")}</span><span class="row-status">${badge(p)}</span>`,"person-row");
   }
   if(!rows.length)content+='<div class="empty"><strong>Таких записей не найдено</strong><p>Попробуйте только фамилию или сбросьте фильтры.</p></div>';
   if(rows.length<filtered.length)content+=`<div class="more-list"><button type="button" class="quiet-button" data-more>Показать ещё ${Math.min(28,filtered.length-rows.length)}</button></div>`;
   out.innerHTML=content;
 }
 function sourcesView(){
   const ev=D.evidence.filter(e=>state.kind==="all"||e.kind===state.kind);
   app.innerHTML=header("Источники","Семейные сведения, архивные записи и документы.",`${D.evidence.length} ${plural(D.evidence.length,"источник","источника","источников")}`)+
    `<div class="chipbar" role="group" aria-label="Тип источника">${Object.entries(kindNames).filter(([k])=>k==="all"||D.evidence.some(e=>e.kind===k)).map(([k,t])=>`<button type="button" data-kind="${k}" aria-pressed="${k===state.kind}">${esc(t)} · ${D.evidence.filter(e=>k==="all"||e.kind===k).length}</button>`).join("")}</div><div class="source-list">${ev.map(e=>{
      const linked=D.persons.filter(p=>srcIDs(p).includes(e.id)).length,u=urlOK(e.url),crop=docLocalPath(e.scan);
      return `<article class="source-card"><span class="source-kind">${esc(SRC[e.kind]||"Источник")}</span><h3 class="source-title">${esc(e.title)}</h3>${e.note?`<p>${esc(e.note)}</p>`:""}<div class="article-actions">${u?`<a class="source-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Открыть источник<span class="sr">: ${esc(e.title)} (в новой вкладке)</span></a>`:""}${crop?`<a class="source-link" href="${esc(crop)}" target="_blank" rel="noopener noreferrer">Выделенная вырезка</a>`:""}${linked?`<button type="button" class="text-button" data-source-people="${esc(e.id)}">Связанные карточки (${linked})</button>`:""}</div></article>`;
    }).join("")||'<p class="empty">Источников этого вида пока нет.</p>'}</div>`;
 }
 // Локальные сканы: только относительный индекс кадров, файлы не отправляются на сервер.
 const GANO_FOLDER="GANO-2026-12-28";
 const GANO_FRAMES=Object.freeze({"gano-talmenka-marriages1923-act92":["R2189-1-651/page-0182.jpg","R2189-1-651/page-0183.jpg"],"gano-talmenka-marriages1923-act96":["R2189-1-651/page-0190.jpg","R2189-1-651/page-0191.jpg"],"gano-talmenka-marriages1923-act112":["R2189-1-651/page-0222.jpg","R2189-1-651/page-0223.jpg"],"gano-talmenka-marriages1923-act113":["R2189-1-651/page-0224.jpg","R2189-1-651/page-0225.jpg"],"gano-talmenka-marriages1923-act128":["R2189-1-651/page-0254.jpg","R2189-1-651/page-0255.jpg"],"gano-talmenka-marriages1923-act159":["R2189-1-651/page-0316.jpg","R2189-1-651/page-0317.jpg"],"gano-bezmen-oksenov-kiprian-natalia-mikhail-birth1909":["D156-1-4415/page-0037.jpg"],"gano-bezmen-oksenov-kiprian-natalia-anatoliy-birth1919":["D156-1-5382/page-027.jpg"],"gano-bezmen-oksenov-ivan-apollinaria-avgusta-birth1909":["D156-1-4415/page-0038.jpg"],"gano-bezmen-oksenov-ivan-apollinaria-pavel-birth1919":["D156-1-5382/page-019.jpg"],"gano-anisimovo-cherepanov-aleksey-irina-taisiya-birth1909":["D156-1-4415/page-0030.jpg"],"gano-anisimovo-cherepanov-aleksey-irina-anna-birth1919":["D156-1-5382/page-019.jpg"],"gano-dranish-udartsev-leontiy-nadezhda-dimitriy-birth1909":["D156-1-4415/page-0021.jpg"],"gano-dranish-udartsev-yakov-matrona-ioann-birth1909":["D156-1-4415/page-0029.jpg"],"gano-dranish-udartsev-ivan-maria-anastasiya-birth1909":["D156-1-4415/page-0033.jpg"],"gano-dranish-udartsev-vasiliy-maria-varvara-birth1909":["D156-1-4415/page-0047.jpg"],"gano-romanovo-litvinov-mikhail-maria-vasiliy-birth1922":["R2189-2-877/page-0058.jpg"],"gano-zimovye-aksenov-mikhail-nadezhda-pavel-birth1920":["R2189-2-877/page-0012.jpg"],"gano-romanovo-aksenov-aleksey-maria-yakov-birth1921":["R2189-2-877/page-0027.jpg"],"gano-zimovye-aksenov-mikhail-nadezhda-marriage1918":["D156-1-4444/page-0084.jpg"],"gano-zimovye-aksenov-mikhail-nadezhda-dimitriy-birth1919":["D156-1-4444/page-0126.jpg"],"gano-romanovo-kazantsev-afanasiy-akimov-ioann-birth1918":["D156-1-4444/page-0017.jpg"],"gano-romanovo-kazantsev-afanasiy-akimov-anna-birth1923":["R2189-2-877a/page-0147.jpg","R2189-2-877a/page-0148.jpg"],"gano-zimovye-bubenshchikov-andrey-ogneva-olimpiada-marriage1918":["D156-1-4444/page-0081.jpg"],"gano-lushnikovskoe-romanovo-litvinova-vassa-mikhanov-fedor-marriage1919":["D156-1-4444/page-0178.jpg"],"gano-zimovye-bubenshchikov-nikolay-birth1919":["D156-1-4444/page-0128.jpg"],"gano-zimovye-bubenshchikov-nikolay-birth1919-duplicate":["D156-1-4444a/page-0010.jpg"],"gano-romanovo-aksenov-aleksey-maria-evdokia-birth1919":["D156-1-4444/page-0127.jpg"],"gano-romanovo-aksenov-aleksey-maria-evdokia-birth1919-duplicate":["D156-1-4444a/page-0009.jpg"],"gano-zimovye-aksenov-mikhail-nadezhda-dimitriy-birth1919-duplicate":["D156-1-4444a/page-0009.jpg"],"gano-romanovo-pankov-aleksey-birth1919":["D156-1-4444/page-0131.jpg"],"gano-romanovo-pankov-aleksey-birth1919-duplicate":["D156-1-4444a/page-0012.jpg"],"gano-lushnikovskoe-romanovo-litvinova-vassa-mikhanov-fedor-marriage1919-duplicate":["D156-1-4444a/page-0063.jpg"],"gano-novo-pyatkova-litvinov-yakov-anfiza-birth1911":["D156-1-4430/page-0045.jpg"],"gano-novo-pyatkova-litvinov-yakov-anastasiya-birth1912":["D156-1-4432/page-0065.jpg"],"gano-bezmen-aksenova-maria-bochkarev-osip-marriage1911":["D156-1-4430/page-0077.jpg"],"gano-anisimovo-cherepanov-dmitriy-nikolay-birth1912":["D156-1-4432/page-0071.jpg"],"gano-zimovye-cherepanov-petr-death1912":["D156-1-4432/page-0105.jpg"],"gano-zimovye-kazantsev-iosif-gavriil-death1912":["D156-1-4432/page-0107.jpg"],"gano-kazantsev-osip-maria-birth1922":["R2189-2-877/page-0068.jpg"],"gano-lush-nikolay-litvinov-marriage1924":["R2189-1-848/page-0394.jpg","R2189-1-848/page-0395.jpg"],"gano-lush-prokopiy-litvinov-death1924":["R2189-1-904/page-0252.jpg","R2189-1-904/page-0253.jpg"],"gano-novopokrovskaya-maria-martyshenko-sponsor1915":["D156-1-4589a/page-0005.jpg"],"gano-novopokrovskaya-trofim-martynenko-anna1916":["D156-1-4589a/page-0046.jpg"],"gano-novopokrovskaya-filipp-martynenko-grigoriy1915":["D156-1-4589/page-0012.jpg"],"gano-novopokrovskaya-filipp-martynenko-dariya1917":["D156-1-4589b/page-0012.jpg"],"gano-v143-udartsev-ivan-marriage1924":["R2189-1-848/page-0412.jpg","R2189-1-848/page-0413.jpg"],"gano-v143-udartseva-darya-marriage1924":["R2189-1-848/page-0372.jpg","R2189-1-848/page-0373.jpg"],"gano-v143-aksenov-karp-marriage1924":["R2189-1-848/page-0380.jpg","R2189-1-848/page-0381.jpg"],"gano-v143-butarev-ivan-death-informant1924":["R2189-1-904/page-1284.jpg","R2189-1-904/page-1285.jpg"],"gano-v143-udartseva-vera-death1924":["R2189-1-904/page-0438.jpg","R2189-1-904/page-0439.jpg"],"gano-v143-litvinova-paraskovya-death1924":["R2189-1-904/page-0884.jpg","R2189-1-904/page-0885.jpg"],"gano-v143-litvinov-vasiliy-birth1924":["R2189-1-722/page-0295.jpg","R2189-1-722/page-0296.jpg"],"gano-v143-aksenov-ivan-birth1924":["R2189-1-722/page-0559.jpg","R2189-1-722/page-0560.jpg"],"gano-v143-martyshin-twins1910":["D156-1-4587/page-0086.jpg"],"gano-v143-martyshin-afanasiy1913":["D156-1-4588/page-0007.jpg"],"gano-v143-martyshin-afanasiy-lyubov-death1914":["D156-1-4588/page-0246.jpg"],"gano-v143-martyshin-mikhail1915":["D156-1-4589/page-0014.jpg"],"gano-v143-martyshin-natalia1917":["D156-1-4589b/page-0032.jpg"],"gano-v143-martynenko-anna1914":["D156-1-4588/page-0201.jpg"],"gano-v143-martynenko-yakov1913":["D156-1-4588/page-0006.jpg"],"gano-v144-ekaterina-mitrofanova-sponsor1913":["D156-1-4570/page-0022.jpg"],"gano-v144-1762-emelyan-anna":["D156-1-4905a/page-0002.jpg"],"gano-v144-1784-fedor-dmitriev-death":["D156-1-4905a/page-0021.jpg"],"gano-v144-aksenov-twins-birth1924":["R2189-1-725/page-0136.jpg","R2189-1-725/page-0137.jpg","R2189-1-725/page-0138.jpg","R2189-1-725/page-0139.jpg"],"gano-v144-aksenova-vera-death1924":["R2189-1-904/page-1248.jpg","R2189-1-904/page-1249.jpg"],"gano-v144-aksenov-afinogen-death1924":["R2189-1-904/page-1322.jpg","R2189-1-904/page-1323.jpg"],"gano-v144-litvinov-avtonom-birth1924":["R2189-1-725/page-0176.jpg","R2189-1-725/page-0177.jpg"],"gano-v144-litvinov-avtonom-death1924":["R2189-1-904/page-1440.jpg","R2189-1-904/page-1441.jpg"],"gano-v144-fedor-tarasov-marriage1849":["D156-1-4905/page-0118.jpg"],"gano-v144-fedor-tarasov-evfimiya-birth1857":["D156-1-4905b/page-0091.jpg"],"gano-v144-moisey-evtiheev-dimitry1849":["D156-1-4905/page-0074.jpg"],"gano-v144-moisey-evtiheev-ioann1857":["D156-1-4905b/page-0082.jpg"],"gano-v144-feodor-kharitonov-ivan1857":["D156-1-4905b/page-0094.jpg"],"gano-v144-vasiliy-tarasov-irina1857":["D156-1-4905b/page-0082.jpg"],"gano-v144-erofey-pavlov-marriage1849":["D156-1-4905/page-0112.jpg"],"gano-v144-ilya-karpitonov-irina1849":["D156-1-4905/page-0033.jpg"],"gano-v144-ksenofont-sav-birth1849":["D156-1-4905/page-0036.jpg"],"gano-v144-feodosiy-mitrofan-birth1849":["D156-1-4905/page-0038.jpg"],"gano-v144-dionisiy-nikolay-birth1849":["D156-1-4905/page-0053.jpg"],"gano-v144-aleksandr-kondrat-birth1849":["D156-1-4905/page-0055.jpg"],"gano-v144-yakov-fedorov-ekaterina1855":["D156-1-4905b/page-0037.jpg"],"gano-v144-yakov-fedorov-iosif1857":["D156-1-4905b/page-0079.jpg"],"gano-v144-anton-danilov-marriage1857":["D156-1-4905b/page-0105.jpg"],"gano-v144-avvakum-artemyev-marriage1857":["D156-1-4905b/page-0105.jpg"],"gano-v144-5382-fedor-birth":["D156-1-5382/page-026.jpg"],"gano-v144-5382-fedor-death":["D156-1-5382/page-053.jpg"],"gano-v145-mariamna-conversion1909":["D156-1-4428/page-0005.jpg"],"gano-v145-yakov-mariamna-marriage1909":["D156-1-4428/page-0051.jpg"],"gano-v145-yakov-mariamna-mikhail-birth1914":["D156-1-4436/page-0055.jpg"],"gano-v145-kravtsov-twins-birth1924":["R2189-1-724/page-0282.jpg","R2189-1-724/page-0283.jpg","R2189-1-724/page-0284.jpg","R2189-1-724/page-0285.jpg"],"gano-v145-kravtsov-twins-death1924":["R2189-1-904/page-0964.jpg","R2189-1-904/page-0965.jpg","R2189-1-904/page-0966.jpg","R2189-1-904/page-0967.jpg"],"gano-v145-ivan-mikhailov-varvara1909":["D156-1-4415/page-0045.jpg"],"gano-v145-aleksey-maksimov-nikolay1909":["D156-1-4415/page-0046.jpg"],"gano-v145-semirenko-elisaveta-birth1916":["D156-1-4571/page-0038.jpg"],"gano-v145-semirenko-gordey-witness1916":["D156-1-4571/page-0058.jpg"],"gano-v145-semirenko-marfa-death1916":["D156-1-4571/page-0071.jpg"],"gano-v145-semirenko-vasiliy-death1916":["D156-1-4571/page-0081.jpg"],"gano-v146-dmitriy-ekaterina-aleksey1914":["D156-1-4570/page-0162.jpg"],"gano-v146-marfa-daniil-marriage1913":["D156-1-4570/page-0084.jpg"],"gano-v146-ivan-ivanov-marriage1913":["D156-1-4570/page-0091.jpg"],"gano-v146-ivan-ivanov-witness1917":["D156-1-4571/page-0156.jpg"],"gano-v146-efim-ivanov-marriage1918":["D156-1-4571/page-0265.jpg"],"gano-v146-dmitriy-kirillov-marriage1918":["D156-1-4571/page-0271.jpg"],"gano-v146-dmitriy-kirillov-sponsor1919":["D156-1-4571/page-0333.jpg"],"gano-v146-ekaterina-leontieva-death1913":["D156-1-4570/page-0131.jpg"],"gano-v146-simeon-ivanov-sponsor1919":["D156-1-4571/page-0325.jpg"],"gano-v146-fedor-semirenko-fekla-marriage1917":["D156-1-4571/page-0159.jpg"],"gano-v146-fedor-semirenko-vasiliy-birth1918":["D156-1-4571/page-0202.jpg"],"gano-v146-stefan-semirenko-anna1919":["D156-1-4571/page-0323.jpg"],"gano-v147-dmitriy-ekaterina-marriage1907":["D156-1-4568/page-0079.jpg"],"gano-v147-dmitriy-sponsor1910-may":["D156-1-4569/page-0029.jpg"],"gano-v147-dmitriy-sponsor1910-september":["D156-1-4569/page-0057.jpg"],"gano-v147-ekaterina-sponsor1910-november4":["D156-1-4569/page-0064.jpg"],"gano-v147-ekaterina-sponsor1910-november14":["D156-1-4569/page-0065.jpg"],"gano-v147-kharitina-ivan-marriage1910":["D156-1-4569/page-0074.jpg"],"gano-v147-ekaterina-sponsor1910-december":["D156-1-4569/page-0124.jpg"],"gano-v147-dmitriy-kharitina-sponsors1911":["D156-1-4569/page-0172.jpg"],"gano-v147-dmitriy-sponsor1915-november":["D156-1-4570/page-0305.jpg"],"gano-v147-dmitriy-sponsor1915-december":["D156-1-4570/page-0308.jpg"],"gano-v147-podoyma-anastasiya-birth1915":["D156-1-4570/page-0254.jpg"],"gano-v148-dmitriy-ekaterina-mikhail1907":["D156-1-4568/page-0067.jpg"],"gano-v148-ivan-vasilev-death1907":["D156-1-4568/page-0130.jpg"],"gano-v148-klavdiya-dmitrievna-death1908":["D156-1-4568/page-0231.jpg"],"gano-v148-ekaterina-sponsor1907":["D156-1-4568/page-0140.jpg"],"gano-v148-demyan-semirenko-marriage1907":["D156-1-4568/page-0082.jpg"],"gano-v148-demyan-semirenko-vassa1910":["D156-1-4569/page-0049.jpg"],"gano-v148-ivan-stefan-witness1907":["D156-1-4568/page-0097.jpg"],"gano-v148-dmitriy-ekaterina-filipp1909":["D156-1-4568/page-0314.jpg"],"gano-v148-dmitriy-ekaterina-nikolay1912":["D156-1-4569/page-0297.jpg"],"gano-v149-marya-martynenko-birth1924":["R2189-2-910/page-0084.jpg","R2189-2-910/page-0085.jpg"],"gano-v151-litvinov-vasiliy-marriage1922":["R2189-1-474/page-0587.jpg","R2189-1-474/page-0588.jpg"],"gano-v151-aksenov-mikhail-marriage1922":["R2189-1-474/page-0639.jpg","R2189-1-474/page-0640.jpg"],"gano-v151-udartseva-marfa-marriage1923":["R2189-1-651/page-0864.jpg","R2189-1-651/page-0865.jpg"],"gano-v152-udartsev-vasiliy-marriage1923":["R2189-2-482/page-0422.jpg","R2189-2-482/page-0423.jpg"],"gano-v152-ogneva-anna-litvinova-marriage1923":["R2189-2-482/page-0404.jpg","R2189-2-482/page-0405.jpg"],"gano-v152-yurin-marfa-litvinova-marriage1923":["R2189-2-482/page-0264.jpg","R2189-2-482/page-0265.jpg"],"gano-v152-litvinkova-matrona-marriage1902":["D156-1-4418/page-0153.jpg"],"gano-v152-bochkarev-iuliania1905":["D156-1-4423/page-0026.jpg"],"gano-v152-bochkarev-anna1906":["D156-1-4424/page-0029.jpg"],"gano-v152-evdokim-ioil1899":["D156-1-4418/page-0029.jpg"],"gano-v152-evdokim-irina1901":["D156-1-4418/page-0062.jpg"],"gano-v152-evdokim-ivan1904":["D156-1-4418/page-0181.jpg"],"gano-v152-evdokim-ivan1904-copy":["D156-1-4422/page-0014.jpg"],"gano-v152-evdokim-evfrosinia1905":["D156-1-4418/page-0249.jpg"],"gano-v152-evdokim-evfrosinia1905-copy":["D156-1-4423/page-0022.jpg"],"gano-v152-evdokim-feoktista1906":["D156-1-4424/page-0035.jpg"],"gano-v152-feodot-litvinkov-agafia1904":["D156-1-4422/page-0039.jpg"],"gano-v152-dmitriy-oksenov-evdokia1900":["D156-1-4419/page-0008.jpg"],"gano-v152-dmitriy-aksenov-sergey1903":["D156-1-4421/page-0023.jpg"],"gano-v152-dmitriy-aksenov-damian1905":["D156-1-4423/page-0034.jpg"],"gano-v152-dmitriy-aksenov-ivan-death1901":["D156-1-4418/page-0099.jpg"],"gano-v152-nikolay-dmitriev-stefan1900":["D156-1-4419/page-0011.jpg"],"gano-v152-nikolay-dmitriev-anisia-death1901":["D156-1-4418/page-0100.jpg"],"gano-v152-nikolay-dmitriev-irina-marriage1901":["D156-1-4418/page-0093.jpg"],"gano-v152-nikolay-dmitriev-ivan1904-conflict":["D156-1-4418/page-0178.jpg"],"gano-v152-nikolay-dmitriev-ivan1904-copy":["D156-1-4422/page-0011.jpg"],"gano-v152-nikolay-ivanov-nikandr1905":["D156-1-4423/page-0029.jpg"],"gano-v152-aksenov-kallistrat-marriage1906":["D156-1-4424/page-0049.jpg"],"gano-v152-kondrat-oksenov-marriage1900":["D156-1-4419/page-0034.jpg"],"gano-v152-kondrat-aksenov-anna1900":["D156-1-4419/page-0026.jpg"],"gano-v152-kondrat-oksenov-anna-death1900":["D156-1-4419/page-0051.jpg"],"gano-v152-kondrat-aksenov-nikolay1901":["D156-1-4418/page-0081.jpg"],"gano-v152-kondrat-aksenov-mikhail1903":["D156-1-4421/page-0030.jpg"],"gano-v152-avdeev-aksenov-iosif1903":["D156-1-4421/page-0036.jpg"],"gano-v152-avdeev-aksenov-iosif-death1904":["D156-1-4418/page-0224.jpg"],"gano-v152-avdeev-aksenov-maria1905":["D156-1-4418/page-0250.jpg"],"gano-v152-adov-litvinova-marriage1902":["D156-1-4418/page-0150.jpg"],"gano-v152-adov-petr1903":["D156-1-4420/page-0020.jpg"],"gano-v152-eliseev-cherepanova-marriage1900":["D156-1-4419/page-0034.jpg"],"gano-v152-eliseev-maria1903":["D156-1-4420/page-0021.jpg"],"gano-v152-vyatkin-anfisa-litvinova-marriage1903":["D156-1-4421/page-0050.jpg"],"gano-v152-litvinkov-stepan-death1903":["D156-1-4421/page-0059.jpg"],"gano-v152-litvinov-petr-death1906":["D156-1-4424/page-0062.jpg"],"gano-v152-kazantsev-stepan-marriage1923":["R2189-2-482/page-0324.jpg","R2189-2-482/page-0325.jpg"],"gano-v152-kazantsev-ivan-novoselova-marriage1923":["R2189-2-482/page-0370.jpg","R2189-2-482/page-0371.jpg"],"gano-v152-kazantseva-evdokia-sartov-marriage1923":["R2189-2-482/page-0494.jpg","R2189-2-482/page-0495.jpg"],"gano-v152-ogneva-varvara-kazantseva-marriage1923":["R2189-2-482/page-0544.jpg","R2189-2-482/page-0545.jpg"],"gano-v152-cherepanov-efim-marriage1923":["R2189-2-482/page-0712.jpg","R2189-2-482/page-0713.jpg"],"gano-v152-udartsev-dmitriy-sponsor1902":["D156-1-4418/page-0112.jpg"],"gano-v152-pankov-ivan-dmitriev-sponsor1906":["D156-1-4424/page-0029.jpg"],"gano-v152-mariamna-conversion1909-copy":["D156-1-4427a/page-0102.jpg"],"gano-v152-yakov-mariamna-marriage1909-copy":["D156-1-4427a/page-0148.jpg"],"gano-v152-aksenov-alexey-maria-marriage1909":["D156-1-4427a/page-0160.jpg"],"gano-v152-aksenov-alexey-maria-marriage1909-copy":["D156-1-4428/page-0084.jpg"],"gano-v152-aksenov-alexey-vasiliy1911":["D156-1-4430/page-0015.jpg"],"gano-v152-aksenov-alexey-yakov1912":["D156-1-4432/page-0028.jpg"],"gano-lush1849-nikita-andreev-witness":["D156-1-4905/page-0016.jpg"],"gano-lush1849-nikita-yakovlev-witness":["D156-1-4905/page-0043.jpg"],"gano-lush1849-zakhariy-birth":["D156-1-4905/page-0012.jpg"],"gano-v153-romanovo-vasiliy-apollinariya-marriage1919":["D156-1-5382/page-034.jpg"],"gano-v153-romanovo-vasiliy-apollinariya-petr1924":["R2189-2-900/page-0070.jpg"],"gano-v153-evdokim-ioann1909":["D156-1-4427a/page-0137.jpg"],"gano-v153-evdokim-ioann1909-copy":["D156-1-4428/page-0040.jpg"],"gano-v153-romanovo-yakov-vasiliy-witnesses1914":["D156-1-4436/page-0096.jpg"],"gano-v153-romanovo-yakov-vasiliy-witnesses1914-copy":["D156-1-4437/page-0093.jpg"],"gano-v153-afanasy-pavlov-marriage1857":["D156-1-4785/page-0089.jpg"],"gano-v156-medved-4510-tatyana1862":["D156-1-4510/page-0005.jpg"],"gano-v156-medved-4510b-twins1864":["D156-1-4510B/page-0017.jpg"],"gano-v156-medved-4510b-ustinya1864":["D156-1-4510B/page-0015.jpg"],"gano-v156-medved-4511-matrona1893":["D156-1-4511/page-0024.jpg"],"gano-v156-medved-4512-evtikhiy1894":["D156-1-4512/page-0043.jpg"],"gano-v156-medved-4514-anna1895":["D156-1-4514/page-0058.jpg"],"gano-v156-r2189-596-nikolay1923":["R2189-1-596/page-0495.jpg","R2189-1-596/page-0496.jpg"]});
 const ganoWanted=new Set(Object.values(GANO_FRAMES).flat());
 let ganoFiles=new Map(),ganoBlobSet=new Set(),ganoHandle=null,ganoMessage="",ganoBusy=false,ganoEpoch=0;
 function ganoDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open("family-tree-private-folder-v1",1);r.onupgradeneeded=()=>r.result.createObjectStore("settings");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
 async function ganoStored(mode,value){let db;try{db=await ganoDB();return await new Promise((resolve,reject)=>{const t=db.transaction("settings",mode==="get"?"readonly":"readwrite"),s=t.objectStore("settings");const r=mode==="get"?s.get("directory"):mode==="set"?s.put(value,"directory"):s.delete("directory");let v;r.onsuccess=()=>v=r.result;t.oncomplete=()=>resolve(v);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}catch{return null;}finally{db?.close();}}
 function ganoRefresh(){if(modalPerson&&dlg.open)profile(modalPerson);}
 function ganoRelease(){for(const url of ganoBlobSet)URL.revokeObjectURL(url);ganoFiles.clear();ganoBlobSet.clear();}
 function ganoAccept(path,file){if(!ganoWanted.has(path)||ganoFiles.has(path)||!file?.size||!/^image\/(?:jpeg|jpg)$/.test(file.type||"image/jpeg"))return;const url=URL.createObjectURL(file);ganoFiles.set(path,url);ganoBlobSet.add(url);}
 function ganoFinish(){ganoBusy=false;ganoMessage=ganoFiles.size?`Подключено ${ganoFiles.size} из ${ganoWanted.size} известных кадров. Сканы читаются только на этом устройстве.`:"В выбранной папке не найдены сопоставленные файлы. Укажите GANO-2026-12-28 или FamilyTreeBackups.";ganoRefresh();}
 async function ganoReadHandle(handle){const token=++ganoEpoch;ganoBusy=true;ganoMessage="Проверяем файлы в выбранной папке…";ganoRelease();ganoRefresh();try{let root=handle;try{root=await handle.getDirectoryHandle(GANO_FOLDER);}catch{}const directories=new Map();for(const path of ganoWanted){if(token!==ganoEpoch)return;const [folder,name]=path.split("/");try{if(!directories.has(folder))directories.set(folder,await root.getDirectoryHandle(folder));const file=await (await directories.get(folder).getFileHandle(name)).getFile();if(token===ganoEpoch)ganoAccept(path,file);}catch{}}if(token===ganoEpoch)ganoFinish();}catch{if(token===ganoEpoch){ganoBusy=false;ganoMessage="Не удалось прочитать папку. Выберите её заново.";ganoRefresh();}}}
 function ganoReadFiles(files){++ganoEpoch;ganoBusy=true;ganoRelease();ganoHandle=null;void ganoStored("delete");const indexed=new Map();for(const file of files){const parts=(file.webkitRelativePath||"").replaceAll("\\","/").split("/");if(parts.length<2)continue;const path=parts.slice(-2).join("/");if(!ganoWanted.has(path))continue;const inArchive=parts.slice(0,-2).includes(GANO_FOLDER);if(!inArchive&&parts.length!==3)continue;if(indexed.has(path)){indexed.set(path,null);continue;}indexed.set(path,file);}for(const [path,file] of indexed)if(file)ganoAccept(path,file);ganoFinish();}
 async function ganoChoose(){if(ganoBusy)return;try{if(!window.showDirectoryPicker){document.querySelector("#gano-local-folder-input")?.click();return;}const handle=await window.showDirectoryPicker({id:"family-tree-local-gano",mode:"read"});ganoHandle=handle;void ganoStored("set",handle);await ganoReadHandle(handle);}catch(e){if(e?.name==="AbortError")return;ganoMessage="Браузер не открыл системный выбор папки. Используйте кнопку «Выбрать файлы папки».";ganoRefresh();}}
 async function ganoReconnect(){if(ganoBusy||!ganoHandle)return;try{if(await ganoHandle.requestPermission({mode:"read"})==="granted"){await ganoReadHandle(ganoHandle);}else{ganoMessage="Разрешение на чтение папки не получено.";ganoRefresh();}}catch{ganoMessage="Выберите папку заново.";ganoRefresh();}}
 async function ganoRestore(){try{const handle=await ganoStored("get");if(!handle||ganoHandle||ganoBusy||ganoFiles.size)return;ganoHandle=handle;if(await handle.queryPermission({mode:"read"})==="granted")await ganoReadHandle(handle);else{ganoMessage="Сохранённая папка требует повторного разрешения браузера.";ganoRefresh();}}catch{}}
 function ganoForget(){++ganoEpoch;ganoBusy=false;ganoRelease();ganoHandle=null;void ganoStored("delete");ganoMessage="Папка отключена.";ganoRefresh();}
 function ganoDocs(p){const result=[],seen=new Set();for(const eid of list(p?.evidence)){if(p.id==="konstantin-martyshenko"&&eid==="gano-v149-marya-martynenko-birth1924")continue;const paths=GANO_FRAMES[eid];if(!paths)continue;const e=sources.get(eid);if(!e)continue;for(const path of paths){if(seen.has(path))continue;seen.add(path);const frame=path.match(/page-(\d+)\.jpg$/)?.[1];result.push({kind:"scan",title:e.title+" — кадр "+Number(frame),caption:e.note||"",sourceUrl:e.url,src:ganoFiles.get(path)||"",localArchive:path});}}return result;}
 function ganoControls(docs){if(!docs.some(d=>d.localArchive))return "";const local=docs.filter(d=>d.localArchive),loaded=local.filter(d=>d.src).length;return `<div class="doc-meta" style="margin:0 0 12px;border:1px solid #d5c7ae;border-radius:8px;padding:12px;background:#fffaf0"><strong>Локальные архивные сканы: ${loaded} из ${local.length} доступны</strong><p>${esc(ganoMessage||"Чтобы открыть оригиналы прямо в карточке, один раз выберите папку GANO-2026-12-28 или FamilyTreeBackups. Изображения остаются на вашем устройстве и не отправляются на сайт.")}</p><div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" class="source-link" data-gano-choose ${ganoBusy?"disabled":""}>Выбрать папку архива</button>${ganoHandle&&!ganoFiles.size?`<button type="button" class="source-link" data-gano-reconnect ${ganoBusy?"disabled":""}>Разрешить доступ снова</button>`:""}<button type="button" class="source-link" data-gano-fallback ${ganoBusy?"disabled":""}>Выбрать файлы папки</button>${ganoFiles.size||ganoHandle?`<button type="button" class="source-link" data-gano-forget>Отключить папку</button>`:""}</div><input id="gano-local-folder-input" type="file" webkitdirectory directory multiple hidden><small>Без системного доступа браузер может попросить выбрать папку при каждом запуске. Отключение отзывает локальную привязку в этом сайте.</small></div>`;}

 function docLocalPath(v){
   if(ganoBlobSet.has(v))return v;
   if(typeof v!=="string"||!v.trim()||/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(v)||v.includes("\\")||v.includes("..")||/%(?:2e|2f|5c)/i.test(v))return "";
   let val=v.trim();if(val.startsWith("/"))val="."+val;
   return val;
 }
 function isPhotoDocument(d){return d?.kind==="portrait"||d?.kind==="photo";}
 function isPersonPhoto(d){return isPhotoDocument(d)&&d.depicted!==false;}
 function photoGalleryEntries(p,docs=personDocuments(p)){
   const seen=new Set(),primary=docLocalPath(p?.portraitSrc),original=docLocalPath(p?.portraitOriginalSrc),hasOriginal=!!original&&docs.some(d=>isPersonPhoto(d)&&docLocalPath(d.src)===original);
   return docs.filter(d=>{if(!isPersonPhoto(d))return false;const src=docLocalPath(d.src),key=src||urlOK(d.sourceUrl||d.url);if(!key||seen.has(key)||(hasOriginal&&src===primary&&src!==original))return false;seen.add(key);return true;});
 }
 // A primary portrait is an explicitly supplied local photograph. No inferred identity or placeholder.
 function personDocuments(p){
   const docs=[...list(p?.documents).filter(d=>d&&typeof d==="object").map(d=>({...d})),...ganoDocs(p)];
   const portrait=docLocalPath(p?.portraitSrc);
   if(portrait){
     const existing=docs.find(d=>docLocalPath(d.src)===portrait);
     if(existing){existing.kind="portrait";existing.title=existing.title||p.portraitTitle||"Семейная фотография";}
     else docs.unshift({kind:"portrait",src:portrait,title:p.portraitTitle||"Семейная фотография",caption:p.portraitCaption,sourceUrl:p.portraitSourceUrl});
   }
   return docs.filter(d=>d.localArchive||docLocalPath(d.src)||urlOK(d.sourceUrl||d.url));
 }
 function primaryPortrait(p,docs=personDocuments(p)){
   const explicit=docLocalPath(p?.portraitSrc);
   return (explicit&&docs.find(d=>docLocalPath(d.src)===explicit))||docs.find(d=>d.kind==="portrait"&&docLocalPath(d.src))||null;
 }
 function portraitHeader(p,portrait){
   if(!portrait)return "";
   const src=docLocalPath(portrait.src),title=portrait.title||"Семейная фотография";
   return `<figure class="profile-portrait"><button type="button" class="profile-portrait-open" data-doc-src="${esc(src)}" data-doc-title="${esc(title)}" data-doc-kind="portrait" aria-label="Открыть фотографию крупно: ${esc(title)}">${["anatoliy","valentina","alexandra-newspaper","konstantin-memorial","prunkina-lyubov","prunkin-alexander","prunkin-yuri","prunkin-vladimir","family-sergey","family-viktor","family-vladimir","family-feoktisa","family-galina","family-prokopiy-20261231","family-evdokia-20261231","family-evdokia-vasiliy-20261231","family-aleksey-litvinov-20261231","family-sergey-litvinov-20261231","family-nikonov-mikhail-new","family-kartseva-ulyana-new","family-parfenova-maria-new","family-parfenov-mikhail-new"].includes(portrait.crop)?`<div class="profile-portrait-crop ${esc(portrait.crop)}"><img src="${esc(src)}" alt="${esc(title)}" decoding="async"></div>`:`<img src="${esc(src)}" alt="${esc(title)}" decoding="async">`}<span>Открыть фото ↗</span></button></figure>`;
 }
 const preview=$("#document-preview"),previewImage=$("#preview-image"),previewViewport=$("#preview-viewport");
 let previewTrigger=null;
 function previewZoom(mode){
   previewViewport.classList.toggle("actual-size",mode==="actual");
   $$("[data-preview-zoom]",preview).forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.previewZoom===mode)));
   previewViewport.scrollTo(0,0);
 }
 function openDocument(trigger){
   const src=docLocalPath(trigger.dataset.docSrc);if(!src)return;
   previewTrigger=trigger;
   const isPortrait=["portrait","photo"].includes(trigger.dataset.docKind),title=trigger.dataset.docTitle||(isPortrait?"Фотография":"Документ");
   $("#preview-title").textContent=title;previewImage.alt=title;previewImage.src=src;
   previewZoom("fit");const save=$("#preview-download");if(save){save.href=src;save.download=([...ganoFiles.entries()].find(([,url])=>url===src)?.[0]||src).split("/").at(-1);save.textContent=isPortrait?"Сохранить фото":"Сохранить скан";save.hidden=false;}const hint=$("#preview-hint");if(hint)hint.textContent=isPortrait?"Оригинал фотографии · 100% для увеличения":"Оригинал документа · 100% для чтения";
   if(!preview.open)preview.showModal();
   $("[data-preview-close]",preview).focus({preventScroll:true});
 }
 function closeDocument(){if(preview.open)preview.close();}
 previewImage.addEventListener("load",()=>{if(preview.open&&!["portrait","photo"].includes(previewTrigger?.dataset.docKind)&&previewImage.naturalHeight&&previewImage.naturalWidth/previewImage.naturalHeight>=8){previewZoom("actual");const hint=$("#preview-hint");if(hint)hint.textContent="Длинная архивная строка · проведите влево, чтобы прочитать её полностью";}});
 preview.addEventListener("close",()=>{const save=$("#preview-download");if(save){save.hidden=true;save.removeAttribute("href");}previewImage.removeAttribute("src");previewTrigger?.focus({preventScroll:true});previewTrigger=null;});
 preview.addEventListener("cancel",e=>{e.preventDefault();closeDocument();});
 preview.addEventListener("click",e=>{if(e.target===preview){const b=preview.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeDocument();}});
 function galleryItems(docs){
   return docs.map(d=>{
     const src=docLocalPath(d.src),source=urlOK(d.sourceUrl||d.url),photo=isPhotoDocument(d),title=d.title||(photo?"Семейная фотография":"Документ"),label=photo?(d.depicted===false?"Связанный семейный снимок":"Фотография"):"";
     return `<article class="doc-item${photo?" doc-portrait":""}">${src?`<button type="button" class="doc-open" data-doc-src="${esc(src)}" data-doc-title="${esc(title)}"${photo?' data-doc-kind="photo"':""} aria-label="Открыть крупно: ${esc(title)}"><img class="doc-img" src="${esc(src)}" alt="${esc(title)}" loading="lazy" decoding="async"><span class="doc-open-label">Открыть крупно</span></button>`:d.localArchive?`<div class="doc-meta" style="min-height:52px;color:#8b623b">Скан в локальной папке · ${esc(d.localArchive.split("/").at(-1))}</div>`:""}<div class="doc-meta"><h4>${esc(title)}${label?`<span class="photo-label">${esc(label)}</span>`:""}</h4>${d.caption?`<p>${esc(d.caption)}</p>`:""}${source?`<a class="source-link" href="${esc(source)}" rel="noopener noreferrer" target="_blank">Первоисточник</a>`:""}</div></article>`;
   }).join("");
 }
 function photoGallery(p,docs=personDocuments(p)){
   const photos=photoGalleryEntries(p,docs);
   return photos.length?`<section class="documents person-photo-gallery" data-person-photo-gallery><h3>Фотографии <span class="doc-count">${photos.length}</span></h3><p class="photo-gallery-note">Семейные снимки с этим человеком. Нажмите на фотографию, чтобы открыть её целиком.</p><div class="doc-grid">${galleryItems(photos)}</div></section>`:"";
 }
 function documentGallery(p,docs=personDocuments(p)){
   const other=docs.filter(d=>!isPersonPhoto(d));
   return other.length?`<section class="documents"><h3>Документы и семейные материалы <span class="doc-count">${other.length}</span></h3>${ganoControls(other)}<div class="doc-grid">${galleryItems(other)}</div></section>`:"";
 }

 function profile(id){
   const original=people.get(id);if(!original)return;const p=workingProfile(original);
   const es=srcIDs(p),rlist=(workingMapId(id)!==id?rels:[...workingRelations(),...rels.filter(r=>r.type==="possible_identity"&&r.workingIdentity===true)]).filter(r=>r.to===id||r.from===id),srt={confirmed:0,hypothesis:1};
   rlist.sort((a,b)=>(srt[a.status]??3)-(srt[b.status]??3)||collator.compare(a.type,b.type));
   const records=es.map(eid=>sources.get(eid)).filter(Boolean),docs=personDocuments(p),photoCount=photoGalleryEntries(p,docs).length,docCount=docs.filter(d=>!isPersonPhoto(d)).length,portrait=primaryPortrait(p,docs);
   const branchLeads=(p.id==="anatoliy"||p.id==="irina"||p.id==="svetlana")?D.persons.filter(a=>a.branch==="maternal"&&!confirmed.has(a.id)&&!rlist.some(r=>r.to===a.id||r.from===a.id)):[];
   const leadPanel=branchLeads.length?`<section><h3>Другие имена этой ветви</h3><div class="loose-grid">${branchLeads.map(a=>personButton(a,cardBits(a),"loose-person "+cardClass(a))).join("")}</div></section>`:"";

   const facts=list(p.facts).filter(f=>f&&(f.label||f.value));
   const lifeTitles={"Место рождения кандидата":"Место рождения (архив)","Место рождения в архивной записи":"Место рождения (архив)","Место проживания кандидата":"Место проживания (архив)","Служба":"Служба","Награда":"Награды","Что сделал":"Чем отличился","Судьба":"Судьба","Возраст в записи":"Возраст","Брак кандидата Спиридоновича":"Брак (архивная запись)","Семейное воспоминание":"Семейное воспоминание"};
   const life=facts.filter(f=>Object.hasOwn(lifeTitles,f.label)).map(f=>({...f,label:lifeTitles[f.label]}));
   const research=facts.filter(f=>!Object.hasOwn(lifeTitles,f.label));
   const years=[...(p.birth?[{label:"Родился / родилась",value:p.birth}]:[]),...(p.death?[{label:missingDate(p)?"Пропажа без вести":"Дата смерти (по сведениям)",value:missingDate(p)?dateValue(p.death).replace(/^.*?без\s+вести[,\s:—–-]*/i,""):p.death}]:[])];
   const overviewText=(p.bio||"Биографических сведений пока нет.").replace(/\. Связь указана в старом дереве Кристины\.$/,".");
   const factRows=(fs,withSources=false)=>fs.map(f=>`<dt>${esc(f.label)}</dt><dd>${esc(f.value)}${withSources?list(f.evidence).map(e=>sources.get(e)).filter(Boolean).map(e=>`<small>Источник: ${esc(e.title)}</small>`).join(""):""}</dd>`).join("");
   const twin=twinRecordLabel(p),aliases=aliasList(p).filter(a=>!twin||!/^близнец\s+\d+$/iu.test(a));
   const roles=[twin||p.role,BRANCH[p.branch]].filter((s,i,a)=>s&&a.indexOf(s)===i),nearest=nearFamilyFocus(p.id);
   const main=`<section class="profile-overview"><h3>Главное о человеке</h3>${years.length?`<div class="profile-years">${years.map(f=>`<div><span>${esc(f.label)}</span><strong>${esc(f.value)}</strong></div>`).join("")}</div>`:""}<p class="profile-bio">${esc(overviewText)}</p>${life.length?`<dl class="fact-dl profile-life">${factRows(life)}</dl>`:""}${p.dateNote?`<p class="date-help">${esc(p.dateNote)}</p>`:""}</section>`;
   const kinship=rlist.filter(r=>r.type!=="possible_identity"),identities=rlist.filter(r=>r.type==="possible_identity");
   const identityPanel=identities.length?`<section class="identity-panel"><h3>${identities.some(r=>r.workingIdentity)?"Основная версия · исходные записи":"Возможное тождество записей"}</h3><p>${identities.some(r=>r.workingIdentity)?"Две исходные записи показаны одной карточкой, основная версия по 52 дворам ИР1903. Архивная семья документирована, но брак Петра с Наталией и родительство Евдокии не подтверждены прямым актом. Исходные записи доступны ниже.":"Это сравнение двух записей, а не родственная или брачная связь. Обе записи остаются отдельными; в компактном виде они показаны одной карточкой с вопросительным знаком."}</p><ul class="relation-list">${identities.map(r=>{const other=people.get(r.from===id?r.to:r.from);return other?`<li>${personButton(other,`<span class="identity-caption">${r.workingIdentity?"Исходная запись · основная версия":"Возможное тождество · ? Требует проверки"}</span><strong>${esc(other.name)}</strong>${dates(other)?`<small>${esc(dates(other))}</small>`:""}`,"identity-record")}${r.label?`<p class="identity-note">${esc(r.label)}</p>`:""}</li>`:"";}).join("")}</ul></section>`:"";
   const family=kinship.length?`<section><h3>Семья</h3><ul class="relation-list">${kinship.map(r=>{const rel=people.get(r.to===id?r.from:r.to);if(!rel)return "";const tag=relName(r,id);const origin=r.workingIdentityProjection?" · архивная основа, основная версия":r.origin==="old_tree"?" · по старому дереву":r.origin==="patronymic"?" · по отчеству":r.origin==="same_patronymic"?" · одно отчество":r.origin==="historical_study"?" · по исторической росписи":r.origin==="archive_record"?" · по архивной записи":r.origin==="archive_candidate"?" · архивная версия":["adoption_record","family_adoption","family_step_parent","family_care"].includes(r.origin)?" · "+adoptionSourceName(r):"";return `<li>${personButton(rel,`<span class="relation-origin">${esc(tag+origin)}${r.displayUncertainty===false&&r.status==="hypothesis"?" · семейная версия":""}${question(r)?'<b class="relation-question"> · ? Требует проверки</b>':""}</span><strong>${esc(twinRecordLabel(rel)?routeDisplayName(rel):simpleName(rel))}</strong>`,"relation-item "+(dotted(r)?"hypothesis "+confClass(r):""))}</li>`;}).join("")}</ul></section>`:"";
   const archive=research.length?`<details class="profile-details"><summary>Архивные сведения и ход поиска <span>${research.length}</span></summary><dl class="fact-dl">${factRows(research,true)}</dl></details>`:"";
   const sourcePanel=records.length?`<details class="profile-details"><summary>Источники <span>${records.length}</span></summary><ul class="entry-source-list">${records.map(e=>{const u=urlOK(e.url);return `<li class="entry-source">${u?`<a class="source-link" target="_blank" rel="noopener noreferrer" href="${esc(u)}">${esc(e.title)}<span class="sr"> (в новой вкладке)</span></a>`:`<strong>${esc(e.title)}</strong>`}${e.note?`<small>${esc(e.note)}</small>`:""}</li>`;}).join("")}</ul></details>`:"";
   dbody.innerHTML=`<div class="dialog-head${portrait?" has-portrait":""}"><button type="button" class="dialog-close" data-close aria-label="Закрыть карточку">${icons.close}</button><div class="profile-heading"><span class="eyebrow">Семейная книга · личная запись</span><h2 id="dialog-name">${esc(simpleName(p))}</h2>${aliases.length?`<p class="subname">Другие варианты имени: ${esc(aliases.join("; "))}</p>`:""}${roles.length?`<p class="profile-role">${roles.map(esc).join(" · ")}</p>`:""}<div class="profile-index">${photoCount?`<span>${photoCount} ${plural(photoCount,"фотография","фотографии","фотографий")}</span>`:""}<span>${docCount} ${plural(docCount,"документ","документа","документов")}</span><span>${records.length} ${plural(records.length,"источник","источника","источников")}</span></div></div>${portraitHeader(p,portrait)}</div><div class="dialog-body">${main}${photoGallery(p,docs)}<div class="profile-map-actions${nearest?" has-family-action":""}"><button type="button" class="profile-map-link" data-center-person="${esc(p.id)}">Показать человека на древе</button>${nearest?`<button type="button" class="profile-family-link" data-near-family="${esc(p.id)}">${icons.branch}<span>Показать ближайшую семью</span></button>`:""}</div>${routePanel(p)}${identityPanel}${comparisonPanel(p)}${documentGallery(p,docs)}${family}${archive}${sourcePanel}${leadPanel}</div>`;
   if(!dlg.open){if(typeof dlg.showModal==="function")dlg.showModal();else dlg.setAttribute("open","");}modalPerson=id;dlg.scrollTop=0;$(".dialog-close",dlg)?.focus({preventScroll:true});
 }
 function closeProfile(){
   if(!dlg.open)return;
   if(canGoBack&&modalPerson){canGoBack=false;history.back();}
   else {history.replaceState(null,"",`#${state.view}`);route();}
 }
 function openPerson(id){
   if(!people.has(id))return;const was=dlg.open;const hash=`#${state.view}/person/${encodeURIComponent(id)}`;
   if(!was){lastTrigger=document.activeElement;history.pushState(null,"",hash);canGoBack=true;}
   else history.replaceState(null,"",hash);
   profile(id);
 }
 function hidePerson(){
   if(dlg.open){if(typeof dlg.close==="function")dlg.close();else dlg.removeAttribute("open");}
   if(modalPerson&&lastTrigger?.isConnected)lastTrigger.focus({preventScroll:true});
   modalPerson=null;lastTrigger=null;
 }
 function draw(){
   chartObserver?.disconnect();chartObserver=null;
   $$(".tabs a").forEach(a=>{if(a.dataset.tab===state.view)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
   if(state.view==="map"){window.FamilyAtlas.mount(app,{data:D,people,sources,confirmed,candidates});return;}
   window.FamilyAtlas?.unmount();
   if(state.view==="people")peopleView();else if(state.view==="sources")sourcesView();else treeView();
 }
 function route(force=false){
   const bits=location.hash.replace(/^#/,"").split("/").filter(Boolean);
   let v=["tree","people","sources","map"].includes(bits[0])?bits[0]:"tree",id=null;
   try{if(bits[1]==="person")id=decodeURIComponent(bits[2]||"");}catch{}
   const changed=v!==state.view;state.view=v;
   if(changed||force)draw();
   if(id&&people.has(id)){if(modalPerson!==id)profile(id);}else if(modalPerson)hidePerson();
 }
 function go(v){
   if(!["tree","people","sources","map"].includes(v))return;
   if(modalPerson)hidePerson();canGoBack=false;const old=state.view;state.view=v;
   if(location.hash!==`#${v}`)history.pushState(null,"",`#${v}`);
   draw();if(old!==v&&window.scrollY>100)$(".tabs-wrap")?.scrollIntoView({block:"start"});
 }
 function resetList(){Object.assign(state,{q:"",source:null,cat:"all",peopleLine:"all",page:1});}
 function init(data){
   D=data;if(!Array.isArray(D.persons)||!Array.isArray(D.relationships)||!Array.isArray(D.evidence))throw new Error("Список архива повреждён");
   D.persons=D.persons.filter(p=>p&&typeof p.id==="string"&&p.name);D.evidence=D.evidence.filter(e=>e&&typeof e.id==="string"&&e.title);
   people=new Map(D.persons.map(p=>[p.id,p]));sources=new Map(D.evidence.map(e=>[e.id,e]));
   if(!people.has(D.rootId))throw new Error("Не найдена отправная точка древа");
   rels=D.relationships.filter(r=>r&&people.has(r.from)&&people.has(r.to)&&r.from!==r.to&&["confirmed","hypothesis"].includes(r.status)&&["parent","sibling","spouse","step_parent","family_link","possible_identity"].includes(r.type));
   confirmed=new Set(graph().nodes.map(p=>p.id));
   candidates=new Set(D.persons.filter(p=>p.status==="hypothesis").map(p=>p.id));
   graph({hyp:true}).nodes.forEach(p=>{if(!confirmed.has(p.id))candidates.add(p.id);});
   rels.filter(r=>r.status==="hypothesis").forEach(r=>[r.from,r.to].forEach(id=>{if(!confirmed.has(id))candidates.add(id);}));
   document.addEventListener("click",ev=>{
     if(!ev.target.closest(".ped-find"))closeMapResults();const target=ev.target.closest("button,a[data-tab]");if(!target)return;
     if(target.hasAttribute("data-gano-choose")){void ganoChoose();return;}
     if(target.hasAttribute("data-gano-reconnect")){void ganoReconnect();return;}
     if(target.hasAttribute("data-gano-fallback")){$("#gano-local-folder-input")?.click();return;}
     if(target.hasAttribute("data-gano-forget")){ganoForget();return;}
     if(target.dataset.docSrc){openDocument(target);return;}
     if(target.hasAttribute("data-preview-close")){closeDocument();return;}
     if(target.dataset.previewZoom){previewZoom(target.dataset.previewZoom);return;}
     if(target.dataset.person){openPerson(target.dataset.person);return;}
     if(target.hasAttribute("data-close")){closeProfile();return;}
     if(target.id==="quick-search"){resetList();go("people");$("#people-q").focus();return;}
     if(target.dataset.tab){ev.preventDefault();go(target.dataset.tab);return;}
     if(target.dataset.go){go(target.dataset.go);return;}
     if(target.dataset.mapResult){selectMapResult(people.get(target.dataset.mapResult));return;}if(target.hasAttribute("data-map-search")){searchMap();return;}
     if(target.dataset.mapMode){changeMapMode(target.dataset.mapMode,true,true);return;}
     if(target.hasAttribute("data-center-root")){if(state.mapMode==="archive")changeMapMode("main",false,true);const outer=$("#desktop-chart");state.pathFocus=null;state.branchFocus="all";applyBranchFocus(false);state.mapScale="auto";setMapScale(outer,"auto");centerMapPerson(D.rootId,true);return;}
     if(target.dataset.branchFocus){state.pathFocus=null;const tone=target.dataset.branchFocus;if(tone==="history"&&state.mapMode==="main")changeMapMode("archive",false,false);else if(!["all","history"].includes(tone)&&state.mapMode==="archive")changeMapMode("main",false,false);state.branchFocus=tone;applyBranchFocus();return;}
     if(target.hasAttribute("data-minimap")){const mm=$("#ped-minimap");const collapsed=mm.classList.toggle("mini-collapsed");state.miniCollapsed=collapsed;target.textContent=collapsed?"+":"−";target.setAttribute("aria-label",collapsed?"Развернуть обзор":"Свернуть обзор");const el=$("#desktop-chart"),lay=layoutCache.get("desktop-chart");if(el&&lay)buildMiniMap(lay,el);return;}
     if(target.dataset.archiveZoom){changeZoom(target.dataset.archiveZoom,document.getElementById(target.dataset.chart));return;}
     if(target.hasAttribute("data-tree-tools")){const on=$(".pedigree-surface").classList.toggle("ped-tools-open");target.setAttribute("aria-expanded",String(on));return;}
     if(target.hasAttribute("data-expand-map")){const surf=$(".pedigree-surface"),on=surf.classList.toggle("ped-expanded");target.setAttribute("aria-pressed",String(on));target.setAttribute("aria-label",on?"Свернуть древо":"Развернуть древо");const label=$(".ped-expand-label",target);if(label)label.textContent=on?"Выйти":"На весь экран";if(!on){surf.classList.remove("ped-tools-open");$("[data-tree-tools]")?.setAttribute("aria-expanded","false");}const outer=$("#desktop-chart"),layer=$('.ped-overview-labels',outer);if(layer)layer.style.visibility='hidden';requestAnimationFrame(()=>{const v=canvasView(outer);if(v)setMapScale(outer,v.mode==="fit"?"fit":v.s);updateMiniMap(outer);});return;}
     if(target.hasAttribute("data-center-focus")){centerFamilyTarget();return;}
     if(target.hasAttribute("data-fit-path")){fitFamilyPath();return;}
     if(target.hasAttribute("data-clear-path")){clearFamilyFocus();return;}
     if(target.dataset.nearFamily){showNearFamily(target.dataset.nearFamily);return;}
     if(target.dataset.pathPerson){const id=target.dataset.pathPerson,path=familyRouteTo(id);if(!path)return;if(state.mapMode==="archive")state.mapMode="main";state.pathFocus=path;state.branchFocus="all";hidePerson();canGoBack=false;history.replaceState(null,"","#tree");go("tree");requestAnimationFrame(()=>{const outer=$("#desktop-chart");if(outer){if(Number(outer.dataset.scale)<.6){state.mapScale=.86;setMapScale(outer,.86);}centerMapPerson(id,true);applyBranchFocus(false);}});return;}
     if(target.dataset.centerPerson){const id=target.dataset.centerPerson;state.pathFocus=null;state.branchFocus="all";hidePerson();canGoBack=false;history.replaceState(null,"","#tree");go("tree");requestAnimationFrame(()=>{if(ensureMapPersonMode(id)){const outer=$("#desktop-chart");if(Number(outer.dataset.scale)<.6){state.mapScale=.86;setMapScale(outer,.86);}centerMapPerson(id,true);}else{focusDetachedPerson(id);}});return;}
     if(target.dataset.zoom){changeZoom(target.dataset.zoom);return;}
     if(target.hasAttribute("data-layout")){state.mobileList=!state.mobileList;draw();$("[data-layout]")?.focus({preventScroll:true});return;}
     if(target.dataset.treeLine){state.treeLine=target.dataset.treeLine;state.mapScale="auto";draw();$(`[data-tree-line="${state.treeLine}"]`)?.focus({preventScroll:true});return;}
     if(target.dataset.dir){resetList();state.cat=target.dataset.dir;go("people");return;}
     if(target.dataset.cat){state.cat=target.dataset.cat;state.page=1;draw();$(`[data-cat="${state.cat}"]`)?.focus({preventScroll:true});return;}
     if(target.dataset.kind){state.kind=target.dataset.kind;draw();$(`[data-kind="${state.kind}"]`)?.focus({preventScroll:true});return;}
     if(target.dataset.sourcePeople){resetList();state.source=target.dataset.sourcePeople;go("people");return;}
     if(target.hasAttribute("data-reset")){resetList();draw();$("#people-q")?.focus({preventScroll:true});return;}
     if(target.hasAttribute("data-more")){const prev=$$(".person-row").length;state.page++;updateRows();$$(".person-row")[prev]?.focus({preventScroll:true});return;}
   });
   app.addEventListener("keydown",e=>{if(e.target.id==="map-find"&&e.key==="Enter"){e.preventDefault();searchMap();}else if(e.target.id==="map-find"&&e.key==="Escape"&&!$("#map-search-results")?.hidden){e.preventDefault();e.stopPropagation();closeMapResults();}});
   app.addEventListener("input",e=>{if(e.target.id==="map-find"){e.target.setCustomValidity("");closeMapResults();}if(e.target.id==="people-q"){state.q=e.target.value;state.page=1;updateRows();}});
   app.addEventListener("change",e=>{
     if(e.target.id==="map-find"&&e.target.value&&D.persons.some(p=>norm(p.name)===norm(e.target.value)))searchMap();
     if(e.target.id==="ped-jump"){const id=e.target.value;e.target.value="";jumpToLandmark(id);}
     if(e.target.id==="hyp-toggle"){state.showHyp=!e.target.checked;state.mapScale="auto";draw();$("#hyp-toggle")?.focus({preventScroll:true});}
     if(e.target.id==="people-line"){state.peopleLine=e.target.value;state.page=1;updateRows();}
   });
   dlg.addEventListener("input",e=>{if(e.target.hasAttribute("data-compare-filter"))filterComparison(e.target);});
   dlg.addEventListener("change",e=>{if(e.target.id==="gano-local-folder-input"){ganoReadFiles(e.target.files);return;}if(e.target.hasAttribute("data-compare-picker")){const panel=e.target.closest("[data-compare-archive]");if(panel)renderComparison(panel,e.target.value);}});
   dlg.addEventListener("cancel",e=>{e.preventDefault();closeProfile();});
   dlg.addEventListener("click",e=>{if(e.target===dlg){const b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeProfile();}});
   window.addEventListener("hashchange",()=>route());
   document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!dlg.open&&$(".ped-expanded")){$("[data-expand-map]")?.click();}});
   if(D.asOf){const d=/^\d{4}-\d{2}-\d{2}$/.test(D.asOf)?D.asOf.split("-").reverse().join("."):D.asOf;$("#archive-date").textContent="Сведения на "+d;}
   route(true);void ganoRestore();
 }
 async function start(){try{const res=await fetch("./family-data.json",{credentials:"same-origin",cache:"no-cache"});if(!res.ok)throw new Error("Не удалось загрузить данные");init(await res.json());}catch{app.innerHTML='<div class="empty" role="alert"><strong>Данные архива не загрузились</strong><p>Обновите страницу или <a href="./family-data.json">откройте файл данных</a>.</p></div>';}}
 start();

})();
