import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface PermissionSeed {
  code: string;
  module: string;
  label: string;
  description: string;
}

export const PERMISSION_CATALOG: PermissionSeed[] = [
  {
    code: 'dashboard.view',
    module: 'Dashboard',
    label: 'Lihat Ringkasan',
    description: 'Mengakses metrik utama, grafik aktivitas, dan ringkasan peran.',
  },
  {
    code: 'workspaces.read',
    module: 'Workspace & Projek',
    label: 'Lihat Workspace & Projek',
    description: 'Melihat daftar workspace, projek di dalamnya, serta anggota tim yang ditugaskan.',
  },
  {
    code: 'workspaces.manage',
    module: 'Workspace & Projek',
    label: 'Kelola Workspace',
    description: 'Membuat, memperbarui, mengarsipkan, dan menghapus workspace.',
  },
  {
    code: 'projects.manage',
    module: 'Workspace & Projek',
    label: 'Kelola Projek & Penugasan',
    description: 'Membuat, mengubah, menghapus projek, serta menugaskan banyak anggota tim.',
  },
  {
    code: 'users.read',
    module: 'Pengguna',
    label: 'Lihat Pengguna',
    description: 'Melihat daftar, pencarian, filter, dan detail akun pengguna.',
  },
  {
    code: 'users.create',
    module: 'Pengguna',
    label: 'Tambah Pengguna',
    description: 'Membuat akun pengguna baru dan menetapkan peran awal.',
  },
  {
    code: 'users.update',
    module: 'Pengguna',
    label: 'Ubah Pengguna',
    description: 'Memperbarui data profil, peran, status akun, serta mengatur ulang kata sandi.',
  },
  {
    code: 'users.delete',
    module: 'Pengguna',
    label: 'Hapus Pengguna',
    description: 'Menghapus akun pengguna non-permanen dari sistem.',
  },
  {
    code: 'roles.read',
    module: 'Peran & Izin',
    label: 'Lihat Peran',
    description: 'Melihat daftar peran dan matriks hak akses sistem.',
  },
  {
    code: 'roles.manage',
    module: 'Peran & Izin',
    label: 'Kelola Peran & Izin',
    description: 'Membuat peran kustom, menghapus peran non-sistem, dan mengubah izin.',
  },
  {
    code: 'audit.read',
    module: 'Aktivitas',
    label: 'Lihat Log Audit',
    description: 'Menelusuri riwayat autentikasi dan perubahan data di sistem.',
  },
  {
    code: 'profile.edit',
    module: 'Akun & Profil',
    label: 'Kelola Profil Pribadi',
    description: 'Mengedit informasi profil, kata sandi, sesi aktif, dan preferensi akun.',
  },
];

export const ROLE_SEEDS = [
  {
    slug: 'admin',
    name: 'Administrator',
    description: 'Akses penuh ke seluruh konfigurasi sistem, manajemen pengguna, peran, dan audit keamanan.',
    isSystem: 1,
    permissions: PERMISSION_CATALOG.map((p) => p.code),
  },
  {
    slug: 'manajer',
    name: 'Manajer',
    description: 'Mengelola workspace, projek, anggota tim, memantau aktivitas operasional, dan meninjau konfigurasi peran.',
    isSystem: 1,
    permissions: [
      'dashboard.view',
      'workspaces.read',
      'workspaces.manage',
      'projects.manage',
      'users.read',
      'users.create',
      'users.update',
      'roles.read',
      'audit.read',
      'profile.edit',
    ],
  },
  {
    slug: 'editor',
    name: 'Editor',
    description: 'Mengelola projek dan penugasan tim di dalam workspace, melihat direktori pengguna, serta akun pribadi.',
    isSystem: 1,
    permissions: [
      'dashboard.view',
      'workspaces.read',
      'projects.manage',
      'users.read',
      'audit.read',
      'profile.edit',
    ],
  },
  {
    slug: 'pengamat',
    name: 'Pengamat',
    description: 'Akses dasar untuk melihat ringkasan dashboard, daftar workspace dan projek, serta profil pribadi.',
    isSystem: 1,
    permissions: ['dashboard.view', 'workspaces.read', 'profile.edit'],
  },
];

