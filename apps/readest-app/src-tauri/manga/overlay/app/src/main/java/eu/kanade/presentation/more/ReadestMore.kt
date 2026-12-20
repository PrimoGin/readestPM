package eu.kanade.presentation.more

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.foundation.Image
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.core.graphics.drawable.toBitmap
import eu.kanade.presentation.theme.readestLook
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation3.runtime.NavKey
import eu.kanade.presentation.more.settings.screen.SettingsAdvancedScreen
import eu.kanade.presentation.more.settings.screen.SettingsAppearanceScreen
import eu.kanade.presentation.more.settings.screen.SettingsBrowseScreen
import eu.kanade.presentation.more.settings.screen.SettingsDataScreen
import eu.kanade.presentation.more.settings.screen.SettingsDownloadScreen
import eu.kanade.presentation.more.settings.screen.SettingsLibraryScreen
import eu.kanade.presentation.more.settings.screen.SettingsReaderScreen
import eu.kanade.presentation.more.settings.screen.SettingsSecurityScreen
import eu.kanade.presentation.more.settings.screen.SettingsTrackingScreen
import eu.kanade.tachiyomi.ui.more.DownloadQueueState
import mihon.core.navigation.AboutRoute
import mihon.icons.materialsymbols.MaterialSymbols
import mihon.icons.materialsymbols.rounded.KeyboardArrowRight
import tachiyomi.i18n.MR
import tachiyomi.presentation.core.components.material.Scaffold
import tachiyomi.presentation.core.i18n.pluralStringResource
import tachiyomi.presentation.core.i18n.stringResource

// readestPM's settings look (src/pm/SettingsTab.tsx, pm.css): a big title,
// rounded cards of rows with a bold name, a short line under it and an arrow,
// and a card of switches below.

@Composable
private fun vi() = LocalConfiguration.current.locales[0].language == "vi"

@Composable
private fun t(vi: String, en: String) = if (vi()) vi else en

@Composable
internal fun PmTitle(text: String) {
    Text(
        text = text,
        modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 2.dp),
        style = MaterialTheme.typography.headlineMedium,
        fontSize = 28.sp,
        fontWeight = FontWeight.ExtraBold,
        letterSpacing = (-0.8).sp,
        color = MaterialTheme.colorScheme.onSurface,
    )
}

@Composable
internal fun PmCard(content: @Composable () -> Unit) {
    val shape = RoundedCornerShape(22.dp)
    Column(
        Modifier
            .padding(horizontal = 20.dp)
            .fillMaxWidth()
            .clip(shape)
            .background(MaterialTheme.colorScheme.surfaceContainer)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .padding(horizontal = 16.dp, vertical = 4.dp),
    ) { content() }
}

@Composable
internal fun PmLinkRow(title: String, detail: String?, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 58.dp)
            .clickable(onClick = onClick)
            .padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurface)
            if (!detail.isNullOrBlank()) {
                Text(detail, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Icon(
            MaterialSymbols.Rounded.KeyboardArrowRight,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.size(22.dp),
        )
    }
}

@Composable
internal fun PmSwitchRow(label: String, detail: String?, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 58.dp)
            .clickable { onChange(!checked) }
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text(label, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurface)
            if (!detail.isNullOrBlank()) {
                Text(detail, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Switch(
            checked = checked,
            onCheckedChange = onChange,
            colors = SwitchDefaults.colors(
                checkedTrackColor = Color(0xFF2E8B57),
                checkedThumbColor = Color.White,
                checkedBorderColor = Color.Transparent,
            ),
        )
    }
}

// readestPM's newer builds, as its own update card finds them (src/pm/appUpdate.ts).
private const val RELEASES = "https://api.github.com/repos/PrimoGin/readestPM/releases?per_page=30"
private val TAG = Regex("^readestpm-v([\\d.]+)-(\\d+)$")

private fun newestBuild(current: Int): Pair<String, Int>? {
    val connection = URL(RELEASES).openConnection() as HttpURLConnection
    connection.connectTimeout = 15_000
    connection.readTimeout = 15_000
    connection.setRequestProperty("Accept", "application/vnd.github+json")
    val body = try {
        connection.inputStream.bufferedReader().use { it.readText() }
    } finally {
        connection.disconnect()
    }
    var newest: Pair<String, Int>? = null
    val releases = JSONArray(body)
    for (i in 0 until releases.length()) {
        val release = releases.getJSONObject(i)
        val match = TAG.find(release.optString("tag_name")) ?: continue
        if (release.optBoolean("draft") || release.optBoolean("prerelease")) continue
        val assets = release.optJSONArray("assets") ?: continue
        val hasApk = (0 until assets.length()).any { assets.getJSONObject(it).optString("name").endsWith(".apk") }
        val build = match.groupValues[2].toIntOrNull() ?: continue
        if (!hasApk || build <= (newest?.second ?: current)) continue
        newest = match.groupValues[1] to build
    }
    return newest
}

