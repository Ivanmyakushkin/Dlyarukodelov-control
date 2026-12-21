const DB_NAME="dlyarukodelov_mobile", DB_VERSION=1;
let database, cameraStream=null;
const $=id=>document.getElementById(id);
const now=()=>new Date().toISOString();
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2300)}
function uid(){return "DR-"+Math.random().toString(36).slice(2,10).toUpperCase()}
function openDB(){return new Promise((resolve,reject)=>{let r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{let d=r.result;
 if(!d.objectStoreNames.contains("products")){let s=d.createObjectStore("products",{keyPath:"id",autoIncrement:true});s.createIndex("sku","sku",{unique:true});s.createIndex("barcode","barcode",{unique:false})}
 if(!d.objectStoreNames.contains("movements"))d.createObjectStore("movements",{keyPath:"id",autoIncrement:true});
 if(!d.objectStoreNames.contains("sales"))d.createObjectStore("sales",{keyPath:"id",autoIncrement:true});
 if(!d.objectStoreNames.contains("queue"))d.createObjectStore("queue",{keyPath:"id",autoIncrement:true});
 };r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function req(store,mode,fn){return new Promise((resolve,reject)=>{let tx=database.transaction(store,mode),s=tx.objectStore(store),r=fn(s);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
const all=store=>req(store,"readonly",s=>s.getAll());
async function add(store,obj){let x={...obj,createdAt:now()};let id=await req(store,"readwrite",s=>s.add(x));await req("queue","readwrite",s=>s.add({entity:store,recordId:id,action:"create",createdAt:now(),status:"pending"}));return id}
async function products(){return all("products")}
async function stockMap(){let ps=await products(),ms=await all("movements"),map={};ps.forEach(p=>map[p.id]={MAIN:0,TRANSIT:0,FBO:0});ms.forEach(m=>{if(map[m.productId]){if(m.from&&map[m.productId][m.from]!==undefined)map[m.productId][m.from]-=m.qty;if(m.to&&map[m.productId][m.to]!==undefined)map[m.productId][m.to]+=m.qty}});return map}
function locName(k){return ({MAIN:"Общий склад",TRANSIT:"В пути на FBO",FBO:"Uzum FBO"})[k]||k}
async function refresh(){
 let ps=await products(),ms=await all("movements"),ss=await all("sales"),q=await all("queue"),st=await stockMap();
 $("stat-products").textContent=ps.length;$("stat-stock").textContent=Object.values(st).reduce((a,x)=>a+x.MAIN,0);
 $("stat-sales").textContent=ss.reduce((a,x)=>a+x.qty,0);$("stat-queue").textContent=q.length;
 let recent=[...ms.map(x=>({...x,label:x.kind})),...ss.map(x=>({...x,label:"Офлайн-продажа"}))].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,5);
 $("recent").innerHTML=recent.length?recent.map(x=>`<div class="item"><strong>${esc(x.productName||"Товар")}</strong><div class="muted">${esc(x.label)} · ${x.qty} · ${new Date(x.createdAt).toLocaleString("ru-RU")}</div></div>`).join(""):"Пока операций нет.";
 let qsearch=$("product-search").value.toLowerCase();
 $("product-list").innerHTML=ps.filter(p=>(p.name+" "+p.sku+" "+(p.barcode||"")).toLowerCase().includes(qsearch)).map(p=>`<div class="item"><div class="item-top"><strong>${esc(p.name)}</strong><b>${esc(p.sku)}</b></div><div class="muted">${esc(p.category||"Без категории")} · ${p.barcode?esc(p.barcode):"Без штрихкода"}</div><div class="muted">Себестоимость: ${fmt(p.cost)} сум · Офлайн: ${fmt(p.price)} сум</div><div class="muted">Общий склад: ${st[p.id]?.MAIN||0} · В пути: ${st[p.id]?.TRANSIT||0} · FBO: ${st[p.id]?.FBO||0}</div></div>`).join("")||'<div class="muted">Товары не найдены.</div>';
 $("stock-list").innerHTML=ps.map(p=>`<div class="item"><strong>${esc(p.name)}</strong><div class="muted">${esc(p.sku)} · Общий склад: ${st[p.id]?.MAIN||0} · FBO: ${st[p.id]?.FBO||0} · В пути: ${st[p.id]?.TRANSIT||0}</div></div>`).join("")||'<div class="muted">Нет товаров.</div>';
 let options=ps.map(p=>`<option value="${p.id}">${esc(p.sku)} — ${esc(p.name)}</option>`).join("");$("m-product").innerHTML=options;$("s-product").innerHTML=options;
 $("sales-list").innerHTML=ss.slice().reverse().slice(0,12).map(s=>`<div class="item"><strong>${esc(s.productName)}</strong><div class="muted">${s.qty} × ${fmt(s.price)} = ${fmt(s.qty*s.price)} сум</div></div>`).join("")||'<div class="muted">Продаж пока нет.</div>';
 $("net").textContent=navigator.onLine?"● Онлайн · локальная база":"● Нет интернета · автономно";
}
function fmt(n){return Number(n||0).toLocaleString("ru-RU",{maximumFractionDigits:2})}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function show(view){document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+view));document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t.dataset.view===view));refresh()}
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>show(b.dataset.view));
document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>show(b.dataset.go));
$("add-product").onclick=()=>$("product-form").classList.remove("hidden");$("cancel-product").onclick=()=>$("product-form").classList.add("hidden");
$("product-search").oninput=refresh;
$("save-product").onclick=async()=>{let name=$("p-name").value.trim();if(!name)return toast("Укажи название товара");let p={sku:uid(),name,category:$("p-category").value,barcode:$("p-barcode").value.trim(),unit:$("p-unit").value,cost:+$("p-cost").value,price:+$("p-price").value,uzum:+$("p-uzum").value,min:+$("p-min").value,supplier:$("p-supplier").value};try{await add("products",p);$("product-form").classList.add("hidden");["p-name","p-category","p-barcode","p-supplier"].forEach(x=>$(x).value="");toast("Товар сохранён локально");refresh()}catch(e){toast("Ошибка сохранения: проверь штрихкод")}};
$("save-movement").onclick=async()=>{let id=+$("m-product").value,ps=await products(),p=ps.find(x=>x.id===id),qty=+$("m-qty").value,kind=$("m-type").value;if(!p||qty<=0)return toast("Выбери товар и количество");
 let map=await stockMap(),from=null,to=null,label="";
 if(kind==="purchase"){to="MAIN";label="Приход"}
 if(kind==="to_transit"){from="MAIN";to="TRANSIT";label="Отправка в пути на FBO"}
 if(kind==="fbo_receive"){from="TRANSIT";to="FBO";label="Приёмка FBO"}
 if(kind==="fbo_return"){from="FBO";to="MAIN";label="Возврат с FBO"}
 if(kind==="writeoff"){from="MAIN";label="Списание"}
 if(kind==="adjust"){to="MAIN";label="Корректировка"}
 if(from&&qty>map[id][from])return toast("Недостаточно остатка: "+map[id][from]);
 await add("movements",{productId:id,productName:p.name,sku:p.sku,kind,from,to,qty,note:$("m-note").value});$("m-qty").value="";$("m-note").value="";toast("Операция записана");refresh()};
