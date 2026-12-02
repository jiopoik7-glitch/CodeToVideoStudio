package app.codetovideo.studio.security

import org.w3c.dom.Document
import org.w3c.dom.Element
import org.w3c.dom.Node
import org.xml.sax.InputSource
import java.io.StringReader
import java.io.StringWriter
import javax.xml.parsers.DocumentBuilderFactory
import javax.xml.transform.OutputKeys
import javax.xml.transform.TransformerFactory
import javax.xml.transform.dom.DOMSource
import javax.xml.transform.stream.StreamResult

/**
 * Allowlist-based XML/SVG Sanitizer (Section 6.4, Threat T2 Mitigation, Quality Gate #7 `SvgSanitizerTest`).
 *
 * Uses a real DOM XML Parser (`DocumentBuilderFactory`) with `DOCTYPE` and external entities
 * completely disabled (preventing XXE / Billion Laughs attacks), filters the DOM tree against
 * a strict vector-graphics element & attribute allowlist, strips all executable scripts/events/foreignObjects/external URLs,
 * and re-serializes clean SVG while keeping 100% of vector `<path d="...">` geometry intact.
 */
object SvgSanitizer {

    private val ALLOWED_ELEMENTS = setOf(
        "svg",
        "g",
        "path",
        "circle",
        "ellipse",
        "line",
        "polyline",
        "polygon",
        "rect",
        "defs",
        "lineargradient",
        "radialgradient",
        "stop",
        "clippath",
        "mask",
        "pattern",
        "symbol",
        "use",
        "title",
        "desc",
        "style"
    )

    private val ALLOWED_ATTRIBUTES = setOf(
        "id",
        "class",
        "xmlns",
        "xmlns:xlink",
        "viewbox",
        "width",
        "height",
        "x",
        "y",
        "x1",
        "y1",
        "x2",
        "y2",
        "cx",
        "cy",
        "r",
        "rx",
        "ry",
        "fx",
        "fy",
        "d",
        "points",
        "fill",
        "fill-opacity",
        "fill-rule",
        "stroke",
        "stroke-width",
        "stroke-linecap",
        "stroke-linejoin",
        "stroke-miterlimit",
        "stroke-dasharray",
        "stroke-dashoffset",
        "stroke-opacity",
        "opacity",
        "transform",
        "gradientunits",
        "gradienttransform",
        "spreadmethod",
        "offset",
        "stop-color",
        "stop-opacity",
        "clip-path",
        "clip-rule",
        " clippathunits",
        "clippathunits",
        "mask",
        "maskunits",
        "maskcontentunits",
        "patternunits",
        "patterncontentunits",
        "patterntransform",
        "preserveaspectratio",
        "vector-effect",
        "color",
        "display",
        "visibility",
        "style",
        "href",
        "xlink:href"
    )

    private val LOCAL_FRAGMENT_REGEX = Regex("""^#[A-Za-z0-9._\-]+$""")
    private val DANGEROUS_CSS_REGEX = Regex(
        """(?:@import\b|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:|url\s*\(\s*['"]?\s*(?:https?:|ftp:|file:|//|data:text/html|javascript:))""",
        RegexOption.IGNORE_CASE
    )

    fun sanitize(rawSvg: String): String {
        val trimmed = rawSvg.trim()
        if (trimmed.isEmpty()) {
            throw MaliciousPayloadException("Dokumen SVG kosong.")
        }
        if (trimmed.length > 5 * 1024 * 1024) {
            throw PayloadTooLargeException("Dokumen SVG melebihi batas 5 MB.")
        }

        // Hard pre-check for XXE / DOCTYPE / ENTITY declarations before invoking XML parser
        if (Regex("""<!(?:DOCTYPE|ENTITY)\b""", RegexOption.IGNORE_CASE).containsMatchIn(trimmed)) {
            throw MaliciousPayloadException("SVG mengandung deklarasi DOCTYPE / XXE ENTITY yang dilarang keras.")
        }

        val document = parseXmlWithoutDtd(trimmed)
        val root = document.documentElement
            ?: throw MaliciousPayloadException("Dokumen SVG tidak memiliki elemen root.")
        if (!root.tagName.substringAfterLast(':').equals("svg", ignoreCase = true)) {
            throw MaliciousPayloadException("Root elemen dokumen bukan <svg> (ditemukan <${root.tagName}>).")
        }

        sanitizeElementRecursive(document, root)

        return serializeDocument(document)
    }

