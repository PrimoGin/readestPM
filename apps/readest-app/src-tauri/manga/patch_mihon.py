#!/usr/bin/env python3
"""Turns a clean Mihon checkout into readestPMG, the manga part of readestPM.

Usage: patch_mihon.py <mihon dir> <mihon version name>

Run by prepare.sh after it has copied overlay/ over the checkout. Every edit
checks that the text it changes is there, so a newer Mihon that moved things
fails here, loudly, and not later in the build.
"""
import re
import sys
from pathlib import Path

NAME = "readestPMG"


def fail(msg: str) -> None:
    sys.exit(f"patch_mihon: {msg}")


def sub_once(text: str, pattern: str, repl: str, what: str, flags: int = re.S) -> str:
    new, n = re.subn(pattern, repl, text, count=1, flags=flags)
    if n != 1:
        fail(f"could not find {what}")
    return new


def patch_manifest(root: Path) -> None:
    path = root / "app/src/main/AndroidManifest.xml"
    text = path.read_text()

    # readestPM's own <application> sets the icon, name, theme and the rest; the
    # manga part keeps only its Application class (Mihon starts its database,
    # sources and downloads there).
    text = sub_once(text, r"<application\b[^>]*>", '<application android:name=".App">', "<application>")

    # One launcher icon: readestPM's. The manga part opens from its Manga button.
    text = sub_once(
        text,
        r'(<activity\s+android:name="\.ui\.main\.MainActivity")(.*?)>\s*<intent-filter>\s*'
        r'<action android:name="android\.intent\.action\.MAIN" />\s*'
        r'<category android:name="android\.intent\.category\.LAUNCHER" />\s*</intent-filter>',
        rf'\1\n            android:label="{NAME}"\2>',
        "MainActivity's launcher entry",
    )
    # Launcher shortcuts only work on a launcher activity.
    text = sub_once(
        text,
        r'\s*<!--suppress AndroidDomInspection -->\s*<meta-data\s+android:name="android\.app\.shortcuts"\s+'
        r'android:resource="@xml/shortcuts" />',
        "",
        "the shortcuts entry",
    )

    # Leave sharing text and the system's "app settings" link to readestPM.
    text = sub_once(
        text,
        r'\s*<intent-filter>\s*<action android:name="android\.intent\.action\.SEND" />\s*'
        r'<category android:name="android\.intent\.category\.DEFAULT" />\s*'
        r'<data android:mimeType="text/plain" />\s*</intent-filter>',
        "",
        "DeepLinkActivity's share entry",
    )
    text = sub_once(
        text,
        r'\s*<intent-filter android:label="@string/app_settings">\s*'
        r'<action android:name="android\.intent\.action\.APPLICATION_PREFERENCES" />\s*'
        r'<category android:name="android\.intent\.category\.DEFAULT" />\s*</intent-filter>',
        "",
        "DeepLinkActivity's settings entry",
    )

    # readestPM declares androidx's FileProvider already.
    text = sub_once(
        text,
        r'(<provider\s+android:name=)"androidx\.core\.content\.FileProvider"(\s+android:authorities="\$\{applicationId\}\.provider")',
        r'\1".util.storage.MangaFileProvider"\2',
        "Mihon's file provider",
    )

    # The theme and back gesture that Mihon set for its whole app now go on
    # each of its screens, since the app-wide ones are readestPM's.
    def fix_activity(match: re.Match) -> str:
        tag = match.group(0)
        if "android:theme=" not in tag:
            tag = tag.replace("<activity", '<activity\n            android:theme="@style/Theme.Tachiyomi"', 1)
        if "android:enableOnBackInvokedCallback=" not in tag:
            tag = tag.replace("<activity", '<activity\n            android:enableOnBackInvokedCallback="true"', 1)
        return tag

    text, n = re.subn(r"<activity\b[^>]*>", fix_activity, text)
    if n < 5:
        fail(f"expected Mihon's activities, found {n}")

    path.write_text(text)


