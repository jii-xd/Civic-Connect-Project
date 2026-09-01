/**
 * Storage abstraction — local filesystem or MinIO.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import config from '../config/index.js';

const cfg = config();

/* -------------------------------------------------------------------------- */
/*  Local driver                                                              */
/* -------------------------------------------------------------------------- */

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

function localPath(subDir, filename) {
  return path.join(cfg.uploadDir, subDir, filename);
}

const localDriver = {
  async upload(buffer, { mimetype, originalname, subDir = '' }) {
    const ext = path.extname(originalname) || mimeToExt(mimetype);
    const name = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    const dest = localPath(subDir, name);
    await ensureDir(path.dirname(dest));
    await fs.writeFile(dest, buffer);
    // Return a relative URL path — Express static middleware serves /uploads.
    const urlPath = `/uploads/${subDir ? subDir + '/' : ''}${name}`;
    return { url: urlPath, key: urlPath };
  },

  getPublicUrl(key) {
    // In dev, the backend serves uploads at the same origin.
    return `${cfg.publicUploadBase.replace(/\/uploads\/?$/, '')}${key}`;
  },
};

/* -------------------------------------------------------------------------- */
/*  MinIO driver (lazy-loaded so we don't break when minio isn't installed)   */
/* -------------------------------------------------------------------------- */

let minioClient = null;

async function getMinioClient() {
  if (minioClient) return minioClient;
  const { Client } = await import('minio');
  const m = cfg.minio;
  minioClient = new Client({
    endPoint: m.endpoint,
    port: m.port,
    useSSL: m.useSsl,
    accessKey: m.accessKey,
    secretKey: m.secretKey,
  });
  // Ensure bucket exists
  const exists = await minioClient.bucketExists(m.bucket);
  if (!exists) {
    await minioClient.makeBucket(m.bucket);
    // Make bucket publicly readable so image URLs work without signed URLs.
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [{
        Sid: 'PublicRead',
        Effect: 'Allow',
        Principal: '*',
        Action: ['s3:GetObject'],
        Resource: [`arn:aws:s3:::${m.bucket}/*`],
      }],
    });
    await minioClient.setBucketPolicy(m.bucket, policy);
  }
  return minioClient;
}

const minioDriver = {
  async upload(buffer, { mimetype, originalname, subDir = '' }) {
    const ext = path.extname(originalname) || mimeToExt(mimetype);
    const name = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    const key = subDir ? `${subDir}/${name}` : name;
    const client = await getMinioClient();
    await client.putObject(cfg.minio.bucket, key, buffer, buffer.length, {
      'Content-Type': mimetype,
    });
    const url = `${cfg.minio.publicUrl}/${cfg.minio.bucket}/${key}`;
    return { url, key };
  },

  getPublicUrl(key) {
    return `${cfg.minio.publicUrl}/${cfg.minio.bucket}/${key}`;
  },
};

/* -------------------------------------------------------------------------- */
/*  Public API                                                                */
/* -------------------------------------------------------------------------- */

function getDriver() {
  return cfg.storageDriver === 'minio' ? minioDriver : localDriver;
}

/**
 * Upload a file buffer.
 * @param {Buffer} buffer
 * @param {{ mimetype: string, originalname: string, subDir?: string }} meta
 * @returns {Promise<{ url: string, key: string }>}
 */
export async function uploadFile(buffer, meta) {
  return getDriver().upload(buffer, meta);
}

export function getPublicUrl(key) {
  return getDriver().getPublicUrl(key);
}

function mimeToExt(mime) {
  const map = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'audio/webm': '.webm',
    'audio/ogg': '.ogg',
    'audio/mp4': '.m4a',
    'audio/mpeg': '.mp3',
    'audio/wav': '.wav',
  };
  return map[mime] || '';
}
