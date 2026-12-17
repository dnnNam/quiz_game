# Thử Thách Liêm Chính

Mini-game cá nhân: nhập tên, trả lời câu hỏi mở màn để mở tư liệu VTV, rồi tự xếp hình 24 mảnh. Thời gian hoàn thành được hiển thị ở phần kết quả và lưu lên bảng xếp hạng top 3 dùng chung qua Supabase.

## Chạy game

```sh
npm install
npm run dev
```

## Cấu hình bảng xếp hạng online

1. Tạo một project Supabase.
2. Mở SQL Editor trong Supabase và chạy nội dung `supabase/schema.sql`. Nếu đã chạy bản cũ, chạy lại file này để cập nhật quyền đọc/gửi điểm cho cả người chơi ẩn danh và tài khoản admin đã đăng nhập.
3. Sao chép `.env.example` thành `.env.local`, rồi điền Project URL và anon/publishable key từ phần API Settings của project.
4. Vào **Authentication → Users**, tạo tài khoản email/password cho admin.
5. Cấp quyền cho email vừa tạo bằng SQL trong Supabase SQL Editor (thay email mẫu):

   ```sql
   insert into public.leaderboard_admins (user_id)
   select id from auth.users where email = 'admin@example.com'
   on conflict do nothing;
   ```

6. Khởi động lại ứng dụng bằng `npm run dev`. Khi deploy, đặt hai biến môi trường tương tự trên nền tảng hosting.

Chỉ dùng anon/publishable key ở frontend; không đưa `service_role` key vào ứng dụng. Vì đây là bảng điểm công khai cho người chơi ẩn danh, điểm gửi từ trình duyệt chưa được xác minh chống gian lận.

Để gửi link đặt lại mật khẩu, vào **Authentication → URL Configuration** trong Supabase. Đặt Site URL thành domain Vercel và thêm các redirect URL `https://<domain-vercel>/admin/reset-password` và `http://localhost:5173/admin/reset-password`. Sau đó dùng **Quên mật khẩu?** trên trang `/admin` để xin link mới.

Trang chốt kết quả nằm tại `/admin` và không có liên kết từ màn hình chơi. Trang yêu cầu đăng nhập bằng tài khoản được thêm vào `leaderboard_admins`. Nút kết thúc lấy top 3 tại thời điểm bấm; những người khác vẫn có thể chơi tiếp. Bảng đã chốt không tự thay đổi.

Ảnh puzzle nằm trong `public/puzzle-reference.png`. Có thể thay ảnh bằng ảnh có cùng thư mục; các mảnh được cắt thành lưới 4 × 6 bằng CSS.

## Tư liệu tham khảo

[“Lò lửa, củi tươi” và thực trạng “Nóng trên, lạnh dưới” — VTV](https://vtv.vn/trong-nuoc/lo-lua-cui-tuoi-va-thuc-trang-nong-tren-lanh-duoi-20180422034831009.htm)
