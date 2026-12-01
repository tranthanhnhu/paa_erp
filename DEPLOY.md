# Đưa PAA Farm lên Hostinger (Node.js + MySQL)

Mã nguồn nằm trên GitHub. Hostinger tự kéo mã về, chạy `npm install` + `npm run build` rồi khởi động `npm start`.
Cần Node.js 18 trở lên (nên chọn 20 hoặc 22). Mỗi lần `git push` lên nhánh `main` là có thể deploy bản mới.

> Tên menu trong hPanel có thể hơi khác tuỳ thời điểm. Mỗi bước dưới đây ghi rõ mục đích để anh/chị tìm đúng chỗ.

## 1. Tạo database MySQL

hPanel → **Databases → MySQL Databases** → tạo database và user mới, ví dụ:

| | Ví dụ |
|---|---|
| Database | `u123456789_paafarm` |
| User | `u123456789_paa` |
| Mật khẩu | (tự đặt, lưu lại) |
| Host | `localhost` |

Không cần tạo bảng: lần chạy đầu ứng dụng tự tạo bảng (migrations) và dữ liệu ban đầu.

## 2. Tạo ứng dụng Node.js

hPanel → **Websites → Add website → Node.js app** (hoặc **Advanced → Node.js** với gói cũ):

- **Cách tải mã**: *Import Git repository / GitHub* → đăng nhập GitHub, cấp quyền cho Hostinger đọc repo `paa-farm-erp`, chọn nhánh **`main`**.
- **Framework**: *Other / Express* (nếu được hỏi).
- **Node version**: 20 hoặc 22.
- **Build command**: `npm run build` (cài thư viện `npm install` Hostinger tự chạy trước; file `.npmrc` trong repo bảo đảm cài đủ công cụ build).
- **Start command / Entry file**: `npm start` (hoặc file `server-dist/index.mjs`).
- **Output directory** (nếu bắt buộc điền): `dist`.
- **Domain / sub-domain**: ví dụ `farm.tenmien.com`. Bật **SSL** (https). Đây là điều **bắt buộc**: nếu không có https, điện thoại sẽ không cho dùng camera (chụp ảnh, quét QR) và micro (nói để ghi).

## 3. Biến môi trường (Environment variables)

Nhập ở phần **Environment variables** của ứng dụng (xem đủ danh sách trong `.env.example`):

| Biến | Giá trị |
|---|---|
| `NODE_ENV` | `production` |
| `DB_HOST` | `localhost` |
| `DB_NAME` | tên database ở bước 1 |
| `DB_USER` | user ở bước 1 |
| `DB_PASSWORD` | mật khẩu database |
| `JWT_SECRET` | chuỗi ngẫu nhiên **≥ 32 ký tự**, giữ bí mật, không đổi về sau |
| `SEED_ON_EMPTY` | `clean` để **dùng thật**, hoặc `demo` để chạy thử với dữ liệu mẫu |
| `OWNER_PASSWORD` | mật khẩu ban đầu cho tài khoản `huna`, ≥ 8 ký tự (bắt buộc khi `clean`) |
| `UPLOAD_DIR` | thư mục lưu ảnh **nằm ngoài** thư mục ứng dụng, ví dụ `/home/u123456789/paa-uploads` |
| `DEMO_MODE` | `0` khi dùng thật (`1` = có nút đăng nhập nhanh và nút đặt lại dữ liệu mẫu) |

Không có ô nhập biến môi trường? Đổi tên `.env.example` thành `.env` (nằm cạnh `package.json`) qua File Manager rồi điền giá trị vào đó.

Tạo chuỗi `JWT_SECRET` trên máy tính bằng lệnh `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

## 4. Chạy và đăng nhập

Bấm **Deploy / Start**. Lần đầu, ứng dụng sẽ:

1. Tạo các bảng trong database.
2. Thấy database trống nên nạp dữ liệu ban đầu theo `SEED_ON_EMPTY`.

Mở `https://farm.tenmien.com`:

- **`clean` (dùng thật)**: đăng nhập `huna` bằng `OWNER_PASSWORD`. Vào **Module → Quản trị → (từng người) → Đặt lại mật khẩu**, hệ thống hiện **mật khẩu tạm**. Gửi riêng mật khẩu tạm cho từng người (Zalo/điện thoại). Lần đầu đăng nhập, mỗi người phải tự đặt mật khẩu mới.
  Dữ liệu ban đầu gồm 8 tài khoản, phân quyền, 11 lô trồng theo sơ đồ 25,6 ha và danh mục 4 kho (tồn = 0). Chưa có con bò nào: dùng **Nhập bò** để nhập đàn thật. Đầu kỳ kho thì Tuấn nhập bằng **phiếu nhập** hoặc **kiểm kê**.
- **`demo`**: mọi tài khoản dùng mật khẩu `demo`; dữ liệu mẫu 400 con, có sổ thu chi, phiếu kho…

Kiểm tra máy chủ: `https://farm.tenmien.com/api/health` phải trả `{"ok":true,…}`.

## 5. Cập nhật bản mới

Trên máy tính: `git add -A && git commit -m "…" && git push`. Hostinger tự deploy lại nếu đã bật *auto deploy*; nếu chưa, vào ứng dụng Node.js trong hPanel bấm **Redeploy / Deploy**. Dữ liệu nằm trong MySQL và ảnh nằm trong `UPLOAD_DIR` nên **không bị mất**. Bảng sẽ tự nâng cấp (migrations) khi khởi động. Lần nâng cấp lên bản có mùa vụ / phân tầng: app tự tạo vụ đang trồng cho các lô đã trồng và đặt cấp trên của mọi tài khoản là chủ trại — sau đó Như chỉnh lại “Cấp trên” cho người bên dưới (vd A Pư dưới Chiến).

## 6. Sao lưu (nên làm hằng tuần)

- **Database**: hPanel → Databases → phpMyAdmin → Export (hoặc bật Backups của Hostinger).
- **Ảnh**: tải thư mục `UPLOAD_DIR` về qua File Manager hoặc FTP.

## Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Không khởi động, log báo `Thiếu biến môi trường …` | Điền đủ biến ở bước 3 |
| `Database trống: đặt OWNER_PASSWORD` | Thêm `OWNER_PASSWORD` (≥ 8 ký tự) rồi khởi động lại |
| `ER_ACCESS_DENIED_ERROR` | Sai `DB_USER` / `DB_PASSWORD`, hoặc user chưa được gán vào database |
| Đăng nhập xong lại bị đẩy về màn đăng nhập | Web đang chạy `http`: bật SSL, hoặc tạm đặt `COOKIE_SECURE=0` |
| Ảnh tải lên bị mất sau khi cập nhật | `UPLOAD_DIR` đang nằm trong thư mục ứng dụng: chuyển ra ngoài |
| Nhập liệu báo "Máy chủ đang bận" | Hiếm gặp (nhiều người lưu cùng lúc), bấm lưu lại sau vài giây |

## Chạy trên máy tính (dành cho IT)

```bash
npm install
cp .env.example .env        # sửa DB_* trỏ tới MySQL trên máy, DEMO_MODE=1, SEED_ON_EMPTY=demo, NODE_ENV=development
npm run dev                 # giao diện http://localhost:5173 · API cổng 3000
npm run seed                # nạp lại dữ liệu mẫu (XOÁ dữ liệu hiện có)
npm run build && npm start  # chạy bản production ở cổng 3000
git push                    # đưa bản mới lên GitHub → Hostinger deploy
```
