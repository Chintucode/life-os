package com.rahul.lifeos.services;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseToken;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * FirebaseService — initializes the Firebase Admin SDK and verifies ID tokens.
 *
 * Credential resolution order (first match wins):
 *   1. firebase.service-account-path in application.properties  →  absolute file path
 *   2. GOOGLE_APPLICATION_CREDENTIALS env var                   →  GCP standard (auto-detected by SDK)
 *   3. FIREBASE_SERVICE_ACCOUNT_JSON env var                    →  raw JSON string (great for Railway/Render secrets)
 *   4. firebase-service-account.json on the classpath           →  local dev (src/main/resources/)
 *
 * If none of the above is found the app will still start, but Firebase Auth
 * endpoints will return 503 with a clear message instead of crashing the JVM.
 *
 * ──────────────────────────────────────────────────────────────
 * QUICK SETUP (local dev):
 *   1. Firebase Console → Project Settings → Service accounts
 *   2. Generate new private key  →  download JSON
 *   3. Save as:  src/main/resources/firebase-service-account.json
 *   4. Add that path to .gitignore  (NEVER commit this file)
 * ──────────────────────────────────────────────────────────────
 */
@Service
public class FirebaseService {

    @Value("${firebase.service-account-path:}")
    private String serviceAccountPath;

    private boolean initialized = false;

    @PostConstruct
    public void initialize() {
        // Guard — only initialize once across hot reloads / test contexts
        if (!FirebaseApp.getApps().isEmpty()) {
            initialized = true;
            return;
        }

        try {
            GoogleCredentials credentials = resolveCredentials();
            FirebaseOptions options = FirebaseOptions.builder()
                    .setCredentials(credentials)
                    .build();
            FirebaseApp.initializeApp(options);
            initialized = true;
            System.out.println("[FirebaseService] ✓ Firebase Admin SDK initialized");

        } catch (IOException e) {
            // Warn loudly but do NOT throw — let the app start without Firebase.
            // Auth endpoints will return 503 until credentials are added.
            System.err.println("══════════════════════════════════════════════════════");
            System.err.println("[FirebaseService] ⚠  Firebase init FAILED: " + e.getMessage());
            System.err.println("[FirebaseService]    Firebase Auth endpoints will return 503.");
            System.err.println("[FirebaseService]    Fix: add firebase-service-account.json to");
            System.err.println("[FirebaseService]    src/main/resources/  OR set env var");
            System.err.println("[FirebaseService]    FIREBASE_SERVICE_ACCOUNT_JSON to the JSON string.");
            System.err.println("══════════════════════════════════════════════════════");
        }
    }

    /**
     * Verifies a Firebase ID token sent from the Android / web client.
     * Returns the decoded token (contains uid, email, name, etc.).
     */
    public FirebaseToken verifyIdToken(String idToken) throws FirebaseAuthException {
        if (!initialized) {
            throw new IllegalStateException(
                "Firebase Admin SDK is not initialized. " +
                "Add firebase-service-account.json to src/main/resources/ and restart."
            );
        }
        return FirebaseAuth.getInstance().verifyIdToken(idToken);
    }

    // ── Credential resolution ────────────────────────────────────────────────

    private GoogleCredentials resolveCredentials() throws IOException {

        // 1. Explicit file path in application.properties
        if (serviceAccountPath != null && !serviceAccountPath.isBlank()) {
            System.out.println("[FirebaseService] Loading credentials from path: " + serviceAccountPath);
            try (InputStream is = new FileInputStream(serviceAccountPath)) {
                return GoogleCredentials.fromStream(is);
            }
        }

        // 2. GOOGLE_APPLICATION_CREDENTIALS — standard GCP/Firebase env var
        //    The SDK picks this up automatically via getApplicationDefault()
        String googleAppCreds = System.getenv("GOOGLE_APPLICATION_CREDENTIALS");
        if (googleAppCreds != null && !googleAppCreds.isBlank()) {
            System.out.println("[FirebaseService] Loading credentials via GOOGLE_APPLICATION_CREDENTIALS");
            return GoogleCredentials.getApplicationDefault();
        }

        // 3. Raw JSON string in env var — best for Railway / Render / Fly.io
        //    Set FIREBASE_SERVICE_ACCOUNT_JSON to the full contents of the JSON file
        String rawJson = System.getenv("FIREBASE_SERVICE_ACCOUNT_JSON");
        if (rawJson != null && !rawJson.isBlank()) {
            System.out.println("[FirebaseService] Loading credentials from FIREBASE_SERVICE_ACCOUNT_JSON env var");
            try (InputStream is = new ByteArrayInputStream(rawJson.getBytes(StandardCharsets.UTF_8))) {
                return GoogleCredentials.fromStream(is);
            }
        }

        // 4. Classpath fallback — local dev only
        InputStream classpathResource = getClass()
                .getClassLoader()
                .getResourceAsStream("firebase-service-account.json");

        if (classpathResource != null) {
            System.out.println("[FirebaseService] Loading credentials from classpath firebase-service-account.json");
            return GoogleCredentials.fromStream(classpathResource);
        }

        throw new IOException(
            "No Firebase credentials found. " +
            "Place firebase-service-account.json in src/main/resources/ for local dev, " +
            "or set FIREBASE_SERVICE_ACCOUNT_JSON env var for production."
        );
    }
}
