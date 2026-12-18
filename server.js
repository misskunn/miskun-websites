"use strict";
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { MongoClient, ObjectId } = require("mongodb");

const app = express();
app.use(express.json({ limit: "1mb" }));
const allowed = (process.env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
app.use(cors({ origin(origin, cb) {
  if (!origin || !allowed.length || allowed.includes(origin)) return cb(null, true);
  return cb(new Error("Origin not allowed"));
}}));

const PROJECTS = ["drink", "restaurant", "lamp", "delivery", "creative", "gallery", "solar"];
let db;
const col = name => db.collection(name);
const projectFrom = req => req.params.project;
function validProject(p) { return PROJECTS.includes(p); }
function fail(res, status, message) { return res.status(status).json({ success:false, message }); }
function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  try {
    const data = jwt.verify(token, process.env.JWT_SECRET);
    if (data.role !== "admin") return fail(res, 401, "Unauthorized");
    req.admin = data; next();
  } catch { return fail(res, 401, "Please sign in again"); }
}
app.get("/", (_req,res) => res.json({success:true, name:"MISKUN Shared API", projects:PROJECTS}));
app.get("/api/health", (_req,res) => res.json({success:true, database: db ? "connected":"disconnected"}));

app.post("/api/admin/login", async (req,res) => {
  const {username,password} = req.body || {};
  if (!username || !password || username !== process.env.ADMIN_USERNAME) return fail(res,401,"Invalid username or password");
  const hash = process.env.ADMIN_PASSWORD_HASH || "";
  if (!hash || !await bcrypt.compare(password, hash)) return fail(res,401,"Invalid username or password");
  const token = jwt.sign({role:"admin"}, process.env.JWT_SECRET, {expiresIn:"4h"});
  res.json({success:true,token});
});

