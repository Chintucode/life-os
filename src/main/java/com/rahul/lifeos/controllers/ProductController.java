package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.CareProducts;
import com.rahul.lifeos.repositories.CareProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/products")
public class ProductController {
    @Autowired
    private CareProductRepository careProductRepository;

    // Helper method to get the logged-in user's username from the security token
    private String getAuthenticatedUsername() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth.getName();
    }

    // GET: Fetch all skin and hair products for the user (Fixes the loadPillars 404)
    @GetMapping
    public List<CareProducts> getAllProducts() {
        String username = getAuthenticatedUsername();
        return careProductRepository.findAllByUsername(username);
    }

    // POST: Save a new product to MySQL (Fixes the Add Button 404)
    @PostMapping
    public CareProducts createProduct(@RequestBody CareProducts product) {
        String username = getAuthenticatedUsername();

        // Attach the username so it belongs to the logged-in person
        product.setUsername(username);

        // Spring Boot saves it to "care_products" and auto-saves the days to "product_days"
        return careProductRepository.save(product);
    }

    // DELETE: Remove a product when you click DEL on the UI
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteProduct(@PathVariable Long id) {
        String username = getAuthenticatedUsername();
        CareProducts product = careProductRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Product not found"));

        // Security check: Make sure no one else can delete this user's product
        if (!product.getUsername().equals(username)) {
            return ResponseEntity.status(403).body("Unauthorized");
        }

        careProductRepository.delete(product);
        return ResponseEntity.ok().build();
    }

    // PUT: Toggle today's completion for a product (Scheduled-today checklist)
    @PutMapping("/{id}/toggle")
    public ResponseEntity<?> toggleProduct(@PathVariable Long id) {
        String username = getAuthenticatedUsername();
        CareProducts product = careProductRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Product not found"));

        if (!product.getUsername().equals(username)) {
            return ResponseEntity.status(403).body("Unauthorized");
        }

        boolean nowDone = !product.isDone();
        product.setDone(nowDone);
        product.setDoneDate(nowDone ? java.time.Instant.now().toString() : null);
        return ResponseEntity.ok(careProductRepository.save(product));
    }

    // PUT: Update an existing product (Fixes the ✏️ Edit Button)
    @PutMapping("/{id}")
    public ResponseEntity<?> updateProduct(@PathVariable Long id, @RequestBody CareProducts updatedProduct) {
        String username = getAuthenticatedUsername();

        // 1. Find the old product
        CareProducts existing = careProductRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Product not found"));

        // 2. Security Check (Ensure they own it)
        if (!existing.getUsername().equals(username)) {
            return ResponseEntity.status(403).body("Unauthorized");
        }

        // 3. Overwrite with new data from the frontend
        existing.setName(updatedProduct.getName());
        existing.setDose(updatedProduct.getDose());
        existing.setAmpm(updatedProduct.getAmpm());
        existing.setDays(updatedProduct.getDays());
        existing.setType(updatedProduct.getType()); // skin | hair (JSON "category")

        // 4. Save and return
        return ResponseEntity.ok(careProductRepository.save(existing));
    }

}
