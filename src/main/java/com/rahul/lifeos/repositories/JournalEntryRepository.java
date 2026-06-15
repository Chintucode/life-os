package com.rahul.lifeos.repositories;

import com.rahul.lifeos.models.JournalEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.*;

public interface JournalEntryRepository extends JpaRepository<JournalEntry, Long> {

    List<JournalEntry> findByUser(com.rahul.lifeos.models.User user);
}
