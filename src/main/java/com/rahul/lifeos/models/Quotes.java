package com.rahul.lifeos.models;

import  jakarta.persistence.*;

@Entity
public class Quotes {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(columnDefinition = "TEXT")
    private String text;
    private String source;
    private String author;
    private String tag;
    private String note;
    private boolean fav;
    private String date;

    @ManyToOne(fetch = jakarta.persistence.FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnore
    private com.rahul.lifeos.models.User user;

    public com.rahul.lifeos.models.User getUser() { return user; }
    public void setUser(com.rahul.lifeos.models.User user) { this.user = user; }

    // Getters and Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getText() { return text; }
    public void setText(String text) { this.text = text; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getAuthor() { return author; }
    public void setAuthor(String author) { this.author = author; }
    public String getTag() { return tag; }
    public void setTag(String tag) { this.tag = tag; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public boolean isFav() { return fav; }
    public void setFav(boolean fav) { this.fav = fav; }
    public String getDate() { return date; }
    public void setDate(String date) { this.date = date; }

}
