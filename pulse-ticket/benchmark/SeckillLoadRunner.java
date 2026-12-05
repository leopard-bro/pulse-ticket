import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * High-concurrency HTTP load runner (JDK 21 single-file source launch):
 * Usage:
 *   java SeckillLoadRunner.java <baseUrl> <endpointPath> <slotId> <concurrency> <totalRequests> <csvPath>
 */
public class SeckillLoadRunner {

    record UserRow(String token, long visitorId, String username) {}

    public static void main(String[] args) throws Exception {
        if (args.length < 6) {
            System.err.println("Usage: java SeckillLoadRunner.java <baseUrl> <path> <slotId> <concurrency> <totalRequests> <csvPath>");
            System.exit(1);
        }

        String baseUrl = args[0].replaceAll("/+$", "");
        String path = args[1];
        long slotId = Long.parseLong(args[2]);
        int concurrency = Integer.parseInt(args[3]);
        int totalRequests = Integer.parseInt(args[4]);
        Path csvPath = Path.of(args[5]);

        List<UserRow> users = loadUsers(csvPath);
        System.out.printf("Loaded %d users. Running %d requests (%d concurrent threads) -> %s%s (slotId=%d)%n",
                users.size(), totalRequests, concurrency, baseUrl, path, slotId);

        HttpClient client = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(10))
                .build();

        // Warmup JVM / HTTP connection pool with 5 lightweight health calls
        for (int i = 0; i < 5; i++) {
            client.send(HttpRequest.newBuilder(URI.create(baseUrl + "/api/v1/health")).GET().build(),
                    HttpResponse.BodyHandlers.discarding());
        }

        URI target = URI.create(baseUrl + path);
        ExecutorService pool = Executors.newFixedThreadPool(concurrency);
        CountDownLatch startGate = new CountDownLatch(1);
        CountDownLatch doneGate = new CountDownLatch(totalRequests);

        long[] latenciesMicros = new long[totalRequests];
        AtomicInteger ok200 = new AtomicInteger();
        AtomicInteger biz409 = new AtomicInteger();
        AtomicInteger rate429 = new AtomicInteger();
        AtomicInteger err5xx = new AtomicInteger();
        AtomicInteger netErr = new AtomicInteger();

        long wallStart = System.nanoTime();
        for (int i = 0; i < totalRequests; i++) {
            final int idx = i;
            UserRow u = users.get(i % users.size());
            String jsonBody = "{\"slotId\":" + slotId + ",\"visitorId\":" + u.visitorId() + "}";
            pool.submit(() -> {
                try {
                    startGate.await();
                    long t0 = System.nanoTime();
                    HttpRequest req = HttpRequest.newBuilder(target)
                            .timeout(Duration.ofSeconds(15))
                            .header("Content-Type", "application/json")
                            .header("Authorization", "Bearer " + u.token())
                            .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                            .build();
                    HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString());
                    latenciesMicros[idx] = (System.nanoTime() - t0) / 1000L;
                    int code = resp.statusCode();
                    if (code == 200) ok200.incrementAndGet();
                    else if (code == 409) biz409.incrementAndGet();
                    else if (code == 429) rate429.incrementAndGet();
                    else err5xx.incrementAndGet();
                } catch (Exception ex) {
                    netErr.incrementAndGet();
                    latenciesMicros[idx] = -1;
                } finally {
                    doneGate.countDown();
                }
            });
        }

        startGate.countDown();
        doneGate.await(120, TimeUnit.SECONDS);
        long wallNanos = System.nanoTime() - wallStart;
        pool.shutdownNow();

        double wallSec = wallNanos / 1_000_000_000.0;
        double qps = totalRequests / wallSec;

        long[] valid = Arrays.stream(latenciesMicros).filter(v -> v >= 0).sorted().toArray();
        double avgMs = valid.length == 0 ? 0 : Arrays.stream(valid).average().orElse(0) / 1000.0;
        double p50Ms = percentile(valid, 0.50) / 1000.0;
        double p95Ms = percentile(valid, 0.95) / 1000.0;
        double p99Ms = percentile(valid, 0.99) / 1000.0;
        double errRate = ((err5xx.get() + netErr.get()) * 100.0) / totalRequests;

        System.out.println("=== BENCHMARK SUMMARY ===");
        System.out.printf("Endpoint      : %s (slotId=%d)%n", path, slotId);
        System.out.printf("Requests      : %d (concurrency=%d) in %.3fs%n", totalRequests, concurrency, wallSec);
        System.out.printf("Throughput    : %.2f QPS%n", qps);
        System.out.printf("Latency (ms)  : Avg=%.2f | P50=%.2f | P95=%.2f | P99=%.2f%n", avgMs, p50Ms, p95Ms, p99Ms);
        System.out.printf("Responses     : 200_OK=%d | 409_BIZ=%d | 429_LIMIT=%d | 5xx=%d | NET_ERR=%d (errRate=%.2f%%)%n",
                ok200.get(), biz409.get(), rate429.get(), err5xx.get(), netErr.get(), errRate);
        client.close();
    }

    private static List<UserRow> loadUsers(Path path) throws IOException {
        List<String> lines = Files.readAllLines(path);
        List<UserRow> rows = new ArrayList<>(lines.size());
        for (int i = 1; i < lines.size(); i++) {
            String line = lines.get(i).trim();
            if (line.isEmpty()) continue;
            String[] parts = line.split(",");
            rows.add(new UserRow(parts[0], Long.parseLong(parts[1]), parts[2]));
        }
        return rows;
    }

    private static long percentile(long[] sorted, double p) {
        if (sorted.length == 0) return 0;
        int idx = Math.min(sorted.length - 1, Math.max(0, (int) Math.ceil(sorted.length * p) - 1));
        return sorted[idx];
    }
}
