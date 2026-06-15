package com.rahul.lifeos.controllers;
import com.rahul.lifeos.models.*;
import com.rahul.lifeos.repositories.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api")
public class PillarController {

    @Autowired
    private WorkoutRepository workoutRepo;
    @Autowired
    private FoodLogRepository foodRepo;
    @Autowired
    private JunkLogRepository junkRepo;
    @Autowired
    private CareProductRepository productRepo;
    @Autowired
    private SupplementRepository supplementRepo;

    // ─── WORKOUTS ──────────────────────────────────────────────────
    @GetMapping("/workouts")
    public List<Workout> getWorkouts(Principal principal) {
        return workoutRepo.findAllByUsername(principal.getName());
    }

    @PostMapping("/workouts")
    public Workout addWorkout(@RequestBody Workout workout, Principal principal) {
        workout.setUsername(principal.getName());
        workout.setDone(false);
        return workoutRepo.save(workout);
    }

    @PutMapping("/workouts/{id}/toggle")
    public ResponseEntity<Workout> toggleWorkout(@PathVariable Long id, Principal principal) {
        return workoutRepo.findById(id).map(w -> {
            // Security check: ensure user owns this workout
            if (!w.getUsername().equals(principal.getName())) return ResponseEntity.status(403).<Workout>build();
            boolean nowDone = !w.isDone();
            w.setDone(nowDone);
            // Stamp the completion date so the frontend only treats it as
            // checked when it was marked done *today*.
            if (nowDone) w.setDate(java.time.Instant.now().toString());
            return ResponseEntity.ok(workoutRepo.save(w));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ✨ NEW: Edit Workout Endpoint
    @PutMapping("/workouts/{id}")
    public ResponseEntity<?> updateWorkout(@PathVariable Long id, @RequestBody Workout updatedWorkout, Principal principal) {
        return workoutRepo.findById(id).map(w -> {
            if (!w.getUsername().equals(principal.getName())) return ResponseEntity.status(403).build();

            w.setName(updatedWorkout.getName());
            w.setSets(updatedWorkout.getSets());
            w.setReps(updatedWorkout.getReps());
            w.setDays(updatedWorkout.getDays());
            w.setKcal(updatedWorkout.getKcal());

            return ResponseEntity.ok(workoutRepo.save(w));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/workouts/{id}")
    public ResponseEntity<?> deleteWorkout(@PathVariable Long id, Principal principal) {
        return workoutRepo.findById(id).map(w -> {
            if (!w.getUsername().equals(principal.getName())) return ResponseEntity.status(403).build();
            workoutRepo.deleteById(id);
            return ResponseEntity.ok().build();
        }).orElse(ResponseEntity.notFound().build());
    }


    // ─── FOOD MATRIX ───────────────────────────────────────────────
    @GetMapping("/foods")
    public List<FoodLog> getFoods(Principal principal) {
        return foodRepo.findAllByUsername(principal.getName());
    }

    @PostMapping("/foods")
    public FoodLog addFood(@RequestBody FoodLog food, Principal principal) {
        food.setUsername(principal.getName());
        return foodRepo.save(food);
    }

    // ✨ NEW: Edit Food Endpoint
    @PutMapping("/foods/{id}")
    public ResponseEntity<?> updateFood(@PathVariable Long id, @RequestBody FoodLog updatedFood, Principal principal) {
        return foodRepo.findById(id).map(f -> {
            if (!f.getUsername().equals(principal.getName())) return ResponseEntity.status(403).build();

            f.setName(updatedFood.getName());
            f.setQty(updatedFood.getQty());
            f.setFreq(updatedFood.getFreq());
            f.setKcal(updatedFood.getKcal());

            return ResponseEntity.ok(foodRepo.save(f));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/foods/{id}")
    public ResponseEntity<?> deleteFood(@PathVariable Long id, Principal principal) {
        return foodRepo.findById(id).map(f -> {
            if (!f.getUsername().equals(principal.getName())) return ResponseEntity.status(403).build();
            foodRepo.deleteById(id);
            return ResponseEntity.ok().build();
        }).orElse(ResponseEntity.notFound().build());
    }


    // ─── JUNK LOG ──────────────────────────────────────────────────
    @GetMapping("/junk")
    public List<JunkLog> getJunk(Principal principal) {
        return junkRepo.findAllByUsername(principal.getName());
    }

    @PostMapping("/junk")
    public JunkLog addJunk(@RequestBody JunkLog junk, Principal principal) {
        junk.setUsername(principal.getName());
        return junkRepo.save(junk);
    }

    @PutMapping("/junk/{id}")
    public ResponseEntity<?> updateJunk(@PathVariable Long id, @RequestBody JunkLog updatedJunk, Principal principal) {
        return junkRepo.findById(id).map(j -> {
            if (!j.getUsername().equals(principal.getName())) return ResponseEntity.status(403).build();
            j.setName(updatedJunk.getName());
            j.setKcal(updatedJunk.getKcal());
            j.setRecovery(updatedJunk.getRecovery());
            j.setTime(updatedJunk.getTime());
            return ResponseEntity.ok(junkRepo.save(j));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/junk/{id}")
    public ResponseEntity<?> deleteJunk(@PathVariable Long id, Principal principal) {
        return junkRepo.findById(id).map(j -> {
            if (!j.getUsername().equals(principal.getName())) return ResponseEntity.status(403).build();
            junkRepo.deleteById(id);
            return ResponseEntity.ok().build();
        }).orElse(ResponseEntity.notFound().build());
    }

    // ─── SUPPLEMENT STACK ──────────────────────────────────────────
    @GetMapping("/supplements")
    public List<Supplement> getSupplements(Principal principal) {
        return supplementRepo.findAllByUsername(principal.getName());
    }

    @PostMapping("/supplements")
    public Supplement addSupplement(@RequestBody Supplement supplement, Principal principal) {
        supplement.setUsername(principal.getName());
        return supplementRepo.save(supplement);
    }

    // Toggle today's "taken" state (mirrors workouts/products toggle).
    @PutMapping("/supplements/{id}/toggle")
    public ResponseEntity<Supplement> toggleSupplement(@PathVariable Long id, Principal principal) {
        return supplementRepo.findById(id).map(s -> {
            if (!s.getUsername().equals(principal.getName())) return ResponseEntity.status(403).<Supplement>build();
            boolean nowDone = !s.isDone();
            s.setDone(nowDone);
            s.setDoneDate(nowDone ? java.time.Instant.now().toString() : null);
            return ResponseEntity.ok(supplementRepo.save(s));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ✏️ Edit Supplement
    @PutMapping("/supplements/{id}")
    public ResponseEntity<?> updateSupplement(@PathVariable Long id, @RequestBody Supplement updatedSupp, Principal principal) {
        return supplementRepo.findById(id).map(s -> {
            if (!s.getUsername().equals(principal.getName())) return ResponseEntity.status(403).build();

            s.setName(updatedSupp.getName());
            s.setDose(updatedSupp.getDose());
            s.setTiming(updatedSupp.getTiming());
            s.setDays(updatedSupp.getDays());

            return ResponseEntity.ok(supplementRepo.save(s));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/supplements/{id}")
    public ResponseEntity<?> deleteSupplement(@PathVariable Long id, Principal principal) {
        return supplementRepo.findById(id).map(s -> {
            if (!s.getUsername().equals(principal.getName())) return ResponseEntity.status(403).build();
            supplementRepo.deleteById(id);
            return ResponseEntity.ok().build();
        }).orElse(ResponseEntity.notFound().build());
    }
}