# HANDOFF: readestPM 1.4.9 + phần manga readestPMG (đang thử)

Cập nhật: 19/12/2026. Anh Sơn chuyển việc này sang Claude chat thường. File này viết để một phiên Claude mới, không có lịch sử trò chuyện, làm tiếp được. **Đọc hết mục "Bắt đầu ở đây" trước, rồi mới đọc các mục chi tiết bên dưới.** Các mục dưới là nhật ký theo ngày; anh Sơn dặn giữ nguyên, không rút gọn.

## Bắt đầu ở đây (19/12/2026)

### Repo và các nhánh

Repo `PrimoGin/readestPM` (công khai). App Android riêng của anh Sơn, dựa trên `readest/readest` (Next.js + Tauri v2), thêm giọng đọc tiếng Việt offline và xuất sách thành MP3.

| Nhánh | Là gì | Trạng thái |
|---|---|---|
| `wip-1.4` | Nhánh làm việc chính. Code ở đây trước. | Bằng bản chính thức 1.4.9 + các commit tài liệu. |
| `feat/vieneu-turbo` | Nhánh phát hành. Đẩy lên là Actions build và đăng bản chính thức. | 1.4.9. Chỉ đẩy khi anh nói "build". |
| `feat/manga` | `wip-1.4` + phần đọc manga readestPMG (ghép Mihon). | Đang thử, chưa gộp vào `wip-1.4`, `main` hay `feat/vieneu-turbo`. |
| `test/manga` | Nhánh chỉ để kích hoạt bản thử manga. | Bằng `feat/manga` + 1 commit rỗng `[test-apk]`. Được đẩy đè. |
| `main` | Không có phần làm riêng. | Không đụng. |

Commit trên `wip-1.4` mà cũng cần có ở `feat/manga` (như HANDOFF.md) thì cherry-pick sang. Commit chỉ sửa tài liệu thêm `[skip ci]`.

### Các bản trên GitHub Releases

- **Bản chính thức mới nhất: `readestpm-v1.4.9-16`** (`readestPM-arm64.apk`, khoảng 100 MB). Trình cập nhật trong app (`src/pm/appUpdate.ts`) chỉ nhận tag dạng `readestpm-v<bản>-<số build>`, bỏ qua bản nháp và pre-release.
- **Bản thử manga: pre-release tag `test`** (`readestPM-manga-test-arm64.apk`, khoảng 134 MB). Mỗi lần build thử ghi đè release và tag này. Bản hiện có (18/12 22:42, từ `feat/manga` 247f831b2) có: màn chào chọn readestPM/readestPMG, nút chuyển qua lại, sửa http, sửa lưu chương trong 卓易通. Cùng gói, cùng khoá nên cài đè lên 1.4.9 được; lấy số build 16 nên app không đòi cập nhật ngược.
- `voices-v1` (pre-release): kho giọng app tải về (`install.rs`, MIRROR). **Không xoá.**
- Các bản chính thức 1.0 đến 1.4.8: giữ (repo công khai, lưu miễn phí; anh Sơn quyết 17/12).
- `mp3-v0.12.26-2` đến `-5`: app "Readest MP3" đầu tiên, không gì dùng. Chờ anh quyết có xoá không.
- 3 tag sót `readestpm-manga-test-10`, `-12`, `-13`: anh đã xoá release, tag còn. Nên xoá (tab Tags > ba chấm > Delete tag).

### Quy tắc làm việc với anh Sơn (bắt buộc)

- Viết bằng tiếng Việt, gọn, xưng "em", gọi "anh".
- Mọi câu hỏi, mọi ý định sửa: bàn với anh trước. Anh đồng ý mới code.
- **Chỉ build khi anh nói "build".** Với bản chính thức: build = đẩy lên `feat/vieneu-turbo`. Với bản thử manga: build = đẩy `test/manga` có commit `[test-apk]` ở đầu.
- Giữ nguyên gói `com.primogin.readest` và khoá ký (secret `ANDROID_SIGNING_KEY`) để bản mới cài đè bản cũ.
- Không bao giờ commit file `.jks`, `keystore.properties` hay mật khẩu.
- Không thêm thứ anh không yêu cầu. Ý tưởng riêng thì đề xuất, chờ anh chọn.
- Không tự xoá hay sửa release, tag. Phiên Claude trên claude.ai không được tạo, sửa, xoá release và tag qua API GitHub (trả 403); workflow trong Actions thì làm được. Việc xoá release, tag cũ thì anh tự làm trên trang GitHub.
- Sau mỗi phiên, cập nhật HANDOFF.md này (commit `[skip ci]`).

### Máy của anh Sơn

Huawei Mate 80 RS Ultimate, HarmonyOS 7. APK Android arm64 chạy qua **卓易通** (lớp chạy app Android của Huawei, tiếng Anh DroiTong). Mọi thứ phải chạy được trong 卓易通. Hai giới hạn đã biết của 卓易通:
- Khi tắt màn hình, HarmonyOS bóp cả 卓易通 (chậm khoảng 15 lần). Xuất MP3 lúc tắt màn hình chỉ chạy khi có âm thanh nền (Mưa/Sóng biển); đọc trực tiếp giọng Nhẹ bị khựng. Không chỉnh được pin cho 卓易通, không app nào chỉnh hộ. Anh chọn giữ như cũ: xuất MP3 lúc sáng màn hình rồi nghe file.
- App không đổi tên file được qua bộ chọn thư mục (SAF). Đã gặp ở phần tải chương manga, đã sửa bằng cách chép sang file mới (xem mục manga). Nếu sau này có chức năng nào khác đổi tên file trên bộ nhớ chung, nhớ lỗi này.

### Cách build

**Bản chính thức** (sau khi anh nói "build"): sửa `PM_VERSION` trong `.github/workflows/build-apk.yml`, thêm ghi chú ở đầu `.github/readestpm-notes.md`, commit trên `wip-1.4`, rồi `git push origin wip-1.4:feat/vieneu-turbo`. Workflow "Build readestPM" đăng release `readestpm-v<PM_VERSION>-<số lần chạy>`. Chi tiết ở mục "Phát hành một bản mới" và mục 4 "Build và ký APK". Lưu ý: `build-apk.yml` **chưa** có phần manga.

**Bản thử manga** (sau khi anh nói "build"):
```sh
git checkout -B test/manga feat/manga
git commit --allow-empty -m "Manga test build: <nội dung> [test-apk]"
git push -f origin test/manga
```
Workflow `.github/workflows/test-manga.yml` chạy khi đẩy `test/manga`; chỉ ra release khi commit đầu có `[test-apk]` (commit đầu có `[skip ci]` thì không chạy). Khoảng 20 phút. Ký bằng khoá thật, xoá rồi tạo lại pre-release `test`. Tải APK để kiểm: `gh api -H "Accept: application/octet-stream" repos/PrimoGin/readestPM/releases/assets/<id>` (`gh release download` hỏng ở môi trường Claude vì GraphQL bị chặn).

Phần manga không chép mã Mihon vào repo: `apps/readest-app/src-tauri/manga/mihon.lock` ghi commit Mihon cố định (e432937, bản 0.21.3); `manga/prepare.sh` tải về `manga/mihon/` (gitignore), chép `manga/overlay/` và chạy `manga/patch_mihon.py`. Mọi sửa phần manga làm trong `overlay/` hoặc `patch_mihon.py` (mỗi chỗ sửa kiểm tra đoạn gốc còn đó, đổi bản Mihon mà lệch thì báo lỗi ngay). Cần Java 21, NDK 29, Gradle 9.9.4, AGP 9.5.3, Kotlin 2.5.0.

### Việc còn mở (theo thứ tự nên làm)

