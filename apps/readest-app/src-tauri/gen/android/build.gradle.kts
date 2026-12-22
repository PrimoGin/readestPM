// readestPM: Android Gradle plugin 9.5 and Kotlin 2.5 come from buildSrc, so
// that Tauri's Rust plugin there and Mihon's modules share them. The plugins
// below are Mihon's (manga part), at the versions in its catalog.
plugins {
    alias(libs.plugins.aboutLibraries) apply false
    alias(libs.plugins.apollo) apply false
    alias(libs.plugins.kotlin.compose.compiler) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.metro) apply false
    alias(libs.plugins.moko.resources) apply false
    alias(libs.plugins.sqldelight) apply false
}

tasks.register("clean").configure {
    delete("build")
}
