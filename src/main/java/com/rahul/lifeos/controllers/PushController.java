package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.NotificationPref;
import com.rahul.lifeos.models.PushSubscription;
import com.rahul.lifeos.repositories.NotificationPrefRepository;
import com.rahul.lifeos.repositories.PushSubscriptionRepository;
import com.rahul.lifeos.services.PushService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/push")
public class PushController {

    private final PushSubscriptionRepository subscriptions;
    private final NotificationPrefRepository prefs;
    private final PushService pushService;

    @Value("${push.vapid.public-key}")
    private String vapidPublicKey;

    public PushController(PushSubscriptionRepository subscriptions,
                          NotificationPrefRepository prefs,
                          PushService pushService) {
        this.subscriptions = subscriptions;
        this.prefs = prefs;
        this.pushService = pushService;
    }

    private String username() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }

    @GetMapping("/key")
    public Map<String, String> key() {
        return Map.of("key", vapidPublicKey);
    }

    // Register this browser/device. Body: { endpoint, keys: { p256dh, auth } }
    @PostMapping("/subscribe")
    public ResponseEntity<?> subscribe(@RequestBody Map<String, Object> body) {
        String endpoint = String.valueOf(body.get("endpoint"));
        @SuppressWarnings("unchecked")
        Map<String, String> keys = (Map<String, String>) body.getOrDefault("keys", Map.of());
        if (endpoint == null || endpoint.isBlank()) return ResponseEntity.badRequest().body(Map.of("error", "endpoint required"));

        PushSubscription sub = subscriptions.findByEndpoint(endpoint).orElseGet(PushSubscription::new);
        sub.setUsername(username());
        sub.setEndpoint(endpoint);
        sub.setP256dh(keys.get("p256dh"));
        sub.setAuth(keys.get("auth"));
        subscriptions.save(sub);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @DeleteMapping("/subscribe")
    public ResponseEntity<?> unsubscribe(@RequestBody Map<String, String> body) {
        subscriptions.findByEndpoint(String.valueOf(body.get("endpoint")))
                .ifPresent(subscriptions::delete);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @GetMapping("/prefs")
    public NotificationPref getPrefs() {
        return prefs.findByUsername(username()).orElseGet(() -> {
            NotificationPref p = new NotificationPref();
            p.setUsername(username());
            p.setEnabled(false);
            p.setMorningTime("07:00");
            p.setEveningTime("21:00");
            return p; // not persisted — PUT creates the row
        });
    }

    @PutMapping("/prefs")
    public NotificationPref savePrefs(@RequestBody NotificationPref patch) {
        NotificationPref p = prefs.findByUsername(username()).orElseGet(() -> {
            NotificationPref fresh = new NotificationPref();
            fresh.setUsername(username());
            return fresh;
        });
        p.setEnabled(patch.isEnabled());
        p.setMorningTime(patch.getMorningTime());
        p.setEveningTime(patch.getEveningTime());
        p.setHabitTime(patch.getHabitTime());
        p.setMonthlyCard(patch.isMonthlyCard());
        return prefs.save(p);
    }

    // Instant test notification so the user can verify the pipe end-to-end.
    @PostMapping("/test")
    public ResponseEntity<?> test() {
        pushService.sendToUser(username(), "Life OS", "Notifications are working ✓", "/#/dashboard");
        return ResponseEntity.ok(Map.of("ok", true));
    }
}
