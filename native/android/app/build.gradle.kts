plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "app.electoralabomination"
    compileSdk = 36
    defaultConfig {
        // its own id while it is unfinished, so it installs beside the released (Capacitor) app
        applicationId = "app.electoralabomination.nativeapp"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "4.0-dev"
    }
    buildFeatures { compose = true }
    // the engine, themes and map data: build-resources.sh writes them
    sourceSets["main"].assets.srcDir("../build/assets")
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
}

kotlin { jvmToolchain(21) }

dependencies {
    val compose = platform("androidx.compose:compose-bom:2025.09.01")
    implementation(compose)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.11.0")
}

// the APK under the name it is handed out by: build/outputs/apk/native/elabs-<version>-debug-native.apk
listOf("debug", "release").forEach { kind ->
    val named = tasks.register<Copy>("name${kind.replaceFirstChar { it.uppercase() }}Apk") {
        from(layout.buildDirectory.dir("outputs/apk/$kind")) { include("*.apk") }
        into(layout.buildDirectory.dir("outputs/apk/native"))
        rename { "elabs-${android.defaultConfig.versionName}-${if (kind == "debug") "debug-" else ""}native.apk" }
    }
    tasks.matching { it.name == "assemble${kind.replaceFirstChar { it.uppercase() }}" }.configureEach { finalizedBy(named) }
}
