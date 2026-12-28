# readestPM: Quyền riêng tư / Privacy

Cập nhật / Updated: 28/12/2026

## Tiếng Việt

readestPM là app đọc sách cá nhân, làm từ mã nguồn mở [Readest](https://github.com/readest/readest). App không có máy chủ riêng và không gửi số liệu sử dụng.

**Kho sách trên Google Drive (chỉ khi bạn tự nối):**

- App tạo thư mục `readestPM` trong Drive của bạn để cất sách, chỗ đang đọc, dấu trang và ghi chú.
- App xin hai quyền: ghi các tệp do chính nó tạo (`drive.file`), và xem tệp trong Drive (`drive.readonly`) để hiện cả sách bạn tự bỏ vào thư mục `readestPM`. App chỉ tìm và mở thư mục tên `readestPM`.
- Tệp đi thẳng giữa điện thoại của bạn và Google. Người làm app không nhận, không xem, không bán và không chia sẻ dữ liệu nào; dữ liệu Drive không dùng cho quảng cáo hay huấn luyện AI.
- Phiên đăng nhập Google được cất trong kho khoá của điện thoại. App không biết mật khẩu Google của bạn.

**Kho sách trên NAS:** tệp đi thẳng giữa điện thoại và NAS. Mật khẩu NAS chỉ nằm trong điện thoại.

**Ngừng dùng và xoá dữ liệu:** bấm "Ngắt kết nối" trong Cài đặt kho, gỡ quyền ở https://myaccount.google.com/connections, và xoá thư mục `readestPM` trong Drive nếu không cần nữa.

**Liên hệ:** email hỗ trợ ghi trên màn hình đăng nhập Google của app.

## English

readestPM is a personal reading app built from the open source [Readest](https://github.com/readest/readest). It has no server of its own and sends no usage data.

**Book store in Google Drive (only if you connect it):**

- The app makes a `readestPM` folder in your Drive for books, reading positions, bookmarks and notes.
- It asks for two permissions: to write files it made itself (`drive.file`), and to see files in your Drive (`drive.readonly`), so that books you put into the `readestPM` folder yourself also show. It looks for and opens only folders named `readestPM`.
- Files go directly between your phone and Google. The developer does not receive, view, sell or share any of it, and Drive data is not used for advertising or for training AI.
- The Google sign-in is kept in the phone's secure storage. The app never sees your Google password.

**Book store on a NAS:** files go directly between the phone and the NAS. The NAS password stays on the phone.

**Stopping and deleting:** press "Disconnect" in Store Settings, remove access at https://myaccount.google.com/connections, and delete the `readestPM` folder in Drive if you no longer need it.

**Contact:** the support email shown on the app's Google sign-in screen.

The app's use of information received from Google APIs adheres to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.
