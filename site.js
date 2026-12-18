"use strict";
const cfg=window.MISKUN_CONFIG||{API_BASE:"",PROJECT:""};
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>`${Number(n||0).toLocaleString()} ${cfg.CURRENCY||"ETB"}`;
const cartKey="miskun_cart_"+(cfg.PROJECT||"site");
let cart=JSON.parse(localStorage.getItem(cartKey)||"[]");
function saveCart(){localStorage.setItem(cartKey,JSON.stringify(cart));renderCartCount()}
function renderCartCount(){const el=$("#cart-count");if(el)el.textContent=cart.reduce((n,x)=>n+x.qty,0)}
function toast(t){const e=$("#toast");if(e){e.textContent=t;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),2400)}}
async function api(path,opts={}){const r=await fetch((cfg.API_BASE||"")+path,{headers:{"Content-Type":"application/json",...(opts.headers||{})},...opts});let d={};try{d=await r.json()}catch{}if(!r.ok||d.success===false)throw Error(d.message||"Request failed");return d}
function addItem(item){const x=cart.find(i=>i.id===item.id);if(x)x.qty++;else cart.push({...item,qty:1});saveCart();toast("Added to your bag")}
function productsFallback(){return cfg.DEMO_PRODUCTS||[]}
async function loadProducts(){let list=productsFallback();if(cfg.API_BASE){try{const d=await api(`/api/${cfg.PROJECT}/products`);if(d.products?.length)list=d.products}catch(e){toast("Showing preview items — API not connected")}}return list}
function renderProducts(items){const host=$("#products");if(!host)return;host.innerHTML=items.map((p,i)=>`<article class="card"><div class="item-art">${esc(p.emoji||"✦")}</div><div class="muted">${esc(p.category||"Featured")}</div><h3>${esc(p.name)}</h3><p class="muted">${esc(p.description||"Made with care, ready for you.")}</p><div class="price">${money(p.price)}</div><button class="btn" data-add="${i}">Add to bag</button></article>`).join("");host.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>addItem({...items[Number(b.dataset.add)],id:String(items[Number(b.dataset.add)]._id||items[Number(b.dataset.add)].id||items[Number(b.dataset.add)].name)}))}
function setupCheckout(){const f=$("#checkout");if(!f)return;f.onsubmit=async e=>{e.preventDefault();if(!cart.length)return toast("Your bag is empty");const fd=new FormData(f);const payload={customerName:fd.get("name"),phone:fd.get("phone"),address:fd.get("address"),items:cart.map(x=>({name:x.name,price:x.price,quantity:x.qty}))};try{if(cfg.API_BASE){const d=await api(`/api/${cfg.PROJECT}/orders`,{method:"POST",body:JSON.stringify(payload)});toast("Order received: "+d.orderId)}else toast("Preview order placed");cart=[];saveCart();f.reset()}catch(err){toast(err.message)}}}
function renderCart(){const el=$("#cart-items");if(el)el.innerHTML=cart.length?cart.map(x=>`<p>${esc(x.name)} × ${x.qty} <b>${money(x.price*x.qty)}</b></p>`).join(""):"<p>Your bag is empty.</p>";const total=$("#cart-total");if(total)total.textContent=money(cart.reduce((s,x)=>s+x.price*x.qty,0))}
function setupContact(){const f=$("#contact-form");if(!f)return;f.onsubmit=async e=>{e.preventDefault();const fd=new FormData(f);try{if(cfg.API_BASE)await api(`/api/${cfg.PROJECT}/messages`,{method:"POST",body:JSON.stringify({name:fd.get("name"),email:fd.get("email"),message:fd.get("message")})});toast("Message sent");f.reset()}catch(err){toast(err.message)}}}
document.addEventListener("DOMContentLoaded",async()=>{renderCartCount();renderCart();setupCheckout();setupContact();const items=await loadProducts();renderProducts(items);const search=$("#search");if(search)search.oninput=()=>renderProducts(items.filter(x=>x.name.toLowerCase().includes(search.value.toLowerCase())))});
