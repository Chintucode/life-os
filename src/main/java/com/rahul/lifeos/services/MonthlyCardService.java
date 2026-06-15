package com.rahul.lifeos.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rahul.lifeos.models.*;
import com.rahul.lifeos.repositories.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDate;
import java.util.*;

/**
 * Builds the monthly "Aura card" entirely server-side (no browser) and sends it
 * as an HTML email via Resend. Stats come from MySQL: journals, expenses, the
 * habit_completions log, and the cloud-synced life record in user_blobs
 * (aura history, lines, reflections).
 */
@Service
public class MonthlyCardService {

    private final JournalEntryRepository journals;
    private final ExpenseRepository expenses;
    private final HabitCompletionRepository completions;
    private final HabitRepository habits;
    private final UserRepository users;
    private final UserBlobRepository blobs;
    private final GeminiService gemini;
    private final ObjectMapper mapper = new ObjectMapper();

    @Value("${resend.api-key:}")        private String resendKey;
    @Value("${mail.from:Life OS <onboarding@resend.dev>}") private String mailFrom;
    @Value("${app.url:http://localhost:8080}")            private String appUrl;

    private static final String[] MOODS = {"Heavy", "Low", "Steady", "Good", "Radiant"};
    private static final Map<String, String> CAT = Map.of(
            "food","Food","transport","Transport","housing","Housing","clothes","Clothing",
            "electronics","Electronics","health","Health","savings","Savings","random","Other");

    public MonthlyCardService(JournalEntryRepository journals, ExpenseRepository expenses,
                              HabitCompletionRepository completions, HabitRepository habits,
                              UserRepository users, UserBlobRepository blobs, GeminiService gemini) {
        this.journals = journals; this.expenses = expenses; this.completions = completions;
        this.habits = habits; this.users = users; this.blobs = blobs; this.gemini = gemini;
    }

    public boolean isConfigured() { return resendKey != null && !resendKey.isBlank(); }

    // ── Stats ─────────────────────────────────────────────────────────
    /** Compute the month's stats for a user. monthKey = "YYYY-MM". */
    public Map<String, Object> computeStats(String username, String monthKey) {
        User user = users.findByUsername(username).orElse(null);
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("month", prettyMonth(monthKey));
        s.put("monthKey", monthKey);

        LocalDate first = LocalDate.parse(monthKey + "-01");
        LocalDate last  = first.withDayOfMonth(first.lengthOfMonth());
        Set<String> activeDays = new HashSet<>();

        // Journals
        int jCount = 0; int[] moodDist = new int[5];
        if (user != null) {
            for (JournalEntry j : journals.findByUser(user)) {
                String d = j.getDate();
                if (d != null && d.startsWith(monthKey)) {
                    jCount++;
                    int m = j.getMood(); if (m >= 1 && m <= 5) moodDist[m - 1]++;
                    activeDays.add(d.substring(0, 10));
                }
            }
        }
        int dom = 2; for (int i = 0; i < 5; i++) if (moodDist[i] > moodDist[dom]) dom = i;
        s.put("journalEntries", jCount);
        s.put("dominantMood", jCount > 0 ? MOODS[dom] : "Steady");

        // Expenses
        double spent = 0; Map<String, Double> byCat = new HashMap<>();
        for (Expense e : expenses.findAllByUsernameOrderByDateDesc(username)) {
            String d = e.getDate();
            if (d != null && d.startsWith(monthKey)) {
                double amt = e.getAmount() == null ? 0 : e.getAmount();
                spent += amt;
                String c = e.getCategory() == null ? "random" : e.getCategory();
                byCat.merge(c, amt, Double::sum);
                activeDays.add(d.substring(0, 10));
            }
        }
        String topCat = byCat.entrySet().stream().max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey).orElse(null);
        s.put("spent", Math.round(spent));
        s.put("topCategory", topCat == null ? null : CAT.getOrDefault(topCat, topCat));

