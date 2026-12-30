// SPDX-License-Identifier: GPL-3.0-only
// WitchManga — The Covenant, 2026. Built on KotatsuApp/kotatsu-parsers (GPLv3).
package com.covenantdevs.witchmanga.engine

import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.TimeoutCancellationException
import org.jsoup.HttpStatusException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import okhttp3.*
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.json.JSONArray
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.MangaLoaderContext
import org.koitharu.kotatsu.parsers.MangaParser
import org.koitharu.kotatsu.parsers.bitmap.Bitmap
import org.koitharu.kotatsu.parsers.config.ConfigKey
import org.koitharu.kotatsu.parsers.config.MangaSourceConfig
import org.koitharu.kotatsu.parsers.exception.AuthRequiredException
import org.koitharu.kotatsu.parsers.model.*
import org.jsoup.Jsoup
import java.io.IOException
import java.net.InetAddress
import java.net.Proxy
import java.util.Locale
import java.util.concurrent.TimeUnit
import java.util.concurrent.Semaphore

internal fun publicIp(ip: InetAddress): Boolean {
    if (ip.isAnyLocalAddress || ip.isLoopbackAddress || ip.isLinkLocalAddress || ip.isSiteLocalAddress || ip.isMulticastAddress) return false
    val b = ip.address.map { it.toInt() and 255 }
    return if (b.size == 4) b[0] in 1..223 && !(b[0] == 100 && b[1] in 64..127) && !(b[0] == 198 && b[1] in 18..19)
    else b[0] in 32..63 && !(b[0] == 32 && b[1] == 2)
}

private class SourceFailure(val code: String, message: String): IOException(message)

internal fun safeUrl(raw: String): HttpUrl? = raw.toHttpUrlOrNull()?.takeIf {
    it.isHttps && it.port == 443 && it.username.isEmpty() && it.password.isEmpty() &&
        raw.length <= 8192 && it.host.matches(Regex("[a-z0-9.-]+[.][a-z]{2,}")) &&
        !it.host.endsWith(".local") && !it.host.endsWith(".localhost")
}

private class DefaultConfig : MangaSourceConfig {
    override fun <T> get(key: ConfigKey<T>): T = key.defaultValue
}

private class SessionCookies : CookieJar {
    private val cookies = mutableListOf<Cookie>()
    @Synchronized override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        for (cookie in cookies) {
            this.cookies.removeAll { it.name == cookie.name && it.domain == cookie.domain && it.path == cookie.path }
            if (cookie.expiresAt > System.currentTimeMillis()) this.cookies.add(cookie)
        }
        while (this.cookies.size > 256) this.cookies.removeAt(0)
    }
    @Synchronized override fun loadForRequest(url: HttpUrl): List<Cookie> {
        cookies.removeAll { it.expiresAt <= System.currentTimeMillis() }
        return cookies.filter { it.matches(url) }
    }
}

