const { DatabaseSync } = require('node:sqlite');
const { randomBytes, scryptSync, timingSafeEqual, createHash } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { dirname } = require('node:path');
class StoreError extends Error { constructor(message,status=400){ super(message); this.status=status; } }
const extraProducts = require('./catalog');
const products = [
 ['Studio Headphones','Electronics',249900,18,'🎧','Soft ear cushions, adjustable headband and rich stereo sound.'],
 ['Everyday Backpack','Accessories',129900,20,'🎒','Lightweight backpack with a padded laptop compartment and pockets.'],
 ['Classic Sneakers','Fashion',199900,15,'👟','Breathable everyday sneakers with a comfortable rubber sole.'],
 ['Desk Lamp','Home',89900,24,'💡','Compact desk lamp for your workspace or bedside table.'],
 ['Smart Watch','Electronics',299900,12,'⌚','A minimal digital watch with daily activity features.'],
 ['Insulated Bottle','Accessories',59900,25,'🥤','Reusable insulated bottle for daily travel and study.'],
 ['Cotton Hoodie','Fashion',149900,16,'🧥','Relaxed-fit cotton-blend hoodie for everyday wear.'],
 ['Ceramic Mug','Home',39900,30,'☕','Minimal ceramic mug, ideal for coffee or tea.']
];
const hashToken = token => createHash('sha256').update(token).digest('hex');
function createStore(file){
 if(file!==':memory:') mkdirSync(dirname(file),{recursive:true});
 const db = new DatabaseSync(file); db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
 db.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>=0), stock INTEGER NOT NULL CHECK(stock>=0), icon TEXT NOT NULL, description TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS cart(user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, product_id INTEGER REFERENCES products(id), quantity INTEGER NOT NULL CHECK(quantity>0), PRIMARY KEY(user_id,product_id));
 CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), total INTEGER NOT NULL, address TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS order_items(order_id INTEGER REFERENCES orders(id), product_id INTEGER REFERENCES products(id), name TEXT NOT NULL, price INTEGER NOT NULL, quantity INTEGER NOT NULL, PRIMARY KEY(order_id,product_id));
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);`);
 const q = (sql,...args)=>db.prepare(sql).all(...args), one=(sql,...args)=>db.prepare(sql).get(...args), run=(sql,...args)=>db.prepare(sql).run(...args);
 const tx=fn=>{db.exec('BEGIN IMMEDIATE'); try {const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');throw e;}};
 // Idempotent catalog upgrade: leave existing IDs, stock, carts and orders intact.
 tx(()=>{const exists=db.prepare('SELECT id FROM products WHERE name=? AND category=?');const insert=db.prepare('INSERT INTO products(name,category,price,stock,icon,description) VALUES(?,?,?,?,?,?)');for(const p of [...products,...extraProducts])if(!exists.get(p[0],p[1]))insert.run(...p);});
 function register(name,email,password){
  if(typeof name!=='string'||typeof email!=='string'||typeof password!=='string')throw new StoreError('Enter name, email and password.');
  name=name.trim();email=email.trim().toLowerCase();
  if(!name||name.length>80||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||password.length>128)throw new StoreError('Use a valid email, name and 8–128 character password.');
  if(one('SELECT id FROM users WHERE email=?',email))throw new StoreError('Email already registered.',409);
  const salt=randomBytes(16).toString('hex'), digest=scryptSync(password,salt,64).toString('hex');
  try{const id=Number(run('INSERT INTO users(name,email,password) VALUES(?,?,?)',name,email,`${salt}:${digest}`).lastInsertRowid);return {id,name,email};}catch(e){if(String(e.message).includes('UNIQUE'))throw new StoreError('Email already registered.',409);throw e;}
 }
 function login(email,password){
  if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length>128)throw new StoreError('Invalid email or password.',401);
  const user=one('SELECT * FROM users WHERE email=?',email.trim().toLowerCase());
  const [salt,digest]=user?user.password.split(':'):['00000000000000000000000000000000','0'.repeat(128)];
  const valid=timingSafeEqual(scryptSync(password,salt,64),Buffer.from(digest,'hex'));
  if(!user||!valid)throw new StoreError('Invalid email or password.',401);
  return {id:user.id,name:user.name,email:user.email};
 }
 function newSession(id){const token=randomBytes(32).toString('hex');run('DELETE FROM sessions WHERE expires<=?',Date.now());run('INSERT INTO sessions VALUES(?,?,?)',hashToken(token),id,Date.now()+7*86400000);return token;}
 function session(token){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null;return one('SELECT u.id,u.name,u.email FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?',hashToken(token),Date.now())||null;}
 function logout(token){if(typeof token==='string')run('DELETE FROM sessions WHERE token=?',hashToken(token));}
 function product(id){const p=one('SELECT * FROM products WHERE id=?',id);if(!p)throw new StoreError('Product not found.',404);return p;}
 function cart(uid){const items=q('SELECT p.*,c.quantity FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=? ORDER BY p.id',uid);return {items,total:items.reduce((s,p)=>s+p.price*p.quantity,0)};}
 function setCart(uid,id,quantity){if(!Number.isSafeInteger(id)||!Number.isSafeInteger(quantity)||quantity<0||quantity>99)throw new StoreError('Invalid product or quantity.');const p=product(id);if(quantity>p.stock)throw new StoreError('Not enough stock.');if(quantity===0)run('DELETE FROM cart WHERE user_id=? AND product_id=?',uid,id);else run('INSERT INTO cart VALUES(?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=excluded.quantity',uid,id,quantity);return cart(uid);}
 function checkout(uid,address){if(typeof address!=='string'||address.trim().length<10||address.length>500)throw new StoreError('Enter a delivery address (10–500 characters).');return tx(()=>{const {items,total}=cart(uid);if(!items.length)throw new StoreError('Your cart is empty.');for(const p of items)if(p.quantity>p.stock)throw new StoreError(`${p.name} has insufficient stock.`);const id=Number(run('INSERT INTO orders(user_id,total,address,status) VALUES(?,?,?,?)',uid,total,address.trim(),'Confirmed').lastInsertRowid);for(const p of items){run('UPDATE products SET stock=stock-? WHERE id=?',p.quantity,p.id);run('INSERT INTO order_items VALUES(?,?,?,?,?)',id,p.id,p.name,p.price,p.quantity);}run('DELETE FROM cart WHERE user_id=?',uid);return {id,total,status:'Confirmed'};});}
 function orders(uid){return q('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC',uid).map(o=>({...o,items:q('SELECT product_id,name,price,quantity FROM order_items WHERE order_id=?',o.id)}));}
 return {register,login,newSession,session,logout,products:()=>q('SELECT * FROM products ORDER BY id'),product,cart,setCart,checkout,orders,close:()=>db.close()};
}
module.exports={createStore,StoreError};
