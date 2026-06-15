package com.rahul.lifeos.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * In-memory per-IP rate limiter for the auth endpoints (/api/auth/**).
 * A sliding 60-second window caps login/register attempts so the open
 * registration + login can't be brute-forced or spammed. Lightweight and
 * dependency-free — fine for a single-instance deployment.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final int    MAX_REQUESTS = 10;          // per IP
    private static final long   WINDOW_MS    = 60_000;      // per minute
    private static final long   PRUNE_EVERY  = 300_000;     // housekeeping

    private final ConcurrentHashMap<String, Deque<Long>> hits = new ConcurrentHashMap<>();
    private volatile long lastPrune = System.currentTimeMillis();

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {

        if (!req.getRequestURI().startsWith("/api/auth/")) {
            chain.doFilter(req, res);
            return;
        }

        long now = System.currentTimeMillis();
        String ip = clientIp(req);
        Deque<Long> window = hits.computeIfAbsent(ip, k -> new ConcurrentLinkedDeque<>());

        synchronized (window) {
            while (!window.isEmpty() && now - window.peekFirst() > WINDOW_MS) {
                window.pollFirst();
            }
            if (window.size() >= MAX_REQUESTS) {
                res.setStatus(429);
                res.setContentType("application/json");
                res.getWriter().write("{\"error\":\"Too many attempts. Wait a minute and try again.\"}");
                return;
            }
            window.addLast(now);
        }

        if (now - lastPrune > PRUNE_EVERY) {
            lastPrune = now;
            hits.entrySet().removeIf(e -> {
                Deque<Long> w = e.getValue();
                return w.isEmpty() || now - w.peekLast() > WINDOW_MS;
            });
        }

        chain.doFilter(req, res);
    }

    private String clientIp(HttpServletRequest req) {
        String fwd = req.getHeader("X-Forwarded-For");
        if (fwd != null && !fwd.isBlank()) return fwd.split(",")[0].trim();
        return req.getRemoteAddr();
    }
}
