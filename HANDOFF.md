# HANDOFF: readestPM 1.4 (đang viết dở)

Cập nhật: 16/12/2026. Nhánh này: `wip-1.4`, tách từ `feat/vieneu-turbo` tại commit `24d1dac` (bản 1.3 đã phát hành).

**Chưa build được thành bản 1.4.** Nhánh này chỉ để lưu code dở. Đẩy lên đây không tạo APK.

## 1. Bối cảnh

- readestPM là app Android riêng của anh Sơn, dựa trên `readest/readest` (Next.js + Tauri v2). Chỉ dùng cá nhân.
- Nhánh phát hành: `feat/vieneu-turbo`. Đẩy lên nhánh này là GitHub Actions tự build và đăng bản mới. `main` không có phần làm riêng.
- App id `com.primogin.readest`, arm64, Android 8 trở lên.
- Quy ước: bàn trước, chỉ build khi anh Sơn nói "build". Trả lời bằng tiếng Việt.
- Giữ nguyên màn hình đọc của Readest (trừ khung chọn giọng đã thống nhất) và các giới hạn Readest Premium. Không vượt chặn của trang truyện, không lấy chương VIP. Không sửa repo PikPak-Reader từ đây.

## 2. Bảy việc đã chốt cho 1.4

| # | Việc | Tình trạng |
|---|---|---|
| 1 | Khung chọn giọng mới khi đọc; ẩn Edge TTS và Web TTS | Chưa viết, đã có thiết kế |
| 2 | Sao lưu bộ giọng ra file, nhập lại từ file | Chưa viết, đã có thiết kế |
| 3 | Đưa giọng Turbo, ZeroTTS lên GitHub của anh | Đã viết workflow, chưa chạy; app chưa dùng nguồn này |
| 4 | Thanh tab chuyển mượt | Đã viết, chưa xem thử |
| 5 | Giọng ZeroTTS | Dở: có script build thư viện và phần cắt câu, chưa nối |
| 6 | Tải truyện khi tắt màn hình | Dở: có phần Rust và Kotlin, chưa nối vào giao diện |
| 7 | Báo chương lỗi, tải lại, lấp chương thiếu | Dở: hàng đợi Rust đã thử lại chương lỗi, chưa có giao diện |

## 3. Đã xong

- **Hàng đợi tải trang** `apps/readest-app/src-tauri/crates/page-queue/`: giữ nhịp, thử lại chương lỗi ở cuối với nhịp chậm, chờ khi mất mạng, tự hạ từ "Tối đa" xuống "Nhanh" khi bị từ chối nhiều, dừng khi trang chặn hẳn, tiếp tục từ phần đã nằm trên đĩa. 7/7 test đạt.
- **Thanh tab** `src/pm/{TabBar,PmShell}.tsx`, `src/pm/pm.css`: chỉ chạy bằng transform và opacity; màn hình đã mở được giữ lại; thanh chạy trước, nội dung hiện sau.
- **Nhớ mục lục** `src/pm/bookText.ts`: giữ 2 sách mở gần nhất để tab Xuất không đọc lại mục lục dài.
- **Build thư viện ZeroTTS** `crates/vieneu-tts/build-zerotts.sh`, `crates/vieneu-tts/zerotts/CMakeLists.txt`: đã build được trên Linux x86-64 (1,8 MB, chỉ lộ các hàm `zerotts_*`). Chưa build cho Android.

Với code hiện tại: `tsc` không lỗi, Biome trên `src/pm` không lỗi, 128 test của `src/__tests__/pm` và `src/__tests__/services/novel` đạt.

## 4. Đang dở

