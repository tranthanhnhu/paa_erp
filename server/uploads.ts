// Tải ảnh: multipart (1 file, ≤ 8 MB). Kiểm tra loại file bằng byte đầu (không tin tên/MIME khai báo).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import Busboy from 'busboy';
import { db } from './db/client';
import * as schema from './db/schema';
import { env } from './env';
import { HttpError } from './commands';
import { farmClock } from './time';

export const MAX_UPLOAD = 8 * 1024 * 1024;

function sniff(b: Buffer): { ext: 'jpg' | 'png' | 'webp' | 'pdf'; mime: string } | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
  if (b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  if (b.length >= 5 && b.toString('ascii', 0, 5) === '%PDF-') return { ext: 'pdf', mime: 'application/pdf' };
  return null;
}

function readSingleFile(req: Request): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let bb: Busboy.Busboy;
    try {
      bb = Busboy({ headers: req.headers, limits: { files: 1, fileSize: MAX_UPLOAD, fields: 5, parts: 6 } });
    } catch {
      return reject(new HttpError(400, 'Yêu cầu tải ảnh không hợp lệ'));
    }
    let buf: Buffer | null = null;
    let tooBig = false;
    bb.on('file', (_name, stream) => {
      const chunks: Buffer[] = [];
      stream.on('data', (c: Buffer) => chunks.push(c));
      stream.on('limit', () => {
        tooBig = true;
      });
      stream.on('end', () => {
        if (!tooBig) buf = Buffer.concat(chunks);
      });
    });
    bb.on('error', () => reject(new HttpError(400, 'Tải ảnh bị gián đoạn')));
    bb.on('close', () => {
      if (tooBig) return reject(new HttpError(413, 'Ảnh quá lớn (tối đa 8 MB)'));
      if (!buf || !buf.length) return reject(new HttpError(400, 'Chưa chọn ảnh'));
      resolve(buf);
    });
    req.pipe(bb);
  });
}

export async function uploadPhoto(req: Request, res: Response) {
  const buf = await readSingleFile(req);
  const kind = sniff(buf);
  if (!kind) throw new HttpError(415, 'Chỉ nhận ảnh JPG, PNG, WEBP hoặc file PDF');
  const id = crypto.randomUUID();
  const file = `${id}.${kind.ext}`;
  await fs.mkdir(env.uploadDir, { recursive: true });
  await fs.writeFile(path.join(env.uploadDir, file), buf, { flag: 'wx' });
  const url = `/uploads/${file}`;
  await db.insert(schema.photos).values({ id, url, mime: kind.mime, size: buf.length, uploadedBy: req.session!.user.id, at: farmClock().now });
  res.status(201).json({ url, size: buf.length, mime: kind.mime });
}
