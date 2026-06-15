package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.JournalEntry;
import com.rahul.lifeos.models.User;
import com.rahul.lifeos.repositories.JournalEntryRepository;
import com.rahul.lifeos.repositories.UserRepository;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/journals")
public class JournalController {

    private final JournalEntryRepository repository;
    private final UserRepository userRepository;

    public JournalController(JournalEntryRepository repository, UserRepository userRepository) {
        this.repository = repository;
        this.userRepository = userRepository;
    }

    private User getAuthenticatedUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsername(username).orElseThrow();
    }

    @GetMapping
    public List<JournalEntry> getMyJournals() {
        return repository.findByUser(getAuthenticatedUser());
    }

    @PostMapping
    public JournalEntry addJournal(@RequestBody JournalEntry journal) {
        journal.setUser(getAuthenticatedUser());
        return repository.save(journal);
    }

    // ── PUT /api/journals/:id — edit existing entry ──────────────────────────
    @PutMapping("/{id}")
    public JournalEntry updateJournal(@PathVariable Long id, @RequestBody JournalEntry patch) {
        JournalEntry existing = repository.findById(id).orElseThrow();
        if (!existing.getUser().getId().equals(getAuthenticatedUser().getId())) {
            throw new RuntimeException("Unauthorized");
        }
        // Only update what's provided — never overwrite user/id
        if (patch.getTitle() != null) existing.setTitle(patch.getTitle());
        if (patch.getBody()  != null) existing.setBody(patch.getBody());
        if (patch.getMood()  != 0)    existing.setMood(patch.getMood());
        if (patch.getDate()  != null) existing.setDate(patch.getDate());
        if (patch.getImages() != null) existing.setImages(patch.getImages());
        return repository.save(existing);
    }

    @DeleteMapping("/{id}")
    public void deleteJournal(@PathVariable Long id) {
        JournalEntry journal = repository.findById(id).orElseThrow();
        if (!journal.getUser().getId().equals(getAuthenticatedUser().getId())) {
            throw new RuntimeException("Unauthorized");
        }
        repository.deleteById(id);
    }
}
