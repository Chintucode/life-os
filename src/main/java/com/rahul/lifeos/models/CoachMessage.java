package com.rahul.lifeos.models;

import jakarta.persistence.*;

/** A single turn in a month's coach conversation. role = "user" | "coach". */
@Entity
@Table(name = "coach_messages")
public class CoachMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String username;

    @Column(nullable = false)
    private String monthKey;

    private String role;

    @Column(columnDefinition = "TEXT")
    private String content;

    private String createdAt;

    public CoachMessage() {}
    public CoachMessage(String username, String monthKey, String role, String content, String createdAt) {
        this.username = username; this.monthKey = monthKey; this.role = role; this.content = content; this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getMonthKey() { return monthKey; }
    public void setMonthKey(String monthKey) { this.monthKey = monthKey; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
