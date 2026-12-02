package app.codetovideo.studio.security

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Mandatory Security Quality Gate #2:
 * Architecture test scanning all Kotlin source files under `app/src/main/java` and failing the build
 * if any file outside package `app.codetovideo.studio.net` instantiates `OkHttpClient`,
 * references `HttpURLConnection`, or calls `.openConnection(`.
 */
class SingleEgressArchTest {

    private fun resolveMainJavaRoot(): File {
        val candidates = listOf(
            File("src/main/java"),
            File("app/src/main/java"),
            File("../app/src/main/java")
        )
        return candidates.firstOrNull { it.exists() && it.isDirectory }
            ?: error("Cannot locate app/src/main/java directory from working dir ${File(".").absolutePath}")
    }

    @Test
    fun allNetworkClientsMustResideStrictlyInsideNetPackage() {
        val root = resolveMainJavaRoot()
        val netPackageDir = File(root, "app/codetovideo/studio/net").canonicalFile
        val bannedPatterns = listOf(
            Regex("""\bOkHttpClient\s*\("""),
            Regex("""\bOkHttpClient\.Builder\s*\("""),
            Regex("""\bHttpURLConnection\b"""),
            Regex("""\bHttpsURLConnection\b"""),
            Regex("""\.openConnection\s*\(""")
        )

        val violations = mutableListOf<String>()
        val kotlinFiles = root.walkTopDown().filter { it.isFile && it.extension == "kt" }.toList()
        assertTrue("Expected at least 15 Kotlin source files to scan", kotlinFiles.size >= 15)

        for (file in kotlinFiles) {
            val canonical = file.canonicalFile
            if (canonical.toPath().startsWith(netPackageDir.toPath())) {
                continue
            }
            val lines = file.readLines(Charsets.UTF_8)
            lines.forEachIndexed { idx, line ->
                val trimmed = line.trim()
                if (trimmed.startsWith("//") || trimmed.startsWith("*")) return@forEachIndexed
                for (pattern in bannedPatterns) {
                    if (pattern.containsMatchIn(line)) {
                        val rel = root.toPath().relativize(canonical.toPath())
                        violations += "$rel:${idx + 1} matches forbidden network client pattern '${pattern.pattern}': $trimmed"
                    }
                }
            }
        }

        assertTrue(
            "Invariant I2 violation! Network client usage found outside app.codetovideo.studio.net:\n" +
                violations.joinToString("\n"),
            violations.isEmpty()
        )
    }
}
