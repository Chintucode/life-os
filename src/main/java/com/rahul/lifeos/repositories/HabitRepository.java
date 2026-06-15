package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.Habit;
import com.rahul.lifeos.models.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface HabitRepository extends JpaRepository<Habit, Long>{

    // Spring Data JPA will automatically write the SQL: SELECT * FROM habits WHERE user_id = ?
    List<Habit> findByUser(User user);

}