def patch_name(root: Path) -> None:
    # The app's own app_name (readestPM) would win over Mihon's in the merged
    # app, so the manga part gets a string of its own.
    strings_dir = root / "i18n/src/commonMain/moko-resources"
    base = strings_dir / "base/strings.xml"
    text = base.read_text()
    text = sub_once(
        text,
        r'<string name="app_name" translatable="false">Mihon</string>',
        f'<string name="manga_app_name" translatable="false">{NAME}</string>',
        "Mihon's app_name",
    )
    base.write_text(text)
    for f in strings_dir.glob("*/strings.xml"):
        if f == base:
            continue
        t = f.read_text()
        t2 = re.sub(r'\s*<string name="app_name"[^>]*>.*?</string>', "", t)
        if t2 != t:
            f.write_text(t2)

    count = 0
    for f in root.rglob("*.kt"):
        if "/build/" in str(f):
            continue
        t = f.read_text()
        if "MR.strings.app_name" in t:
            f.write_text(t.replace("MR.strings.app_name", "MR.strings.manga_app_name"))
            count += 1
    if count == 0:
        fail("found no use of MR.strings.app_name")


def patch_settings(root: Path) -> None:
    # readestPM's gradle files include Mihon's modules; Mihon's own build entry
    # points must not be picked up as a second build.
    for name in ("settings.gradle.kts", "build.gradle.kts", "gradle.properties"):
        p = root / name
        if p.exists():
            p.rename(root / (name + ".mihon"))


# Options that apply to the whole app. A library's consumer rules may not set
# them, so they are taken out here; readestPM's own app rules set the one that
# matters (-dontobfuscate, see gen/android/app/manga.pro).
GLOBAL_RULES = re.compile(
    r"^\s*-(dontobfuscate|dontoptimize|dontshrink|dontpreverify|optimizationpasses|"
    r"optimizations|allowaccessmodification|repackageclasses|flattenpackagehierarchy|"
    r"printmapping|printseeds|printusage|printconfiguration|applymapping|obfuscationdictionary|"
    r"classobfuscationdictionary|packageobfuscationdictionary|useuniqueclassmembernames|"
    r"overloadaggressively|keepattributes\s+\S*SourceFile)\b.*$",
    re.M,
)


def patch_proguard(root: Path) -> None:
    path = root / "app/proguard-rules.pro"
    text = path.read_text()
    if "-dontobfuscate" not in text:
        fail("Mihon's proguard-rules.pro no longer has -dontobfuscate; check gen/android/app/manga.pro")
    removed = GLOBAL_RULES.findall(text)
    path.write_text(GLOBAL_RULES.sub("", text))
    print(f"proguard: moved out global options {sorted(set(removed))}")


def patch_main_activity(root: Path) -> None:
    path = root / "app/src/main/java/eu/kanade/tachiyomi/ui/main/MainActivity.kt"
    text = path.read_text()
    # Mihon closes its main screen at once when it is not the first screen of
    # the task (a guard for being started again from the launcher). In
    # readestPM it always opens on top of readestPM's own screen, from the
    # Manga button, so the guard would close it every time. Back then returns
    # to readestPM's library.
    text = sub_once(
        text,
        r"\s*// Do not let the launcher create a new activity[^\n]*\n\s*if \(!isTaskRoot\) \{\s*finish\(\)\s*return\s*\}",
        "",
        "MainActivity's task-root check",
    )
    path.write_text(text)


def patch_library_toolbar(root: Path) -> None:
    path = root / "app/src/main/java/eu/kanade/presentation/library/components/LibraryToolbar.kt"
    text = path.read_text()
    # A readestPM button on the manga library's top bar, the twin of the
    # open-book button in readestPM's Library: readestPMG opens on top of
    # readestPM, so closing its main screen goes back to the books.
    text = sub_once(
        text,
        r"(import mihon\.icons\.materialsymbols\.rounded\.FilterList\n)",
        r"\1import mihon.icons.materialsymbols.rounded.LocalLibrary\n",
        "LibraryToolbar's icon imports",
    )
    text = sub_once(
        text,
        r"(\n(\s*)val filterTint = )",
        "\n\\2val readestPM = LocalContext.current.let { start ->\n"
        "\\2    generateSequence(start) { (it as? android.content.ContextWrapper)?.baseContext }\n"
        "\\2        .filterIsInstance<android.app.Activity>()\n"
        "\\2        .firstOrNull()\n"
        "\\2}\\1",
        "LibraryToolbar's actions",
    )
    text = sub_once(
        text,
        r"(\n(\s*)AppBar\.Action\(\n\s*title = stringResource\(MR\.strings\.action_filter\),)",
        "\n\\2AppBar.Action(\n"
        "\\2    title = \"readestPM\",\n"
        "\\2    icon = MaterialSymbols.Rounded.LocalLibrary,\n"
        "\\2    onClick = { readestPM?.finish() },\n"
        "\\2),\\1",
        "LibraryToolbar's filter action",
    )
    text = sub_once(
        text,
        r"(import androidx\.compose\.ui\.Modifier\n)",
        r"\1import androidx.compose.ui.platform.LocalContext\n",
        "LibraryToolbar's compose imports",
    )
    path.write_text(text)


