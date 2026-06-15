package com.rahul.lifeos.models;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
@Table(name = "habits")
public class Habit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    private String emoji;

    // weeklyHistory: 7 chars, index = JS getDay() (0=Sun, 1=Mon … 6=Sat)
    // Resets to "0000000" every Sunday via HabitController.ensureCurrentWeek()
    private String weeklyHistory = "0000000";

    private int targetPerWeek;

    // Date the habit was created. Lets the perfect-day streak ignore days before
    // the habit existed. Legacy rows (null) are treated as "always present".
    private LocalDate createdAt;

    // ── Streak: persists across weeks using lastCompletionDate ───────────────
    // No longer recalculated from weeklyHistory — maintained as a running total.
    // Only resets when a day is missed (gap > 1 day in lastCompletionDate).
    private int currentStreak;

    private boolean completedToday;
    private LocalDate lastCompletionDate;

    // ── Week reset tracking ───────────────────────────────────────────────────
    private LocalDate lastResetDate;

    // ── Completion counters ───────────────────────────────────────────────────
    // totalCompletions: all-time count, never resets
    private int totalCompletions;

    // monthlyCompletions: resets on 1st of each month
    private int monthlyCompletions;
    private LocalDate monthlyResetDate;

    // ── Regeneration tracking ─────────────────────────────────────────────────
    // Tracks how many streak regenerations have been used this month (optional cap)
    private int monthlyRegenerations;

    @PrePersist
    public void prePersist() {
        if (this.weeklyHistory == null) this.weeklyHistory = "0000000";
        if (this.lastResetDate == null) {
            this.lastResetDate = LocalDate.now().with(
                java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.SUNDAY)
            );
        }
        if (this.monthlyResetDate == null) {
            this.monthlyResetDate = LocalDate.now().withDayOfMonth(1);
        }
        if (this.createdAt == null) {
            this.createdAt = LocalDate.now();
        }
    }

    public Habit() {}

    // ── Getters & Setters ─────────────────────────────────────────────────────

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getEmoji() { return emoji; }
    public void setEmoji(String emoji) { this.emoji = emoji; }

    public String getWeeklyHistory() { return weeklyHistory; }
    public void setWeeklyHistory(String weeklyHistory) { this.weeklyHistory = weeklyHistory; }

    public int getTargetPerWeek() { return targetPerWeek; }
    public void setTargetPerWeek(int targetPerWeek) { this.targetPerWeek = targetPerWeek; }

    public LocalDate getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDate createdAt) { this.createdAt = createdAt; }

    public int getCurrentStreak() { return currentStreak; }
    public void setCurrentStreak(int currentStreak) { this.currentStreak = currentStreak; }

    public boolean isCompletedToday() { return completedToday; }
    public void setCompletedToday(boolean completedToday) { this.completedToday = completedToday; }

    public LocalDate getLastCompletionDate() { return lastCompletionDate; }
    public void setLastCompletionDate(LocalDate lastCompletionDate) { this.lastCompletionDate = lastCompletionDate; }

    public LocalDate getLastResetDate() { return lastResetDate; }
    public void setLastResetDate(LocalDate lastResetDate) { this.lastResetDate = lastResetDate; }

    public int getTotalCompletions() { return totalCompletions; }
    public void setTotalCompletions(int totalCompletions) { this.totalCompletions = totalCompletions; }

    public int getMonthlyCompletions() { return monthlyCompletions; }
    public void setMonthlyCompletions(int monthlyCompletions) { this.monthlyCompletions = monthlyCompletions; }

    public LocalDate getMonthlyResetDate() { return monthlyResetDate; }
    public void setMonthlyResetDate(LocalDate monthlyResetDate) { this.monthlyResetDate = monthlyResetDate; }

    public int getMonthlyRegenerations() { return monthlyRegenerations; }
    public void setMonthlyRegenerations(int monthlyRegenerations) { this.monthlyRegenerations = monthlyRegenerations; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
}
