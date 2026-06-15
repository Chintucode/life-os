package com.rahul.lifeos.controllers;

import com.rahul.lifeos.models.Wallet;
import com.rahul.lifeos.models.User;
import com.rahul.lifeos.repositories.WalletRepository;
import com.rahul.lifeos.repositories.UserRepository;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/wallet")
public class WalletController {

    private final WalletRepository repository;
    private final UserRepository userRepository;

    public WalletController(WalletRepository repository, UserRepository userRepository) {
        this.repository = repository;
        this.userRepository = userRepository;
    }

    private User getAuthenticatedUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsername(username).orElseThrow(() -> new RuntimeException("User not found"));
    }

    // 1. GET MY WALLET
    @GetMapping
    @Transactional
    public Wallet getMyWallet() {
        User currentUser = getAuthenticatedUser();
        return repository.findByUser(currentUser).stream().findFirst().orElseGet(() -> {
            Wallet newWallet = new Wallet();
            newWallet.setUser(currentUser);
            return repository.save(newWallet);
        });
    }

    // 2. SAVE ENTIRE WALLET
    @PostMapping
    @Transactional
    public Wallet saveWallet(@RequestBody Wallet incomingWallet) {
        User currentUser = getAuthenticatedUser();
        Wallet existingWallet = repository.findByUser(currentUser).stream().findFirst().orElse(null);

        if (existingWallet != null) {
            // 1. Safely update the top-level numbers
            existingWallet.setIncome(incomingWallet.getIncome());
            existingWallet.setBudget(incomingWallet.getBudget());

            // ✨ SAVE THE NEW SAVINGS FIELD
            existingWallet.setSavings(incomingWallet.getSavings());

            // 2. Safely clear the old categories and insert the new ones
            existingWallet.getCategories().clear();
            if (incomingWallet.getCategories() != null) {
                existingWallet.getCategories().addAll(incomingWallet.getCategories());
            }

            // 3. Safely clear the old debts and insert the new ones
            existingWallet.getDebts().clear();
            if (incomingWallet.getDebts() != null) {
                existingWallet.getDebts().addAll(incomingWallet.getDebts());
            }

            return repository.save(existingWallet);
        } else {
            // If they don't have a wallet yet, just save it normally
            incomingWallet.setUser(currentUser);
            return repository.save(incomingWallet);
        }
    }
}