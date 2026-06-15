package com.rahul.lifeos.models;

import jakarta.persistence.*;

@Entity
@Table(name = "budget_categories")
public class BudgetCategory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @com.fasterxml.jackson.annotation.JsonIgnore
    private Long dbId;

    private String id; // Maps to JS string id (e.g. "food")
    private String label;
    private Integer pct;
    private String icon;
    private Boolean locked;

    // --- GETTERS AND SETTERS ---
    public Long getDbId() { return dbId; }
    public void setDbId(Long dbId) { this.dbId = dbId; }
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public Integer getPct() { return pct; }
    public void setPct(Integer pct) { this.pct = pct; }
    public String getIcon() { return icon; }
    public void setIcon(String icon) { this.icon = icon; }
    public Boolean getLocked() { return locked; }
    public void setLocked(Boolean locked) { this.locked = locked; }

}
