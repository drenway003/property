// Cloudflare R2 (S3-compatible) zero-dependency SigV4 presigner.
// Keeps secrets strictly server-side. Separate buckets:
// - photos-public (approved listing photos served via CDN)
// - uploads-temp (private raw uploads, max 24h auto-expiry)
// - docs-private (restricted verification evidence, 5-min read links)
import crypto from 'node:crypto';

export type R2BucketRole = 'temp' | 'public' | 'private';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  buckets: Record<R2BucketRole, string>;
  publicBaseUrl?: string;
}

export function getR2Config(): R2Config | null {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey) return null;

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    buckets: {
      temp: process.env.CLOUDFLARE_R2_TEMP_BUCKET?.trim() || 'uploads-temp',
      public: process.env.CLOUDFLARE_R2_PUBLIC_BUCKET?.trim() || 'photos-public',
      private: process.env.CLOUDFLARE_R2_PRIVATE_BUCKET?.trim() || 'docs-private',
    },
    publicBaseUrl: process.env.CLOUDFLARE_R2_PUBLIC_BASE_URL?.trim() || undefined,
  };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function encodeS3Path(key: string): string {
  return key
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

export function createR2PresignedUrl(params: {
  method: 'PUT' | 'GET' | 'DELETE';
  bucketRole: R2BucketRole;
  objectKey: string;
  expiresSeconds?: number;
}): { url: string; bucket: string; objectKey: string; expiresIn: number } {
  const cfg = getR2Config();
  if (!cfg) {
    throw new Error('R2_NOT_CONFIGURED');
  }
  const bucket = cfg.buckets[params.bucketRole];
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const region = 'auto';
  const service = 's3';
  const expiresIn = Math.min(Math.max(params.expiresSeconds ?? 300, 60), 3600);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const canonicalUri = `/${encodeURIComponent(bucket)}/${encodeS3Path(params.objectKey)}`;

  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${cfg.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresIn),
    'X-Amz-SignedHeaders': 'host',
  });
  query.sort();
  const canonicalQuerystring = query.toString().replace(/\+/g, '%20');

  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = [
    params.method,
    canonicalUri,
    canonicalQuerystring,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  return {
    url: `https://${host}${canonicalUri}?${canonicalQuerystring}&X-Amz-Signature=${signature}`,
    bucket,
    objectKey: params.objectKey,
    expiresIn,
  };
}
