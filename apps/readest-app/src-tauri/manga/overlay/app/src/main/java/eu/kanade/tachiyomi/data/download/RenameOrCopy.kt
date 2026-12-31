package eu.kanade.tachiyomi.data.download

import com.hippo.unifile.UniFile
import logcat.LogPriority
import tachiyomi.core.common.util.system.logcat

/**
 * Renames this file or folder, which sits in [parent], to [newName].
 *
 * The downloader saves every page under a temporary name and renames it once
 * it is complete, and does the same with the chapter folder. Android apps run
 * on HarmonyOS through 卓易通 (DroiTong) can create files but every rename
 * fails there (Mihon issues 1569 and 3988), so pages stayed `.tmp` and each
 * chapter ended in an error. Where the rename fails, this copies the file or
 * folder to one with the new name and deletes the old one. Phones that can
 * rename never reach the copy.
 *
 * Returns the file under its new name, or null if neither worked.
 */
internal fun UniFile.renameOrCopy(parent: UniFile, newName: String): UniFile? {
    if (name == newName) return this
    val renamed = runCatching { renameTo(newName) }.getOrDefault(false)
    if (renamed || name == newName) return this

    logcat(LogPriority.WARN) { "Could not rename $name to $newName, copying it instead" }
    return if (isDirectory) {
        copyFolderTo(parent, newName)
    } else {
        copyFileTo(parent, newName)?.also { delete() }
    }
}

/** Copies this file into [parent] as [newName]. Leaves this file as it is. */
private fun UniFile.copyFileTo(parent: UniFile, newName: String): UniFile? {
    parent.findFile(newName)?.delete()
    val target = parent.createFile(newName) ?: return null
    val copied = runCatching {
        openInputStream().use { input ->
            target.openOutputStream().use { output -> input.copyTo(output) }
        }
    }.isSuccess
    if (!copied || target.length() != length()) {
        target.delete()
        return null
    }
    return target
}

/**
 * Copies this folder into [parent] as [newName], then deletes this folder.
 * If any file fails to copy, the new folder is deleted again and this one is
 * kept, so a half-copied chapter never looks downloaded.
 */
private fun UniFile.copyFolderTo(parent: UniFile, newName: String): UniFile? {
    if (parent.findFile(newName) != null) return null
    // Lies here until the copy is whole, see isHalfCopy.
    createFile(COPYING) ?: return null
    val target = parent.createDirectory(newName) ?: return null
    val allCopied = listFiles().orEmpty().all { child ->
        val childName = child.name ?: return@all false
        if (childName == COPYING) return@all true
        if (child.isDirectory) {
            child.copyFolderTo(target, childName) != null
        } else {
            child.copyFileTo(target, childName) != null
        }
    }
    if (!allCopied) {
        target.delete()
        findFile(COPYING)?.delete()
        return null
    }
    // Before the rest: what is left of this folder must not make the finished
    // copy look unfinished.
    findFile(COPYING)?.delete()
    delete()
    return target
}

/** Ends in ".tmp", so Mihon does not count it as a page. */
private const val COPYING = "copying.tmp"

/**
 * Whether [name] in this folder is a chapter folder or CBZ that was being
 * copied from its temporary one when the app was closed. The temporary one is
 * whole and still there.
 */
internal fun UniFile.isHalfCopy(name: String): Boolean {
    val source = findFile(name + Downloader.TMP_DIR_SUFFIX) ?: return false
    if (source.isDirectory) return source.findFile(COPYING) != null
    val copy = findFile(name) ?: return false
    return copy.length() != source.length()
}

/** The names among [files], which lie in this folder, that are half copies. */
internal fun UniFile.halfCopies(files: List<UniFile>): Set<String> =
    files.mapNotNull { it.name }
        .filter { it.endsWith(Downloader.TMP_DIR_SUFFIX) }
        .map { it.removeSuffix(Downloader.TMP_DIR_SUFFIX) }
        .filterTo(mutableSetOf()) { isHalfCopy(it) }

/** Deletes [name] if it is a half copy, so it is copied again. */
internal fun UniFile.dropHalfCopy(name: String) {
    if (!isHalfCopy(name)) return
    findFile(name)?.delete()
    findFile(name + Downloader.TMP_DIR_SUFFIX)?.takeIf { it.isDirectory }?.findFile(COPYING)?.delete()
}

/**
 * The same for the pages in this temporary chapter folder: a page whose ".tmp"
 * is still there and of another length was being copied from it.
 */
internal fun UniFile.dropHalfPages() {
    val files = listFiles().orEmpty().toList()
    for (source in files) {
        val page = source.name?.takeIf { it.endsWith(".tmp") }?.removeSuffix("tmp") ?: continue
        files.filter { it !== source && it.name?.startsWith(page) == true && it.length() != source.length() }
            .forEach { it.delete() }
    }
}
