package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.PushSubscription;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {
    List<PushSubscription> findAllByUsername(String username);
    Optional<PushSubscription> findByEndpoint(String endpoint);
}
