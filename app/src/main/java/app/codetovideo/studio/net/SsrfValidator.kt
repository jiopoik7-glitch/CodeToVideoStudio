package app.codetovideo.studio.net

import okhttp3.Dns
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import java.net.UnknownHostException

class SsrfBlockedException(
    message: String,
    val host: String = ""
) : SecurityException(message)

/**
 * Anti-SSRF Guard & Custom OkHttp [Dns] Validator (Section 6.3, Threat T3 Mitigation, Quality Gate #5 `AntiSsrfTest`).
 *
 * Validates every resolved IP address directly inside [Dns.lookup] before the socket connects,
 * eliminating DNS Rebinding / Time-Of-Check-To-Time-Of-Use (TOCTOU) vulnerabilities.
 *
 * Strictly blocks:
 * - Hostnames: `localhost`, `*.localhost`, `*.local`, `*.internal`, and raw IPv4/IPv6 literals.
 * - IPv4 non-public ranges:
 *   - `0.0.0.0/8` (Current/unspecified network)
 *   - `10.0.0.0/8` (Private RFC 1918)
 *   - `100.64.0.0/10` (Carrier-Grade NAT RFC 6598)
 *   - `127.0.0.0/8` (Loopback)
 *   - `169.254.0.0/16` (Link-Local / Cloud Metadata `169.254.169.254`)
 *   - `172.16.0.0/12` (Private RFC 1918)
 *   - `192.0.0.0/24` (IETF Protocol Assignments)
 *   - `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24` (TEST-NET)
 *   - `192.168.0.0/16` (Private RFC 1918)
 *   - `198.18.0.0/15` (Benchmarking RFC 2544)
 *   - `224.0.0.0/4` (Multicast)
 *   - `240.0.0.0/4` (Reserved / Broadcast)
 * - IPv6 non-public ranges:
 *   - `::` (Unspecified), `::1` (Loopback)
 *   - `fc00::/7` (Unique Local Address `fc00::`..`fdff::`)
 *   - `fe80::/10` (Link-Local `fe80::`..`febf::`)
 *   - `ff00::/8` (Multicast)
 *   - IPv4-mapped IPv6 (`::ffff:0:0/96`), IPv4-compatible IPv6 (`::/96`), 6to4 (`2002::/16`),
 *     and NAT64 (`64:ff9b::/96`) wrapping any non-public IPv4 address.
 * - Mixed DNS responses (any DNS answer mixing public and private IPs is rejected in full).
 */
object SsrfValidator {

    private val IPV4_LITERAL_REGEX = Regex("""^\d{1,3}(\.\d{1,3}){3}$""")
    private val NUMERIC_OR_HEX_IP_REGEX = Regex("""^(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+)){0,3}$""", RegexOption.IGNORE_CASE)

    fun validateHostString(rawHost: String?) = validateHostnameNotLiteralOrLocal(rawHost)

    fun validateHostnameNotLiteralOrLocal(rawHost: String?) {
        if (rawHost.isNullOrBlank()) {
            throw SsrfBlockedException("SSRF Guard: Hostname kosong ditolak.")
        }
        val host = rawHost.trim().lowercase()
        if (host == "localhost" ||
            host.endsWith(".localhost") ||
            host.endsWith(".local") ||
            host.endsWith(".internal") ||
            host.endsWith(".home.arpa") ||
            host.endsWith(".lan")
        ) {
            throw SsrfBlockedException("SSRF Guard: Hostname lokal '$rawHost' ditolak.", rawHost)
        }
        if (host.startsWith("[") || host.endsWith("]") || host.contains(":")) {
            throw SsrfBlockedException("SSRF Guard: Literal IPv6 '$rawHost' ditolak.", rawHost)
        }
        if (IPV4_LITERAL_REGEX.matches(host) || NUMERIC_OR_HEX_IP_REGEX.matches(host)) {
            throw SsrfBlockedException("SSRF Guard: Literal IP '$rawHost' ditolak.", rawHost)
        }
    }

    fun isForbiddenAddress(address: InetAddress): Boolean = !isPublicAddress(address)

    fun validateInetAddress(hostname: String, address: InetAddress) {
        if (!isPublicAddress(address)) {
            throw SsrfBlockedException(
                "SSRF Guard: Host '$hostname' me-resolve ke alamat IP non-publik/terlarang (${address.hostAddress}).",
                hostname
            )
        }
    }

    fun isPublicAddress(address: InetAddress): Boolean {
        val rawBytes = address.address ?: return false
        return when (rawBytes.size) {
            4 -> isPublicIpv4Bytes(rawBytes)
            16 -> isPublicIpv6Bytes(rawBytes)
            else -> false
        }
    }

    /**
     * Parses a literal IPv4 or IPv6 string (including IPv4-mapped IPv6 `::ffff:a.b.c.d`)
     * without performing network DNS queries, and checks if it is a public unicast address.
     */
    fun isPublicIpString(ipLiteral: String): Boolean {
        val clean = ipLiteral.trim().removePrefix("[").removeSuffix("]")
        if (clean.isEmpty()) return false
        return runCatching {
            val bytes = parseIpLiteralToBytes(clean) ?: return false
            when (bytes.size) {
                4 -> isPublicIpv4Bytes(bytes)
                16 -> isPublicIpv6Bytes(bytes)
                else -> false
            }
        }.getOrDefault(false)
    }