- `src-tauri/src/novel_fetch.rs` (lệnh `novel_fetch_start/take/pause/pace/clear`, `novel_notice`, `novel_notice_opened`): đã viết và đăng ký trong `lib.rs`. Chưa có phía JS nào gọi.
- `ExportService.kt`, `NativeBridgePlugin.kt` và `models.rs`, `mobile.rs`, `desktop.rs` của `tauri-plugin-native-bridge`: hai thông báo riêng cho MP3 và truyện, nút Tạm dừng, thông báo tải xong.
- `browser_fetch.rs`: tách riêng lỗi mất kết nối và lỗi quá giờ.
- `crates/vieneu-tts/src/zero_text.rs`: cắt câu và đổi số thành chữ cho ZeroTTS. **Chưa khai báo `mod` nên chưa từng được biên dịch.** Còn thiếu phần BPE (hằng số `BOS`, `END_OF_TEXT`, `MAX_TOKENS` đã chờ sẵn), crate `unicode-normalization`, và `split_after` trong `text.rs` phải là `pub(crate)`.
- `.github/trial/mirror.py`, `.github/workflows/voices-release.yml`: chép file giọng vào pre-release `voices-v1`, kèm kích thước và SHA-256. Workflow chạy khi đẩy lên nhánh `voices` (hoặc chạy tay); ghi chú kích thước, SHA-256, `tokenizer.json`, `tokens.json` nằm ở nhánh `voices-notes`.

## 5. Lỗi và rủi ro còn lại

1. Code Rust chỉ dành cho Android và code Kotlin ở mục 4 **chưa được biên dịch lần nào**. Đừng coi là chạy được.
2. Thanh tab mới chưa được xem trên màn hình hay trên máy thật.
3. `ExportService.kt` giờ dùng chung cho xuất MP3. Phải thử lại xuất MP3 khi tắt màn hình, kể cả lúc tải truyện cùng lúc.
4. Tên chương còn thiếu chỉ biết chính xác sau khi JS đọc nội dung trang: hàng đợi Rust chỉ biết trang không tải được, không biết trang tải được mà không có chữ.
5. Trang cần trình duyệt để hiện nội dung vẫn phải mở app mới tải được.
6. Trên bản 1.3, tải truyện dừng khi tắt màn hình. Việc 6 sửa lỗi này.
7. Chưa xác nhận trên máy anh Sơn: nút "Tải truyện này" trong Kho truyện, xuất MP3 khi tắt màn hình, đổi icon khi rời app.
8. Tốc độ ZeroTTS trên Mate 80 RS (2 đến 3 lần tốc độ đọc) mới là ước tính. Số đo thật trên máy chủ ARM, 4 luồng: ZeroTTS 4,2 lần, Turbo 2,9 lần, Nano 12,8 lần.

## 6. Việc tiếp theo, theo thứ tự

1. **Kiểm tra biên dịch** phần Rust/Kotlin cho Android. Máy không có NDK thì có thể bỏ `cfg(target_os = "android")` trong một bản sao rồi `cargo check` với `libwebkit2gtk-4.1-dev`; Kotlin chỉ kiểm tra được bằng build Android.
2. **Chạy workflow giọng** trên `trial/zerotts`. Kết quả ở release `voices-v1`; kích thước, SHA-256, `tokenizer.json`, `tokens.json` (mẫu đối chiếu BPE) và thông tin giọng ở nhánh `trial/zerotts-audio`. Phải giữ là pre-release.
3. **Nối tải truyện nền**: thêm `src/services/novel/backgroundPages.ts` gọi `novel_fetch_take` liên tục; `downloadChapters` trong `novelImport.ts` nhận trang theo thứ tự về, không theo thứ tự chương. Gọi `allowBackgroundWork()` ở lần đầu. Truyện tải qua đăng nhập (`renderChapters`) vẫn theo đường cũ.
4. **Chương lỗi**: thông báo "Tiên Nghịch: xong, thiếu 12 chương" bấm vào mở đúng truyện, có nút tải lại; Chi tiết sách hiện "Thiếu 12 chương" và lấp tại chỗ bằng `findNews`, `extendNovel` trong `novelUpdate.ts`, không mất chỗ đang đọc; báo khi app tự hạ tốc độ.
5. **ZeroTTS**: BPE, `zero.rs` (nạp `libzerotts.so` bằng libloading, codec qua ONNX Runtime), `Model::Zero` trong `install.rs` và `service.rs`, model `zero` trong `src/services/tts/vieneu.ts`, `providers/vieneu.ts`, `vieneuStore.ts`, các màn hình giọng và xuất MP3.
   - Vòng sinh tiếng theo `cpp/test/bench.cpp` của ZeroTTS (commit `caf0b23`): `min_frames` 4, `max_frames` 1500, 12,5 khung/giây, 16 mã mỗi khung, 48 kHz.
   - Codec `decode_full`: vào `audio_codes` int32 (1,T,16) và `audio_code_lengths`; ra âm thanh 2 kênh, lấy trung bình. File `moss_audio_tokenizer_decode_shared.data` phải giữ đúng tên.
   - 8 giọng: maichi, baotrang, kimoanh, hamy, giahuy, huuduc, quangminh, tiendat.
