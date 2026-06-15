package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.Expense;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ExpenseRepository extends JpaRepository<Expense,Long>{
    List<Expense> findAllByUsernameOrderByDateDesc(String username);
}
