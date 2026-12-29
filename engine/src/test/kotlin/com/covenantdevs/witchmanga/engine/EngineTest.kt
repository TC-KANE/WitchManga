package com.covenantdevs.witchmanga.engine

import org.junit.jupiter.api.Assertions.*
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
    @Test fun invalidRequestFailsClosed() {
        assertFalse(JSONObject(Engine.handle("""{"op":"search","source":"MANGADEX","q":"test"}""")).getBoolean("ok"))
    }
}