def patch_downloader(root: Path) -> None:
    path = root / "app/src/main/java/eu/kanade/tachiyomi/data/download/Downloader.kt"
    text = path.read_text()
    # In 卓易通 (HarmonyOS) every rename fails, so each saved page stayed
    # ".tmp" and every chapter ended with a red "!". renameOrCopy (overlay,
    # RenameOrCopy.kt) copies when the rename is refused.
    text = sub_once(
        text,
        r'(\n([ \t]*))file\.renameTo\("\$filename\.\$extension"\)',
        '\\1file.renameOrCopy(tmpDir, "$filename.$extension")\n'
        '\\2    ?: throw java.io.IOException("Không lưu được trang $filename")',
        "the page rename in downloadImage",
    )
    text = sub_once(
        text,
        r'(\n([ \t]*))tmpFile\.renameTo\("\$filename\.\$\{extension\.extension\}"\)\n\s*return tmpFile\n',
        '\\1return tmpFile.renameOrCopy(tmpDir, "$filename.${extension.extension}")\n'
        '\\2    ?: throw java.io.IOException("Không lưu được trang $filename")\n',
        "the page rename in copyImageFromCache",
    )
    text = sub_once(
        text,
        r'(\n([ \t]*))zip\.renameTo\("\$dirname\.cbz"\)',
        '\\1zip.renameOrCopy(mangaDir, "$dirname.cbz")\n'
        '\\2    ?: throw java.io.IOException("Không lưu được file $dirname.cbz")',
        "the CBZ rename in archiveChapter",
    )
    text = sub_once(
        text,
        r'(\n([ \t]*))// Only rename the directory if it\'s downloaded\n'
        r'\s*if \(downloadPreferences\.saveChaptersAsCBZ\.get\(\)\) \{\n'
        r'\s*archiveChapter\(mangaDir, chapterDirname, tmpDir\)\n'
        r'\s*\} else \{\n'
        r'\s*tmpDir\.renameTo\(chapterDirname\)\n'
        r'\s*\}\n'
        r'(\s*cache\.addChapter\(chapterDirname, mangaDir, download\.manga\)\n\s*\n)'
        r'\s*DiskUtil\.createNoMediaFile\(tmpDir, context\)\n',
        "\\1// Only rename the directory if it's downloaded\n"
        "\\2val savedDir = if (downloadPreferences.saveChaptersAsCBZ.get()) {\n"
        "\\2    archiveChapter(mangaDir, chapterDirname, tmpDir)\n"
        "\\2    tmpDir\n"
        "\\2} else {\n"
        "\\2    tmpDir.renameOrCopy(mangaDir, chapterDirname)\n"
        "\\2        ?: throw java.io.IOException(\"Không lưu được thư mục chương $chapterDirname\")\n"
        "\\2}\n"
        "\\3"
        "\\2DiskUtil.createNoMediaFile(savedDir, context)\n",
        "the chapter folder rename in downloadChapter",
    )
    # The app was closed while one of those copies was being made: what is
    # there of it is not a downloaded chapter or page.
    text = sub_once(
        text,
        r'(\n([ \t]*))(if \(mangaDir\.findFile\("\$chapterDirname\.cbz"\) != null \|\| )',
        '\\1mangaDir.dropHalfCopy(chapterDirname)\n'
        '\\2mangaDir.dropHalfCopy("$chapterDirname.cbz")\n'
        '\\2\\3',
        "the already-downloaded check in downloadChapter",
    )
    text = sub_once(
        text,
        r'(\n([ \t]*)val tmpDir = mangaDir\.createDirectory\(chapterDirname \+ TMP_DIR_SUFFIX\)!!\n)',
        "\\1\\2tmpDir.dropHalfPages()\n",
        "the temporary folder in downloadChapter",
    )
    # Mihon marks an incomplete chapter as failed without a word; say so.
    text = sub_once(
        text,
        r'(\n([ \t]*))if \(!isDownloadSuccessful\(download, tmpDir\)\) \{\n'
        r'\s*download\.status = Download\.State\.ERROR\n'
        r'\s*return\n',
        "\\1if (!isDownloadSuccessful(download, tmpDir)) {\n"
        "\\2    download.status = Download.State.ERROR\n"
        "\\2    val pageCount = download.pages?.size ?: 0\n"
        "\\2    logcat(LogPriority.ERROR) { \"Chapter incomplete: ${download.downloadedImages} of $pageCount pages\" }\n"
        "\\2    notifier.onError(\n"
        "\\2        \"Chương chưa đủ ảnh (${download.downloadedImages}/$pageCount trang), chưa lưu được\",\n"
        "\\2        download.chapter.name,\n"
        "\\2        download.manga.title,\n"
        "\\2        download.manga.id,\n"
        "\\2    )\n"
        "\\2    return\n",
        "the incomplete-chapter check in downloadChapter",
    )
    path.write_text(text)