0. **Đã sửa, chưa build (19/12):** bỏ nguồn dự phòng `nano-v1` của giọng Nhẹ trong `crates/vieneu-tts/src/install.rs` (release `nano-v1` anh đã xoá 16/12, link chết). Giọng Nhẹ giờ chỉ tải từ `voices-v1` (các file `nano-*` là bản 8-bit do repo này tạo, nên không có nguồn nào khác trùng mã SHA-256). **Vì vậy không được xoá `voices-v1`.** Có trên `wip-1.4` và `feat/manga`; vào bản chính thức ở lần build sau. Cũng 19/12: màn chào mượt hơn (chỉ trên `feat/manga`, f2aaf0c): vệt sáng trên nút chạy bằng transform thay cho `left`; 4 đốm màu sau thẻ vẽ bằng radial-gradient thay cho `filter: blur(28px)` và chỉ trôi sau khi hoạt ảnh vào xong (lớp `is-settled`); hoạt ảnh vào chờ ảnh chim (tối đa 400 ms) và 2 khung hình rồi mới chạy; rút từ khoảng 1,7 s còn khoảng 1,1 s (thẻ hiện ở khoảng 0,5 s). Đo trên Chromium, CPU chậm 6 lần, lúc đứng yên 3 s: trước 55 lần tính bố cục, 180 lần tính kiểu, 71 lần vẽ; sau 0 cả ba. Anh nói "build" 13:35: bản thử pre-release `test` mới (run 50456179889, commit f3cf602 trên `test/manga`, đăng 19/12 14:07, gói và chứng chỉ ký 6071fadd…1984 đã kiểm). Anh thử (video 14:28): lúc đứng yên đủ 60 khung/s, nhưng lúc trượt vào chỉ khoảng 30 khung/s với 2 lần đứng khoảng 50 ms, và có khoảng tối trống khoảng 0,6 s trước khi chữ hiện. Nguyên nhân: thẻ mờ dần mà bên trong có lớp riêng (đốm màu, vệt sáng có will-change) nên mỗi khung vẽ thẻ ra tấm tạm; will-change đặt sẵn cho khoảng 15 khối; chờ ảnh chim 400 ms. Đã sửa trên `feat/manga` (chưa build): đốm màu và vệt sáng chỉ có lớp riêng và chỉ chạy khi đã `is-settled`, bỏ will-change của chữ và thẻ, bỏ chờ ảnh chim (chỉ chờ 2 khung hình). Kiểm trên Chromium: lúc trượt vào mỗi thẻ là 1 lớp, không còn lớp con (trước 16 lớp con); đứng yên vẫn 0 lần vẽ. Cũng trên `feat/manga` (chưa build, chưa biên dịch ở máy Claude vì không có Android SDK): `gen/android/.../HighRefresh.kt` xin tần số quét cao nhất của màn hình (cùng độ phân giải, `preferredDisplayModeId`) cho mọi cửa sổ của app, cả readestPMG, qua `registerActivityLifecycleCallbacks`; gọi `HighRefresh.start(this)` trong `MainActivity.onCreate`. Máy anh Sơn màn 120 Hz; video quay chỉ thấy 60 khung/s (có thể do trình quay). HarmonyOS/卓易通 có thể không nghe, khi đó vẫn 60 Hz như cũ. Có thể tốn pin hơn chút vì giữ 120 Hz. Anh xem tần số thật bằng Tuỳ chọn nhà phát triển > Hiển thị tốc độ làm mới. Logcat có dòng `HighRefresh: Asked for ... Hz`. Anh nói "build" 15:00: bản thử pre-release `test` (run 50463588440, commit 19c44db trên `test/manga`, đăng 19/12 15:29; lần chạy đầu hỏng vì Maven trả 429 khi tải onnxruntime, chạy lại job là được). Đã kiểm: gói com.primogin.readest, chứng chỉ 6071fadd…1984, `HighRefresh` có trong dex. Anh thử (16:00, 2 video): khi đặt phông giao diện "Giống phông sách" thì màn chào đổi phông giữa lúc trượt (cài đặt tải sau lần vẽ đầu), anh đã đổi sang phông khác; tần số quét: màn chào 60 Hz, phần đọc sách và manga 90 Hz (hệ thống không cho 120). Video thứ hai: trước khi trượt và sau khi đứng yên đều 60 khung/s, riêng lúc trượt vào (khoảng 0,6 s) đều đặn 30 khung/s, nghĩa là máy đang bận khởi động. Anh xem mô phỏng hai kiểu (từng chữ / mờ dần) và chọn **giữ kiểu từng chữ**. Đã sửa trên `feat/manga` (chưa build): màn chào đo nhịp khung bằng requestAnimationFrame, chỉ trượt vào khi có 12 khung liền cách nhau không quá 20 ms (`EVEN_FRAME`, `EVEN_FRAMES`), chờ lâu nhất 1,5 s (`QUIET_WAIT`) trong `AppChooser.tsx`. Chưa chắc đủ: nếu vẫn 30 khung thì nguyên nhân không phải lúc khởi động. Anh nói "build" 16:26: bản thử pre-release `test` (run 50471495718, commit a9755e7 trên `test/manga`, đăng 19/12 16:51; gói và chứng chỉ 6071fadd…1984 đã kiểm). Chờ anh thử. Anh thử (17:20): lúc trượt đã đủ 60 khung/s, nhưng chờ quá lâu: màn đen 2 s (卓易通 mở app), màn khởi động 0,5 s, rồi màn tối trống gần 1,4 s (chờ gần hết `QUIET_WAIT`). Anh chọn hướng "dời việc chưa cần lúc khởi động", đo trước, và cho bỏ hoặc dời việc tự kiểm tra cập nhật. Đã làm trên `feat/manga`: tự kiểm tra cập nhật chạy 60 s sau khi mở app (`UPDATE_CHECK_DELAY` trong `PmShell.tsx`); **Nhật ký khởi động** (Cài đặt > Nhật ký khởi động, chỉ Android, bấm là sao chép 3 lần mở gần nhất): `src/pm/startupLog.ts` ghi mốc thời gian (tiến trình app bắt đầu, cửa sổ Android tạo xong tức là sau phần khởi động Mihon, WebView, trang, cài đặt, phông, tủ sách, màn chào, hoạt ảnh), các lần trang bận trên 50 ms (PerformanceObserver longtask) và số khung dài trên 40 ms ở màn chào; ghi 8 s sau khi trang bắt đầu, lưu localStorage `pmStartupLog`. Phía Android: `gen/android/.../StartupTimes.kt` (`window.pmStartup.times()`), gắn trong `MainActivity`. Anh nói làm bản test 17:35. Bản thử ra 18:05 (run 50477937575, commit 92bc6b0). Nhật ký anh gửi 18:34 (một lần mở): tiến trình 0 ms, cửa sổ Android 165 ms (Mihon khởi động rất nhanh, không cần dời; 2 s màn đen là 卓易通 trước mốc 0), WebView 367, trang 392, parse 838, mã chính bận 365 ms ở 1135, cài đặt 1369, first-paint 1925, bận 352 ms ở 2052, màn chào 2277, tủ sách 2288, rồi khoảng 12 lần bận 50–108 ms đến khoảng 3,3 s, chữ trượt 3492 (12 khung đều), xong 4614; tổng bận 1969 ms trong 17 lần. Kết luận: dựng tủ sách sau màn chào chiếm phần lớn. Anh đồng ý 18:36; đã làm trên `feat/manga` (chưa build): `src/pm/shelfGate.ts` (zustand `useShelfGate`, trên Android tủ sách chưa dựng cho đến khi hoạt ảnh màn chào xong, khi bấm chọn, hoặc tối đa 5 s sau khi trang bắt đầu); `library/page.tsx` `showBookshelf` có thêm `!shelfHeld`; `AppChooser.tsx` gọi `release()` khi `is-settled` và khi rời; nhật ký in tối đa 40 lần bận, có mốc `bookshelf allowed`. Anh nói "build" 18:51: bản thử pre-release `test` (run 50484779092, commit 6686a2c trên `test/manga`, đăng 19/12 19:25; gói và chứng chỉ 6071fadd…1984 đã kiểm). Chờ nhật ký mới để so (trước: màn chào 2277 ms, chữ trượt 3492 ms). Nhật ký anh gửi 20:50 (một lần mở bản mới, 20:49): màn chào 2161 ms, chữ trượt 3275 ms, tủ sách dựng ở 4396 ms và chỉ tốn khoảng 190 ms; khúc bận khoảng 300 ms trước màn chào và chuỗi bận 2,5–3 s **vẫn còn**, tức là không phải do tủ sách (em đã đoán sai). Giữ thay đổi tủ sách (vô hại, sớm hơn khoảng 0,2 s). Anh chọn bước 1 (22:25): nhật ký ghi thêm Long Animation Frames (PerformanceObserver `long-animation-frame`, tối đa 25 khung, mỗi khung 3 script dài nhất: invoker → hàm, file:vị trí ký tự) và mốc trong `initLibrary` của `library/page.tsx` (`library: settings read`, `library: N books read`, `library: shelves grouped`; `setLibrary` chạy refreshGroups O(n) MD5). Nếu WebView không hỗ trợ, nhật ký ghi "this WebView does not say which code ran". Bản thử ra 19/12 22:58 (run 50505610530, commit 789966c trên `test/manga`; gói và chứng chỉ 6071fadd…1984 đã kiểm). Chờ nhật ký. Kết quả: WebView trong 卓易通 không hỗ trợ LoAF; 6 cuốn sách đọc ~100 ms, xếp kệ 5–10 ms, nên thư viện không phải thủ phạm. Chữ trượt lúc 2,4–2,9 s (trước 3,3–3,5 s).

**Chớp màu lúc mở app (19/12, chưa build):** video cho thấy đen (卓易通) → xám nâu #323130 (splash, ~0,3 s) → đen (WebView trống, ~1,3 s) → xám xanh #272f3b (trang vẽ lần đầu, ~0,4 s) → màn chào. Sửa trên `feat/manga`: `BootColor.kt` tô cửa sổ và WebView bằng màu nền màn chào lần trước (SharedPreferences, mặc định #10141B; bỏ qua máy e-ink); splash đổi sang #10141B, bỏ icon; `src/pm/bootCover.ts` có script trong <head> phủ trang bằng nền màn chào đã lưu (localStorage `pmBootBg`) cho tới khi màn chào vẽ xong (tự gỡ sau 4 s, và gỡ ngay ở màn Welcome lần đầu). Bản thử ra 20/12 00:30 (run 50514997139, commit cf62704 trên `test/manga`; gói và chứng chỉ đã kiểm). Kết quả 20/12: hết chớp, nhưng còn ~3,5 s nền trống trước khi chữ hiện (do WebView nạp ~2 s + chờ khung đều ~1 s).

**Màn chào Android gốc (20/12, chưa build, chưa biên dịch Kotlin ở máy làm việc):** anh chọn viết lại "cửa vào" bằng Kotlin, giống readerPM. `NativeWelcome.kt` (điều khiển) + `WelcomeView.kt` (vẽ: huy hiệu chim, tiêu đề trượt từng chữ, 2 thẻ có vầng sáng trôi và nút có vệt sáng, ghi chú) gắn vào `decorView` ngay trong `onCreate`, WebView nạp phía sau. "Vào đọc sách" chờ trang gọi `pmWelcome.ready()` (tối đa 8 s); "Vào đọc truyện" mở thẳng readestPMG; Back = vào sách. Không hiện khi activity dựng lại hoặc mở từ app khác. Trang lưu dáng màn chào (màu `.pm`, phông giao diện, chim, chữ đã dịch) qua `pmWelcome.save()` 3 s sau khi sách nạp và mỗi lần đổi giao diện (`src/pm/nativeWelcome.ts`, gọi trong `PmShell`); lần đầu chưa có dữ liệu thì AppChooser web vẫn hiện. Có màn chào gốc thì tủ sách không phải chờ (shelf gate mở ngay). Phông: 9 phông giao diện (Bitter, Inter, Literata, Merriweather, Noto Sans, Open Sans, Roboto, Roboto Slab, Vollkorn) lấy từ google/fonts (OFL/Apache), cắt còn Latin + tiếng Việt, ghim trục ngoài wght, ở `res/font/pm_*.ttf` (~2,5 MB); phông khác → Inter. Hình chim `res/drawable-nodpi/pm_bird_*.png` chép từ `public/pm`. Đã bỏ lớp phủ trang (`bootCover.ts`); giữ `BootColor` tô cửa sổ/WebView. Nhật ký khởi động thêm mốc "Android welcome screen shown/entrance started". **Menu readestPMG khớp readestPM (20/12, chưa build, chưa biên dịch Kotlin):** anh chọn làm 1-2-4-6 trước, 3-5 sau (có mô phỏng để so). Đã làm trên `feat/manga`: (1) màu: overlay `presentation/theme/ReadestLook.kt` đọc SharedPreferences `pm_welcome`/`look` (bản trang lưu cho màn chào gốc, nay thêm `dark`), `patch_theme` trong `patch_mihon.py` sửa `BaseTachiyomiTheme`: theme Mihon "Mặc định" dùng màu readestPM (page/ink/accent đúng, phần còn lại sinh từ accent bằng materialkolor), chế độ tối của Mihon để "Theo hệ thống" thì sáng/tối theo readestPM (kể cả giờ ban đêm), `LocalConfiguration` được ghi đè nên `isSystemInDarkTheme()` bên trong cũng theo; theme khác hoặc chọn sáng/tối cố định thì giữ của Mihon; (2) phông: Typography Material dùng phông giao diện readestPM (lấy `res/font/pm_*` theo tên qua getIdentifier, trục wght); (4) `patch_vi_strings`: sửa 33 chuỗi tiếng Việt (Tủ truyện, Chương mới, Đọc gần đây, Nguồn truyện, Cuộn dọc, Lật trang…); (6) `patch_more_screen`: dòng "Về readestPM" đầu tab Thêm (đóng phần manga). Dòng ở tab Thêm đổi thành "Quay lại readestPM". `patch_about`: trang Giới thiệu của readestPMG ghi tên readestPMG, phiên bản "readestPMG · Mihon v0.21.3", dòng mã nguồn (github.com/PrimoGin/readestPM), dòng "Dựa trên Mihon" (Apache 2.0, không phải Mihon chính thức, mở github.com/mihonapp/mihon), giữ Giấy phép (danh sách thư viện) và 2 liên kết Mihon (web, GitHub); bỏ "Có gì mới", chính sách riêng tư và các kênh cộng đồng của Mihon. Chưa làm: (3) thanh dưới kiểu viên thuốc 4 tab, (5) gọn trang Cài đặt (đã gửi mô phỏng để anh chọn). Anh nói "ok cho a coi thử" 07:35: build bản thử gồm màn chào Android + màu/phông/chữ/Giới thiệu của readestPMG. Bản thử ra 20/12 08:08 (run 50561003200, commit 92c7c6a trên `test/manga`; Kotlin biên dịch qua; gói, chứng chỉ 6071fadd…1984, 9 phông và các lớp NativeWelcome/WelcomeView/ReadestLook đã kiểm trong APK). Chờ anh thử. Bước sau: đọc nhật ký anh gửi rồi dời việc nặng nhất (dựng tủ sách sau màn chào, khởi động Mihon khi mở readestPMG lần đầu...). Ý thêm chưa làm, chờ anh chọn: cho màn chào hiện mờ dần thay vì nhảy cái rụp từ màn khởi động xanh. Cũng 19/12: anh xem repo vuisme/VieNeu-TTS-Rust (Turbo v3 chạy ONNX), quyết bỏ qua vì không giúp xuất MP3 nhanh hơn trên máy.

