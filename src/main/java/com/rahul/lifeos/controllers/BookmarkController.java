package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.Bookmark;
import com.rahul.lifeos.models.User;
import com.rahul.lifeos.repositories.BookmarkRepository;
import com.rahul.lifeos.repositories.UserRepository;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/bookmarks")
public class BookmarkController {

    private final BookmarkRepository repository;
    private final UserRepository userRepository;

    public BookmarkController(BookmarkRepository repository, UserRepository userRepository) {
        this.repository = repository;
        this.userRepository = userRepository;
    }

    private User getAuthenticatedUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsername(username).orElseThrow();
    }

    @GetMapping
    public List<Bookmark> getMyBookmarks() {
        return repository.findByUser(getAuthenticatedUser());
    }

    @PostMapping
    public Bookmark addBookmark(@RequestBody Bookmark bookmark) {
        bookmark.setUser(getAuthenticatedUser());
        return repository.save(bookmark);
    }

    @DeleteMapping("/{id}")
    public void deleteBookmark(@PathVariable Long id) {
        Bookmark bookmark = repository.findById(id).orElseThrow();
        if (!bookmark.getUser().getId().equals(getAuthenticatedUser().getId())) {
            throw new RuntimeException("Unauthorized");
        }
        repository.deleteById(id);
    }
}