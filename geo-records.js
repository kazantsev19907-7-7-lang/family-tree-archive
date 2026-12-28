/* Geographic editorial index. No commercial geocoder and no runtime lookup of people. */
(()=>{"use strict";
const A="Алтайский край", I="Иркутская область", N="Новосибирская область";
const places=Object.fromEntries([
 ["karluk","Карлук",I+" · Иркутский район",52.4167,104.3000,"https://foto-planeta.com/np/40397/karluk.html","Карлука"],
 ["kuda","Куда",I+" · Иркутский район",52.4442,104.4008,"https://ru.wikipedia.org/wiki/Куда_(деревня)","Куды"],
 ["khom","Хомутово",I+" · Иркутский район",52.4742,104.3732,"https://geotree.ru/oktmo?title=село+Хомутово+%2825612434101%29","Хомутова"],
 ["urik","Урик",I+" · Иркутский район",52.4580,104.2468,"https://mapcarta.com/16373934","Урика"],
 ["khogot","Хогот",I+" · Баяндаевский район",53.2389,105.8619,"https://irk.2rus.org/khogot/karta/","Хогота"],
 ["ung","Унгура",I+" · исторический улус южнее Хогота",null,null,"https://geoportal.rgo.ru/record/9664","Унгурский улус"],
 ["shith","Шитхулун",I+" · Баяндаевский район",53.3206,105.9417,"https://ru.wikipedia.org/wiki/Шитхулун","Шутхалун|Шудхулун|Шетхулун"],
 ["khand","Хандагай",I+" · Баяндаевский район",53.1650,105.8528,"https://irk.2rus.org/khandagay/karta/yandex/",""],
 ["oyok","Оёк",I+" · Иркутский район",52.5872,104.4575,"https://foto-planeta.com/np/6182/oyok.html","Оёка"],
 ["sed","Седовское",I+" · историческая Манзурская волость",null,null,"https://familio.org/settlements/1f1d500d-58dc-4070-94d0-008f6d91ff18","Седова|Седово"],
 ["elu","Елунина","Историческая деревня · точное положение уточняется",null,null,"https://forum.vgd.ru/2774/86547/","Улыбердь"],
 ["lush","Лушниково",A+" · Тальменский район",54.01595,83.51631,"https://www.komandirovka.ru/cities/lushnikovo_alt._kr./","Лушникова|Лушниковой"],
 ["talm","Тальменка",A+" · Тальменский район",53.81667,83.56417,"https://ru.wikipedia.org/wiki/Тальменка","Тальменское|Тайменка|Усть-Тальменская"],
 ["ani","Анисимово",A+" · Тальменский район",54.02257,83.61660,"https://alt.2rus.org/anisimovo/karta/sat/","Анисимова|Анисимовское"],
 ["mit","Митюшово",A+" · Тальменский район",53.92250,83.80250,"https://ru.wikipedia.org/wiki/Митюшово","Дранишниково|Дранишникова|Дрянишниково"],
 ["bez","Безменово",N+" · Черепановский район",54.12581,83.48080,"https://mapcarta.com/ru/W111293260",""],
 ["bez-hist","Безменова","Боровлянская волость · историческая деревня при Тальменке",null,null,"https://archive.org/details/spiskinaselennyhmestrossijskojimperiiso33/page/36/mode/1up","Безменовой"],
 ["novo","Новотроицк",A+" · Тальменский район",53.89306,83.73528,"https://ru.wikipedia.org/wiki/Новотроицк_(Тальменский_район)","Безбожное|Безбожная|Безбожной|Ново-Троицкое"],
 ["bur","Бураново",N+" · Черепановский район",54.20306,83.89306,"https://regionum.ru/novosibirskaya-oblast/cherepanovskiy-rayon/buranovo/","Буранова|Бурановой"],
 ["shm","Старо-Шмаково",A+" · историческая часть Загайнова",54.08190,83.85257,"https://www.openstreetmap.org/node/5609899754","Шмакова|Шмаково|Старо-Шмакова|Старошмаково"],
 ["abat","Абатское","Тюменская область · Абатский район",56.28634,70.44896,"https://xn--80a1acny.ru.com/index-s-abatskoe","Абатская слобода|Абацкая слобода"],
 ["zaga","Загайново",A+" · Тальменский район",54.06583,83.81139,"https://regionum.ru/altayskiy-kray/talmenskiy-rayon/zagaynovo/","Загайнова|Зайгайнова"],
 ["kosh","Кошелево",A+" · Тальменский район",53.96499,83.53305,"https://www.komandirovka.ru/cities/koshelevo/","Кошелева|Кошелевой"]
].map(([id,name,region,lat,lon,url,alias])=>[id,{id,name,region,lat,lon,url,aliases:alias?alias.split("|"):[]}]));
const normalize=s=>String(s||"").toLocaleLowerCase("ru").replace(/ё/g,"е").replace(/[^а-яa-z0-9]+/g," ").trim();
const addr=/двор(?:а|е)?\s*№?\s*(\d{1,3}(?:\s*[–−-]\s*\d{1,3})?)/iu;
const basis=[
 ["vgd-57 vgd-58","karluk","family","По семейному свидетельству, родом из Карлука и жили здесь. Акт рождения не найден.","family-karluk-ilya-evdokia-origin-20261226"],
 ["aleksandr-udartsev","talm","family","Место жительства семьи Александра по воспоминаниям; не переносится на Григория.","family-udartsev-talmenka"],
 ["vgd-18","kuda","family","По семейным сведениям, Мария жила в деревне Куда.","kuda-family-recollection"],
 ["anatoliy irina","kuda","family","Семья уточнила: деревня Куда, улица Ленина. Улица указана по семейному свидетельству, без геопривязки жилища.","family-khomutovo-street-level-20261227","","улица Ленина"],
 // The family identified these two individuals as Galina's parents and residents of Lushnikovo.
 // Only these place records get the editorial main-family scope; no archival namesakes are promoted.
 ["prokopiy-litvinov","lush","archive","Место рождения — Лушниково по записи военкомата; проживание здесь и родство с Галиной подтверждены семьёй. Улица и двор не установлены.","prokopiy-rvk","","","main"],
 ["feoktisa","lush","family","По семейному сообщению Кирилла, родители его бабушки Галины жили в Лушниково. Улица и двор не установлены.","family-account","","","main"],
 ["semyon-litvinov","lush","archive","Лушниково указано для Семёна Спиридоновича в переписи 1917 года. Связь с Прокопием требует проверки.","sem-spiridon"],
 ["anastasiya-litvinova","lush","family","По семейной записи, мать Прокопия Анастасия Прокопьевна похоронена в Лушниково. Место проживания и тождество с невестой 1916 года требуют проверки.","family-kristina-2024-litvinov-prokopiy-20261226"],
 ["galina","khom","family","Семейное сообщение о проживании в Хомутово. Показан только населённый пункт, без частного адреса.","family-account"],
 ["vgd-37 iosif-galina-spouse anna-bambaeva-daughter mikhail-galina-son","khogot","family","Семейное сообщение о проживании семьи Галины в Хоготе. Улица не указывается.","family-galina-bambaeva-descendants"],
 ["mikhail-nikonov-adoptive valentina-nikonova-adoptive","shith","guess","Мама Кирилла назвала Шитхулун или Хандагай в районе Хогота. Это альтернативы, не два доказанных места жительства.","family-nikonov-geography-age-20261227"],
 ["mikhail-nikonov-adoptive valentina-nikonova-adoptive","khand","guess","Альтернатива Шитхулуну по семейному воспоминанию. Архивной записи о проживании здесь нет.","family-nikonov-geography-age-20261227"],
 ["pyotr-tykheev-family-hypothesis","ung","historical","Назван уроженцем Унгуры в местном историческом очерке. На карте 1914 года улус расположен южнее Хогота; точная современная геопривязка не установлена.","tykheev-pyotr-khogot-biography"],
 ["hist-eftifey hist-vakhromey-eftifeevich","abat","archive","Указали происхождение из Абацкой слободы на допросах 1733 года; место показано по современному селу.","litvinov-eftifey-vakhromey-1733"],
 ["hist-vakhromey-eftifeevich","elu","archive","Елунина указана в росписи 1758 года; современная точка не установлена.","litvinov-elunino-confession-1758"],
 ["karluk-ilya-petrov-belyaev","karluk","archive","Исповедная роспись 1903 года.","karluk-belyaev-confession-1903","819"],
 ["karluk-georgiy-petrov-1849","karluk","archive","Исповедная роспись 1903 года.","karluk-geo-household818-1903","818"],
 ["kuda-khlyzov-afanasiy-1903 kuda-khlyzov-nataliya-mikhailovna-1903 kuda-khlyzov-adrian-1903 kuda-khlyzov-ilya-1903 kuda-khlyzov-maria-1903 kuda-khlyzov-anna-1903 kuda-khlyzov-nataliya-afanasievna-1903","kuda","archive","Исповедная роспись 1903 года: члены семьи Хлызовых, двор 245.","kuda-khlyzov-house245-1903","245"],
 ["kuda-parfenov-house173-ivan kuda-parfenov-house173-tatiana-alexeevna kuda-parfenov-house173-dimitry kuda-parfenov-house173-ioann kuda-parfenov-house173-tatiana kuda-parfenov-house173-matrona kuda-parfenov-house173-dimitry-child kuda-parfenov-house173-iustina-child","kuda","archive","Исповедная роспись 1903 года.","kuda-parfenov-house173-1903","173"],
 ["kuda-parfenov-boris-pavlovich-1903 kuda-parfenova-evdokia-ivanovna-1903 kuda-house24-georgiy kuda-house24-vasiliy kuda-house24-nikolay kuda-house24-maria","kuda","archive","Исповедная роспись 1903 года: члены семьи Бориса и Евдокии, двор 24.","kuda-parfenov-boris-pavlov-house24-1903","24"],
 // Explicit personal household assignments from the cited 1867 register. The archive numbers are not street addresses.
 ["lush1867-156-18 lush1867-156-19 lush1867-156-20 lush1867-156-21 lush1867-156-22 lush1867-156-23 lush1867-156-24 lush1867-156-25 lush1867-156-26 lush1867-156-27 lush1867-156-28 lush1867-156-29","lush","archive","Исповедная роспись 1867 года, двор 118; жильцы названы в архивной карточке.","lushnikovo-original-1867-156","118"],
 ["lush1867-158-1 lush1867-158-2 lush1867-158-3 lush1867-158-4 lush1867-158-5","lush","archive","Исповедная роспись 1867 года, двор 130, хозяйство Ивана Харламова Литвинова.","lushnikovo-original-1867-158","130"],
 ["lush1867-158-6 lush1867-158-7 lush1867-158-8 lush1867-158-9 lush1867-158-10 lush1867-158-11 lush1867-158-12 lush1867-158-13","lush","archive","Исповедная роспись 1867 года, двор 131, хозяйство Павла Григорьева Литвинова.","lushnikovo-original-1867-158","131"],
 ["lush1867-158-28 lush1867-158-29 lush1867-158-30 lush1867-158-31","lush","archive","Исповедная роспись 1867 года, двор 132; повторно проверенная семья Акилины.","lushnikovo-1867-akilina-verified-crop","132"],
 ["lush1867-159-18 lush1867-159-21","lush","archive","Исповедная роспись 1867 года, двор 139.","lushnikovo-original-1867-159","139"],
 ["lush1867-159-24","lush","archive","Исповедная роспись 1867 года, двор 140.","lushnikovo-original-1867-159","140"],
 ["lush1867-161-8","lush","archive","Исповедная роспись 1867 года, двор 151.","lushnikovo-original-1867-161","151"],
 ["khomutovo-latyshev-house497-ivan khomutovo-latyshev-house497-vassa khomutovo-latyshev-house497-antonida","khom","archive","Исповедная роспись 1903 года.","khomutovo-latyshev-house497-1903","497"]
];
function build(D,confirmed,candidates){
 const people=new Map(D.persons.map(p=>[p.id,p])),sources=new Map(D.evidence.map(e=>[e.id,e])),rows=new Map();
 function add(p,place,kind,note,source="",house="",street="",familyScope=""){
  if(!p||!places[place])return;const key=p.id+"|"+place;if(rows.has(key))return;
  const section=kind==="guess"?"candidate":(familyScope==="main"||p.displayAsMainFamily===true||confirmed.has(p.id)||["vgd-57","vgd-58","vgd-18","irina","anatoliy"].includes(p.id))?"main":p.researchGroup||p.archiveCandidateGroup||p.branch==="unknown"?"archive":candidates.has(p.id)?"candidate":"archive";
  rows.set(key,{person:p.id,place,kind,note,source:sources.has(source)?source:"",house,street,section,line:p.branch||"unknown",accuracy:house?"historical_household_unlocated":places[place].lat==null?"unlocated":"settlement"});
 }
 for(const [ids,place,kind,note,ref,house,street,familyScope] of basis)for(const id of ids.split(" "))add(people.get(id),place,kind,note,ref,house||"",street||"",familyScope);
 const all=Object.values(places), fromText=t=>{const words=" "+normalize(t)+" ";return words.includes(" боровлянская волость ")&&/ безменов[аой]* /u.test(words)?places["bez-hist"]:all.find(a=>[a.name,...a.aliases].some(b=>words.includes(" "+normalize(b)+" ")));};
 for(const p of D.persons){
  for(const f of p.facts||[]){
   if(!/^Место (?:рождения|проживания)(?: кандидата| в архивной записи| \(архив\))$/u.test(f.label))continue;
   const place=fromText(f.value);if(!place)continue;
   const guess=f.label.includes("кандидата");add(p,place.id,guess?"guess":"archive",f.label+": "+f.value+(guess?". Тождество с семейной записью не следует из этого места.":""),(f.evidence||[])[0]);
  }
  // Structured archival role only. Never infer a birthplace from a parish, broad
  // researchGroup, surname, cited repository, or free-text biography.
  const role=(p.role||"").trim();if(/^Историческая роспись Лушникова$/u.test(role))continue;
  const place=fromText(role);
  if(!place||!(/^(?:Крестьянин |Лушников[оа]|Дранишников[оа]|Безбожн|Безменов|Карлук|Хомутово|Куда|Седовское|Анисимово|Шмаков)/u.test(role)||/ · (Карлук|Хомутово|Урик|Оёк)$/u.test(role)))continue;
  const house=role.match(addr)?.[1]?.replace(/\s/g,"")||"";
  const ss=(p.evidence||[]).map(id=>sources.get(id)).filter(e=>e&&e.kind==="archive");
  const score=e=>{const t=normalize(e.title), n=[place.name,...place.aliases].some(s=>t.includes(normalize(s)));return (house&&(e.title.match(addr)?.[1]||"")===house?16:0)+(n?4:0)+(/1867|1903/u.test(role)&&t.includes(role.includes("1867")?"1867":"1903")?3:0)+(/роспись|двор|оригинал/.test(t)?1:0);};
  const e=ss.sort((a,b)=>score(b)-score(a))[0];if(!e)continue;
  add(p,place.id,"archive","Место в архивной карточке: "+role+".",e.id,house);
 }
 return [...rows.values()];
}
window.FamilyGeoIndex={places,build,normalize};
})();