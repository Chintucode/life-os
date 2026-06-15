package com.rahul.lifeos.models;

import jakarta.persistence.*;
import java.util.*;

@Entity
@Table(name = "journal_entries") // Forces a safe table name
public class JournalEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "entry_date") // Bypasses the MySQL 'date' reserved word
    // JSON key must match the frontend payload ("entry_date"), otherwise
    // Jackson silently drops the field and entries save with a NULL date.
    @com.fasterxml.jackson.annotation.JsonProperty("entry_date")
    private String date;

    private String title;

    @Column(columnDefinition = "TEXT")
    private String body;

    private int mood;

    @ElementCollection
    @CollectionTable(name = "journal_images", joinColumns = @JoinColumn(name = "journal_id"))
    @Column(name = "image_data", columnDefinition = "LONGTEXT")
    private List<String> images = new ArrayList<>();

    public List<String> getImages() { return images; }
    public void setImages(List<String> images) { this.images = images; }

    // ADD THIS TO EVERY MODEL CLASS
    private String username;

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    @ManyToOne(fetch = jakarta.persistence.FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnore
    private com.rahul.lifeos.models.User user;

    public com.rahul.lifeos.models.User getUser() { return user; }
    public void setUser(com.rahul.lifeos.models.User user) { this.user = user; }

    // Getters and Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getDate() { return date; }
    public void setDate(String date) { this.date = date; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getBody() { return body; }
    public void setBody(String body) { this.body = body; }

    public int getMood() { return mood; }
    public void setMood(int mood) { this.mood = mood; }
}