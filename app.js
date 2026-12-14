const owner = new URLSearchParams(location.search).get("mode")==="owner";
const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(DATABASE.url) && DATABASE.key.startsWith("sb_publishable_");
const PRICES={
 any:["Все подарки",()=>true],
 low:["До 500 ₽",p=>p<=500],
 medium:["500–2 000 ₽",p=>p>500&&p<=2000],
 high:["2 000–5 000 ₽",p=>p>2000&&p<=5000],
 over:["Свыше 5 000 ₽",p=>p>5000]
};
chips($("#catRow"),CATS,()=>cat,k=>cat=k);chips($("#priceRow"),PRICES,()=>price,k=>price=k);
let booked={}, ready=false, busy=false, pending, revision=0;
const dialog=$("#confirm"), statusBar=$("#sync");
if(LOGO){
 const logo=new Image();
 logo.alt="GUS WISH 2027";
 logo.onload=()=>$(".brand").replaceChildren(logo);
 logo.src=LOGO;
}
function render(){
 const list=GIFTS.filter(g=>(cat==="all"||g.cat===cat)&&(price==="any"||(Number.isFinite(g.price)&&PRICES[price][1](g.price))));
 const grid=$("#grid");
 grid.querySelectorAll("article").forEach(c=>io.unobserve(c));
 grid.replaceChildren();
 $("#empty").hidden=!!list.length;
 list.forEach((g,i)=>{
  const c=$("#gift").content.firstElementChild.cloneNode(true);
  const el=s=>c.querySelector(s);
  el(".frame").src=FRAMES[i%3];
  el(".tag").hidden=!g.prio;
  el("h3").textContent=g.title;
  el("h3").classList.toggle("long-title",g.title.split(" ").some(word=>word.length>13));
  el("p").textContent=g.desc;
  el(".price").textContent="≈ "+g.price.toLocaleString("ru-RU")+" ₽";
  if(g.badge){
   const badge=document.createElement("span");
   badge.className="badge";
   badge.textContent=g.badge;
   el(".price").append(badge);
  }
  if(g.img){
   const im=new Image(),pic=el(".pic"),title=el("h3");
   pic.classList.add("illustrated");
   el(".tag").after(title);
   im.loading="lazy";
   im.decoding="async";
   im.alt="Иллюстрация — "+g.title;
   im.className="product";
   im.onerror=()=>{
    im.remove();
    pic.classList.remove("illustrated");
    pic.prepend(title);
   };
   im.src=g.img;
   pic.append(im);
  }
  const link=el("a");
  if(/^https:\/\//i.test(g.url)){
   link.href=g.url;
   link.textContent="Посмотреть на "+(new URL(g.url).hostname.endsWith("avito.ru")?"Авито":"Ozon");
   link.setAttribute("aria-label",link.textContent+" — "+g.title);
  }else link.remove();
  const b=el(".reserve");
  if(owner||!g.reservable)b.remove();
  else{
   b.dataset.id=g.id;
   b.onclick=()=>{
    if(!ready||busy)return;
    const cancel=booked[g.id]===true;
    pending={item:g.id,action:cancel?"cancel":"reserve"};
    $("#question").textContent=cancel?"Отменить резервирование?":"Зарезервировать подарок?";
    $("#chosen").textContent=g.title;
    $("#detail").textContent=cancel?"Подарок снова станет доступен другим гостям.":"Вы уверены, что хотите подарить этот подарок? После подтверждения другие гости не смогут его зарезервировать";
    dialog.showModal();
   };
  }
  grid.append(c);io.observe(c);
 });
 update();
}
function update(){
 document.querySelectorAll("article .reserve").forEach(b=>{
  const mine=booked[b.dataset.id];
  b.disabled=!ready||busy||mine===false;
  b.textContent=!ready?"Зарезервировать":mine===true?"Отменить бронь":mine===false?"Зарезервировано":"Зарезервировать";
  b.classList.toggle("ghost",ready&&mine===true);
 });
}
function token(){
 const key="gus-wish-2027-token";
 let value=localStorage.getItem(key);
 if(!/^[a-f0-9]{64}$/.test(value)){
  value=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
  localStorage.setItem(key,value);
 }
 return value;
}
async function sync(op={action:"list"}){
 if(owner||busy)return;
 if(!configured){statusBar.textContent="Бронирование пока не подключено.";return}
 const write=op.action!=="list";
 const request=++revision;
 if(write){busy=true;update()}
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),9000);
 try{
  const res=await fetch(DATABASE.url+"/rest/v1/rpc/gus_wish",{
   method:"POST",headers:{apikey:DATABASE.key,"Content-Type":"application/json"},
   signal:controller.signal,body:JSON.stringify({...op,token:token()})
  });
  if(!res.ok)throw Error();
  const data=await res.json();
  if(request!==revision)return;
  if(!data.booked||typeof data.booked!=="object"||!["ok","taken","denied","limit"].includes(data.result))throw Error();
  booked=data.booked;ready=true;
  statusBar.textContent="Отменить бронь можно в этом браузере, пока сохранены данные сайта.";
  if(write)toast(({taken:"Этот подарок уже зарезервирован",denied:"Бронь не найдена или принадлежит другому гостю",limit:"До трёх броней на гостя. При частых попытках подожди 10 минут."})[data.result]||(op.action==="cancel"?"Бронь отменена":"Подарок зарезервирован"));
 }catch{
  if(request!==revision)return;
  ready=false;
  statusBar.textContent="Не удалось проверить бронь. Проверь интернет и доступ к данным браузера. Повторим автоматически.";
  if(write)toast("Нет подтверждения от сервера. Проверь статус позже.");
 }finally{
  clearTimeout(timeout);
  if(request===revision){busy=false;update()}
 }
}
$("#accept").onclick=()=>{dialog.close();sync(pending)};
$("#decline").onclick=()=>dialog.close();
render();
if(owner)statusBar.remove();
else{
 sync();
 if(configured){
  setInterval(()=>{if(!document.hidden)sync()},6000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync()});
  addEventListener("online",()=>sync());
  addEventListener("offline",()=>sync());
 }
}