    fun isPublicIpv4Bytes(b: ByteArray): Boolean {
        if (b.size != 4) return false
        val b0 = b[0].toInt() and 0xFF
        val b1 = b[1].toInt() and 0xFF
        val b2 = b[2].toInt() and 0xFF
        val b3 = b[3].toInt() and 0xFF

        // 0.0.0.0/8 (Current / Unspecified network)
        if (b0 == 0) return false
        // 10.0.0.0/8 (Private RFC 1918)
        if (b0 == 10) return false
        // 100.64.0.0/10 (Carrier-Grade NAT RFC 6598: 100.64.0.0 - 100.127.255.255)
        if (b0 == 100 && (b1 in 64..127)) return false
        // 127.0.0.0/8 (Loopback)
        if (b0 == 127) return false
        // 169.254.0.0/16 (Link-Local / Cloud Metadata 169.254.169.254)
        if (b0 == 169 && b1 == 254) return false
        // 172.16.0.0/12 (Private RFC 1918: 172.16.0.0 - 172.31.255.255)
        if (b0 == 172 && (b1 in 16..31)) return false
        // 192.0.0.0/24 (IETF Protocol Assignments)
        if (b0 == 192 && b1 == 0 && b2 == 0) return false
        // 192.0.2.0/24 (TEST-NET-1)
        if (b0 == 192 && b1 == 0 && b2 == 2) return false
        // 192.88.99.0/24 (6to4 Relay Anycast)
        if (b0 == 192 && b1 == 88 && b2 == 99) return false
        // 192.168.0.0/16 (Private RFC 1918)
        if (b0 == 192 && b1 == 168) return false
        // 198.18.0.0/15 (Benchmarking RFC 2544: 198.18.0.0 - 198.19.255.255)
        if (b0 == 198 && (b1 == 18 || b1 == 19)) return false
        // 198.51.100.0/24 (TEST-NET-2)
        if (b0 == 198 && b1 == 51 && b2 == 100) return false
        // 203.0.113.0/24 (TEST-NET-3)
        if (b0 == 203 && b1 == 0 && b2 == 113) return false
        // 224.0.0.0/4 (Multicast 224..239) and 240.0.0.0/4 (Reserved / Broadcast 240..255)
        if (b0 >= 224) return false
        // 255.255.255.255 (Broadcast)
        if (b0 == 255 && b1 == 255 && b2 == 255 && b3 == 255) return false

        return true
    }

    fun isPublicIpv6Bytes(b: ByteArray): Boolean {
        if (b.size != 16) return false
        val b0 = b[0].toInt() and 0xFF
        val b1 = b[1].toInt() and 0xFF

        // Check if first 10 bytes are all zero (::/80 prefix)
        val first10Zero = (0 until 10).all { b[it].toInt() == 0 }
        if (first10Zero) {
            val b10 = b[10].toInt() and 0xFF
            val b11 = b[11].toInt() and 0xFF
            val b12 = b[12].toInt() and 0xFF
            val b13 = b[13].toInt() and 0xFF
            val b14 = b[14].toInt() and 0xFF
            val b15 = b[15].toInt() and 0xFF

            // :: (Unspecified) or ::1 (Loopback)
            if (b10 == 0 && b11 == 0 && b12 == 0 && b13 == 0 && b14 == 0 && (b15 == 0 || b15 == 1)) {
                return false
            }
            // IPv4-mapped IPv6 (::ffff:a.b.c.d)
            if (b10 == 0xFF && b11 == 0xFF) {
                return isPublicIpv4Bytes(byteArrayOf(b[12], b[13], b[14], b[15]))
            }
            // IPv4-compatible IPv6 (::a.b.c.d)
            if (b10 == 0 && b11 == 0) {
                return isPublicIpv4Bytes(byteArrayOf(b[12], b[13], b[14], b[15]))
            }
        }

        // IPv4-translated (::ffff:0:a.b.c.d, prefix 0:0:0:0:0:ffff:0:0/96 -> bytes 8..9 == 0xFF, 10..11 == 0x00)
        val first8Zero = (0 until 8).all { b[it].toInt() == 0 }
        if (first8Zero && (b[8].toInt() and 0xFF) == 0xFF && (b[9].toInt() and 0xFF) == 0xFF &&
            b[10].toInt() == 0 && b[11].toInt() == 0
        ) {
            return isPublicIpv4Bytes(byteArrayOf(b[12], b[13], b[14], b[15]))
        }

        // NAT64 Well-Known Prefix (64:ff9b::/96) -> validate embedded IPv4 in last 4 bytes
        if (b0 == 0x00 && b1 == 0x64 && (b[2].toInt() and 0xFF) == 0xFF && (b[3].toInt() and 0xFF) == 0x9B &&
            (4 until 12).all { b[it].toInt() == 0 }
        ) {
            return isPublicIpv4Bytes(byteArrayOf(b[12], b[13], b[14], b[15]))
        }

        // 6to4 (2002::/16) -> validate embedded IPv4 in bytes 2..5
        if (b0 == 0x20 && b1 == 0x02) {
            return isPublicIpv4Bytes(byteArrayOf(b[2], b[3], b[4], b[5]))
        }

        // Teredo (2001:0000::/32) -> reject tunneling range
        if (b0 == 0x20 && b1 == 0x01 && b[2].toInt() == 0 && b[3].toInt() == 0) {
            return false
        }

        // Documentation IPv6 (2001:db8::/32)
        if (b0 == 0x20 && b1 == 0x01 && (b[2].toInt() and 0xFF) == 0x0D && (b[3].toInt() and 0xFF) == 0xB8) {
            return false
        }

        // Unique Local Address fc00::/7 (fc00:: .. fdff::)
        if ((b0 and 0xFE) == 0xFC) return false

        // Link-Local fe80::/10 (fe80:: .. febf::)
        if (b0 == 0xFE && (b1 and 0xC0) == 0x80) return false

        // Site-Local deprecated fec0::/10 (fec0:: .. feff::)
        if (b0 == 0xFE && (b1 and 0xC0) == 0xC0) return false

        // Multicast ff00::/8
        if (b0 == 0xFF) return false

        return true
    }

