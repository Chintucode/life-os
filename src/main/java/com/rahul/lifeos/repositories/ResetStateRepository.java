package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.ResetState;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ResetStateRepository extends JpaRepository<ResetState, Long> {
    Optional<ResetState> findByUsername(String username);
}
