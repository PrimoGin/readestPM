plugins {
    `kotlin-dsl`
}

gradlePlugin {
    plugins {
        create("pluginsForCoolKids") {
            id = "rust"
            implementationClass = "RustPlugin"
        }
    }
}

repositories {
    google()
    mavenCentral()
}

dependencies {
    compileOnly(gradleApi())
    // The versions Mihon (readestPMG, the manga part) is built with; see
    // src-tauri/manga/mihon/gradle/libs.versions.toml.
    implementation("com.android.tools.build:gradle:9.5.3")
    implementation("org.jetbrains.kotlin:kotlin-gradle-plugin:2.5.0")
}
