import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { hashPassword, verifyPassword } from './auth';
import { emitWorkspaceChanged } from './events';
import { USERNAME_PATTERN } from './security';
import type { ServerConfig, UserRecord, UserRole } from './types';

interface DatabaseState {
  users: UserRecord[];
  servers: ServerConfig[];
}

export const DATA_ROOT = process.env.PANEL_DATA_DIR?.trim()
  ? path.resolve(process.env.PANEL_DATA_DIR.trim())
  : path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_ROOT, 'panel-db.json');
export const SERVERS_ROOT = path.join(DATA_ROOT, 'servers');
const BOOTSTRAP_NOTE_PATH = path.join(DATA_ROOT, 'admin-login.txt');

const globalForDb = globalThis as unknown as {
  __hanzDbLock?: Promise<void>;
  __hanzEnvAdminSig?: string;
  __hanzLastGoodDb?: DatabaseState;
};

function cloneDatabaseState(state: DatabaseState): DatabaseState {
  return {
    users: state.users.map((u) => ({ ...u })),
    servers: state.servers.map((s) => ({ ...s })),
  };
}

function readEnvAdminConfig(): { name: string; username: string; password: string } | null {
  const username = (process.env.ADMIN_USERNAME ?? process.env.ADMIN_USER ?? '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? '';
  const rawName = (process.env.ADMIN_NAME ?? '').trim();

  if (!username || !password) return null;
  if (!USERNAME_PATTERN.test(username)) return null;
  if (password.length < 6 || password.length > 128) return null;

  const name = rawName.length >= 2 && rawName.length <= 60 ? rawName : 'Admin';
  return { name, username, password };
}

function syncEnvAdminOnState(state: DatabaseState): void {
  const cfg = readEnvAdminConfig();
  if (!cfg) {
    globalForDb.__hanzEnvAdminSig = undefined;
    return;
  }

  const sig = crypto
    .createHash('sha256')
    .update(`${DATA_ROOT}|${cfg.name}|${cfg.username}|${cfg.password}`)
    .digest('hex');

  const existingIdx = state.users.findIndex((u) => u.username === cfg.username);

  if (globalForDb.__hanzEnvAdminSig === sig && existingIdx !== -1) {
    return;
  }

  let dirty = false;
  if (existingIdx === -1) {
    state.users.push({
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      name: cfg.name,
      username: cfg.username,
      passwordHash: hashPassword(cfg.password),
      role: 'admin',
      createdAt: new Date().toISOString(),
    });
    dirty = true;
  } else {
    const existing = state.users[existingIdx];
    const needsRole = existing.role !== 'admin';
    const needsName = existing.name !== cfg.name;
    const needsPassword = !verifyPassword(cfg.password, existing.passwordHash);
    if (needsRole || needsName || needsPassword) {
      state.users[existingIdx] = {
        ...existing,
        name: cfg.name,
        role: 'admin',
        passwordHash: needsPassword ? hashPassword(cfg.password) : existing.passwordHash,
      };
      dirty = true;
    }
  }

  if (dirty) {
    writeDbSync(state);
  }
  globalForDb.__hanzEnvAdminSig = sig;
}

// Panel baru yang belum punya admin (dan tanpa ADMIN_* di .env) dibuatkan akun
// admin dengan password acak. Kredensialnya ditulis ke log dan ke data/admin-login.txt.
function ensureBootstrapAdmin(state: DatabaseState): void {
  if (state.users.some((u) => u.role === 'admin')) return;

  const password = crypto.randomBytes(9).toString('base64url');
  state.users.push({
    id: `usr_${crypto.randomBytes(6).toString('hex')}`,
    name: 'Admin',
    username: 'admin',
    passwordHash: hashPassword(password),
    role: 'admin',
    createdAt: new Date().toISOString(),
  });
  writeDbSync(state);

  try {
    fs.writeFileSync(
      BOOTSTRAP_NOTE_PATH,
      `Login admin pertama Hanz Panel\nusername: admin\npassword: ${password}\n\nBuka /admin, masuk, lalu ganti password ini dan hapus file ini.\n`,
      { encoding: 'utf8', mode: 0o600 }
    );
  } catch {
    // Folder data tidak bisa ditulis, cukup andalkan log di bawah.
  }
  console.log(`[hanz-panel] Akun admin pertama dibuat. username: admin, password: ${password}`);
}

// Data lama masih memakai email. Username diambil dari bagian sebelum "@",
// dan diberi akhiran angka kalau bentrok.
function migrateLegacyUsers(state: DatabaseState): boolean {
  let changed = false;
  const taken = new Set(
    state.users.map((u) => u.username).filter((u): u is string => typeof u === 'string' && u !== '')
  );

  for (const user of state.users as Array<UserRecord & { email?: string }>) {
    if (user.username) continue;
    const base =
      (user.email ?? user.name ?? 'user')
        .split('@')[0]
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '')
        .slice(0, 28) || 'user';
    let candidate = base.length >= 3 ? base : `${base}user`;
    let n = 2;
    while (taken.has(candidate)) {
      candidate = `${base}${n}`;
      n += 1;
    }
    taken.add(candidate);
    user.username = candidate;
    delete user.email;
    changed = true;
  }
  return changed;
}

