import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

// Never select the configured live database for tests.
const port = Number(process.env.TEST_MONGO_PORT || 27017);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const database = 'modo_test_' + randomUUID();
Object.assign(process.env, {
  MONGODB_URI: 'mongodb://127.0.0.1:' + port,
  MONGODB_DB: database, VERCEL: '1', ADMIN_EMAIL: 'test@example.test',
});
const { default: app } = await import('../src/server.js');
const { getDB } = await import('../src/db.js');
const { readAdmin, saveAdmin } = await import('../src/adminAccount.js');
const db = getDB();
assert.equal(db.databaseName, database);
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = 'http://127.0.0.1:' + server.address().port + '/api/';
let cookie = '';
let passed = 0;
async function check(route, method, body, status, origin = 'https://modoadmin.vercel.app') {
  const file = body instanceof FormData;
  const headers = { origin, cookie, 'X-Modo-Admin': '1' };
  if (!file) headers['Content-Type'] = 'application/json';
  const r = await fetch(base + route, { method, headers, body: file ? body : JSON.stringify(body) });
  assert.equal(r.status, status, method + ' ' + route + ' returned ' + r.status);
  passed++;
  if (route === 'auth/login' && r.ok) {
    const raw = r.headers.get('set-cookie');
    for (const flag of ['__Host-modo=', 'HttpOnly', 'Secure', 'SameSite=Strict']) assert(raw.includes(flag));
    cookie = raw.split(';')[0];
  }
  return r.json();
}
try {
  const email = process.env.ADMIN_EMAIL;
  const password = randomUUID();
  await saveAdmin(await readAdmin(), email, password);
  await check('orders','GET',undefined,401);
  await check('auth/login','POST',{ email, password },403,'https://unrelated.example');
  const login = await check('auth/login','POST',{ email, password },200);
  assert(!login.token);
  await check('auth/verify','GET',undefined,200);
  await check('admin/sessions','GET',undefined,200);
  const product = { name: 'Bed', description: 'Test bed', category: 'bed-frame', price: 250 };
  const { product: saved } = await check('products','POST',product,200);
  await check('collections','POST',{title:'Beds',subtitle:'Test',category:'bed-frame',order:1},200);
  const item = { productId: saved.id, quantity: 2, price: 9 };
  const order = { items: [item], customerName: 'Test', customerPhone: '1234567890', customerEmail: email, shippingAddress: 'Test address' };
  assert.equal((await check('orders','POST',order,200)).order.total,500);
  await check('orders','POST',{ ...order, items: [] },400);
  await check('reviews','POST',{ productId:saved.id, rating:4, customerName:'Test', comment:'Test review', email },200);
  assert(!('email' in (await check('reviews','GET',undefined,200)).reviews[0]));
  await check('contacts','POST',{name:'Test',email,phone:'',message:'Test'},200);
  await check('contacts','POST',{name:'Test',email,message:[]},400);
  const png = await sharp({ create: {width:8,height:8,channels:3,background:'white'} }).png().toBuffer();
  for (const [data,status] of [[png,200],[Buffer.from('invalid image'),415]]) {
    const form = new FormData();
    form.append('image', new Blob([data], {type:'image/png'}), 'test.png');
    const result = await check('upload','POST',form,status);
    if (status === 200) {
      const response = await fetch(new URL(result.imageUrl, base));
      assert.equal(response.headers.get('content-type'),'image/webp');
      assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).width,8);
    }
  }
  await check('auth/credentials','PUT',{email,currentPassword:password,newPassword:'short'},400);
  const next = randomUUID();
  await check('auth/credentials','PUT',{email,currentPassword:password,newPassword:next},200);
  await check('auth/verify','GET',undefined,401);
  await check('auth/login','POST',{email,password:next},200);
  await check('auth/logout','POST',{},200);
  await check('auth/verify','GET',undefined,401);
  for(let i=0;i<10;i++) await check('newsletter','POST',{email},200);
  await check('newsletter','POST',{email},429);
  console.log(passed,'API checks passed');
} finally {
  server.close();
  await db.dropDatabase();
  await db.client.close();
}
