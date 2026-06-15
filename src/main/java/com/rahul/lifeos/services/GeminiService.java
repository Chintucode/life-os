package com.rahul.lifeos.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rahul.lifeos.models.AiUsage;
import com.rahul.lifeos.repositories.AiUsageRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Single place that talks to Gemini. Request bodies are Jackson-serialized
 *  (never hand-built strings — those break on newlines, quotes, Telugu).
 *  Retries once on a 429 rate-limit ("queued" behaviour for the per-minute cap)
 *  and counts successful calls so the app can show daily usage. */
@Service
public class GeminiService {

    @Value("${gemini.api.key:}")
    private String apiKey;

    private static final String URL =
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=";

    private final ObjectMapper mapper = new ObjectMapper();
    private final AiUsageRepository usage;

    public GeminiService(AiUsageRepository usage) { this.usage = usage; }

    /** Returns the cleaned model text, or null if the key is missing / quota hit / call fails. */
    public String complete(String prompt) {
        if (apiKey == null || apiKey.isBlank()) return null;
        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                Map<String, Object> body = Map.of("contents",
                        List.of(Map.of("parts", List.of(Map.of("text", prompt)))));
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                ResponseEntity<String> res = new RestTemplate().postForEntity(
                        URL + apiKey, new HttpEntity<>(mapper.writeValueAsString(body), headers), String.class);
                bumpUsage();
                JsonNode root = mapper.readTree(res.getBody());
                String text = root.path("candidates").get(0).path("content")
                        .path("parts").get(0).path("text").asText();
                return text.replace("```json", "").replace("```", "").trim();
            } catch (HttpStatusCodeException ex) {
                // 429 = rate limited. Wait briefly and retry once (per-minute cap).
                if (ex.getStatusCode().value() == 429 && attempt == 0) {
                    try { Thread.sleep(3000); } catch (InterruptedException ignored) {}
                    continue;
                }
                System.err.println("Gemini " + ex.getStatusCode().value() + ": " + ex.getMessage());
                return null;
            } catch (Exception e) {
                System.err.println("Gemini call failed: " + e.getMessage());
                return null;
            }
        }
        return null;
    }

    public int callsToday() {
        return usage.findByDay(LocalDate.now().toString()).map(AiUsage::getCount).orElse(0);
    }

    private synchronized void bumpUsage() {
        String day = LocalDate.now().toString();
        AiUsage u = usage.findByDay(day).orElseGet(() -> { AiUsage n = new AiUsage(); n.setDay(day); n.setCount(0); return n; });
        u.setCount(u.getCount() + 1);
        usage.save(u);
    }
}
