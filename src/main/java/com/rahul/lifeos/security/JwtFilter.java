package com.rahul.lifeos.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;

@Component
public class JwtFilter extends OncePerRequestFilter {
    @Autowired
    private JwtUtil jwtUtil;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {

        // 1. Get the Authorization header from the incoming request
        final String authorizationHeader = request.getHeader("Authorization");

        String username = null;
        String jwt = null;

        // 2. Check if the header exists and starts with "Bearer " (Standard JWT format)
        if (authorizationHeader != null && authorizationHeader.startsWith("Bearer ")) {
            jwt = authorizationHeader.substring(7); // Cut off "Bearer " to get just the token
            try {
                username = jwtUtil.extractUsername(jwt);
            } catch (Exception e) {
                System.out.println("Invalid or expired JWT Token");
                System.out.println("Reason: " + e.getMessage());
                System.out.println("The exact string we received was: [" + jwt + "]");
            }
        }

        // 3. If we found a username, and they aren't already authenticated in this session...
        if (username != null && SecurityContextHolder.getContext().getAuthentication() == null) {

            // Validate the token!
            if (jwtUtil.validateToken(jwt, username)) {
                // Token is good! Create an authentication object for Spring Security
                UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(
                        username, null, new ArrayList<>());

                authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

                // Set the user as "Officially Logged In" for this specific request
                SecurityContextHolder.getContext().setAuthentication(authToken);
            }
        }

        // 4. Pass the request down the chain to the next filter or to your Controller
        chain.doFilter(request, response);
    }

}
