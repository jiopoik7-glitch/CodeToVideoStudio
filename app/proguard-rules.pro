# Keep AndroidX WebKit & WebView bridge APIs
-keep class androidx.webkit.** { *; }

# Keep @JavascriptInterface annotated methods if any exist
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Studio data models, v12.0 WebView bridge/render contracts, and security/network state classes from aggressive field renaming
-keep class app.codetovideo.studio.core.** { *; }
-keep class app.codetovideo.studio.render.** { *; }
-keep class app.codetovideo.studio.ai.** { *; }
-keep class app.codetovideo.studio.security.** { *; }
-keep class app.codetovideo.studio.net.** { *; }

# Strip verbose and debug Android Log calls in release builds (Mitigates T4 / Invariant I5)
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int d(...);
}

# OkHttp 4.x platform warnings
-dontwarn okhttp3.internal.platform.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

# Firebase AI Logic, App Check, Firestore & Auth (R8 / Minify safety)
-keep class app.codetovideo.studio.cloud.** { *; }
-keep class com.google.firebase.ai.** { *; }
-keep class com.google.firebase.appcheck.** { *; }
-keep class com.google.firebase.firestore.** { *; }
-keep class com.google.firebase.auth.** { *; }
-dontwarn com.google.firebase.ai.**
-dontwarn com.google.firebase.appcheck.**
-dontwarn io.ktor.**
-dontwarn kotlinx.serialization.**