internal class Context(private val network: OkHttpClient? = null) : MangaLoaderContext() {
    override val cookieJar: CookieJar = SessionCookies()
    override val httpClient: OkHttpClient = network ?: OkHttpClient.Builder()
        .proxy(Proxy.NO_PROXY).cookieJar(cookieJar)
        .dns(object : Dns {
            override fun lookup(hostname: String): List<InetAddress> = Dns.SYSTEM.lookup(hostname).also {
                if (it.isEmpty() || it.any { ip -> !publicIp(ip) }) throw IOException("Dirección no pública")
            }
        })
        .connectTimeout(6, TimeUnit.SECONDS).readTimeout(9, TimeUnit.SECONDS).callTimeout(14, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false).followSslRedirects(false)
        .addInterceptor { chain -> chain.proceed(withSourceHeaders(chain.request())) }
        .addNetworkInterceptor { chain ->
            val request = chain.request()
            if (safeUrl(request.url.toString()) == null) throw IOException("Dirección no permitida")
            if (request.url.host.endsWith("mangadex.org") || request.url.host.endsWith("mangadex.network")) throw IOException("Fuente retirada")
            val response = chain.proceed(request)
            if (response.code in listOf(401, 403, 429)) {
                response.close()
                throw SourceFailure(if (response.code == 429) "HTTP_RATE_LIMIT" else "RESTRICTED", "Acceso restringido por la fuente")
            }
            if ((response.header("Content-Length")?.toLongOrNull() ?: 0L) > 8L * 1024 * 1024) {
                response.close()
                throw IOException("Respuesta demasiado grande")
            }
            response
        }.build()
    // Normal public-source protocol headers, never authentication or challenge tokens.
    internal fun withSourceHeaders(request: Request): Request {
        if (safeUrl(request.url.toString()) == null) throw IOException("Dirección no permitida")
        val builder = request.newBuilder()
        val source = request.tag(MangaSource::class.java) as? MangaParserSource
        val parser = source?.let { runCatching { newParserInstance(it) }.getOrNull() }
        val allowed = setOf("user-agent","accept","accept-language","referer","origin","x-requested-with")
        val supplied = parser?.let { runCatching { it.getRequestHeaders() }.getOrNull() }
        if (supplied != null) for ((name,value) in supplied) {
            if (name.lowercase(Locale.ROOT) in allowed && request.header(name) == null)
                builder.header(name,value)
        }
        if (request.header("User-Agent") == null && supplied?.get("User-Agent") == null)
            builder.header("User-Agent",getDefaultUserAgent())
        if (request.header("Referer") == null && supplied?.get("Referer") == null)
            parser?.domain?.let { safeUrl("https://$it/")?.let { url -> builder.header("Referer",url.toString()) } }
        return builder.build()
    }
    @Deprecated("No se ejecuta JavaScript remoto")
    override suspend fun evaluateJs(script: String): String? = null
    override suspend fun evaluateJs(baseUrl: String, script: String): String? = null
    override fun getConfig(source: MangaSource): MangaSourceConfig = DefaultConfig()
    override fun getPreferredLocales(): List<Locale> = listOf(Locale("es"), Locale.ENGLISH)
    override fun getDefaultUserAgent(): String = "WitchManga/2.0.1 (contacto@covenantdevs.com)"
    override fun redrawImageResponse(response: Response, redraw: (Bitmap) -> Bitmap): Response {
        response.close(); throw UnsupportedOperationException("Transformación de imagen no disponible")
    }
    override fun createBitmap(width: Int, height: Int): Bitmap = throw UnsupportedOperationException("Transformación de imagen no disponible")
}