$("s-product").onchange=async()=>{let p=(await products()).find(x=>x.id===+$("s-product").value);if(p)$("s-price").value=p.price||0};
$("save-sale").onclick=async()=>{let id=+$("s-product").value,ps=await products(),p=ps.find(x=>x.id===id),qty=+$("s-qty").value,price=+$("s-price").value,map=await stockMap();if(!p||qty<=0)return toast("Проверь товар и количество");if(qty>map[id].MAIN)return toast("Недостаточно на общем складе: "+map[id].MAIN);
 await add("sales",{productId:id,productName:p.name,sku:p.sku,qty,price,cost:p.cost,note:$("s-note").value,channel:"OFFLINE"});
 await add("movements",{productId:id,productName:p.name,sku:p.sku,kind:"Офлайн-продажа",from:"MAIN",to:null,qty,note:"Списание при продаже"});toast("Продажа сохранена");$("s-note").value="";refresh()};
$("find-barcode").onclick=async()=>{let code=$("scan-input").value.trim(),ps=await products(),p=ps.find(x=>x.barcode===code||x.sku===code);$("scan-result").innerHTML=p?`<div class="item"><strong>${esc(p.name)}</strong><div class="muted">${esc(p.sku)} · ${esc(p.barcode||"нет штрихкода")}</div></div>`:'<p class="muted">Товар не найден. Проверь код или добавь товар в каталог.</p>'};
$("start-camera").onclick=async()=>{if(!("BarcodeDetector"in window)){toast("Сканирование камерой не поддерживается. Введи код вручную.");return}try{cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}});let v=$("camera");v.srcObject=cameraStream;v.classList.remove("hidden");await v.play();let detector=new BarcodeDetector();let scan=async()=>{if(!cameraStream)return;try{let codes=await detector.detect(v);if(codes.length){$("scan-input").value=codes[0].rawValue;$("find-barcode").click();cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null;return}}catch(e){}requestAnimationFrame(scan)};scan()}catch(e){toast("Нет доступа к камере. Проверь разрешения браузера.")}};
$("export-backup").onclick=async()=>{let data={version:1,exportedAt:now(),products:await all("products"),movements:await all("movements"),sales:await all("sales")};download("dlyarukodelov-backup.json",JSON.stringify(data,null,2),"application/json")};
$("import-backup").onchange=async e=>{let f=e.target.files[0];if(!f)return;try{let d=JSON.parse(await f.text());if(!d.products||!d.movements||!d.sales)throw Error("Неверный формат");if(!confirm("Восстановление заменит текущие локальные данные. Продолжить?"))return;for(let name of ["products","movements","sales","queue"])await req(name,"readwrite",s=>s.clear());for(let name of ["products","movements","sales"]){for(let row of d[name]){let copy={...row};delete copy.id;await add(name,copy)}}toast("Копия восстановлена");refresh()}catch(err){toast("Не удалось восстановить копию")}};
$("export-csv").onclick=async()=>{let ps=await products(),cols=["sku","name","barcode","category","unit","cost","price","uzum","min","supplier"],csv=[cols.join(","),...ps.map(p=>cols.map(k=>'"'+String(p[k]??"").replaceAll('"','""')+'"').join(","))].join("\n");download("catalog.csv","\ufeff"+csv,"text/csv")};
function download(name,data,type){let a=document.createElement("a"),u=URL.createObjectURL(new Blob([data],{type}));a.href=u;a.download=name;a.click();URL.revokeObjectURL(u)}
window.addEventListener("online",()=>{refresh();toast("Интернет восстановлен. Локальные записи сохранены.")});window.addEventListener("offline",()=>{refresh();toast("Автономный режим")});
(async()=>{database=await openDB();if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});refresh()})();
