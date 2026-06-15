package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.ResetState;
import com.rahul.lifeos.repositories.ResetStateRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/reset")
public class ResetController {

    private final ResetStateRepository repository;

    public ResetController(ResetStateRepository repository) {
        this.repository = repository;
    }

    private String username() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }

    // GET: the user's reset state, or an empty shell if they haven't started
    @GetMapping
    public ResetState getState() {
        return repository.findByUsername(username()).orElseGet(() -> {
            ResetState empty = new ResetState();
            empty.setUsername(username());
            return empty; // not persisted — PUT creates the row
        });
    }

    // PUT: upsert the whole state (frontend sends startDate + checks + scores)
    @PutMapping
    public ResponseEntity<ResetState> saveState(@RequestBody ResetState patch) {
        ResetState state = repository.findByUsername(username()).orElseGet(() -> {
            ResetState fresh = new ResetState();
            fresh.setUsername(username());
            return fresh;
        });
        state.setStartDate(patch.getStartDate());
        state.setChecks(patch.getChecks());
        state.setScores(patch.getScores());
        state.setHabits(patch.getHabits());
        state.setPlan(patch.getPlan());
        return ResponseEntity.ok(repository.save(state));
    }
}