object Engine {
    private val context = Context()
    private val slots = Semaphore(4,true)
    internal val types = setOf(ContentType.MANGA, ContentType.MANHWA, ContentType.MANHUA, ContentType.COMICS, ContentType.ONE_SHOT, ContentType.HENTAI)
    private fun adultSource(s: MangaParserSource) = s.contentType == ContentType.HENTAI
    internal fun eligible(s: MangaParserSource, adult: Boolean) =
        !s.isBroken && !s.name.contains("MANGADEX") && s.contentType in types && (adult || !adultSource(s))
    private fun domainMatches(host: String, domain: String) = safeUrl("https://$domain")?.host?.removePrefix("www.") == host.removePrefix("www.")
    private fun parser(source: String, adult: Boolean): MangaParser {
        val s = MangaParserSource.valueOf(source)
        require(eligible(s, adult)) { "Fuente no disponible con estos filtros" }
        return context.newParserInstance(s)
    }
    private fun kind(s: MangaParserSource) = when (s.contentType) {
        ContentType.MANHWA -> "Manhwa"; ContentType.MANHUA -> "Manhua"; ContentType.COMICS -> "Cómic"; else -> "Manga"
    }
    private fun language(s: MangaParserSource) = s.locale.takeIf { it == "es" || it == "en" } ?: "und"
    private fun Manga.adult(s: MangaParserSource) = adultSource(s) || contentRating == ContentRating.ADULT
    private fun book(m: Manga, s: MangaParserSource): JSONObject? {
        val url = safeUrl(m.publicUrl)?.toString() ?: return null
        val ref = JSONObject().put("source", s.name).put("id", m.id.toString()).put("url", m.url)
        return JSONObject().put("url", url).put("ref", ref.toString()).put("source", "Kotatsu")
            .put("title", m.title).put("kind", kind(s)).put("edition", language(s))
            .put("adult", m.adult(s)).put("aliases", JSONArray(m.altTitles))
            .put("author", m.authors.joinToString(", ")).put("genres", JSONArray(m.tags.map { it.title }))
            .put("description", Jsoup.parse(m.description.orEmpty()).text())
            .put("poster", safeUrl(m.coverUrl.orEmpty())?.let { "web:" + it }.orEmpty())
    }
    private fun chapter(c: MangaChapter, s: MangaParserSource) =
        JSONObject().put("id", c.id.toString()).put("kotatsuUrl", c.url)
            .put("label", c.title?.takeIf { it.isNotBlank() } ?: "Capítulo " + (c.numberString() ?: c.id.toString()))
            .put("number", if (c.number.isFinite()) c.number.toDouble() else 0.0)
            .put("volume", c.volume).put("scanlator", c.scanlator).put("branch", c.branch).put("uploadDate", c.uploadDate).put("lang", language(s)).put("credit", listOfNotNull(s.title, c.scanlator, c.branch).joinToString(" · "))
    private fun registry(lang: String, adult: Boolean): JSONArray {
        val rows = JSONArray()
        for (s in MangaParserSource.entries) {
            if (!eligible(s, adult) || (lang != "both" && s.locale.isNotEmpty() && s.locale != lang) || (lang == "both" && s.locale !in listOf("", "es", "en"))) continue
            try {
                val p = context.newParserInstance(s)
                if (!p.filterCapabilities.isSearchSupported) continue
                val host = safeUrl("https://" + p.domain)?.host ?: continue
                rows.put(JSONObject().put("id", s.name).put("title", s.title).put("domain", host)
                    .put("lang", language(s)).put("kind", kind(s)).put("adult", adultSource(s)))
            } catch (_: Exception) { /* an outdated parser must not break the registry */ }
        }
        return rows
    }
    internal suspend fun search(p: MangaParser, q: String, adult: Boolean, offset: Int = 0): JSONArray {
        val order = if (SortOrder.RELEVANCE in p.availableSortOrders) SortOrder.RELEVANCE else p.availableSortOrders.first()
        val list = p.getList(offset, order, MangaListFilter(query = q))
        val result = JSONArray()
        for (m in list.take(150)) {
            if (adult || !m.adult(p.source)) book(m, p.source)?.let { result.put(it) }
        }
        return result
    }
    internal suspend fun details(p: MangaParser, payload: JSONObject, adult: Boolean): JSONObject {
        val ref = JSONObject(payload.getString("ref"))
        require(ref.getString("source") == p.source.name)
        val public = safeUrl(payload.getString("url")) ?: error("Dirección no pública")
        require(domainMatches(public.host, p.domain) || p.configKeyDomain.presetValues.any { domainMatches(public.host, it) }) { "Dominio ajeno a la fuente" }
        val rel = ref.getString("url")
        val seed = Manga(id=ref.getString("id").toLong(), title=payload.getString("title"), altTitles=emptySet(),
            url=rel, publicUrl=public.toString(), rating=0f, contentRating=null, coverUrl=null, tags=emptySet(), state=null,
            authors=emptySet(), source=p.source)
        val m = p.getDetails(seed)
        require(adult || !m.adult(p.source)) { "Contenido restringido por los ajustes" }
        val result = book(m, p.source) ?: error("Obra no disponible")
        val chapters = JSONArray()
        m.chapters.orEmpty().sortedByDescending { it.number }.take(10000).forEach { chapters.put(chapter(it, p.source)) }
        return JSONObject().put("book", result).put("chapters", chapters)
    }
    internal suspend fun pages(p: MangaParser, payload: JSONObject): JSONArray {
        val c = MangaChapter(payload.getString("id").toLong(), payload.optString("label").takeIf { it.isNotBlank() }, payload.optDouble("number", 0.0).toFloat(), payload.optInt("volume"), payload.getString("chapter"), payload.optString("scanlator").takeIf { it.isNotBlank() }, payload.optLong("uploadDate"), payload.optString("branch").takeIf { it.isNotBlank() }, p.source)
        val pages = p.getPages(c)
        if (pages.isEmpty() || pages.size > 2000) throw SourceFailure("NO_PAGES", "La fuente no devolvió páginas de lectura")
        return JSONArray(pages.map { page ->
            val url = safeUrl(p.getPageUrl(page)) ?: error("Página no disponible en HTTPS")
            "web:" + url
        })
    }
    @JvmStatic fun handle(request: String): String = try {
        require(request.length <= 20000)
        val json = JSONObject(request)
        val adult = json.optBoolean("adult", false)
        val operation = json.getString("op")
        if (!slots.tryAcquire(5, TimeUnit.SECONDS)) throw SourceFailure("MOTOR_BUSY", "Motor ocupado; esperá a que finalice otra consulta")
        val data: Any = try { runBlocking {
            withTimeout(35000) {
                when (operation) {
                    "registry" -> registry(json.optString("lang", "es"), adult)
                    "search" -> {
                        val q = json.getString("q").trim()
                        require(q.length in 2..160)
                        val p = parser(json.getString("source"), adult)
                        require(p.filterCapabilities.isSearchSupported)
                        search(p, q, adult, json.optInt("offset", 0).coerceIn(0, 80))
                    }
                    "details" -> details(parser(json.getString("source"), adult), json, adult)
                    "pages" -> pages(parser(json.getString("source"), adult), json)
                    else -> error("Operación desconocida")
                }
            }
        }
        } finally { slots.release() }
        JSONObject().put("ok", true).put("data", data).toString()
    } catch (e: Exception) {
        val chain = generateSequence<Throwable>(e) { it.cause?.takeIf { cause -> cause !== it } }.take(8).toList()
        val sourceError = chain.filterIsInstance<SourceFailure>().firstOrNull()
        val status = chain.filterIsInstance<HttpStatusException>().firstOrNull()?.statusCode
        val code = sourceError?.code ?: when {
            chain.any { it is AuthRequiredException || it.message?.contains("restringido") == true } || status == 401 || status == 403 -> "RESTRICTED"
            status == 429 -> "HTTP_RATE_LIMIT"
            status == 410 -> "HTTP_GONE"
            status == 404 -> "HTTP_NOT_FOUND"
            chain.any { it is TimeoutCancellationException || it is SocketTimeoutException } -> "NETWORK_TIMEOUT"
            chain.any { it is UnknownHostException } -> "SOURCE_ERROR"
            else -> "SOURCE_ERROR"
        }
        val message = when (code) {
            "RESTRICTED" -> "Acceso restringido por la fuente o los ajustes"
            "HTTP_RATE_LIMIT" -> "La fuente limitó las consultas"
            "NO_PAGES" -> "La fuente no devolvió páginas de lectura"
            "MOTOR_BUSY" -> "Motor ocupado; esperá a que finalice otra consulta"
            "NETWORK_TIMEOUT" -> "La fuente tardó demasiado en responder"
            "HTTP_NOT_FOUND", "HTTP_GONE" -> "El enlace ya no está disponible"
            else -> "La fuente no respondió o su adaptador necesita una actualización"
        }
        JSONObject().put("ok", false).put("code", code).put("error", message).toString()
    }
}
