package app.codetovideo.studio.security

import app.codetovideo.studio.net.AntiSsrfDns
import app.codetovideo.studio.net.SsrfBlockedException
import app.codetovideo.studio.net.SsrfValidator
import okhttp3.Dns
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.net.InetAddress

/**
 * Mandatory Security Quality Gate #5:
 * Verifies Anti-SSRF IPv4 & IPv6 blocking across:
 * - Loopback (`127.0.0.1`, `::1`, `localhost`)
 * - Android Emulator Host Loopback (`10.0.2.2`)
 * - Private RFC1918 (`10.x`, `172.16-31.x`, `192.168.x`)
 * - Link-Local & Cloud Metadata (`169.254.169.254`, `fe80::1`)
 * - Carrier-Grade NAT (`100.64.0.1`), Unique Local IPv6 (`fc00::1`, `fd12:3456::1`), Multicast (`224.0.0.1`)
 * - IPv4-mapped IPv6 (`::ffff:127.0.0.1`, `::ffff:169.254.169.254`)
 * - DNS Rebinding protection via [AntiSsrfDns]
 */
class AntiSsrfTest {

    @Test
    fun blocksAllPrivateLoopbackLinkLocalMetadataAndSpecialRanges() {
        val blockedAddresses = listOf(
            "0.0.0.0",
            "127.0.0.1",
            "127.0.0.53",
            "10.0.0.1",
            "10.0.2.2", // Android emulator host loopback
            "100.64.0.1", // CGNAT RFC 6598
            "100.127.255.254",
            "169.254.1.1",
            "169.254.169.254", // Cloud metadata service
            "172.16.0.1",
            "172.31.255.254",
            "192.168.0.1",
            "192.168.1.254",
            "198.18.0.1", // Benchmark range
            "224.0.0.1", // Multicast
            "240.0.0.1", // Reserved
            "255.255.255.255", // Broadcast
            "::",
            "::1",
            "fe80::1",
            "fc00::1",
            "fd00:1234:5678::1",
            "ff02::1",
            "::ffff:127.0.0.1",
            "::ffff:10.0.2.2",
            "::ffff:169.254.169.254"
        )

        for (ipStr in blockedAddresses) {
            val addr = InetAddress.getByName(ipStr)
            assertTrue("Expected $ipStr to be classified as forbidden by SsrfValidator", SsrfValidator.isForbiddenAddress(addr))
            try {
                SsrfValidator.validateInetAddress("api.polyhaven.com", addr)
                fail("Expected SsrfBlockedException for $ipStr")
            } catch (_: SsrfBlockedException) {
                // Expected
            }
        }
    }

    @Test
    fun permitsPublicUnicastIpv4AndIpv6Addresses() {
        val publicAddresses = listOf(
            "1.1.1.1",
            "8.8.8.8",
            "104.26.10.228",
            "151.101.1.195",
            "2606:4700:4700::1111"
        )

        for (ipStr in publicAddresses) {
            val addr = InetAddress.getByName(ipStr)
            assertFalse("Expected public IP $ipStr to be allowed", SsrfValidator.isForbiddenAddress(addr))
            SsrfValidator.validateInetAddress("api.polyhaven.com", addr)
        }
    }

    @Test
    fun antiSsrfDns_blocksDnsRebindingWhenAllowlistedHostResolvesToInternalIp() {
        val rebindingDns = object : Dns {
            override fun lookup(hostname: String): List<InetAddress> {
                // Simulate DNS rebinding where api.polyhaven.com returns a public IP and an internal metadata IP
                return listOf(
                    InetAddress.getByName("104.26.10.228"),
                    InetAddress.getByName("169.254.169.254")
                )
            }
        }
        val guardedDns = AntiSsrfDns(delegate = rebindingDns)

        try {
            guardedDns.lookup("api.polyhaven.com")
            fail("Expected SsrfBlockedException when DNS resolves to 169.254.169.254")
        } catch (e: SsrfBlockedException) {
            assertEquals("api.polyhaven.com", e.host)
        }
    }

    @Test
    fun validateHostString_rejectsLocalhostAndNumericIpLiterals() {
        val blockedHosts = listOf(
            "localhost",
            "sub.localhost",
            "internal.local",
            "127.0.0.1",
            "10.0.2.2",
            "[::1]"
        )
        for (host in blockedHosts) {
            try {
                SsrfValidator.validateHostString(host)
                fail("Expected SsrfBlockedException for host '$host'")
            } catch (_: SsrfBlockedException) {
                // Expected
            }
        }
    }
}
