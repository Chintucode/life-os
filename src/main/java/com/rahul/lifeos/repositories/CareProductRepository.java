package com.rahul.lifeos.repositories;
import com.rahul.lifeos.models.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface CareProductRepository extends JpaRepository<CareProducts, Long> {
    List<CareProducts> findAllByUsernameAndType (String username,String type);
    List<CareProducts> findAllByUsername(String username);

}
