package com.rahul.lifeos.repositories;
import com.rahul.lifeos.models.Wallet;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.*;
@Repository
public interface WalletRepository extends JpaRepository<Wallet, Long> {

    List<Wallet> findByUser(com.rahul.lifeos.models.User user);
}
