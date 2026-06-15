package com.rahul.lifeos.models;

import jakarta.persistence.*;
import java.time.LocalDate;

/**
 * One row per (habit, day) the habit was completed. The weeklyHistory string on
 * Habit only covers the current week, so this is the durable per-day record that
 * makes historical monthly stats (the Aura card) accurate.
 */
@Entity
@Table(name = "habit_completions",
       uniqueConstraints = @UniqueConstraint(columnNames = {"habitId", "completionDate"}))
public class HabitCompletion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String username;

    @Column(nullable = false)
    private Long habitId;

    @Column(nullable = false)
    private LocalDate completionDate;

    public HabitCompletion() {}
    public HabitCompletion(String username, Long habitId, LocalDate completionDate) {
        this.username = username; this.habitId = habitId; this.completionDate = completionDate;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public Long getHabitId() { return habitId; }
    public void setHabitId(Long habitId) { this.habitId = habitId; }
    public LocalDate getCompletionDate() { return completionDate; }
    public void setCompletionDate(LocalDate completionDate) { this.completionDate = completionDate; }
}