6. **Nguồn tải giọng**: mỗi file trong `install.rs` có danh sách địa chỉ, GitHub của anh trước, nguồn gốc sau.
7. **Sao lưu và nhập giọng**: một file zip cho mỗi bộ, dùng lại `open_location` trong `backup_zip.rs`, kiểm tra SHA-256 trước khi dùng.
8. **Khung chọn giọng** trong `TTSPlayerSheet.tsx`: hàng nút Tất cả, Nhẹ, Nặng, ZeroTTS; giọng đang dùng trên cùng, rồi đến yêu thích; không cắt chữ "Miền Bắc". Ẩn Edge và Web khi đã có giọng offline, bật lại bằng công tắc "Giọng trực tuyến" trong Cài đặt (mặc định tắt). Sửa `TTSPlayerSheet.test.tsx` vì test đang tìm ô "Voice Engine".
9. Dịch chuỗi mới sang tiếng Việt (`public/locales/vi/translation.json`), chạy toàn bộ test, rồi phát hành theo mục 7.

## 7. Build và ký APK

### Cách thường dùng: GitHub Actions

1. Sửa `PM_VERSION` trong `.github/workflows/build-apk.yml` thành `'1.4'` và viết lại `.github/readestpm-notes.md` (các dòng bắt đầu bằng `- ` hiện trong màn hình cập nhật của app).
2. Với ZeroTTS, thêm vào workflow: build và cache `libzerotts.so`, chép vào `jniLibs/arm64-v8a`, kiểm tra nó có trong APK.
3. Gộp vào `feat/vieneu-turbo` rồi đẩy lên. Build mất khoảng 15 phút.
4. Kết quả là release `readestpm-v<phiên bản>-<số lần build>` có file `readestPM-arm64.apk`. App tự thấy bản mới.

Trước khi đẩy, hook `pre-push` chạy kiểm tra định dạng, lint và toàn bộ test, mất khoảng 10 phút. Đừng sửa file trong lúc đó.

### Ký

- Workflow lấy khoá từ secret **`ANDROID_SIGNING_KEY`** của repo (Settings > Secrets and variables > Actions). Alias: `readest`. File này không ghi giá trị khoá hay mật khẩu.
- GitHub không cho đọc lại secret, nên cần giữ một bản sao khoá ở nơi riêng. Mất khoá là không cài đè lên bản cũ được nữa.
- Thiếu secret thì workflow ký bằng khoá tạm: APK đó không cài đè được lên bản đang dùng.
- Không bao giờ commit file `.jks`, `keystore.properties` hay mật khẩu.
- Kiểm tra chữ ký: `apksigner verify --print-certs readestPM-arm64.apk`, so với APK bản 1.3.

### Chạy thử khi phát triển

```sh
git submodule update --init --recursive
git -C packages/foliate-js apply "$PWD/.github/patches/foliate-js-interrupted-jump.patch"
pnpm install --frozen-lockfile
pnpm --filter @readest/readest-app setup-vendors
cd apps/readest-app
NEXT_PUBLIC_APP_PLATFORM=web pnpm exec next dev -p 3111
npx tsc --noEmit
npx dotenv -e .env -e .env.test.local -- vitest run src/__tests__/pm
(cd src-tauri/crates/page-queue && cargo test)
```

Cần Node 24, pnpm và Rust. Bản vá `foliate-js` chỉ nằm ở máy làm việc, không commit thay đổi của submodule này.
