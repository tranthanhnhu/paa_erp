# PAA Farm ERP — v1 (chạy thật: Node.js + MySQL)

Ứng dụng quản lý trang trại PAA, mobile-first. Mọi người dùng chung **một database MySQL**. Đăng nhập bằng mật khẩu thật, ảnh chụp được lưu thật trên máy chủ.
Giao diện giữ đúng bản mockup đã duyệt (`../PAA_Farm_ERP_UI_Mockup_Spec.md`). Riêng bản đồ vùng trồng dùng **sơ đồ đo đạc thật 25,6 ha**.

- Triển khai lên Hostinger: xem **[DEPLOY.md](DEPLOY.md)**.
- Cấu hình: xem **[.env.example](.env.example)**.

## Tài khoản

| Đăng nhập | Tên | Việc chính |
|---|---|---|
| `huna` | Huna (chủ) | Toàn quyền; duyệt bán bò / bò chết / mua hàng |
| `chien` | Chiến | Bò & thức ăn: chế độ ăn, cho ăn có ảnh, nhập / chuyển / bán / báo chết |
| `tuan` | Tuấn | 4 kho: nhập/xuất có ảnh, kiểm kê, xăng dầu (đo que / nhập lít) |
| `quang` | Quang | Kế toán: **chỉ Quang (và Huna) ghi thu chi**, hoá đơn, chấm công |
| `tung` | Tùng | Trồng trọt: mùa vụ, theo dõi lô, chi phí, thu hoạch & phiếu thành phẩm, kế hoạch thu hoạch |
| `thuy` | Thú y | Đánh giá đàn buổi sáng, ca bệnh (tự khoá bán khi ngừng thuốc), lịch tiêm |
| `apu` | A Pư | Tổ chăn nuôi dưới Chiến: nhận việc Chiến giao, việc định kỳ, cho ăn có ảnh |
| `nhu` | Như | IT: tài khoản, phân quyền, đặt lại mật khẩu |

Phân tầng: **Huna (sếp) → quản lý bộ phận (Chiến, Tuấn, Quang, Tùng, Thú y, Như) → người bên dưới (A Pư dưới Chiến)**. Cấp trên đặt ở Quản trị → tài khoản → “Cấp trên”.

## Chức năng chính (đợt 01/12/2026)

- **Menu theo bộ phận** (8 mục lớn: Điều hành, Bò & thức ăn, Thú y, Trồng trọt, Kho, Kế toán & mua hàng, Công việc, Quản trị); vào bộ phận mới thấy chi tiết.
- **Phối trộn** (Bò & thức ăn): công thức theo mẻ chuẩn (sửa được), trộn mẻ theo khối lượng cần → cân thực tế → tự lập phiếu xuất kho thức ăn (quy đổi cuộn rơm → kg).
- **Trồng trọt chi tiết từng lô**: mùa vụ, theo dõi phát triển (tốt / chậm, sâu bệnh, chiều cao → ⚠ trên bản đồ, báo sếp), chi phí lô, thu hoạch cân từng xe → **phiếu thành phẩm** → chia ngay cho ăn luôn / đi ủ / nhập kho; **Kế hoạch thu hoạch** đặt nhu cầu đàn (cỏ tươi/ngày, số ngày kho ủ còn đủ) cạnh lô đến lứa; **Năng suất mùa vụ** (t/ha, ₭/kg).
- **Đề xuất mua**: mọi bộ phận gửi thẳng kế toán (hàng trong kho hoặc hàng mới) → kế toán duyệt → “Đã mua” ghi số tiền + phiếu chi vào sổ → kho lập phiếu nhập.
- **Công việc**: việc định kỳ (ngày / tuần / tháng, 7 ngày gần nhất làm hay bỏ lỡ) tách khỏi việc sếp giao bất chợt; quản lý giao việc cho cấp dưới và **kiểm tra Đạt / Chưa đạt**; **giao lại mảng việc** cho người khác làm thay có thời hạn (người nhận được cấp quyền mảng đó, hết hạn tự mất).