app.get("/api/:project/products", async (req,res,next) => {
  try {
    const p = projectFrom(req); if (!validProject(p)) return fail(res,404,"Unknown project");
    const products = await col("products").find({project:p, active:{$ne:false}}).sort({createdAt:-1}).toArray();
    res.json({success:true,count:products.length,products});
  } catch(e){next(e);}
});
app.post("/api/:project/products", auth, async (req,res,next) => {
  try {
    const p = projectFrom(req); if (!validProject(p)) return fail(res,404,"Unknown project");
    const b=req.body||{};
    if (typeof b.name!=="string" || !b.name.trim()) return fail(res,400,"Product name is required");
    const doc={project:p,name:b.name.trim(),description:String(b.description||""),category:String(b.category||"General"),
      price:Number(b.price)||0,stock:Math.max(0,Number(b.stock)||0),image:String(b.image||""),active:b.active!==false,createdAt:new Date(),updatedAt:new Date()};
    const r=await col("products").insertOne(doc); res.status(201).json({success:true,product:{_id:r.insertedId,...doc}});
  }catch(e){next(e);}
});
app.put("/api/:project/products/:id", auth, async(req,res,next)=>{
  try {
    const p=projectFrom(req); if(!validProject(p)||!ObjectId.isValid(req.params.id)) return fail(res,400,"Invalid request");
    const b=req.body||{}, updates={};
    for(const k of ["name","description","category","image"]) if(b[k]!==undefined) updates[k]=String(b[k]);
    for(const k of ["price","stock"]) if(b[k]!==undefined) { const n=Number(b[k]); if(!Number.isFinite(n)||n<0)return fail(res,400,`Invalid ${k}`); updates[k]=n; }
    if(b.active!==undefined) updates.active=!!b.active;
    updates.updatedAt=new Date();
    const r=await col("products").updateOne({_id:new ObjectId(req.params.id),project:p},{$set:updates});
    if(!r.matchedCount)return fail(res,404,"Product not found in this project");
    res.json({success:true});
  }catch(e){next(e);}
});
app.delete("/api/:project/products/:id",auth,async(req,res,next)=>{
  try{
    const p=projectFrom(req); if(!validProject(p)||!ObjectId.isValid(req.params.id))return fail(res,400,"Invalid request");
    const r=await col("products").deleteOne({_id:new ObjectId(req.params.id),project:p});
    if(!r.deletedCount)return fail(res,404,"Product not found");
    res.json({success:true});
  }catch(e){next(e);}
});
app.post("/api/:project/orders",async(req,res,next)=>{
  try{
    const p=projectFrom(req); if(!validProject(p))return fail(res,404,"Unknown project");
    const b=req.body||{};
    if(!Array.isArray(b.items)||!b.items.length)return fail(res,400,"Your cart is empty");
    if(typeof b.customerName!=="string"||!b.customerName.trim())return fail(res,400,"Customer name is required");
    const order={project:p,customerName:b.customerName.trim(),phone:String(b.phone||""),address:String(b.address||""),
      items:b.items.map(x=>({name:String(x.name||"Item"),quantity:Math.max(1,Number(x.quantity)||1),price:Math.max(0,Number(x.price)||0)})),
      total:b.items.reduce((s,x)=>s+Math.max(0,Number(x.price)||0)*Math.max(1,Number(x.quantity)||1),0),
      status:"received",createdAt:new Date()};
    const r=await col("orders").insertOne(order);
    res.status(201).json({success:true,orderId:String(r.insertedId),order});
  }catch(e){next(e);}
});
app.get("/api/admin/:project/orders",auth,async(req,res,next)=>{
  try{const p=projectFrom(req);if(!validProject(p))return fail(res,404,"Unknown project");
    res.json({success:true,orders:await col("orders").find({project:p}).sort({createdAt:-1}).limit(200).toArray()});
  }catch(e){next(e);}
});
app.patch("/api/admin/:project/orders/:id",auth,async(req,res,next)=>{
  try{const p=projectFrom(req);if(!validProject(p)||!ObjectId.isValid(req.params.id))return fail(res,400,"Invalid request");
    const status=String(req.body.status||"");if(!["received","preparing","ready","out-for-delivery","completed","cancelled"].includes(status))return fail(res,400,"Invalid status");
    const r=await col("orders").updateOne({_id:new ObjectId(req.params.id),project:p},{$set:{status,updatedAt:new Date()}});
    if(!r.matchedCount)return fail(res,404,"Order not found");res.json({success:true});
  }catch(e){next(e);}
});
app.post("/api/:project/messages",async(req,res,next)=>{
  try{const p=projectFrom(req);if(!validProject(p))return fail(res,404,"Unknown project");
    const b=req.body||{};if(!String(b.name||"").trim()||!String(b.message||"").trim())return fail(res,400,"Name and message are required");
    const r=await col("messages").insertOne({project:p,name:String(b.name).trim(),email:String(b.email||""),message:String(b.message).trim(),createdAt:new Date()});
    res.status(201).json({success:true,id:String(r.insertedId)});
  }catch(e){next(e);}
});
app.get("/api/admin/:project/messages",auth,async(req,res,next)=>{
  try{const p=projectFrom(req);if(!validProject(p))return fail(res,404,"Unknown project");
    res.json({success:true,messages:await col("messages").find({project:p}).sort({createdAt:-1}).limit(200).toArray()});
  }catch(e){next(e);}
});
app.use((req,res)=>fail(res,404,"Route not found"));
app.use((err,_req,res,_next)=>{console.error(err);res.status(500).json({success:false,message:"Server error"});});

(async()=>{
  if(!process.env.MONGODB_URI||!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32) throw new Error("Set MONGODB_URI and a JWT_SECRET of at least 32 characters");
  const client=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:15000});
  await client.connect(); db=client.db(process.env.DB_NAME||"miskun_shared");
  await db.command({ping:1});
  const port=process.env.PORT||5000;
  app.listen(port,()=>console.log(`MISKUN Shared API listening on ${port}`));
})().catch(e=>{console.error("Startup failed:",e.message);process.exit(1);});
