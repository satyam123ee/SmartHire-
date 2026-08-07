const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');

const BASE = 'http://127.0.0.1:5050';
const MONGOD_PATH = 'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe';

const request = async (method, urlPath, body, token) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isPortOpen = (port) =>
  new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port }, () => {
      socket.end();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });

const waitForPort = async (port, attempts = 20) => {
  for (let i = 0; i < attempts; i += 1) {
    if (await isPortOpen(port)) return;
    await sleep(500);
  }
  throw new Error(`MongoDB did not start on port ${port}`);
};

const waitForServer = (proc) =>
  new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server startup timeout')), 30000);

    proc.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      process.stdout.write(text);
      if (text.includes('Server running')) {
        clearTimeout(timeout);
        resolve();
      }
    });

    proc.stderr.on('data', (chunk) => process.stderr.write(chunk.toString()));
    proc.on('exit', (code) => {
      if (code !== 0 && code !== null) {
        clearTimeout(timeout);
        reject(new Error(`Server exited with code ${code}`));
      }
    });
  });

const startMongo = async () => {
  const mongoPort = 27018;
  const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'smarthire-mongo-'));
  const proc = spawn(
    MONGOD_PATH,
    ['--dbpath', dbPath, '--port', String(mongoPort), '--bind_ip', '127.0.0.1'],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  await waitForPort(mongoPort);
  return { proc, dbPath, mongoPort };
};

const stopProcess = (proc) =>
  new Promise((resolve) => {
    if (!proc || proc.killed) return resolve();
    proc.once('exit', () => resolve());
    proc.kill();
    setTimeout(resolve, 1000);
  });

const run = async () => {
  let mongo;
  let server;
  let mongoUri = 'mongodb://127.0.0.1:27017/smarthire-verify';
  const suffix = Date.now();
  const email = `test-${suffix}@example.com`;
  const otherEmail = `other-${suffix}@example.com`;

  try {
    if (await isPortOpen(27017)) {
      console.log('Using existing MongoDB on port 27017');
    } else {
      mongo = await startMongo();
      mongoUri = `mongodb://127.0.0.1:${mongo.mongoPort}/smarthire-verify`;
      console.log(`Started MongoDB on port ${mongo.mongoPort}`);
    }

    server = spawn(process.execPath, ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: {
        ...process.env,
        PORT: '5050',
        MONGO_URI: mongoUri,
        JWT_SECRET: 'verify-test-jwt-secret-min-32-chars',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await waitForServer(server);

    let res = await request('POST', '/api/auth/register', {
      name: 'Test User',
      email,
      password: 'password123',
    });
    assert(res.status === 201, `Register failed: ${res.status}`);
    assert(res.data.token, 'Register missing token');
    const token = res.data.token;

    res = await request('POST', '/api/auth/login', {
      email,
      password: 'password123',
    });
    assert(res.status === 200, `Login failed: ${res.status}`);
    assert(res.data.token, 'Login missing token');

    res = await request('GET', '/api/auth/me', null, token);
    assert(res.status === 200, `Get me failed: ${res.status}`);
    assert(res.data.user.email === email, 'Get me wrong user');

    res = await request('GET', '/api/auth/me');
    assert(res.status === 401, `Unauthenticated me should be 401, got ${res.status}`);

    res = await request('POST', '/api/jobs', {
      company: 'Acme Corp',
      role: 'Backend Engineer',
      notes: 'Applied via referral',
    }, token);
    assert(res.status === 201, `Create job failed: ${res.status}`);
    const jobId = res.data.job._id;

    res = await request('GET', '/api/jobs', null, token);
    assert(res.status === 200, `List jobs failed: ${res.status}`);
    assert(res.data.jobs.length === 1, 'Expected one job');

    res = await request('GET', `/api/jobs/${jobId}`, null, token);
    assert(res.status === 200, `Get job failed: ${res.status}`);

    res = await request('PATCH', `/api/jobs/${jobId}`, { status: 'interview' }, token);
    assert(res.status === 200, `Update job failed: ${res.status}`);
    assert(res.data.job.status === 'interview', 'Job status not updated');

    res = await request('DELETE', `/api/jobs/${jobId}`, null, token);
    assert(res.status === 200, `Delete job failed: ${res.status}`);

    res = await request('GET', `/api/jobs/${jobId}`, null, token);
    assert(res.status === 404, `Deleted job should 404, got ${res.status}`);

    res = await request('POST', '/api/auth/register', {
      name: 'Other User',
      email: otherEmail,
      password: 'password123',
    });
    const otherToken = res.data.token;

    res = await request('POST', '/api/jobs', {
      company: 'Other Co',
      role: 'Dev',
    }, otherToken);
    const otherJobId = res.data.job._id;

    res = await request('GET', `/api/jobs/${otherJobId}`, null, token);
    assert(res.status === 404, `Other user job should 404 for owner, got ${res.status}`);

    console.log('\nAll API verification checks passed.');
    process.exit(0);
  } finally {
    await stopProcess(server);
    if (mongo?.proc) {
      await stopProcess(mongo.proc);
      try {
        fs.rmSync(mongo.dbPath, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors on Windows file locks
      }
    }
  }
};

run().catch((err) => {
  console.error('\nVerification failed:', err.message);
  process.exit(1);
});