        // Habit completions (durable log)
        var comps = completions.findByUsernameAndCompletionDateBetween(username, first, last);
        for (var c : comps) activeDays.add(c.getCompletionDate().toString());
        s.put("habitCheckins", comps.size());
        int longestStreak = 0; String streakName = null;
        if (user != null) {
            for (Habit h : habits.findByUser(user)) {
                int st = h.getCurrentStreak();
                if (st > longestStreak) { longestStreak = st; streakName = h.getName(); }
            }
        }
        s.put("longestStreak", longestStreak);
        s.put("streakHabit", streakName);

        // ── user_blobs: aura / lines / reflections ──
        int auraAvg = 0; String bestDate = null; int bestAvg = 0;
        JsonNode aura = blob(username, "lifeos_aura_history");
        if (aura != null) {
            int sum = 0, n = 0;
            for (Iterator<String> it = aura.fieldNames(); it.hasNext(); ) {
                String d = it.next();
                if (!d.startsWith(monthKey)) continue;
                int avg = aura.get(d).path("avg").asInt(0);
                sum += avg; n++; activeDays.add(d);
                if (avg > bestAvg) { bestAvg = avg; bestDate = d; }
            }
            auraAvg = n > 0 ? Math.round((float) sum / n) : 0;
        }
        s.put("averageAura", auraAvg);
        s.put("bestDay", bestDate); s.put("bestDayAura", bestAvg);

        int kept = 0, broke = 0;
        JsonNode lines = blob(username, "lifeos_lines");
        if (lines != null && lines.has("log")) {
            JsonNode log = lines.get("log");
            for (Iterator<String> it = log.fieldNames(); it.hasNext(); ) {
                String d = it.next();
                if (!d.startsWith(monthKey)) continue;
                activeDays.add(d);
                for (JsonNode v : log.get(d)) {
                    if ("kept".equals(v.asText())) kept++;
                    else if ("broke".equals(v.asText())) broke++;
                }
            }
        }
        s.put("linesHeldPct", (kept + broke) > 0 ? Math.round(100f * kept / (kept + broke)) : null);

        int yes = 0, total = 0;
        JsonNode refl = blob(username, "lifeos_reflections");
        if (refl != null) {
            for (Iterator<String> it = refl.fieldNames(); it.hasNext(); ) {
                String d = it.next();
                if (!d.startsWith(monthKey)) continue;
                JsonNode day = refl.get(d);
                if (day.hasNonNull("evening")) { total++; if (day.get("evening").asInt() == 1) yes++; activeDays.add(d); }
            }
        }
        s.put("intentionYesPct", total > 0 ? Math.round(100f * yes / total) : null);

        s.put("daysActive", activeDays.size());