1. **Chờ anh Sơn thử bản `test`:** tải lại một chương manga đang có dấu "!". Nếu được thì lỗi tải chương xong. Nếu vẫn lỗi thì app giờ hiện câu lỗi (ví dụ "Chương chưa đủ ảnh (x/y trang), chưa lưu được" hoặc "Không lưu được trang ..."): xin anh ảnh chụp câu đó và file "Chia sẻ ghi chép sự cố" (readestPMG > Thêm > Cài đặt > Nâng cao).
2. **Chưa thử trên máy trong bản gộp:** đọc giọng trực tiếp và xuất MP3 (bộ công cụ build đã nâng lên Gradle 9/AGP 9/Kotlin 2.5 cho phần manga, mới chỉ qua biên dịch và test); màn chào và 2 nút chuyển readestPM/readestPMG; cài và chạy extension Mihon trong app gộp; chế độ sáng/tối (lớp App của Mihon làm Application cho cả app).
3. **Truyện Hàn dạng cuộn dài hiện bé:** đã trả lời anh, chọn kiểu đọc "Cuộc dọc" (Mihon dịch sai, đúng là Cuộn dọc) ở readestPMG > Cài đặt > Trình đọc > Kiểu đọc mặc định, hoặc chỉnh riêng từng truyện. Chưa sửa code gì.
4. **Gộp manga vào bản chính thức (ra khoảng 1.5.0): chỉ khi anh Sơn nói.** Khi làm: gộp `feat/manga` vào `wip-1.4`, thêm vào `build-apk.yml` các bước giống `test-manga.yml` (`manga/prepare.sh`, Java 21, NDK 29), nâng `PM_VERSION`, rồi chờ "build".
5. **Đổi bộ icon cho đồng bộ** (anh dặn 18/12, để bản sau): hỏi anh phạm vi trước (icon app, nút sách mở, nút readestPM/readestPMG, hay cả thanh icon).
6. Chờ anh quyết: xoá 3 tag test sót; xoá 4 release `mp3-v0.12.26-*`; xoá 5 nhánh cũ (`bench/voices`, `trial/zerotts`, `trial/zerotts-audio`, `voices-notes`, `feat/export-mp3`); gộp 2 cài đặt ở Hàng chờ thành "Khi tắt màn hình"; cho `vieneu-engine.yml` chỉ chạy khi bấm tay (mục "Đề xuất tinh gọn").
7. **App .hap cho HarmonyOS: đang gác lại** đến khi anh nhắc (vướng tài khoản Huawei Developer; xem "Việc còn mở" mục 3).

## Chi tiết (đọc sau mục "Bắt đầu ở đây")

### Quy ước với anh Sơn

- Trả lời bằng tiếng Việt.
- **Chỉ build khi anh Sơn nói "build".** Mọi câu hỏi, mọi ý định sửa: bàn với anh trước. Code xong trên `wip-1.4` thì báo, chờ chữ "build" rồi mới gộp sang `feat/vieneu-turbo` (gộp là build).
- Giữ nguyên tên gói `com.primogin.readest` và khoá ký (xem mục Ký) để bản mới cài đè lên bản cũ.
- Không bao giờ commit file `.jks`, `keystore.properties` hay mật khẩu.
- Không thêm thứ anh không yêu cầu. Ý tưởng của mình thì đề xuất, anh đồng ý mới làm.
- Không tự xoá hay sửa release. Thay đổi release chỉ làm qua workflow.
- Commit chỉ để cập nhật tài liệu thì thêm `[skip ci]` (không build). Nếu commit trên cùng khi gộp sang `feat/vieneu-turbo` có `[skip ci]`, GitHub không build: chạy tay `gh api -X POST repos/PrimoGin/readestPM/actions/workflows/build-apk.yml/dispatches -f ref=feat/vieneu-turbo` (đã làm cho 1.4.7).
- **Sau mỗi phiên làm việc, cập nhật file HANDOFF.md này** (anh Sơn dặn 17/12/2026), commit `[skip ci]`.

### Máy của anh Sơn

- Huawei Mate 80 RS Ultimate, HarmonyOS 7. APK Android arm64 chạy qua 卓易通 (lớp chạy app Android của Huawei).
- Máy có 8 đến 9 nhân (màn Tốc độ hiện đến mức 8 luồng, không có mức 10).

### Kết quả anh Sơn thử trên máy (17/12/2026)

- **Xuất MP3 khi tắt màn hình** (1.4.5): chỉ chạy khi đang phát âm thanh nền Mưa hoặc Sóng biển. Chọn Tắt thì không phát gì và việc xuất đứng lại cho đến khi mở màn hình. Để âm lượng Mưa ở 0 vẫn chạy (luồng âm thanh vẫn còn, chỉ không nghe tiếng). Đọc sách trực tiếp thì vẫn chạy khi tắt màn hình.
- **Tốc độ tạo giọng** (1.4.6, Cài đặt > Giọng offline > Tốc độ; số là bao nhiêu lần nhanh hơn thời gian thật):

| Giọng | 2 luồng | 4 | 6 | 8 | Mức app giữ | Một giờ âm thanh mất khoảng |
|---|---|---|---|---|---|---|
| Nhẹ (VieNeu Nano) | 3x | 4,4x | 4,4x | **4,8x** | 8 | 12 đến 13 phút |
| Nặng (Turbo) | 1,6x | 2,1x | 2,1x | 1,9x | 4 | 29 phút |
| ZeroTTS | 1,4x | 1,6x | 1,4x | 1,3x | 4 | 38 phút |

  Trước 1.4.6, giọng Nhẹ chỉ đạt 2,7x (6 luồng). Anh Sơn xuất MP3 bằng giọng Nhẹ.

### Việc còn mở

1. Nhiều phần chỉ biên dịch trong GitHub Actions, chưa thử trên máy (xem mục 3).
2. APK cũ và bộ nhớ GitHub. Anh Sơn quyết (17/12/2026): **giữ mọi release** vì repo công khai nên lưu miễn phí. Chỉ khi bộ nhớ GitHub Actions đầy (như repo readerPM bị) mới xoá artifact. Build APK không tạo artifact; chỉ workflow `vieneu-engine.yml` lưu file "speech" khoảng 4 MB mỗi lần (giữ 90 ngày). Ngày 17/12/2026 đã xoá theo lời anh 12 artifact đọc thử ("speech" và "zerotts-trial"). Anh chọn cho app tự xoá APK cập nhật trên máy: làm trong 1.4.7 (xem dưới).
3. **App .hap cho HarmonyOS 7 (đang gác lại).** Anh Sơn muốn có readestPM bản .hap chạy thẳng trên HarmonyOS. Đề xuất đã bàn: trước tiên làm một .hap thử nhỏ có ký và cài lên máy; nếu được thì vỏ ArkTS + ArkWeb chứa giao diện web của Readest, phần TTS và xuất MP3 viết lại bằng code gốc (chọn cách này thay vì Tauri trên HarmonyOS). Vướng: anh chưa có tài khoản Huawei Developer; trang Trung Quốc cần CMND và thẻ ngân hàng Trung Quốc, công cụ cài ngoài (小白调试助手) vẫn cần đăng nhập tài khoản nhà phát triển; trang quốc tế dùng hộ chiếu nhưng chưa chắc chứng chỉ của nó dùng được trên máy bản Trung Quốc. Anh dùng Windows. Ngày 17/12/2026 anh chọn giữ APK qua 卓易通; chỉ bàn lại khi anh nhắc.

### Đọc manga, phần readestPMG (nhật ký 18/12/2026; bản thử ở pre-release `test`, chưa phát hành thật)

Anh Sơn muốn thêm đọc manga, tham khảo Mihon (github.com/mihonapp/mihon, Kotlin, Apache-2.0). Mihon có: nguồn trên máy (thư mục ảnh, ZIP/CBZ, RAR/CBR, 7Z/CB7, EPUB), nguồn online qua extension (mỗi extension là một APK Kotlin Mihon nạp vào app; repo extension là của bên thứ ba như keiyoushi, phần lớn lấy từ các trang đăng lại), các kiểu đọc (lật trang trái sang phải, phải sang trái, dọc, webtoon cuộn liền), thư viện có danh mục, theo dõi AniList/MAL..., tự kiểm tra chương mới, tải chương.
readestPM (Readest gốc) đã có sẵn: mở CBZ và ZIP chỉ chứa ảnh (`src/libs/document.ts`), Chế độ webtoon, Trang từ phải sang trái, hai trang, phóng to, vừa chiều rộng (`ViewMenu.tsx`), gom theo bộ truyện, thư viện OPDS có phát từng trang OPDS-PSE (`src/services/opds/pseStream.ts`, dùng cho Komga/Kavita/Suwayomi). Chưa có: CBR/CB7, thư mục ảnh, nguồn online kiểu extension, danh sách chương theo bộ, theo dõi, tự cập nhật chương.
Đề xuất đã gửi anh: (1) Suwayomi-Server (MPL-2.0, chạy extension Mihon, có OPDS và OPDS-PSE ở `/api/opds/v1.2`, Docker `ghcr.io/suwayomi/suwayomi-server` có arm64) trên NAS OMV của anh rồi thêm vào thư viện OPDS của readestPM, thử không cần build; vướng: NAS ARM64 chỉ khoảng 1 GB RAM, Docker 19, Debian 9, Suwayomi là Java nên có thể chậm hoặc thiếu RAM, ra ngoài nhà dùng Tailscale; (2) bổ sung đọc file trên máy: CBR, CB7, nút đổi nhanh kiểu đọc, tự chọn phải sang trái khi ComicInfo.xml ghi Manga=YesAndRightToLeft; cần build, APK thêm khoảng 1–2 MB, thư viện giải RAR theo giấy phép unRAR; (3) chạy extension Mihon thẳng trong app: phải giả lập API Android của Mihon trong phần Kotlin, viết giao diện duyệt, tìm, chương, tải; vài tuần, dễ hỏng; không đề xuất; (4) cài thẳng app Mihon qua 卓易通, không cần code.

18/12/2026 anh Sơn hỏi gộp Readest và Mihon vào một app. Đã trả lời (chờ anh chọn, chưa code): (A) một APK hai phần: ghép mã Mihon vào `src-tauri/gen/android` (cả hai minSdk 26), nút Manga hoặc 2 biểu tượng cùng một app, giữ gói và khoá; khoảng 1 tuần trở lên, chủ yếu khớp phiên bản Gradle/Kotlin và gộp lớp Application; APK khoảng 120 MB; manga có thư viện và giao diện riêng; extension Mihon vẫn cài riêng (chưa biết 卓易通 có cho cài không). (B) hai app: build Mihon thành app riêng, readestPM có nút mở, 1 đến 2 ngày. (C) giữ 4 cách cũ. Giấy phép: Readest AGPL, Mihon Apache-2.0, gộp được, app gộp theo AGPL, giữ NOTICE của Mihon, không dùng tên/logo Mihon. Em nghiêng về (A), nhưng đề nghị anh cài thử APK Mihon chính thức trong 卓易通 trước.

18/12/2026 01:43 **anh Sơn chọn gộp thành một app** (một APK, Mihon là một phần trong readestPM). Đã xem (chưa code): Tauri CLI 2.11.4 sinh phần Android với AGP 8.11.0, Kotlin 1.9.25, Gradle 8.14.3; Mihon (commit e432937, 16/12/2026) dùng AGP 9.5.3, Kotlin 2.5.0, Gradle 9.9.4, Compose, Metro, 18 module, build-logic riêng. Kế hoạch: commit sẵn các file gốc của `src-tauri/gen/android` (settings, build.gradle.kts, gradle.properties, wrapper) theo đời của Mihon, vì CI chạy `tauri android init` rồi `git checkout .` nên file commit ghi đè file sinh ra; đưa RustPlugin của Tauri ra khỏi buildSrc (AGP trong buildSrc xung đột với plugin có version của Mihon); module `:app` của Mihon thành module thư viện `:manga` với BuildConfig tự khai báo (APPLICATION_ID = com.primogin.readest, tắt cập nhật và thống kê); App của Mihon làm lớp Application (readestPM không có lớp riêng); CI lấy mã Mihon ở commit cố định và áp patch trong repo. Đang chờ anh trả lời: tên phần manga, chỗ đặt nút, cho em cài Android SDK lên máy ảo hay build thử trên Actions.

