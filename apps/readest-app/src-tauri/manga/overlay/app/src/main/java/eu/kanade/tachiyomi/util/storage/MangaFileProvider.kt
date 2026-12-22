package eu.kanade.tachiyomi.util.storage

import androidx.core.content.FileProvider

/**
 * readestPMG's own file provider. readestPM declares androidx's FileProvider
 * already, and one app can't declare the same provider class twice, so the
 * manga part shares its files through this subclass instead (same authority
 * as in Mihon: <applicationId>.provider).
 */
class MangaFileProvider : FileProvider()
