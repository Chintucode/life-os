package com.rahul.lifeos.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Pure unit tests for JwtUtil — no Spring context, no database.
 */
class JwtUtilTest {

    private static final String SECRET = "unit-test-secret-key-0123456789abcdef"; // 32+ chars
    private JwtUtil jwtUtil;

    @BeforeEach
    void setUp() {
        jwtUtil = new JwtUtil(SECRET);
    }

    @Test
    void generatedTokenContainsUsername() {
        String token = jwtUtil.generateToken("rahul");
        assertEquals("rahul", jwtUtil.extractUsername(token));
    }

    @Test
    void validateTokenAcceptsMatchingUser() {
        String token = jwtUtil.generateToken("rahul");
        assertTrue(jwtUtil.validateToken(token, "rahul"));
    }

    @Test
    void validateTokenRejectsDifferentUser() {
        String token = jwtUtil.generateToken("rahul");
        assertFalse(jwtUtil.validateToken(token, "someone-else"));
    }

    @Test
    void tamperedTokenIsRejected() {
        String token = jwtUtil.generateToken("rahul");
        String tampered = token.substring(0, token.length() - 2) + "xx";
        assertThrows(Exception.class, () -> jwtUtil.extractUsername(tampered));
    }

    @Test
    void tokenSignedWithDifferentKeyIsRejected() {
        String foreign = new JwtUtil("another-secret-key-fedcba9876543210xyz").generateToken("rahul");
        assertThrows(Exception.class, () -> jwtUtil.extractUsername(foreign));
    }

    @Test
    void shortSecretFallsBackToEphemeralKeyAndStillWorks() {
        JwtUtil ephemeral = new JwtUtil("too-short");
        String token = ephemeral.generateToken("rahul");
        assertEquals("rahul", ephemeral.extractUsername(token));
    }
}