export const AVATAR_ASSETS = {
  admin: '/images/avatar_indonesian_admin_1798059893135.jpg',
  manager: '/images/avatar_indonesian_manager_1798059892968.jpg',
  editor: '/images/avatar_indonesian_editor_1798059893058.jpg',
  viewer: '/images/avatar_indonesian_viewer_1798059894028.jpg',
};

function resolveDatabasePath(): string {
  const cwd = process.cwd();
  const configured = process.env.SQLITE_DB_PATH?.trim();
  const dataDir = path.resolve(cwd, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  if (!configured) {
    return path.join(dataDir, 'karsa.sqlite');
  }

  const candidate = path.resolve(cwd, configured);
  if (candidate.startsWith(dataDir + path.sep) || candidate === path.join(dataDir, 'karsa.sqlite')) {
    fs.mkdirSync(path.dirname(candidate), { recursive: true });
    return candidate;
  }

  return path.join(dataDir, 'karsa.sqlite');
}

const dbPath = resolveDatabasePath();
const globalForDb = globalThis as unknown as {
  __karsaDb?: InstanceType<typeof Database>;
  __karsaDbInitialized?: boolean;
};

export const db =
  globalForDb.__karsaDb ??
  (() => {
    const conn = new Database(dbPath);
    conn.pragma('journal_mode = WAL');
    conn.pragma('foreign_keys = ON');
    conn.pragma('busy_timeout = 5000');
    globalForDb.__karsaDb = conn;
    return conn;
  })();

export function initSchema(): void {
  if (globalForDb.__karsaDbInitialized) return;
  globalForDb.__karsaDbInitialized = true;
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_system INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS permissions (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      module TEXT NOT NULL,
      label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id TEXT NOT NULL,
      permission_id TEXT NOT NULL,
      PRIMARY KEY (role_id, permission_id),
      FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
      FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      role_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
      department TEXT NOT NULL DEFAULT 'Umum',
      job_title TEXT NOT NULL DEFAULT 'Anggota Tim',
      phone TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
      timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
      notify_email INTEGER NOT NULL DEFAULT 1,
      notify_security INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT,
      FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_users_role_id ON users(role_id);
    CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
    CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at);

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      device_label TEXT NOT NULL DEFAULT 'Peramban Web',
      ip_address TEXT NOT NULL DEFAULT '—',
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT,
      actor_name TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
      created_at TEXT NOT NULL,
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'slate' CHECK (color IN ('slate', 'blue', 'emerald', 'amber', 'rose')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_workspaces_status ON workspaces(status);
    CREATE INDEX IF NOT EXISTS idx_workspaces_updated_at ON workspaces(updated_at DESC);

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'active', 'on_hold', 'completed')),
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
      progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
      start_date TEXT NOT NULL DEFAULT '',
      due_date TEXT NOT NULL DEFAULT '',
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_projects_workspace_id ON projects(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
    CREATE INDEX IF NOT EXISTS idx_projects_priority ON projects(priority);

    CREATE TABLE IF NOT EXISTS project_members (
      project_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      assigned_by TEXT,
      assigned_at TEXT NOT NULL,
      PRIMARY KEY (project_id, user_id),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_project_members_user_id ON project_members(user_id);
  `);

  ensureCoreRbacSeed();
  ensureWorkspacePermissionsMigrated();
  ensureSampleWorkspacesIfUsersExist();
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function ensureCoreRbacSeed(): void {
  const now = new Date().toISOString();

  const insertPerm = db.prepare(`
    INSERT INTO permissions (id, code, module, label, description)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET
      module = excluded.module,
      label = excluded.label,
      description = excluded.description
  `);

  const insertRole = db.prepare(`
    INSERT OR IGNORE INTO roles (id, slug, name, description, is_system, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const getRoleBySlug = db.prepare('SELECT id FROM roles WHERE slug = ?');
  const getPermByCode = db.prepare('SELECT id FROM permissions WHERE code = ?');
  const linkRolePerm = db.prepare(`
    INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
    VALUES (?, ?)
  `);

  const seedTx = db.transaction(() => {
    for (const perm of PERMISSION_CATALOG) {
      insertPerm.run(newId('prm'), perm.code, perm.module, perm.label, perm.description);
    }

    for (const roleSeed of ROLE_SEEDS) {
      insertRole.run(
        newId('rol'),
        roleSeed.slug,
        roleSeed.name,
        roleSeed.description,
        roleSeed.isSystem,
        now,
        now,
      );

      const roleRow = getRoleBySlug.get(roleSeed.slug) as { id: string } | undefined;
      if (!roleRow) continue;

      const existingCount = db
        .prepare('SELECT COUNT(*) as cnt FROM role_permissions WHERE role_id = ?')
        .get(roleRow.id) as { cnt: number };

      if (existingCount.cnt === 0) {
        for (const code of roleSeed.permissions) {
          const permRow = getPermByCode.get(code) as { id: string } | undefined;
          if (permRow) {
            linkRolePerm.run(roleRow.id, permRow.id);
          }
        }
      }
    }
  });

  seedTx();
}

export function ensureWorkspacePermissionsMigrated(): void {
  if (getSetting('workspace_perms_migrated_v1') === '1') return;

  const getRoleBySlug = db.prepare('SELECT id FROM roles WHERE slug = ?');
  const getPermByCode = db.prepare('SELECT id FROM permissions WHERE code = ?');
  const linkRolePerm = db.prepare(`
    INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
    VALUES (?, ?)
  `);

  const migrateTx = db.transaction(() => {
    const grants: Record<string, string[]> = {
      admin: ['workspaces.read', 'workspaces.manage', 'projects.manage'],
      manajer: ['workspaces.read', 'workspaces.manage', 'projects.manage'],
      editor: ['workspaces.read', 'projects.manage'],
      pengamat: ['workspaces.read'],
    };

    for (const [slug, codes] of Object.entries(grants)) {
      const roleRow = getRoleBySlug.get(slug) as { id: string } | undefined;
      if (!roleRow) continue;
      for (const code of codes) {
        const permRow = getPermByCode.get(code) as { id: string } | undefined;
        if (permRow) {
          linkRolePerm.run(roleRow.id, permRow.id);
        }
      }
    }

    setSetting('workspace_perms_migrated_v1', '1');
  });

  migrateTx();
}

export function ensureSampleWorkspacesIfUsersExist(): void {
  if (getSetting('sample_workspaces_seeded_v1') === '1') return;
  const userRows = db
    .prepare('SELECT id, name, email FROM users ORDER BY created_at ASC LIMIT 8')
    .all() as Array<{ id: string; name: string; email: string }>;
  if (userRows.length === 0) return;

  const existingWs = (db.prepare('SELECT COUNT(*) as cnt FROM workspaces').get() as { cnt: number }).cnt;
  if (existingWs > 0) {
    setSetting('sample_workspaces_seeded_v1', '1');
    return;
  }

  seedSampleWorkspaces(userRows);
}

export function seedSampleWorkspaces(users: Array<{ id: string; name: string; email: string }>): void {
  if (users.length === 0) return;
  const existingWs = (db.prepare('SELECT COUNT(*) as cnt FROM workspaces').get() as { cnt: number }).cnt;
  if (existingWs > 0) {
    setSetting('sample_workspaces_seeded_v1', '1');
    return;
  }

  const creator = users[0];
  const pickUserIds = (indices: number[]) =>
    Array.from(
      new Set(
        indices
          .map((idx) => users[idx % users.length]?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    );

  const now = new Date();
  const isoDaysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  const dateOffset = (d: number) => new Date(now.getTime() + d * 86_400_000).toISOString().slice(0, 10);

  const seedWorkspaces = [
    {
      name: 'Produk & Platform',
      slug: 'produk-platform',
      description: 'Pengembangan fitur inti aplikasi web, sistem desain, dan stabilitas layanan.',
      color: 'blue',
      status: 'active',
      createdAt: isoDaysAgo(21),
      projects: [
        {
          code: 'PRD-01',
          name: 'Redesain Portal Pelanggan',
          description: 'Menyederhanakan alur pendaftaran, navigasi utama, dan halaman tagihan mandiri.',
          status: 'active',
          priority: 'high',
          progress: 68,
          startDate: dateOffset(-18),
          dueDate: dateOffset(14),
          memberIndices: [0, 1, 2, 3],
        },
        {
          code: 'PRD-02',
          name: 'Sistem Desain Terpadu',
          description: 'Menyeragamkan komponen tabel, formulir, dan dukungan mode gelap lintas modul.',
          status: 'active',
          priority: 'medium',
          progress: 45,
          startDate: dateOffset(-10),
          dueDate: dateOffset(24),
          memberIndices: [1, 2],
        },
        {
          code: 'PRD-03',
          name: 'Audit Performa API Q4',
          description: 'Optimasi kueri basis data dan pengurangan latensi endpoint laporan utama.',
          status: 'completed',
          priority: 'high',
          progress: 100,
          startDate: dateOffset(-35),
          dueDate: dateOffset(-5),
          memberIndices: [0, 3],
        },
      ],
    },
    {
      name: 'Operasional & Kepatuhan',
      slug: 'operasional-kepatuhan',
      description: 'Koordinasi proses lintas divisi, audit akses berkala, dan dokumentasi SOP.',
      color: 'emerald',
      status: 'active',
      createdAt: isoDaysAgo(16),
      projects: [
        {
          code: 'OPR-01',
          name: 'Peninjauan Hak Akses Kuartalan',
          description: 'Memverifikasi izin aktif seluruh anggota tim sesuai prinsip least privilege.',
          status: 'active',
          priority: 'urgent',
          progress: 55,
          startDate: dateOffset(-12),
          dueDate: dateOffset(5),
          memberIndices: [0, 1, 4, 5],
        },
        {
          code: 'OPR-02',
          name: 'Standarisasi SOP Orientasi',
          description: 'Menyusun panduan onboarding karyawan baru beserta daftar perangkat kerja.',
          status: 'planned',
          priority: 'medium',
          progress: 15,
          startDate: dateOffset(2),
          dueDate: dateOffset(30),
          memberIndices: [4, 5],
        },
      ],
    },
    {
      name: 'Pertumbuhan & Kampanye',
      slug: 'pertumbuhan-kampanye',
      description: 'Perencanaan peluncuran produk, konten edukasi, dan evaluasi kanal akuisisi.',
      color: 'amber',
      status: 'active',
      createdAt: isoDaysAgo(9),
      projects: [
        {
          code: 'PKM-01',
          name: 'Peluncuran Rilis Awal Tahun',
          description: 'Menyiapkan materi komunikasi, halaman ringkasan fitur, dan jadwal sosialisasi.',
          status: 'on_hold',
          priority: 'medium',
          progress: 30,
          startDate: dateOffset(-7),
          dueDate: dateOffset(28),
          memberIndices: [2, 3, 4],
        },
      ],
    },
  ];

  const insertWs = db.prepare(`
    INSERT INTO workspaces (id, name, slug, description, color, status, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertPrj = db.prepare(`
    INSERT INTO projects (
      id, workspace_id, code, name, description, status, priority, progress,
      start_date, due_date, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertMember = db.prepare(`
    INSERT OR IGNORE INTO project_members (project_id, user_id, assigned_by, assigned_at)
    VALUES (?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const ws of seedWorkspaces) {
      const wsId = newId('ws');
      insertWs.run(wsId, ws.name, ws.slug, ws.description, ws.color, ws.status, creator.id, ws.createdAt, ws.createdAt);
      for (const prj of ws.projects) {
        const prjId = newId('prj');
        insertPrj.run(
          prjId,
          wsId,
          prj.code,
          prj.name,
          prj.description,
          prj.status,
          prj.priority,
          prj.progress,
          prj.startDate,
          prj.dueDate,
          creator.id,
          ws.createdAt,
          now.toISOString(),
        );
        for (const memberId of pickUserIds(prj.memberIndices)) {
          insertMember.run(prjId, memberId, creator.id, now.toISOString());
        }
      }
    }
    setSetting('sample_workspaces_seeded_v1', '1');
  });

  tx();
}

export function getSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, value, now);
}

export function writeAuditLog(entry: {
  actorUserId: string | null;
  actorName: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  details: string;
  severity?: 'info' | 'warning' | 'critical';
  createdAt?: string;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (
      id, actor_user_id, actor_name, actor_email, action, target_type, target_id, details, severity, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId('aud'),
    entry.actorUserId,
    entry.actorName,
    entry.actorEmail,
    entry.action,
    entry.targetType,
    entry.targetId ?? '',
    entry.details,
    entry.severity ?? 'info',
    entry.createdAt ?? new Date().toISOString(),
  );
}

export function seedInitialTeamIfRequested(adminUser: { id: string; name: string; email: string }): void {
  if (getSetting('sample_team_seeded') === '1') return;

  const getRoleBySlug = db.prepare('SELECT id FROM roles WHERE slug = ?');
  const managerRole = getRoleBySlug.get('manajer') as { id: string } | undefined;
  const editorRole = getRoleBySlug.get('editor') as { id: string } | undefined;
  const viewerRole = getRoleBySlug.get('pengamat') as { id: string } | undefined;

  if (!managerRole || !editorRole || !viewerRole) return;

  const now = Date.now();
  const daysAgo = (d: number, hoursOffset = 0) =>
    new Date(now - d * 86_400_000 - hoursOffset * 3_600_000).toISOString();

  const sampleMembers = [
    {
      name: 'Nadia Kusuma',
      email: 'nadia.kusuma@karsa.id',
      roleId: managerRole.id,
      status: 'active',
      department: 'Operasional',
      jobTitle: 'Manajer Operasional',
      phone: '+62 811-2300-4410',
      bio: 'Mengkoordinasikan alur operasional lintas divisi dan meninjau hak akses tim setiap kuartal.',
      avatarUrl: AVATAR_ASSETS.manager,
      createdAt: daysAgo(24),
      lastLoginAt: daysAgo(0, 2),
    },
    {
      name: 'Dimas Saputra',
      email: 'dimas.saputra@karsa.id',
      roleId: editorRole.id,
      status: 'active',
      department: 'Produk & Desain',
      jobTitle: 'Desainer Produk Senior',
      phone: '+62 812-8871-9021',
      bio: 'Fokus pada arsitektur informasi, sistem desain internal, dan dokumentasi rilis.',
      avatarUrl: AVATAR_ASSETS.editor,
      createdAt: daysAgo(19),
      lastLoginAt: daysAgo(1, 4),
    },
    {
      name: 'Siti Rahma',
      email: 'siti.rahma@karsa.id',
      roleId: viewerRole.id,
      status: 'active',
      department: 'Keuangan',
      jobTitle: 'Analis Keuangan',
      phone: '+62 813-5521-7730',
      bio: 'Memantau laporan bulanan, kepatuhan anggaran, dan audit catatan pengguna.',
      avatarUrl: AVATAR_ASSETS.viewer,
      createdAt: daysAgo(14),
      lastLoginAt: daysAgo(2, 1),
    },
    {
      name: 'Bima Wijaya',
      email: 'bima.wijaya@karsa.id',
      roleId: editorRole.id,
      status: 'suspended',
      department: 'Pemasaran',
      jobTitle: 'Spesialis Konten',
      phone: '+62 815-9940-1122',
      bio: 'Menangani materi komunikasi produk dan publikasi kanal digital.',
      avatarUrl: '',
      createdAt: daysAgo(11),
      lastLoginAt: daysAgo(6, 5),
    },
    {
      name: 'Rina Permata',
      email: 'rina.permata@karsa.id',
      roleId: managerRole.id,
      status: 'active',
      department: 'Sumber Daya Manusia',
      jobTitle: 'Koordinator SDM',
      phone: '+62 817-6610-3389',
      bio: 'Mengelola proses orientasi karyawan baru dan pembaruan struktur organisasi.',
      avatarUrl: '',
      createdAt: daysAgo(7),
      lastLoginAt: daysAgo(0, 6),
    },
    {
      name: 'Fajar Nugroho',
      email: 'fajar.nugroho@karsa.id',
      roleId: viewerRole.id,
      status: 'inactive',
      department: 'Kepatuhan',
      jobTitle: 'Staf Audit Internal',
      phone: '+62 818-4420-8815',
      bio: 'Meninjau jejak aktivitas akses sistem untuk kebutuhan kepatuhan internal.',
      avatarUrl: '',
      createdAt: daysAgo(4),
      lastLoginAt: null,
    },
  ];

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (
      id, name, email, password_hash, role_id, status, department, job_title,
      phone, bio, avatar_url, theme, timezone, notify_email, notify_security,
      created_at, updated_at, last_login_at
    ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'light', 'Asia/Jakarta', 1, 1, ?, ?, ?)
  `);

  const seedTx = db.transaction(() => {
    for (const member of sampleMembers) {
      insertUser.run(
        newId('usr'),
        member.name,
        member.email,
        member.roleId,
        member.status,
        member.department,
        member.jobTitle,
        member.phone,
        member.bio,
        member.avatarUrl,
        member.createdAt,
        member.createdAt,
        member.lastLoginAt,
      );
    }

    const historicalEvents: Array<{
      actorName: string;
      actorEmail: string;
      action: string;
      targetType: string;
      details: string;
      severity: 'info' | 'warning' | 'critical';
      at: string;
    }> = [
      {
        actorName: 'Nadia Kusuma',
        actorEmail: 'nadia.kusuma@karsa.id',
        action: 'user.login',
        targetType: 'session',
        details: 'Masuk dari peramban desktop (Jakarta).',
        severity: 'info',
        at: daysAgo(6, 2),
      },
      {
        actorName: 'Dimas Saputra',
        actorEmail: 'dimas.saputra@karsa.id',
        action: 'profile.update',
        targetType: 'user',
        details: 'Memperbarui jabatan dan informasi kontak pribadi.',
        severity: 'info',
        at: daysAgo(5, 4),
      },
      {
        actorName: 'Nadia Kusuma',
        actorEmail: 'nadia.kusuma@karsa.id',
        action: 'user.create',
        targetType: 'user',
        details: 'Menambahkan akun Bima Wijaya sebagai Editor.',
        severity: 'info',
        at: daysAgo(4, 3),
      },
      {
        actorName: 'Nadia Kusuma',
        actorEmail: 'nadia.kusuma@karsa.id',
        action: 'user.status_changed',
        targetType: 'user',
        details: 'Menangguhkan sementara akses Bima Wijaya selama peninjauan.',
        severity: 'warning',
        at: daysAgo(3, 5),
      },
      {
        actorName: 'Siti Rahma',
        actorEmail: 'siti.rahma@karsa.id',
        action: 'user.login',
        targetType: 'session',
        details: 'Masuk untuk meninjau laporan distribusi peran.',
        severity: 'info',
        at: daysAgo(2, 3),
      },
      {
        actorName: 'Rina Permata',
        actorEmail: 'rina.permata@karsa.id',
        action: 'user.create',
        targetType: 'user',
        details: 'Menambahkan Fajar Nugroho ke departemen Kepatuhan.',
        severity: 'info',
        at: daysAgo(1, 6),
      },
      {
        actorName: adminUser.name,
        actorEmail: adminUser.email,
        action: 'system.setup',
        targetType: 'system',
        details: 'Menginisialisasi ruang kerja Karsa dan akun Administrator utama.',
        severity: 'info',
        at: new Date().toISOString(),
      },
    ];

    for (const evt of historicalEvents) {
      writeAuditLog({
        actorUserId: evt.actorEmail === adminUser.email ? adminUser.id : null,
        actorName: evt.actorName,
        actorEmail: evt.actorEmail,
        action: evt.action,
        targetType: evt.targetType,
        details: evt.details,
        severity: evt.severity,
        createdAt: evt.at,
      });
    }

    setSetting('sample_team_seeded', '1');
  });

  seedTx();

  const allSeededUsers = db
    .prepare('SELECT id, name, email FROM users ORDER BY created_at ASC LIMIT 8')
    .all() as Array<{ id: string; name: string; email: string }>;
  seedSampleWorkspaces(allSeededUsers);
}

export function getDatabaseFilePath(): string {
  return dbPath;
}
