package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.Supplement;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SupplementRepository extends JpaRepository<Supplement, Long> {
    List<Supplement> findAllByUsername(String username);
}
