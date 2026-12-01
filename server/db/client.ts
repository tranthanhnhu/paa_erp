import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { env } from '../env';
import * as schema from './schema';

const host = new URL(env.databaseUrl).hostname;
const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';

export const pool = mysql.createPool({
  uri: env.databaseUrl,
  // MySQL 8/9 (caching_sha2_password) qua localhost: không có đường mạng trung gian nên cho phép lấy khóa công khai.
  ...(local ? { allowPublicKeyRetrieval: true } : {}),
  connectionLimit: 8,
  charset: 'utf8mb4',
  // Ngày giờ đều lưu dạng chuỗi nên không phụ thuộc múi giờ của MySQL.
  dateStrings: true,
  supportBigNumbers: true,
  bigNumberStrings: false,
  enableKeepAlive: true,
});

export const db = drizzle(pool, { schema, mode: 'default' });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB['transaction']>[0]>[0];
