package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.NotificationPref;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface NotificationPrefRepository extends JpaRepository<NotificationPref, Long> {
    Optional<NotificationPref> findByUsername(String username);
    List<NotificationPref> findAllByEnabledTrue();
    List<NotificationPref> findAllByMonthlyCardTrue();
}
