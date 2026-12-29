package com.covenantdevs.witchmanga.engine

import org.junit.jupiter.api.Assertions.*
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.Request
import org.koitharu.kotatsu.parsers.model.MangaSource
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.jupiter.api.Test
import org.json.JSONObject
import java.net.InetAddress
import org.koitharu.kotatsu.parsers.model.MangaParserSource

class EngineTest {
    @Test fun registryUsesRealUpstream() {
        val result = JSONObject(Engine.handle("""{"op":"registry","lang":"es","adult":true}"""))
        assertTrue(result.getBoolean("ok"))
        val rows = result.getJSONArray("data")
        assertTrue(rows.length() > 5)
        val ids = (0 until rows.length()).map { rows.getJSONObject(it).getString("id") }
        assertTrue(ids.contains("VERMANHWA"))
        assertFalse(ids.any { it.contains("MANGADEX") })
        assertTrue(MangaParserSource.entries.size > 1000)
    }
    @Test fun matureSourceRespectsSettings() {
        assertFalse(Engine.eligible(MangaParserSource.VERMANHWA,false))
        assertTrue(Engine.eligible(MangaParserSource.VERMANHWA,true))
    }
    @Test fun publicOnly() {
        assertNull(safeUrl("http://example.com"))
        assertNull(safeUrl("https://localhost"))
        assertNull(safeUrl("https://user:pass@example.com"))
        for (ip in listOf("127.0.0.1","192.168.1.2","10.0.0.1","169.254.169.254","100.64.0.1","::1","fe80::1")) assertFalse(publicIp(InetAddress.getByName(ip)),ip)
        assertTrue(publicIp(InetAddress.getByName("1.1.1.1")))
    }

    @Test fun realMadaraParserReadsSyntheticCatalogAndPages() = runBlocking {
        val htmlList = """<div class="row c-tabs-item__content"><a href="https://vermanhwa.com/manga/atlas"><img src="https://vermanhwa.com/cover.png"></a><div class="tab-summary"><h3>Atlas Original</h3></div></div>"""
        val htmlDetails = """<html><head><meta property="og:url" content="https://vermanhwa.com/manga/atlas"></head><body><h1>Atlas Original</h1><div class="listing-chapters_wrap"><li class="wp-manga-chapter"><a href="https://vermanhwa.com/manga/atlas/chapter-2">Capítulo 2</a></li><li class="wp-manga-chapter"><a href="https://vermanhwa.com/manga/atlas/chapter-1">Capítulo 1</a></li></div></body></html>"""
        val htmlPages = """<div class="main-col-inner"><div class="reading-content"><div class="page-break"><img src="https://vermanhwa.com/image-1.png"></div><div class="page-break"><img src="https://vermanhwa.com/image-2.png"></div></div></div>"""
        val mock = OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            val body = when {
                request.url.encodedPath.contains("admin-ajax.php") -> htmlList
                request.url.encodedPath.contains("chapter-") -> htmlPages
                else -> htmlDetails
            }
            Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(200).message("OK")
                .body(body.toResponseBody("text/html".toMediaType())).build()
        }.build()
        val parser = Context(mock).newParserInstance(MangaParserSource.VERMANHWA)
        val matches = Engine.search(parser,"Atlas",true)
        assertEquals(1,matches.length())
        val hit = matches.getJSONObject(0)
        assertEquals("Atlas Original",hit.getString("title"))
        val details = Engine.details(parser,hit,true)
        val chapters = details.getJSONArray("chapters")
        assertEquals(2, chapters.length())
        val ch = chapters.getJSONObject(1)
        val pages = Engine.pages(parser,JSONObject().put("id",ch.getString("id")).put("chapter",ch.getString("kotatsuUrl")))
        assertEquals(2,pages.length())
        assertEquals("web:https://vermanhwa.com/image-1.png",pages.getString(0))
        assertEquals("web:https://vermanhwa.com/image-2.png",pages.getString(1))
    }
    @Test fun sourceHeadersKeepPublicOriginAndExplicitAgent() {
        val request = Request.Builder().url("https://vermanhwa.com/manga/atlas")
            .tag(MangaSource::class.java,MangaParserSource.VERMANHWA).header("User-Agent","WitchManga-test").build()
        val result = Context().withSourceHeaders(request)
        assertEquals("WitchManga-test",result.header("User-Agent"))
        assertNotNull(result.header("Referer"))
        assertNull(result.header("Authorization"))
    }
    @Test fun invalidRequestFailsClosed() {
        assertFalse(JSONObject(Engine.handle("""{"op":"search","source":"MANGADEX","q":"test"}""")).getBoolean("ok"))
    }
}