**Trạng thái 18/12/2026 (bản thử đã ra):** anh Sơn đặt tên phần manga là **readestPMG**, cho build thử trên Actions (02:00), rồi bảo build bản test cho anh (04:09). Mã nằm ở nhánh **`feat/manga`** (tách từ `wip-1.4`, tức 1.4.9 + manga), chưa gộp vào `wip-1.4`, `main` hay `feat/vieneu-turbo`.
- Mã Mihon không nằm trong repo: `apps/readest-app/src-tauri/manga/mihon.lock` ghi commit cố định (e432937, bản 0.21.3); `manga/prepare.sh` tải về `manga/mihon/` (đã gitignore), chép `manga/overlay/` và chạy `manga/patch_mihon.py` (đổi tên app thành readestPMG, biểu tượng riêng `ic_mihon.xml`, module `:app` thành thư viện `:manga` với APPLICATION_ID com.primogin.readest, tắt cập nhật/thống kê của Mihon, bỏ các dòng ProGuard toàn cục). Xem `manga/README.md` (giấy phép AGPL/Apache, NOTICE của Mihon giữ nguyên).
- `src-tauri/gen/android` có file commit sẵn (force-add): settings.gradle (nạp build-logic và catalog của Mihon, vá các plugin Tauri cho AGP 9: bỏ plugin kotlin-android, nâng compileSdk lên 36, tạo consumer-rules trống, sửa BuildTask dùng ExecOperations, thứ tự task webview-upgrade), build.gradle.kts, gradle.properties (`android.newDsl=false`, `android.sourceset.disallowProvider=false`), buildSrc AGP 9.5.3 + Kotlin 2.5.0, Gradle 9.9.4, `app/build.gradle.kts` (compileSdk 37, Compose BOM, phụ thuộc `:manga`), `app/manga.pro` (`-dontobfuscate` cho cả app vì extension gọi lớp theo tên). Cần Java 21 và NDK 29.
- Nút: Thư viện, thanh trên cùng, chỉ Android, biểu tượng sách mở, gọi `openManga()` (`src/utils/bridge.ts`) → lệnh `open_manga` của plugin native-bridge → mở `eu.kanade.tachiyomi.ui.main.MainActivity`.
- Workflow riêng `.github/workflows/test-manga.yml`, chạy khi push nhánh **`test/manga`**. Commit thường: chỉ build kiểm tra, ký bằng khoá tạm, không ra release. Commit có `[test-apk]` trong lời nhắn: chạy test TTS, build thư viện giọng, ký bằng khoá thật (secret ANDROID_SIGNING_KEY), ra **pre-release** `readestpm-manga-test-<số lần chạy>`. Bản thử lấy số build của bản thật mới nhất (16) nên app không đòi "cập nhật" ngược, và trình cập nhật trong app bỏ qua pre-release.
- Bản thử đã ra: **readestpm-manga-test-10** (pre-release, `readestPM-manga-test-arm64.apk`, khoảng 134 MB, gói com.primogin.readest, cùng khoá, có đủ libaudiocpp/libzerotts/libonnxruntime). Bản thật mới nhất vẫn là readestpm-v1.4.9-16, không động tới.
- Chưa thử trên máy: cài đè lên 1.4.9; nút mở readestPMG; cài và chạy extension Mihon trong app gộp; đọc TTS trực tiếp và xuất MP3 sau khi nâng bộ công cụ (chỉ mới qua biên dịch và test đơn vị); lớp App của Mihon thành Application của cả app nên lỗi crash phần readest có thể hiện màn báo lỗi của Mihon, chế độ sáng/tối theo cài đặt giao diện của Mihon (mặc định theo hệ thống); APK lớn hơn khoảng 30 MB.
- 18/12 07:48 anh Sơn cài bản thử, bấm nút sách mở nhưng không vào được gì. Nguyên nhân: `MainActivity` của Mihon tự đóng ngay khi không phải màn đầu tiên của task (`if (!isTaskRoot) finish()`, chống mở lại từ launcher). Đã sửa trên `feat/manga` (720d9e0): `patch_main_activity` trong `patch_mihon.py` bỏ đoạn đó; nút hiện thông báo "Không mở được readestPMG" nếu lỗi. Chưa build lại, chờ anh nói "build".
- 18/12 08:00 anh Sơn nhờ thêm (rồi bảo build bản thử): **màn chào mừng chọn app** (`src/pm/AppChooser.tsx`, `src/pm/appChooser.css`, dựng từ Lucian UX/UI Prompt #216 Staggered hero entrance và #425 CTA card, MIT, giữ dòng giấy phép): hiện mỗi lần mở app trên Android (sau màn cài đặt lần đầu nếu chưa xong), chữ "Chào bạn đến với góc đọc của PrimoGin", 2 thẻ: readestPM (đóng màn chào) và readestPMG (gọi `openManga()`); nút Quay lại = chọn readestPM; màu theo bộ màu readestPM. Anh chọn **giữ nút sách mở** ở Thư viện. Trong readestPMG có **nút readestPM** (biểu tượng thư viện, đầu thanh trên của tủ truyện) đóng phần manga để về sách: `patch_library_toolbar` trong `patch_mihon.py`.
- Bản thử thứ hai: **readestpm-manga-test-12** (pre-release, cùng gói và khoá, khoảng 134 MB) gồm sửa tự đóng, màn chào và nút readestPM. Chưa thử trên máy. Bản test-10 còn lỗi tự đóng.
- 18/12 08:5x: ảnh xem trước màn chào (sáng/tối, dựng từ CSS thật bằng Chromium headless) và thanh trên (ảnh mô phỏng) ở `/mnt/project-files/readestpm-giao-dien/`. Khi dựng thấy dòng mô tả trên 2 thẻ bị xám vì `.pm small` trong pm.css; đã sửa (`color: inherit`) trên `feat/manga`, chưa có trong test-12.
- 18/12 19:11 anh Sơn báo trong test-12 có nguồn không tải được chương, nhờ xem WebView. Tìm được một lỗi do ghép: `patch_manifest` thay cả thẻ `<application>` của Mihon nên mất `android:networkSecurityConfig="@xml/network_security_config"` (cho phép http thường và tin chứng chỉ người dùng tự cài); bản release của readestPM lại đặt `usesCleartextTraffic=false`, nên mọi trang và ảnh http:// bị chặn ở cả OkHttp lẫn WebView của phần manga. Anh đồng ý (19:13); đã sửa trên `feat/manga`: thêm `android:networkSecurityConfig="@xml/network_security_config"` vào `<application>` của `gen/android/app/src/main/AndroidManifest.xml` (file có sẵn trong :manga; phần sách cũng được phép http). Chưa có trong test-12. 19:22 anh nói "Build": bản thử **readestpm-manga-test-13** (pre-release, cùng gói và khoá, khoảng 134 MB, kích hoạt bằng commit rỗng `[test-apk]` 11cf8ba trên `test/manga`, từ `feat/manga` 0bfe2d2) có sửa http và chữ trắng trên 2 thẻ màn chào; đã kiểm manifest trong APK có networkSecurityConfig. Chưa thử trên máy. Lần build thử sau: tạo lại `test/manga` từ `feat/manga` (nhánh test có thêm commit rỗng nên phải đẩy đè hoặc thêm commit mới có `[test-apk]` ở đầu; commit đầu có `[skip ci]` thì workflow không chạy). Không phải nguyên nhân thì mới xét: nguồn bị Cloudflare chặn (mở WebView trong app để qua), WebView của 卓易通 cũ hơn bản 118 Mihon cần, nguồn hỏng. Đã hỏi anh tên nguồn và thông báo lỗi, và nguồn đó trong app Mihon chính thức có tải được không.
- 18/12 20:28 anh Sơn chọn kiểu readerPM: **bản thử dùng chung một pre-release tag `test`, ghi đè mỗi lần** (bước publish trong `test-manga.yml` xoá release và tag `test` rồi tạo lại trên commit mới; đã sửa trên `feat/manga` d60f674, chưa chạy). Trình cập nhật trong app (`src/pm/appUpdate.ts`) bỏ qua vì là pre-release và tag không khớp `readestpm-v<bản>-<build>`; release do GITHUB_TOKEN tạo không kích hoạt `release.yml`. 20:33 anh bảo xoá luôn test-10, test-12, test-13 (release và tag), chỉ để một bản thử; sau này sẽ gộp vào main (chưa làm, chờ anh nói). Phiên Claude không được tạo, sửa hay xoá release và tag qua API (GitHub trả 403), nên chưa xoá được; đã gửi anh cách tự xoá trên trang GitHub. Workflow ở Actions vẫn tạo và xoá được release `test` của chính nó.
- 18/12 21:57 anh Sơn dùng test-13: tải chương vẫn báo "!" (đọc online được, danh sách chương hiện đủ), không thấy thông báo lỗi. File "Chia sẻ ghi chép sự cố" anh gửi không có dòng lỗi nào của phần manga: chỉ thấy DownloadWorker chạy khoảng 1 giây rồi kết thúc (21:57:22-23), không có dòng mạng nào, nên nhiều khả năng lỗi xảy ra trước khi tải ảnh (tạo thư mục tải hoặc thiếu chỗ trống; Mihon báo lỗi bằng thông báo -202 và ghi log ERROR, cả hai đều không thấy; máy Huawei/卓易通 có thể ẩn thông báo và cắt bớt log). Đã nhờ anh xem: quyền thông báo của readestPM, mục Dữ liệu và kho chứa > Vị trí lưu trữ (chọn lại thư mục mới). Đề xuất sửa (chưa làm, chờ anh): khi tải chương lỗi thì hiện ngay câu lỗi trong app, và ghi lỗi tải vào một file riêng để gửi được.
- 18/12 22:15 anh Sơn: đã bật thông báo (thấy thông báo đang tải, xong thì mất, chương hiện "!"), đã chọn thư mục từ đầu. **Đã tìm ra nguyên nhân** qua 2 issue của Mihon gốc: #1569 (Huawei Pura 70 Ultra, Mate X5, Android 12 trong 卓易通/DroiTong trên HarmonyOS Next) và #3988 (Pura 90 Pro Max, cũng DroiTong): trong 卓易通, bước **đổi tên file** qua SAF (`DocumentsContractApi21: Failed to renameTo`) luôn hỏng, tạo file thì được. Downloader tải ảnh vào `001.tmp` rồi đổi tên thành `001.jpg`, cuối cùng đổi thư mục `<chương>_tmp` thành tên chương. Đổi tên hỏng thì ảnh vẫn là `.tmp`, `isDownloadSuccessful` đếm thiếu và trả về ERROR **mà không gọi notifier.onError, không ghi log** (Downloader.kt khoảng dòng 492), đúng như anh thấy. Mihon không hỗ trợ HarmonyOS (maintainer trả lời trong #3988), không có bản sửa chính thức. Cách tạm bằng tay theo #1569: dùng trình quản lý file bỏ `_tmp` ở tên thư mục và `.tmp` ở tên ảnh. Đề xuất sửa (chờ anh OK): thêm vào `patch_mihon.py` một hàm "đổi tên, nếu hỏng thì chép sang file mới đúng tên rồi xoá file cũ" dùng cho mọi chỗ `renameTo` trong Downloader (ảnh từ mạng, ảnh từ cache, thư mục chương, file CBZ); thư mục thì tạo thư mục mới, chuyển từng file. Thêm thông báo lỗi khi `isDownloadSuccessful` sai. Máy thường vẫn đổi tên như cũ. Không dùng file Downloader.kt "AI sửa" người khác đăng trong #3988.
- 18/12 22:25 anh Sơn nói "Sửa đi": đã sửa trên `feat/manga` (4024bc78a), **chưa build**. File mới `manga/overlay/app/src/main/java/eu/kanade/tachiyomi/data/download/RenameOrCopy.kt` (`UniFile.renameOrCopy(parent, newName)`: đổi tên trước, hỏng thì chép sang file mới rồi xoá file cũ; thư mục thì tạo thư mục mới, chép từng file, chỉ xoá thư mục cũ khi chép đủ, hỏng thì xoá thư mục mới để chương chép dở không bị coi là đã tải). `patch_downloader` trong `patch_mihon.py` thay 4 chỗ `renameTo` của Downloader (ảnh tải từ mạng, ảnh lấy từ cache khi đã đọc online, thư mục chương, file CBZ) và thêm thông báo "Chương chưa đủ ảnh (x/y trang), chưa lưu được" + log ERROR khi `isDownloadSuccessful` sai. Đã chạy thử patch trên bản Mihon e432937: áp được, code ra đúng; chưa biên dịch được ở máy Claude (không có Android SDK), CI sẽ biên dịch khi build. Thư mục `_tmp` của các lần tải hỏng trước sẽ được dùng lại khi tải lại. Lần build thử tới: đẩy `feat/manga` lên `test/manga` với commit đầu có `[test-apk]`, ra pre-release `test`.
- 18/12 22:21 anh Sơn nói "Build": run 50325644540 (số 14) thành công, lần đầu dùng **pre-release chung tag `test`** (commit rỗng `[test-apk]` 07c6acdb5 trên `test/manga`, từ `feat/manga` 247f831b2). APK `readestPM-manga-test-arm64.apk` khoảng 134 MB, cùng gói và khoá; đã kiểm trong classes.dex có `renameOrCopy` và câu "Chương chưa đủ ảnh". Bản chính thức vẫn là readestpm-v1.4.9-16. Còn test-10, test-12, test-13 (anh tự xoá trên GitHub). Chờ anh cài và tải lại chương.
- 18/12 23:13 kiểm tra: anh Sơn đã xoá 3 release test-10, test-12, test-13; còn 3 tag `readestpm-manga-test-10/12/13` (xoá release trên GitHub không xoá tag). Giữ: `test`, `voices-v1` (app tải giọng từ đây, `install.rs` MIRROR), các bản chính thức 1.0 đến 1.4.9. Không cần nhưng xoá được nếu anh muốn: 4 release `mp3-v0.12.26-2..5` (app Readest MP3 đầu tiên, không gì dùng), 5 nhánh thử cũ (mục 4 ở trên). Artifact Actions chỉ còn 1 (`speech`, khoảng 4 MB, tự hết hạn).
- **Để cho lần build sau (anh Sơn dặn 18/12 16:31, chưa làm):** đổi bộ icon cho đồng bộ (anh nói "Thay đổi bộ icon cho đồng bộ"). Khi làm, hỏi anh phạm vi trước: icon của app, nút sách mở và các nút readestPM/readestPMG, hay cả thanh icon trong app.
- Muốn phát hành thật (khi anh nói "build"): gộp `feat/manga` vào nhánh phát hành, và `build-apk.yml` phải thêm bước `manga/prepare.sh`, Java 21, NDK 29, giống `test-manga.yml`.

### Đề xuất sau khi rà soát (17/12/2026)

Anh Sơn chọn cả 4 đề xuất; đã làm trong 1.4.7 (xem "Trong 1.4.7"). Còn cần anh thử: đọc trực tiếp bằng giọng Nhẹ khi tắt màn hình có còn khựng không.

### Đề xuất tinh gọn (17/12/2026, chờ anh Sơn chọn, chưa làm)

Anh Sơn nhờ rà xem cần tinh gọn gì. Xếp theo đáng làm nhất:

1. **Gộp 2 cài đặt ở Hàng chờ thành 1** (cần build; anh Sơn chưa hiểu rõ, đã giải thích lại 17/12, chưa chọn). Hiện có công tắc "Giữ màn hình sáng" (1.4.4) và lựa chọn "Âm thanh khi xuất" Mưa/Sóng biển/Tắt (1.4.5). Anh đã thử: chỉ cần có âm thanh là xuất tiếp khi tắt màn hình, nên giữ màn hình sáng gần như thừa. Đề xuất một dòng "Khi tắt màn hình": Mưa / Sóng biển / Giữ màn hình sáng / Dừng xuất. File: `src/pm/QueueList.tsx`, `src/pm/keepScreenOn.ts`, `PmShell.tsx`.
2. **Workflow `vieneu-engine.yml` chỉ chạy khi bấm tay** (không cần build app). Nay nó tự chạy mỗi lần code giọng đọc đổi (khoảng 10 phút, lưu file "speech" khoảng 4 MB giữ 90 ngày), làm tốn phút và bộ nhớ Actions mà anh đang lo. Bỏ phần `push:`, giữ `workflow_dispatch`. Chỉ đổi trên GitHub; nút nghe thử giọng trong app không liên quan (app tự đọc bằng máy). Anh Sơn hỏi lại 17/12, chưa chọn.
3. **Tắt hẳn việc gửi thống kê sử dụng về Readest gốc (PostHog)** (cần build). App gốc mặc định tắt cho người mới nhưng hỏi 10% người dùng; khoá PostHog trong `.env` là của Readest gốc. Bản riêng của anh không cần gửi gì. Cách: bỏ hộp hỏi và luôn tắt (`Providers.tsx`, `PHContext.tsx`). **Anh Sơn đồng ý 17/12; đã phát hành trong 1.4.8**: `PM_SENDS_NO_USAGE = true` trong `src/context/PHContext.tsx` làm `initPostHog` không bao giờ chạy, hộp hỏi không hiện; công tắc thống kê trong cài đặt gốc của Readest vẫn còn nhưng không gửi gì. Test: `src/__tests__/pm/no-usage-data.test.ts`.
4. **Xoá 5 nhánh thử cũ** (không ảnh hưởng app): `bench/voices`, `trial/zerotts`, `trial/zerotts-audio`, `voices-notes`, `feat/export-mp3` (app MP3 cũ, các release `mp3-v0.12.26-*` vẫn giữ). Giữ `main`, `wip-1.4`, `feat/vieneu-turbo`, `voices`, `voices-nano`. Anh Sơn hỏi từng nhánh là gì (17/12), chưa cho xoá. `bench/voices`: kết quả so giọng ngày 15–16/12 (bản ghi, so tốc độ, so int8 với fp16), khoảng 16 MB. `trial/zerotts`: bản thử ZeroTTS trước khi đưa vào app. `trial/zerotts-audio`: 13 file MP3 nghe thử của lần thử đó, khoảng 11 MB. `voices-notes`: ghi chú do workflow `voices-release.yml` tự tạo lại mỗi lần chạy. `feat/export-mp3`: app "Readest MP3" đầu tiên (các release `mp3-v0.12.26-*`).
5. **Rút gọn HANDOFF.md** (anh Sơn bảo giữ nguyên, 17/12; không làm): mục 0 và mục 2 kể chi tiết từng bản cũ; gom lại còn tính năng hiện có, để phiên sau đọc nhanh hơn.

Anh Sơn để các mục 1, 2, 4 tính sau (17/12).

Đã xem và không nên làm:
- Nén thư viện trong APK: file tải về giảm từ 100 MB còn khoảng 52 MB, nhưng cài lên máy tốn thêm khoảng 50 MB (máy phải giải nén ra) và mở app có thể chậm hơn. Phần nặng nhất là `libreadestlib.so` 70 MB (app Readest gốc, đã strip), `libonnxruntime.so` 18 MB (Nhẹ và ZeroTTS cần), `libaudiocpp.so` 5 MB (Nặng).
- Bỏ giọng Nặng hoặc ZeroTTS: APK chỉ nhẹ đi 1–5 MB; giọng chưa tải thì không tốn chỗ trên máy (xoá ở màn Bộ nhớ).
- Sentry (báo lỗi) đã tắt sẵn vì không có DSN; các workflow của Readest gốc (nightly, codeql, e2e...) không chạy trên repo này.
- File Nano bản fp32 trong release `voices-v1` (khoảng 140 MB) máy không tải (chỉ tải bản int8), nhưng release lưu miễn phí nên để đó.

### Thời gian xuất MP3 dự kiến (17/12/2026, anh Sơn chọn làm cả A và B, đã phát hành trong 1.4.8)

Anh Sơn thấy thời gian dự kiến không chuẩn, nhảy theo %, và muốn xem file xuất xong mất bao nhiêu phút để so. Cách tính hiện nay (`queue.rs`): số chữ còn lại ÷ tốc độ đọc đo trên máy (chữ mỗi giây của giọng đó, theo khoảng 30 phút đọc gần nhất, lưu ở `paces.json`, giữ qua các lần xuất; đoạn đầu mỗi lần xuất không tính vì còn nạp giọng). Chưa đo thì dùng số đoán `GUESSED_SPEEDS`. Vì sao nhảy: tốc độ đo cũ của các bản chậm trước 1.4.6 vẫn còn trong 30 phút đọc đó nên lúc đầu dự kiến dài rồi tụt nhanh; % đếm theo số đoạn còn thời gian tính theo số chữ, nên hai số không đi cùng nhau; tắt màn hình máy chạy chậm hơn; làm tròn lên phút, trên 2 giờ làm tròn 10 phút. App chưa lưu thời gian thực tế: xong chỉ hiện "Xong, đã lưu ở Music/...".
Đề xuất: (A) lưu thời gian thực sự chạy của từng file (không tính lúc tạm dừng hay lúc máy dừng) và dự kiến lúc bắt đầu, khi xong hiện "Xong sau 47 phút (dự kiến 50 phút)"; (B) % tính theo số chữ cho đi cùng thời gian, và khi bắt đầu xuất chỉ dùng tốc độ đo của lần xuất này sau vài đoạn đầu, bỏ dần số cũ.
Đã làm (1.4.8, release `readestpm-v1.4.8-15`, chưa thử trên máy anh):
- (A) `queue.rs`: `Progress.seconds` cộng thời gian đọc thực của từng đoạn (không tính lúc tạm dừng hay lúc app bị tắt); `Job.expected_seconds` lưu dự kiến lúc bấm Xuất (tính trong `ExportPanel.tsx` theo tốc độ đã lưu, có tính Xuất nhanh); `Entry` trả về `seconds_spent` và `expected_seconds`. `QueueList.tsx` dùng `doneText` trong `timeLeft.ts`: "Xong sau 12 phút (dự kiến 14 phút), đã lưu vào Music/..."; việc cũ trước 1.4.8 vẫn hiện "Xong, đã lưu vào ...".
- (B) `queue.rs`: % = số chữ đã đọc ÷ tổng số chữ (trước là theo số đoạn); thời gian còn lại dùng tốc độ của chính lần xuất đang chạy (`run_pace`, đoạn đầu nạp giọng không tính) khi đã có, chưa có thì dùng tốc độ đã lưu ở `paces.json`.
- Test: 3 test mới trong crate (`a_finished_job_tells_its_time_and_what_was_expected`, `progress_counts_words_as_the_time_left_does`, `the_job_being_read_goes_by_its_own_pace`), 2 test mới trong `src/__tests__/pm/time-left.test.ts`. Chữ tiếng Việt mới ở `public/locales/vi/translation.json`.

### Trong 1.4.9 (17/12/2026 tối, đã phát hành `readestpm-v1.4.9-16`)

Anh Sơn chọn (17/12 21:23): làm cách (5) "Cho chạy nền" trước, kèm chỉnh thanh icon và thanh trượt ở màn đọc. 21:29 anh chọn kiểu 1 (nút trừ cộng) cho cỡ chữ, lề, khoảng cách dòng (hai kiểu khác đã đưa: thanh trượt mảnh; trừ cộng cho cỡ chữ và chọn Hẹp/Vừa/Rộng cho lề, dòng).

- **Cho chạy nền.** Lệnh native mới `background_work_allowed` (chỉ đọc `isIgnoringBatteryOptimizations`, không mở hộp thoại) trong `NativeBridgePlugin.kt`, `commands.rs`, `mobile.rs`, `desktop.rs`, `lib.rs`, `build.rs`, `permissions/default.toml`; JS `backgroundWorkAllowed()` trong `src/utils/bridge.ts`. `src/pm/runInBackground.ts`: `useBackgroundAllowed()` đọc trạng thái, đọc lại khi quay về app (visibilitychange/focus), `ask()` gọi `allowBackgroundWork()` mở hộp thoại hệ thống; `askWhileReadingOnce()` hỏi một lần đầu khi bắt đầu đọc bằng giọng nói nếu máy chưa cho (khoá `pmAskedBackgroundReading`, khác khoá `pmAskedBackground` của xuất), gọi trong `handleTTSSpeak` của `useTTSControl.ts`. Dòng "Cho chạy nền" trong Cài đặt (`SettingsTab.tsx`, chỉ Android): "Đang bật ..." hoặc "Chưa bật ...". Khi đã bật, chạm không làm gì (không có nút tắt). Chưa biết bỏ tối ưu pin có giữ tốc độ dưới HarmonyOS/卓易通 không: phải đo lại chương 901 lúc tắt màn hình. Test: `src/__tests__/pm/run-in-background.test.ts`.
- **Thanh icon dưới màn đọc** (`NavigationBar.tsx`): bỏ `Button` 32px, dùng nút riêng có icon Tabler cùng kiểu (`TbList`, `TbSun`, `TbProgress`, `TbTypography`, `TbHeadphones`) và tên nhỏ bên dưới (Mục lục, Màu sắc, Tiến độ, Phông chữ, Nghe); mục đang mở tô nền nhạt màu `--pm-accent` thay cho `text-blue-500`, có `aria-pressed`. Chuỗi mới "Progress" (Tiến độ). Test: `src/__tests__/components/navigation-bar-labels.test.tsx`.
- **Nút trừ cộng** (`StepperRow.tsx` mới, dùng trong `FontLayoutPanel.tsx`): cỡ chữ 8 đến 30 bước 1; lề trang giữ thang 0 đến 100 bước 10 của thanh trượt cũ, hiện số 0 đến 10; khoảng cách dòng 0.8 đến 2.4 bước 0.1. Prop `marginIconSize` không dùng nữa nhưng vẫn nhận. `Slider.tsx` vẫn dùng cho Màu sắc (độ sáng) và Tiến độ, chưa đổi. Test thêm trong `src/__tests__/components/font-layout-panel.test.tsx`.
- `PM_VERSION` 1.4.9; ghi chú ở đầu `.github/readestpm-notes.md`.
- Anh Sơn nói "build" 21:39 mà không trả lời câu hỏi có đổi thanh trượt độ sáng và tiến độ sang kiểu mảnh không: giữ như cũ, hỏi lại nếu anh nhắc.
- Việc tiếp theo trên máy anh: cài 1.4.9, bật Cho chạy nền trong Cài đặt, xuất lại chương 901 lúc tắt màn hình, so với 32 phút lần trước.
- 17/12 22:11 anh Sơn cài 1.4.9: mục Cho chạy nền báo **đã bật sẵn**. Nghĩa là Android đã miễn tối ưu pin từ trước (có thể từ lần hỏi ở lần xuất đầu, hoặc 卓易通 không áp tối ưu pin), nên lần xuất 32 phút lúc tắt màn hình đã có miễn này. Kết luận: phần bóp đến từ HarmonyOS quản lý cả 卓易通 (hạ xung, dồn nhân tiết kiệm), không phải Android. Đã hỏi anh chọn tiếp: (1) anh chỉnh pin/khởi chạy cho 卓易通 trong cài đặt HarmonyOS (quản lý thủ công, cho chạy nền, tắt chế độ tiết kiệm pin) rồi xuất lại chương 901, không cần build (em đề xuất cách này trước); (2) code giảm luồng khi tắt màn hình; (3) code làm sẵn khoảng 15 phút thay cho 3 phút khi đọc trực tiếp.
- 17/12 22:20 anh Sơn: cách (1) không chỉnh được trên máy (HarmonyOS không cho chỉnh pin riêng cho 卓易通). Đã nói thẳng: tắt màn hình máy chậm khoảng 15 lần (Nhẹ còn khoảng 0.3 lần tốc độ đọc, cần ít nhất 1 lần) nên không cách nào trong app đọc trơn mãi được. Đề xuất (chờ anh chọn, chưa code): (3) làm sẵn 15 phút (khoảng 40 MB bộ nhớ; để sáng màn hình khoảng 3 phút cho đầy, tắt màn hình đọc trơn khoảng 20 phút rồi khựng như cũ), em nghiêng về cách này; (2) giảm luồng khi tắt màn hình là thử, chưa chắc nhanh hơn, phải đo; hoặc giữ cách đang chạy được: xuất MP3 lúc sáng màn hình rồi nghe file.
- 17/12 22:40 anh Sơn nhờ tìm trên diễn đàn (kể cả Trung) app trên AppGallery hoặc AppTest chỉnh được pin, chạy nền, tốc độ CPU khi tắt màn hình cho 卓易通. Kết quả: không tìm thấy app nào. Trên HarmonyOS NEXT, app thứ ba không được quyền chỉnh pin hay chạy nền của app khác (các lập trình viên trên diễn đàn IT营 nói hệ thống không mở API này); AppTest chỉ là kênh chạy thử bản beta, không phải app công cụ. Các bài 'HarmonyOS 6 giết nền 卓易通' (bbs.itying.com) không có ai báo cách nào chạy được. Chỉ còn cài đặt hệ thống, theo bài diễn đàn, chưa kiểm chứng trên HarmonyOS 7: khoá thẻ app ở màn đa nhiệm (kéo thẻ xuống); Cài đặt > Ứng dụng > Quản lý khởi chạy ứng dụng (应用启动管理): tắt Tự quản lý, bật Cho hoạt động nền; Cài đặt > Pin: tắt Tiết kiệm pin. Vẫn chờ anh chọn (3)/(2)/giữ nguyên.
- 17/12 22:35 anh Sơn chọn tạm giữ như cũ: không code gì thêm cho đọc trực tiếp khi tắt màn hình. Đã cân nhắc và để đó: làm sẵn 15 phút, giảm luồng khi tắt màn hình, xuất sẵn vài chương. Cách dùng hiện tại: xuất MP3 lúc sáng màn hình rồi nghe file.

### Đọc trực tiếp giọng Nhẹ khựng dần khi tắt màn hình (17/12/2026 tối, 1.4.9 làm cách (5); các cách khác chưa làm)

Anh Sơn thử 1.4.7/1.4.8: tắt màn hình vẫn đọc, đoạn đầu trơn, sau đó khựng dần. Cách chạy hiện nay: âm thanh phát bằng WebAudio trong WebView nên trang không bị đóng băng; giọng tạo từng câu trong Rust (`synthesizeVieneu`, `src/services/tts/providers/vieneu.ts`), tạo trước khoảng 3 phút (`PREFETCH_AHEAD_SEC`/`PRELOAD_AHEAD_SEC` 180, tối đa 40 đoạn, giữ 80 câu). Đọc trực tiếp dùng cùng số luồng đã đo khi xuất (thường 8, lưu ở file `threads`) và 8 bước (Xuất nhanh 6 bước chỉ áp dụng khi xuất).
Giải thích nhiều khả năng nhất: 3 phút tạo trước là phần trơn lúc đầu; khi tắt màn hình máy cho app chạy chậm hơn nhiều (tốc độ 4.8x đo lúc sáng màn hình), nếu xuống dưới 1x thì phần tạo trước cạn dần và khựng ngày càng nhiều. 8 luồng đo lúc sáng màn hình có thể còn chậm hơn khi máy chỉ cho dùng ít nhân lúc tắt màn hình. Chưa đo được trên máy anh.
Anh Sơn thêm: tắt màn hình thì đọc khoảng 10 từ lại khựng, có lúc 4-5 từ, có lúc lâu hơn. Hợp với phần làm sẵn đã cạn: mỗi câu hay vế câu làm xong mới đọc, máy làm hơi chậm hơn tốc độ đọc nên mỗi đoạn ngắn lại chờ một chút. Ít khả năng hơn: trang bị hạn chế hẹn giờ khi ẩn lâu nên đưa âm thanh vào chậm.
Đo cách (0), 17/12 20:36: Tiên Nghịch chương 901, Xuân Vĩnh, Nhẹ, lúc sáng màn hình: hai lần đều "Xong sau 2 phút", dự kiến 7 rồi 6 phút. Dự kiến quá cao vì tốc độ lưu ở `paces.json` vẫn gồm 30 phút đọc của các bản chậm cũ (trước 1.4.6); lần sau đã bớt (7 xuống 6) và sẽ tự đúng dần. Có thể đề xuất: xoá tốc độ cũ khi lên bản mới, hoặc rút khoảng 30 phút lại. Chưa có số đo lúc tắt màn hình.
Đo lúc tắt màn hình (17/12 21:10, có âm Mưa): chương 901 "Xong sau 32 phút (dự kiến 5 phút)", anh Sơn còn phải mở màn hình cho chạy xong. So với 2 phút lúc sáng: chậm khoảng 15 lần trở lên. Vậy 6 bước (cách A) không đủ.
Đã xem trong code (chắc chắn): xuất chạy trong dịch vụ nền `ExportService.kt` (loại SPECIAL_USE) và giữ `PARTIAL_WAKE_LOCK`; đọc trực tiếp dùng `MediaPlaybackService` (MEDIA_PLAYBACK); app xin bỏ tối ưu pin (`allow_background_work`, hộp thoại Android "Disable battery optimization?") đúng một lần trong đời app (`askForBackgroundOnce`, khoá `pmAskedBackground` trong localStorage), lúc bắt đầu xuất (`exportQueue.ts` start/resume) hoặc tải truyện nền; bấm Huỷ thì không hỏi lại; đọc trực tiếp không hỏi; không có mục nào trong cài đặt để xem hay bật lại. Đoán (chưa kiểm được): app Android chạy trong 卓易通 trên HarmonyOS, khoá thức và dịch vụ nền của Android có thể không tới được bộ quản lý pin của HarmonyOS; HarmonyOS cho 卓易通 chạy tiếp vì có âm thanh nhưng dồn sang nhân tiết kiệm hoặc hạ xung; 8 luồng trên ít nhân còn chậm hơn tỉ lệ.
Đề xuất mới (17/12 21:15, chờ anh chọn): (1) chỉnh cài đặt pin/khởi chạy của 卓易通 trên HarmonyOS cho chạy nền thủ công, tắt tiết kiệm pin, rồi đo lại chương 901; (2) app xin bỏ tối ưu pin khi bắt đầu xuất/đọc; (3) tự giảm luồng khi tắt màn hình; (4) tạo trước nhiều hơn lúc sáng màn hình. (5) thêm mục "Cho chạy nền" như readerPM (anh Sơn gửi ảnh 17/12 21:08: dòng hiện máy có đang tiết kiệm pin cho app không, bấm mở hộp thoại hệ thống), đặt ở Hàng chờ hoặc cài đặt; hộp thoại này hiện được trong 卓易通 (readerPM đã hiện). Chưa biết bỏ tối ưu pin có giữ được tốc độ dưới HarmonyOS không, phải đo lại chương 901. Cách làm ngay không cần build: xuất MP3 lúc sáng màn hình (2 phút một chương) rồi nghe file MP3 khi tắt màn hình.
Đề xuất (chờ anh chọn): (0) đo trước bằng 1.4.8: xuất cùng 1 chương lúc sáng và lúc tắt màn hình, so "Xong sau ..."; xem cài đặt pin/khởi chạy ứng dụng cho 卓易通 có cho chạy nền không; (A) khi tắt màn hình tự đọc trực tiếp bằng 6 bước như Xuất nhanh; (B) khi tắt màn hình tự giảm số luồng (vd 4); (C) tạo trước nhiều hơn, vd 15 phút thay vì 3 (bộ nhớ khoảng 40 MB), chỉ kéo dài thời gian trơn chứ không sửa gốc.

### Phát hành một bản mới (sau khi anh nói "build")

```sh
cd apps/readest-app   # sửa code, chạy test
# 1. Sửa PM_VERSION trong .github/workflows/build-apk.yml, thêm dòng mới ở đầu .github/readestpm-notes.md
# 2. Commit trên wip-1.4, rồi đẩy nhanh sang nhánh phát hành:
git fetch origin feat/vieneu-turbo
git merge-base --is-ancestor FETCH_HEAD wip-1.4 && git push origin wip-1.4:feat/vieneu-turbo
git push origin wip-1.4
```

Workflow "Build readestPM" chạy khoảng 15 đến 20 phút, đăng release `readestpm-v<PM_VERSION>-<số lần chạy>` có `readestPM-arm64.apk`. Sau đó tải APK về kiểm tra chữ ký (mục Ký). `gh release download` hỏng vì GraphQL bị chặn ở môi trường Claude; dùng `gh api -H "Accept: application/octet-stream" repos/PrimoGin/readestPM/releases/assets/<id>`.

## 0. Các bản trong ngày 16 và 17/12/2026

| Bản | Release | Nội dung |
|---|---|---|
| 1.4 | `readestpm-v1.4-7` | Phần ở mục 2 |
| 1.4.1 | `readestpm-v1.4.1-8` | Bộ giọng Nhẹ (Nano) chép vào release `voices-v1`; app tải Nano từ `voices-v1` trước (`install.rs`: `{MIRROR}/nano-{file}`, rồi nguồn gốc) |
| 1.4.2 | `readestpm-v1.4.2-9` | Sửa 3 lỗi anh Sơn báo sau khi thử 1.4.1, xem dưới |
| 1.4.3 | `readestpm-v1.4.3-10` | Ô chọn chương khi xuất MP3, màn Bộ nhớ; xem dưới |
| 1.4.4 | `readestpm-v1.4.4-11` | Thời gian xuất MP3 dự kiến, tự xuất tiếp, giữ màn hình sáng; xem dưới |
| 1.4.5 | `readestpm-v1.4.5-12` | Tiếng mưa hoặc sóng biển khi xuất, giọng offline tạo trước, tốc độ khi xuất; xem dưới |
| 1.4.6 | `readestpm-v1.4.6-13` | Giọng Nhẹ nhanh hơn (2 lần chạy gộp 1), đo tốc độ thêm 8 và 10 luồng; xem dưới |
| 1.4.8 | `readestpm-v1.4.8-15` | Không gửi thống kê sử dụng về Readest gốc; xuất xong hiện thời gian thực so với dự kiến, % và thời gian còn lại tính theo số chữ |
| 1.4.7 | `readestpm-v1.4.7-14` | Tự xoá APK cập nhật, Xuất nhanh, nhãn Thiếu N chương, số trang theo phông đọc, chữ Tắt rõ hơn; xem dưới |
| 1.4.9 | `readestpm-v1.4.9-16` | Cho chạy nền, thanh icon có tên, nút trừ cộng cho cỡ chữ, lề, khoảng cách dòng; xem "Trong 1.4.9" |

Sửa trong 1.4.2:

- **ZeroTTS đọc sách ra giọng Mai Chi dù đã chọn giọng nam.** `BufferedTTSClient.getVoiceIdFromLang` chỉ dùng giọng đã lưu làm mặc định, không có thì lấy `pickDefaultVoice` của ZeroTTS (Mai Chi); `setVoice` chỉ đổi giọng hiển thị. Nay giữ `#chosenVoiceId` và dùng nó trước khi ngôn ngữ khớp. Lỗi này cũng làm Turbo bỏ qua giọng riêng của từng sách. Test: `src/__tests__/services/tts-buffered-chosen-voice.test.ts`.
- **Khung kiểu Android.** `src/pm/ThemedPickers.tsx` (gắn trong `Providers.tsx`): trên Android mọi `<select>` mở khung của app thay cho hộp chọn hệ thống; `appService.ask` và câu hỏi mật khẩu đồng bộ dùng `src/pm/askInApp.ts`. Ô giờ ban đêm trong Giao diện (`LookPage.tsx`) thành hai ô giờ và phút. Test: `src/__tests__/pm/themed-pickers.test.tsx`.
- **Dòng tên chương đầu trang khác phông chữ đọc.** `SectionInfo.tsx` dùng `useBookPageFont` trong `src/pm/pageFont.ts`. Số trang ở chân trang (`ProgressBar.tsx`) và `HintInfo.tsx` vẫn giữ phông của app (`.pm-page-info` trong `globals.css`).

Trong 1.4.3:

- **Ô Từ chương, Đến chương khi xuất MP3** (`src/pm/ChapterField.tsx`, dùng trong `ExportPanel.tsx`): số chỉ áp dụng khi bấm Tiếp hoặc Đi, hoặc rời ô; Tiếp ở ô đầu chuyển sang ô sau; hai đầu ngược thì đổi chỗ; quá số chương thì lấy chương cuối; bảng chương cuộn tới đầu khoảng chọn. Trước đây mỗi chữ số gõ vào đổi khoảng chọn ngay.
- **Màn Bộ nhớ** (Cài đặt > Bộ nhớ, chỉ trên Android): `src/pm/storage.ts` đo và chia 7 nhóm, `src/pm/StoragePage.tsx` hiện và xóa. Tick sẵn: âm thanh đọc lưu tạm theo sách (`Cache/tts-cache/<hash>`, trừ sách đang mở), APK cập nhật trong `Cache`, tệp tạm (phần còn lại của `Cache` và `Temp`, chia thành bộ nhớ đệm trình duyệt, ảnh bìa thu nhỏ, bản dịch, tệp khác), việc xuất MP3 đã xong. Không tick sẵn: bộ giọng offline, sách trong thư viện (xóa kiểu purge và đánh dấu đã xóa), MP3 trong `Music/readestPM`. Xóa xong thì hỏi xác nhận bằng khung của app, nhóm không lấy lại được có lời nhắc riêng.
- **Lệnh native mới** trong `tauri-plugin-native-bridge`: `list_music_files` và `delete_music_files` (MediaStore; file lưu trước khi cài lại app không còn là của app nên báo là không xóa được), `clear_web_cache` (`WebView.clearCache(true)`, giữ cookie nên giữ đăng nhập). Test: `src/__tests__/pm/storage.test.ts`, `storage-page.test.tsx`, `chapter-field.test.tsx`.

Trong 1.4.4:

- **Thời gian xuất dự kiến.** Hàng chờ (`crates/vieneu-tts/src/queue.rs`) đo số chữ mỗi giây của từng bộ giọng trên máy (nửa giờ gần nhất, lưu ở `export-queue/paces.json`), lệnh `export_speeds`. Màn xuất (`ExportPanel.tsx`) hiện thời gian cho các chương đã chọn (ước tính `GUESSED_SPEEDS` trong `src/pm/timeLeft.ts` khi máy chưa xuất lần nào; Turbo chưa có ước tính). Hàng chờ (`QueueList.tsx`) và thông báo (`export_queue.rs`, chữ do JS gửi qua `TimeLabels`) hiện thời gian còn lại.
- **Tự xuất tiếp khi mở lại app.** Tệp đánh dấu `export-queue/going`: tạo khi bắt đầu, xóa khi bấm Tạm dừng, khi xuất xong hết, khi một việc lỗi. Mở app mà tệp còn (app bị máy đóng lúc đang xuất) thì `PmShell.tsx` gọi lệnh `export_resume` một lần và báo "Đang xuất MP3 tiếp từ chỗ bị dừng". Lần xuất bị cắt khi đang chạy 1.4.3 chưa có tệp này nên không tự chạy tiếp, phải bấm Chạy tiếp một lần.
- **Công tắc Giữ màn hình sáng** trong Hàng chờ (`look.exportScreenOn`, mặc định tắt). Khi bật và đang xuất, `src/pm/keepScreenOn.ts` gọi `set_screen_wake_lock`, nay có bản Android trong `NativeBridgePlugin.kt` (`FLAG_KEEP_SCREEN_ON`). Chỉ giữ khi đang ở các tab của readestPM (PmShell); mở sách đọc thì theo cài đặt của màn đọc.
- Test: `src/__tests__/pm/export-resume.test.ts`, `time-left.test.ts`; Rust `queue::tests::knows_when_the_app_was_closed_under_it`, `a_failure_is_not_retried_by_itself`.

Trong 1.4.5 (release `readestpm-v1.4.5-12`, anh Sơn đã thử: xem "Kết quả anh Sơn thử trên máy" ở đầu file):

- **Âm thanh khi xuất.** 1.4.4 cho thấy qua 卓易通 tắt màn hình là việc xuất đứng (app bị đóng băng, mở màn hình lại thì chạy tiếp), còn đọc sách thì vẫn chạy. Nên trong lúc xuất, `Hush.kt` (native-bridge) phát tiếng mưa hoặc sóng biển do app tự tạo (lặp 20 giây, theo âm lượng nhạc). Chọn trong Hàng chờ: Mưa (mặc định), Sóng biển, Tắt (`look.exportSound`, lệnh `set_export_sound`, lưu ở SharedPreferences `readestpm_export`). `ExportService` bật khi việc `mp3` chạy, tắt khi xong. Trên máy anh Sơn cách này có tác dụng: có Mưa hoặc Sóng biển thì việc xuất chạy khi tắt màn hình, chọn Tắt thì đứng.
- **Đọc liền mạch hơn với giọng offline.** `VieneuSpeechProvider` nay có `prefetch`, nên `BufferedTTSClient` và `TTSController` coi là giọng "windowed": tạo trước khoảng 3 phút, kể cả các đoạn sau. Câu của đoạn đang đọc đi trước câu của đoạn sau (`background`). Chỉ trong bộ nhớ, giữ tối đa 80 câu (khoảng 40 câu vừa đọc), đóng sách là xoá.
- **Tốc độ khi xuất MP3** (0.8x đến 2x, mặc định 1x) trong màn xuất (`EXPORT_SPEEDS` trong `ExportPanel.tsx`). `Job.speed` trong `queue.rs` (việc cũ là 1), `Service::synthesize_at` co giãn bằng `crates/vieneu-tts/src/stretch.rs` (Sonic, cùng thuật toán với `timeStretch.ts`) rồi mới mã hoá MP3. Thời gian xuất dự kiến không đổi theo tốc độ vì nó đo thời gian tạo giọng.
- Test: `tts-vieneu-provider.test.ts` (2 test mới), Rust `stretch::tests`.

Trong 1.4.6 (anh Sơn đã nói "build", release `readestpm-v1.4.6-13`). Anh Sơn đo trên máy ngày 17/12: Nhẹ 3x/4,4x/4,4x/4,8x ở 2/4/6/8 luồng (trước là 2,7x), Nặng 1,6x/2,1x/2,1x/1,9x, ZeroTTS 1,4x/1,6x/1,4x/1,3x; máy không hiện mức 10 (ít hơn 10 nhân). Khung 2 hàng ô hiển thị đúng:

- **Giọng Nhẹ chạy 2 lần mỗi bước trong 1 lượt.** Mỗi bước của `nano.rs` cần hướng theo chữ và hướng theo "không gì" (guidance). File `vector_estimator_int8.onnx` cố định cỡ đầu là 1, nên `crates/vieneu-tts/src/batch.rs` sửa cỡ đó thành tên `batch` (và bỏ `value_info`) ngay trong bộ nhớ khi mở, không đụng file đã tải. `flow_pair` ghép 2 điều kiện, chữ ngắn hơn được đệm và che bằng `ctx_mask`. Lỗi thì quay về chạy từng lượt (`paired = false`). Đo trên máy chủ 4 nhân bằng `bench`: RTF 0,11 xuống 0,093 (nhanh hơn khoảng 1/5); âm thanh khác cỡ như đổi nhiễu đầu vào 1% (do lượng tử int8 động tính trên cả lô). Trên điện thoại anh Sơn: 2,7x lên 4,8x (cùng với mức 8 luồng). Đo lại trên máy làm việc: `cargo build --release --features bench --bin bench` trong crate `vieneu-tts`, rồi chạy `bench <libonnxruntime.so> <thư mục model Nano> <giọng> sample.txt out.wav <luồng>` (model tải từ release `voices-v1`, các file `nano-*`).
- **Đo tốc độ thêm 8 và 10 luồng** (`MEASURED_THREADS` trong `service.rs`, `THREADS` trong `OfflineVoices.tsx`, lọc theo số nhân). Máy anh Sơn trước đó: Nhẹ 1,9x/2,2x/2,7x ở 2/4/6 luồng. Có hơn 3 ô thì khung đồng hồ cao 400px, ô xuống hàng thứ hai (`has-rows` trong `lucian-277.css`).

Trong 1.4.8 (anh Sơn nói "build" 17/12/2026 19:16, release `readestpm-v1.4.8-15`, run 15, chứng chỉ ký SHA-256 6071fadd…1984, gói `com.primogin.readest`; chưa thử trên máy anh): không gửi thống kê về Readest gốc; xuất MP3 xong hiện thời gian thực so với dự kiến; % và thời gian còn lại khi xuất tính theo số chữ và tốc độ của lần xuất đang chạy. Chi tiết ở mục "Thời gian xuất MP3 dự kiến" và "Đề xuất tinh gọn" mục 3.

Trong 1.4.7 (anh Sơn nói "build" 17/12/2026, release `readestpm-v1.4.7-14`, chứng chỉ ký SHA-256 6071fadd…1984, gói `com.primogin.readest`; chưa thử trên máy anh):

- **Tự xoá APK cập nhật.** App tải bản mới vào `Cache/readestPM-<build>.apk` (`updateFileName` trong `src/pm/appUpdate.ts`). Mỗi lần mở app trên Android, `PmShell.tsx` gọi `removeInstalledUpdates`: xoá các file `readestPM-<n>.apk` với n từ số build đang chạy trở xuống (chỉ kiểm tra đúng các tên này, không quét cả thư mục Cache vì trong đó có âm thanh đọc lưu tạm). Bản build tay (số build 0) không xoá gì. Test: `src/__tests__/pm/app-update-cleanup.test.ts`.

- **Xuất nhanh** (công tắc trong màn xuất, chỉ hiện với giọng Nhẹ, mặc định tắt, lưu trong form xuất): `Job.fast` (việc cũ là false) đi qua `Studio::speak` tới `Service::synthesize_at(.., fast)`, đặt `Nano::set_fast` (6 bước thay vì 8, `FAST_STEPS`) cho lần đọc đó rồi trả về 8. Trên máy làm việc, 4 luồng: RTF 0,097 xuống 0,075 (nhanh hơn khoảng 1/4). Thời gian dự kiến và thời gian còn lại nhân `FAST_SHARE` 0,77 (Rust `queue.rs`) và `FAST_EXPORT_SHARE` (JS `ExportPanel.tsx`); tốc độ đo khi xuất nhanh được quy về tốc độ thường trước khi lưu. Hai đoạn nghe thử 8 và 6 bước (giọng `ngoc_huyen`) gửi anh Sơn ngày 17/12. Bench: `FAST=1`. Không làm được cho Nặng (Turbo) và ZeroTTS: hai bộ này sinh tiếng từng khung một (số khung theo độ dài câu), không có số bước để bớt như Nhẹ; cách duy nhất là bỏ bớt lớp mã âm, phải sửa audio.cpp/libzerotts và giọng hỏng rõ, nên không làm (đã báo anh Sơn 17/12).
- **Nhãn "Thiếu N chương"** trên nút Cập nhật chương trong Chi tiết sách (`BookDetailView.tsx`, prop `missingChapters`): `BookDetailModal.tsx` mở file sách, đọc `readNovelRecord`, đếm `missingChapterCount`.
- **Số trang ở chân trang theo phông chữ đọc**: `ProgressBar.tsx` dùng `useBookPageFont` như `SectionInfo.tsx`.
- **Lựa chọn Tắt âm thanh khi xuất**: chữ là "Tắt (khoá máy là dừng)", chọn Tắt thì dòng nhắc đổi thành máy dừng xuất khi tắt màn hình.

Kho giọng: release `voices-v1` (pre-release) có ZeroTTS, Turbo, 25 giọng, `sea_g2p.bin`, `LICENSES.txt` và các file `nano-*`. Release `nano-v1` và tag của nó đã được anh Sơn xoá (16/12/2026). Thay đổi release chỉ làm qua workflow (ví dụ `.github/workflows/voices-nano.yml` trên nhánh `voices-nano`).

## 1. Bối cảnh

- readestPM là app Android riêng của anh Sơn, dựa trên `readest/readest` (Next.js + Tauri v2). Chỉ dùng cá nhân.
- Nhánh phát hành: `feat/vieneu-turbo`. Đẩy lên nhánh này là GitHub Actions tự build và đăng bản mới. `main` không có phần làm riêng.
- App id `com.primogin.readest`, arm64, Android 8 trở lên.
- Quy ước: bàn trước, chỉ build khi anh Sơn nói "build". Trả lời bằng tiếng Việt.
- Giữ nguyên tên gói và khoá ký để cài đè lên bản cũ.
- Giữ nguyên màn hình đọc của Readest (trừ khung chọn giọng đã thống nhất) và các giới hạn Readest Premium. Không vượt chặn của trang truyện, không lấy chương VIP. Không sửa repo PikPak-Reader từ đây.

## 2. Có trong 1.4

| Việc | Ở đâu |
|---|---|
| ZeroTTS, 8 giọng | `crates/vieneu-tts/src/{zero,zero_text}.rs`, `libzerotts.so` build trong workflow; JS: model `zero` trong `services/tts/vieneu.ts`, `providers/vieneu.ts` |
| Nguồn tải giọng: release `voices-v1` của anh trước, nguồn gốc sau | `install.rs` (`urls`) |
| Sao lưu, nhập giọng bằng zip | `crates/vieneu-tts/src/pack.rs`, lệnh `vieneu_export`, `vieneu_import`; nút trong `components/tts/OfflineVoices.tsx` |
| Khung chọn giọng: nút theo bộ, giọng đang dùng trên cùng khi danh sách dài, dòng vùng miền không bị cắt | `TTSPlayerSheet.tsx`, `VoiceList.tsx` |
| Công tắc "Giọng trực tuyến" (mặc định tắt) trong màn chọn giọng; ẩn Edge và Web khi đã có giọng offline, trừ giọng đang dùng | `TTSPlayerSheet.tsx`, setting `ttsOnlineVoices` |
| Tải truyện khi tắt màn hình, thông báo xong hoặc thiếu chương, chạm để mở đúng truyện | `services/novel/backgroundPages.ts`, `novelImport.ts`, `novelDownloads.ts`, `src-tauri/src/novel_fetch.rs` |
| Thanh tab chuyển mượt | `src/pm/{TabBar,PmShell}.tsx` |

Kiểm tra trên máy làm việc: `tsc`, Biome, toàn bộ vitest (19.390 test) đạt với Node 24; test Rust của `vieneu-tts` (37) và `page-queue` (7) đạt. ZeroTTS chạy thật trên Linux: 10,1 giây tiếng trong 3,9 giây.

## 3. Chưa làm hoặc chưa thử

1. Code Kotlin và `libzerotts.so` cho Android chỉ được biên dịch trong GitHub Actions; chưa chạy trên máy thật.
2. Chưa có nhãn "Thiếu N chương" trong Chi tiết sách. Lấp chương thiếu hiện dùng nút "Thử lại chương thiếu" và luồng cập nhật truyện.
3. Cần anh Sơn thử trên máy: tải truyện khi tắt màn hình, xuất MP3 khi tắt màn hình (kể cả lúc đang tải truyện), "Tải truyện này" trong Kho truyện, đổi icon khi rời app, tốc độ ZeroTTS, sao lưu rồi nhập lại giọng.
4. Trang cần trình duyệt để hiện nội dung vẫn phải mở app mới tải được.
5. Chưa thử trên máy thật: khung chọn mới của 1.4.2 trên WebView của Huawei, giọng ZeroTTS khi nghe sách, phông dòng tên chương, ô chọn chương và màn Bộ nhớ của 1.4.3 (nhất là xóa MP3 trong Music và bộ nhớ đệm trình duyệt, chỉ biên dịch trong GitHub Actions). Của 1.4.4: thời gian dự kiến có sát thực tế không, tự xuất tiếp sau khi máy đóng app, công tắc giữ màn hình sáng qua 卓易通 (code Rust phần Android và Kotlin chỉ biên dịch trong GitHub Actions).
6. Nếu anh muốn, số trang ở chân trang cũng có thể theo phông chữ đọc như dòng tên chương.

## 4. Build và ký APK

### Cách thường dùng: GitHub Actions

1. Sửa `PM_VERSION` trong `.github/workflows/build-apk.yml` và viết lại `.github/readestpm-notes.md` (các dòng bắt đầu bằng `- ` hiện trong màn hình cập nhật của app).
2. Workflow tự build và cache `libzerotts.so`, chép vào `jniLibs/arm64-v8a`, kiểm tra nó có trong APK.
3. Gộp vào `feat/vieneu-turbo` rồi đẩy lên. Build mất khoảng 15 phút.
4. Nếu bước tải `onnxruntime` hỏng với lỗi 429 (Maven quá tải), chạy lại các job hỏng là được.
5. Kết quả là release `readestpm-v<phiên bản>-<số lần build>` có file `readestPM-arm64.apk`. App tự thấy bản mới.

Trước khi đẩy, hook `pre-push` chạy kiểm tra định dạng, lint và toàn bộ test, mất khoảng 10 phút. Đừng sửa file trong lúc đó. Hook cần Node 24 trong `PATH` (và `CI=1` khi chạy không có terminal), nếu không nó thất bại mà không báo gì. Chạy vài test riêng: `npx dotenv -e .env -e .env.test.local -- vitest run <đường dẫn>` trong `apps/readest-app`. Trên máy mới, chạy `pnpm --filter @readest/readest-app setup-vendors` trước, không thì 4 test PDF hỏng vì thiếu `public/vendor/pdfjs`.

### Ký

- Workflow lấy khoá từ secret **`ANDROID_SIGNING_KEY`** của repo (Settings > Secrets and variables > Actions). Alias: `readest`. File này không ghi giá trị khoá hay mật khẩu.
- GitHub không cho đọc lại secret, nên cần giữ một bản sao khoá ở nơi riêng. Mất khoá là không cài đè lên bản cũ được nữa.
- Thiếu secret thì workflow ký bằng khoá tạm: APK đó không cài đè được lên bản đang dùng.
- Không bao giờ commit file `.jks`, `keystore.properties` hay mật khẩu.
- Kiểm tra chữ ký: `apksigner verify --print-certs readestPM-arm64.apk`, so với APK bản 1.3. SHA-256 chứng chỉ của 1.3 đến 1.4.6: `6071fadd972559b7c83c28191d02f63192df99f22d9f894dc365311ab1041984`.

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
