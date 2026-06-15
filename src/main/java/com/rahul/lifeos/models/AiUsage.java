package com.rahul.lifeos.models;

import jakarta.persistence.*;

/**
 * Daily count of Gemini API calls. The free-tier quota is per-API-key (shared
 * across all users of this instance), so this is a single global counter per
 * day — it lets the app show "calls today" since Gemini's API doesn't return
 * remaining quota in its responses.
 */
@Entity
@Table(name = "ai_usage")
public class AiUsage {

    @Id
    private String day; // "YYYY-MM-DD"

    private int count;

    public String getDay() { return day; }
    public void setDay(String day) { this.day = day; }
    public int getCount() { return count; }
    public void setCount(int count) { this.count = count; }
}
