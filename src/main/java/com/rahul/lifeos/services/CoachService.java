package com.rahul.lifeos.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rahul.lifeos.models.CoachMessage;
import com.rahul.lifeos.models.MonthlySummary;
import com.rahul.lifeos.repositories.CoachMessageRepository;
import com.rahul.lifeos.repositories.MonthlySummaryRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;

/**
 * The "Monthly Coach": a warm friend-and-coach who reads your month's data and
 * writes you a short, honest letter — then answers follow-up questions grounded
 * in the same data. Letters are stored once per month (an archive), so they're
 * consistent and the coach can reference the past.
 */
@Service
public class CoachService {

    private final MonthlySummaryRepository summaries;
    private final CoachMessageRepository messages;
    private final MonthlyCardService cards;   // for computeStats()
    private final GeminiService gemini;
    private final ObjectMapper mapper = new ObjectMapper();

    public CoachService(MonthlySummaryRepository summaries, CoachMessageRepository messages,
                        MonthlyCardService cards, GeminiService gemini) {
        this.summaries = summaries; this.messages = messages; this.cards = cards; this.gemini = gemini;
    }

    /** The stored letter for a month, generating + saving it on first request. */
    public MonthlySummary getOrCreateLetter(String username, String monthKey) {
        Optional<MonthlySummary> existing = summaries.findByUsernameAndMonthKey(username, monthKey);
        if (existing.isPresent() && existing.get().getLetter() != null) return existing.get();

        Map<String, Object> stats = cards.computeStats(username, monthKey);
        Map<String, Object> prev  = cards.computeStats(username, MonthlyCardService.prevMonth(monthKey));
        String ai = gemini.complete(buildLetterPrompt(stats, prev));
        return save(existing, username, monthKey, stats, ai != null ? ai : localLetter(stats));
    }

    /** Force a fresh AI analysis. Returns null if the AI is unavailable / quota
     *  hit — in that case we deliberately do NOT overwrite the existing letter. */
    public MonthlySummary regenerate(String username, String monthKey) {
        Map<String, Object> stats = cards.computeStats(username, monthKey);
        Map<String, Object> prev  = cards.computeStats(username, MonthlyCardService.prevMonth(monthKey));
        String ai = gemini.complete(buildLetterPrompt(stats, prev));
        if (ai == null) return null; // keep the good letter; signal failure
        return save(summaries.findByUsernameAndMonthKey(username, monthKey), username, monthKey, stats, ai);
    }

    private MonthlySummary save(Optional<MonthlySummary> existing, String username, String monthKey,
                                Map<String, Object> stats, String letter) {
        MonthlySummary s = existing.orElseGet(MonthlySummary::new);
        s.setUsername(username);
        s.setMonthKey(monthKey);
        try { s.setStatsJson(mapper.writeValueAsString(stats)); } catch (Exception ignored) {}
        s.setLetter(letter);
        s.setCreatedAt(Instant.now().toString());
        return summaries.save(s);
    }

    public List<CoachMessage> thread(String username, String monthKey) {
        return messages.findByUsernameAndMonthKeyOrderByIdAsc(username, monthKey);
    }

    /** Answer a follow-up, grounded in the month's data + prior turns. */
    public String ask(String username, String monthKey, String question) {
        MonthlySummary s = getOrCreateLetter(username, monthKey);
        List<CoachMessage> prior = thread(username, monthKey);

        StringBuilder convo = new StringBuilder();
        for (CoachMessage m : prior) {
            convo.append(m.getRole().equals("user") ? "Them: " : "You: ").append(m.getContent()).append("\n");
        }

        String prompt = "You are the reflective voice of 'Life OS' — perceptive, composed, warm but dignified. " +
                "Here is the JSON of their month's data:\n" + safe(s.getStatsJson()) + "\n\n" +
                "The reflection you already wrote them:\n" + s.getLetter() + "\n\n" +
                (convo.length() > 0 ? "Conversation so far:\n" + convo + "\n" : "") +
                "They now ask: \"" + question + "\"\n\n" +
                "Answer in 2 to 4 sentences, grounded in their real numbers. No greetings or salutations, " +
                "no cheerleading, no exclamation marks, no markdown. If the data can't answer it, say so plainly " +
                "and offer one measured thought.";

        String reply = gemini.complete(prompt);
        if (reply == null) reply = "The connection to reflect isn't available right now — try again in a moment.";

        String now = Instant.now().toString();
        messages.save(new CoachMessage(username, monthKey, "user", question, now));
        messages.save(new CoachMessage(username, monthKey, "coach", reply, now));
        return reply;
    }

    // ── letter writer ─────────────────────────────────────────────────
    private String buildLetterPrompt(Map<String, Object> stats, Map<String, Object> prev) {
        try {
            Map<String, Object> facts = new LinkedHashMap<>(stats);
            facts.put("prevDaysActive", prev.get("daysActive"));
            facts.put("prevAverageAura", prev.get("averageAura"));
            facts.put("prevJournalEntries", prev.get("journalEntries"));
            facts.put("prevSpent", prev.get("spent"));
            facts.put("prevLinesHeldPct", prev.get("linesHeldPct"));
            facts.put("prevIntentionYesPct", prev.get("intentionYesPct"));

            return "You are the reflective voice of 'Life OS' — a perceptive, composed guide who has paid " +
                    "close attention to this person's month. Write a short reflection on their month, 4 to 6 sentences. " +
                    "Do NOT greet them or use any salutation ('Hey', 'Hi', 'Hello', 'friend', 'Dear', 'So,') — open " +
                    "directly with the most meaningful observation. Use the real numbers naturally. Name clearly what " +
                    "shifted versus last month. If something slipped, note it once, plainly and without judgement. " +
                    "Close with one grounded thought to carry into next month. The voice is warm but dignified, " +
                    "intelligent and specific — never a cheerleader, never casual or buddy-ish, never corporate, no " +
                    "exclamation marks. Plain, clean prose. No markdown, no lists, no preamble.\n\n" +
                    "THEIR MONTH (JSON, with last-month comparisons):\n" + mapper.writeValueAsString(facts);
        } catch (Exception e) {
            return "Write a short, composed reflection on this person's month in 4-6 sentences. No greeting.";
        }
    }

    private String localLetter(Map<String, Object> s) {
        int days = (int) s.getOrDefault("daysActive", 0);
        int jc = (int) s.getOrDefault("journalEntries", 0);
        int streak = (int) s.getOrDefault("longestStreak", 0);
        StringBuilder b = new StringBuilder();
        if (days > 0) b.append("This month you showed up on ").append(days).append(days == 1 ? " day" : " days");
        if (streak >= 3) b.append(", carrying a ").append(streak).append("-day streak");
        if (jc > 0) b.append(", and wrote ").append(jc).append(jc == 1 ? " entry" : " entries");
        if (b.length() == 0) return "A quiet month so far. The record is thin, which is its own kind of honesty — there is room here to begin.";
        b.append(". Steady, unhurried consistency is what compounds; let next month look much the same.");
        return b.toString();
    }

    private String safe(String s) { return s == null ? "{}" : s; }
}
