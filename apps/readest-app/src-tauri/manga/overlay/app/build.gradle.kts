// readestPMG: Mihon's app module, built as a library inside readestPM (Gradle
// path :manga). This file replaces Mihon's app/build.gradle.kts; prepare.sh
// copies it in. What is Mihon's is kept as it was, apart from what an app
// needs and a library can't have: its own id, signing, splits, build types
// and the baseline profile.
import mihon.gradle.getCurrentTime
import mihon.gradle.getLatestCommitCount
import mihon.gradle.getLatestCommitSha

plugins {
    alias(mihonx.plugins.android.library)
    alias(mihonx.plugins.compose)

    alias(libs.plugins.metro)
    alias(libs.plugins.aboutLibraries)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.apollo)
}

// readestPM's own id: the manga part runs inside readestPM, so this is the id
// that Android, its file provider and its extension installer see.
val readestApplicationId = "com.primogin.readest"
val mihonVersionName = file("mihon-version.txt").readText().trim()

android {
    namespace = "eu.kanade.tachiyomi"

    defaultConfig {
        // Mihon's code reads these from BuildConfig, which a library does not
        // fill in by itself.
        buildConfigField("String", "APPLICATION_ID", "\"$readestApplicationId\"")
        buildConfigField("String", "VERSION_NAME", "\"$mihonVersionName\"")
        buildConfigField("int", "VERSION_CODE", "39")
        // No crash reports or analytics sent anywhere, and no updater: readestPM
        // updates itself.
        buildConfigField("boolean", "TELEMETRY_INCLUDED", "false")
        buildConfigField("boolean", "UPDATER_ENABLED", "false")

        consumerProguardFiles("proguard-rules.pro")
    }

    buildFeatures {
        viewBinding = true
        buildConfig = true
        aidl = true
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

kotlin {
    compilerOptions {
        freeCompilerArgs.addAll(
            "-opt-in=androidx.compose.animation.ExperimentalAnimationApi",
            "-opt-in=androidx.compose.animation.graphics.ExperimentalAnimationGraphicsApi",
            "-opt-in=androidx.compose.foundation.ExperimentalFoundationApi",
            "-opt-in=androidx.compose.foundation.layout.ExperimentalLayoutApi",
            "-opt-in=androidx.compose.material3.ExperimentalMaterial3Api",
            "-opt-in=androidx.compose.material3.ExperimentalMaterial3ExpressiveApi",
            "-opt-in=androidx.compose.ui.ExperimentalComposeUiApi",
            "-opt-in=coil3.annotation.ExperimentalCoilApi",
            "-opt-in=kotlinx.coroutines.ExperimentalCoroutinesApi",
            "-opt-in=kotlinx.coroutines.FlowPreview",
            "-opt-in=kotlinx.coroutines.InternalCoroutinesApi",
            "-opt-in=kotlinx.serialization.ExperimentalSerializationApi",
        )
    }
}

dependencies {
    implementation(projects.i18n)
    implementation(projects.icons.customMaterialSymbols)
    implementation(projects.icons.materialSymbols)
    implementation(projects.icons.simpleIcons)
    implementation(projects.core.archive)
    implementation(projects.core.common)
    implementation(projects.core.metro)
    implementation(projects.core.navigation)
    implementation(projects.coreMetadata)
    implementation(projects.sourceApi)
    implementation(projects.sourceLocal)
    implementation(projects.data)
    implementation(projects.domain)
    implementation(projects.presentationCore)
    implementation(projects.presentationWidget)
    implementation(projects.telemetry)

    // Compose
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.animation)
    implementation(libs.androidx.compose.animationGraphics)
    debugImplementation(libs.androidx.compose.uiTooling)
    implementation(libs.androidx.compose.uiToolingPreview)
    implementation(libs.androidx.compose.uiUtil)
    implementation(libs.androidx.navigationEvent)

    implementation(libs.androidx.interpolator)

    implementation(libs.androidx.paging.runtime)
    implementation(libs.androidx.paging.compose)

    implementation(libs.kotlin.reflect)

    implementation(libs.bundles.kotlinx.coroutines)

    implementation(libs.kotlinx.datetime)

    // AndroidX libraries
    implementation(libs.androidx.annotation)
    implementation(libs.androidx.appCompat)
    implementation(libs.androidx.biometric)
    implementation(libs.androidx.constraintLayout)
    implementation(libs.androidx.core)
    implementation(libs.androidx.coreSplashScreen)
    implementation(libs.androidx.recyclerView)
    implementation(libs.androidx.viewPager)
    implementation(libs.androidx.profileInstaller)

    implementation(libs.bundles.androidx.lifecycle)
    implementation(libs.bundles.androidx.navigation3)

    // Job scheduling
    implementation(libs.androidx.work)

    // RxJava
    implementation(libs.rxJava)

    // Networking
    implementation(libs.bundles.okhttp)
    implementation(libs.okio)
    implementation(libs.conscrypt) // TLS 1.3 support for Android < 10

    // Data serialization (JSON, protobuf, xml)
    implementation(libs.bundles.serialization)

    // HTML parser
    implementation(libs.jsoup)

    // Disk
    implementation(libs.unifile)

    // Preferences
    implementation(libs.androidx.preference)

    // Dependency injection
    implementation(libs.injekt)
    implementation(libs.metro.runtime)
    implementation(libs.metrox.viewmodel)
    implementation(libs.metrox.viewmodel.compose)

    // Image loading
    implementation(libs.bundles.coil)
    implementation(libs.subsamplingScaleImageView) {
        exclude(module = "image-decoder")
    }
    implementation(libs.image.decoder)

    implementation(libs.webgpuviewer)

    // UI libraries
    implementation(libs.material)
    implementation(libs.photoView)
    implementation(libs.directionalViewPager) {
        exclude(group = "androidx.viewpager", module = "viewpager")
    }
    implementation(libs.composeRichEditor)
    implementation(libs.aboutLibraries.compose)
    implementation(libs.composeMaterialMotion)
    implementation(libs.swipe)
    implementation(libs.composeWebview)
    implementation(libs.composeGrid)
    implementation(libs.reorderable)
    implementation(libs.bundles.markdown)
    implementation(libs.materialKolor)

    // Logging
    implementation(libs.logcat)

    // Shizuku
    implementation(libs.bundles.shizuku)

    // String similarity
    implementation(libs.stringSimilarity)

    // GraphQL generation
    implementation(libs.apollo)
    implementation(libs.apollo.adapters)

    implementation(libs.leakCanary.plumber)
}

apollo {
    val schemaBasePath = "src/main/graphql/mihon/graphql"
    service("anilist") {
        packageName.set("mihon.graphql.anilist")
        srcDir(file("$schemaBasePath/anilist"))
        // ISO 3166-1 alpha-2 country code
        mapScalarToKotlinString("CountryCode")
    }
    service("kitsu") {
        packageName.set("mihon.graphql.kitsu")
        srcDir(file("$schemaBasePath/kitsu"))
        mapScalarToKotlinString("Date")
        mapScalar("ISO8601DateTime", "kotlin.time.Instant", "com.apollographql.adapter.core.KotlinInstantAdapter")
        mapScalar(
            "Map",
            "kotlin.collections.Map<String, Any?>",
            "mihon.graphql.kitsu.adapter.KitsuMapAdapter",
        )
    }
    service("shikimori") {
        packageName.set("mihon.graphql.shikimori")
        srcDir(file("$schemaBasePath/shikimori"))
        mapScalarToKotlinString("ISO8601Date")
    }
    service("suwayomi") {
        packageName.set("mihon.graphql.suwayomi")
        srcDir(file("$schemaBasePath/suwayomi"))
    }
}

// Shown on the About screen.
val latestCommitCount = getLatestCommitCount()
val latestCommitSha = getLatestCommitSha()
val currentTime = getCurrentTime()

androidComponents {
    onVariants { variant ->
        variant.buildConfigFields?.put(
            "COMMIT_COUNT",
            latestCommitCount.map { com.android.build.api.variant.BuildConfigField("String", "\"$it\"", null) },
        )
        variant.buildConfigFields?.put(
            "COMMIT_SHA",
            latestCommitSha.map { com.android.build.api.variant.BuildConfigField("String", "\"$it\"", null) },
        )
        variant.buildConfigFields?.put(
            "BUILD_TIME",
            currentTime.map { com.android.build.api.variant.BuildConfigField("String", "\"$it\"", null) },
        )
    }
}