        // Month score → vibe
        int score = auraAvg;
        if (auraAvg == 0) {
            List<Integer> parts = new ArrayList<>();
            if (s.get("linesHeldPct") != null) parts.add((Integer) s.get("linesHeldPct"));
            if (s.get("intentionYesPct") != null) parts.add((Integer) s.get("intentionYesPct"));
            if (jCount > 0) parts.add(Math.min(100, jCount * 6));
            score = parts.isEmpty() ? 0 : (int) Math.round(parts.stream().mapToInt(i -> i).average().orElse(0));
        }
        s.put("score", score);
        s.put("vibe", vibeWord(score));
        return s;
    }

    private JsonNode blob(String username, String key) {
        try {
            return blobs.findByUsernameAndKey(username, key)
                    .map(b -> { try { return mapper.readTree(b.getValue()); } catch (Exception e) { return null; } })
                    .orElse(null);
        } catch (Exception e) { return null; }
    }

    // ── Recap ─────────────────────────────────────────────────────────
    public String recap(Map<String, Object> stats, Map<String, Object> prev) {
        try {
            Map<String, Object> facts = new LinkedHashMap<>(stats);
            facts.put("prevDaysActive", prev.get("daysActive"));
            facts.put("prevAverageAura", prev.get("averageAura"));
            facts.put("prevJournalEntries", prev.get("journalEntries"));
            facts.put("prevSpent", prev.get("spent"));
            facts.put("prevLinesHeldPct", prev.get("linesHeldPct"));
            facts.put("prevIntentionYesPct", prev.get("intentionYesPct"));
            String prompt = "You are the reflective voice of 'Life OS' — perceptive, composed, warm but dignified. " +
                    "Below is a JSON summary of a user's month with comparisons to the previous month. Write a short " +
                    "recap, 3 to 4 sentences, second person. Do not greet or use salutations; open with the most " +
                    "meaningful change or win, using the real numbers. If something slipped, name it once, plainly. " +
                    "No cheerleading, no exclamation marks, no markdown, no preamble.\n\nDATA:\n" + mapper.writeValueAsString(facts);
            String t = gemini.complete(prompt);
            return t != null ? t : localRecap(stats);
        } catch (Exception e) { return localRecap(stats); }
    }

    private String localRecap(Map<String, Object> s) {
        List<String> b = new ArrayList<>();
        int days = (int) s.getOrDefault("daysActive", 0);
        if (days > 0) b.add("You showed up " + days + (days == 1 ? " day" : " days") + " this month");
        int streak = (int) s.getOrDefault("longestStreak", 0);
        if (streak >= 3) b.add("with a " + streak + "-day streak going");
        int jc = (int) s.getOrDefault("journalEntries", 0);
        if (jc > 0) b.add("and wrote " + jc + (jc == 1 ? " journal entry" : " journal entries"));
        return b.isEmpty() ? "A fresh month, ready to be written." : String.join(", ", b) + ".";
    }

    // ── HTML email ────────────────────────────────────────────────────
    public String renderEmailHtml(Map<String, Object> s, String recap) {
        String grad = gradientFor((int) s.get("score"));
        String glow = glowFor((int) s.get("score"));
        String link = appUrl + "/#/wrapped?m=" + s.get("monthKey");

        StringBuilder stats = new StringBuilder();
        stat(stats, String.valueOf(s.get("daysActive")), "days you showed up");
        if ((int) s.get("averageAura") > 0) stat(stats, s.get("averageAura") + "%", "average aura");
        if ((int) s.get("journalEntries") > 0) stat(stats, String.valueOf(s.get("journalEntries")),
                "journal entries · mostly " + String.valueOf(s.get("dominantMood")).toLowerCase());
        if ((int) s.get("longestStreak") >= 3) stat(stats, s.get("longestStreak") + "d", "longest streak");
        if ((long) s.get("spent") > 0) stat(stats, "₹" + s.get("spent"),
                s.get("topCategory") != null ? "spent · most on " + s.get("topCategory") : "spent");
        if (s.get("linesHeldPct") != null) stat(stats, s.get("linesHeldPct") + "%", "lines held");
        if (s.get("intentionYesPct") != null) stat(stats, s.get("intentionYesPct") + "%", "days that became what you wanted");

        return """
            <div style="margin:0;padding:0;background:#0a0a0a;">
            <div style="max-width:560px;margin:0 auto;padding:48px 32px;background:#0a0a0a;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display',Segoe UI,Inter,sans-serif;">
              <div style="font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:#a1a1a6;text-align:center;">Life OS · %MONTH%</div>
              <div style="width:140px;height:140px;border-radius:50%%;margin:32px auto 28px;background:%GRAD%;box-shadow:0 0 70px %GLOW%;"></div>
              <div style="font-size:44px;font-weight:600;letter-spacing:-0.03em;text-align:center;line-height:1;">%VIBE%</div>
              <p style="font-size:16px;line-height:1.6;color:#c7c7cc;text-align:center;max-width:440px;margin:22px auto 32px;">%RECAP%</p>
              <table width="100%%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;">%STATS%</table>
              <a href="%LINK%" style="display:block;text-align:center;background:#f5f5f7;color:#0a0a0a;text-decoration:none;font-weight:600;font-size:15px;padding:15px;border-radius:14px;">Open your month  →</a>
              <p style="font-size:12px;color:#6e6e73;text-align:center;margin-top:28px;">Life OS · your month, in one card</p>
            </div>
            </div>
            """
            .replace("%MONTH%", esc((String) s.get("month")))
            .replace("%GRAD%", grad).replace("%GLOW%", glow)
            .replace("%VIBE%", esc((String) s.get("vibe")))
            .replace("%RECAP%", esc(recap))
            .replace("%STATS%", stats.toString())
            .replace("%LINK%", link);
    }

    private void stat(StringBuilder sb, String n, String l) {
        sb.append("<tr><td style=\"padding:12px 0;border-bottom:1px solid rgba(255,255,255,0.08);\">")
          .append("<span style=\"font-size:26px;font-weight:650;color:#f5f5f7;\">").append(esc(n)).append("</span>")
          .append("<span style=\"font-size:13px;color:#86868b;margin-left:12px;\">").append(esc(l)).append("</span>")
          .append("</td></tr>");
    }

    // ── Send ──────────────────────────────────────────────────────────
    public boolean sendCardEmail(String username, String monthKey) {
        User user = users.findByUsername(username).orElse(null);
        if (user == null || user.getEmail() == null || user.getEmail().isBlank()) return false;
        if (!isConfigured()) return false;

        Map<String, Object> stats = computeStats(username, monthKey);
        Map<String, Object> prev  = computeStats(username, prevMonth(monthKey));
        String html = renderEmailHtml(stats, recap(stats, prev));

        try {
            Map<String, Object> body = Map.of(
                    "from", mailFrom,
                    "to", List.of(user.getEmail()),
                    "subject", "Your " + stats.get("month") + " on Life OS — " + stats.get("vibe"),
                    "html", html);
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.setBearerAuth(resendKey);
            ResponseEntity<String> res = new RestTemplate().postForEntity(
                    "https://api.resend.com/emails",
                    new HttpEntity<>(mapper.writeValueAsString(body), headers), String.class);
            return res.getStatusCode().is2xxSuccessful();
        } catch (Exception e) {
            System.err.println("Resend send failed for " + username + ": " + e.getMessage());
            return false;
        }
    }

    // ── helpers ───────────────────────────────────────────────────────
    public static String prevMonth(String monthKey) {
        LocalDate d = LocalDate.parse(monthKey + "-01").minusMonths(1);
        return String.format("%04d-%02d", d.getYear(), d.getMonthValue());
    }
    private String prettyMonth(String monthKey) {
        LocalDate d = LocalDate.parse(monthKey + "-01");
        String m = d.getMonth().name();
        return m.charAt(0) + m.substring(1).toLowerCase() + " " + d.getYear();
    }
    private String vibeWord(int score) {
        if (score >= 80) return "Radiant.";
        if (score >= 65) return "Focused.";
        if (score >= 45) return "Steady.";
        if (score >= 25) return "Drifting.";
        return "Quiet.";
    }
    private String gradientFor(int score) {
        String[] c = score >= 80 ? new String[]{"#fde68a","#34d399","#0d9488","#022c22"}
                   : score >= 65 ? new String[]{"#c4b5fd","#818cf8","#4338ca","#1e1b4b"}
                   : score >= 45 ? new String[]{"#a5b4fc","#6366f1","#312e81","#0c0a1f"}
                   : score >= 25 ? new String[]{"#cbd5e1","#64748b","#1e293b","#0a0a0a"}
                   :               new String[]{"#737373","#525252","#262626","#0a0a0a"};
        return "radial-gradient(circle at 32% 28%, " + c[0] + " 0%, " + c[1] + " 25%, " + c[2] + " 55%, " + c[3] + " 85%)";
    }
    private String glowFor(int score) {
        if (score >= 80) return "rgba(52,211,153,0.40)";
        if (score >= 65) return "rgba(129,140,248,0.40)";
        if (score >= 45) return "rgba(99,102,241,0.30)";
        return "rgba(115,115,115,0.20)";
    }
    private static String esc(String s) {
        return s == null ? "" : s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;");
    }
}
