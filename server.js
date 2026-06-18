const http = require('http');
const fsp = require('fs/promises');
const path = require('path');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_FILE = path.join(__dirname, 'department-tracker.html');
const DEFAULT_DATA_DIR = process.platform === 'win32' ? path.join(__dirname, '.data') : '/data';
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || DEFAULT_DATA_DIR;
const DATA_FILE = path.join(DATA_DIR, 'department-tracker-storage.json');
const MAX_BODY_BYTES = 1024 * 1024;

async function ensureDataDir(){
  await fsp.mkdir(DATA_DIR, { recursive:true });
}

async function readStore(){
  await ensureDataDir();
  try{
    const raw = await fsp.readFile(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  }catch(error){
    if(error.code === 'ENOENT') return {};
    throw error;
  }
}

async function writeStore(store){
  await ensureDataDir();
  const tmpFile = DATA_FILE + '.tmp';
  await fsp.writeFile(tmpFile, JSON.stringify(store, null, 2), 'utf8');
  await fsp.rename(tmpFile, DATA_FILE);
}

function sendJson(res, statusCode, payload){
  res.writeHead(statusCode, {
    'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'no-store'
  });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, text){
  res.writeHead(statusCode, { 'Content-Type':'text/plain; charset=utf-8' });
  res.end(text);
}

function validKey(key){
  return /^[A-Za-z0-9._-]{1,80}$/.test(key);
}

function readBody(req){
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      body += chunk;
      if(Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES){
        reject(new Error('request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

async function serveTracker(res){
  const html = await fsp.readFile(PUBLIC_FILE, 'utf8');
  res.writeHead(200, {
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'no-store'
  });
  res.end(html);
}

async function handleStorage(req, res, key){
  if(!validKey(key)){
    sendJson(res, 400, { error:'invalid storage key' });
    return;
  }

  if(req.method === 'GET'){
    const store = await readStore();
    sendJson(res, 200, store[key] || { value:null });
    return;
  }

  if(req.method === 'PUT'){
    const body = await readBody(req);
    const payload = body ? JSON.parse(body) : {};
    if(typeof payload.value !== 'string'){
      sendJson(res, 400, { error:'value must be a string' });
      return;
    }
    const store = await readStore();
    store[key] = {
      value:payload.value,
      updatedAt:new Date().toISOString()
    };
    await writeStore(store);
    sendJson(res, 200, { ok:true, updatedAt:store[key].updatedAt });
    return;
  }

  res.writeHead(405, { Allow:'GET, PUT' });
  res.end();
}

const server = http.createServer(async (req, res) => {
  try{
    const url = new URL(req.url, 'http://localhost');
    const storageMatch = url.pathname.match(/^\/api\/storage\/([^/]+)$/);

    if(req.method === 'GET' && (url.pathname === '/' || url.pathname === '/department-tracker.html')){
      await serveTracker(res);
      return;
    }

    if(req.method === 'GET' && url.pathname === '/healthz'){
      sendJson(res, 200, { ok:true });
      return;
    }

    if(storageMatch){
      await handleStorage(req, res, decodeURIComponent(storageMatch[1]));
      return;
    }

    sendText(res, 404, 'Not found');
  }catch(error){
    console.error(error);
    sendJson(res, 500, { error:'server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Department Tracker listening on ${HOST}:${PORT}`);
  console.log(`Data file: ${DATA_FILE}`);
});
