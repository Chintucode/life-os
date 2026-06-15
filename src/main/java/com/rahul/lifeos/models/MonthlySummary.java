package com.rahul.lifeos.models;

import jakarta.persistence.*;

/**
 * A stored monthly recap: the computed stats snapshot + the coach's letter.
 * One per (user, month) — kept forever so the user builds an archive and the
 * coach can reference past months.
 */
@Entity
@Table(name = "monthly_summaries",
       uniqueConstraints = @UniqueConstraint(columnNames = {"username", "monthKey"}))
public class MonthlySummary {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String username;

    @Column(nullable = false)
    private String monthKey; // "YYYY-MM"

    @Column(columnDefinition = "TEXT")
    private String statsJson;

    @Column(columnDefinition = "TEXT")
    private String letter;

    private String createdAt; // ISO instant

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getMonthKey() { return monthKey; }
    public void setMonthKey(String monthKey) { this.monthKey = monthKey; }
    public String getStatsJson() { return statsJson; }
    public void setStatsJson(String statsJson) { this.statsJson = statsJson; }
    public String getLetter() { return letter; }
    public void setLetter(String letter) { this.letter = letter; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
