package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.WishlistItem;
import com.rahul.lifeos.models.User;
import com.rahul.lifeos.repositories.WishlistRepository;
import com.rahul.lifeos.repositories.UserRepository;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/wishlist")
public class WishlistController {

    private final WishlistRepository repository;
    private final UserRepository userRepository;

    public WishlistController(WishlistRepository repository, UserRepository userRepository) {
        this.repository = repository;
        this.userRepository = userRepository;
    }

    private User getAuthenticatedUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsername(username).orElseThrow();
    }

    @GetMapping
    public List<WishlistItem> getMyWishlist() {
        return repository.findByUser(getAuthenticatedUser());
    }

    @PostMapping
    public WishlistItem addWishlistItem(@RequestBody WishlistItem item) {
        item.setUser(getAuthenticatedUser());
        return repository.save(item);
    }

    @DeleteMapping("/{id}")
    public void deleteWishlistItem(@PathVariable Long id) {
        WishlistItem item = repository.findById(id).orElseThrow();
        if (!item.getUser().getId().equals(getAuthenticatedUser().getId())) {
            throw new RuntimeException("Unauthorized");
        }
        repository.deleteById(id);
    }
}