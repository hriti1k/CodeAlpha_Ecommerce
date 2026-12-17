const express=require('express');
const path=require('node:path');
const {createStore,StoreError}=require('./store');
const app=express(), store=createStore(process.env.DB_PATH||path.join(__dirname,'data','shop.db'));
const secure=process.env.COOKIE_SECURE==='true'||process.env.NODE_ENV==='production';
const cookieOptions={httpOnly:true,sameSite:'strict',secure,path:'/'};
app.disable('x-powered-by');
app.use((req,res,next)=>{res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});next();});
app.use('/api',express.json({limit:'16kb'}));
app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'Cross-site request denied.'});next();});
function token(req){return (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('shop_session='))?.slice(13);}
function auth(req,res,next){req.user=store.session(token(req));if(!req.user)return res.status(401).json({error:'Please sign in first.'});next();}
const attempts=new Map();function authLimit(req,res,next){const now=Date.now();if(attempts.size>10000)for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);const ip=req.ip;let entry=attempts.get(ip);if(!entry||entry.until<=now){entry={n:0,until:now+600000};attempts.set(ip,entry);}if(++entry.n>30)return res.status(429).json({error:'Too many attempts. Try again later.'});next();}
function setSession(req,res,user){store.logout(token(req));res.cookie('shop_session',store.newSession(user.id),{...cookieOptions,maxAge:7*86400000});res.json({user});}
app.post('/api/register',authLimit,(req,res)=>{const {name,email,password}=req.body||{};setSession(req,res,store.register(name,email,password));});
app.post('/api/login',authLimit,(req,res)=>{const {email,password}=req.body||{};setSession(req,res,store.login(email,password));});
app.post('/api/logout',(req,res)=>{store.logout(token(req));res.clearCookie('shop_session',cookieOptions);res.json({ok:true});});
app.get('/api/me',(req,res)=>res.json({user:store.session(token(req))}));
app.get('/api/products',(req,res)=>res.json(store.products()));
app.get('/api/products/:id',(req,res)=>res.json(store.product(Number(req.params.id))));
app.get('/api/cart',auth,(req,res)=>res.json(store.cart(req.user.id)));
app.put('/api/cart/:id',auth,(req,res)=>res.json(store.setCart(req.user.id,Number(req.params.id),req.body?.quantity)));
app.post('/api/orders',auth,(req,res)=>res.status(201).json(store.checkout(req.user.id,req.body?.address)));
app.get('/api/orders',auth,(req,res)=>res.json(store.orders(req.user.id)));
app.use('/api',(req,res)=>res.status(404).json({error:'Not found.'}));
app.use(express.static(path.join(__dirname,'public')));
app.use((err,req,res,next)=>{if(err instanceof StoreError)return res.status(err.status).json({error:err.message});if(err.status===400||err.status===413)return res.status(err.status).json({error:'Invalid request body.'});console.error(err);res.status(500).json({error:'Something went wrong.'});});
const port=process.env.PORT||3001;app.listen(port,()=>console.log(`ShopNest running at http://localhost:${port}`));
