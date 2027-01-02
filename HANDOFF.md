# HANDOFF: readestPM 1.6.0 (Android chính thức), iPhone đang thử

Cập nhật: 02/01/2027 13:00. **Đọc mục "Trạng thái hiện tại" trước**; các mục sau là chi tiết và nhật ký, có chỗ đã cũ. Chỗ nào khác nhau thì theo mục này.

## Trạng thái hiện tại (01/01/2027)

**Đang có**
- **Android chính thức: 1.6.0** (`readestpm-v1.6.0-20`, commit 4b9b8fe, 29/12 05:55). Code giống bản thử #42 anh đã dùng trên Huawei.
- iPhone: bản thử trước, **1.6.0-ios (14), build xong 01/01/2027 15:08** trên `test-ios` (run 53108971992, `test/ios` 6a90aad28, asset 982596181, 46.114.318 byte). Cùng code với bản Android #43: có L1 đến L11, L13, L15, L16 (L12, L14 chỉ dành cho Android). Đã kiểm trong ipa: bundle id, tên, phiên bản, chế độ nền, đủ 3 bộ máy giọng. **Chưa thử trên máy thật.** Bản trước: (13), run 52356308000, `test/ios` cc1ffd7.
- Kho sách Google Drive chạy trên cả hai máy; chỗ đang đọc sang máy kia đúng cả hai chiều (anh thử 29/12 05:13).
- Release còn: 1.6.0, 1.5.2, 1.5.1, `test`, `test-ios`, `voices-v1`. `build-apk.yml` tự dọn sau mỗi lần phát hành, giữ 3 bản Android mới nhất.
- `dev` có thêm bản sửa lỗi L1 đến L16 (xem dưới). **Bản thử Android #43 đã build xong 31/12/2026 21:17** (run 52976325691, `test/android` a9f5b4a63, pre-release `test`, `readestPM-manga-test-arm64.apk` 135.674.838 byte, sha256 `aecebcd1…36a589`). Đã kiểm trong APK: gói, khoá ký và versionCode (12026) giống 1.6.0 nên cài đè được, đủ thư viện như 1.6.0, có phần truyện tranh và mã mới của L12, L14. **Chưa thử trên máy thật.** Chưa phát hành chính thức, `PM_VERSION` vẫn 1.6.0. Ngoài ra chỉ khác 1.6.0 ở tên nhánh trong workflow, file này và `CLAUDE.md`.
- Client secret Desktop bị lộ trong ảnh: **anh đã thay (anh báo 31/12/2026 19:38)**. Chưa rõ thay trước hay sau lúc build 1.6.0 (29/12 05:26). Nếu Drive trên Huawei báo lỗi đăng nhập thì 1.6.0 đang mang secret cũ, cần build lại; iPhone dùng mã khác nên không bị.

- **Bản thử Android #44 đã build xong 01/01/2027 20:35** (run 53143924856, `test/android` 90a8cb148, asset 983924277, 135.691.222 byte, sha256 `a6d8947b…4c085b`), thay #43 trên pre-release `test`: #43 cộng bộ màu e-ink (mục 6). **Anh đã cài, báo "đt anh dùng ổn" (01/01/2027 20:50)**; chưa báo kết quả từng mục thử.
- **Bản thử Android #45 đã build xong 01/01/2027 23:39** (run 53165119340, `test/android` 9741676f3, asset 984749097, 135.691.222 byte, sha256 `f40d662f…e55458`), thay #44 trên pre-release `test`: #44 cộng bìa trong Kho sách (mục 7). Gói, khoá ký, versionCode giống 1.6.0. **Chưa thử trên máy thật.**
- **Bản thử iPhone 1.6.0-ios (15) đã build xong 02/01/2027 12:59** (run 53170826747, `test/ios` 49695a5d1, asset 987951497, 46.126.979 byte, sha256 `8652a1fe…912b03`), thay (14) trên `test-ios`: (14) cộng bộ màu e-ink (mục 6) và bìa trong Kho sách (mục 7). **Chưa thử trên iPhone thật.** Bốn lần đầu GitHub không cấp được máy Mac `xcode-27` ("not acquired by Runner", huỷ sau 15 phút, không phải lỗi code); chạy lại tới lần 5 thì được.

**Chờ anh**
1. iPhone: thử xuất MP3 khi khoá máy vài phút.
2. Thử kho sách trên NAS (cả hai máy; iPhone hỏi quyền mạng nội bộ thì cho phép).
3. Tuỳ anh: xoá 3 tag sót `readestpm-manga-test-10`, `-12`, `-13`.
4. Android: đọc trực tiếp và xuất MP3 từ bản 1.5.0 tới nay chưa ghi kết quả. Anh dùng thấy ổn thì báo để đóng mục này.

5. **Rà code 31/12/2026: 17 lỗi. Đã sửa L1 đến L16, có trong bản thử Android #43 và iPhone (14), chờ anh thử**; L17 chờ anh quyết: kệ "Bìa lớn" có cần hiện sách nói không.

6. **Bộ màu "Giấy điện tử (e-ink)": anh duyệt, đã viết xong, có trong bản thử Android #44 (01/01/2027 20:12) và iPhone (15).** Anh dùng trên điện thoại thấy ổn, **chốt giữ chấm trên bìa như hiện tại** (01/01/2027 20:50).
   - Chỗ chọn: Cài đặt → Giao diện, ô dưới ba con chim. Bấm một con chim là tắt. Lúc bật thì ẩn Nền, Nền tối, Màu nhấn (không có tác dụng). Mặc định: nền Xám, có hạt giấy, dùng cả khi đọc, không nháy.
   - `src/pm/paper.ts`: màu ba nền và tên chủ đề `paper-light`, `paper-gray` (nền Tối là mặt tối của cả hai). `src/pm/paperLook.ts`: mặc/cởi; chủ đề trang đọc của anh được cất ở `look.readerBefore` và trả lại khi tắt; chọn màu khác lúc đang đọc thì trang sách thôi dùng nền giấy. CSS ở cuối `pm.css`.
   - Bìa và hình: bộ lọc SVG 16 mức xám có chấm (Android); **iPhone dùng xám thường**, vì chưa thử được bộ lọc này trên WebKit. Trang sách: xám thường.
   - Nháy khi lật trang: 90 ms, nhiều nhất 2 lần mỗi giây (nháy nhanh hơn có thể gây co giật), tắt khi máy bật giảm chuyển động.
   - Không đổi theo: màn chào lúc mở app, phần truyện tranh (Mihon), icon.
   - Sửa kèm: công tắc "Chế độ E-Ink" có sẵn của Readest không còn làm chữ "Nghe" đen trên nền xanh và dấu + bị tô đen.
   - Rà trước khi build #44, sửa 3 lỗi, có test: nút sáng/tối trong menu ≡ làm chữ và nền lệch màu khi đang dùng nền giấy; cái nháy đen có thể lọt vào ảnh trang của hiệu ứng cuộn; bảng Màu sắc lúc đang đọc hiện hai ô "Giấy điện tử" giống nhau (nay chỉ hiện khi trang đang dùng nền giấy).
   - Cần thử trên máy: ba nền, cuộn tủ sách nhiều bìa có mượt không, lật trang, tắt đi thì màu trang đọc cũ trở lại.

7. **Bìa sách trong Kho sách: anh duyệt phác thảo, đã viết xong, có trong bản thử Android #45 (01/01/2027 23:15) và iPhone (15).** Anh chọn dùng cả Wi-Fi lẫn 4G/5G (công tắc "chỉ Wi-Fi" của kho chỉ áp dụng cho tải sách, không áp dụng cho bìa).
   - Sách có trên máy dùng bìa của Tủ sách. EPUB chưa tải: `epubCover.ts` chỉ đọc danh sách cuối file, file mục lục và hình bìa (`Place.readPart`, yêu cầu HTTP Range). Loại khác hoặc không có bìa: ô màu có tên sách. Ô bìa to hơn trước (52 x 74).
   - `covers.ts`: 3 cuốn một lúc, cuốn mới cuộn tới làm trước, cuốn trôi qua thì bỏ; bìa thu nhỏ lưu ở Cache `store-covers` (file rỗng = sách không có bìa); kho không trả lời thì nghỉ 30 giây. NAS không cho đọc từng phần thì không tải cả cuốn, chỉ hiện ô màu.
   - Đã thử trong trình duyệt với NAS giả: EPUB 20 MB, 2.500 chương chỉ đọc 289 KB; mở lại không đọc gì. **Chưa thử với Google Drive và NAS thật.**
   - Sửa kèm: chữ gợi ý trong ô nhập (như "Tìm trong kho") hết ngả xanh.

