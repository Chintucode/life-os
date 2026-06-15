package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.HabitCompletion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface HabitCompletionRepository extends JpaRepository<HabitCompletion, Long> {
    Optional<HabitCompletion> findByHabitIdAndCompletionDate(Long habitId, LocalDate date);
    @Transactional void deleteByHabitIdAndCompletionDate(Long habitId, LocalDate date);
    @Transactional void deleteByHabitId(Long habitId);
    List<HabitCompletion> findByUsernameAndCompletionDateBetween(String username, LocalDate from, LocalDate to);
}