def patch_half_copies(root: Path) -> None:
    # A chapter whose copy was cut off (RenameOrCopy.kt) is not downloaded:
    # not in the list of chapters, for the reader, nor when it is queued again.
    folder = root / "app/src/main/java/eu/kanade/tachiyomi/data/download"
    path = folder / "DownloadCache.kt"
    text = path.read_text()
    text = sub_once(
        text,
        r'(\n([ \t]*))val chapterDirs = mangaDir\.dir\?\.listFiles\(\)\.orEmpty\(\)\n'
        r'(\s*\.mapNotNull \{\n\s*when \{\n([ \t]*)// Ignore incomplete downloads\n[^\n]*\n)',
        "\\1val found = mangaDir.dir?.listFiles().orEmpty().toList()\n"
        "\\2val halfCopies = mangaDir.dir?.halfCopies(found).orEmpty()\n"
        "\\2val chapterDirs = found\n"
        "\\3\\4it.name in halfCopies -> null\n",
        "the scan in DownloadCache.renewCache",
    )
    path.write_text(text)

    path = folder / "DownloadProvider.kt"
    text = path.read_text()
    text = sub_once(
        text,
        r'\.mapNotNull \{ mangaDir\?\.findFile\(it\) \}',
        ".mapNotNull { name -> mangaDir?.findFile(name)?.takeUnless { mangaDir.isHalfCopy(name) } }",
        "the lookup in findChapterDir",
    )
    text = sub_once(
        text,
        r'(\n([ \t]*))findChapterDirs\(chapters, mangaDir\)\.keys\n',
        "\\1val halfCopies = mangaDir.halfCopies(mangaDir.listFiles().orEmpty().toList())\n"
        "\\2findChapterDirs(chapters, mangaDir).filterValues { it.name !in halfCopies }.keys\n",
        "findDownloadedChapterIds",
    )
    path.write_text(text)


