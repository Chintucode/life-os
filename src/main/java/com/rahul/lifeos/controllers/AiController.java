package com.rahul.lifeos.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.util.*;

@RestController
@RequestMapping("/api/ai")
@CrossOrigin(origins = "*")
public class AiController {

    @Value("${gemini.api.key:}")
    private String geminiApiKey;

    private static final String GEMINI_URL =
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=";

    private final ObjectMapper mapper = new ObjectMapper();

    private final com.rahul.lifeos.services.GeminiService geminiService;
    public AiController(com.rahul.lifeos.services.GeminiService geminiService) {
        this.geminiService = geminiService;
    }

    // How many Gemini calls this instance's shared key has made today, plus the
    // app's enabled state. (Gemini's API doesn't return remaining quota.)
    @GetMapping("/usage")
    public Map<String, Object> usage() {
        return Map.of(
            "callsToday", geminiService.callsToday(),
            "enabled", geminiApiKey != null && !geminiApiKey.isBlank()
        );
    }

    /** Build a Gemini request body via Jackson (never hand-built strings — those
     *  break on newlines, quotes, and non-ASCII like Telugu). */
    private String geminiBody(String prompt) throws Exception {
        Map<String, Object> part    = Map.of("text", prompt);
        Map<String, Object> content = Map.of("parts", List.of(part));
        return mapper.writeValueAsString(Map.of("contents", List.of(content)));
    }

