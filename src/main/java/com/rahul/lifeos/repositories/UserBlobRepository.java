package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.UserBlob;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserBlobRepository extends JpaRepository<UserBlob, Long> {
    List<UserBlob> findAllByUsername(String username);
    Optional<UserBlob> findByUsernameAndKey(String username, String key);
}