def patch_theme(root: Path) -> None:
    path = root / "app/src/main/java/eu/kanade/presentation/theme/TachiyomiTheme.kt"
    text = path.read_text()
    # readestPMG in readestPM's look (ReadestLook.kt, overlay): with Mihon's
    # default theme it takes readestPM's colours, and with Mihon's dark mode
    # left on "system" it is dark or light when readestPM is (night hours
    # included). readestPM's interface font goes for every theme.
    text = sub_once(
        text,
        r"(import androidx\.compose\.runtime\.Composable\n)",
        "import androidx.compose.material3.MaterialTheme\n"
        "\\1"
        "import androidx.compose.runtime.CompositionLocalProvider\n",
        "TachiyomiTheme's compose imports",
    )
    text = sub_once(
        text,
        r"(import androidx\.compose\.ui\.platform\.LocalContext\n)",
        "import androidx.compose.ui.platform.LocalConfiguration\n\\1",
        "TachiyomiTheme's platform imports",
    )
    text = sub_once(
        text,
        r"(import eu\.kanade\.domain\.ui\.model\.AppTheme\n)",
        "\\1import eu.kanade.domain.ui.model.ThemeMode\n",
        "TachiyomiTheme's model imports",
    )
    text = sub_once(
        text,
        r"(\n\s*isAmoled = amoled \?: uiPreferences\.themeDarkAmoled\.get\(\),\n)(\s*)(content = content,\n)",
        "\\1\\2followReadestDark = uiPreferences.themeMode.get() == ThemeMode.SYSTEM,\n\\2\\3",
        "TachiyomiTheme's call of BaseTachiyomiTheme",
    )
    text = sub_once(
        text,
        r"private fun BaseTachiyomiTheme\(\n\s*appTheme: AppTheme,\n\s*isAmoled: Boolean,\n\s*content: @Composable \(\) -> Unit,\n\) \{\n"
        r"\s*val context = LocalContext\.current\n\s*val isDark = isSystemInDarkTheme\(\)\n"
        r"\s*MaterialExpressiveTheme\(\n\s*colorScheme = remember\(appTheme, isDark, isAmoled\) \{\n"
        r"\s*getThemeColorScheme\(\n\s*context = context,\n\s*appTheme = appTheme,\n\s*isDark = isDark,\n\s*isAmoled = isAmoled,\n\s*\)\n"
        r"\s*\},\n\s*content = content,\n\s*\)\n\}",
        """private fun BaseTachiyomiTheme(
    appTheme: AppTheme,
    isAmoled: Boolean,
    content: @Composable () -> Unit,
    followReadestDark: Boolean = false,
) {
    val context = LocalContext.current
    val readest = readestLook()
    val own = readest?.takeIf { appTheme == AppTheme.DEFAULT }
    val isDark = if (own != null && followReadestDark) own.dark else isSystemInDarkTheme()
    // readestPM's colours are those of its own dark or light; for the other, Mihon's.
    val look = own?.takeIf { it.dark == isDark }
    val configuration = LocalConfiguration.current
    CompositionLocalProvider(
        LocalConfiguration provides remember(configuration, isDark) {
            ReadestLook.configuration(configuration, isDark)
        },
    ) {
        MaterialExpressiveTheme(
            colorScheme = remember(appTheme, isDark, isAmoled, look) {
                look?.let { ReadestLook.colorScheme(it, isAmoled) } ?: getThemeColorScheme(
                    context = context,
                    appTheme = appTheme,
                    isDark = isDark,
                    isAmoled = isAmoled,
                )
            },
            typography = remember(readest?.font) { ReadestLook.typography(context, readest?.font) }
                ?: MaterialTheme.typography,
            content = content,
        )
    }
}""",
        "BaseTachiyomiTheme",
    )
    path.write_text(text)


