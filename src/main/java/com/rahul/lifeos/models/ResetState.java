package com.rahul.lifeos.models;

import jakarta.persistence.*;

/**
 * Server-side state for the 90-Day Reset tracker — one row per user.
 * checks/scores are stored as opaque JSON blobs (the frontend owns their
 * shape), so the tracker syncs across devices without schema churn.
 */
@Entity
@Table(name = "reset_state")
public class ResetState {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false)
    private String username;

    // ISO date (YYYY-MM-DD) the user started the reset; null = not started
    private String startDate;

    @Column(columnDefinition = "TEXT")
    private String checks;

    @Column(columnDefinition = "TEXT")
    private String scores;

    // Per-week custom habit overrides (JSON map of week → habit lines)
    @Column(columnDefinition = "TEXT")
    private String habits;

    // Generated plan from the setup wizard (persona, focuses, weeks, milestones…)
    @Column(columnDefinition = "TEXT")
    private String plan;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public String getStartDate() { return startDate; }
    public void setStartDate(String startDate) { this.startDate = startDate; }

    public String getChecks() { return checks; }
    public void setChecks(String checks) { this.checks = checks; }

    public String getScores() { return scores; }
    public void setScores(String scores) { this.scores = scores; }

    public String getHabits() { return habits; }
    public void setHabits(String habits) { this.habits = habits; }

    public String getPlan() { return plan; }
    public void setPlan(String plan) { this.plan = plan; }
}
