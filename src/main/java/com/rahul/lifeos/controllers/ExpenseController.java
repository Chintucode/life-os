package com.rahul.lifeos.controllers;
import com.rahul.lifeos.models.Expense;
import com.rahul.lifeos.repositories.ExpenseRepository;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {
    private final ExpenseRepository expenseRepo;

    public ExpenseController(ExpenseRepository expenseRepo) {
        this.expenseRepo = expenseRepo;
    }

    // 1. Get all expenses for the logged-in user, newest first
    @GetMapping
    public List<Expense> getMyExpenses() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return expenseRepo.findAllByUsernameOrderByDateDesc(username);
    }

    // 2. Log a new expense
    @PostMapping
    public Expense addExpense(@RequestBody Expense expense) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        expense.setUsername(username);
        return expenseRepo.save(expense);
    }

    // 3. Delete an expense
    @DeleteMapping("/{id}")
    public void deleteExpense(@PathVariable Long id) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        Expense expense = expenseRepo.findById(id).orElseThrow();
        if (!username.equals(expense.getUsername())) {
            throw new RuntimeException("Unauthorized");
        }
        expenseRepo.deleteById(id);
    }

}
