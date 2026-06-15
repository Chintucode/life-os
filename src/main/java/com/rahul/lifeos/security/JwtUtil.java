package com.rahul.lifeos.security;


import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import io.jsonwebtoken.Claims;

import java.security.Key;
import java.util.Date;

@Component
public class JwtUtil {
    // The signing secret comes from config/env (jwt.secret → JWT_SECRET), never
    // from source. If unset, we generate a strong random key at startup: dev
    // still works, but tokens won't survive a restart — a loud nudge to set
    // JWT_SECRET in production so sessions persist and can't be forged.
    private final Key signingKey;

    public JwtUtil(@Value("${jwt.secret:}") String configuredSecret) {
        if (configuredSecret != null && configuredSecret.getBytes().length >= 32) {
            this.signingKey = Keys.hmacShaKeyFor(configuredSecret.getBytes());
        } else {
            this.signingKey = Keys.secretKeyFor(SignatureAlgorithm.HS256);
            System.err.println("[JwtUtil] No valid jwt.secret set — using an ephemeral key. " +
                    "Set the JWT_SECRET env var (32+ chars) in production so sessions survive restarts.");
        }
    }

    private Key getSigningKey() {
        return signingKey;
    }

    // The Ticket Machine: Generates the VIP pass!
    public String generateToken(String username) {
        return Jwts.builder()
                .setSubject(username)
                .setIssuedAt(new Date(System.currentTimeMillis()))
                // Set the token to expire in 10 hours (1000 ms * 60 sec * 60 min * 10 hrs)
                .setExpiration(new Date(System.currentTimeMillis() + 1000 * 60 * 60 * 10))
                .signWith(getSigningKey(), SignatureAlgorithm.HS256)
                .compact();
    }
    public String extractUsername(String token) {
        return extractAllClaims(token).getSubject();
    }

    // 2. Check if the token has expired
    private boolean isTokenExpired(String token) {
        return extractAllClaims(token).getExpiration().before(new Date());
    }

    // 3. Validate the token (Is it the right user? Is it still unexpired?)
    public boolean validateToken(String token, String username) {
        final String extractedUsername = extractUsername(token);
        return (extractedUsername.equals(username) && !isTokenExpired(token));
    }

    // 4. The core decoder that reads the encrypted payload using your SECRET_KEY
    private Claims extractAllClaims(String token) {
        return Jwts.parserBuilder()
                .setSigningKey(getSigningKey())
                .build()
                .parseClaimsJws(token)
                .getBody();
    }
}
