package com.rahul.lifeos.models;

import jakarta.persistence.*;

@Entity
@Table(name = "supplements")
public class Supplement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String username;
    private String dose;    // e.g., "5g"
    private String timing;  // e.g., "Pre-Workout", "AM", "PM"
    private String days;    // e.g., "Everyday", "Training Days"

    private String name;    // e.g., "Creatine Monohydrate"

    // Scheduled-today checklist state (mirrors Workout/CareProducts). doneDate is
    // an ISO timestamp; the frontend only treats it as checked when it's today.
    private boolean done;
    private String doneDate;

    public boolean isDone() { return done; }
    public void setDone(boolean done) { this.done = done; }

    public String getDoneDate() { return doneDate; }
    public void setDoneDate(String doneDate) { this.doneDate = doneDate; }

    public String getDays() {
        return days;
    }

    public void setDays(String days) {
        this.days = days;
    }

    public String getDose() {
        return dose;
    }

    public void setDose(String dose) {
        this.dose = dose;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getTiming() {
        return timing;
    }

    public void setTiming(String timing) {
        this.timing = timing;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

}
