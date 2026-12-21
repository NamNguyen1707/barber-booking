# GENT CUT – Website đặt lịch hẹn cắt tóc

Đồ án: hệ thống quản lý và đặt lịch hẹn cho tiệm cắt tóc nam GENT CUT. Khách đặt lịch online và đặt cọc 30% qua VietQR; quản lý xác nhận, theo dõi lịch, lập hóa đơn và xem thống kê; thợ xem lịch của mình.

- Web chạy thử: https://gentcut.vercel.app (backend trên Render miễn phí, lần truy cập đầu có thể chờ khoảng 50 giây để server khởi động)
- API: https://barber-booking-dpdf.onrender.com

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Giao diện (`client/`) | React 19, Vite, React Router, Axios, Tailwind/CSS |
| Máy chủ (`server/`) | Node.js, Express 5, JWT, bcryptjs, mysql2 |
| Cơ sở dữ liệu (`database/`) | MySQL 8 (có trigger, stored procedure, view) |
| Triển khai | Vercel (client), Render (server), Railway (MySQL) |

## Chức năng chính

**Khách hàng:** đăng ký, đăng nhập (email hoặc số điện thoại, hoặc Google); xem dịch vụ và thợ; đặt lịch theo thợ, dịch vụ, khung giờ; thanh toán cọc 30% qua mã VietQR; xem và hủy lịch của mình.

**Thợ cắt tóc:** xem lịch hẹn của mình, chuyển trạng thái phục vụ.

**Quản lý:** quản lý lịch hẹn (xác nhận cọc, đang phục vụ, hoàn thành, hủy), quản lý dịch vụ và thợ (thêm, sửa, ẩn, xóa), lập hóa đơn (tiền mặt hoặc QR chuyển khoản, có hóa đơn tại quầy cho khách không đặt lịch trước), thống kê doanh thu.

## Quy tắc đặt lịch

- Giờ mở cửa 08:30 – 22:30, giờ bắt đầu cuối cùng 22:00, mỗi khung 30 phút.
- Đặt trước tối thiểu 3 giờ, tối đa 14 ngày.
- Mỗi thợ tối đa 12 khách/ngày; mỗi khách tối đa 2 lịch đang chờ.
- Cọc 30% tổng tiền dịch vụ, giữ chỗ đến 30 phút sau giờ hẹn. Khách tự hủy trước giờ hẹn ít nhất 2 giờ thì được hoàn cọc.
- Khách thành viên được giảm giá và tích điểm theo hạng (Thường, Bạc 5%, Vàng 10%, VIP 10%).
- Hóa đơn đã lập không sửa hoặc xóa được.

## Cấu trúc thư mục

```
barber-booking/
├── client/      # React + Vite
├── server/      # Express API (routes → controllers → services → repositories)
└── database/    # datlich_cattoc_mysql.sql (tạo bảng, trigger, dữ liệu mẫu)
```

## Cài đặt và chạy trên máy

### Yêu cầu
- Node.js 20.19 trở lên (Vite 8 yêu cầu)
- MySQL 8 (hoặc MariaDB 10.5+), có thể dùng MySQL Workbench hoặc XAMPP

