package com.rahul.lifeos.models;

import jakarta.persistence.*;
import lombok.Data;


@Entity
@Table(name = "foods")
public class FoodLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String username;
    private String name;
    private String qty;
    private String freq;
    private int kcal;
    private String date;


    public Long getId() {
        return this.id;
    }

    public void setId(Long id) {
        this.id = id;
    }


    public String getUsername() {
        return this.username;
    }


    public void setUsername(String username) {
        this.username = username;
    }

    public String getName() {
        return this.name;
    }


    public void setName(String name) {
        this.name = name;
    }


    public String getQty() {
        return this.qty;
    }


    public void setQty(String qty) {
        this.qty = qty;
    }


    public String getFreq() {
        return this.freq;
    }

    public void setFreq(String freq) {
        this.freq = freq;
    }


    public int getKcal() {
        return this.kcal;
    }

    public void setKcal(int kcal) {
        this.kcal = kcal;
    }

    public String getDate() { return date; }
    public void setDate(String date) { this.date = date; }
}
