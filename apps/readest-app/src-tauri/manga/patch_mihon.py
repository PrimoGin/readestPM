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
    (root / "app/mihon-version.txt").write_text(sys.argv[2] + "\n")


if __name__ == "__main__":
    main()