function ensureDirs(): void {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
  }
  if (!fs.existsSync(SERVERS_ROOT)) {
    fs.mkdirSync(SERVERS_ROOT, { recursive: true });
  }
}

function readDbSync(): DatabaseState {
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    if (globalForDb.__hanzLastGoodDb) {
      return cloneDatabaseState(globalForDb.__hanzLastGoodDb);
    }
    const initial: DatabaseState = { users: [], servers: [] };
    writeDbSync(initial);
    syncEnvAdminOnState(initial);
    ensureBootstrapAdmin(initial);
    globalForDb.__hanzLastGoodDb = cloneDatabaseState(initial);
    return initial;
  }

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState> | null;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid database structure');
      }
      const state: DatabaseState = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        servers: Array.isArray(parsed.servers) ? parsed.servers : [],
      };
      if (migrateLegacyUsers(state)) {
        writeDbSync(state);
      }
      syncEnvAdminOnState(state);
      ensureBootstrapAdmin(state);
      globalForDb.__hanzLastGoodDb = cloneDatabaseState(state);
      return state;
    } catch (err) {
      lastErr = err;
    }
  }

  console.warn('[hanz-db] Gagal membaca file database, memakai data terakhir yang valid:', lastErr);
  if (globalForDb.__hanzLastGoodDb) {
    return cloneDatabaseState(globalForDb.__hanzLastGoodDb);
  }
  return { users: [], servers: [] };
}

function writeDbSync(state: DatabaseState): void {
  ensureDirs();
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
  globalForDb.__hanzLastGoodDb = cloneDatabaseState(state);
}

async function withWriteLock<T>(fn: () => T | Promise<T>): Promise<T> {
  const prev = globalForDb.__hanzDbLock || Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForDb.__hanzDbLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export function getServerDirectory(serverId: string): string {
  ensureDirs();
  const safeId = serverId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId || safeId !== serverId) {
    throw new Error('Server ID tidak valid.');
  }
  return path.join(SERVERS_ROOT, safeId);
}

export function getUserByUsername(username: string): UserRecord | undefined {
  const needle = username.trim().toLowerCase();
  return readDbSync().users.find((u) => u.username === needle);
}

export function getUserById(id: string): UserRecord | undefined {
  const db = readDbSync();
  return db.users.find((u) => u.id === id);
}

export function listAllUsers(): UserRecord[] {
  return readDbSync().users;
}

export async function createUserByAdmin(input: {
  name: string;
  username: string;
  passwordHash: string;
  role: UserRole;
}): Promise<UserRecord> {
  return withWriteLock(() => {
    const db = readDbSync();
    if (db.users.some((u) => u.username === input.username)) {
      throw new Error('Username sudah dipakai akun lain.');
    }

    const user: UserRecord = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      name: input.name,
      username: input.username,
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    writeDbSync(db);
    emitWorkspaceChanged('user:create');
    return user;
  });
}

