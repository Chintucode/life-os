package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.UserBlob;
import com.rahul.lifeos.repositories.UserBlobRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

/**
 * Cloud sync for the "life record" — aura history, lines, reflections, body
 * stats. The frontend merges on load and pushes debounced writes here, so the
 * record survives cleared browsers and follows the user across devices.
 */
@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/blobs")
public class BlobController {

    private final UserBlobRepository repository;

    public BlobController(UserBlobRepository repository) {
        this.repository = repository;
    }

    private String username() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }

    // GET: every blob for the user, as { key: value }
    @GetMapping
    public Map<String, String> getAll() {
        Map<String, String> out = new HashMap<>();
        for (UserBlob b : repository.findAllByUsername(username())) {
            out.put(b.getKey(), b.getValue());
        }
        return out;
    }

    // PUT /{key}: upsert one blob. Body: { "value": "<json string>" }
    @PutMapping("/{key}")
    public ResponseEntity<?> put(@PathVariable String key, @RequestBody Map<String, String> body) {
        String value = body.get("value");
        UserBlob blob = repository.findByUsernameAndKey(username(), key).orElseGet(() -> {
            UserBlob fresh = new UserBlob();
            fresh.setUsername(username());
            fresh.setKey(key);
            return fresh;
        });
        blob.setValue(value);
        repository.save(blob);
        return ResponseEntity.ok(Map.of("ok", true));
    }
}
