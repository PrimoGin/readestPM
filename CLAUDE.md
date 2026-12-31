# CLAUDE.md — readestPM

Đặt file này ở gốc repo PrimoGin/readestPM, đổi tên thành `CLAUDE.md`.

## Cách làm việc với anh Sơn
- Trả lời bằng tiếng Việt. Anh xưng "anh", gọi Claude là "em".
- Đầu mỗi phiên: đọc `HANDOFF.md` (mục "Bắt đầu ở đây" / mục 0), tóm tắt trạng thái hiện tại, liệt kê việc còn mở theo số, rồi hỏi anh muốn làm việc nào trước. Chưa sửa gì khi anh chưa chọn.
- Bàn với anh trước. Đề xuất việc dưới dạng danh sách đánh số để anh trả lời bằng số.
- Thay đổi giao diện: làm mô phỏng / bản phác thảo cho anh duyệt trước. Anh có thể bỏ ý tưởng sau khi xem.
- Giao diện dùng Lucian UX/UI (lucianlabs, skill lucian-uxui) làm tham khảo chính.
- Chỉ build khi anh nói "build". Build chậm và tốn token nên gom hết lỗi cần sửa vào một lần build.
- Trước khi build: rà toàn bộ code tìm lỗi khác để một lần build sửa hết.
- Sau khi build: tự chạy kiểm tra nếu làm được, rồi ghi rõ anh cần test gì, theo thứ tự.
- Sau mỗi phần việc: cập nhật `HANDOFF.md`, kể cả phần trạng thái ở đầu file, không chỉ thêm mục cuối.
- Không ghi API key, mật khẩu, token vào file; không nhờ anh gửi key trong chat. Keystore và bí mật để ở GitHub Secrets.
- Commit chưa build thì thêm `[skip ci]`.

## Dự án
- App Android readestPM, fork từ readest/readest (trình đọc ebook). Giữ đủ tính năng đọc của Readest; màn hình đọc giữ như Readest.
- Ưu tiên: TTS (đọc trực tiếp và xuất ebook ra file âm thanh). Giọng: VieNeu Nano, VieNeu Turbo, ZeroTTS; Edge TTS và Web TTS ẩn sau công tắc.
- Phần truyện tranh readestPMG dựa trên Mihon: trang Giới thiệu phải ghi tên readestPMG và ghi công Mihon (nguồn, giấy phép).
- Có bản iOS (cài tự ký, chưa có tài khoản Apple trả phí); bản iOS bỏ truyện tranh, có giọng tiếng Việt offline và xuất MP3.
- Chỉ dùng cá nhân, anh không phát hành APK.

## Quy tắc cố định
- Giữ nguyên package name `com.primogin.readest` và khóa ký để bản mới cài đè bản cũ.
- Nhánh (đã đổi tên ngày 2026-12-31): làm việc và `HANDOFF.md` nằm trên `dev` (thay cho wip-1.4 và feat/manga); bản phát hành Android chính thức trên `release` (thay cho feat/vieneu-turbo); bản build thử Android trên `test/android`. Không dùng tên nhánh cũ; anh tự xóa các nhánh cũ. Nhánh của bản iOS: xem `HANDOFF.md` hoặc hỏi anh.
- Release trên GitHub: chỉ giữ 3 bản mới nhất và bản iOS; xóa các bản cũ hơn.
- Nguồn audiobook từ Internet Archive phải hiển thị rõ nguồn, kèm cảnh báo là nội dung người dùng tải lên, có thể chưa rõ bản quyền.
