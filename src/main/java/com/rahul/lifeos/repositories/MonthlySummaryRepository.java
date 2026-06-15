package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.MonthlySummary;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface MonthlySummaryRepository extends JpaRepository<MonthlySummary, Long> {
    Optional<MonthlySummary> findByUsernameAndMonthKey(String username, String monthKey);
    List<MonthlySummary> findAllByUsernameOrderByMonthKeyDesc(String username);
}
