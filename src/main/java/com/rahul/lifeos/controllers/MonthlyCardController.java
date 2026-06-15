package com.rahul.lifeos.controllers;

import com.rahul.lifeos.services.MonthlyCardService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Map;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/month-card")
public class MonthlyCardController {

    private final MonthlyCardService service;

    public MonthlyCardController(MonthlyCardService service) {
        this.service = service;
    }

    private String username() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }

    private String monthKeyOrLast(String m) {
        if (m != null && m.matches("\\d{4}-\\d{2}")) return m;
        LocalDate d = LocalDate.now().minusMonths(1);
        return String.format("%04d-%02d", d.getYear(), d.getMonthValue());
    }

    // Authoritative month stats (+ previous month for deltas), computed from
    // MySQL — journals, expenses, the habit-completion log, and the synced
    // aura/lines/reflections. The card renders from this so habits fully count.
    @GetMapping("/stats")
    public Map<String, Object> stats(@RequestParam(required = false) String m) {
        String key = monthKeyOrLast(m);
        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("stats", service.computeStats(username(), key));
        out.put("prevStats", service.computeStats(username(), MonthlyCardService.prevMonth(key)));
        return out;
    }

    // Send the card email now (defaults to last month) — for testing the pipe.
    @PostMapping("/send-test")
    public ResponseEntity<?> sendTest(@RequestParam(required = false) String m) {
        if (!service.isConfigured()) {
            return ResponseEntity.status(503).body(Map.of("error", "Email not configured — set RESEND_API_KEY."));
        }
        boolean ok = service.sendCardEmail(username(), monthKeyOrLast(m));
        return ok ? ResponseEntity.ok(Map.of("ok", true))
                  : ResponseEntity.status(500).body(Map.of("error", "Send failed — check the email on your account and the server log."));
    }

    // Preview the rendered HTML in the browser without sending.
    @GetMapping(value = "/preview", produces = "text/html")
    public String preview(@RequestParam(required = false) String m) {
        String key = monthKeyOrLast(m);
        var stats = service.computeStats(username(), key);
        var prev  = service.computeStats(username(), MonthlyCardService.prevMonth(key));
        return service.renderEmailHtml(stats, service.recap(stats, prev));
    }
}