- **Chế độ demo** (`DEMO_MODE=1`, `SEED_ON_EMPTY=demo`): mật khẩu `demo`, màn đăng nhập có avatar đăng nhập nhanh.
- **Dùng thật**: `huna` dùng `OWNER_PASSWORD`, những người khác nhận mật khẩu tạm từ Quản trị và phải đổi ở lần đăng nhập đầu.

## Kiến trúc

```
src/                    Giao diện React 19 + TS + Tailwind 4 (Vite)
  domain/model.ts       Danh sách bảng (collection) và kiểu dữ liệu dùng chung trình duyệt ↔ máy chủ
  domain/commands.ts    ~45 lệnh nghiệp vụ: kiểm tra đầu vào (zod), quyền, luật nghiệp vụ → bản ghi thay đổi
  lib/api.ts            Gọi API + nén ảnh trên máy (≤1600 px) trước khi tải lên
  store/app.ts          Dữ liệu lấy từ máy chủ; run(lệnh) → máy chủ → cập nhật màn hình
  lib/permissions.ts    Ma trận quyền 10 vai trò × 11 module × 5 mức (dùng chung cả 2 phía)
  mock/*                Danh mục + dữ liệu mẫu (nguồn để seed database)
server/                 Express + Drizzle ORM + MySQL/MariaDB
  db/schema.ts          30 bảng; db/migrations/ (SQL tự chạy khi khởi động)
  commands.ts           Chạy lệnh trong transaction + khoá ghi GET_LOCK (không lệch tồn khi nhiều người lưu cùng lúc)
  auth.ts               bcrypt + JWT cookie httpOnly; đổi mật khẩu / khoá tài khoản → phiên cũ hết hiệu lực
  bootstrap.ts          Mỗi người chỉ nhận dữ liệu mình được xem (vd. sổ thu chi chỉ Quang/Huna)
  uploads.ts            Ảnh JPG/PNG/WEBP/PDF ≤ 8 MB, kiểm tra loại file theo nội dung; chỉ người đăng nhập xem được
public/brand/farm-map.jpg   Sơ đồ khu vực 25,6 ha — các lô T1–T5 (có tưới 7,9 ha), D1–D6 (không tưới 9,5 ha)
```

Luật nghiệp vụ được **máy chủ** kiểm tra (không tin dữ liệu trình duyệt gửi lên):

- Không bán con đang ngừng thuốc, kể cả lúc Huna duyệt.
- Không xuất kho vượt tồn; không chuyển quá lượng còn trong kho ảo của lô.
- Ảnh luôn là tuỳ chọn (nên có); ảnh gửi kèm phải là ảnh đã tải lên thật.
- Sổ tháng đã khoá thì không ghi thêm được.
- Chỉ người nhận phiếu mới xác nhận được phiếu xuất.

Máy khách hỏi máy chủ mỗi 30 giây, và mỗi khi quay lại app. Phiếu người khác vừa ghi sẽ tự hiện, không cần tải lại trang.

**Sửa được mọi danh mục trong app** (Quản trị → Danh mục; Tuấn sửa mặt hàng / bồn dầu ngay ở Kho, Chiến sửa chế độ ăn ở Thức ăn):
trang trại (30 ha), mặt hàng 4 kho, bồn dầu + bảng barem (nhiều bồn), chế độ ăn, khu chuồng, nhóm đàn, nhân công thời vụ, máy nhận dầu,
tên hạng mục thu chi, tỉ giá, tài sản cố định, tỉ lệ phân bổ chi phí chung. Huna / Như thêm, sửa (tên, tên đăng nhập, ảnh đại diện), khoá, xoá tài khoản;
mỗi người tự sửa hồ sơ + ảnh đại diện ở màn “Tôi”. Lưu ở bảng `settings` — áp dụng ngay cho mọi máy.

Một số chức năng thao tác thật trên điện thoại (cần **https**):

