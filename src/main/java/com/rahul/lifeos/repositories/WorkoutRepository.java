package com.rahul.lifeos.repositories;
import com.rahul.lifeos.models.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface WorkoutRepository extends JpaRepository<Workout, Long> {
    List<Workout> findAllByUsername(String username);

}
