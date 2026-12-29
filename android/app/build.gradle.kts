import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Your own server goes in android/local.properties, which is not committed:
//   tickwell.host=tasks.example.com
//   tickwell.path=            (or a prefix with a trailing slash, such as tickwell/)
val local = Properties().apply {
    rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}
fun setting(key: String, fallback: String) = "\"${local.getProperty(key, fallback).trim()}\""

android {
    namespace = "com.palapple.tickwell"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.palapple.tickwell"
        minSdk = 28 // Android 9, the first with passkeys through Credential Manager.
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "TICKWELL_HOST", setting("tickwell.host", "tasks.example.com"))
        buildConfigField("String", "TICKWELL_PATH", setting("tickwell.path", ""))
        // Points the app back at your site, which passkey sign-in checks.
        val host = local.getProperty("tickwell.host", "tasks.example.com").trim()
        resValue("string", "asset_statements", """[{\"include\": \"https://$host/.well-known/assetlinks.json\"}]""")
    }

    buildFeatures {
        compose = true
        buildConfig = true
        resValues = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    val compose = platform("androidx.compose:compose-bom:2026.06.00")
    implementation(compose)
    androidTestImplementation(compose)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended:1.7.8")
    implementation("androidx.activity:activity-compose:1.12.4")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.10.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.10.0")
    implementation("androidx.credentials:credentials:1.6.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.6.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.11.0")

    testImplementation("junit:junit:4.13.2")

    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.7.0")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
