package com.rahul.lifeos.models;

import jakarta.persistence.*;

/**
 * Generic per-user key-value storage for frontend domains that used to live
 * only in localStorage (aura history, lines, reflections, body stats). One
 * row per (user, key); values are opaque JSON blobs owned by the frontend.
 */
@Entity
@Table(name = "user_blobs",
       uniqueConstraints = @UniqueConstraint(columnNames = {"username", "blob_key"}))
public class UserBlob {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String username;

    // "key" is a reserved word in MySQL — hence blob_key
    @Column(name = "blob_key", nullable = false)
    private String key;

    @Column(columnDefinition = "LONGTEXT")
    private String value;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public String getKey() { return key; }
    public void setKey(String key) { this.key = key; }

    public String getValue() { return value; }
    public void setValue(String value) { this.value = value; }
}
