package com.rahul.lifeos.repositories;
import com.rahul.lifeos.models.Bookmark;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;



public interface BookmarkRepository extends JpaRepository<Bookmark, Long>{

    List<Bookmark> findByUser(com.rahul.lifeos.models.User user);
}