    private fun parseXmlWithoutDtd(xmlText: String): Document {
        val factory = DocumentBuilderFactory.newInstance().apply {
            isNamespaceAware = false
            isValidating = false
            isXIncludeAware = false
            isExpandEntityReferences = false
            setFeature("http://apache.org/xml/features/disallow-doctype-decl", true)
            setFeature("http://xml.org/sax/features/external-general-entities", false)
            setFeature("http://xml.org/sax/features/external-parameter-entities", false)
            setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false)
        }
        return try {
            val builder = factory.newDocumentBuilder()
            builder.parse(InputSource(StringReader(xmlText)))
        } catch (e: Exception) {
            throw MaliciousPayloadException("Gagal mem-parse XML SVG secara aman: ${e.message}")
        }
    }

    private fun sanitizeElementRecursive(doc: Document, element: Element) {
        // 1. Sanitize attributes on this element
        val attrs = element.attributes
        val toRemoveAttrs = mutableListOf<String>()
        val toUpdateAttrs = mutableMapOf<String, String>()

        for (i in 0 until attrs.length) {
            val attr = attrs.item(i)
            val rawName = attr.nodeName
            val lowerName = rawName.lowercase()
            val value = attr.nodeValue.orEmpty().trim()

            // Strip 100% of on* event handlers (onload, onerror, onclick, onmouseover, onbegin, etc.)
            if (lowerName.startsWith("on")) {
                toRemoveAttrs.add(rawName)
                continue
            }
            if (lowerName !in ALLOWED_ATTRIBUTES) {
                toRemoveAttrs.add(rawName)
                continue
            }

            if (lowerName == "href" || lowerName == "xlink:href") {
                if (!LOCAL_FRAGMENT_REGEX.matches(value)) {
                    toRemoveAttrs.add(rawName)
                }
                continue
            }

            if (lowerName == "style") {
                val cleanCss = sanitizeCssValue(value)
                if (cleanCss.isEmpty()) {
                    toRemoveAttrs.add(rawName)
                } else {
                    toUpdateAttrs[rawName] = cleanCss
                }
                continue
            }

            // Inspect any other attribute (fill, stroke, clip-path, filter, transform, etc.) for url(http...) or javascript:
            val lowerVal = value.lowercase().replace(Regex("""\s+"""), "")
            if (lowerVal.contains("javascript:") ||
                lowerVal.contains("vbscript:") ||
                lowerVal.contains("data:text/html") ||
                lowerVal.contains("data:image/svg") ||
                lowerVal.contains("expression(") ||
                Regex("""url\(['"]?(?:https?:|ftp:|file:|//)""").containsMatchIn(lowerVal)
            ) {
                toRemoveAttrs.add(rawName)
            }
        }

        for (attrName in toRemoveAttrs) {
            element.removeAttribute(attrName)
        }
        for ((attrName, cleanVal) in toUpdateAttrs) {
            element.setAttribute(attrName, cleanVal)
        }

        // If this is a <style> element, sanitize its text content or strip if unsafe
        if (element.tagName.substringAfterLast(':').equals("style", ignoreCase = true)) {
            val rawCss = element.textContent.orEmpty()
            val cleanCss = sanitizeCssValue(rawCss)
            element.textContent = cleanCss
        }

        // 2. Sanitize child nodes recursively
        val children = element.childNodes
        val nodesToRemove = mutableListOf<Node>()
        val childElementsToVisit = mutableListOf<Element>()

        for (i in 0 until children.length) {
            val node = children.item(i)
            when (node.nodeType) {
                Node.ELEMENT_NODE -> {
                    val childEl = node as Element
                    val localTag = childEl.tagName.substringAfterLast(':').lowercase()
                    if (localTag !in ALLOWED_ELEMENTS) {
                        // Removes <script>, <foreignObject>, <iframe>, <animate>, <set>, <image>, <object>, <embed>, etc.
                        nodesToRemove.add(childEl)
                    } else {
                        childElementsToVisit.add(childEl)
                    }
                }
                Node.COMMENT_NODE, Node.PROCESSING_INSTRUCTION_NODE, Node.ENTITY_REFERENCE_NODE -> {
                    nodesToRemove.add(node)
                }
            }
        }

        for (node in nodesToRemove) {
            element.removeChild(node)
        }
        for (childEl in childElementsToVisit) {
            sanitizeElementRecursive(doc, childEl)
        }
    }

    private fun sanitizeCssValue(rawCss: String): String {
        if (rawCss.isBlank()) return ""
        if (DANGEROUS_CSS_REGEX.containsMatchIn(rawCss)) {
            // Strip any rule/statement containing @import, external url(), expression(), javascript:, or data:
            return rawCss
                .replace(Regex("""@import\s+[^;]+;?""", RegexOption.IGNORE_CASE), "")
                .replace(Regex("""url\s*\(\s*['"]?\s*(?:https?:|ftp:|file:|//|data:|javascript:)[^)]*\)""", RegexOption.IGNORE_CASE), "none")
                .replace(Regex("""expression\s*\([^)]*\)""", RegexOption.IGNORE_CASE), "")
                .replace(Regex("""javascript\s*:[^;]*""", RegexOption.IGNORE_CASE), "")
                .trim()
        }
        return rawCss.trim()
    }

    private fun serializeDocument(doc: Document): String {
        val transformer = TransformerFactory.newInstance().newTransformer().apply {
            setOutputProperty(OutputKeys.OMIT_XML_DECLARATION, "yes")
            setOutputProperty(OutputKeys.METHOD, "xml")
            setOutputProperty(OutputKeys.ENCODING, "UTF-8")
        }
        val writer = StringWriter()
        transformer.transform(DOMSource(doc.documentElement), StreamResult(writer))
        return writer.toString().trim()
    }
}