### 1. Cài đặt cơ sở dữ liệu
Tạo database rồi nạp file SQL (file sẽ xóa và tạo lại toàn bộ bảng):

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS datlich_cattoc CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p datlich_cattoc < database/datlich_cattoc_mysql.sql
```

Nếu dùng MySQL Workbench: tạo database `datlich_cattoc`, chọn nó làm schema mặc định, mở file `database/datlich_cattoc_mysql.sql` và chạy toàn bộ.

Nếu cài mới bằng `datlich_cattoc_mysql.sql`, không chạy migration vì schema đã có các thay đổi này.
Nếu cập nhật database hiện có được tạo từ phiên bản cũ, hãy sao lưu rồi chạy một lần migration
`database/migrations/20261221_member_tier_and_booking_order.sql` trước khi cập nhật server.
Migration giữ nguyên bản ghi hiện có; các lịch đã hủy trước đó sẽ dùng thời điểm đặt làm mốc thay thế
vì database cũ chưa lưu thời điểm hủy. Các câu backfill dùng điều kiện khóa chính để tương thích với
Safe Updates của MySQL Workbench.

### 2. Chạy server
```bash
cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env
```
Mở `server/.env` và sửa `DB_PASSWORD` (mật khẩu MySQL của bạn) cùng `JWT_SECRET` (một chuỗi bất kỳ). Các biến `VIETQR_*` và `GOOGLE_CLIENT_ID` có thể để trống (xem mục "Tính năng tùy chọn").

```bash
npm run dev
```
Server chạy tại http://localhost:5000.

### 3. Chạy client
Mở terminal khác:
```bash
cd client
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run dev
```
Mở http://localhost:5173.

## Tài khoản dùng thử

Mật khẩu của tất cả tài khoản mẫu: `password`

| Vai trò | Tài khoản |
|---|---|
| Quản lý | `quanly@tiemtoc.vn` |
| Thợ cắt tóc | `tho1@gmail.com` … `tho6@gmail.com` |
| Khách hàng | `khach1@gmail.com`, `khach2@gmail.com`, `khach3@gmail.com` |

Có thể đăng nhập bằng email hoặc số điện thoại.

## Tính năng tùy chọn (không bắt buộc để chạy)

- **Mã QR đặt cọc / chuyển khoản (VietQR):** điền `VIETQR_BANK_ID`, `VIETQR_ACCOUNT_NO`, `VIETQR_ACCOUNT_NAME`, `VIETQR_BANK_NAME` trong `server/.env`. Để trống thì hệ thống báo chưa cấu hình tài khoản ngân hàng.
- **Đăng nhập bằng Google:** tạo OAuth Client ID (loại Web application, thêm `http://localhost:5173` vào Authorized JavaScript origins), điền `GOOGLE_CLIENT_ID` trong `server/.env` và `VITE_GOOGLE_CLIENT_ID` trong `client/.env`. Để trống thì nút Google báo chưa cấu hình.

## Danh sách API chính

Tiền tố `/api`. Các endpoint ngoài nhóm công khai cần header `Authorization: Bearer <token>`.

| Nhóm | Endpoint |
|---|---|
| Xác thực | `POST /auth/register`, `POST /auth/login`, `POST /auth/google`, `GET /auth/me` |
| Công khai | `GET /services`, `GET /barbers`, `GET /slots` |
| Khách hàng | `POST /bookings`, `GET /bookings/me`, `PATCH /bookings/:id/cancel` |
| Thợ, quản lý | `GET /staff/bookings`, `PATCH /staff/bookings/:id/status` |
| Hóa đơn (quản lý) | `GET /staff/invoices`, `POST /staff/invoices`, `GET /staff/invoices/booking/:maLH`, `GET /staff/invoices/booking/:maLH/preview`, `GET /staff/invoices/customer`, `POST /staff/invoices/walk-in/preview`, `POST /staff/invoices/walk-in` |
| Quản lý dịch vụ, thợ | `GET/POST /admin/services`, `PUT/DELETE /admin/services/:id`, `PATCH /admin/services/:id/status`, `GET/POST /admin/barbers`, `PUT/DELETE /admin/barbers/:id`, `PATCH /admin/barbers/:id/status` |
| Thống kê | `GET /admin/stats` |

## Triển khai

- Client: Vercel, đặt biến `VITE_API_URL` trỏ tới API trên Render.
- Server: Render, đặt các biến trong `server/.env.example`, riêng `CORS_ORIGIN` là địa chỉ web trên Vercel (không đặt `PORT`).
- Cơ sở dữ liệu: Railway MySQL, bật `DB_SSL` nếu nhà cung cấp yêu cầu.