export async function updateUserRecord(
  userId: string,
  patch: Partial<Pick<UserRecord, 'name' | 'username' | 'role' | 'passwordHash'>>
): Promise<UserRecord> {
  return withWriteLock(() => {
    const db = readDbSync();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) {
      throw new Error('User tidak ditemukan.');
    }

    if (patch.username && db.users.some((u) => u.id !== userId && u.username === patch.username)) {
      throw new Error('Username sudah dipakai akun lain.');
    }

    const current = db.users[idx];
    if (current.role === 'admin' && patch.role === 'user') {
      const adminCount = db.users.filter((u) => u.role === 'admin').length;
      if (adminCount <= 1) {
        throw new Error('Minimal harus ada satu admin aktif di sistem.');
      }
    }

    const updated: UserRecord = { ...current, ...patch };
    db.users[idx] = updated;
    writeDbSync(db);
    emitWorkspaceChanged('user:update');
    return updated;
  });
}

export async function deleteUserRecord(userId: string): Promise<void> {
  return withWriteLock(() => {
    const db = readDbSync();
    const target = db.users.find((u) => u.id === userId);
    if (!target) {
      throw new Error('User tidak ditemukan.');
    }
    if (target.role === 'admin') {
      const adminCount = db.users.filter((u) => u.role === 'admin').length;
      if (adminCount <= 1) {
        throw new Error('Tidak dapat menghapus satu-satunya akun admin.');
      }
    }
    db.users = db.users.filter((u) => u.id !== userId);
    writeDbSync(db);
    emitWorkspaceChanged('user:delete');
  });
}

export function listAllServers(): ServerConfig[] {
  return readDbSync().servers;
}

export function listServersForUser(userId: string, role: string): ServerConfig[] {
  const servers = readDbSync().servers;
  if (role === 'admin') {
    return servers;
  }
  return servers.filter((s) => s.ownerId === userId);
}

export function getServerById(serverId: string): ServerConfig | undefined {
  return readDbSync().servers.find((s) => s.id === serverId);
}

export async function createServerRecord(
  config: Omit<ServerConfig, 'id' | 'createdAt' | 'updatedAt'>
): Promise<ServerConfig> {
  return withWriteLock(() => {
    const db = readDbSync();
    const now = new Date().toISOString();
    let generatedId = crypto.randomBytes(4).toString('hex');
    while (db.servers.some((s) => s.id === generatedId)) {
      generatedId = crypto.randomBytes(4).toString('hex');
    }
    const server: ServerConfig = {
      ...config,
      id: generatedId,
      createdAt: now,
      updatedAt: now,
    };
    db.servers.push(server);
    writeDbSync(db);

    const dir = getServerDirectory(server.id);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    emitWorkspaceChanged('server:create');
    return server;
  });
}

export async function updateServerRecord(
  serverId: string,
  patch: Partial<
    Pick<
      ServerConfig,
      | 'ownerId'
      | 'name'
      | 'description'
      | 'startupCommand'
      | 'port'
      | 'memoryLimitMb'
      | 'cpuLimitPercent'
      | 'autoRestart'
      | 'expiresAt'
    >
  >
): Promise<ServerConfig> {
  return withWriteLock(() => {
    const db = readDbSync();
    const idx = db.servers.findIndex((s) => s.id === serverId);
    if (idx === -1) {
      throw new Error('Server tidak ditemukan.');
    }
    const updated: ServerConfig = {
      ...db.servers[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    db.servers[idx] = updated;
    writeDbSync(db);
    emitWorkspaceChanged('server:update');
    return updated;
  });
}

export async function deleteServerRecord(serverId: string): Promise<void> {
  return withWriteLock(() => {
    const db = readDbSync();
    db.servers = db.servers.filter((s) => s.id !== serverId);
    writeDbSync(db);

    const dir = getServerDirectory(serverId);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    emitWorkspaceChanged('server:delete');
  });
}