private fun Context.activity(): Activity? =
    generateSequence(this) { (it as? ContextWrapper)?.baseContext }.filterIsInstance<Activity>().firstOrNull()

/**
 * readestPM's update card at the top of More: the app's icon, its version,
 * and Check. A newer build is installed by readestPM, so Update closes
 * readestPMG and asks readestPM to open its Settings and fetch it
 * (NativeWelcome.takeRequest, src/pm/PmShell.tsx).
 */
@Composable
internal fun ReadestUpdateCard() {
    val context = LocalContext.current
    val look = readestLook()
    val scope = rememberCoroutineScope()
    var checking by remember { mutableStateOf(false) }
    var checked by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    var newer by remember { mutableStateOf<Pair<String, Int>?>(null) }
    val icon = remember {
        runCatching {
            val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
            val drawable = launch?.let { context.packageManager.getActivityIcon(it) }
                ?: context.packageManager.getApplicationIcon(context.packageName)
            drawable.toBitmap(144, 144).asImageBitmap()
        }.getOrNull()
    }
    val build = look?.build ?: 0
    val here = if (look != null && look.version.isNotEmpty()) "readestPM ${look.version} ($build)" else "readestPM"
    val shape = RoundedCornerShape(22.dp)
    Row(
        Modifier
            .padding(horizontal = 20.dp)
            .fillMaxWidth()
            .clip(shape)
            .background(MaterialTheme.colorScheme.surfaceContainer)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (icon != null) {
            Image(icon, contentDescription = null, modifier = Modifier.size(58.dp).clip(RoundedCornerShape(16.dp)))
        }
        Column(Modifier.weight(1f)) {
            Text(
                text = when {
                    newer != null -> t("Đã có bản ${newer!!.first} (${newer!!.second})", "Version ${newer!!.first} (${newer!!.second}) is out")
                    failed -> t("Không kiểm tra được", "Could not check")
                    checked -> t("Đang dùng bản mới nhất", "You have the latest version")
                    else -> "readestPM"
                },
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
                lineHeight = 22.sp,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Text(here, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        val label = if (newer != null) t("Cập nhật", "Update") else t("Kiểm tra", "Check")
        Row(
            Modifier
                .clip(RoundedCornerShape(99.dp))
                .background(
                    if (newer != null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHighest,
                )
                .clickable(enabled = !checking) {
                    if (newer != null) {
                        context.getSharedPreferences("pm_welcome", Context.MODE_PRIVATE).edit()
                            .putString("request", "update").apply()
                        context.activity()?.finish()
                        return@clickable
                    }
                    checking = true
                    scope.launch {
                        val found = runCatching { withContext(Dispatchers.IO) { newestBuild(build) } }
                        failed = found.isFailure
                        newer = found.getOrNull()
                        checked = true
                        checking = false
                    }
                }
                .heightIn(min = 44.dp)
                .padding(horizontal = 18.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (checking) {
                CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
            } else {
                Text(
                    label,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                    color = if (newer != null) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                )
            }
        }
    }
}

/** The More tab, in readestPM's look; replaces Mihon's MoreScreen. */
@Composable
fun ReadestMoreScreen(
    downloadQueueStateProvider: () -> DownloadQueueState,
    downloadedOnly: Boolean,
    onDownloadedOnlyChange: (Boolean) -> Unit,
    incognitoMode: Boolean,
    onIncognitoModeChange: (Boolean) -> Unit,
    onClickDownloadQueue: () -> Unit,
    onClickCategories: () -> Unit,
    onClickStats: () -> Unit,
    onClickDataAndStorage: () -> Unit,
    onClickSettings: () -> Unit,
    onClickAbout: () -> Unit,
) {
    Scaffold { contentPadding ->
        LazyColumn(
            contentPadding = contentPadding,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item { PmTitle(stringResource(MR.strings.label_more)) }
            item { ReadestUpdateCard() }
            item {
                PmCard {
                    PmLinkRow(
                        title = t("Về readestPMG", "About readestPMG"),
                        detail = t("Phiên bản, mã nguồn, dựa trên Mihon", "Version, source code, built on Mihon"),
                        onClick = onClickAbout,
                    )
                    PmLinkRow(
                        title = stringResource(MR.strings.label_settings),
                        detail = t("Giao diện, trình đọc, tải chương, nguồn truyện", "Look, reader, downloads, sources"),
                        onClick = onClickSettings,
                    )
                    val queue = downloadQueueStateProvider()
                    PmLinkRow(
                        title = stringResource(MR.strings.label_download_queue),
                        detail = when (queue) {
                            DownloadQueueState.Stopped -> stringResource(MR.strings.information_no_downloads)
                            is DownloadQueueState.Paused -> stringResource(MR.strings.paused) +
                                if (queue.pending > 0) {
                                    " • " + pluralStringResource(MR.plurals.download_queue_summary, queue.pending, queue.pending)
                                } else {
                                    ""
                                }
                            is DownloadQueueState.Downloading ->
                                pluralStringResource(MR.plurals.download_queue_summary, queue.pending, queue.pending)
                        },
                        onClick = onClickDownloadQueue,
                    )
                    PmLinkRow(
                        title = stringResource(MR.strings.categories),
                        detail = t("Chia truyện trong Tủ truyện thành nhóm", "Group the entries in your library"),
                        onClick = onClickCategories,
                    )
                    PmLinkRow(
                        title = stringResource(MR.strings.label_stats),
                        detail = t("Đã đọc bao nhiêu, đọc bao lâu", "How much and how long you read"),
                        onClick = onClickStats,
                    )
                    PmLinkRow(
                        title = stringResource(MR.strings.label_data_storage),
                        detail = t("Sao lưu, khôi phục, dọn bộ nhớ", "Backup, restore, storage"),
                        onClick = onClickDataAndStorage,
                    )
                }
            }
            item {
                PmCard {
                    PmSwitchRow(
                        label = stringResource(MR.strings.label_downloaded_only),
                        detail = stringResource(MR.strings.downloaded_only_summary),
                        checked = downloadedOnly,
                        onChange = onDownloadedOnlyChange,
                    )
                    PmSwitchRow(
                        label = stringResource(MR.strings.pref_incognito_mode),
                        detail = stringResource(MR.strings.pref_incognito_mode_summary),
                        checked = incognitoMode,
                        onChange = onIncognitoModeChange,
                    )
                }
            }
            item { Spacer(Modifier.width(1.dp).padding(bottom = 16.dp)) }
        }
    }
}

/** Settings' first page, in readestPM's look: what is used most, then the rest. */
@Composable
internal fun ReadestSettingsList(contentPadding: PaddingValues, open: (NavKey) -> Unit) {
    data class Entry(val title: String, val detail: String, val screen: NavKey)
    val main = listOf(
        Entry(stringResource(MR.strings.pref_category_appearance), stringResource(MR.strings.pref_appearance_summary), SettingsAppearanceScreen),
        Entry(stringResource(MR.strings.pref_category_reader), stringResource(MR.strings.pref_reader_summary), SettingsReaderScreen),
        Entry(stringResource(MR.strings.pref_category_downloads), stringResource(MR.strings.pref_downloads_summary), SettingsDownloadScreen),
        Entry(stringResource(MR.strings.browse), stringResource(MR.strings.pref_browse_summary), SettingsBrowseScreen),
        Entry(stringResource(MR.strings.pref_category_library), stringResource(MR.strings.pref_library_summary), SettingsLibraryScreen),
        Entry(stringResource(MR.strings.label_data_storage), stringResource(MR.strings.pref_backup_summary), SettingsDataScreen),
    )
    val more = listOf(
        Entry(stringResource(MR.strings.pref_category_tracking), stringResource(MR.strings.pref_tracking_summary), SettingsTrackingScreen),
        Entry(stringResource(MR.strings.pref_category_security), stringResource(MR.strings.pref_security_summary), SettingsSecurityScreen),
        Entry(stringResource(MR.strings.pref_category_advanced), stringResource(MR.strings.pref_advanced_summary), SettingsAdvancedScreen),
        Entry(t("Về readestPMG", "About readestPMG"), t("Phiên bản, mã nguồn, dựa trên Mihon", "Version, source code, built on Mihon"), AboutRoute),
    )
    LazyColumn(
        contentPadding = contentPadding,
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { Spacer(Modifier.width(1.dp)) }
        item { PmCard { main.forEach { PmLinkRow(it.title, it.detail) { open(it.screen) } } } }
        item { PmCard { more.forEach { PmLinkRow(it.title, it.detail) { open(it.screen) } } } }
        item { Spacer(Modifier.width(1.dp).padding(bottom = 16.dp)) }
    }
}
