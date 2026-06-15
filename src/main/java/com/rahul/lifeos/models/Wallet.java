package com.rahul.lifeos.models;

import java.util.ArrayList;
import java.util.List;
import jakarta.persistence.*;

@Entity
@Table(name = "wallets")
public class Wallet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Double income;
    private Double budget;

    // ✨ NEW FIELD: SAVINGS
    private Double savings;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnore
    private User user;

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "wallet_id")
    private List<BudgetCategory> categories = new ArrayList<>();

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "wallet_id")
    private List<Debt> debts = new ArrayList<>();

    // --- GETTERS AND SETTERS ---
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Double getIncome() { return income; }
    public void setIncome(Double income) { this.income = income; }

    public Double getBudget() { return budget; }
    public void setBudget(Double budget) { this.budget = budget; }

    // ✨ NEW GETTERS & SETTERS FOR SAVINGS
    public Double getSavings() { return savings; }
    public void setSavings(Double savings) { this.savings = savings; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public List<BudgetCategory> getCategories() { return categories; }
    public void setCategories(List<BudgetCategory> categories) { this.categories = categories; }

    public List<Debt> getDebts() { return debts; }
    public void setDebts(List<Debt> debts) { this.debts = debts; }
}