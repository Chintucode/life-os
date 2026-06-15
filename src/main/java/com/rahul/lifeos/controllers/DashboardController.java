package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.Bookmark;
import com.rahul.lifeos.models.Habit;
import com.rahul.lifeos.models.JournalEntry;
import com.rahul.lifeos.models.User;
import com.rahul.lifeos.models.WishlistItem;
import com.rahul.lifeos.repositories.BookmarkRepository;
import com.rahul.lifeos.repositories.HabitRepository;
import com.rahul.lifeos.repositories.JournalEntryRepository;
import com.rahul.lifeos.repositories.UserRepository;
import com.rahul.lifeos.repositories.WishlistRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final HabitRepository habitRepo;

    @Autowired private BookmarkRepository bookmarkRepo;
    @Autowired private JournalEntryRepository journalRepo;
    @Autowired private WishlistRepository wishlistRepo;
    @Autowired private UserRepository userRepo;

    public DashboardController(HabitRepository habitRepo) {
        this.habitRepo = habitRepo;
    }

    // All dashboard aggregates must be scoped to the caller — these endpoints
    // previously used findAll() and aggregated every user's data together.
    private User getAuthenticatedUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepo.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }

    // ==========================================
    // YOUR EXISTING HABIT METHODS
    // ==========================================
    @GetMapping("/habits/year-progress")
    public Map<String, Integer> getYearlyHabitProgress() {
        Map<String, Integer> yearData = new LinkedHashMap<>();
        String[] months = {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};

        for (String m : months) yearData.put(m, 0);

        List<Habit> habits = habitRepo.findByUser(getAuthenticatedUser());
        for (Habit h : habits) {
            if (h.getLastCompletionDate() != null) {
                String month = h.getLastCompletionDate().getMonth().name().substring(0, 3);
                month = month.substring(0,1) + month.substring(1).toLowerCase();
                yearData.put(month, yearData.get(month) + 1);
            }
        }
        return yearData;
    }

    @GetMapping("/habits/heatmap")
    public List<java.time.LocalDate> getHabitHeatmap() {
        return habitRepo.findByUser(getAuthenticatedUser()).stream()
                .map(Habit::getLastCompletionDate)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .sorted()
                .toList();
    }

    // ==========================================
    // THE FIXED LIFE HEATMAP METHOD
    // ==========================================
    @GetMapping("/heatmap")
    public List<Map<String, Object>> getHeatmapData() {
        Map<String, Integer> activityMap = new HashMap<>();

        // Helper function to safely extract "YYYY-MM-DD" from any timestamp
        java.util.function.Consumer<String> addDateToMap = (dateStr) -> {
            if (dateStr != null && !dateStr.isEmpty()) {
                String dateOnly = dateStr.length() >= 10 ? dateStr.substring(0, 10) : dateStr;
                activityMap.put(dateOnly, activityMap.getOrDefault(dateOnly, 0) + 1);
            }
        };

        User currentUser = getAuthenticatedUser();

        // 1. Count Bookmarks saved per day
        List<Bookmark> bookmarks = bookmarkRepo.findByUser(currentUser);
        for (Bookmark b : bookmarks) {
            addDateToMap.accept(b.getDate());
        }

        // 2. Count Wishlist items added per day
        List<WishlistItem> wishlist = wishlistRepo.findByUser(currentUser);
        for (WishlistItem w : wishlist) {
            addDateToMap.accept(w.getDate());
        }

        // 3. Count Journals written per day
        List<JournalEntry> journals = journalRepo.findByUser(currentUser);
        for (JournalEntry j : journals) {
            addDateToMap.accept(j.getDate());
        }

        // Convert the Map into a clean List of Objects for the frontend JSON
        List<Map<String, Object>> heatmap = new ArrayList<>();
        for (Map.Entry<String, Integer> entry : activityMap.entrySet()) {
            Map<String, Object> day = new HashMap<>();
            day.put("date", entry.getKey());
            day.put("count", entry.getValue());
            heatmap.add(day);
        }

        return heatmap;
    }
}