- **Ảnh**: chụp bằng camera hoặc chọn từ thư viện. Ảnh được nén trên máy rồi mới tải lên. Bấm vào ảnh để xem toàn màn hình: vuốt để chuyển ảnh, chạm để phóng to, nút quay lại của điện thoại để đóng.
- **Nói để ghi**: nhận giọng nói tiếng Việt khi viết báo cáo hoặc ghi chú thu chi. Chạy trên Chrome/Android và Safari/iPhone; trình duyệt không hỗ trợ thì nút tự ẩn.
- **Quét QR** (`/scan`): dùng camera để quét thẻ tai, tem khu chuồng hoặc tem kệ kho. In tem ở **Đàn → In tem QR** và **Kho → In tem QR**.
- **Chấm công**: mỗi người tự bấm Vào ca / Ra ca, máy chủ ghi giờ, kèm selfie nếu muốn. Kế toán xem được ai đã vào ca hôm nay.
- **Kho thú y**: khi ghi ca bệnh hoặc xác nhận đã tiêm phòng, chọn thuốc hoặc vắc-xin trong kho. Kho tự trừ tồn, ưu tiên lô hết hạn sớm nhất, và tạo phiếu xuất.

## Chạy trên máy

```bash
npm install
# MySQL/MariaDB trên máy → tạo database, rồi: cp .env.example .env và sửa DB_*, NODE_ENV=development, DEMO_MODE=1, SEED_ON_EMPTY=demo
npm run dev            # giao diện :5173 (proxy /api → :3000) + API :3000 (tự nạp lại khi sửa code)
npm run seed           # nạp lại dữ liệu mẫu (xoá dữ liệu hiện có)
npm run typecheck      # TypeScript strict cả giao diện và máy chủ
npm run build          # dist/ + server-dist/
npm start              # chạy bản production
git push               # Hostinger tự build & deploy (xem DEPLOY.md)
```

## Kiểm thử (máy chủ chạy với DEMO_MODE=1)

```bash
API=http://localhost:3000 npm run test:api   # 30 test (thêm: đề xuất mua, phối trộn trừ kho, phiếu thành phẩm & mùa vụ, phân tầng giao việc / kiểm tra, việc định kỳ, ủy quyền, cấp trên): đăng nhập, phân quyền 403, bán bò khoá 409, vượt tồn 409,
                                             # thiếu ảnh / ảnh giả 400, đo dầu, kho ảo, upload sai loại 415,
                                             # tạo tài khoản + bắt đổi mật khẩu, chặn POST khác nguồn, 3 phiếu xuất cùng lúc,
                                             # ca bệnh / tiêm phòng trừ kho thuốc theo lô, vào ca / ra ca
npm run test:flows     # 35 luồng giao diện trên mobile 390 px và PC 1280 px (ảnh tải lên thật + xem ảnh, 2 máy cùng lúc,
                       # vào/ra ca, ca bệnh trừ kho, quét nhập tay, in tem QR)
npm run test:smoke     # mọi màn × 8 tài khoản × mobile/PC: lỗi JS, tràn ngang, nút < 40 px, chữ bị cắt
```

Playwright báo thiếu trình duyệt thì chạy `npx playwright install chromium`.

## Ngoài phạm vi v1

- Lịch gửi báo cáo tự động mới lưu cấu hình, chưa gửi email/Zalo.
- Chưa chạy offline khi mất sóng: mất mạng thì app báo, giữ nguyên màn hình, có sóng thì lưu lại.
- Chưa có thông báo đẩy về điện thoại, chưa đọc số tự động từ ảnh, chưa sao lưu tự động (hiện sao lưu bằng phpMyAdmin, xem DEPLOY.md).
- Chế độ ăn là **đề xuất khởi điểm**: nhờ kỹ sư dinh dưỡng hoặc thú y xác nhận. Barem bồn dầu mặc định tính cho bồn trụ nằm Ø180 cm, 3.000 L: nhập bảng barem thật ở Kho → Bồn dầu & barem.
- Ranh giới các lô vẽ theo ảnh sơ đồ (gần đúng). Thông tin cây trồng, giống, người quản lý, giai đoạn thì Tùng sửa trong app; ranh giới thì sửa trong `src/mock/crop.ts` nếu cần chính xác hơn.