    /**
     * Validates a DNS resolution result list.
     * Rejects empty responses and ANY response that contains one or more non-public IP addresses
     * (even if mixed with public IP addresses).
     */
    fun validateResolvedAddresses(hostname: String, addresses: List<InetAddress>): List<InetAddress> {
        validateHostnameNotLiteralOrLocal(hostname)
        if (addresses.isEmpty()) {
            throw UnknownHostException("SSRF Guard: Tidak ada alamat IP yang ditemukan untuk '$hostname'.")
        }
        for (addr in addresses) {
            validateInetAddress(hostname, addr)
        }
        return addresses
    }

    fun parseIpLiteralToBytes(literal: String): ByteArray? {
        val clean = literal.trim().removePrefix("[").removeSuffix("]").substringBefore('%')
        if (clean.isEmpty()) return null
        if (!clean.contains(':')) {
            val parts = clean.split('.')
            if (parts.size != 4) return null
            val out = ByteArray(4)
            for (i in 0..3) {
                val n = parts[i].toIntOrNull() ?: return null
                if (n !in 0..255) return null
                out[i] = n.toByte()
            }
            return out
        }
        // IPv6 literal (possibly ending with embedded IPv4 like ::ffff:127.0.0.1)
        var working = clean
        var embeddedIpv4: ByteArray? = null
        if (working.contains('.')) {
            val lastColon = working.lastIndexOf(':')
            if (lastColon < 0) return null
            val ipv4Part = working.substring(lastColon + 1)
            val v4 = parseIpLiteralToBytes(ipv4Part) ?: return null
            if (v4.size != 4) return null
            embeddedIpv4 = v4
            val hi = ((v4[0].toInt() and 0xFF) shl 8) or (v4[1].toInt() and 0xFF)
            val lo = ((v4[2].toInt() and 0xFF) shl 8) or (v4[3].toInt() and 0xFF)
            working = working.substring(0, lastColon + 1) +
                hi.toString(16) + ":" + lo.toString(16)
        }
        val doubleColonCount = working.windowed(2).count { it == "::" }
        if (doubleColonCount > 1) return null
        val groups = if (working.contains("::")) {
            val sides = working.split("::", limit = 2)
            val left = if (sides[0].isEmpty()) emptyList() else sides[0].split(':')
            val right = if (sides[1].isEmpty()) emptyList() else sides[1].split(':')
            val missing = 8 - (left.size + right.size)
            if (missing < 1) return null
            left + List(missing) { "0" } + right
        } else {
            working.split(':')
        }
        if (groups.size != 8) return null
        val out = ByteArray(16)
        for (i in 0 until 8) {
            val g = groups[i]
            if (g.isEmpty() || g.length > 4) return null
            val value = g.toIntOrNull(16) ?: return null
            out[i * 2] = ((value ushr 8) and 0xFF).toByte()
            out[i * 2 + 1] = (value and 0xFF).toByte()
        }
        if (embeddedIpv4 != null) {
            out[12] = embeddedIpv4[0]
            out[13] = embeddedIpv4[1]
            out[14] = embeddedIpv4[2]
            out[15] = embeddedIpv4[3]
        }
        return out
    }
}

/**
 * Custom OkHttp [Dns] implementation that enforces [SsrfValidator] at socket resolution time.
 */
class AntiSsrfDns(
    private val delegate: Dns = Dns.SYSTEM
) : Dns {
    override fun lookup(hostname: String): List<InetAddress> {
        SsrfValidator.validateHostnameNotLiteralOrLocal(hostname)
        val resolved = delegate.lookup(hostname)
        return SsrfValidator.validateResolvedAddresses(hostname, resolved)
    }
}
