import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val firma = Properties().apply { rootProject.file("firma.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "com.krabor.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.krabor.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 4
        versionName = "2.2"
        // Dirección y llave PÚBLICA de Supabase. No poner nunca acá la llave secreta.
        buildConfigField("String", "SUPABASE_URL", "\"https://wncxcrzgjcevxtqcijev.supabase.co\"")
        buildConfigField("String", "SUPABASE_LLAVE", "\"sb_publishable_LBpjDxUzGQm0n8GaiHVPNA_jH99scXU\"")
    }
    signingConfigs {
        if (firma.isNotEmpty()) create("krabor") {
            storeFile = rootProject.file(firma.getProperty("archivo"))
            storePassword = firma.getProperty("clave")
            keyAlias = firma.getProperty("alias")
            keyPassword = firma.getProperty("clave")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("krabor")
        }
        // Igual a release, pero puede hablar con un servidor de prueba en la PC
        create("prueba") {
            initWith(getByName("release"))
            applicationIdSuffix = ".prueba"
            buildConfigField("String", "SUPABASE_URL", "\"http://10.0.2.2:8787\"")
            matchingFallbacks += "release"
        }
    }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.10.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.activity:activity-compose:1.11.0")
}