    /** POST a prompt to Gemini and return the cleaned text, or null on failure. */
    private String callGemini(String prompt) {
        if (geminiApiKey == null || geminiApiKey.isBlank()) return null;
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            ResponseEntity<String> response = new RestTemplate().postForEntity(
                    GEMINI_URL + geminiApiKey,
                    new HttpEntity<>(geminiBody(prompt), headers), String.class);
            JsonNode root = mapper.readTree(response.getBody());
            String text = root.path("candidates").get(0).path("content")
                    .path("parts").get(0).path("text").asText();
            return text.replace("```json", "").replace("```", "").trim();
        } catch (Exception e) {
            System.err.println("Gemini call failed: " + e.getMessage());
            return null;
        }
    }

    // 1. THE LIVE AURA ANALYZER
    @PostMapping("/aura")
    public ResponseEntity<String> analyzeAura(@RequestBody Map<String, Integer> stats) {
        try {
            int discipline = stats.getOrDefault("discipline", 0);
            int mindfulness = stats.getOrDefault("mindfulness", 0);
            int intent = stats.getOrDefault("intent", 0);

            String prompt = "You are the AI core of 'Life OS'. Analyze these user performance metrics out of 100%: " +
                    "Discipline (Habits): " + discipline + "%, " +
                    "Mindfulness (Journaling): " + mindfulness + "%, " +
                    "Intent (Financial restraint): " + intent + "%. " +
                    "Give them a 1-to-2 word 'Vibe' (e.g., 'Unstoppable', 'Drifting', 'Locked In', 'Chaos') and a 1-sentence 'Brief' (max 15 words) " +
                    "that is brutally honest, slightly edgy, or highly motivating based on these stats. " +
                    "Return ONLY a raw JSON object (no markdown, no backticks) with exactly these keys: " +
                    "{\"vibe\": \"<vibe>\", \"brief\": \"<brief>\"}";

            String aiResponseText = callGemini(prompt);
            if (aiResponseText == null) {
                return ResponseEntity.ok("{\"vibe\": \"System Offline\", \"brief\": \"AI connection severed. Relying on local telemetry.\"}");
            }
            return ResponseEntity.ok(aiResponseText);
        } catch (Exception e) {
            System.err.println("Aura AI Error: " + e.getMessage());
            return ResponseEntity.ok("{\"vibe\": \"System Offline\", \"brief\": \"AI connection severed. Relying on local telemetry.\"}");
        }
    }
    // 2. WEEKLY INSIGHT GENERATOR — one surprising pattern from 30 days of data
    @PostMapping("/insight")
    public ResponseEntity<String> generateInsight(@RequestBody Map<String, String> request) {
        try {
            String prompt = request.get("prompt");
            if (prompt == null || prompt.isBlank()) {
                return ResponseEntity.badRequest().body("{\"error\": \"prompt is required\"}");
            }
            String text = callGemini(prompt);
            if (text == null) return ResponseEntity.status(503).body("{\"error\": \"AI unavailable\"}");
            // Jackson-serialize the response so multi-line/quoted text survives.
            return ResponseEntity.ok(mapper.writeValueAsString(Map.of("text", text)));
        } catch (Exception e) {
            System.err.println("AI Insight Error: " + e.getMessage());
            return ResponseEntity.status(500).body("{\"error\": \"Failed to generate insight\"}");
        }
    }

    // 2b. VOICE POLISH — clean up a dictated journal entry (English / Telugu / mixed).
    // Request/response are serialized with Jackson (unlike the older endpoints'
    // hand-built JSON) so multi-paragraph text with newlines survives intact.
    @PostMapping("/polish")
    public ResponseEntity<String> polishText(@RequestBody Map<String, String> request) {
        try {
            String text = request.get("text");
            if (text == null || text.isBlank()) {
                return ResponseEntity.badRequest().body("{\"error\": \"text is required\"}");
            }

            String prompt = "You are a writing assistant inside a personal journal app. " +
                    "Clean up this voice-dictated journal entry: fix punctuation, capitalization and " +
                    "paragraph breaks; remove filler words (um, uh, like, you know, అంటే, మరి); " +
                    "keep the writer's voice, tone, and language exactly — it may be English, Telugu " +
                    "(తెలుగు), or a mix; never translate, never add new content, never change meaning. " +
                    "Return ONLY the cleaned text with no preamble.\n\nENTRY:\n" + text;

            String polished = callGemini(prompt);
            if (polished == null) return ResponseEntity.status(503).body("{\"error\": \"AI unavailable\"}");
            return ResponseEntity.ok(mapper.writeValueAsString(Map.of("text", polished)));
        } catch (Exception e) {
            System.err.println("AI Polish Error: " + e.getMessage());
            return ResponseEntity.status(500).body("{\"error\": \"Failed to polish text\"}");
        }
    }

    // 2c. MONTHLY RECAP — a warm, specific note about the user's month.
    // The frontend computes the month's stats (and deltas vs last month) and
    // passes them in; we just turn the numbers into honest, coach-like prose.
    @PostMapping("/month-recap")
    public ResponseEntity<String> monthRecap(@RequestBody Map<String, Object> stats) {
        try {
            String facts = mapper.writeValueAsString(stats);
            String prompt = "You are the reflective core of 'Life OS', a personal life-tracking app. " +
                    "Below is a JSON summary of the user's month, including changes vs the previous month. " +
                    "Write a short monthly recap — 3 to 4 sentences, second person ('You…'). " +
                    "Lead with the single most meaningful change or win. Be specific with the numbers given. " +
                    "Be warm and honest, never generic or fawning; if something slipped, name it gently as one line. " +
                    "No markdown, no lists, no preamble — just the paragraph.\n\nMONTH DATA:\n" + facts;

            String text = callGemini(prompt);
            if (text == null) return ResponseEntity.status(503).body("{\"error\": \"AI unavailable\"}");
            return ResponseEntity.ok(mapper.writeValueAsString(Map.of("text", text)));
        } catch (Exception e) {
            System.err.println("AI Month Recap Error: " + e.getMessage());
            return ResponseEntity.status(500).body("{\"error\": \"Failed to generate recap\"}");
        }
    }

    // 3. THE SMART DEBT PARSER (parse natural-language debt descriptions)
    @PostMapping("/parse-debt")
    public ResponseEntity<String> parseDebt(@RequestBody Map<String, String> request) {
        try {
            String text = request.get("text");

            String rawPrompt = "Analyze this financial statement: '" + text + "'. " +
                    "I need to extract it into a Debt object. " +
                    "Rules: " +
                    "1. 'principal' and 'remaining' should be the total number amount mentioned (e.g. 60k = 60000). " +
                    "2. 'type' must be exactly 'Payable' (I owe money) or 'Receivable' (Someone owes me). " +
                    "3. 'lender' is the person/bank involved (e.g., 'Friend', 'HDFC Bank'). " +
                    "4. 'label' is a short 2-3 word summary. " +
                    "5. 'targetDate' should be an ISO date (YYYY-MM-DD) guessing the month/year mentioned, or default to empty string. " +
                    "Return ONLY a raw JSON object (no markdown) with exactly these keys: " +
                    "{\"label\": \"<string>\", \"lender\": \"<string>\", \"type\": \"<Payable/Receivable>\", \"principal\": <number>, \"remaining\": <number>, \"emi\": 0, \"interestRate\": 0, \"targetDate\": \"<YYYY-MM-DD>\"}";

            String aiResponseText = callGemini(rawPrompt);
            if (aiResponseText == null) return ResponseEntity.status(503).body("{\"error\": \"AI unavailable\"}");
            return ResponseEntity.ok(aiResponseText);
        } catch (Exception e) {
            System.err.println("AI Debt Parser Error: " + e.getMessage());
            return ResponseEntity.status(500).body("{\"error\": \"Failed to parse debt\"}");
        }
    }

}