package eu.kanade.presentation.more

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
