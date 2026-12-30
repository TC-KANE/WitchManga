// SPDX-License-Identifier: GPL-3.0-only
// Audit the exact packaged Kotatsu registry. Live mode checks public metadata only.
import com.covenantdevs.witchmanga.engine.Context;
import com.covenantdevs.witchmanga.engine.EngineKt;
import kotlin.ResultKt;
import kotlin.coroutines.*;
import kotlin.coroutines.intrinsics.IntrinsicsKt;
import okhttp3.*;
import org.json.*;
import org.koitharu.kotatsu.parsers.MangaParser;
import org.koitharu.kotatsu.parsers.exception.AuthRequiredException;
import org.koitharu.kotatsu.parsers.model.*;
import org.jsoup.HttpStatusException;
import java.io.*;
import java.net.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

class SourceAudit {
    static final Set<String> TYPES = Set.of("MANGA", "MANHWA", "MANHUA", "COMICS", "ONE_SHOT", "HENTAI");
    static final Set<String> LANGS = Set.of("", "es", "en");
    static final Set<String> PREFERRED = Set.of("vermanhwa.com", "manhwaweb.com");
    record Row(MangaParserSource source, String domain, String state) {}
    interface SuspendCall<T> { Object invoke(Continuation<? super T> continuation); }

    static <T> T await(SuspendCall<T> call, long seconds) throws Exception {
        CompletableFuture<T> future = new CompletableFuture<>();
        Continuation<T> continuation = new Continuation<>() {
            public CoroutineContext getContext() { return EmptyCoroutineContext.INSTANCE; }
            @SuppressWarnings("unchecked") public void resumeWith(Object result) {
                try { ResultKt.throwOnFailure(result); future.complete((T)result); }
                catch (Throwable e) { future.completeExceptionally(e); }
            }
        };
        Object result = call.invoke(continuation);
        if (result != IntrinsicsKt.getCOROUTINE_SUSPENDED()) continuation.resumeWith(result);
        return future.get(seconds, TimeUnit.SECONDS);
    }
    static String baseHost(String domain) {
        HttpUrl url = EngineKt.safeUrl("https://" + domain);
        return url == null ? "" : url.host().replaceFirst("^www\\.", "");
    }
    static Row inspect(MangaParserSource source, Context ctx) {
        try {
            MangaParser p = ctx.newParserInstance(source);
            String host = baseHost(p.getDomain());
            String state = source.isBroken() ? "broken_upstream" :
                source.name().contains("MANGADEX") ? "retired" :
                !TYPES.contains(source.getContentType().name()) ? "unsupported_type" :
                !p.getFilterCapabilities().isSearchSupported() ? "no_search" :
                host.isEmpty() ? "invalid_domain" :
                !LANGS.contains(source.getLocale()) ? "inactive_language" : "candidate";
            return new Row(source, host, state);
        } catch (Exception e) { return new Row(source, "", "initialization_failed"); }
    }
    static String failure(Throwable error) {
        for (Throwable e=error; e!=null; e=e.getCause()) {
            if (e instanceof AuthRequiredException) return "restricted";
            if (e instanceof UnknownHostException) return "dns_unverified";
            if (e instanceof SocketTimeoutException || e instanceof TimeoutException) return "timeout";
            if (e instanceof HttpStatusException hs) {
                if (hs.getStatusCode() == 410) return "gone";
                if (hs.getStatusCode() == 404) return "endpoint_not_found";
                if (Set.of(401,403,429).contains(hs.getStatusCode())) return "restricted";
                if (hs.getStatusCode() >= 500) return "server_error";
            }
            String msg = String.valueOf(e.getMessage());
            if (msg.contains("restringido")) return "restricted";
            if (msg.contains("Audit budget")) return "budget_exceeded";
            if (msg.contains("Dirección no permitida") || msg.contains("Dirección no pública")) return "unsafe_endpoint";
        }
        return "parser_or_network_error";
    }
    static JSONObject result(Row row) {
        return new JSONObject().put("id", row.source.name()).put("domain", row.domain)
            .put("locale",row.source.getLocale()).put("type",row.source.getContentType().name())
            .put("registry",row.state).put("status",row.state);
    }
    static JSONObject live(Row row) {
        JSONObject out = result(row);
        if (!row.state.equals("candidate")) return out;
        // This checks catalog/search/chapter metadata; no chapter pages or image downloads.
        // Do not sample sources whose primary content is adult, except the user's named priority.
        if (row.source.getContentType() == ContentType.HENTAI && !PREFERRED.contains(row.domain))
            return out.put("status","not_sampled_adult");
        Context initial = new Context(null);
        AtomicInteger requests = new AtomicInteger();
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(35);
        OkHttpClient client = initial.getHttpClient().newBuilder()
            .callTimeout(10,TimeUnit.SECONDS).connectTimeout(5,TimeUnit.SECONDS).readTimeout(7,TimeUnit.SECONDS)
            .addInterceptor(chain -> {
                if(requests.incrementAndGet()>6 || System.nanoTime()>deadline)
                    throw new IOException("Audit budget exceeded");
                Response response=chain.proceed(chain.request());
                String type=String.valueOf(response.header("Content-Type")).toLowerCase(Locale.ROOT);
                if(type.startsWith("image/") || type.startsWith("video/") || type.startsWith("audio/")) {
                    response.close(); throw new IOException("Audit budget: metadata only");
                }
                return response;
            }).build();
        String stage="catalog";
        try {
            MangaParser parser = new Context(client).newParserInstance(row.source);
            Set<SortOrder> orders = parser.getAvailableSortOrders();
            if (orders.isEmpty()) return out.put("status","no_sort_order");
            SortOrder defaultOrder = orders.contains(SortOrder.UPDATED) ? SortOrder.UPDATED : orders.iterator().next();
            List<Manga> catalog = await(c -> parser.getList(0,defaultOrder,MangaListFilter.getEMPTY(),c),13);
            if(catalog.isEmpty()) return out.put("status","empty_catalog");
            Manga sample = catalog.stream().filter(m->m.title.length()>=2 && m.title.length()<=120
                && EngineKt.safeUrl(m.publicUrl)!=null && (m.contentRating!=ContentRating.ADULT || PREFERRED.contains(row.domain)))
                .min(Comparator.comparingInt(m->m.title.length())).orElse(null);
            if(sample==null) return out.put("status","no_sample");
            stage="search";
            SortOrder searchOrder=orders.contains(SortOrder.RELEVANCE)?SortOrder.RELEVANCE:defaultOrder;
            MangaListFilter filter=new MangaListFilter(sample.title,Set.of(),Set.of(),null,null,Set.of(),Set.of(),Set.of(),Set.of(),0,0,0,null);
            List<Manga> hits=await(c -> parser.getList(0,searchOrder,filter,c),13);
            if(hits.stream().noneMatch(m->m.id==sample.id || m.url.equals(sample.url)))
                return out.put("status","search_sample_not_found");
            stage="chapters";
            Manga details=await(c -> parser.getDetails(sample,c),13);
            if(details.chapters==null || details.chapters.isEmpty() || details.chapters.stream().noneMatch(ch->!ch.url.isBlank()))
                return out.put("status","no_chapters");
            return out.put("status","search_and_chapters_ok");
        } catch(Exception e) { return out.put("status",failure(e)).put("stage",stage); }
        finally { client.dispatcher().cancelAll(); client.connectionPool().evictAll(); }
    }
    public static void main(String[] args) throws Exception {
        boolean live=Arrays.asList(args).contains("--live");
        int shard=args.length>=3?Integer.parseInt(args[1]):0, shards=args.length>=3?Integer.parseInt(args[2]):1;
        if (shard<0 || shard>=shards || shards<1 || shards>12) throw new IllegalArgumentException("Invalid shard");
        List<Row> rows=Arrays.stream(MangaParserSource.values()).map(s->inspect(s,new Context(null))).toList();
        List<Row> subset=rows.stream().filter(r->Math.floorMod(r.domain.hashCode(),shards)==shard).toList();
        if(!live) { subset.forEach(r->System.out.println(result(r))); return; }
        Map<String,List<Row>> groups=new LinkedHashMap<>();
        subset.stream().sorted(Comparator.comparingInt(r->PREFERRED.contains(r.domain)?0:r.source.getLocale().equals("es")?1:2))
            .forEach(r->groups.computeIfAbsent(r.domain,h->new ArrayList<>()).add(r));
        ExecutorService executor=Executors.newFixedThreadPool(2);
        try {
            List<Future<?>> jobs=new ArrayList<>();
            for(var group:groups.values()) jobs.add(executor.submit(()->{
                for(Row row:group) {
                    JSONObject report=live(row).put("checkedAt",Instant.now().toString());
                    synchronized(System.out) { System.out.println(report); }
                }
            }));
            for(Future<?> job:jobs) job.get();
        } finally { executor.shutdownNow(); }
    }
}