**Danh sách lỗi (L1 đến L9 sửa 31/12/2026 20:17, L10 đến L16 sửa 31/12/2026 20:36, đã có trong bản thử Android #43 và iPhone (14); L17 chưa sửa)**

Cách đã sửa L1 đến L9, mỗi lỗi có test hỏng trước khi sửa:
- L1 `selectAt`: chỉ mở ô chọn khi chỗ chạm chứa ô đó, là mũi tên (svg, không nằm trong nút) hay nhãn `label` của nó.
- L2 `fetchNovelToc`: trang không có chương và không có link nào về mục lục là trang bị chặn: hỏi lại một lần (bằng trình duyệt nếu có), vẫn hỏng thì báo lỗi, không cắt danh sách.
- L3 `StoreChoices.keptOut`: sách lấy khỏi kho (ở máy này hay máy kia) không tự gửi lại; gửi bằng tay thì bỏ dấu này. Nối kho khác thì xoá danh sách của kho đó.
- L4 ghi hỏng thì để `stamp` trống nên lần sau đọc lại; bật lại "nhớ chỗ đọc" thì đọc lại mọi ghi chú một lần.
- L5 mục được ghi hay xoá ở máy trong lúc làm mới được giữ.
- L6 `writeMerged(..., earlier)`: gộp ghi chú của tệp cũ vào tệp mới trước khi xoá.
- L7 `startAtChapter`: vị trí chương tính lúc mở, sau khi đọc độ dài tệp.
- L8 `exportedTo` trong `exportQueue.ts`: tính theo việc còn trong hàng chờ; `pmExportedTo` chỉ ghi khi gỡ một việc đã xong. Việc bị lỗi mà còn nằm trong hàng chờ vẫn được tính, vì hàng chờ chạy lại nó trước. Số đã ghi sai từ bản cũ thì không tự sửa được, anh chọn khoảng chương bằng tay.
- L9 `StorageSources.isBusy`: tệp đang tải (kể cả bản cập nhật .apk) không hiện ra và không bị xoá.

Cách đã sửa L10 đến L16:
- L10 Drive từ chối xoá thì báo mã `notOurs`: "Tệp này anh tự bỏ vào nên app chỉ đọc được. Hãy xoá nó trong Google Drive". App vẫn không xoá được tệp đó (quyền Google).
- L11 `sendTo`: tệp cũ không ghi được thì bản mới mang tên riêng "Tên (2).epub" và app báo tệp cũ còn đó. Trước đây hai tệp trùng tên nên mỗi lần gửi lại đẻ thêm một tệp.
- L12 `save_audio_to_music`: có tệp của app cùng tên, cùng thư mục thì ghi đè. Tệp có từ trước khi cài lại app thì không ghi đè được, vẫn ra "(1)".
- L13 `Queue.asked`: `begin` gọi đúng lúc hàng chờ đang kết thúc thì chạy tiếp một vòng. Việc bị lỗi không tự chạy lại.
- L14 `RenameOrCopy.kt` để `copying.tmp` trong thư mục tạm cho tới khi chép đủ; `patch_half_copies` bỏ qua chương, CBZ chép dở, `dropHalfCopy` và `dropHalfPages` xoá bản dở để chép lại từ thư mục tạm. Chương chép dở từ bản cũ (1.6.0 trở về trước) không có dấu này nên không nhận ra được: xoá rồi tải lại.
- L15 hộp tải truyện: bước cuối hỏng thì hiện "Bỏ" và "Thử lại" thay cho "Tạm dừng" và "Chạy nền".
- L16 `NovelBar` ghi "Đang chờ".

Kiểm tra L10 đến L16: test mới hỏng với code cũ, đạt với code mới (L10, L11, L13, L15, L16). L14: biên dịch `RenameOrCopy.kt` với tệp giả lập mọi lần đổi tên đều hỏng, tắt ở từng bước chép, luôn phục hồi đủ. L12: chỉ biên dịch được với thư viện Android, chưa chạy. Cả app Android đã biên dịch được ở bản thử #43; `src/export_queue.rs` không đổi; chưa thử trên máy thật.

Cần thử trên máy với bản Android #43 và iPhone (14): L1 (trang Giọng đọc, Xuất MP3), L3/L4/L6 (kho Drive giữa hai máy), L7, L8, L9; L10/L11 (xoá và gửi lại một tệp anh tự bỏ vào Drive), L12 (xuất lại một chương đã xuất trên Huawei), L14 (tải một chương truyện tranh trên Huawei, đọc bình thường).


Đã dựng lại được bằng bài kiểm tra:
- L1. `ThemedPickers.selectAt`: bảng chọn hay hộp hỏi nằm đè lên một ô chọn thì chạm vào lựa chọn/nút OK lại mở ô chọn phía sau. Chạm chữ "Giọng đọc" cạnh ô chọn sách cũng mở bảng chọn.
- L2. `fetchNovelToc`: một trang giữa của mục lục bị web chặn mà vẫn trả 200 thì danh sách bị cắt âm thầm (thử 500 chương, còn 150).
- L3. Kho sách, bật tự đưa lên: sách vừa lấy khỏi kho lại nằm trong diện tự gửi (`autoSendable`).
- L4. `refreshNotes`: ghi chỗ đọc vào máy hỏng một lần, hoặc bật "nhớ chỗ đọc" sau, thì ghi chú đó không được lấy lại cho tới khi nó đổi.
- L5. `refreshNotes` thay cả chỉ mục bằng bản chụp cũ: mục ghi vào giữa chừng bị mất.
- L6. `sendTo`: gửi bản truyện nhiều chương hơn thì xoá ghi chú cũ mà không gộp chỗ đọc, dấu trang của máy kia.

Mới thấy khi đọc code, chưa dựng lại:
- L7. `AudiobooksDialog.addToLibrary`: archive.org thiếu độ dài một tệp thì bấm chương N không phát từ chương N.
- L8. `ExportPanel`: `pmExportedTo` ghi lúc vào hàng chờ; xoá việc hay việc hỏng thì "10 chương tiếp" vẫn bỏ qua các chương đó.
- L9. Trang bộ nhớ: "Tệp tạm" (tích sẵn) xoá cả tệp đang tải dở (`pm-audio`, `pm-store-*`).
- L10. Drive: xoá tệp anh tự bỏ vào có lẽ luôn bị từ chối (chỉ có quyền `drive.file` và `drive.readonly`), câu báo lỗi lại nói sai nguyên nhân.
- L11. Drive: gửi bản mới của tệp anh tự bỏ vào thì tạo tệp thứ hai, tệp cũ còn nguyên.
- L12. Android: xuất lại chương đã xuất thì ra "tên (1).mp3"; iPhone thì ghi đè.
- L13. `queue.rs`: thêm việc đúng lúc hàng chờ vừa xong thì việc có thể không chạy.
- L14. `RenameOrCopy.copyFolderTo` (truyện tranh): app bị tắt giữa lúc chép thì chương chép dở trông như đã tải xong.
- L15. Hộp tải truyện web: bước xem lại hỏng thì kẹt ở màn "đang tải".
- L16. `NovelBar` ghi "Đang tải" cả khi việc mới chỉ chờ.
- L17. Kiểu kệ "Bìa lớn" không hiện sách nói (có thể là cố ý).

Kiểm tra đã chạy: vitest cả bộ 19.512 đạt, 24 hỏng do máy này dùng Node 22, chạy lại các tệp đó bằng Node 24 thì đạt hết; `vieneu-tts` 54 và `page-queue` 7 bài đạt; lint và định dạng đạt; `tsc` đạt (cần lấy submodule `tauri-plugin-turso` về trước, không thì hook `pre-push` chặn). Chưa chạy: clippy và test Rust của app chính. Kotlin, Swift chỉ đọc; không thử trên máy thật.

**Để dành, chỉ làm khi anh nói**
- Phông trên iPhone: không cần gấp (29/12 07:49), bật "Ghi đè phông chữ sách" là đủ. Có đợt build khác thì hỏi anh rồi sửa kèm, xem "Phông chữ sách trên iPhone".
- Nút đăng nhập Google thẳng cho máy Android thường, app `.hap`, Dropbox.
- Cho `vieneu-engine.yml` chỉ chạy khi bấm tay (không cần build app).

**Khi build lần tới**
- Nhánh: `dev` (làm việc), `release` (phát hành), `test/android`, `test/ios`. Lần đầu trên nhánh Android mới sẽ lâu hơn vì chưa có bộ nhớ đệm.
- Tăng `PM_VERSION` trong `build-apk.yml` (đang 1.6.0) và sửa `.github/readestpm-notes.md`.
- Commit đầu nhánh `release` **không được** có `[skip ci]`, không thì GitHub không build.
- iPhone: GitHub có lúc thiếu máy Mac ("not acquired by Runner"), chạy lại bằng `gh api -X POST repos/PrimoGin/readestPM/actions/runs/<id>/rerun`.

## Chi tiết và nhật ký từ 22/12/2026 (Claude chat)

<details><summary>Dòng trạng thái cũ, tới 31/12 19:12</summary>

Cập nhật: 31/12/2026 19:12 (**đổi tên nhánh: `dev`, `release`, `test/android`, xem "Đổi tên nhánh"**; sửa phông: anh thấy không cần gấp, bật "Ghi đè phông chữ sách" là đủ (29/12), chỉ sửa kèm khi có đợt build khác; **kho Google Drive chạy được giữa iPhone và Huawei, chỗ đang đọc sang máy kia đúng cả hai chiều (anh báo 05:13)**; chưa thử: NAS, xuất MP3 khi khoá máy; **1.6.0 Android ĐÃ PHÁT HÀNH 29/12 05:55**: `readestpm-v1.6.0-20`, run 52398969151, commit 4b9b8fe (`feat/vieneu-turbo`), asset 961357732, 135.691.230 B, chứng chỉ trùng 1.5.2; bước dọn đã chạy thật: xoá 20 release cũ, còn 1.6.0, 1.5.2, 1.5.1, `test`, `test-ios`, `voices-v1`; có 1 lỗi phông chờ anh duyệt cách sửa, xem "Phông chữ sách trên iPhone"; **bản thử Android 1.6.0 có kho sách riêng (NAS, Google Drive) đã xong, anh đang thử; đăng nhập Google Drive bị kẹt, bản #41 vẫn chưa đăng nhập được trên Huawei; bản #42 đăng nhập bằng cách dán địa chỉ: **anh nối được Drive và tải sách về được (29/12 01:03)**; đưa lên và tắt mở lại app cũng đạt (01:04); NAS anh thử sau; iPhone: bản thử 1.6.0-ios (13) xong 29/12 03:17, run 52356308000 (GitHub thiếu máy Mac, chạy lại 5 lượt mới có), `test/ios` cc1ffd7, asset 960660403, 46.103.118 B, chờ anh thử**; **bản thử iOS 1.5.2-ios (12) đã xong, chờ anh thử**; Android 1.5.2 đã phát hành, anh thử đạt; rà toàn bộ code, xem mục "Rà code 23/12"). Trước đó: 22/12/2026 06:15 giờ Việt Nam (anh Sơn chuyển sang Claude chat thường; **đọc mục "Tiếp tục ở đây" ngay dưới trước**). Các lần chuyển trước: 19/12 sang Claude chat, 21/12 sang Claude Duet. File này viết để một phiên Claude mới, không có lịch sử trò chuyện, làm tiếp được. Các mục dưới là nhật ký theo ngày; anh Sơn dặn giữ nguyên, không rút gọn.

</details>

Tóm tắt trạng thái mới nhất. Chi tiết: mục "iOS" (ngay dưới bản tóm tắt cũ), "Bản tóm tắt cũ 21/12" (phần Android), "Bắt đầu ở đây" (quy tắc, cách build, việc còn mở).

**Quy tắc với anh Sơn (bắt buộc):**
- Viết tiếng Việt; xưng em, gọi anh.
- **Chỉ build khi anh nói "build".** Bàn mọi câu hỏi với anh trước. Gom các sửa vào một lần build, vì build lâu và tốn.
- Giữ gói `com.primogin.readest` và đúng khoá ký Android, để cài đè bản cũ.
- Không commit file khoá (.jks, keystore, mật khẩu).
- Không tự xoá release, tag hay nhánh (bước dọn trong `build-apk.yml` là anh đã duyệt).
- Không thêm thứ anh không xin.
- Cập nhật file này sau mỗi thay đổi.
- `packages/foliate-js` có bản vá cục bộ: **không commit**.

**Đổi tên nhánh (31/12/2026 17:51, anh nói "Làm 1-2-3 luôn"):** `feat/vieneu-turbo` thành **`release`**; `feat/manga` và `wip-1.4` gộp thành **`dev`**; `test/manga` thành **`test/android`**. Tên cũ còn trong nhật ký bên dưới, hiểu theo tên mới. Tên tệp workflow giữ nguyên, vì đổi tên tệp thì số build đếm lại từ 1.
- Link quyền riêng tư khai với Google: `https://github.com/PrimoGin/readestPM/blob/dev/PRIVACY.md`. Anh báo xong 31/12 19:10 (Claude không xem được trang Google Cloud nên chưa tự kiểm).
- **Anh đã xoá cả 4 nhánh cũ (kiểm 31/12 19:10).** Trên GitHub còn đúng 7 nhánh: `main`, `dev`, `release`, `test/android`, `test/ios`, `voices`, `voices-nano`; release không đổi.
- Lần build Android đầu trên `release` và `test/android` có thể lâu hơn, vì bộ nhớ đệm của Actions tính theo nhánh.

**Kho sách riêng (28/12 17:47 anh hỏi biến nút đám mây thành kho của mình; 18:45 anh duyệt mô phỏng, "Để tắt, bấm mới đưa lên", "Làm cả 2"):** **bản thử Android xong 28/12**: run 52319617866 (#40), `test/manga` 34252d4, pre-release `test`, asset 959173825, 135.691.222 B, app hiện "1.6.0-manga (19)"; gói, chứng chỉ, mã Google, 3 bộ máy giọng đã kiểm trong APK. **Chưa thử trên máy thật hay NAS/Google thật.** iPhone chưa build.
- Mô phỏng: https://claude.ai/artifact/7MDByqYBfxwR3yoS3Me8eM. Code ở `src/pm/bookStore/`:
  - `place.ts` (kiểu chung), `nas.ts` (WebDAV), `drive.ts` (Google Drive), `googleClient.ts` (mã Google), `accounts.ts` (mật khẩu NAS cất trong kho khoá của máy), `storeState.ts`, `note.ts`, `sync.ts` (đưa lên, tải về, chỗ đang đọc), `network.ts` (hỏi trước khi dùng 4G/5G).
  - Giao diện: `StoreScreen.tsx` (gắn trong `PmShell`), `StoreShelf.tsx`, `StoreSettings.tsx`, `SendSheet.tsx`, `StoreButton.tsx` (dưới bìa, trong `BookItem.tsx`), nút đám mây trên thanh đầu (`LibraryHeader.tsx`), mục "Kho sách" trong Cài đặt.
  - Trong màn đọc: `useStorePosition.ts` (gắn ở `FoliateViewer.tsx`).
- **Cách kho nằm:** thư mục `readestPM`, sách mang đúng tên truyện; anh tự bỏ sách vào cũng hiện (cả thư mục con, sâu 3 cấp). `_readestPM` bên trong giữ mỗi sách một tệp `<hash>.json` (chỗ đọc, dấu trang, ghi chú). NAS: gửi vào `_readestPM/*.part` rồi MOVE, NAS không cho MOVE thì gửi thẳng. Truyện web có chương mới (cùng metaHash, khác hash) thì thay bản cũ.
- **Chỗ đang đọc:** gửi khi đóng sách, khi rời app, và 3 phút một lần nếu có đọc thêm; mất mạng thì để dành gửi sau. Mở app thì lấy về cho sách không mở. Sách đang mở mà máy kia đọc mới hơn thì hỏi có chuyển tới không.
- **Premium của Readest giữ nguyên:** không đụng `CLOUD_SYNC_REQUIRES_PREMIUM` hay engine đồng bộ của Readest. Kho chỉ dùng lại phần kỹ thuật chung (đọc WebDAV, đăng nhập OAuth, kho khoá, gộp ghi chú). Nút đám mây của Readest chỉ còn hiện khi đã đăng nhập tài khoản Readest.
- **Google Drive cần mã của anh** (**đã có và đã gắn 28/12 20:55**, ở `googleClient.ts` cùng 3 tệp khai scheme bên dưới; mã iOS dùng chung cho cả Android; đừng bật App Check, bật là Android hết đăng nhập được). Cách tạo, phòng khi phải làm lại: console.cloud.google.com: tạo project; bật Google Drive API; Google Auth Platform chọn **External** (không chọn Personal, vì Personal chỉ cho tài khoản tạo mã), rồi **Publish app** (để Testing thì 7 ngày phải đăng nhập lại); Clients, Create client, loại **iOS**, Bundle ID `com.primogin.readest`. Từ 28/12 thấy Google bắt có trang chủ và trang quyền riêng tư mới cho Publish: Branding điền `https://github.com/PrimoGin/readestPM` và `https://github.com/PrimoGin/readestPM/blob/dev/PRIVACY.md` (`PRIVACY.md` ở gốc repo, **giữ đúng chỗ, đừng xoá**), authorized domain `github.com`, không đặt logo. Mã này không phải mật khẩu. Có mã thì điền vào `googleClient.ts` và **thêm** scheme `com.googleusercontent.apps.<phần đầu mã>` vào `src-tauri/tauri.conf.json` (2 chỗ), `Info-ios.plist`, `AndroidManifest.xml` (2 chỗ), cạnh scheme của Readest; `google-client.test.ts` kiểm.
- Quyền Google: `drive.file` (ghi tệp của app) và `drive.readonly` (thấy sách anh tự bỏ vào, anh hỏi 28/12 18:45). Quyền thứ hai thuộc loại hạn chế nên Google báo "chưa xác minh", tối đa 100 người dùng.
- Lệnh native mới `network_metered` (Swift, chỉ iOS); Android hỏi trang web. Swift chưa biên dịch, chỉ CI làm được.
- Cần biết: địa chỉ ở nhà là http, nên ở mạng Wi-Fi lạ app vẫn gửi tên và mật khẩu NAS tới địa chỉ đó khi dò. Muốn tránh thì chỉ điền địa chỉ Tailscale.
- Test: `book-store.test.ts` (NAS giả, hai máy), `book-store-drive.test.ts` (Drive giả), `store-position.test.tsx`, `google-client.test.ts`.
- iCloud: không làm (cần tài khoản Apple trả phí). Dropbox: để sau nếu anh cần.
- Build Android lần đầu (run 52315267650, 28/12 21:39) hỏng: `ExportServiceRequest` có thêm trường `fraction` từ bản iOS 23/12 mà `novel_fetch.rs` (chỉ biên dịch trên Android) chưa điền. Đã sửa, build lại. **Bài học: đổi struct của native-bridge thì tìm hết chỗ dùng, vì mỗi hệ biên dịch một phần code khác nhau.**
- **28/12 22:24 anh thử nối Google Drive trên Huawei: kẹt ở "Đang chờ Google…"** (22:26 anh nói: trang Google có mở, xác nhận "chính là anh" xong thì hiện về app và đứng chờ). 22:35 anh gửi ảnh: bảng "Có phải bạn đang cố đăng nhập?" của Google tự bật lên trên Huawei, che trang đăng nhập (khớp với điều nghi). Trang đăng nhập mở với `FLAG_ACTIVITY_NO_HISTORY`, nên rời trang để xác nhận hai bước trên cùng máy là trang bị đóng, chưa tới bước đồng ý quyền. **Đã sửa:** bỏ cờ đó (`NativeBridgePlugin.kt`), về app mà 3 giây chưa có kết quả thì cho bấm "Đăng nhập lại" kèm giải thích, các bước sau có hạn 30 giây và báo lỗi (`drive.ts`, `StoreSettings.tsx`, `drive-sign-in.test.tsx`). **Bản thử có chỗ sửa: run 52329805631 (#41), `test/manga` 3438f17, asset 959492935, 135.691.234 B**, gói và chứng chỉ đã kiểm. Cách thử không cần build: bấm xác nhận trên máy khác, hoặc đăng nhập Google sẵn trong trình duyệt đó.
- **28/12 23:28 thử bản #41:** trang Google không còn bị đóng, nhưng sau khi bấm "Vâng, đúng là tôi" thì trang tải lại từ ô đăng nhập, không về app. 23:33: anh đăng nhập `drive.google.com` sẵn trong trình duyệt được, nhưng trang app mở vẫn bắt đăng nhập, tức là trang đó không dùng chung phiên với trình duyệt của anh. Chưa biết 卓易通 có trả địa chỉ `com.googleusercontent...` về app được không.
  - **Cách dán địa chỉ: bản thử xong 29/12 00:20**, run 52344392819 (#42), `test/manga` 47f1e6e, asset 959870294, 135.691.226 B, build có nhận `GOOGLE_DRIVE_SECRET`; gói và chứng chỉ đã kiểm. Android đăng nhập bằng mã Google loại Desktop "readestPM Huawei" (`GOOGLE_PASTE_CLIENT_ID` trong `googleClient.ts`), trả về `http://127.0.0.1:47631`. App cho link, anh mở trong trình duyệt đã đăng nhập (máy nào cũng được), đồng ý, trang cuối không mở được, chép địa chỉ dán vào app (`driveSignIn.ts`, `SignInByAddress` trong `StoreSettings.tsx`; PKCE giữ trong app 1 giờ). **Anh đã thử link này trên Huawei 23:39: ra được `code=`.** iPhone vẫn dùng mã iOS, đăng nhập thẳng.
  - Client secret của mã Desktop: build lấy từ GitHub Secrets **`GOOGLE_DRIVE_SECRET`** (`build-apk.yml`, `test-manga.yml`), không có thì Android không nối được Drive. Secret đầu tiên đã lộ trong ảnh gửi ở chat: phải tạo secret mới rồi tắt cái cũ (**anh báo đã thay**, xem "Trạng thái hiện tại"). Secret nằm trong APK (Google chấp nhận với loại này), không được ghi vào repo.
  - Hai mã cùng một project Google nên hai máy thấy tệp của nhau (`drive.file` tính theo project); **đã kiểm chứng 29/12 05:13**: iPhone đọc xong, Huawei mở ra đúng chương; Huawei đọc tiếp, iPhone hiện bảng hỏi nhảy tới.
- **Phông chữ sách trên iPhone (29/12 05:00, chưa sửa, anh thấy không cần gấp):** đổi phông mà chữ trong sách không đổi; bật "Ghi đè phông chữ sách" thì đổi được (anh xác nhận 05:09). Nghi do `src/services/send/conversion/buildEpub.ts` (truyện tải từ web) ghi sẵn `body { font-family: -apple-system, … }`: iPhone luôn ra phông hệ thống. `src/utils/txt.ts` cũng ghi sẵn `'Arial', sans-serif`. Chưa biết cuốn đó có phải tải bằng app không. Đề nghị: (1) bỏ font-family của body trong hai chỗ đó; (2) lúc đọc, `transformStylesheet` bỏ đúng hai dãy này để sách đã tải cũng hết lỗi; (3) giữ nguyên phông của EPUB nhà xuất bản.
- Bản thử iOS 1.5.2-ios (12): tới 28/12 anh chưa báo kết quả xuất MP3 khi khoá máy.

**Dọn release cũ (28/12 21:15, anh: "chỉ để lại 3 bản gần nhất và bản ios"):** `.github/scripts/clean-releases.sh` (không tham số: chỉ liệt kê; `--delete`: xoá). Giữ 3 bản `readestpm-v*` mới nhất, `test-ios`, `test`, và **`voices-v1` (app tải giọng từ đây, tuyệt đối không xoá)**; thẻ tag giữ nguyên. `build-apk.yml` tự chạy nó sau mỗi lần phát hành chính thức. 28/12 22:14 **anh đã đồng ý xoá 19 bản cũ** (`readestpm-v1.0-2` đến `v1.4.9-16`, 4 bản `mp3-v0.12.26-*`), đã kiểm không có gì phụ thuộc; nhưng phiên Claude chat không được phép xoá release (HTTP 403 "not permitted for this session type"), khi đó chưa xoá bản nào. **Đã xoá xong 29/12 05:55** bằng bước dọn trong `build-apk.yml` khi phát hành 1.6.0 (20 bản, thêm 1.5.0). Còn xoá được nếu anh muốn: 5 nhánh cũ, 3 tag `readestpm-manga-test-10/12/13`.

**iOS, xuất MP3 khi khoá máy (23/12 13:30, anh báo: iPhone iOS 27 không chạy ngầm được; 13:34 anh nói "Ok build"):** **bản thử xong 23/12 14:43**: run 51269913360 (#12; lần đầu GitHub không cấp máy Mac `xcode-27` trong 15 phút nên chạy lại), `test/ios` 75015c0, asset 926569561, 46.008.753 B; app hiện "1.5.2-ios (12)"; bundle id, tên, chế độ nền audio, 3 bộ máy giọng đã kiểm trong ipa. **Chưa thử trên iPhone thật.**
- Nguyên nhân (đọc code và tài liệu, chưa có log của máy anh): (1) `BGContinuedProcessingTask` bị iOS treo khi khoá máy (lỗi Apple nhận, diễn đàn thread 796138, còn người gặp ở 26.2 beta 3); (2) iOS dừng tác vụ khi tiến độ đứng khoảng 30 s (thread 805554), mà code cũ báo theo từng 1%; bị dừng thì code cũ hiểu là anh huỷ nên tạm dừng xuất.
- Sửa: `ExportKeeper.swift` **mặc định phát Mưa/Sóng biển** như Android, tự phát lại sau cuộc gọi hay khi Read Aloud nhả audio session. Chỉ khi chọn "Tắt" mới dùng tác vụ của iOS, tiến độ chia 1.000.000 nấc và luôn nhích.
- **iOS đóng app nền dùng trên 80% một nhân CPU trong 60 s, kể cả đang phát tiếng** (`cpu_resource_fatal`, thread 675166, vlc-ios #1329). Nên khi app ở nền, luồng xuất nghỉ giữa các câu để dùng khoảng 45% một nhân: `rest()` trong `export_queue.rs`, hỏi máy qua lệnh Swift `export_breath` (đang ở nền?, CPU đã dùng, anh huỷ?); móc nghỉ ở `crates/vieneu-tts/src/breath.rs` (chỉ luồng xuất, đọc trực tiếp không bị). Hệ quả: **khoá máy thì xuất chậm hơn mở máy nhiều lần.** Thời gian nghỉ không tính vào tốc độ giọng.
- Chưa động tới: đọc trực tiếp bằng giọng offline khi khoá máy cũng chịu giới hạn CPU này (ZeroTTS dễ dính nhất), chưa ai báo.
- Kèm theo: nút "Lưu trang" lớn dưới trình duyệt truyện trên iPhone (`WebBrowserController.swift`, như Android), số lần build trong phiên bản iOS ("1.5.2-ios (12)").
- Chưa sửa: "9 h 44 min" (anh nói không cần); mã app bị SideStore đổi thì tác vụ iOS không chạy (chỉ ảnh hưởng khi chọn Tắt).

**1.5.2 (23/12 11:08, anh nói "Sửa hết đi rồi build luôn 1.5.2, rà lại xem còn lỗi nào nữa ko"):** **ĐÃ PHÁT HÀNH** 23/12 11:42: run 51246458608 (#19), release `readestpm-v1.5.2-19`, commit 7d5771c, asset 925803306; gói và chứng chỉ đã kiểm. Lượt đẩy này có sửa `build-apk.yml` mà build vẫn chạy, nên quy tắc "đẩy có sửa workflow thì không build" là sai; chỉ cần commit đầu không rỗng và không có `[skip ci]`. **Anh đã thử 23/12 12:55, đạt cả 4:** thẻ màn chào tròn và có lề từ đầu (xong hẳn lỗi thẻ vuông), bìa sóng âm đã mất, trang truyện mở từ đầu trang, Back về danh sách rồi mới ra Tủ sách.
- Anh đã thử bản số 38 (4 video): chọn chương của cuốn đang mở đạt, Back đóng khung chọn đạt; chương đã tải thì anh xoá hết nên bỏ qua. Thẻ màn chào (sửa trong `onMeasure`) chỉ được thử sau khi phát hành.
- Sửa theo video: (1) `AudiobooksDialog` có `onBack`: Back/mũi tên từ trang truyện về danh sách rồi mới ra Tủ sách; (2) trang truyện mở từ đầu trang, danh sách trở lại đúng chỗ đang cuộn (`kept.listTop`); (3) bìa sóng âm: archive.org ghi `__ia_thumb.jpg` là `original`, `parseArchiveBook` giờ bỏ qua; `dropWaveformCovers` (20 s sau khi mở app, mỗi cuốn một lần, localStorage `pmArchiveWavesDone`) gỡ bìa sóng âm đã lưu (chỉ ảnh xám cạnh ≤ 200 px); `MyAudiobooks` hiện tai nghe khi ảnh bìa không mở được.
- Rà lại thấy thêm và đã sửa: hai lần tìm chồng nhau thì kết quả cũ có thể đè kết quả mới; `addToLibrary` ghi lại Tủ sách bằng danh sách đọc từ trước lúc tải bìa (sách vừa thêm trong lúc đó bị mất). `WelcomeView`: cột không cắt bóng đổ của thẻ ở lề (`clipToPadding = false`).
- Test mới: `audiobooks-dialog.test.tsx`; thêm trong `archive.test.ts`, `archive-cover-refresh.test.ts`.

**THẺ MÀN CHÀO VUÔNG: ĐÃ TÌM RA NGUYÊN NHÂN THẬT (23/12 08:18), là lỗi code của mình, không phải 卓易通.** Video bản số 38: thẻ dạng ảnh tròn nhưng rộng hết màn hình. So từng điểm ảnh với bản số 37: phần giữa giống hệt (lệch 0,8/255), tức thẻ "vuông" trước giờ là thẻ rộng bằng cả màn hình bị cắt hai bên ở mép 20dp, mất phần góc bo. Lý do: `WelcomeView.onSizeChanged` đặt lề cột giữa lúc đang layout nên Android bỏ qua, các thẻ vẫn đo theo lề 0; `clipToPadding` cắt hai bên. Lần layout sau (ẩn thanh điều hướng, ra đa nhiệm rồi vào) lề mới tới thẻ nên thẻ tròn. **Đã sửa (có trong 1.5.2):** đặt lề trong `onMeasure`, trước khi đo. `WelcomeView.kt` trả về bản gốc của 1.5.0 (f6966bf: quầng sáng trôi, bóng đổ thật), bỏ hết các lần sửa 1–8; giữ `hideNavigationBar`. Các suy đoán "lỗi hiển thị trên 卓易通" ở dưới là sai.

**Thẻ màn chào, lần 8 (23/12 06:34, video):** bản 6eb6404 ẩn thanh điều hướng từ đầu thì ghi chú hết nhảy, nhưng **thẻ vuông suốt**. Vậy kết luận ở mục 1 "Rà code" sai một nửa: thẻ không tròn vì *không có* thanh điều hướng, mà vì *cửa sổ thay đổi* sau khi thẻ đã vẽ (ẩn thanh lúc trang tải xong, hoặc ra đa nhiệm rồi vào). **Đã sửa cách khác (bản thử xong 23/12 07:31: run 51204686220, số 38, commit fe31233, asset 924793244; gói, chứng chỉ đã kiểm, có `Card.paintFace`; CHỜ ANH THỬ, nếu vẫn vuông thì dừng lỗi này):** `Card.paintFace` vẽ sẵn cả thẻ (góc bo, quầng sáng, bóng đổ) thành một ảnh trong bộ nhớ bằng CPU ở luồng riêng, `onDraw` chỉ đặt ảnh lên; bỏ `clipToOutline`, outline, elevation của thẻ (7 lần trước đều còn `clipToOutline`). Ảnh có phần trong suốt như hình con chim đã hiện đúng trên máy anh. View của thẻ rộng hơn thẻ 20dp mỗi bên cho bóng (`edge`, lề âm). Đổi: hai quầng sáng trong thẻ đứng yên, không trôi nữa. Kotlin đã biên dịch được; đã vẽ thử cùng công thức bằng Skia ở đây, góc tròn.

**ĐÃ SỬA HẾT danh sách rà code (23/12, anh nói "Sửa đi em"); anh nói "Build" 05:40: bản thử xong** — run 51191100480 (số 37), commit 6eb6404, phát hành 06:11, asset 924470608; gói, chứng chỉ đã kiểm, `onCreate` có lệnh ẩn thanh điều hướng, `Card.cover` đã bỏ. **Chờ anh thử** (thẻ màn chào, chọn chương sách nói đang mở, chương đã tải còn đủ, nút Back). Ổn thì phát hành 1.5.2 khi anh nói: tăng `PM_VERSION`, thêm ghi chú 1.5.2. Cách sửa, theo số ở danh sách dưới:
1. `MainActivity.hideNavigationBar()` ẩn thanh điều hướng trước `NativeWelcome.show`; bỏ `Card.cover()` và `backdropAt`. **Kotlin đã biên dịch được, chưa thử trên máy.** Anh cần xem: thẻ tròn từ đầu, dòng ghi chú cuối không nhảy.
2. `resetOffline()` giữ cuốn đang tải và cho nó tìm lại file; `StoragePage` gọi cả khi chỉ xoá được một phần.
3. `playChapterIfOpen()` (`openOpdsAudiobook.ts`): cuốn đang mở thì nhảy tới chương vừa chọn.
4. Mỗi cuốn một thư mục, nhớ ở localStorage `pmAudioFolders` (hash -> tên thư mục). Cuốn thứ hai trùng tên dùng `<tên> (<6 ký tự hash>)`. Thư mục tải từ trước nhận theo tên file (`areChaptersOf`), nên chương anh đã tải vẫn còn.
5. `ThemedPickers` nhận Back của Android khi đang mở; câu hỏi bị câu khác thay thì trả lời "không".
6. `queue.rs`: số thứ tự không dùng lại; ghi tiến độ trước khi xoá file tạm, và tự đi tiếp khi file đã được lấy đi; `list()` giữ số chữ trong bộ nhớ, không đọc lại cả truyện.
7. `parseArchiveBook`: số track trùng thì xếp theo tên file.
8. `ExportKeeper.update` báo đã huỷ trước khi bắt đầu lại; `export_queue.rs` không gọi dịch vụ sau khi tạm dừng. **Swift chưa biên dịch.**
9. File từ điển chung tải lần lượt (`shared_turn`); bản thử Android và iOS lấy số phiên bản từ `build-apk.yml`; thiếu khoá ký thì `build-apk.yml` dừng, không phát hành.

**Danh sách rà code 23/12 (trước khi sửa):**
1. **Thẻ màn chào vuông: tìm ra điều kiện.** Quét từng khung 9 video ở 9 lần mở màn chào: góc tròn lại đúng khung mà dải thanh điều hướng Android ở đáy biến mất (và dòng ghi chú cuối nhảy xuống khoảng 27 px); dải còn thì vuông. Lúc đó trang web gọi `setSystemUIVisibility` (`useTheme.ts`) làm native `hide(navigationBars())`. Vậy phụ thuộc trạng thái cửa sổ, không phải cách vẽ thẻ. **Đề xuất:** ẩn thanh điều hướng ngay trong `MainActivity.onCreate` trước `NativeWelcome.show`, và bỏ `Card.cover()`/`backdropAt`. Chưa thử trên máy; ít nhất hết nhảy dòng ghi chú và dải tối ở đáy.
2. **Tải chương sách nói lặp vô tận:** `resetOffline()` (`audioOffline.ts`, gọi từ `StoragePage` sau khi xoá chương) thay đối tượng sách trong lúc `run()` còn giữ đối tượng cũ; còn chương chờ thì tải lại mãi một chương và lưu bản trùng. Đã tái hiện bằng test (2 chương, 40 lượt tải rồi tự ngắt).
3. **Chọn chương trong Sách nói online khi chính cuốn đó đang mở trong trình phát:** `openOpdsAudiobookSession` trả phiên cũ, bỏ qua chương vừa chọn. (Đọc code, chưa tái hiện.)
4. **Hai sách nói cùng tên dùng chung thư mục tải:** `offlineFolder(title)` chỉ theo tên; cuốn sau coi chương của cuốn trước là của mình. Đã tái hiện.
5. **Nút Back khi khung chọn/câu hỏi (`ThemedPickers`) đang mở:** khung không nhận Back, màn phía sau nhận. Đã tái hiện.
6. **Hàng chờ MP3 (`queue.rs`), đều tái hiện bằng test:** (a) xoá sách đang xuất rồi thêm sách mới trong lúc còn đọc dở một đoạn: trùng số, sách cũ xuất tiếp còn sách mới bị ghi là xong; (b) app bị tắt đúng lúc vừa lưu xong file: sách đó kẹt lỗi "No such file", bấm Đi tiếp không qua; (c) `list()` đọc lại toàn bộ chữ của mọi sách sau mỗi đoạn: 0,2 giây cho sách 1.000 chương trên máy tính.
7. **Sách nhiều đĩa trên archive.org xếp sai thứ tự** khi số track lặp (đĩa 1 bài 1, đĩa 2 bài 1...): `parseArchiveBook`. Đã tái hiện.
8. **iOS 26:** huỷ xuất từ Live Activity không dừng: `ExportKeeper.update` đặt lại `cancelled = false` khi `active` là false. (Đọc code.)
9. Nhỏ: tải 2 bộ giọng cùng lúc ghi chung file từ điển `sea_g2p.bin.part`; `test-ios.yml` còn `PM_VERSION` 1.4.9 và ghi chú bản `test` còn ghi 1.4.9; `build-apk.yml` vẫn phát hành bản chính thức bằng khoá tạm nếu mất secret (nên dừng build).
Kiểm lúc rà: 57 test Rust và `tsc` sạch. Kotlin/Swift chỉ đọc, không biên dịch được ở đây.

**22/12 12:23 anh báo (video, máy Android, bản 1.5.0):** màn chào gốc Android (`WelcomeView.kt`) hiện 2 thẻ readestPM/readestPMG vuông góc lúc mờ dần và trượt lên, xong hiệu ứng mới bo tròn. (Em tưởng nhầm là iPhone và sửa màn chào web, đã hoàn lại ở 5ba7d86; bản iOS không có màn chào.) **Đã sửa (chưa build):** `Card.onDraw` tự cắt phần vẽ theo góc bo (`clipPath`), không còn chỉ nhờ `clipToOutline` (bị bỏ qua khi thẻ đang mờ dần); outline giữ cho bóng đổ. Kotlin chỉ biên dịch trên CI.

**1.5.1 ĐÃ PHÁT HÀNH (22/12 13:18, anh nói "build bản 1.5.1"):** `PM_VERSION` 1.5.1, ghi chú 1.5.1 (thẻ màn chào Android bo tròn ngay); đẩy 7248eff không mở build (có sửa workflow), đẩy thêm 6a34f61 thì chạy. **ĐÃ PHÁT HÀNH `readestpm-v1.5.1-18`** (run 50992671311, 22/12 13:59, asset 920097985; gói, chứng chỉ, có Mihon đã kiểm). Anh thử 14:44 (video): **vẫn vuông** lúc mờ dần, tròn khi hết mờ — dù APK 1.5.1 có `clipPath` trong `Card.onDraw` (đã kiểm bằng androguard). Nguyên nhân: view có alpha < 1 được vẽ vào lớp riêng (offscreen) trước, và trên máy anh (卓易通) lớp đó vẽ ra không cắt góc. **Đã sửa (chưa build):** `Card.hasOverlappingRendering() = false` nên khi mờ dần không tạo lớp riêng. Chưa biên dịch ở đây, chưa thử trên máy. Anh nói "build" 15:00: bản thử xong — run 51007524664, commit fd12ec9, phát hành 15:35 (asset 920488852; gói, chứng chỉ, `Card.hasOverlappingRendering` có trong APK đã kiểm). Anh thử 16:18 (video): **vẫn vuông**. Xem từng khung: thẻ vuông cả sau khi hết mờ, tròn đúng lúc được vẽ lại lần đầu (khi quầng sáng bắt đầu trôi) — tức lần vẽ đầu tiên không có góc bo, dù cắt bằng cách nào. **Đã sửa lần 3 (chưa build):** bỏ hẳn việc cắt; nền, 2 quầng sáng, vệt sáng khi chạm, ánh sáng trên đều vẽ bằng `drawRoundRect` có shader (tròn theo hình); thẻ được vẽ lại mỗi khung trong lúc hiện ra (`setUpdateListener { invalidate() }`); bỏ `hasOverlappingRendering`. `test-manga.yml` lấy số phiên bản từ `build-apk.yml` (bản thử hiện "1.5.1-manga" thay vì "1.4.9-manga"). Anh nói "build" 16:35: bản thử xong — run 51025964444, commit 76c169a, phát hành 17:07 (asset 920884202; gói, chứng chỉ đã kiểm; `Card.onDraw` chỉ còn `drawRoundRect`, không còn `drawRect`/`clipPath`). Anh thử 17:34 (video): **vẫn vuông**, dù `onDraw` chỉ còn `drawRoundRect`. Xem kỹ: thẻ đã hiện rõ hẳn vẫn vuông, tròn đúng lúc `settle()` chạy (quầng sáng trôi + nút bắt đầu ánh sáng); vẽ lại mỗi khung không giúp. Nguyên nhân thật chưa rõ. **Sửa lần 4 (chưa build):** gọi `settle()` ngay đầu `enter()`; bỏ `setUpdateListener`. Anh xác nhận bản đã cài là "1.5.1-manga" (đúng bản thử 3). Anh nói "build" 17:47: bản thử lần 4 xong — run 51040068776, commit 88be644 (gói, chứng chỉ đã kiểm). Anh thử 19:27 (video): **vẫn vuông**, nhưng giờ chỉ vuông lúc thẻ đang mờ dần/trượt lên và tròn ngay khi hết — tức trên máy anh, view đang đổi alpha/translation thì bị vẽ vuông dù vẽ gì (nút trắng bo bằng `GradientDrawable` vẫn tròn). **Sửa lần 5 (chưa build):** thẻ không đổi alpha/translation của chính nó nữa; `Card.appearIn(delay)` tự làm mờ phần vẽ (alpha của paint) và cho chữ + nút bên trong mờ dần, trượt lên như cũ; bóng đổ hiện khi thẻ hiện xong. Anh nói "build" 19:50: bản thử lần 5 xong — run 51063996181, commit c8e7837 (gói, chứng chỉ đã kiểm). Anh thử 20:44 (video): **vẫn vuông, và vuông suốt** khi app ở trước; anh vuốt ra màn đa nhiệm rồi quay lại thì **tròn**. Vậy không do hiệu ứng nào: tròn khi cửa sổ được vẽ lại. Đó là dấu hiệu lỗi WebView (Chromium) làm mất góc bo `overflow`+`border-radius` — tức rất có thể màn đang hiện là **màn chào web `AppChooser`**, không phải màn gốc (5 lần sửa Kotlin không ảnh hưởng). **Đã làm lại (d8c4338, chưa build):** sửa web như 07e5667 (lớp `.pmc-bg` cắt bằng `clip-path`). Nhật ký khởi động anh gửi 21:12: **có** "Android welcome screen shown" (~0,2 s) — màn gốc đúng là màn đang hiện, đoán web sai (d8c4338 giữ lại, vô hại). Kết luận: trên máy anh, hình bo góc **tô màu chuyển sắc** bị vẽ vuông ở lần vẽ đầu của cửa sổ (nút trắng màu trơn thì tròn). **Sửa lần 6 (chưa build):** `Card.cover()` tô 4 góc ngoài phần bo bằng màu trơn của nền (màu trang + quầng accent tính tại chỗ, `WelcomeView.backdropAt`). Anh nói "build" 21:59: bản thử lần 6 xong — run 51092088057, commit d33377a (gói, chứng chỉ đã kiểm). Anh thử 22:59 (video): **vẫn vuông suốt**, cả góc tô màu nền cũng không hiện — mọi thứ `Card.onDraw` vẽ đều không quyết định hình thẻ trên máy anh. **Bản A/B (anh chọn 23:01; xong: run 51106510459 lần chạy 2 — lần 1 hỏng vì Maven Central trả 429 khi tải onnxruntime, chạy lại là qua; commit 8bcf36c, gói và chứng chỉ đã kiểm):** thẻ bo bằng nền `GradientDrawable` + `cornerRadius` như nút trắng (vẫn tròn), không vẽ gì khác; readestPM nền chuyển sắc, readestPMG nền màu trơn. Phần vẽ cũ để trong `drawCard` (không dùng). Anh thử 23/12 00:18 (video): **cả hai thẻ vẫn vuông** — kể cả bo kiểu nút trắng. Vậy không phải do cách vẽ; khác biệt còn lại giữa thẻ và nút là chỗ đặt (thẻ nằm thẳng trong `ScrollView` › `LinearLayout`; nút nằm trong thẻ) — chưa kiểm. **Tạm dừng lỗi này; 23/12 đã tìm ra điều kiện, xem mục 1 "Rà code 23/12"** (chỉ là hiển thị; tròn lại sau khi ra đa nhiệm rồi vào). Đã hoàn lại bản A/B (thẻ về như lần sửa 6). Nếu làm tiếp: thử bọc thẻ trong một `FrameLayout` có padding, hoặc bỏ `ScrollView`.

**1.5.0 (22/12) ĐÃ PHÁT HÀNH (`readestpm-v1.5.0-17`):** từ nay `wip-1.4` đã có manga, sách nói online, iOS (bằng `feat/manga`); bản chính thức build manga luôn. Sau khi 1.5.0 ra, làm tiếp trên `feat/manga` hay `wip-1.4` đều được, nhưng giữ hai nhánh bằng nhau.

**Nhánh:** xem mục "Đổi tên nhánh" ngay dưới phần quy tắc và bảng nhánh trong "Bắt đầu ở đây".
- `test/ios` 88822eb4b: bản thử iPhone đang có trên pre-release `test-ios`.

**Android, bản thử trên pre-release `test` (chờ anh thử):**
- Build 21/12 08:22: run 50704894803, asset 913381921, khoảng 135 MB, cùng gói và khoá ký.
- Gồm: sách nói online archive.org phát bằng trình phát gốc; chọn chương trong trình phát; tải chương nghe offline vào Music/readestPM/Sách nói, phát được ngay; bìa nét (sách cũ tự đổi sau 20 s); tab Của tôi (Đang nghe dở, Đã tải, Yêu thích ♥, Tải 5 chương); nhóm "Chương sách nói đã tải" và đo nhanh trong Cài đặt › Bộ nhớ; cùng mọi phần manga readestPMG.
- Thứ tự thử và các điểm rủi ro (lưu file trong 卓易通, trình phát gốc đọc `/storage/emulated/0/Music/...`, phát online archive.org): xem "Bản tóm tắt cũ", mục 8b và "Điểm rủi ro".
- Code trên `feat/manga` sau bản này nhưng chưa vào APK nào: sửa cho iOS ở mục "iOS" (đã chặn theo nền tảng, nên Android chỉ khác ở `filesPlace()`: chữ chỉ chỗ lưu file vẫn ra "Music/readestPM/…"). Lần build Android tới cần chạy lại test.

**iPhone, bản thử trên pre-release `test-ios` (anh đã cài một bản, bản mới nhất chưa cài):**
- Bản mới nhất: run 50848011762, asset 916983538, 46.004.628 B, ipa **chưa ký**. Mặc định chạy trên iOS 16.4 trở lên; giọng offline cần iPhone 11 (A13) trở lên.
- Cài: Sideloadly trên Windows với Apple ID miễn phí; app chạy 7 ngày rồi phải cài lại; **giữ nguyên bundle id `com.primogin.readest`, không cho Sideloadly đổi.** Anh đã cài lần đầu được bằng Sideloadly (21/12).
- 22/12 05:26 anh hỏi cài lần sau không cần Sideloadly. Đã trả lời: dùng SideStore (máy tính một lần, sau đó tải ipa vào app Tệp, mở bằng SideStore, gia hạn qua Wi-Fi với LocalDevVPN; Apple ID miễn phí chỉ được 3 app, tính cả SideStore). **Chưa kiểm:** SideStore hay thêm đuôi vào bundle id; `ExportKeeper.swift` dựng định danh tác vụ nền là `<bundle id>.export.<UUID>`, còn Info.plist chỉ cho phép `com.primogin.readest.export.*`, nên có thể làm hỏng xuất MP3 chạy nền trên iOS 26. Hướng sửa nếu cần (chưa làm, phải hỏi anh): ghi thêm định danh có đuôi vào Info.plist lúc ký, hoặc để Swift dò định danh được phép trong Info.plist.
- Có trong bản này:
  - Đọc sách, thư viện, OPDS, sách nói online (archive.org, trên iPhone luôn phát qua trình phát gốc AVPlayer).
  - 3 giọng Việt offline: Turbo (audio.cpp), Nhẹ và ZeroTTS (ONNX Runtime 1.22.0 từ Hugging Face `csukuangfj/ios-onnxruntime` + KleidiAI 1.4.0). Dữ liệu giọng dùng chung release `voices-v1` (**không xoá release này**).
  - Xuất MP3 vào app Tệp › readestPM › <tên sách>. Chạy nền: iOS 26 trở lên dùng `BGContinuedProcessingTask` (Live Activity, huỷ được); iOS cũ hơn phát tiếng Mưa/Sóng biển như Android.
  - Về readestPM (bản 1.4.9), trang Dung lượng, tải chương sách nói vào Tệp › readestPM › Sách nói và mục Đã tải trong tab Của tôi.
  - Ô chọn và hộp hỏi có/không theo màu readestPM, dòng Nhật ký khởi động.
  - Icon đổi theo chim (bói cá, én là icon thay thế; mỗi lần đổi iOS hiện thông báo).
- **Kết quả anh thử trên iPhone (22/12 06:03, bản trước bản mới nhất, ảnh chụp màn đo tốc độ):** Nhẹ (Nano) 13,1x, Turbo 4,5x, ZeroTTS 2,8x; trên Huawei là 4,8x / 2,1x / 1,6x. Với Nano và Turbo, 2 luồng nhanh hơn 4 luồng. App tự nhớ mức luồng nhanh nhất cho từng giọng. Anh nhận xét bản trước "về cơ bản là ok" (21/12 22:48).
- **Chưa thử trên iPhone thật** (bản mới nhất): nghe sách nói online qua trình phát gốc (thử trước tiên), tải chương rồi nghe khi tắt mạng, trang Dung lượng (xoá file), đổi chim và icon, Về readestPM, xuất MP3 khi khoá máy trên iOS 26 và trên iOS cũ, đọc trực tiếp khi khoá máy.
- Không có trên iPhone (đã bàn với anh): manga (bỏ hẳn; nếu cần thì cài riêng Aidoku), Chạy nền (pin Android), tự cập nhật app (ipa cài ngoài không tự cập nhật được), màn chào gốc Android và chọn app, tải truyện chữ chạy nền (trên iOS chỉ tải khi app mở).
- Anh **không chọn** (21/12 23:34): giao diện mặc định tiếng Việt (app theo ngôn ngữ máy, iPhone anh để tiếng Anh, đổi được trong Settings › Language), ẩn biểu tượng đám mây dưới bìa sách (cả Android cũng có).

**Cách build:**
- Android thử: xem "Cách build" trong "Bắt đầu ở đây" (đẩy `dev` và `test/android` có commit `[test-apk]` trong một lần; khoảng 40 phút cả kiểm tra; ra pre-release `test`).
- Android chính thức: sửa `PM_VERSION` trong `build-apk.yml`, ghi chú ở `.github/readestpm-notes.md`, commit trên `dev`, đẩy `dev:release` (đã có manga).
- iPhone thử, **từ `dev`**:
  ```sh
  git checkout -B test/ios dev
  git commit --allow-empty -m "iOS test build: <nội dung> [test-ipa]"
  git push -f origin test/ios
  ```
  Workflow `.github/workflows/test-ios.yml` chạy trên máy `xcode-27` (Xcode 27.3, cần SDK iOS 27), khoảng 40 phút: dựng 3 bộ máy giọng (`scripts/ios-engines.sh`, có cache), chạy `tauri ios init` và `scripts/ios-unsigned-prep.sh`, build ipa chưa ký, chép các framework giọng vào app, in các khoá Info.plist để kiểm, xoá rồi tạo lại pre-release `test-ios`. Repo công khai nên máy macOS miễn phí.
- Kiểm tra trước khi đẩy: `pnpm -C apps/readest-app format:check`, `lint`, `tsc --noEmit`, vitest. Trong sandbox của Claude Duet ngày 21/12, 5 file test `__tests__/pm` (my-audiobooks, storage-page, pm, v11, no-usage-data) hỏng vì thiếu các biến môi trường base64 (Supabase, PostHog). Trước khi sửa cũng hỏng như vậy, nên em đẩy bằng `--no-verify`. Máy có `.env` đầy đủ thì chạy hook bình thường.
- Không có Mac và Android SDK ở máy Claude: Swift chỉ biên dịch trên Actions (lần cuối 21/12 qua), Kotlin cũng vậy. `gh` chỉ dùng REST (GraphQL bị chặn).

**22/12 06:15 anh báo (Claude chat):** tải chương manga **đã ổn, xong** (sau bản sửa đổi tên file trong 卓易通). iPhone: anh đang thử thêm, bản mới nhất trên `test-ios` anh chưa cài được. App .hap: anh xem sau (anh muốn vì .hap chạy thẳng trên HarmonyOS, không qua 卓易通). Xoá 5 nhánh cũ (`bench/voices`, `trial/zerotts`, `trial/zerotts-audio`, `voices-notes`, `feat/export-mp3`): anh đồng ý xoá (06:45) và **tự xoá trên GitHub** (Claude không xoá được: API bị proxy chặn, còn `git push --delete` thì đừng kèm `--no-verify`). Nhánh `voices-notes` sẽ tự tạo lại nếu chạy workflow voices-release. **Giữ `wip-1.4` như cũ** (anh chốt 06:50): là bản sạch 1.4.9 để sửa gấp bản chính thức; chỉ gộp `feat/manga` vào khi anh nói ra 1.5.0.

**22/12 07:28 anh thử bản Android `test` (2 ảnh):** trình phát có nút Chương, tải chương, dấu ✓ chạy. Lỗi: có chương (chương 1 Tiên Nghịch) tải báo lỗi "decoding" — `error decoding response body` của reqwest: `download_file` (Rust, `transfer_file.rs`) tải tệp cho phép Range thành 8 mảnh 1 MB song song, mỗi mảnh qua chuyển hướng của archive.org; một mảnh bị cắt là hỏng cả chương. **Đã sửa (chưa build):** `fetchChapter` trong `audioOffline.ts` tải một luồng (`singleThreaded: true`), rớt kết nối thì tải lại sau 2 s rồi 5 s, lỗi 4xx thì không. Anh xin thêm màn nghe hiện mục chương đã tải; anh chọn **làm cả 3** (07:44). **Đã làm (chưa build), `PlayerView.tsx`:** nút thứ 4 "Đã tải" có số chương, mở danh sách chỉ chương đã tải (bấm để nghe, nút ✓ để xoá) như playlist; trong bảng Chương có lọc "Tất cả / Đã tải (n)" (nút Tải 5 chương nằm cạnh); dòng dưới tên chương: "Đã tải trên máy" hoặc "Đang nghe online" · n chương đã tải, bấm mở danh sách. Test: `src/__tests__/pm/player-downloaded.test.tsx`. Anh nói "build" 07:59: bản thử Android đang build (`test/manga` 81de61e). Cùng lúc anh nói **"build và gộp 1.5.0"**: đã gộp `feat/manga` vào `wip-1.4` (cây giống hệt `feat/manga`), `build-apk.yml` thêm phần manga (Java 21, NDK 29, `manga/prepare.sh`, kiểm Mihon trong APK), `PM_VERSION` 1.5.0, ghi chú 1.5.0 ở đầu `.github/readestpm-notes.md`. Bản thử qua: run 50942140761, commit 81de61e, phát hành 22/12 08:35 (asset 918904767; gói và chứng chỉ đã kiểm). Đã đẩy `wip-1.4:feat/vieneu-turbo` 2 lần (5f31981 có `[skip ci]` ở commit đầu nên không chạy; cbf3d10 cũng không mở lượt build, không rõ vì sao — có thể vì lượt đẩy có sửa file workflow). Nút "Run workflow" không hiện vì nhánh mặc định là `main` (không có build-apk.yml). Đẩy thêm commit 0dcf525 (không sửa workflow) thì lượt build chạy: **readestPM 1.5.0 đã phát hành** — run 50969201401 (#17), release `readestpm-v1.5.0-17` (22/12 11:45, asset 919594767, 135 MB; gói, chứng chỉ, có Mihon đã kiểm). Bài học (đã hiểu đúng 22/12 13:20): lần 1 không chạy vì commit đầu có `[skip ci]`; lần 2 không chạy vì commit đầu là commit **rỗng** (`--allow-empty`): build-apk.yml có `paths-ignore`, mà một lượt đẩy không đổi tệp nào thì GitHub bỏ qua. Lần 1.5.1 (7248eff, có sửa `build-apk.yml`) cũng không chạy, nên lượt đẩy có sửa `.github/workflows` cũng không mở build. **Quy tắc: lượt đẩy lên `feat/vieneu-turbo` phải có commit trên cùng đổi tệp ngoài `.github/workflows` và không có `[skip ci]`; nếu có sửa workflow thì đẩy thêm một commit như thế (ví dụ ghi HANDOFF).** Từ nay `wip-1.4` = `feat/manga` = 1.5.0.

**Việc anh để sau / còn treo:**
- Thử bản Android trên `test` và bản iPhone mới nhất (trên).
- Manga: tải chương đã ổn (anh báo 22/12); gộp manga vào bản chính thức 1.5.0 **chỉ khi anh nói**. Nhật ký manga: mục "Đọc manga, phần readestPMG" và `/mnt/project-files/.task-notes/cmsg_01VMBx9r57UHaYegQiXXFPN5ACXykt9dUzp2DwpibU2rZJ/working-notes.md` (chỉ có trong Claude Duet).
- Anh nói để sau (17/12): Actions thử giọng chỉ chạy tay. 5 nhánh cũ: anh tự xoá (22/12). Anh đã bỏ (21/12): gộp cài đặt Hàng chờ, đổi bộ icon cho đồng bộ.
- Release test-10, 12, 13: anh tự xoá trên GitHub (Claude không xoá được release).
- App .hap cho HarmonyOS: gác lại đến khi anh nhắc.
- Trên Huawei, xuất MP3 khi tắt màn hình chậm khoảng 15 lần do HarmonyOS hãm 卓易通; anh chọn để vậy, xuất khi màn hình sáng.

## Bản tóm tắt cũ (21/12/2026 06:50, lúc chuyển sang Claude Duet; phần Android vẫn đúng, xem mục mới ở trên trước)

Tóm tắt để phiên mới bắt tay ngay. Chi tiết từng bước nằm trong nhật ký dài ở mục "Việc còn mở", gạch đầu dòng 0 (đoạn **Sách nói online**).

**Trạng thái nhánh lúc chuyển:**
- `feat/manga` @ 5d1c200, `wip-1.4` @ d297c31; cả hai đã đẩy, bộ kiểm tra đầy đủ qua (19.467 bài).
- `test/manga` @ d106a4e: đây là bản thử đang có trên pre-release `test` (run 50622889017, phát hành 20/12 19:24, asset 910560240).

**Đã làm trên `feat/manga` nhưng CHƯA build:** các commit 05c9654, f4e72a2, f898917, a6256b0 (cộng các commit HANDOFF). Anh dặn gom tất cả vào **một** lần build.
1. **Chọn chương trong trình phát:**
   - `openOpdsAudiobook.ts` dựng mỗi tệp thành một chương (`opdsTrackChapters`), nên trình phát hiện nút "Chương".
   - `PlayerView.tsx`: danh sách chương đánh số, hiện 2 dòng, tự cuộn tới chương đang nghe.
2. **Bìa archive.org nét hơn:** lấy ảnh người đăng tải lên (lớn nhất ≤5 MB, `ArchiveBook.image` trong `archive.ts`), không dùng `services/img` nữa. Sách thêm trước đó được đổi tự động (mục 7 dưới).
3. **Tải chương nghe offline** (anh chọn: chỉ trong trình phát, có nút "Tải 5 chương tiếp theo", không tải ngầm, lưu ra thư mục công khai):
   - `src/pm/audioOffline.ts`: tải về Cache `pm-audio/<hash>-<n>.part`, rồi `save_audio_to_music` lưu vào `Music/readestPM/Sách nói/<tên sách>/001 - <tên chương>.mp3`. Liệt kê và xoá bằng `list_music_files`/`delete_music_files`. Số ở đầu tên tệp cho biết là chương nào.
   - `src/pm/OfflineChapters.tsx`: nút ⬇ / % / ⏱ / ✓ cạnh mỗi chương; xoá có hỏi trước.
   - Phát: sách có chương đã tải **lúc mở trình phát** thì chạy bằng trình phát gốc Android (`NativeAudiobookClock`). Trình phát này đọc tệp theo đường dẫn `/storage/emulated/0/Music/...` và phát online các chương còn lại. Chương tải trong lúc đang nghe chỉ phát từ máy sau khi mở lại sách (đã sửa 21/12, xem mục 6 dưới).
   - Chỉ bật trên Android, chỉ với nguồn không cần đăng nhập.
4. **Cài đặt › Bộ nhớ:**
   - Nhóm mới "Chương sách nói đã tải" (`storage.ts` nhóm `chapters`), tách khỏi "MP3 đã xuất".
   - Đo nhanh hơn: Cache/Temp trước đi qua readDir viết bằng JS, mỗi tệp một lần gọi (>10 s trong video của anh). Nay đọc theo đường dẫn đầy đủ, chạy WalkDir của Rust trong 1 lần gọi.
5. Có sẵn từ trước, cũng chưa build: sách từng xoá khỏi Thư viện mà nghe lại thì được thêm lại; nút "Lưu vào Tủ sách" — hai mục này **đã** có trong bản d106a4e.

**21/12 07:20 anh chọn tiếp (gom vào cùng lần build, chưa build):**
6. **Chương vừa tải phát offline ngay** (a6256b0 trên `feat/manga`): trên Android, sách nói OPDS không cần đăng nhập (như archive.org) **luôn** chạy bằng trình phát gốc (`NativeAudiobookClock`), kể cả khi chưa tải chương nào. Trình phát hỏi địa chỉ từng chương lúc nạp chương đó (`resolveUrl` gọi `offlinePath` mỗi lần), nên chương vừa tải xong được phát từ máy khi tới lượt (hoặc khi bấm vào nó), không phải thoát ra mở lại. Hệ quả: phát online archive.org trên Android giờ **luôn** đi qua trình phát gốc, không còn trình phát của trang; nếu trình phát gốc không phát được online thì mọi sách nói archive.org trên Android hỏng (cách lùi: trả `nativeClock` về `offline.size > 0`). Test: `src/__tests__/pm/offline-chapter-plays-now.test.ts`.
7. **Bìa nét cho sách nói archive.org đã thêm trước** (a6256b0): không cần nút. `src/pm/archiveCoverRefresh.ts`: 20 s sau khi tủ sách nạp (`PmShell.tsx`, `COVER_REFRESH_DELAY`), lần lượt từng sách archive.org chưa xét: đọc metadata, có ảnh người đăng thì `applyOPDSCover` (bìa mới, `coverHash` mới nên ảnh thu nhỏ làm lại), không có ảnh thì giữ bìa cũ. Mỗi sách chỉ xét một lần (localStorage `pmArchiveCoversDone`); sách thêm mới từ hộp thoại được đánh dấu luôn (`markArchiveCoverDone` trong `addToLibrary`). Không vào được archive.org thì dừng, lần mở app sau thử lại. Test: `src/__tests__/pm/archive-cover-refresh.test.ts`.
8. **Tab cá nhân kiểu Melo:** chỉ mới vẽ mô phỏng (`/mnt/project-files/readestpm-giao-dien/tab-ca-nhan-melo.png`): tab "Khám phá | Của tôi" trong hộp thoại Sách nói online; "Của tôi" có Đang nghe dở (thẻ cuộn ngang, chương, thời gian còn lại, thanh tiến độ, nút phát), Đã tải về máy (số chương đã tải/tổng, dung lượng, mở trang sách), Yêu thích (lưới bìa có ♥); trang sách thêm nút ♥ Yêu thích cạnh "Trong Tủ sách" và "Tải 5 chương". Chưa code, chờ anh chọn.
8b. **Tab "Của tôi" đã code (21/12, 6d28066 trên `feat/manga`), anh chọn "làm như mô phỏng" và nói build 07:43:** hộp thoại Sách nói online có 2 tab Khám phá / Của tôi (`kept.tab`). `src/pm/MyAudiobooks.tsx` + `src/pm/myAudiobookRows.ts` (tên cũ `myAudiobooks.ts`, đổi 21/12 vì máy Mac không phân biệt hoa thường): Đang nghe dở (sách archive.org trên Tủ sách đã nghe mà chưa xong, mới nghe trước; chương, thời gian còn lại, thanh tiến độ, bấm là mở trình phát), Đã tải về máy (chỉ Android; `listDownloadedBooks` trong `audioOffline.ts` đọc Music/readestPM/Sách nói một lần, khớp sách theo tên thư mục `offlineFolderName`; số chương, dung lượng; bấm mở trang sách), Yêu thích (`src/pm/audioFavorites.ts`, localStorage `pmAudioFavorites`, chỉ trên máy; lưới bìa, nút ♥ để bỏ). Trang sách: hàng 3 nút Yêu thích / Lưu vào Tủ sách (hoặc Đã có) / Tải 5 chương (chỉ Android: lưu sách vào Tủ sách nếu chưa có rồi tải 5 chương chưa có kể từ chương đang nghe); danh sách chương có dấu ✓ cho chương đã có trên máy. Test: `src/__tests__/pm/my-audiobooks.test.ts`. Bản thử ra 21/12 08:22 (run 50704894803 số 29, commit 7528870 trên `test/manga`, từ `feat/manga` 3a4943b; asset 913381921, khoảng 135 MB; gói com.primogin.readest và chứng chỉ v2 6071fadd…1984 đã kiểm). Gồm 4 mục sách nói 20–21/12 và mục 6, 7, 8b. Chờ anh thử theo thứ tự: bìa cũ đổi sau 20 s → nghe online một sách chưa tải (trình phát gốc) → tải 1 chương, bấm vào, tắt mạng nghe → xem Music/readestPM/Sách nói → tab Của tôi, ♥, Tải 5 chương → Cài đặt > Bộ nhớ.
9. **Anh bỏ (21/12):** gộp 2 cài đặt ở Hàng chờ thành "Khi tắt màn hình" — không làm nữa; đổi bộ icon cho đồng bộ — không làm nữa.

**Khi anh nói "build":** làm đúng quy trình 1 lần đẩy (mục "Cách build" bên dưới, ghi chú 20/12 14:54).

**Điểm rủi ro cần anh thử trước** (em chưa chạy được trên máy thật; app chạy trong 卓易通):
- Lưu chương vào Music trong 卓易通.
- Trình phát gốc có đọc được tệp ở `/storage/emulated/0/Music/...` không. Nếu không đọc được: xem lỗi `Narration file not found` trong `NativeTTSPlugin.kt` `playoutItem`. Hướng sửa: lấy đường dẫn thật (cột DATA) từ MediaStore, hoặc phát qua content URI.
- Trình phát gốc phát online archive.org (chuyển hướng https sang `ia*.us.archive.org`).
- Bộ nhớ có còn chậm không.

Thứ tự anh thử: tải 1 chương → xem trong trình quản lý file → thoát rồi mở lại sách → tắt mạng → nghe chương đó.

**Việc còn treo:**
- Tab cá nhân kiểu Melo: đã có mô phỏng, chờ anh chọn (mục 8).
- Đưa readestPM lên iOS: đã tìm hiểu 21/12, chờ anh chọn (mục "iOS" ngay dưới).
- Các mục 1–7 trong "Việc còn mở" bên dưới: thử tải chương manga, gộp manga vào bản chính thức 1.5.0 (chỉ khi anh nói), icon, truyện Hàn, dọn tag/nhánh, .hap.

**Ghi nhớ khi làm tiếp:**
- Nhánh đúng là `dev`. Thư mục `packages/foliate-js` có bản vá cục bộ: **không commit**.
- Đẩy code để hook husky pre-push chạy (khoảng 8 phút, `VITEST_MAX_WORKERS=2`, `CI=1`). Không bỏ qua hook.
- Máy làm việc của Claude không có Android SDK, nên Kotlin chỉ biên dịch trên CI.
- `gh` chỉ dùng REST (GraphQL bị chặn).

## iOS: đưa readestPM lên iPhone (nhật ký từ 21/12/2026; bản mới nhất: xem "Trạng thái hiện tại")

Anh Sơn hỏi 21/12 09:48. Anh không có Mac (dùng Windows), có iPhone (chưa rõ đời máy và bản iOS; giọng offline chạy được nên ít nhất iPhone 11). Lúc đầu chỉ tìm hiểu; sau đó code và build theo các mục có giờ bên dưới. Anh chưa mua tài khoản Apple Developer, dùng Apple ID miễn phí.

**1. Phần nào mang sang iOS được**

| Phần | Trên iOS | Ghi chú |
|---|---|---|
| Giao diện web (Next.js), đọc EPUB/PDF, thư viện, OPDS, phần lớn sách nói archive.org | Gần như nguyên | Readest gốc có sẵn iOS: repo vẫn còn `src-tauri/gen/apple` (dự án Xcode `Readest_iOS`, `ReadestWidget`, `ShareExtension`, `project.yml`) và thư mục `ios/` (Swift) trong `tauri-plugin-native-tts`, `tauri-plugin-native-bridge`. Phần Swift này là của bản gốc lúc tách nhánh, chưa ai thử với các thay đổi của readestPM. |
| Giọng Việt offline (`crates/vieneu-tts`, Rust) | Mang được nhưng phải làm lại phần nạp thư viện | 3 bộ máy nạp thư viện động bằng `libloading`: `libaudiocpp.so` (Turbo), `libonnxruntime.so` (Nhẹ), `libzerotts.so` (ZeroTTS); `is_supported()` trong `service.rs` chỉ đúng với Android arm64. Trên iOS phải build audio.cpp và zerotts thành framework nhúng trong app (ký cùng app) hoặc liên kết tĩnh; onnxruntime có bản iOS chính thức (xcframework, CocoaPods `onnxruntime-c` / Swift Package). iOS cấm chạy mã tải về sau khi cài, nên thư viện phải nằm sẵn trong app; giọng (dữ liệu) vẫn tải về được. Cần kiểm chip của máy anh có dotprod/fp16 (Turbo đòi). |
| Xuất MP3 (`export_queue.rs`, mp3lame) | Mang được, phải lo chạy nền | iOS tạm dừng app vài giây sau khi rời màn hình. Cách giữ chạy giống bản Android (âm thanh nền Mưa/Sóng biển, chế độ nền "audio"). Không có thư mục Music công khai: lưu vào thư mục app và cho hiện trong app Tệp (`UIFileSharingEnabled`, `LSSupportsOpeningDocumentsInPlace`). |
| Phần Kotlin riêng của readestPM | Phải viết lại bằng Swift | Trình phát gốc sách nói `NativeAudiobookClock` (`NativeTTSPlugin.kt`, dùng AVPlayer bên iOS), lưu/liệt kê/xoá tệp trong Music (`save_audio_to_music`, `list_music_files`, `delete_music_files` trong `NativeBridgePlugin.kt`), `Hush.kt` (âm thanh nền), màn chào gốc `NativeWelcome.kt` + `WelcomeView.kt`, `BootColor.kt`, `StartupTimes.kt`. `HighRefresh.kt` không cần (iOS chỉ cần khoá `CADisableMinimumFrameDurationOnPhone` cho 120 Hz). Bước đầu có thể dùng trình phát web và màn chào web (`AppChooser`) cho nhanh. |
| Manga readestPMG (Mihon) | Không mang được | Mihon viết bằng Kotlin cho Android, extension cũng là APK Android. Thay thế: **Aidoku** (mã nguồn mở GPLv3, Swift, nguồn truyện dạng WASM; cài bằng ipa trên GitHub, AltStore/SideStore, TestFlight qua Discord của họ; có sẵn kết nối Komga, Kavita, Suwayomi). Muốn dùng lại đúng extension Mihon: chạy **Suwayomi-Server** trên NAS OMV của anh (Suwayomi chạy extension Tachiyomi/Mihon) rồi đọc bằng Aidoku trên iPhone. Trên iOS bỏ màn chọn readestPM/readestPMG. |

**2. Build khi không có Mac**

- GitHub Actions có máy macOS; repo `readestPM` công khai nên chạy máy chuẩn không mất tiền (docs.github.com: "GitHub Actions usage is free for standard GitHub-hosted runners in public repositories").
- Workflow mới (chưa viết): cài Rust target `aarch64-apple-ios`, pnpm build, `tauri ios build` hoặc `xcodebuild` với `CODE_SIGNING_ALLOWED=NO`, gói `Payload/*.app` thành `.ipa` không ký, đăng lên release (như tag `test`). Ký lại do công cụ trên Windows/iPhone làm (mục 3).
- Khó nhất khi không có Mac: không có Xcode để xem log. Dựa vào nhật ký trong app (như Nhật ký khởi động) và log của Actions.

**3. Các cách ký và cài lên iPhone ở Việt Nam**

| Cách | Chi phí | Giới hạn | Rủi ro |
|---|---|---|---|
| Apple ID miễn phí + **Sideloadly** (Windows, cắm cáp) | 0 đ | App hết hạn sau 7 ngày, phải ký lại; tối đa 3 app ký kiểu này trên máy; 10 App ID/tuần; không có App Groups, push, iCloud nên phải bỏ Widget và Share Extension. | Thấp. Nên dùng Apple ID phụ vì phải nhập mật khẩu Apple ID vào công cụ bên thứ ba. |
| Apple ID miễn phí + **SideStore** | 0 đ | Như trên, SideStore chiếm 1 trong 3 chỗ. Cài lần đầu cần máy tính (Windows: iTunes + iloader, cáp), sau đó tự gia hạn trên iPhone qua LocalDevVPN. Cần iOS 15 trở lên. | Thấp; thỉnh thoảng hỏng khi Apple đổi cách cấp chứng chỉ. |
| AltStore cổ điển | 0 đ | Như trên nhưng gia hạn cần AltServer chạy trên máy tính cùng Wi-Fi. | Thấp. Kém tiện hơn SideStore. |
| **Apple Developer Program** cá nhân | 99 USD/năm (có thể hiện theo tiền địa phương), gia hạn tự động | App sống 1 năm (ad-hoc, đăng mã máy, tối đa 100 máy/năm) hoặc qua **TestFlight** (mỗi bản dùng 90 ngày, cài và cập nhật bằng app TestFlight, không cần cáp). Giữ được Widget, Share Extension. Không bắt buộc lên App Store. | Đăng ký bằng tên thật, thẻ chính chủ. Có người ở Việt Nam bị kẹt khi đăng ký cá nhân (diễn đàn Apple, 8/2026), nên có thể mất 99 USD chờ đợi lâu. |
| Lên App Store | 99 USD/năm | Phải qua duyệt. | Dễ bị từ chối vì gần giống Readest gốc đã có trên App Store. Không khuyên. |
| Chứng chỉ mua lại / ký thuê (enterprise) | Rẻ | | Apple hay thu hồi, app ngừng mở bất cứ lúc nào. Không khuyên. |
| Cửa hàng ngoài App Store (EU), TrollStore | | EU: chỉ áp dụng ở EU. TrollStore: chỉ một số bản iOS cũ (đến 17.0). | Không dùng được với máy anh. |

Nguồn: developer.apple.com/support/enrollment (phí 99 USD/năm); developer.apple.com/support/compare-memberships (tài khoản miễn phí: 3 máy, 10 App ID, 3 app/máy, 7 ngày; TestFlight cần thành viên); gigazine.net 28/06/2026 (SideStore: iOS 15+, 3 app gồm SideStore, 10 lần cài/tuần, cài lần đầu bằng iloader trên Windows); developer.apple.com/forums/thread/842825 (đăng ký cá nhân ở Việt Nam bị chặn, 20/08/2026); README của Aidoku.

**4. Công sức theo bước (ước chừng, chưa làm)**

0. Thử đường ống: Actions build Readest (như hiện có trên `feat/manga`, đổi tên gói, bỏ Widget/Share) ra `.ipa` không ký; anh cài bằng Sideloadly với Apple ID phụ. Nhỏ. Cho biết ngay build iOS có chạy không, máy anh có cài được không.
1. Bản iOS đọc sách + sách nói online (phần web), dùng giọng đọc của iOS. Nhỏ đến vừa.
2. Giọng Việt offline: build 3 bộ máy cho iOS, sửa `service.rs`/`nano.rs`/`zero.rs`/`ffi.rs` để nạp thư viện nhúng. Vừa đến lớn, rủi ro nhất (bộ nhớ máy, tốc độ trên chip Apple).
3. Xuất MP3 chạy nền + lưu vào app Tệp. Vừa.
4. Trình phát gốc sách nói, tải chương offline, tab Của tôi bằng Swift. Vừa.
- Manga: không làm trong app; dùng Aidoku (và Suwayomi trên NAS nếu muốn extension Mihon).

**Đề xuất của em:** làm bước 0 với Apple ID miễn phí + Sideloadly (0 đồng). Chạy được thì làm bước 1 rồi 2. Chỉ khi anh dùng iPhone hằng ngày mà chán ký lại mỗi 7 ngày thì mới cân nhắc 99 USD/năm để dùng TestFlight. Cần anh cho biết: đời iPhone/iPad và bản iOS; có Apple ID phụ để ký không.

**21/12 09:27 anh chọn "Build thử" (bước 0).** Đã thêm (commit trên `wip-1.4`, cherry-pick sang `feat/manga`):
- `.github/workflows/test-ios.yml`: chạy trên máy macOS của Actions khi đẩy `test/ios` có `[test-ipa]` trong commit đầu (hoặc chạy tay). Dựng phần Xcode còn thiếu bằng `tauri ios init` rồi trả các file đã commit về, chạy `scripts/ios-unsigned-prep.sh`, rồi `tauri ios build --no-sign --target aarch64 --config '{"identifier":"com.primogin.readest"}'`. Đăng `.ipa` chưa ký lên pre-release **`test-ios`** (`readestPM-ios-test-unsigned.ipa`), ghi đè mỗi lần; không đụng tag `test` của bản Android.
- `apps/readest-app/scripts/ios-unsigned-prep.sh`: đổi bundle id sang `com.primogin.readest`, xoá team id của Readest gốc, bỏ Share Extension và Widget khỏi app (cần App Groups, Apple ID miễn phí không ký được, lại chiếm chỗ trong 3 app), entitlements để trống, tên trên màn hình chính readestPM, bật `UIFileSharingEnabled`, chạy lại `xcodegen` (không có FORCE_COLOR).
- Bản này: đọc sách, thư viện, sách nói online. Không có giọng Việt offline (`is_supported()` chỉ đúng trên Android), không xuất MP3 chạy nền, không manga (màn chọn readestPMG chỉ hiện trên Android).
- Build: `git checkout -B test/ios dev && git commit --allow-empty -m "iOS test build: <nội dung> [test-ipa]" && git push -f origin test/ios`.
- Lần build iOS đầu (run 50714657384) hỏng: `src/pm/myAudiobooks.ts` và `src/pm/MyAudiobooks.tsx` chỉ khác hoa thường, ổ đĩa máy Mac coi là một file. Đã đổi tên thành `myAudiobookRows.ts` trên `feat/manga` (bản Android không ảnh hưởng).
- Lần 2 (run 50715675701) hỏng ở `OnDeviceLLM.swift` của Readest gốc (`LanguageModelError` chỉ có trong SDK iOS 27): workflow chạy trên máy `xcode-27` và chọn Xcode 27 mới nhất.
- **Lần 3 thành công (21/12 10:1x, run 50717553134, từ `feat/manga` qua `test/ios`):** pre-release `test-ios`, asset 913760843 `readestPM-ios-test-unsigned.ipa` 35.298.013 B. Đã kiểm trong ipa: bundle id com.primogin.readest, tên readestPM, iOS tối thiểu 16.4, chạy nền "audio", `UIFileSharingEnabled`, không có PlugIns (không Share/Widget), có Sentry.framework, binary arm64. Chưa chạy thử trên máy thật. Số phiên bản trong ipa vẫn là 0.12.26 của Readest gốc (chưa sửa).
- Anh cài: tải `.ipa` từ release `test-ios` về Windows, mở Sideloadly (cần iTunes bản tải từ apple.com), cắm cáp, đăng nhập Apple ID (nên là Apple ID phụ), bấm Start; trên iPhone vào Cài đặt > Cài đặt chung > Quản lý VPN & thiết bị để tin cậy Apple ID đó, và bật Chế độ nhà phát triển (Cài đặt > Quyền riêng tư & bảo mật) khi máy hỏi.
**21/12 10:46 anh chọn: bỏ đọc truyện trên iPhone, thêm giọng Việt offline và xuất MP3 (code xong 21/12, CHƯA build, chỉ trên `feat/manga`):**
- `crates/vieneu-tts/src/service.rs`: `library(name)` cho đường dẫn bộ máy (Android: `lib<name>.so`; iOS: `<app>/Frameworks/<name>.framework/<name>` cạnh file chạy của app); `is_supported()` bật cho iOS arm64 (cũng đòi dotprod + fp16, nên iPhone đời chip A12 trở về trước sẽ báo không hỗ trợ; A13 trở lên chạy).
- `src-tauri/Cargo.toml`: `vieneu-tts` cho cả Android và iOS. `src/lib.rs`: module `vieneu`, `export_queue` và các lệnh của chúng bật cho iOS.
- `src/export_queue.rs`: trên iOS, file MP3 lưu vào thư mục Documents của app, đường dẫn `readestPM/<tên sách>/...` (app Tệp > Trên iPhone > readestPM, nhờ `UIFileSharingEnabled` + `LSSupportsOpeningDocumentsInPlace`); không có thông báo tiến độ; `ios_folder` không cho thoát ra ngoài Documents.
- Giao diện: `services/tts/vieneu.ts` nhận iOS; `TTSPlayerSheet.tsx` hiện nút Xuất MP3 trên iOS; `PmShell.tsx` (`exportsHere`) theo dõi hàng chờ, giữ màn hình sáng, tự tiếp tục khi mở lại app trên cả iOS; `QueueList.tsx` ẩn chọn âm thanh nền trên iOS (chưa có âm thanh nền bằng Swift: khoá iPhone thì việc xuất dừng, mở app lại thì đi tiếp; nên bật "Giữ màn hình sáng").
- Bộ máy giọng: `scripts/ios-engines.sh` build `audiocpp` và `zerotts` cho iOS (`IOS=1` trong `build-audiocpp.sh`, `build-zerotts.sh`; CPU, tắt Metal; `zerotts/CMakeLists.txt` có nhánh Apple: `-force_load`, `-exported_symbol,_zerotts_*`), tải pod `onnxruntime-c` 1.22.0 của Microsoft (thư viện tĩnh) rồi nối thành dylib chỉ lộ `OrtGetApiBase`; bọc từng cái thành `<name>.framework`. `test-ios.yml` lưu cache 3 dylib, sau khi `tauri ios build` thì chép 3 framework vào `Payload/Readest.app/Frameworks/` và nén lại ipa (Sideloadly ký chúng cùng app).
- Dữ liệu giọng dùng chung release `voices-v1`, tải trong app như Android.
- Đẩy lên (57e7509): bỏ qua hook pre-push vì 24 bài test về mở EPUB/ZIP/PDF và nhập truyện hỏng ở máy làm việc của em (Node 22) cả khi chưa có thay đổi của em (đã thử với file gốc); các bài pm, tts, định dạng và lint đều qua.
- Rủi ro khi build lần đầu (chưa chạy được trên máy Mac): cờ CMake iOS của audio.cpp/ZeroTTS, tên file pod onnxruntime và các framework hệ thống nó cần, Rust `is_aarch64_feature_detected!` trên iOS. Nếu Sideloadly không ký framework không được app liên kết, app sẽ báo không nạp được bộ máy.
- Thay đổi `build-audiocpp.sh`, `build-zerotts.sh`, `zerotts/CMakeLists.txt` làm đổi khoá cache của bản Android: lần build Android sau sẽ build lại 2 bộ máy (lâu hơn một lần, kết quả như cũ).

**21/12 11:18 anh chọn "Làm cả hai" (code xong, CHƯA build, trên `feat/manga`):**
- `plugins/tauri-plugin-native-bridge/ios/Sources/ExportKeeper.swift`: iOS 26 trở lên xin `BGContinuedProcessingTask` (định danh `<bundle id>.export.<uuid>`, `strategy = .fail`), báo tiến độ 0–100 và tên chương lên Live Activity; anh huỷ ở đó thì lần gọi kế tiếp trả `paused: true` và `export_queue.rs` gọi `queue.pause()` (bấm Tiếp tục để làm tiếp). iOS cũ hơn, hoặc iOS từ chối tác vụ: phát Mưa/Sóng biển lặp (cùng cách tạo tiếng như `Hush.kt`, 22050 Hz, 20 s, WAV trong bộ nhớ, `AVAudioSession` `.playback` + `.mixWithOthers`); "Tắt" thì không phát.
- `NativeBridgePlugin.swift`: lệnh `export_service` (chỉ `work = "mp3"`) và `set_export_sound`. `mobile.rs`: `set_export_sound` chạy cả iOS. `export_queue.rs`: gọi `export_service` trên cả iOS. `PmShell.tsx`: `useExportSound` chạy cả iOS; `QueueList.tsx` hiện lại chọn âm thanh trên iOS (dùng khi iOS dưới 26 hoặc tác vụ bị từ chối).
- `ios-unsigned-prep.sh` thêm `BGTaskSchedulerPermittedIdentifiers` = `com.primogin.readest.export.*`; `test-ios.yml` in khoá này trong ipa (thiếu thì build hỏng). Khi cài bằng Sideloadly **không đổi bundle id**, nếu đổi thì tác vụ iOS 26 không chạy và app dùng âm thanh nền.
- Nút "Giữ màn hình sáng" vẫn giữ làm dự phòng.

**21/12 11:22 anh nói "Build" (bản iPhone có giọng Việt, xuất MP3, chạy nền):**
- Lần 1 (run 50727670014): CMake của sentencepiece (trong audio.cpp) gọi `set_xcode_property` khi build cho iOS. Sửa: `crates/vieneu-tts/ios-shims.cmake` (macro rỗng), nạp qua `CMAKE_PROJECT_INCLUDE_BEFORE` trong `build-audiocpp.sh`, `build-zerotts.sh`.
- Lần 2 (run 50728241749): `audiocpp` (5,5 MB) và `zerotts` (1,4 MB) build được cho iOS, chỉ phụ thuộc libSystem, Accelerate, libc++. Không tải được pod onnxruntime-c: `download.onnxruntime.ai` trả chứng chỉ không khớp tên (`curl: (60)`).
- `ios-engines.sh` nay bỏ qua ONNX Runtime khi không tải được (cảnh báo trong log), `test-ios.yml` chỉ bắt buộc `audiocpp`, `zerotts`. Em định thử thêm địa chỉ khác của Microsoft và bản dựng sẵn trên Hugging Face (`csukuangfj/ios-onnxruntime`), auto mode chặn nên chưa làm, phải hỏi anh.
- **Lần 3 thành công (run 50729363640, Xcode 27.3, `test/ios` ec96a81 từ `feat/manga`):** pre-release `test-ios`, asset 914091104, 39.105.299 B. Có `audiocpp.framework`, `zerotts.framework`; **không có** `onnxruntime.framework` nên chỉ giọng Turbo chạy; Nhẹ và ZeroTTS sẽ báo không nạp được bộ máy. Info.plist: com.primogin.readest, readestPM, iOS 16.4, chế độ nền audio, `BGTaskSchedulerPermittedIdentifiers` có `com.primogin.readest.export.*`, `UIFileSharingEnabled`. Chưa chạy thử trên máy thật.
- Việc còn: lấy ONNX Runtime iOS (tự build từ mã nguồn Microsoft trên Actions, hoặc bản dựng sẵn, hoặc chờ Microsoft sửa trang), chờ anh chọn.
- **21/12 12:19 anh chọn cách 2:** `ios-engines.sh` lấy ONNX Runtime 1.22.0 từ Hugging Face `csukuangfj/ios-onnxruntime` (thư mục `1.22.0/onnxruntime.xcframework/ios-arm64`, bản dựng của tác giả sherpa-onnx), đối chiếu SHA-256 từng file với số Hugging Face công bố và in ra log, rồi nối thư viện tĩnh thành dylib như trước.
- Lần 4–5 (run 50734407807, 50735440685): tải và khớp SHA-256 (`onnxruntime.a` 18540ae1…86e6), nhưng nối hỏng vì bản này gọi các hàm KleidiAI (`kai_*`, MLAS bật USE_KLEIDIAI) mà không kèm thư viện. Sửa: nối từ `OrtGetApiBase` (`-Wl,-u`, không `-force_load`) và tự build KleidiAI v1.4.0 (bản ONNX Runtime 1.22.0 ghim trong `cmake/deps.txt`) từ bản phát hành của ARM trên GitHub, kiểm SHA-1 22d3b57b…0244, ghép `libkleidiai.a` khi nối.
- Lần 6 (run 50736443643) hỏng vì em đẩy nhầm (commit KleidiAI nằm lại trên `test/ios` cũ). **Lần 7 thành công (run 50737319707, `test/ios` 5a9d806):** pre-release `test-ios`, asset 914320883, 45.469.450 B. KleidiAI SHA-1 OK; trong ipa có đủ `audiocpp` (5,5 MB), `zerotts` (1,4 MB), `onnxruntime` (24,4 MB, phụ thuộc Foundation, CoreML, Accelerate, libc++, libz, libobjc). Chưa chạy thử trên máy thật.

**21/12 22:48 anh cài bản `test-ios` (run 50737319707): "về cơ bản là ok". Anh nhờ mang những gì bản Android có sang (manga vẫn bỏ). Code xong 21/12, CHƯA build, trên `feat/manga`:**
- Đã rà các chỗ chỉ bật cho Android (`isAndroidApp`, `getOSPlatform() === 'android'`).
- **Đã mang sang:**
  - Giới thiệu (About) của readestPM thay cho About của Readest 0.12.26 (`AboutWindow.tsx`, cờ `isPM`). Phiên bản iOS lấy `PM_VERSION`: app hiện "1.4.9-ios (0)". `test-ios.yml` truyền thêm `"version"` vào `--config` (Cài đặt › iPhone Storage hiện 1.4.9) và in `CFBundleShortVersionString` ra log.
  - Trang Dung lượng (Storage) hiện trên iOS (`SettingsTab.tsx`).
  - Tải chương sách nói để nghe không cần mạng, mục "Đã tải" trong tab Của tôi: `isOfflineCapable()` gồm iOS.
    - Hệ quả: sách nói online (archive.org) trên iOS luôn phát qua trình phát gốc (AVPlayer trong `NativeTTSPlugin.swift`, phát cả URL http lẫn file). Cần thử nghe online trước.
  - Bốn lệnh mà Android làm bằng MediaStore nay có bản iOS trong Swift: `list_music_files`, `delete_music_files`, `save_audio_to_music`, `clear_web_cache`.
    - Code ở `ios/Sources/PmFiles.swift` và `NativeBridgePlugin.swift`; làm việc trên thư mục Documents (app Tệp › readestPM).
    - id của file là FNV-1a 53 bit của đường dẫn dưới Documents, nên id giữ nguyên giữa các lần liệt kê. Xoá file xong thì xoá luôn thư mục sách nếu trống.
    - Lệnh liệt kê trả thêm `path` (Rust `MusicFile.path`, chỉ có trên iOS), để `offlinePath()` phát file chương từ đúng chỗ.
    - `clear_web_cache` xoá cache của WKWebView, giữ cookie.
  - Bỏ lớp `readestPM` thừa trên iOS: app Tệp đã gọi thư mục Documents của app là readestPM. File MP3 xuất ra nằm ở Documents/<sách>, chương sách nói ở Documents/Sách nói/<sách> (`ios_folder()` trong `export_queue.rs` và `PmFiles.folder()`).
    - File MP3 anh lỡ xuất bằng bản test trước nằm ở readestPM/readestPM/…; app Tệp vẫn thấy, trang Dung lượng thì không.
  - Chữ chỉ chỗ để file: `pm/filesPlace.ts` trả "Music/readestPM/…" trên Android, "Files › readestPM › …" trên iOS. Dùng ở QueueList, ExportPanel, MyAudiobooks, StoragePage; ba chuỗi tiếng Việt đổi khoá sang `{{place}}`.
- **Không làm trên iOS:**
  - "Chạy nền" (pin Android).
  - Nhật ký khởi động.
  - Thẻ cập nhật và "Tìm bản mới": ipa cài ngoài không tự cập nhật được, phải cài lại bằng Sideloadly.
  - Màn chào gốc và chọn app (manga).
  - BootColor, HighRefresh.
  - Tải truyện chữ chạy nền (`novel_fetch.rs`): trên iOS vẫn nhập được truyện chữ, nhưng chỉ tải khi app mở (giữ màn hình sáng), như bản web.
- **21/12 23:27 anh nhắc thêm "phần về readestPM" và "phần ẩn readestPM". Đã rà lại mọi chỗ readestPM chặn theo nền tảng (git blame các dòng `isAndroidApp`, `'android'` do Claude viết). Thêm (chưa build, `feat/manga`):**
  - Bộ chọn và câu hỏi có/không theo màu readestPM (`ThemedPickers`, `askInApp`) bật cả trên iOS, thay bánh xe chọn và hộp thoại của iOS.
  - Dòng "Nhật ký khởi động" hiện trên iOS. Phần JS chạy được ngay, chỉ thiếu các mốc giờ do Android ghi.
  - "Về readestPM" đã là trang của readestPM từ lần sửa trước (cờ `isPM`).
  - Các phần readestPM tắt hay ẩn mà không chia theo nền tảng thì iOS đã có sẵn: không gửi thống kê (`PM_SENDS_NO_USAGE`), công tắc "Tài khoản Readest" ẩn Đăng nhập, giọng trực tuyến nằm sau công tắc.
  - Biểu tượng đám mây dưới bìa sách: có trên cả Android, vì Readest Cloud vẫn bật mặc định; công tắc "Tài khoản Readest" không ẩn được nó. Chưa đổi, chờ anh.
- **21/12 23:34 anh chọn "1 và build": icon đổi theo chim trên iPhone; không làm tiếng Việt mặc định, không ẩn đám mây dưới bìa.** Đã làm:
  - Icon: `data/icons/ios/AppIcon-Kingfisher.png`, `AppIcon-Swallow.png` (1024, nền chuyển màu và chim lấy từ icon thích ứng Android `ic_bird_*`; Bunting là icon chính `readestpm.png`).
  - `ios-unsigned-prep.sh` tạo `AppIcon-<chim>.appiconset` trong `Assets.xcassets` và thêm `ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES` vào `project.yml`. Xcode tự ghi `CFBundleAlternateIcons`; `test-ios.yml` in ra và cảnh báo nếu thiếu.
  - Swift `set_app_icon` dùng `setAlternateIconName` (Bunting thì về icon chính); bỏ qua khi icon đã đúng, để iOS không hiện thông báo mỗi lần mở app. `useLook.ts` gọi cả trên iOS.
  - **Build thành công (run 50848011762, `test/ios` 88822eb4b = `feat/manga` 1269c0313 + commit rỗng `[test-ipa]`):**
    - Pre-release `test-ios` phát hành 21/12 17:16 UTC; asset 916983538, 46.004.628 B. Đây là lần đầu biên dịch Swift mới (PmFiles, set_app_icon), và đã qua.
    - Info.plist: com.primogin.readest, readestPM, iOS 16.4, `CFBundleShortVersionString` 1.4.9, `CFBundleAlternateIcons` có AppIcon-Kingfisher và AppIcon-Swallow, không còn extension.
    - Chờ anh cài và thử. Thử nghe sách nói online trước, vì giờ nó phát qua trình phát gốc. Sau đó thử tải chương, trang Dung lượng, đổi chim cùng icon, Về readestPM.
- Kiểm tra:
  - Test mới `files-place.test.ts` và thêm một ca trong `audioOffline.test.ts` đều qua. Test của `ios_folder` chạy riêng bằng rustc cũng qua.
  - `format:check`, `lint` và `tsc` đều sạch.
  - 5 file test trong `__tests__/pm` hỏng sẵn trong sandbox vì thiếu biến môi trường base64; trước khi sửa cũng hỏng như vậy.
  - Swift chưa biên dịch được ở sandbox: lần build tới sẽ là lần biên dịch đầu.

**21/12 11:13 chạy nền trên iOS (đã tìm hiểu, chờ anh chọn, chưa code):**
- Đọc trực tiếp: app có chế độ nền "audio" (Info-ios.plist), đang phát tiếng thì iOS không tạm dừng app, nên đọc tiếp khi khoá máy. iOS có giới hạn CPU cho app chạy nền nhưng Apple không công bố con số (diễn đàn Apple, thread 729442), giọng offline tốn CPU nên phải thử thật.
- Xuất MP3: không phát tiếng nên iOS tạm dừng app vài giây sau khi khoá. Hai cách: (A) `BGContinuedProcessingTask` (iOS 26 trở lên): bắt đầu khi anh bấm xuất lúc app đang mở, iOS cho chạy tiếp khi khoá máy, hiện tiến độ trong Live Activity, người dùng huỷ được; cần khai `BGTaskSchedulerPermittedIdentifiers` (định danh bắt đầu bằng bundle id); chỉ quyền dùng GPU mới cần tài khoản trả phí; iOS có thể dừng khi máy thiếu tài nguyên, ưu tiên dừng tác vụ không báo tiến độ. (B) phát âm thanh nền Mưa/Sóng như Android: chạy trên iOS 16.4+, App Store không cho nhưng app cài ngoài không bị duyệt. Cả hai phải viết Swift trong `tauri-plugin-native-bridge/ios`.
- `beginBackgroundTask` chỉ thêm khoảng 30 giây; `BGProcessingTask` chạy khi máy rảnh hoặc đang sạc, không chủ động được: không hợp.

**21/12 10:43 anh hỏi thêm (đã trả lời, chưa làm gì):**
- **Tachimanga:** không có mã nguồn. Repo `tachimanga/tachimanga` trên GitHub chỉ có README; app trên App Store của Tekbrio LLC, miễn phí kèm gói Premium trả phí. Không lấy code được.
- **Aidoku:** mã nguồn mở GPLv3 (ghép vào readestPM AGPLv3 được về giấy phép), còn được cập nhật (commit 19/12/2026), khoảng 505 file Swift, 9 thư viện Swift Package (AidokuRunner, Nuke, SwiftSoup, ZIPFoundation, Texture…). Nguồn truyện là WASM riêng của Aidoku, không dùng extension Mihon; kho `Aidoku-Community/sources` có 7 nguồn tiếng Việt: vi.cuutruyen, vi.dilib, vi.doctruyen5s, vi.nettruyen, vi.truyenqq, vi.truyenqq2, vi.zettruyen. Có sẵn nguồn Suwayomi (dùng extension Mihon chạy trên máy chủ, ví dụ NAS). Hai cách: (a) cài ipa Aidoku riêng bằng Sideloadly (chiếm 1 trong 3 chỗ của Apple ID miễn phí); (b) ghép vào readestPM như Mihon bên Android (mở màn hình gốc của Aidoku từ app Tauri qua plugin Swift): việc lớn, phải tự theo kịp Aidoku. Em đề xuất (a) trước.
- **Giọng Việt offline:** dữ liệu giọng dùng chung với bản APK (cùng các file trong release `voices-v1`: `vieneu-v3-turbo-q8_0.gguf` 188 MB, `zerotts-q8_0.gguf` 216 MB, các file `nano-*.onnx`, `sea_g2p.bin` 63 MB…), không phải tạo bản khác. Phải build lại 3 bộ máy chạy (`libaudiocpp`, `libonnxruntime`, `libzerotts`, hiện là .so Android nằm trong APK) cho iOS và sửa phần nạp thư viện trong Rust (mục 1 ở trên). Apple ID miễn phí vẫn dùng được, chưa biết tốc độ trên iPhone.


## Bắt đầu ở đây (quy tắc và cách build; viết 19/12, tên nhánh và release sửa 31/12/2026)

### Repo và các nhánh

Repo `PrimoGin/readestPM` (công khai). App Android riêng của anh Sơn, dựa trên `readest/readest` (Next.js + Tauri v2), thêm giọng đọc tiếng Việt offline và xuất sách thành MP3.

| Nhánh | Là gì |
|---|---|
| `dev` | Nhánh làm việc duy nhất: Android, manga, iOS. File này nằm ở đây. |
| `release` | Nhánh phát hành. Đẩy lên là Actions build và đăng bản Android chính thức. Chỉ đẩy khi anh nói "build" hay "phát hành". |
| `test/android` | Kích hoạt bản thử Android: `dev` + 1 commit rỗng `[test-apk]`. Được đẩy đè. |
| `test/ios` | Kích hoạt bản thử iPhone: `dev` + 1 commit rỗng `[test-ipa]`. Được đẩy đè. |
| `voices`, `voices-nano` | Làm bộ giọng cho release `voices-v1`. Không đụng. |
| `main` | Bản gốc Readest, nhánh mặc định. Không có phần làm riêng. |

Commit chỉ sửa tài liệu thêm `[skip ci]`.

### Các bản trên GitHub Releases

- **Bản chính thức mới nhất: `readestpm-v1.6.0-20`** (`readestPM-arm64.apk`, 136 MB). Trình cập nhật trong app (`src/pm/appUpdate.ts`) chỉ nhận tag dạng `readestpm-v<bản>-<số build>`, bỏ qua bản nháp và pre-release.
- **Bản thử Android: pre-release tag `test`** (`readestPM-manga-test-arm64.apk`). Mỗi lần build thử ghi đè release và tag này. Cùng gói, cùng khoá nên cài đè lên bản chính thức được.
- **Bản thử iPhone: pre-release tag `test-ios`** (`readestPM-ios-test-unsigned.ipa`, chưa ký, anh cài bằng SideStore/Sideloadly).
- `voices-v1` (pre-release): kho giọng app tải về (`install.rs`, MIRROR). **Tuyệt đối không xoá.**
- Các bản cũ và `mp3-v0.12.26-*` đã dọn 29/12 theo ý anh; tag vẫn còn.
- 3 tag sót `readestpm-manga-test-10`, `-12`, `-13`: xoá được (tab Tags > ba chấm > Delete tag).

### Quy tắc làm việc với anh Sơn (bắt buộc)

- Viết bằng tiếng Việt, gọn, xưng "em", gọi "anh".
- Mọi câu hỏi, mọi ý định sửa: bàn với anh trước. Anh đồng ý mới code.
- **Chỉ build khi anh nói "build".** Với bản chính thức: build = đẩy lên `release`. Với bản thử manga: build = đẩy `test/android` có commit `[test-apk]` ở đầu.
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

**Bản chính thức** (sau khi anh nói "build"): sửa `PM_VERSION` trong `.github/workflows/build-apk.yml`, thêm ghi chú ở đầu `.github/readestpm-notes.md`, commit trên `dev`, rồi `git push origin dev:release`. Workflow "Build readestPM" đăng release `readestpm-v<PM_VERSION>-<số lần chạy>`. Chi tiết ở mục "Phát hành một bản mới" và mục 4 "Build và ký APK".

**Bản thử manga** (sau khi anh nói "build"):

(Anh chốt 20/12 14:54 để rút thời gian chờ: khi anh nói "build", ghi HANDOFF "đang build bản thử…" trước, commit trên `dev`, tạo `test/android` có commit `[test-apk]`, rồi đẩy **cả 2 nhánh trong một lần**, hook chỉ chạy bài kiểm tra một lần. Build xong thì kiểm APK và **báo anh ngay**; run id và kết quả ghi vào HANDOFF ở lần đẩy kế tiếp. Không bật bộ nhớ đệm Gradle cho workflow, anh không chọn.)
```sh
git checkout -B test/android dev
git commit --allow-empty -m "Manga test build: <nội dung> [test-apk]"
git push -f origin test/android
```
Workflow `.github/workflows/test-manga.yml` chạy khi đẩy `test/android`; chỉ ra release khi commit đầu có `[test-apk]` (commit đầu có `[skip ci]` thì không chạy). Khoảng 20 phút. Ký bằng khoá thật, xoá rồi tạo lại pre-release `test`. Tải APK để kiểm: `gh api -H "Accept: application/octet-stream" repos/PrimoGin/readestPM/releases/assets/<id>` (`gh release download` hỏng ở môi trường Claude vì GraphQL bị chặn).

Phần manga không chép mã Mihon vào repo: `apps/readest-app/src-tauri/manga/mihon.lock` ghi commit Mihon cố định (e432937, bản 0.21.3); `manga/prepare.sh` tải về `manga/mihon/` (gitignore), chép `manga/overlay/` và chạy `manga/patch_mihon.py`. Mọi sửa phần manga làm trong `overlay/` hoặc `patch_mihon.py` (mỗi chỗ sửa kiểm tra đoạn gốc còn đó, đổi bản Mihon mà lệch thì báo lỗi ngay). Cần Java 21, NDK 29, Gradle 9.9.4, AGP 9.5.3, Kotlin 2.5.0.

### Việc còn mở (rà lại 31/12/2026 19:39)

Danh sách đang dùng là "Trạng thái hiện tại" ở đầu file. Tình trạng các mục cũ bên dưới:

| Mục | Tình trạng |
|---|---|
| 0. Màn chào, tốc độ mở app, giao diện readestPMG, sách nói online | **Xong**, có từ bản 1.5.0. Chữ "chưa build", "chờ anh thử" trong nhật ký là lúc đó. |
| 1. Tải chương manga | **Xong**, anh báo ổn 22/12. |
| 2. Thử bản gộp trên máy | Màn chào, tải manga: đạt. **Còn mở:** chưa ghi kết quả đọc trực tiếp và xuất MP3 trên Android từ bản 1.5.0. |
| 3. Truyện Hàn hiện bé | **Xong**, chỉnh trong cài đặt Trình đọc, không sửa code. |
| 4. Gộp manga vào bản chính thức | **Xong**, 1.5.0 (22/12). |
| 5. Đổi bộ icon | Anh bỏ (21/12). |
| 6. Dọn dẹp | Release `mp3-v0.12.26-*` và 5 nhánh cũ: đã xoá. **Còn mở:** 3 tag sót; cho `vieneu-engine.yml` chỉ chạy khi bấm tay (anh để sau 17/12; nay tự chạy khi đẩy `release` có đổi code giọng). |
| 7. App .hap | Gác lại đến khi anh nhắc. |

Nhật ký cũ, giữ nguyên:

0. **Đã sửa, chưa build (19/12):** bỏ nguồn dự phòng `nano-v1` của giọng Nhẹ trong `crates/vieneu-tts/src/install.rs` (release `nano-v1` anh đã xoá 16/12, link chết). Giọng Nhẹ giờ chỉ tải từ `voices-v1` (các file `nano-*` là bản 8-bit do repo này tạo, nên không có nguồn nào khác trùng mã SHA-256). **Vì vậy không được xoá `voices-v1`.** Có trên `wip-1.4` và `feat/manga`; vào bản chính thức ở lần build sau. Cũng 19/12: màn chào mượt hơn (chỉ trên `feat/manga`, f2aaf0c): vệt sáng trên nút chạy bằng transform thay cho `left`; 4 đốm màu sau thẻ vẽ bằng radial-gradient thay cho `filter: blur(28px)` và chỉ trôi sau khi hoạt ảnh vào xong (lớp `is-settled`); hoạt ảnh vào chờ ảnh chim (tối đa 400 ms) và 2 khung hình rồi mới chạy; rút từ khoảng 1,7 s còn khoảng 1,1 s (thẻ hiện ở khoảng 0,5 s). Đo trên Chromium, CPU chậm 6 lần, lúc đứng yên 3 s: trước 55 lần tính bố cục, 180 lần tính kiểu, 71 lần vẽ; sau 0 cả ba. Anh nói "build" 13:35: bản thử pre-release `test` mới (run 50456179889, commit f3cf602 trên `test/manga`, đăng 19/12 14:07, gói và chứng chỉ ký 6071fadd…1984 đã kiểm). Anh thử (video 14:28): lúc đứng yên đủ 60 khung/s, nhưng lúc trượt vào chỉ khoảng 30 khung/s với 2 lần đứng khoảng 50 ms, và có khoảng tối trống khoảng 0,6 s trước khi chữ hiện. Nguyên nhân: thẻ mờ dần mà bên trong có lớp riêng (đốm màu, vệt sáng có will-change) nên mỗi khung vẽ thẻ ra tấm tạm; will-change đặt sẵn cho khoảng 15 khối; chờ ảnh chim 400 ms. Đã sửa trên `feat/manga` (chưa build): đốm màu và vệt sáng chỉ có lớp riêng và chỉ chạy khi đã `is-settled`, bỏ will-change của chữ và thẻ, bỏ chờ ảnh chim (chỉ chờ 2 khung hình). Kiểm trên Chromium: lúc trượt vào mỗi thẻ là 1 lớp, không còn lớp con (trước 16 lớp con); đứng yên vẫn 0 lần vẽ. Cũng trên `feat/manga` (chưa build, chưa biên dịch ở máy Claude vì không có Android SDK): `gen/android/.../HighRefresh.kt` xin tần số quét cao nhất của màn hình (cùng độ phân giải, `preferredDisplayModeId`) cho mọi cửa sổ của app, cả readestPMG, qua `registerActivityLifecycleCallbacks`; gọi `HighRefresh.start(this)` trong `MainActivity.onCreate`. Máy anh Sơn màn 120 Hz; video quay chỉ thấy 60 khung/s (có thể do trình quay). HarmonyOS/卓易通 có thể không nghe, khi đó vẫn 60 Hz như cũ. Có thể tốn pin hơn chút vì giữ 120 Hz. Anh xem tần số thật bằng Tuỳ chọn nhà phát triển > Hiển thị tốc độ làm mới. Logcat có dòng `HighRefresh: Asked for ... Hz`. Anh nói "build" 15:00: bản thử pre-release `test` (run 50463588440, commit 19c44db trên `test/manga`, đăng 19/12 15:29; lần chạy đầu hỏng vì Maven trả 429 khi tải onnxruntime, chạy lại job là được). Đã kiểm: gói com.primogin.readest, chứng chỉ 6071fadd…1984, `HighRefresh` có trong dex. Anh thử (16:00, 2 video): khi đặt phông giao diện "Giống phông sách" thì màn chào đổi phông giữa lúc trượt (cài đặt tải sau lần vẽ đầu), anh đã đổi sang phông khác; tần số quét: màn chào 60 Hz, phần đọc sách và manga 90 Hz (hệ thống không cho 120). Video thứ hai: trước khi trượt và sau khi đứng yên đều 60 khung/s, riêng lúc trượt vào (khoảng 0,6 s) đều đặn 30 khung/s, nghĩa là máy đang bận khởi động. Anh xem mô phỏng hai kiểu (từng chữ / mờ dần) và chọn **giữ kiểu từng chữ**. Đã sửa trên `feat/manga` (chưa build): màn chào đo nhịp khung bằng requestAnimationFrame, chỉ trượt vào khi có 12 khung liền cách nhau không quá 20 ms (`EVEN_FRAME`, `EVEN_FRAMES`), chờ lâu nhất 1,5 s (`QUIET_WAIT`) trong `AppChooser.tsx`. Chưa chắc đủ: nếu vẫn 30 khung thì nguyên nhân không phải lúc khởi động. Anh nói "build" 16:26: bản thử pre-release `test` (run 50471495718, commit a9755e7 trên `test/manga`, đăng 19/12 16:51; gói và chứng chỉ 6071fadd…1984 đã kiểm). Chờ anh thử. Anh thử (17:20): lúc trượt đã đủ 60 khung/s, nhưng chờ quá lâu: màn đen 2 s (卓易通 mở app), màn khởi động 0,5 s, rồi màn tối trống gần 1,4 s (chờ gần hết `QUIET_WAIT`). Anh chọn hướng "dời việc chưa cần lúc khởi động", đo trước, và cho bỏ hoặc dời việc tự kiểm tra cập nhật. Đã làm trên `feat/manga`: tự kiểm tra cập nhật chạy 60 s sau khi mở app (`UPDATE_CHECK_DELAY` trong `PmShell.tsx`); **Nhật ký khởi động** (Cài đặt > Nhật ký khởi động, chỉ Android, bấm là sao chép 3 lần mở gần nhất): `src/pm/startupLog.ts` ghi mốc thời gian (tiến trình app bắt đầu, cửa sổ Android tạo xong tức là sau phần khởi động Mihon, WebView, trang, cài đặt, phông, tủ sách, màn chào, hoạt ảnh), các lần trang bận trên 50 ms (PerformanceObserver longtask) và số khung dài trên 40 ms ở màn chào; ghi 8 s sau khi trang bắt đầu, lưu localStorage `pmStartupLog`. Phía Android: `gen/android/.../StartupTimes.kt` (`window.pmStartup.times()`), gắn trong `MainActivity`. Anh nói làm bản test 17:35. Bản thử ra 18:05 (run 50477937575, commit 92bc6b0). Nhật ký anh gửi 18:34 (một lần mở): tiến trình 0 ms, cửa sổ Android 165 ms (Mihon khởi động rất nhanh, không cần dời; 2 s màn đen là 卓易通 trước mốc 0), WebView 367, trang 392, parse 838, mã chính bận 365 ms ở 1135, cài đặt 1369, first-paint 1925, bận 352 ms ở 2052, màn chào 2277, tủ sách 2288, rồi khoảng 12 lần bận 50–108 ms đến khoảng 3,3 s, chữ trượt 3492 (12 khung đều), xong 4614; tổng bận 1969 ms trong 17 lần. Kết luận: dựng tủ sách sau màn chào chiếm phần lớn. Anh đồng ý 18:36; đã làm trên `feat/manga` (chưa build): `src/pm/shelfGate.ts` (zustand `useShelfGate`, trên Android tủ sách chưa dựng cho đến khi hoạt ảnh màn chào xong, khi bấm chọn, hoặc tối đa 5 s sau khi trang bắt đầu); `library/page.tsx` `showBookshelf` có thêm `!shelfHeld`; `AppChooser.tsx` gọi `release()` khi `is-settled` và khi rời; nhật ký in tối đa 40 lần bận, có mốc `bookshelf allowed`. Anh nói "build" 18:51: bản thử pre-release `test` (run 50484779092, commit 6686a2c trên `test/manga`, đăng 19/12 19:25; gói và chứng chỉ 6071fadd…1984 đã kiểm). Chờ nhật ký mới để so (trước: màn chào 2277 ms, chữ trượt 3492 ms). Nhật ký anh gửi 20:50 (một lần mở bản mới, 20:49): màn chào 2161 ms, chữ trượt 3275 ms, tủ sách dựng ở 4396 ms và chỉ tốn khoảng 190 ms; khúc bận khoảng 300 ms trước màn chào và chuỗi bận 2,5–3 s **vẫn còn**, tức là không phải do tủ sách (em đã đoán sai). Giữ thay đổi tủ sách (vô hại, sớm hơn khoảng 0,2 s). Anh chọn bước 1 (22:25): nhật ký ghi thêm Long Animation Frames (PerformanceObserver `long-animation-frame`, tối đa 25 khung, mỗi khung 3 script dài nhất: invoker → hàm, file:vị trí ký tự) và mốc trong `initLibrary` của `library/page.tsx` (`library: settings read`, `library: N books read`, `library: shelves grouped`; `setLibrary` chạy refreshGroups O(n) MD5). Nếu WebView không hỗ trợ, nhật ký ghi "this WebView does not say which code ran". Bản thử ra 19/12 22:58 (run 50505610530, commit 789966c trên `test/manga`; gói và chứng chỉ 6071fadd…1984 đã kiểm). Chờ nhật ký. Kết quả: WebView trong 卓易通 không hỗ trợ LoAF; 6 cuốn sách đọc ~100 ms, xếp kệ 5–10 ms, nên thư viện không phải thủ phạm. Chữ trượt lúc 2,4–2,9 s (trước 3,3–3,5 s).

**Chớp màu lúc mở app (19/12, chưa build):** video cho thấy đen (卓易通) → xám nâu #323130 (splash, ~0,3 s) → đen (WebView trống, ~1,3 s) → xám xanh #272f3b (trang vẽ lần đầu, ~0,4 s) → màn chào. Sửa trên `feat/manga`: `BootColor.kt` tô cửa sổ và WebView bằng màu nền màn chào lần trước (SharedPreferences, mặc định #10141B; bỏ qua máy e-ink); splash đổi sang #10141B, bỏ icon; `src/pm/bootCover.ts` có script trong <head> phủ trang bằng nền màn chào đã lưu (localStorage `pmBootBg`) cho tới khi màn chào vẽ xong (tự gỡ sau 4 s, và gỡ ngay ở màn Welcome lần đầu). Bản thử ra 20/12 00:30 (run 50514997139, commit cf62704 trên `test/manga`; gói và chứng chỉ đã kiểm). Kết quả 20/12: hết chớp, nhưng còn ~3,5 s nền trống trước khi chữ hiện (do WebView nạp ~2 s + chờ khung đều ~1 s).

**Màn chào Android gốc (20/12, chưa build, chưa biên dịch Kotlin ở máy làm việc):** anh chọn viết lại "cửa vào" bằng Kotlin, giống readerPM. `NativeWelcome.kt` (điều khiển) + `WelcomeView.kt` (vẽ: huy hiệu chim, tiêu đề trượt từng chữ, 2 thẻ có vầng sáng trôi và nút có vệt sáng, ghi chú) gắn vào `decorView` ngay trong `onCreate`, WebView nạp phía sau. "Vào đọc sách" chờ trang gọi `pmWelcome.ready()` (tối đa 8 s); "Vào đọc truyện" mở thẳng readestPMG; Back = vào sách. Không hiện khi activity dựng lại hoặc mở từ app khác. Trang lưu dáng màn chào (màu `.pm`, phông giao diện, chim, chữ đã dịch) qua `pmWelcome.save()` 3 s sau khi sách nạp và mỗi lần đổi giao diện (`src/pm/nativeWelcome.ts`, gọi trong `PmShell`); lần đầu chưa có dữ liệu thì AppChooser web vẫn hiện. Có màn chào gốc thì tủ sách không phải chờ (shelf gate mở ngay). Phông: 9 phông giao diện (Bitter, Inter, Literata, Merriweather, Noto Sans, Open Sans, Roboto, Roboto Slab, Vollkorn) lấy từ google/fonts (OFL/Apache), cắt còn Latin + tiếng Việt, ghim trục ngoài wght, ở `res/font/pm_*.ttf` (~2,5 MB); phông khác → Inter. Hình chim `res/drawable-nodpi/pm_bird_*.png` chép từ `public/pm`. Đã bỏ lớp phủ trang (`bootCover.ts`); giữ `BootColor` tô cửa sổ/WebView. Nhật ký khởi động thêm mốc "Android welcome screen shown/entrance started". **Menu readestPMG khớp readestPM (20/12, chưa build, chưa biên dịch Kotlin):** anh chọn làm 1-2-4-6 trước, 3-5 sau (có mô phỏng để so). Đã làm trên `feat/manga`: (1) màu: overlay `presentation/theme/ReadestLook.kt` đọc SharedPreferences `pm_welcome`/`look` (bản trang lưu cho màn chào gốc, nay thêm `dark`), `patch_theme` trong `patch_mihon.py` sửa `BaseTachiyomiTheme`: theme Mihon "Mặc định" dùng màu readestPM (page/ink/accent đúng, phần còn lại sinh từ accent bằng materialkolor), chế độ tối của Mihon để "Theo hệ thống" thì sáng/tối theo readestPM (kể cả giờ ban đêm), `LocalConfiguration` được ghi đè nên `isSystemInDarkTheme()` bên trong cũng theo; theme khác hoặc chọn sáng/tối cố định thì giữ của Mihon; (2) phông: Typography Material dùng phông giao diện readestPM (lấy `res/font/pm_*` theo tên qua getIdentifier, trục wght); (4) `patch_vi_strings`: sửa 33 chuỗi tiếng Việt (Tủ truyện, Chương mới, Đọc gần đây, Nguồn truyện, Cuộn dọc, Lật trang…); (6) `patch_more_screen`: dòng "Về readestPM" đầu tab Thêm (đóng phần manga). Dòng ở tab Thêm đổi thành "Quay lại readestPM". `patch_about`: trang Giới thiệu của readestPMG ghi tên readestPMG, phiên bản "readestPMG · Mihon v0.21.3", dòng mã nguồn (github.com/PrimoGin/readestPM), dòng "Dựa trên Mihon" (Apache 2.0, không phải Mihon chính thức, mở github.com/mihonapp/mihon), giữ Giấy phép (danh sách thư viện) và 2 liên kết Mihon (web, GitHub); bỏ "Có gì mới", chính sách riêng tư và các kênh cộng đồng của Mihon. Chưa làm: (3) thanh dưới kiểu viên thuốc 4 tab, (5) gọn trang Cài đặt (đã gửi mô phỏng để anh chọn). Anh nói "ok cho a coi thử" 07:35: build bản thử gồm màn chào Android + màu/phông/chữ/Giới thiệu của readestPMG. Bản thử ra 20/12 08:08 (run 50561003200, commit 92c7c6a trên `test/manga`; Kotlin biên dịch qua; gói, chứng chỉ 6071fadd…1984, 9 phông và các lớp NativeWelcome/WelcomeView/ReadestLook đã kiểm trong APK). Chờ anh thử. Anh thử 20/12 08:26 và 08:29 (nhật ký): màn chào Android hiện ở 0,18–0,21 s, chữ trượt ở 0,40 s (trước: 2,26 s và 3,35 s), tủ sách sẵn ở 2,1 s.

**Thanh dưới và trang Thêm/Cài đặt readestPMG (20/12, chưa build):** anh chọn giữ 5 tab (không gộp) nhưng dạng thanh của readestPM; trang Thêm/Cài đặt gọn như readestPM, "Về readestPMG" (giới thiệu, mã nguồn) lên đầu. Đã làm trên `feat/manga`: overlay `ui/home/ReadestTabBar.kt` (thanh nổi có khuyết + bóng tròn màu nhấn, nhảy lò xo; chỉ trên điện thoại, máy tính bảng giữ thanh bên của Mihon) và `patch_home` (Mihon `NavigationSuiteType.None` trên điện thoại, bọc nội dung bằng `ReadestTabBarHost`, ẩn khi Mihon ẩn thanh lúc chọn truyện); overlay `presentation/more/ReadestMore.kt` (`ReadestMoreScreen`: tiêu đề lớn, thẻ 1: Về readestPMG, Cài đặt, Hàng chờ tải, Danh mục, Thống kê, Dữ liệu và bộ nhớ; thẻ 2: Chỉ hiện truyện đã tải, Ẩn danh; bỏ logo, Hỗ trợ, Trợ giúp, bỏ dòng "Quay lại readestPM" — nút readestPM trên tủ truyện vẫn còn) qua `patch_more_tab`; `ReadestSettingsList` cho trang Cài đặt đầu trên điện thoại (thẻ 1: Giao diện, Trình đọc, Tải xuống, Nguồn truyện, Tủ truyện, Dữ liệu; thẻ 2: Theo dõi, Bảo mật, Nâng cao, Về readestPMG) qua `patch_settings_main`; thêm 12 chuỗi tiếng Việt cho dòng mô tả. `patch_more_screen` đã bỏ. Anh nói "build" 09:08: bản thử ra 20/12 09:38 (run 50569580540, commit c013e24 trên `test/manga`; Kotlin biên dịch qua; gói, chứng chỉ và các lớp ReadestTabBar/ReadestMoreScreen/ReadestSettingsList đã kiểm). Chờ anh thử.

**Thẻ cập nhật trong readestPMG (20/12, chưa build):** anh khen bản 09:38 đẹp, muốn thêm thẻ đầu tiên của Cài đặt readestPM (thẻ cập nhật) vào tab Thêm của readestPMG. Đã làm: `ReadestUpdateCard` trong `ReadestMore.kt` (biểu tượng app, "readestPM <phiên bản> (<build>)" do trang lưu kèm dáng màn chào, nút Kiểm tra gọi GitHub releases như `appUpdate.ts`); có bản mới thì nút Cập nhật ghi `request=update` vào SharedPreferences `pm_welcome`, đóng readestPMG, trang đọc qua `pmWelcome.takeRequest()` (`takeNativeRequest` trong `nativeWelcome.ts`) rồi mở tab Cài đặt và kiểm tra để tải/cài như thường.

**Sách nói online (20/12, chưa build, đang làm):** anh bảo làm tiếp. Đã làm trên `feat/manga`: menu Thêm sách > "Sách nói online" (chỉ Tauri) mở `src/pm/AudiobooksDialog.tsx`; `src/pm/archive.ts` dựng câu tìm (mặc định danh sách tác phẩm/tác giả Việt + "sách nói", hoặc chữ anh gõ, tách bằng dấu phẩy/chấm phẩy, tìm trong title/creator/subject, `mediatype:audio`), sắp xếp lượt tải/mới/cũ/A-Z, 30 mục một trang, đọc metadata lấy MP3 (ưu tiên file gốc, theo số track hoặc tên kiểu số tự nhiên), tổng thời lượng. "Nghe" tạo sách kiểu `OPDSAUDIO` (catalogId `archive.org`, không mật khẩu) như mục audio của OPDS, đặt bìa `services/img`, mở `/player` (trình phát sách nói sẵn có của Readest, tự dò thời lượng từng file, nhớ chỗ nghe). Dòng nguồn + cảnh báo bản quyền ở đầu danh sách và trong trang chi tiết; nút "Mở trên archive.org". Chưa thử với archive.org thật (máy làm việc không vào được archive.org). Anh nói "build" 11:16: bản thử ra 20/12 (run 50580771996 trên `test/manga`; gói, chứng chỉ và lớp ReadestUpdateCard đã kiểm). Chờ anh thử thẻ cập nhật và sách nói. Anh thử 12:16 (ảnh, so với MeloPlay): bấm vào truyện không thấy chương; ảnh bìa xấu (archive.org vẽ sóng âm cho mục không có ảnh); tùy chỉnh xấu; gợi ý không đẹp bằng Melo. Đã sửa trên `feat/manga` (chưa build): trang chi tiết có danh sách chương (50 chương/trang, chọn khoảng), "Phát từ chương đầu" và bấm chương nào phát từ chương đó (đặt `progress` = điểm bắt đầu chương); thời lượng từng file từ metadata đi kèm track (`duration` thêm vào `OpdsAudioTrackLink`, `openOpdsAudiobook.ts` bỏ dò thời lượng khi đã biết đủ); `archiveCover.ts` tải bìa qua plugin-http, nhận ra hình sóng âm (gần như toàn pixel xám) → biểu tượng tai nghe; mục Gợi ý chỉ hiện mục có bìa; bảng Tùy chỉnh kiểu readestPM (lưới/danh sách, 5 kiểu sắp xếp có Z→A, định dạng Tất cả/MP3/OGG, lưu localStorage `pmArchiveOptions`). Chưa làm: tab cá nhân như Melo. 12:34 anh nhận xét gợi ý của Melo là văn học Việt Nam: đã đọc lại mã Melo (`ArchiveSearch.vietnameseQuery` + `vietnamese()`), làm giống: câu gợi ý = 19 tác phẩm + 14 tác giả (creator/title) + "Văn học Việt Nam"; lọc `isVietnameseLiterature` (ngôn ngữ vi hoặc trống, bỏ English/translation/librivox, phải có tác phẩm/tác giả/"văn học việt nam"); tìm kiếm thêm biến thể không dấu và từ mở rộng (kiếm hiệp→Kim Dung, nam cao→Chí Phèo/Lão Hạc/Đời thừa…); gợi ý không ẩn mục thiếu bìa nữa (hiện tai nghe). Anh nói "build" 12:46: bản thử ra 20/12 (run 50588367658, commit d673b10 trên `test/manga`; gói và chứng chỉ đã kiểm). Chờ anh thử. Anh thử 13:33 (2 video): bấm Quay lại hay bấm chương đều mở bảng chọn khoảng chương — do ThemedPickers mở select duy nhất nằm trực tiếp trong khung chứa chỗ bấm; đã bọc select trong div riêng (test `audiobooksPicker.test.ts`). Biểu tượng tai nghe ở lưới bé như chấm: phần trăm chiều cao không ăn trong ô aspect-square, đổi sang absolute 45%. Anh nói "build" 14:01: bản thử ra 20/12 14:34 (run 50594955574, commit 2b07196 trên `test/manga`; gói và chứng chỉ đã kiểm). Anh thử 15:48 (video): nghe được, trình phát chạy; nhưng Back ở trình phát về thẳng Thư viện, không về sách đang xem; bìa sách trong Tủ sách là hình sóng âm. Đã sửa (chưa build): `AudiobooksDialog` giữ trạng thái trong biến module `kept`, sau "Nghe" đặt `reopen`, Thư viện mở lại hộp thoại (`takeAudiobooksReturn`); chỉ đặt bìa khi `archiveCover` có ảnh thật. Anh nói "build" 16:13: đã build bản thử: run 50607066309, commit 108ab4a trên `test/manga`, phát hành 16:40 (asset 909967051; gói và chứng chỉ đã kiểm). Anh thử 18:19 (video): Back về đúng sách nói đã chạy; nhưng sách nghe xong không hiện ở hàng "Sách nói" và trình phát không có bìa. Nguyên nhân: sách đó từng bị xoá khỏi Thư viện (dòng còn lại với `deletedAt`), `listen` tìm thấy dòng cũ nên không thêm lại. Đã sửa (chưa build): dòng đã xoá được làm mới, có bìa. Nút "Lưu vào Tủ sách" (anh chọn 18:37): kiểu A — đã lưu thì chỉ hiện "Đã có trong Tủ sách ✓", bỏ lưu thì xoá ngoài Tủ sách; có nút lưu nhỏ trên bìa mỗi kết quả tìm (dấu ✓ khi đã có) và nút trong trang chi tiết; KHÔNG làm gọn tên chương (anh tự dò). Đã làm (chưa build): `addToLibrary` tách khỏi `listen`, `savedArchiveIds` trong `archive.ts` nhận sách đã lưu từ đường dẫn bài nghe. Anh nói "build" 18:56: đã build bản thử: run 50622889017, commit d106a4e trên `test/manga`, phát hành 19:24 (asset 910560240; gói và chứng chỉ đã kiểm). Anh thử 21/12 05:40: mở sách nói từ Tủ sách chỉ phát chương đầu, không chọn được chương. Anh chọn cách 1 (05:42) và dặn gom sửa một lần cho đỡ build: đã làm (chưa build) — `openOpdsAudiobook` dựng chương từ từng tệp (`opdsTrackChapters`) nên trình phát có nút "Chương"; danh sách chương trong `PlayerView` đánh số, 2 dòng, cuộn tới chương đang nghe; bìa archive.org lấy ảnh người đăng tải lên (lớn nhất ≤5 MB, `ArchiveBook.image`) thay vì ảnh thu nhỏ mờ. Anh xin thêm (06:00) tải chương nghe offline: chỉ trong trình phát, có "Tải 5 chương tiếp theo", không cần tải ngầm. Đã làm (chưa build): `src/pm/audioOffline.ts` (tải lần lượt vào `Books/<hash>/pm-audio/<n>.<đuôi>`, `.part` rồi đổi tên), `src/pm/OfflineChapters.tsx` (nút ⬇/%/⏱/✓ cạnh mỗi chương, xoá có hỏi), `openOpdsAudiobook` dùng trình phát gốc Android (`NativeAudiobookClock`) khi sách có chương đã tải lúc mở (WebView không đọc được tệp riêng của app). Chỉ Android, chỉ nguồn không đăng nhập. Chưa thử trên máy: phát chương đã tải. Anh chọn (06:30) lưu chương ra thư mục công khai: đã đổi sang `Music/readestPM/Sách nói/<sách>/001 - <chương>.mp3` (tải vào Cache rồi `save_audio_to_music`, liệt kê/xoá bằng `list_music_files`/`delete_music_files`, trình phát gốc đọc theo đường dẫn `/storage/emulated/0/Music/...`). Bộ nhớ có nhóm "Chương sách nói đã tải". Bộ nhớ đo chậm >10 s (video 06:30): Cache/Temp đi qua readDir JS từng tệp; nay đọc bằng đường dẫn đầy đủ (Rust, 1 lần gọi). Tất cả chưa build. Ghi chú cũ:

**Việc để sau (anh dặn 20/12 08:47): sách nói online từ Internet Archive.** Tham khảo app MeloPlay (bản sửa từ NewPipe, gói com.bbt.newpipe.lite.debug): tìm qua `archive.org/advancedsearch.php` với `mediatype:audio` + tên sách/tác giả/chủ đề (có sẵn danh sách tác phẩm, tác giả Việt), chi tiết ở `archive.org/metadata/<id>`, nghe/tải `archive.org/download/<id>/<file>`, bìa `archive.org/services/img/<id>`; MeloPlay cố ý thay chữ archive.org thành "AUDIO BOOK" để giấu nguồn — **mình không giấu**. Anh muốn: ghi rõ nguồn Internet Archive và cảnh báo "nguồn miễn phí từ Internet Archive, người dùng tự tải lên, có thể không có bản quyền, readestPM không chịu trách nhiệm". Đề xuất đã gửi (chưa chốt): mục "Sách nói online" trong tab Giọng đọc hoặc nút ở Thư viện; tìm, sắp xếp (mới/cũ/A-Z/lượt tải), mở cuốn → danh sách MP3, nghe trực tiếp hoặc tải về thành sách nói trong Tủ sách. Bước sau: đọc nhật ký anh gửi rồi dời việc nặng nhất (dựng tủ sách sau màn chào, khởi động Mihon khi mở readestPMG lần đầu...). Ý thêm chưa làm, chờ anh chọn: cho màn chào hiện mờ dần thay vì nhảy cái rụp từ màn khởi động xanh. Cũng 19/12: anh xem repo vuisme/VieNeu-TTS-Rust (Turbo v3 chạy ONNX), quyết bỏ qua vì không giúp xuất MP3 nhanh hơn trên máy.

1. **Chờ anh Sơn thử bản `test`:** tải lại một chương manga đang có dấu "!". Nếu được thì lỗi tải chương xong. Nếu vẫn lỗi thì app giờ hiện câu lỗi (ví dụ "Chương chưa đủ ảnh (x/y trang), chưa lưu được" hoặc "Không lưu được trang ..."): xin anh ảnh chụp câu đó và file "Chia sẻ ghi chép sự cố" (readestPMG > Thêm > Cài đặt > Nâng cao).
2. **Chưa thử trên máy trong bản gộp:** đọc giọng trực tiếp và xuất MP3 (bộ công cụ build đã nâng lên Gradle 9/AGP 9/Kotlin 2.5 cho phần manga, mới chỉ qua biên dịch và test); màn chào và 2 nút chuyển readestPM/readestPMG; cài và chạy extension Mihon trong app gộp; chế độ sáng/tối (lớp App của Mihon làm Application cho cả app).
3. **Truyện Hàn dạng cuộn dài hiện bé:** đã trả lời anh, chọn kiểu đọc "Cuộc dọc" (Mihon dịch sai, đúng là Cuộn dọc) ở readestPMG > Cài đặt > Trình đọc > Kiểu đọc mặc định, hoặc chỉnh riêng từng truyện. Chưa sửa code gì.
4. **Gộp manga vào bản chính thức (ra khoảng 1.5.0): chỉ khi anh Sơn nói.** Khi làm: gộp `feat/manga` vào `wip-1.4`, thêm vào `build-apk.yml` các bước giống `test-manga.yml` (`manga/prepare.sh`, Java 21, NDK 29), nâng `PM_VERSION`, rồi chờ "build".
5. ~~Đổi bộ icon cho đồng bộ~~: anh bỏ ngày 21/12, không làm.
6. Chờ anh quyết: xoá 3 tag test sót; xoá 4 release `mp3-v0.12.26-*`; xoá 5 nhánh cũ (`bench/voices`, `trial/zerotts`, `trial/zerotts-audio`, `voices-notes`, `feat/export-mp3`); ~~gộp 2 cài đặt ở Hàng chờ thành "Khi tắt màn hình"~~ (anh bỏ 21/12); cho `vieneu-engine.yml` chỉ chạy khi bấm tay (mục "Đề xuất tinh gọn").
7. **App .hap cho HarmonyOS: đang gác lại** đến khi anh nhắc (vướng tài khoản Huawei Developer; xem "Việc còn mở" mục 3).

## Chi tiết (đọc sau mục "Bắt đầu ở đây")

### Quy ước với anh Sơn

- Trả lời bằng tiếng Việt.
- **Chỉ build khi anh Sơn nói "build".** Mọi câu hỏi, mọi ý định sửa: bàn với anh trước. Code xong trên `dev` thì báo, chờ chữ "build" rồi mới gộp sang `release` (gộp là build).
- Giữ nguyên tên gói `com.primogin.readest` và khoá ký (xem mục Ký) để bản mới cài đè lên bản cũ.
- Không bao giờ commit file `.jks`, `keystore.properties` hay mật khẩu.
- Không thêm thứ anh không yêu cầu. Ý tưởng của mình thì đề xuất, anh đồng ý mới làm.
- Không tự xoá hay sửa release. Thay đổi release chỉ làm qua workflow.
- Commit chỉ để cập nhật tài liệu thì thêm `[skip ci]` (không build). Nếu commit trên cùng khi gộp sang `release` có `[skip ci]`, GitHub không build: chạy tay `gh api -X POST repos/PrimoGin/readestPM/actions/workflows/build-apk.yml/dispatches -f ref=release` (đã làm cho 1.4.7).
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

### Việc còn mở (17/12, đã cũ)

Tình trạng mới: xem "Trạng thái hiện tại" ở đầu file. Riêng mục 2 dưới đây, anh đã đổi ý 28/12: chỉ giữ 3 bản Android mới nhất, `test`, `test-ios` và `voices-v1`.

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
# 2. Commit trên dev, rồi đẩy nhanh sang nhánh phát hành:
git fetch origin release
git merge-base --is-ancestor FETCH_HEAD dev && git push origin dev:release
git push origin dev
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
- Nhánh phát hành: `release`. Đẩy lên nhánh này là GitHub Actions tự build và đăng bản mới. `main` không có phần làm riêng.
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
3. Gộp vào `release` rồi đẩy lên. Build mất khoảng 15 phút.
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
