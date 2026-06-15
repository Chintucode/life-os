package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.Habit;
import com.rahul.lifeos.models.HabitCompletion;
import com.rahul.lifeos.models.User;
import com.rahul.lifeos.repositories.HabitRepository;
import com.rahul.lifeos.repositories.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.*;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/habits")
public class HabitController {

    private final HabitRepository repository;
    private final UserRepository userRepository;
    private final com.rahul.lifeos.repositories.HabitCompletionRepository completions;

    public HabitController(HabitRepository repository, UserRepository userRepository,
                           com.rahul.lifeos.repositories.HabitCompletionRepository completions) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.completions = completions;
    }

    // Durable per-day completion log (powers historical monthly stats).
    private void logCompletion(String username, Long habitId, LocalDate date, boolean done) {
        if (done) {
            if (completions.findByHabitIdAndCompletionDate(habitId, date).isEmpty()) {
                completions.save(new com.rahul.lifeos.models.HabitCompletion(username, habitId, date));
            }
        } else {
            completions.deleteByHabitIdAndCompletionDate(habitId, date);
        }
    }

    // ── Auth helper ───────────────────────────────────────────────────────────
    private User getAuthenticatedUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }

    // ── Week boundary: Sunday that starts current JS week (getDay() = 0) ─────
    private LocalDate currentWeekStart() {
        return LocalDate.now().with(TemporalAdjusters.previousOrSame(DayOfWeek.SUNDAY));
    }

    // ── Convert Java DayOfWeek → JS getDay() index ────────────────────────────
    // Java: Mon=1...Sat=6, Sun=7  →  JS: Sun=0, Mon=1...Sat=6
    private int toJsDay(LocalDate date) {
        return date.getDayOfWeek().getValue() % 7;
    }

    // ── Reset weeklyHistory if we've entered a new week ───────────────────────
    // Streak is handled separately by ensureStreakFresh (runs daily, not just at
    // the week rollover) so it stays accurate every day.
    private Habit ensureCurrentWeek(Habit habit) {
        LocalDate weekStart = currentWeekStart();
        LocalDate lastReset = habit.getLastResetDate();
        if (lastReset == null || lastReset.isBefore(weekStart)) {
            habit.setWeeklyHistory("0000000");
            habit.setCompletedToday(false);
            habit.setLastResetDate(weekStart);
            repository.save(habit);
        }
        return habit;
    }

    // ── Daily streak-staleness check ──────────────────────────────────────────
    // A streak chain breaks the instant a whole day passes with no completion.
    // lastCompletionDate of today (done today) or yesterday (today isn't over
    // yet, so the chain is still alive) keeps it; anything older means a day was
    // missed → the streak is stale and must read 0. Runs on every read so the
    // number is correct every day, not frozen until the Sunday week rollover.
    private Habit ensureStreakFresh(Habit habit) {
        if (habit.getCurrentStreak() <= 0) return habit;
        LocalDate yesterday = LocalDate.now().minusDays(1);
        LocalDate lastComp  = habit.getLastCompletionDate();
        if (lastComp == null || lastComp.isBefore(yesterday)) {
            habit.setCurrentStreak(0);
            repository.save(habit);
        }
        return habit;
    }

    // ── Reset monthlyCompletions on 1st of new month ─────────────────────────
    private Habit ensureCurrentMonth(Habit habit) {
        LocalDate firstOfMonth = LocalDate.now().withDayOfMonth(1);
        LocalDate lastReset    = habit.getMonthlyResetDate();
        if (lastReset == null || lastReset.isBefore(firstOfMonth)) {
            habit.setMonthlyCompletions(0);
            habit.setMonthlyRegenerations(0);
            habit.setMonthlyResetDate(firstOfMonth);
        }
        return habit;
    }

    // ═════════════════════════════════════════════════════════════════════════
    // 1. GET ALL HABITS
    // ═════════════════════════════════════════════════════════════════════════
    @GetMapping
    public List<Habit> getAllHabits() {
        User currentUser = getAuthenticatedUser();
        List<Habit> habits = repository.findByUser(currentUser);
        for (Habit h : habits) {
            ensureCurrentWeek(h);
            ensureCurrentMonth(h);
            ensureStreakFresh(h);
        }
        return repository.findByUser(currentUser);
    }

    // ═════════════════════════════════════════════════════════════════════════
    // 1b. STREAKS — derived live from the durable habit_completions log
    //     · showUpStreak  : consecutive days with ≥1 habit completed (lenient)
    //     · perfectStreak : consecutive days EVERY current habit was completed
    //     Both are computed from the per-day log, not the stored counter, so they
    //     are always correct (no toggle/unmark/week-reset bookkeeping to drift).
    //     "Today isn't over": an incomplete today does not break a streak — we
    //     count up to yesterday until today itself qualifies.
    // ═════════════════════════════════════════════════════════════════════════
    @GetMapping("/streaks")
    public Map<String, Object> getStreaks() {
        User user = getAuthenticatedUser();
        List<Habit> habits = repository.findByUser(user);
        // Keep week/month/streak housekeeping consistent with the main read.
        for (Habit h : habits) {
            ensureCurrentWeek(h);
            ensureCurrentMonth(h);
            ensureStreakFresh(h);
        }

        LocalDate today = LocalDate.now();
        int totalHabits = habits.size();

        // Group the last ~13 months of completions by day → set of habitIds done.
        List<HabitCompletion> comps = completions.findByUsernameAndCompletionDateBetween(
                user.getUsername(), today.minusDays(400), today);
        Map<LocalDate, Set<Long>> byDay = new HashMap<>();
        for (HabitCompletion c : comps) {
            byDay.computeIfAbsent(c.getCompletionDate(), d -> new HashSet<>()).add(c.getHabitId());
        }

        Set<Long> doneTodaySet = byDay.getOrDefault(today, Collections.emptySet());
        int doneToday = 0;
        for (Habit h : habits) if (doneTodaySet.contains(h.getId())) doneToday++;

        // missingToday = habits OBLIGATED today but not yet satisfied (excludes
        // flexible N×/week habits that already hit their weekly quota).
        List<Map<String, Object>> missingToday = new ArrayList<>();
        for (Habit h : unsatisfiedOn(habits, byDay, today)) {
            Map<String, Object> m = new HashMap<>();
            m.put("id", h.getId());
            m.put("name", h.getName());
            m.put("emoji", h.getEmoji());
            missingToday.add(m);
        }
        boolean perfectToday = isPerfectDay(habits, byDay, today);

        // Perfect streak: walk back over perfect days. An incomplete today does
        // not break it — start from yesterday until today itself is perfect.
        LocalDate cursor = perfectToday ? today : today.minusDays(1);
        int perfectStreak = 0;
        while (isPerfectDay(habits, byDay, cursor)) {
            perfectStreak++;
            cursor = cursor.minusDays(1);
        }

        Map<String, Object> out = new HashMap<>();
        out.put("showUpStreak", showUpStreak(byDay, today));
        out.put("perfectStreak", perfectStreak);
        out.put("perfectToday", perfectToday);
        out.put("totalHabits", totalHabits);
        out.put("doneToday", doneToday);
        out.put("missingToday", missingToday);
        return out;
    }

    private LocalDate weekStartOf(LocalDate d) {
        return d.with(TemporalAdjusters.previousOrSame(DayOfWeek.SUNDAY));
    }

    // Habits obligated on `day` but not satisfied. A habit is considered only if
    // it existed on `day` (createdAt ≤ day; null = always existed). It's satisfied
    // if it was done that day, OR a flexible N×/week habit had already met its
    // weekly target earlier that week (so it stops nagging once the quota is hit).
    // Daily habits (target ≥ 7) can never pre-meet the quota mid-week, so they
    // always require the day's completion.
    private List<Habit> unsatisfiedOn(List<Habit> habits, Map<LocalDate, Set<Long>> byDay, LocalDate day) {
        List<Habit> out = new ArrayList<>();
        Set<Long> doneThatDay = byDay.getOrDefault(day, Collections.emptySet());
        LocalDate ws = weekStartOf(day);
        for (Habit h : habits) {
            if (h.getCreatedAt() != null && h.getCreatedAt().isAfter(day)) continue; // didn't exist yet
            if (doneThatDay.contains(h.getId())) continue;                            // done → satisfied
            int target = h.getTargetPerWeek() >= 1 ? h.getTargetPerWeek() : 7;
            int before = 0;
            for (LocalDate d = ws; d.isBefore(day); d = d.plusDays(1)) {
                if (byDay.getOrDefault(d, Collections.emptySet()).contains(h.getId())) before++;
            }
            if (before >= target) continue;                                          // quota already met → free
            out.add(h);
        }
        return out;
    }

    // A perfect day: at least one habit existed and none were left unsatisfied.
    private boolean isPerfectDay(List<Habit> habits, Map<LocalDate, Set<Long>> byDay, LocalDate day) {
        boolean anyExisted = false;
        for (Habit h : habits) {
            if (h.getCreatedAt() == null || !h.getCreatedAt().isAfter(day)) { anyExisted = true; break; }
        }
        return anyExisted && unsatisfiedOn(habits, byDay, day).isEmpty();
    }

    // Consecutive days with ≥1 completion, ending today (or yesterday if today
    // has none yet — today isn't over).
    private int showUpStreak(Map<LocalDate, Set<Long>> byDay, LocalDate today) {
        LocalDate cursor = byDay.getOrDefault(today, Collections.emptySet()).isEmpty()
                ? today.minusDays(1) : today;
        int streak = 0;
        while (!byDay.getOrDefault(cursor, Collections.emptySet()).isEmpty()) {
            streak++;
            cursor = cursor.minusDays(1);
        }
        return streak;
    }

    // ═════════════════════════════════════════════════════════════════════════
    // 2. ADD A HABIT
    // ═════════════════════════════════════════════════════════════════════════
    @PostMapping
    public Habit addHabit(@RequestBody Habit habit) {
        User currentUser = getAuthenticatedUser();
        habit.setUser(currentUser);
        if (habit.getWeeklyHistory() == null || habit.getWeeklyHistory().isEmpty()) {
            habit.setWeeklyHistory("0000000");
        }
        habit.setLastResetDate(currentWeekStart());
        habit.setMonthlyResetDate(LocalDate.now().withDayOfMonth(1));
        habit.setCurrentStreak(0);
        habit.setTotalCompletions(0);
        habit.setMonthlyCompletions(0);
        return repository.save(habit);
    }

    // ═════════════════════════════════════════════════════════════════════════
    // 3. DELETE
    // ═════════════════════════════════════════════════════════════════════════
    @DeleteMapping("/{id}")
    public void deleteHabit(@PathVariable Long id) {
        Habit habit = repository.findById(id)
                .orElseThrow(() -> new RuntimeException("Habit not found"));
        User currentUser = getAuthenticatedUser();
        if (!habit.getUser().getId().equals(currentUser.getId())) {
            throw new RuntimeException("Unauthorized");
        }
        completions.deleteByHabitId(id);
        repository.deleteById(id);
    }

    // ═════════════════════════════════════════════════════════════════════════
    // 4. TOGGLE DAY — main daily interaction
    //    Cross-week streak: maintained via lastCompletionDate, not weeklyHistory
    // ═════════════════════════════════════════════════════════════════════════
    @PutMapping("/{id}/toggleDay")
    public Habit toggleDay(
            @PathVariable Long id,
            @RequestParam int dayIndex,   // JS getDay(): 0=Sun…6=Sat
            @RequestParam boolean isDone
    ) {
        Habit habit = repository.findById(id).orElseThrow();
        User currentUser = getAuthenticatedUser();
        if (!habit.getUser().getId().equals(currentUser.getId())) {
            throw new RuntimeException("Unauthorized");
        }

        habit = ensureCurrentWeek(habit);
        habit = ensureCurrentMonth(habit);

        // ── Write the toggled bit into weeklyHistory ───────────────────────
        StringBuilder history = new StringBuilder(
                habit.getWeeklyHistory() != null ? habit.getWeeklyHistory() : "0000000"
        );
        if (history.length() != 7) history = new StringBuilder("0000000");
        history.setCharAt(dayIndex, isDone ? '1' : '0');
        habit.setWeeklyHistory(history.toString());

        // Mirror into the durable per-day log. The toggled day's real date is
        // this week's Sunday + dayIndex (weeklyHistory is Sun=0…Sat=6).
        logCompletion(currentUser.getUsername(), id, currentWeekStart().plusDays(dayIndex), isDone);

        // ── Determine if this toggle is for today ──────────────────────────
        int todayJsIndex = toJsDay(LocalDate.now());
        boolean isToday  = (dayIndex == todayJsIndex);

        // ── Sync completedToday ────────────────────────────────────────────
        habit.setCompletedToday(history.charAt(todayJsIndex) == '1');

        // ── Cross-week streak logic (only for today's toggle) ──────────────
        if (isToday) {
            LocalDate today     = LocalDate.now();
            LocalDate yesterday = today.minusDays(1);
            LocalDate lastComp  = habit.getLastCompletionDate();

            if (isDone) {
                // Consecutive if last completion was yesterday or today
                if (lastComp != null && (lastComp.equals(yesterday) || lastComp.equals(today))) {
                    // yesterday → today: extend streak
                    if (lastComp.equals(yesterday)) {
                        habit.setCurrentStreak(habit.getCurrentStreak() + 1);
                    }
                    // today already counted (double tap): no change
                } else {
                    // Gap > 1 day → fresh start
                    habit.setCurrentStreak(1);
                }
                habit.setLastCompletionDate(today);
                habit.setTotalCompletions(habit.getTotalCompletions() + 1);
                habit.setMonthlyCompletions(habit.getMonthlyCompletions() + 1);
            } else {
                // Unmarking today
                habit.setCurrentStreak(Math.max(0, habit.getCurrentStreak() - 1));
                habit.setTotalCompletions(Math.max(0, habit.getTotalCompletions() - 1));
                habit.setMonthlyCompletions(Math.max(0, habit.getMonthlyCompletions() - 1));
                // Roll lastCompletionDate back — but only claim yesterday if
                // yesterday was actually done (visible in this week's history).
                if (lastComp != null && lastComp.equals(today)) {
                    int yesterdayJs = toJsDay(yesterday);
                    boolean yesterdayDone =
                            yesterday.compareTo(currentWeekStart()) >= 0 &&
                            history.charAt(yesterdayJs) == '1';
                    habit.setLastCompletionDate(yesterdayDone ? yesterday : null);
                }
            }
        }

        return repository.save(habit);
    }

    // ═════════════════════════════════════════════════════════════════════════
    // 5. REGENERATE — retroactively mark yesterday as done
    //
    //    Conditions:
    //    · Yesterday must not already be marked done
    //    · Capped at 3 regenerations per month to prevent abuse
    //    · If yesterday is in the current week → flips weeklyHistory bit
    //    · If yesterday crossed into last week → only updates counters + streak
    //    · Always increments totalCompletions + monthlyCompletions
    //    · If yesterday fills a gap (today done, yesterday was missed):
    //        streak stays the same (it was already counting today's chain)
    //    · If yesterday was the last done day (streak was alive before the miss):
    //        streak += 1 (gap filled, chain extended)
    // ═════════════════════════════════════════════════════════════════════════
    @PutMapping("/{id}/regenerate")
    public ResponseEntity<?> regenerateYesterday(@PathVariable Long id) {
        Habit habit = repository.findById(id).orElseThrow();
        User currentUser = getAuthenticatedUser();
        if (!habit.getUser().getId().equals(currentUser.getId())) {
            return ResponseEntity.status(403).body(Map.of("error", "Unauthorized"));
        }

        habit = ensureCurrentWeek(habit);
        habit = ensureCurrentMonth(habit);

        // ── Cap: max 3 regenerations per month ────────────────────────────
        if (habit.getMonthlyRegenerations() >= 3) {
            return ResponseEntity.badRequest().body(
                Map.of("error", "Regeneration limit reached (3 per month). Keep going from today.")
            );
        }

        LocalDate yesterday    = LocalDate.now().minusDays(1);
        LocalDate weekStart    = currentWeekStart();
        int       yesterdayJs  = toJsDay(yesterday);

        // ── Check if yesterday is already marked done ──────────────────────
        if (yesterday.compareTo(weekStart) >= 0) {
            // Yesterday is in the current week — check weeklyHistory
            String hist = habit.getWeeklyHistory() != null ? habit.getWeeklyHistory() : "0000000";
            if (hist.length() > yesterdayJs && hist.charAt(yesterdayJs) == '1') {
                return ResponseEntity.badRequest().body(
                    Map.of("error", "Yesterday is already marked done.")
                );
            }
            // Flip the bit
            StringBuilder sb = new StringBuilder(hist.length() == 7 ? hist : "0000000");
            sb.setCharAt(yesterdayJs, '1');
            habit.setWeeklyHistory(sb.toString());
        }
        // If yesterday was in last week, we can't modify that weeklyHistory
        // (it's been reset) — we just update the counters and streak below.

        // ── Streak recalculation ───────────────────────────────────────────
        // Four cases:
        // A) lastCompletionDate == yesterday → already done, handled above
        // B) lastCompletionDate == day before yesterday → yesterday was the gap
        //    → filling it means streak was N (up to day before yesterday),
        //      yesterday now done = N+1, and if today is also done = N+2
        //    → just set lastCompletionDate = yesterday, streak += 1
        // C) lastCompletionDate is further back → multiple-day gap
        //    → yesterday is isolated, doesn't fix streak
        //    → just increment counts, leave streak alone
        // D) lastCompletionDate == today → user did today but missed yesterday
        //    → streak is currently counting from today as a fresh start (= 1 or more)
        //    → filling yesterday means the chain was actually longer
        //    → streak += 1, lastCompletionDate stays today
        LocalDate lastComp        = habit.getLastCompletionDate();
        LocalDate dayBeforeYest   = yesterday.minusDays(1);
        LocalDate today           = LocalDate.now();

        if (lastComp == null || lastComp.equals(dayBeforeYest)) {
            // Case B: yesterday fills a gap between dayBeforeYesterday and now
            habit.setCurrentStreak(habit.getCurrentStreak() + 1);
            habit.setLastCompletionDate(yesterday);
        } else if (lastComp.equals(today)) {
            // Case D: today is done, yesterday was the missed day behind it
            habit.setCurrentStreak(habit.getCurrentStreak() + 1);
            // lastCompletionDate stays as today
        } else if (!lastComp.equals(yesterday)) {
            // Case C: multi-day gap — yesterday starts a fresh 1-day chain, and
            // lastCompletionDate must advance so completing today extends it
            // to 2 instead of restarting at 1.
            habit.setCurrentStreak(1);
            habit.setLastCompletionDate(yesterday);
        }

        // ── Always update counters ─────────────────────────────────────────
        habit.setTotalCompletions(habit.getTotalCompletions() + 1);
        habit.setMonthlyCompletions(habit.getMonthlyCompletions() + 1);
        habit.setMonthlyRegenerations(habit.getMonthlyRegenerations() + 1);

        // Record yesterday in the durable log too.
        logCompletion(currentUser.getUsername(), id, yesterday, true);

        return ResponseEntity.ok(repository.save(habit));
    }
}
