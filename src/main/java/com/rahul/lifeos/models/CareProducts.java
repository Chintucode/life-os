package com.rahul.lifeos.models;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;

@Entity
@Table(name = "care_products")
public class CareProducts {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String username;

    // Stored in the "type" column, but exposed to the frontend as "category"
    // (skin | hair) so the JSON contract matches the SPA, which uses `category`.
    @JsonProperty("category")
    private String type;
    private String name;
    private String dose;
    private String ampm;
    private String days;

    // Daily completion tracking for the "Scheduled today" checklist.
    // doneDate holds an ISO timestamp of when it was last marked done, so the
    // frontend only treats it as checked when doneDate falls on today.
    private boolean done;
    private String doneDate;

    public boolean isDone() { return done; }
    public void setDone(boolean done) { this.done = done; }

    public String getDoneDate() { return doneDate; }
    public void setDoneDate(String doneDate) { this.doneDate = doneDate; }

    public String getAmpm() { return ampm; }
    public void setAmpm(String ampm) { this.ampm = ampm; }

    public String getDays() { return days; }
    public void setDays(String days) { this.days = days; }

    public String getDose() { return dose; }
    public void setDose(String dose) { this.dose = dose; }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
}
