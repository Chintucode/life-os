package com.rahul.lifeos.repositories;
import com.rahul.lifeos.models.WishlistItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface WishlistRepository extends JpaRepository<WishlistItem, Long> {

    List<WishlistItem> findByUser(com.rahul.lifeos.models.User user);
}
