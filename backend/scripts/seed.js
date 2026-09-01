/**
 * Seed script — populates the database with:
 *   - 16 departments from CONTRACT.md §3
 *   - 1 admin, 16 officers (one per department), 3 citizen demo accounts
 *
 * Usage:
 *   node scripts/seed.js           # upsert
 *   node scripts/seed.js --reset   # drop existing data first
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import config from '../src/config/index.js';
import Department from '../src/models/Department.js';
import User from '../src/models/User.js';

const cfg = config();
const RESET = process.argv.includes('--reset');

/* ------------------------------------------------- departments (CONTRACT.md §3) */
const DEPARTMENTS = [
  { code: 'GCC_GENERAL', name: 'Greater Chennai Corporation - General', supportedCategories: ['GARBAGE', 'PUBLIC_INFRASTRUCTURE', 'OTHER'] },
  { code: 'GCC_ELECTRICAL', name: 'GCC Electrical Wing', supportedCategories: ['STREETLIGHT'] },
  { code: 'GCC_SWD', name: 'GCC Stormwater Drain Department', supportedCategories: ['DRAINAGE'] },
  { code: 'GCC_WORKS', name: 'GCC Works & Bridges Department', supportedCategories: ['ROAD_DAMAGE'] },
  { code: 'CMWSSB', name: 'Chennai Metro Water Supply & Sewerage Board', supportedCategories: ['WATER_SUPPLY', 'SEWAGE'] },
  { code: 'TN_HIGHWAYS', name: 'Tamil Nadu Highways Department', supportedCategories: ['ROAD_DAMAGE'] },
  { code: 'TANGEDCO', name: 'Tamil Nadu Generation & Distribution Corporation', supportedCategories: ['ELECTRICITY'] },
  { code: 'CMDA', name: 'Chennai Metropolitan Development Authority', supportedCategories: ['PUBLIC_INFRASTRUCTURE'] },
  { code: 'WRD', name: 'Water Resources Department', supportedCategories: ['WATER_SUPPLY', 'DRAINAGE'] },
  { code: 'GCTP', name: 'Greater Chennai Traffic Police', supportedCategories: ['TRAFFIC'] },
  { code: 'TNPCB', name: 'Tamil Nadu Pollution Control Board', supportedCategories: ['POLLUTION'] },
  { code: 'TN_FOOD_SAFETY', name: 'Tamil Nadu Food Safety Department', supportedCategories: ['FOOD_SAFETY'] },
  { code: 'MTC', name: 'Metropolitan Transport Corporation', supportedCategories: ['PUBLIC_TRANSPORT'] },
  { code: 'CMRL', name: 'Chennai Metro Rail Limited', supportedCategories: ['PUBLIC_TRANSPORT'] },
  { code: 'SOUTHERN_RAIL', name: 'Southern Railway', supportedCategories: ['PUBLIC_TRANSPORT'] },
  { code: 'TN_PWD', name: 'Tamil Nadu Public Works Department', supportedCategories: ['PUBLIC_INFRASTRUCTURE', 'ROAD_DAMAGE'] },
];

async function seed() {
  console.log(`[seed] Connecting to MongoDB...`);
  await connectDatabase();

  if (RESET) {
    console.log('[seed] --reset: Dropping existing data...');
    await Department.deleteMany({});
    await User.deleteMany({});
    console.log('[seed] Data dropped.');
  }

  /* ---- Departments ---- */
  console.log('[seed] Seeding departments...');
  const deptMap = {};
  for (const dept of DEPARTMENTS) {
    const existing = await Department.findOne({ code: dept.code });
    if (existing) {
      deptMap[dept.code] = existing;
    } else {
      const created = await Department.create(dept);
      deptMap[dept.code] = created;
    }
  }
  console.log(`[seed] ${Object.keys(deptMap).length} departments ready.`);

  /* ---- Admin ---- */
  console.log('[seed] Seeding admin account...');
  const adminExists = await User.findOne({ email: cfg.seedAdminEmail });
  if (!adminExists) {
    await User.create({
      name: 'System Admin',
      email: cfg.seedAdminEmail,
      password: cfg.seedAdminPassword,
      role: 'ADMIN',
    });
    console.log(`[seed] Admin created: ${cfg.seedAdminEmail}`);
  } else {
    console.log(`[seed] Admin already exists: ${cfg.seedAdminEmail}`);
  }

  /* ---- Officers (one per department) ---- */
  console.log('[seed] Seeding officer accounts...');
  for (const dept of DEPARTMENTS) {
    const email = `officer.${dept.code.toLowerCase().replace(/_/g, '')}@civicconnect.local`;
    const existing = await User.findOne({ email });
    if (!existing) {
      await User.create({
        name: `Officer ${dept.code}`,
        email,
        password: cfg.seedOfficerPassword,
        role: 'OFFICER',
        department: deptMap[dept.code]._id,
      });
    }
  }
  console.log('[seed] 16 officers ready.');

  /* ---- Citizens ---- */
  console.log('[seed] Seeding citizen accounts...');
  const citizens = [
    { name: 'Ravi Kumar', email: 'ravi@civicconnect.local' },
    { name: 'Priya Venkat', email: 'priya@civicconnect.local' },
    { name: 'Arjun Singh', email: 'arjun@civicconnect.local' },
  ];
  for (const citizen of citizens) {
    const existing = await User.findOne({ email: citizen.email });
    if (!existing) {
      await User.create({
        ...citizen,
        password: cfg.seedCitizenPassword,
        role: 'CITIZEN',
      });
    }
  }
  console.log('[seed] 3 citizens ready.');

  console.log('[seed] ✓ Seed complete!');
  console.log('[seed] Login credentials:');
  console.log(`  Admin:   ${cfg.seedAdminEmail} / ${cfg.seedAdminPassword}`);
  console.log(`  Officer: officer.gccgeneral@civicconnect.local / ${cfg.seedOfficerPassword}`);
  console.log(`  Citizen: ravi@civicconnect.local / ${cfg.seedCitizenPassword}`);
}

seed()
  .catch((err) => { console.error('[seed] Error:', err); process.exit(1); })
  .finally(() => disconnectDatabase());
