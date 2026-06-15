package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.AiUsage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AiUsageRepository extends JpaRepository<AiUsage, String> {
    Optional<AiUsage> findByDay(String day);
}
