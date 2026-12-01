// Entry file cho Hostinger (CommonJS): trình chạy Node của Hostinger nạp file bằng require(),
// nên dùng file .cjs rồi import() máy chủ ESM đã build. Lỗi khởi động được in ra log.
import('./server-dist/index.mjs').catch((e) => {
  console.error('Không khởi động được PAA Farm:', e);
  process.exit(1);
});
