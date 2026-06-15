package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.CoachMessage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CoachMessageRepository extends JpaRepository<CoachMessage, Long> {
    List<CoachMessage> findByUsernameAndMonthKeyOrderByIdAsc(String username, String monthKey);
}