# Clearer Vietnamese for the screens used most (tabs, reading modes,
# downloads), in readestPM's plain style; Mihon's own wording elsewhere.
VI_STRINGS = {
    "label_library": "Tủ truyện",
    "label_recent_updates": "Chương mới",
    "label_recent_manga": "Đọc gần đây",
    "browse": "Nguồn truyện",
    "categories": "Danh mục",
    "label_local": "Trên máy",
    "label_data_storage": "Dữ liệu và bộ nhớ",
    "pager_viewer": "Lật trang",
    "left_to_right_viewer": "Lật trang (trái sang phải)",
    "right_to_left_viewer": "Lật trang (phải sang trái)",
    "vertical_viewer": "Lật trang (trên xuống dưới)",
    "webtoon_viewer": "Cuộn dọc",
    "vertical_plus_viewer": "Cuộn dọc, có khoảng cách",
    "rotation_portrait": "Dọc",
    "rotation_reverse_portrait": "Dọc, lộn ngược",
    "rotation_landscape": "Ngang",
    "pref_skip_read_chapters": "Bỏ qua chương đã đọc",
    "pref_dual_page_split": "Tách trang đôi",
    "pref_flash_page": "Nháy màn hình khi lật trang",
    "pref_double_tap_anim_speed": "Tốc độ phóng khi nhấn đúp",
    "pref_webtoon_side_padding": "Lề hai bên",
    "page_list_empty_error": "Không tìm thấy trang nào",
    "share_page_info": "%1$s: %2$s, trang %3$d",
    "download_ahead": "Tải trước",
    "save_chapter_as_cbz": "Lưu thành tệp CBZ",
    "pref_download_concurrent_sources": "Số nguồn tải cùng lúc",
    "pref_download_concurrent_pages": "Số trang tải cùng lúc",
    "pref_download_concurrent_pages_summary": "Số trang mỗi nguồn tải cùng một lúc",
    "download_insufficient_space": "Không tải được chương vì bộ nhớ máy gần đầy",
    "information_no_downloads": "Không có gì đang tải",
    "action_sort_last_manga_update": "Lần kiểm tra chương mới gần nhất",
    "pref_library_update_show_tab_badge": "Hiện số chương chưa đọc trên tab Chương mới",
    "library_exported": "Đã xuất thư viện",
    "pref_category_library": "Tủ truyện",
    "pref_appearance_summary": "Màu, sáng tối, ngày giờ",
    "pref_library_summary": "Danh mục, tự kiểm tra chương mới, vuốt chương",
    "pref_reader_summary": "Kiểu đọc, hiển thị, vùng chạm",
    "pref_downloads_summary": "Tự tải chương mới, tải trước",
    "pref_tracking_summary": "Đồng bộ tiến độ đọc với trang theo dõi",
    "pref_browse_summary": "Nguồn, phần mở rộng, tìm khắp các nguồn",
    "pref_backup_summary": "Sao lưu, khôi phục, bộ nhớ",
    "pref_security_summary": "Khoá app, che màn hình khi chuyển app",
    "pref_advanced_summary": "Ghi chép sự cố, pin, mạng",
    "pref_incognito_mode_summary": "Không lưu lịch sử đọc",
    "downloaded_only_summary": "Chỉ hiện truyện đã tải trong Tủ truyện",
}


def patch_vi_strings(root: Path) -> None:
    path = root / "i18n/src/commonMain/moko-resources/vi/strings.xml"
    text = path.read_text(encoding="utf-8")
    for key, value in VI_STRINGS.items():
        escaped = value.replace("&", "&amp;").replace("<", "&lt;").replace("'", "\\'")
        text = sub_once(
            text,
            rf'(<string name="{re.escape(key)}"[^>]*>).*?(</string>)',
            lambda m, v=escaped: m.group(1) + v + m.group(2),
            f"Vietnamese string {key}",
        )
    path.write_text(text, encoding="utf-8")


