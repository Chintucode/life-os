package com.rahul.lifeos.models;

import jakarta.persistence.*;

@Entity
@Table(name = "debts")
public class Debt {

    @Id
    private String id; // Matches the JS "d_17000..." ID

    private String label;
    private String lender;
    private String type;
    private Double principal;
    private Double remaining;
    private Double emi;
    private Double interestRate;
    private String targetDate;

    // --- GETTERS AND SETTERS ---
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getLender() { return lender; }
    public void setLender(String lender) { this.lender = lender; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public Double getPrincipal() { return principal; }
    public void setPrincipal(Double principal) { this.principal = principal; }
    public Double getRemaining() { return remaining; }
    public void setRemaining(Double remaining) { this.remaining = remaining; }
    public Double getEmi() { return emi; }
    public void setEmi(Double emi) { this.emi = emi; }
    public Double getInterestRate() { return interestRate; }
    public void setInterestRate(Double interestRate) { this.interestRate = interestRate; }
    public String getTargetDate() { return targetDate; }
    public void setTargetDate(String targetDate) { this.targetDate = targetDate; }
}