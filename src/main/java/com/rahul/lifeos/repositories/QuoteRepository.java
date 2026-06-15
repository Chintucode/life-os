package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.Quotes;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface QuoteRepository extends JpaRepository<Quotes, Long> {

    List<Quotes> findByUser(com.rahul.lifeos.models.User user);

}