def patch_about(root: Path, version: str) -> None:
    path = root / "app/src/main/java/eu/kanade/presentation/more/settings/screen/about/AboutScreen.kt"
    text = path.read_text()
    # About is readestPMG's: its name and source, then the credit to Mihon,
    # which it is built from (Apache-2.0), with Mihon's site, source and the
    # licences. Mihon's own update notes, privacy policy and community
    # channels are for the Mihon app, not this one, so they go.
    text = sub_once(
        text,
        r"(import androidx\.compose\.ui\.platform\.LocalContext\n)",
        "import androidx.compose.ui.platform.LocalConfiguration\n\\1",
        "AboutScreen's platform imports",
    )
    text = sub_once(text, r"import eu\.kanade\.tachiyomi\.data\.updater\.RELEASE_URL\n", "", "AboutScreen's RELEASE_URL import")
    text = sub_once(text, r"import eu\.kanade\.tachiyomi\.util\.system\.isFossBuildType\n", "", "AboutScreen's isFossBuildType import")
    text = sub_once(
        text,
        r"(\n(\s*)val is24HourSystem = rememberIs24HourSystem\(\)\n)",
        "\\1\\2val vi = LocalConfiguration.current.locales[0].language == \"vi\"\n",
        "AboutScreen's is24HourSystem",
    )
    text = sub_once(
        text,
        r"TextPreferenceWidget\(\n(\s*)title = stringResource\(MR\.strings\.whats_new\),\n\s*onPreferenceClick = \{ uriHandler\.openUri\(RELEASE_URL\) \},\n",
        "TextPreferenceWidget(\n"
        "\\1title = if (vi) \"Mã nguồn readestPMG\" else \"readestPMG source code\",\n"
        "\\1subtitle = \"github.com/PrimoGin/readestPM\",\n"
        "\\1onPreferenceClick = { uriHandler.openUri(\"https://github.com/PrimoGin/readestPM\") },\n",
        "AboutScreen's what's-new row",
    )
    text = sub_once(
        text,
        r"TextPreferenceWidget\(\n(\s*)title = stringResource\(MR\.strings\.privacy_policy\),\n\s*onPreferenceClick = \{ uriHandler\.openUri\(\"https://mihon\.app/privacy/\"\) \},\n",
        "TextPreferenceWidget(\n"
        "\\1title = if (vi) \"Dựa trên Mihon v" + version + "\" else \"Built on Mihon v" + version + "\",\n"
        "\\1subtitle = if (vi) {\n"
        "\\1    \"Mihon của nhóm Mihon Open Source Project, giấy phép Apache 2.0. readestPMG không phải Mihon chính thức.\"\n"
        "\\1} else {\n"
        "\\1    \"Mihon by the Mihon Open Source Project, Apache License 2.0. readestPMG is not the official Mihon.\"\n"
        "\\1},\n"
        "\\1onPreferenceClick = { uriHandler.openUri(\"https://github.com/mihonapp/mihon\") },\n",
        "AboutScreen's privacy-policy row",
    )
    for label in ("Discord", "X", "Facebook", "Reddit"):
        text = sub_once(
            text,
            r"\n\s*LinkIcon\(\n\s*label = \"" + label + r"\",\n[^)]*?url = [^\n]*\n\s*\)",
            "",
            f"AboutScreen's {label} link",
        )
    text = sub_once(
        text,
        r"label = stringResource\(MR\.strings\.website\),",
        "label = \"Mihon\",",
        "AboutScreen's website link",
    )
    text = sub_once(
        text,
        r"val channel = if \(isFossBuildType\) \"FOSS\" else \"Stable\"\n(\s*)\"\$channel v\$\{BuildConfig\.VERSION_NAME\}\"",
        "\"readestPMG · Mihon v" + version + "\"",
        "getVersionName's release name",
    )
    path.write_text(text)


def patch_more_tab(root: Path) -> None:
    path = root / "app/src/main/java/eu/kanade/tachiyomi/ui/more/MoreTab.kt"
    text = path.read_text()
    # More in readestPM's look (ReadestMore.kt, overlay): About readestPMG
    # first, then Settings and the rest in one card, the two switches in
    # another; no logo, support or help rows.
    text = sub_once(
        text,
        r"import eu\.kanade\.presentation\.more\.MoreScreen\n",
        "import eu.kanade.presentation.more.ReadestMoreScreen\n",
        "MoreTab's MoreScreen import",
    )
    text = sub_once(text, r"\n(\s*)MoreScreen\(\n", "\n\\1ReadestMoreScreen(\n", "MoreTab's MoreScreen call")
    text = sub_once(
        text,
        r"\n\s*onClickSupport = \{ navigator\.push\(SupportUsRoute\) \},",
        "",
        "MoreTab's support action",
    )
    text = sub_once(text, r"import mihon\.core\.navigation\.SupportUsRoute\n", "", "MoreTab's SupportUsRoute import")
    path.write_text(text)


def patch_settings_main(root: Path) -> None:
    path = root / "app/src/main/java/eu/kanade/presentation/more/settings/screen/SettingsMainScreen.kt"
    text = path.read_text()
    # Settings' first page in readestPM's look on a phone (ReadestMore.kt):
    # the pages used most in one card, the rest in another. Tablets keep
    # Mihon's list beside the open page.
    text = sub_once(
        text,
        r"(import eu\.kanade\.presentation\.components\.AppBarActions\n)",
        "\\1import eu.kanade.presentation.more.ReadestSettingsList\n",
        "SettingsMainScreen's imports",
    )
    text = sub_once(
        text,
        r"\n(\s*)LazyColumn\(\n(\s*)state = state,\n",
        "\n\\1if (!twoPane) {\n"
        "\\1    ReadestSettingsList(contentPadding) { navigator.navigate(it, false) }\n"
        "\\1} else LazyColumn(\n\\2state = state,\n",
        "SettingsMainScreen's list",
    )
    path.write_text(text)


