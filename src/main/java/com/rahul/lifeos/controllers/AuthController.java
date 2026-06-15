package com.rahul.lifeos.controllers;

import com.google.firebase.auth.FirebaseToken;
import com.rahul.lifeos.models.User;
import com.rahul.lifeos.repositories.UserRepository;
import com.rahul.lifeos.security.JwtUtil;
import com.rahul.lifeos.services.FirebaseService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*")
public class AuthController {

    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private FirebaseService firebaseService;

    @PostMapping("/register")
    public ResponseEntity<?> registerUser(@RequestBody Map<String, String> request) {
        String username = request.get("username");
        String password = request.get("password");
        String email    = request.get("email");
        if (userRepository.existsByUsername(username)) {
            return ResponseEntity.badRequest().body("Error: Username is already taken!");
        }
        User user = new User(username, passwordEncoder.encode(password));
        // Persist the email captured at signup — the monthly Aura-card mailer
        // sends to User.email, and skips users whose email is null/blank.
        if (email != null && !email.isBlank()) {
            user.setEmail(email.trim());
        }
        userRepository.save(user);
        return ResponseEntity.ok("User registered successfully!");
    }

    @PostMapping("/login")
    public ResponseEntity<?> loginUser(@RequestBody Map<String, String> request) {
        String username = request.get("username");
        String rawPassword = request.get("password");
        Optional<User> userOpt = userRepository.findByUsername(username);
        if (userOpt.isPresent()) {
            User user = userOpt.get();
            if (passwordEncoder.matches(rawPassword, user.getPassword())) {
                String token = jwtUtil.generateToken(username);
                return ResponseEntity.ok(Map.of("message", "Login successful! Welcome " + username, "token", token));
            }
        }
        return ResponseEntity.status(401).body("Invalid username or password");
    }

    @PostMapping("/firebase-login")
    public ResponseEntity<?> firebaseLogin(@RequestBody Map<String, String> request) {
        String idToken = request.get("idToken");
        if (idToken == null || idToken.isBlank()) {
            return ResponseEntity.badRequest().body("idToken is required");
        }
        try {
            FirebaseToken decoded = firebaseService.verifyIdToken(idToken);
            String uid = decoded.getUid();
            String email = decoded.getEmail();

            User user;

            // Try to find by Firebase UID first
            Optional<User> byUid = userRepository.findByFirebaseUid(uid);
            if (byUid.isPresent()) {
                user = byUid.get();
            } else {
                // Try to link an existing account by email
                Optional<User> byEmail = userRepository.findByEmail(email);
                if (byEmail.isPresent()) {
                    user = byEmail.get();
                    user.setFirebaseUid(uid);
                    userRepository.save(user);
                } else {
                    // Auto-create a new user from Firebase identity
                    String username = email;
                    if (userRepository.existsByUsername(username)) {
                        username = email + "_" + uid.substring(0, 6);
                    }
                    user = new User(username, passwordEncoder.encode(UUID.randomUUID().toString()));
                    user.setEmail(email);
                    user.setFirebaseUid(uid);
                    userRepository.save(user);
                }
            }

            String token = jwtUtil.generateToken(user.getUsername());
            return ResponseEntity.ok(Map.of("token", token, "username", user.getUsername()));

        } catch (Exception e) {
            return ResponseEntity.status(401).body("Invalid Firebase token: " + e.getMessage());
        }
    }
}
