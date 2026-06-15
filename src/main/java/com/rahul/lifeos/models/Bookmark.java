package com.rahul.lifeos.models;
import jakarta.persistence.*;
import java.util.*;

@Entity
public class Bookmark {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(length = 2000)
    private String url;
    private String title;
    @Column(name = "description", length = 1000)
    private String desc;
    @Column(name = "collection_name")
    private String collection;
    @ElementCollection
    @CollectionTable(name = "bookmark_tags", joinColumns = @JoinColumn(name = "bookmark_id"))
    @Column(name = "tag")
    private List<String> tags = new ArrayList<>();
    private String emoji;
    private String color;
    private String date;

    @ManyToOne(fetch = jakarta.persistence.FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnore
    private com.rahul.lifeos.models.User user;

    public com.rahul.lifeos.models.User getUser() { return user; }
    public void setUser(com.rahul.lifeos.models.User user) { this.user = user; }

    // ADD THIS TO EVERY MODEL CLASS
    private String username;

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    // Generate Getters and Setters for all fields!
    public Long getId() { return id; } public void setId(Long id) { this.id = id; }
    public String getUrl() { return url; } public void setUrl(String url) { this.url = url; }
    public String getTitle() { return title; } public void setTitle(String title) { this.title = title; }
    public String getDesc() { return desc; } public void setDesc(String desc) { this.desc = desc; }
    public String getCollection() { return collection; } public void setCollection(String collection) { this.collection = collection; }
    public List<String> getTags() { return tags; } public void setTags(List<String> tags) { this.tags = tags; }
    public String getEmoji() { return emoji; } public void setEmoji(String emoji) { this.emoji = emoji; }
    public String getColor() { return color; } public void setColor(String color) { this.color = color; }
    public String getDate() { return date; } public void setDate(String date) { this.date = date; }
}