def patch_home(root: Path) -> None:
    path = root / "app/src/main/java/eu/kanade/tachiyomi/ui/home/HomeScreen.kt"
    text = path.read_text()
    # readestPM's tab bar on a phone (ReadestTabBar.kt, overlay): Mihon's
    # bar is turned off and the floating bar drawn under the screens. Same
    # five tabs; hidden when Mihon hides its bar (selecting entries).
    # Tablets keep Mihon's side rail.
    text = sub_once(
        text,
        r"(\} else \{\n\s*)NavigationSuiteType\.NavigationBar(\n)",
        "\\1NavigationSuiteType.None\\2",
        "HomeScreen's phone navigation type",
    )
    text = sub_once(
        text,
        r"(\n(\s*)val navigationSuiteState = rememberNavigationSuiteScaffoldState\(\)\n)",
        "\\1\\2var readestBar by remember { mutableStateOf(true) }\n",
        "HomeScreen's navigation state",
    )
    text = sub_once(
        text,
        r"(ResultEffect<ShowBottomNavEvent> \{\n)(\s*)",
        "\\1\\2readestBar = it.visible\n\\2",
        "HomeScreen's ShowBottomNavEvent",
    )
    text = sub_once(
        text,
        r"(\n(\s*)val tabStateHolder = rememberSaveableStateHolder\(\)\n.*?\n\2\)\n)(\s*\}\n\n\s*ResultEffect<TabEvent>)",
        lambda m: (
            "\n" + m.group(2) + "ReadestTabBarHost(\n"
            + m.group(2) + "    show = !tabletUi && readestBar,\n"
            + m.group(2) + "    tabs = TABS,\n"
            + m.group(2) + "    selected = tabNavigator.current,\n"
            + m.group(2) + "    onSelect = { tab ->\n"
            + m.group(2) + "        if (tabNavigator.current != tab) {\n"
            + m.group(2) + "            tabNavigator.replaceAll(tab)\n"
            + m.group(2) + "        } else {\n"
            + m.group(2) + "            resultEventBus.sendResult(resultKey = tab.reselectEventKey, result = Unit)\n"
            + m.group(2) + "        }\n"
            + m.group(2) + "    },\n"
            + m.group(2) + "    badge = { tabBadge(it) },\n"
            + m.group(2) + ") {"
            + m.group(1).replace("\n", "\n    ").rstrip(" ")
            + m.group(2) + "}\n"
            + m.group(3)
        ),
        "HomeScreen's tab content",
    )
    text = sub_once(
        text,
        r"(import androidx\.compose\.runtime\.getValue\n)",
        "\\1import androidx.compose.runtime.mutableStateOf\n",
        "HomeScreen's runtime imports",
    )
    text = sub_once(
        text,
        r"(import androidx\.compose\.runtime\.saveable\.rememberSaveableStateHolder\n)",
        "\\1import androidx.compose.runtime.setValue\n",
        "HomeScreen's saveable imports",
    )
    path.write_text(text)


def main() -> None:
    if len(sys.argv) != 3:
        fail("usage: patch_mihon.py <mihon dir> <version>")
    root = Path(sys.argv[1])
    if not (root / "app/src/main/AndroidManifest.xml").exists():
        fail(f"{root} is not a Mihon checkout")
    patch_manifest(root)
    patch_name(root)
    patch_settings(root)
    patch_proguard(root)
    patch_main_activity(root)
    patch_library_toolbar(root)
    patch_downloader(root)
    patch_half_copies(root)
    patch_theme(root)
    patch_vi_strings(root)
    patch_about(root, sys.argv[2])
    patch_more_tab(root)
    patch_settings_main(root)
    patch_home(root)
    (root / "app/mihon-version.txt").write_text(sys.argv[2] + "\n")


if __name__ == "__main__":
    main()
