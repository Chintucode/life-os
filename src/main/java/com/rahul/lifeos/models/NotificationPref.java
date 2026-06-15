package com.rahul.lifeos.models;

import jakarta.persistence.*;

/**
 * When to nudge each user. Times are "HH:mm" in the server's timezone (the
 * app runs next to its user). lastXSent date-strings stop double sends.
 */
@Entity
@Table(name = "notification_prefs")
public class NotificationPref {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false)
    private String username;

    private boolean enabled;

    private String morningTime;   // e.g. "07:00" — intention prompt
    private String eveningTime;   // e.g. "21:00" — reflection prompt
    private String habitTime;     // e.g. "20:00" — "N habits still open"; null = off

    private boolean monthlyCard;  // opt-in to the monthly "Aura card" recap

    private String lastMorningSent; // "YYYY-MM-DD"
    private String lastEveningSent;
    private String lastHabitSent;
    private String lastMonthlySent; // "YYYY-MM"

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }

    public String getMorningTime() { return morningTime; }
    public void setMorningTime(String morningTime) { this.morningTime = morningTime; }

    public String getEveningTime() { return eveningTime; }
    public void setEveningTime(String eveningTime) { this.eveningTime = eveningTime; }

    public String getHabitTime() { return habitTime; }
    public void setHabitTime(String habitTime) { this.habitTime = habitTime; }

    public String getLastMorningSent() { return lastMorningSent; }
    public void setLastMorningSent(String lastMorningSent) { this.lastMorningSent = lastMorningSent; }

    public String getLastEveningSent() { return lastEveningSent; }
    public void setLastEveningSent(String lastEveningSent) { this.lastEveningSent = lastEveningSent; }

    public String getLastHabitSent() { return lastHabitSent; }
    public void setLastHabitSent(String lastHabitSent) { this.lastHabitSent = lastHabitSent; }

    public boolean isMonthlyCard() { return monthlyCard; }
    public void setMonthlyCard(boolean monthlyCard) { this.monthlyCard = monthlyCard; }

    public String getLastMonthlySent() { return lastMonthlySent; }
    public void setLastMonthlySent(String lastMonthlySent) { this.lastMonthlySent = lastMonthlySent; }
}
