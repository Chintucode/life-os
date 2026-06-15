package com.rahul.lifeos.repositories;
import com.rahul.lifeos.models.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface JunkLogRepository extends JpaRepository<JunkLog, Long>{
    List<JunkLog>findAllByUsername(String username);
}
