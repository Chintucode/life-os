package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.CoachMessage;
import com.rahul.lifeos.models.MonthlySummary;
import com.rahul.lifeos.services.CoachService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/coach")
public class CoachController {

    private final CoachService coach;

    public CoachController(CoachService coach) { this.coach = coach; }

    private String username() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }
    private String monthOrLast(String m) {
        if (m != null && m.matches("\\d{4}-\\d{2}")) return m;
        LocalDate d = LocalDate.now();
        return String.format("%04d-%02d", d.getYear(), d.getMonthValue());
    }

    // The coach letter for a month (generated + stored on first request) + the
    // follow-up thread.
    @GetMapping
    public Map<String, Object> get(@RequestParam(required = false) String m) {
        String key = monthOrLast(m);
        MonthlySummary s = coach.getOrCreateLetter(username(), key);
        List<Map<String, String>> msgs = new ArrayList<>();
        for (CoachMessage cm : coach.thread(username(), key)) {
            msgs.add(Map.of("role", cm.getRole(), "content", cm.getContent()));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("month", key);
        out.put("letter", s.getLetter());
        out.put("analyzedAt", s.getCreatedAt());
        out.put("messages", msgs);
        return out;
    }

    // Force a fresh AI analysis of the month (overwrites the stored letter).
    @PostMapping("/reanalyze")
    public ResponseEntity<?> reanalyze(@RequestBody(required = false) Map<String, String> body) {
        String key = monthOrLast(body == null ? null : body.get("m"));
        MonthlySummary s = coach.regenerate(username(), key);
        if (s == null) {
            return ResponseEntity.status(503).body(Map.of(
                "error", "The AI is busy or the daily free quota is reached. Your existing reflection is kept — try again later."));
        }
        return ResponseEntity.ok(Map.of("letter", s.getLetter(), "analyzedAt", s.getCreatedAt()));
    }

    // Ask the coach a follow-up about that month.
    @PostMapping("/ask")
    public ResponseEntity<?> ask(@RequestBody Map<String, String> body) {
        String key = monthOrLast(body.get("m"));
        String q = body.get("question");
        if (q == null || q.isBlank()) return ResponseEntity.badRequest().body(Map.of("error", "question required"));
        String reply = coach.ask(username(), key, q.trim());
        return ResponseEntity.ok(Map.of("reply", reply));
    }
}
